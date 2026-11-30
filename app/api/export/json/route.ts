import { getCurrentSessionUser } from "@/lib/auth";
import { todayInDiaryZone } from "@/lib/entries";
import { getPrisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentSessionUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const prisma = getPrisma();
  const [entries, drafts, photos] = await Promise.all([
    prisma.entry.findMany({
      where: { ownerId: user.id, deletedAt: null },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        entryDate: true,
        title: true,
        body: true,
        mood: true,
        tags: true,
        favorite: true,
        version: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.entryDraft.findMany({
      where: { ownerId: user.id, deletedAt: null },
      orderBy: [{ updatedAt: "desc" }],
      select: {
        id: true,
        entryId: true,
        entryDate: true,
        title: true,
        body: true,
        mood: true,
        tags: true,
        revision: true,
        baseVersion: true,
        updatedAt: true,
      },
    }),
    prisma.entryPhoto.findMany({
      where: { ownerId: user.id },
      orderBy: [{ itemId: "asc" }, { sortOrder: "asc" }],
      select: {
        id: true,
        itemId: true,
        mimeType: true,
        data: true,
        width: true,
        height: true,
        caption: true,
        sortOrder: true,
        createdAt: true,
      },
    }),
  ]);

  const photosByItem = new Map<string, Array<{
    id: string;
    mimeType: string;
    width: number;
    height: number;
    caption: string;
    sortOrder: number;
    dataUrl: string;
    createdAt: string;
  }>>();

  for (const photo of photos) {
    const list = photosByItem.get(photo.itemId) ?? [];
    list.push({
      id: photo.id,
      mimeType: photo.mimeType,
      width: photo.width,
      height: photo.height,
      caption: photo.caption,
      sortOrder: photo.sortOrder,
      dataUrl: `data:${photo.mimeType};base64,${Buffer.from(photo.data).toString("base64")}`,
      createdAt: photo.createdAt.toISOString(),
    });
    photosByItem.set(photo.itemId, list);
  }

  const today = todayInDiaryZone();
  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
    },
    entries: entries.map(entry => ({
      id: entry.id,
      date: entry.entryDate.toISOString().slice(0, 10),
      title: entry.title,
      body: entry.body,
      mood: entry.mood,
      tags: entry.tags,
      favorite: entry.favorite,
      version: entry.version,
      createdAt: entry.createdAt.toISOString(),
      updatedAt: entry.updatedAt.toISOString(),
      photos: photosByItem.get(entry.id) ?? [],
    })),
    drafts: drafts.map(draft => ({
      id: draft.id,
      entryId: draft.entryId,
      date: draft.entryDate?.toISOString().slice(0, 10) ?? null,
      title: draft.title,
      body: draft.body,
      mood: draft.mood,
      tags: draft.tags,
      revision: draft.revision,
      baseVersion: draft.baseVersion,
      updatedAt: draft.updatedAt.toISOString(),
      photos: photosByItem.get(draft.id) ?? [],
    })),
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="shan-jian-backup-${today}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
