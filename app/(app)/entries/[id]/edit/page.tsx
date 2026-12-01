import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

import { NonMinimalControls } from "@/components/edition/edition";
import { EntryForm } from "@/components/entry-form";
import { editorScope } from "@/components/editor-scope";
import { WritingDesk } from "@/components/writing-desk";
import { updateEntryAction } from "@/lib/actions/entries";
import { requireUser } from "@/lib/auth";
import { getEditorBundle, isNotebookId } from "@/lib/notebook-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "编辑日记" };

type Props = { params: Promise<{ id: string }> };

export default async function EditEntryPage({ params }: Props) {
  const [{ id }, { user }] = await Promise.all([params, requireUser()]);
  if (!isNotebookId(id)) notFound();
  const [bundle, scope] = await Promise.all([
    getEditorBundle(user.id, id, "edit"),
    editorScope(user.id),
  ]);
  const { entry, draft, photos: initialPhotos } = bundle;
  if (!entry || (draft && draft.entryId !== id)) notFound();
  return (
    <WritingDesk title="编辑日记">
      <EntryForm key={`${scope}:${id}`} mode="edit" action={updateEntryAction} entry={entry}
        ownerId={user.id} scope={scope} draft={draft} initialPhotos={initialPhotos} />
      <NonMinimalControls>
        <Link href={`/entries/${id}`} className="back-link edit-back-link">返回阅读已保存的日记</Link>
      </NonMinimalControls>
    </WritingDesk>
  );
}
