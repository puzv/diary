import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { getCurrentSessionUser } from "@/lib/auth";
import { isNotebookId } from "@/lib/notebook-data";
import { getPrisma } from "@/lib/prisma";

const ALLOWED_MIME_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);
const MAX_FILE_BYTES = 600_000;
const MAX_STAGED_PHOTOS = 6;
const MAX_DIMENSION = 8192;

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
  if (!(file instanceof File) || !ALLOWED_MIME_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ ok: false, message: "图片需为 WebP/JPEG/PNG，且压缩后不超过 600 KB。" }, { status: 400 });
  }
  if (!Number.isSafeInteger(width) || width < 1 || width > MAX_DIMENSION ||
      !Number.isSafeInteger(height) || height < 1 || height > MAX_DIMENSION) {
    return NextResponse.json({ ok: false, message: "图片尺寸无效。" }, { status: 400 });
  }

  const prisma = getPrisma();
  const existingCount = await prisma.entryPhoto.count({
    where: { ownerId: user.id, itemId },
  });
  if (existingCount >= MAX_STAGED_PHOTOS) {
    return NextResponse.json({ ok: false, message: "每篇最多保留 3 张随手附图。" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength <= 0 || buffer.byteLength > MAX_FILE_BYTES) {
    return NextResponse.json({ ok: false, message: "图片大小超出限制。" }, { status: 400 });
  }

  try {
    const created = await prisma.entryPhoto.create({
      data: {
        ownerId: user.id,
        itemId,
        mimeType: file.type,
        data: buffer,
        width,
        height,
        caption,
        sortOrder: existingCount,
      },
      select: { id: true, width: true, height: true, caption: true, sortOrder: true },
    });
    revalidatePath("/timeline");
    revalidatePath("/entries/new");
    revalidatePath(`/entries/${itemId}`);
    revalidatePath(`/entries/${itemId}/edit`);
    return NextResponse.json({ ok: true, photo: created });
  } catch {
    return NextResponse.json({ ok: false, message: "附图上传失败，请稍后重试。" }, { status: 500 });
  }
}
