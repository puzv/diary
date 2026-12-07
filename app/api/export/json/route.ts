import { getCurrentSessionUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import { getPrisma } from "@/lib/prisma";

type ExportPhotoJson = {
  id: string;
  mimeType: string;
  width: number;
  height: number;
  caption: string;
  sortOrder: number;
  dataUrl: string;
  createdAt: string;
};

type ExportBundleRow = {
  entries: Array<{
    id: string;
    date: string;
    title: string | null;
    body: string;
    mood: number | null;
    tags: string[];
    favorite: boolean;
    version: number;
    createdAt: string;
    updatedAt: string;
    photos: ExportPhotoJson[];
  }>;
  drafts: Array<{
    id: string;
    entryId: string | null;
    date: string | null;
    title: string;
    body: string;
    mood: number | null;
    tags: string[];
    revision: number;
    baseVersion: number | null;
    updatedAt: string;
    photos: ExportPhotoJson[];
  }>;
};

export async function GET() {
  const user = await getCurrentSessionUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const [bundle] = await getPrisma().$queryRaw<ExportBundleRow[]>`
    WITH active_entries AS (
      SELECT
        e.id,
        to_char(e.entry_date, 'YYYY-MM-DD') AS date,
        e.title,
        e.body,
        e.mood,
        COALESCE(e.tags, '{}'::text[]) AS tags,
        e.favorite,
        e.version,
        e.created_at,
        e.updated_at
      FROM entries e
      WHERE e.owner_id = ${user.id}::uuid AND e.deleted_at IS NULL
    ),
    active_drafts AS (
      SELECT
        d.id,
        d.entry_id AS "entryId",
        CASE WHEN d.entry_date IS NOT NULL THEN to_char(d.entry_date, 'YYYY-MM-DD') END AS date,
        d.title,
        d.body,
        d.mood,
        COALESCE(d.tags, '{}'::text[]) AS tags,
        d.revision,
        d.base_version AS "baseVersion",
        d.updated_at
      FROM entry_drafts d
      WHERE d.owner_id = ${user.id}::uuid AND d.deleted_at IS NULL
    ),
    active_item_ids AS (
      SELECT id FROM active_entries
      UNION
      SELECT id FROM active_drafts
    ),
    item_photos AS (
      SELECT
        p.item_id,
        json_agg(
          json_build_object(
            'id', p.id,
            'mimeType', p.mime_type,
            'width', p.width,
            'height', p.height,
            'caption', p.caption,
            'sortOrder', p.sort_order,
            'dataUrl', 'data:' || p.mime_type || ';base64,' || translate(encode(p.data, 'base64'), E'\n\r', ''),
            'createdAt', to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
          )
          ORDER BY p.sort_order ASC, p.created_at ASC
        ) AS photos
      FROM entry_photos p
      JOIN active_item_ids ai ON ai.id = p.item_id
      WHERE p.owner_id = ${user.id}::uuid
      GROUP BY p.item_id
    )
    SELECT
      COALESCE((
        SELECT json_agg(
          json_build_object(
            'id', ae.id,
            'date', ae.date,
            'title', ae.title,
            'body', ae.body,
            'mood', ae.mood,
            'tags', ae.tags,
            'favorite', ae.favorite,
            'version', ae.version,
            'createdAt', to_char(ae.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'updatedAt', to_char(ae.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'photos', COALESCE(ip.photos, '[]'::json)
          )
          ORDER BY ae.date DESC, ae.created_at DESC
        )
        FROM active_entries ae
        LEFT JOIN item_photos ip ON ip.item_id = ae.id
      ), '[]'::json) AS entries,
      COALESCE((
        SELECT json_agg(
          json_build_object(
            'id', ad.id,
            'entryId', ad."entryId",
            'date', ad.date,
            'title', ad.title,
            'body', ad.body,
            'mood', ad.mood,
            'tags', ad.tags,
            'revision', ad.revision,
            'baseVersion', ad."baseVersion",
            'updatedAt', to_char(ad.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'photos', COALESCE(ip.photos, '[]'::json)
          )
          ORDER BY ad.updated_at DESC
        )
        FROM active_drafts ad
        LEFT JOIN item_photos ip ON ip.item_id = ad.id
      ), '[]'::json) AS drafts
  `;

  const today = todayInDiaryZone();
  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
    },
    entries: bundle?.entries ?? [],
    drafts: bundle?.drafts ?? [],
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="hachimi-backup-${today}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
