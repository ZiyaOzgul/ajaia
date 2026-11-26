import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { getDocumentRepository } from "@/lib/data";
import { DocumentEditorShell } from "@/components/document-editor-shell";

async function DocumentEditorLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, { currentUser }] = await Promise.all([
    params,
    getSessionContext(),
  ]);

  if (!currentUser) {
    redirect(`/login?next=${encodeURIComponent(`/docs/${id}`)}`);
  }

  const repo = getDocumentRepository();
  const document = await repo.getDocumentForUser(id, currentUser.id);

  return (
    <DocumentEditorShell
      key={`${currentUser.id}:${document?.access ?? "missing"}:${id}`}
      initialDocument={document}
      documentId={id}
      currentUser={currentUser}
    />
  );
}

function EditorFallback() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center text-secondary text-[14px]">
      Opening document editor...
    </div>
  );
}

export default function DocumentPage(props: PageProps<"/docs/[id]">) {
  return (
    <Suspense fallback={<EditorFallback />}>
      <DocumentEditorLoader params={props.params} />
    </Suspense>
  );
}
