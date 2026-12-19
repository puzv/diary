import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { getCurrentSessionUser } from "@/lib/auth";
import { isNotebookId } from "@/lib/notebook-data";
import { ALLOWED_PHOTO_MIMES, matchesImageMagicBytes } from "@/lib/photo-guard";
import { getPrisma } from "@/lib/prisma";

const MAX_FILE_BYTES = 600_000;
const MAX_STAGED_PHOTOS = 6;
const MAX_ORPHAN_PHOTOS_PER_USER = 30;
const MAX_DIMENSION = 8192;

type CreatedPhotoRow = {
  id: string;
  width: number;
  height: number;
  caption: string;
  sortOrder: number;
};

export async function POST(request: Request) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: "请先登录。" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, message: "无法读取上传的图片。" }, { status: 400 });
  }

  const itemId = String(formData.get("itemId") ?? "").trim();
  const file = formData.get("file");
  const width = Number(formData.get("width"));
  const height = Number(formData.get("height"));
  const caption = String(formData.get("caption") ?? "").replace(/\u0000/g, "").trim().slice(0, 200);

  if (!isNotebookId(itemId)) {
    return NextResponse.json({ ok: false, message: "无效的日记标识。" }, { status: 400 });
  }
  if (!(file instanceof File) || !ALLOWED_PHOTO_MIMES.has(file.type) || file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ ok: false, message: "图片需为 WebP/JPEG/PNG，且压缩后不超过 600 KB。" }, { status: 400 });
  }
  if (!Number.isSafeInteger(width) || width < 1 || width > MAX_DIMENSION ||
      !Number.isSafeInteger(height) || height < 1 || height > MAX_DIMENSION) {
    return NextResponse.json({ ok: false, message: "图片尺寸无效。" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength <= 0 || buffer.byteLength > MAX_FILE_BYTES) {
    return NextResponse.json({ ok: false, message: "图片大小超出限制。" }, { status: 400 });
  }
  if (!matchesImageMagicBytes(buffer, file.type)) {
    return NextResponse.json({ ok: false, message: "图片文件格式校验未通过，请重新选择 WebP/JPEG/PNG 图片。" }, { status: 400 });
  }

  const prisma = getPrisma();
  const lockKey = `${user.id}:${itemId.toLowerCase()}`;
  try {
    const rows = await prisma.$queryRaw<CreatedPhotoRow[]>`
      WITH locked AS (
        SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
      ),
      orphan_candidates AS (
        SELECT
          p.id,
          p.created_at,
          row_number() OVER (ORDER BY p.created_at DESC, p.id DESC) AS rn
        FROM entry_photos p, locked
        WHERE p.owner_id = ${user.id}::uuid
          AND p.item_id <> ${itemId}::uuid
          AND NOT EXISTS (
            SELECT 1 FROM entries e WHERE e.owner_id = ${user.id}::uuid AND e.id = p.item_id
          )
          AND NOT EXISTS (
            SELECT 1 FROM entry_drafts d WHERE d.owner_id = ${user.id}::uuid AND d.id = p.item_id
          )
      ),
      pruned_orphans AS (
        DELETE FROM entry_photos p
        USING orphan_candidates oc
        WHERE p.id = oc.id
          AND p.owner_id = ${user.id}::uuid
          AND (
            oc.rn > ${MAX_ORPHAN_PHOTOS_PER_USER - 1}
            OR oc.created_at < CURRENT_TIMESTAMP - interval '24 hours'
          )
      ),
      stats AS (
        SELECT
          COUNT(*)::int AS total,
          COALESCE(MAX(sort_order) + 1, 0)::smallint AS next_sort
        FROM entry_photos, locked
        WHERE owner_id = ${user.id}::uuid AND item_id = ${itemId}::uuid
      )
      INSERT INTO entry_photos (owner_id, item_id, mime_type, data, width, height, caption, sort_order)
      SELECT
        ${user.id}::uuid,
        ${itemId}::uuid,
        ${file.type},
        ${buffer},
        ${width}::int,
        ${height}::int,
        ${caption},
        stats.next_sort
      FROM stats
      WHERE stats.total < ${MAX_STAGED_PHOTOS}
      RETURNING id, width, height, caption, sort_order AS "sortOrder"
    `;
    if (rows.length === 0) {
      return NextResponse.json(
        { ok: false, message: "单篇暂存附图已达上限（6 张），请先保存日记或移除不需要的旧图后再试。" },
        { status: 400 },
      );
    }
    revalidatePath("/timeline");
    revalidatePath("/entries/new");
    revalidatePath(`/entries/${itemId}`);
    revalidatePath(`/entries/${itemId}/edit`);
    return NextResponse.json({ ok: true, photo: rows[0] });
  } catch {
    return NextResponse.json({ ok: false, message: "附图上传失败，请稍后重试。" }, { status: 500 });
  }
}
