"use server";

import type { PrismaClient } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { isNotebookId } from "@/lib/notebook-data";
import type { NotebookMutation, NotebookOperation } from "@/lib/notebook-types";

const notices: Record<NotebookOperation, string> = {
  favorite: "已收藏", unfavorite: "已取消收藏", trash: "已移入回收站", restore: "已恢复",
  purge: "已永久删除", empty: "回收站已清空", discard: "已放弃修改，保留原日记",
};

async function changeItem(db: PrismaClient, ownerId: string, { id, kind, operation }: NotebookMutation) {
  if (operation === "empty") {
    await db.$executeRaw`
      WITH deleted_entries AS (
        DELETE FROM entries
        WHERE owner_id = ${ownerId}::uuid AND deleted_at IS NOT NULL
        RETURNING id
      ),
      deleted_drafts AS (
        DELETE FROM entry_drafts
        WHERE owner_id = ${ownerId}::uuid AND entry_id IS NULL AND deleted_at IS NOT NULL
        RETURNING id
      ),
      trashed_ids AS (
        SELECT id FROM deleted_entries
        UNION ALL
        SELECT id FROM deleted_drafts
      )
      DELETE FROM entry_photos
      WHERE owner_id = ${ownerId}::uuid
        AND item_id IN (SELECT id FROM trashed_ids)
    `;
    return true;
  }

  const lockKey = `${ownerId}:${id.toLowerCase()}`;

  if (operation === "favorite" || operation === "unfavorite") {
    if (kind !== "entry") return false;
    // A bookmark changes organization, not the timestamp of the last text edit.
    return (await db.$executeRaw`
      WITH locked AS (
        SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
      )
      UPDATE entries e
      SET favorite = ${operation === "favorite"}
      FROM locked
      WHERE e.id = ${id}::uuid AND e.owner_id = ${ownerId}::uuid AND e.deleted_at IS NULL
    `) === 1;
  }

  if (operation === "discard") {
    if (kind !== "draft") return false;
    const [res] = await db.$queryRaw<{ discarded: boolean }[]>`
      WITH locked AS (
        SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
      ),
      target_entry AS (
        SELECT e.id, e.updated_at
        FROM entries e, locked
        WHERE e.id = ${id}::uuid AND e.owner_id = ${ownerId}::uuid AND e.deleted_at IS NULL
      ),
      deleted_draft AS (
        DELETE FROM entry_drafts d
        USING target_entry te
        WHERE d.id = ${id}::uuid
          AND d.owner_id = ${ownerId}::uuid
          AND d.entry_id = te.id
          AND d.deleted_at IS NULL
        RETURNING te.id, te.updated_at
      ),
      purged_staged_photos AS (
        DELETE FROM entry_photos p
        USING deleted_draft dd
        WHERE p.owner_id = ${ownerId}::uuid
          AND p.item_id = dd.id
          AND p.created_at > dd.updated_at
      )
      SELECT EXISTS (SELECT 1 FROM deleted_draft) AS discarded
    `;
    return Boolean(res?.discarded);
  }

  if (kind === "entry") {
    if (operation === "purge") {
      const [res] = await db.$queryRaw<{ purged: boolean }[]>`
        WITH locked AS (
          SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
        ),
        deleted_entry AS (
          DELETE FROM entries e
          USING locked
          WHERE e.id = ${id}::uuid AND e.owner_id = ${ownerId}::uuid AND e.deleted_at IS NOT NULL
          RETURNING e.id
        ),
        deleted_photos AS (
          DELETE FROM entry_photos
          WHERE owner_id = ${ownerId}::uuid AND item_id IN (SELECT id FROM deleted_entry)
        )
        SELECT EXISTS (SELECT 1 FROM deleted_entry) AS purged
      `;
      return Boolean(res?.purged);
    }
    if (operation === "trash") {
      return (await db.$executeRaw`
        WITH locked AS (
          SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
        )
        UPDATE entries e
        SET deleted_at = now()
        FROM locked
        WHERE e.id = ${id}::uuid AND e.owner_id = ${ownerId}::uuid AND e.deleted_at IS NULL
      `) === 1;
    }
    if (operation === "restore") {
      return (await db.$executeRaw`
        WITH locked AS (
          SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
        )
        UPDATE entries e
        SET deleted_at = NULL
        FROM locked
        WHERE e.id = ${id}::uuid AND e.owner_id = ${ownerId}::uuid AND e.deleted_at IS NOT NULL
      `) === 1;
    }
  } else {
    if (operation === "purge") {
      const [res] = await db.$queryRaw<{ purged: boolean }[]>`
        WITH locked AS (
          SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
        ),
        deleted_draft AS (
          DELETE FROM entry_drafts d
          USING locked
          WHERE d.id = ${id}::uuid
            AND d.owner_id = ${ownerId}::uuid
            AND d.entry_id IS NULL
            AND d.deleted_at IS NOT NULL
          RETURNING d.id
        ),
        deleted_photos AS (
          DELETE FROM entry_photos
          WHERE owner_id = ${ownerId}::uuid AND item_id IN (SELECT id FROM deleted_draft)
        )
        SELECT EXISTS (SELECT 1 FROM deleted_draft) AS purged
      `;
      return Boolean(res?.purged);
    }
    if (operation === "trash") {
      return (await db.$executeRaw`
        WITH locked AS (
          SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
        )
        UPDATE entry_drafts d
        SET deleted_at = now(), updated_at = now()
        FROM locked
        WHERE d.id = ${id}::uuid
          AND d.owner_id = ${ownerId}::uuid
          AND d.entry_id IS NULL
          AND d.deleted_at IS NULL
      `) === 1;
    }
    if (operation === "restore") {
      return (await db.$executeRaw`
        WITH locked AS (
          SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
        )
        UPDATE entry_drafts d
        SET deleted_at = NULL, updated_at = now()
        FROM locked
        WHERE d.id = ${id}::uuid
          AND d.owner_id = ${ownerId}::uuid
          AND d.entry_id IS NULL
          AND d.deleted_at IS NOT NULL
      `) === 1;
    }
  }
  return false;
}

export async function mutateNotebook(input: NotebookMutation & { expectedOwnerId: string }): Promise<{ ok: boolean; message: string }> {
  const { prisma, user } = await requireUser();
  if (input?.expectedOwnerId !== user.id) return { ok: false, message: "登录账号已切换，请重新打开日记。" };
  if (!input || !Object.hasOwn(notices, input.operation) || !["entry", "draft"].includes(input.kind) ||
      (input.operation !== "empty" && !isNotebookId(input.id))) return { ok: false, message: "无法执行这个操作。" };
  try {
    const ok = await changeItem(prisma, user.id, input);
    if (!ok) return { ok: false, message: "这条记录已变动，请刷新目录后重试。" };
  } catch {
    return { ok: false, message: "操作没有完成，请稍后重试。" };
  }
  revalidatePath("/timeline");
  revalidatePath("/entries/new");
  revalidatePath("/revisit");
  revalidatePath("/account");
  if (input.operation !== "empty") {
    revalidatePath(`/entries/${input.id}`);
    revalidatePath(`/entries/${input.id}/edit`);
  }
  return { ok: true, message: notices[input.operation] };
}
