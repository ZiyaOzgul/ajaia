import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { getDocumentRepository } from "@/lib/data";
import { DashboardShell } from "@/components/dashboard-shell";

async function DashboardLoader() {
  const { currentUser, storageMode } = await getSessionContext();
  if (!currentUser) {
    redirect("/login");
  }

  const repo = getDocumentRepository();
  const documents = await repo.listDocumentsForUser(currentUser.id);

  return (
    <DashboardShell
      key={currentUser.id}
      initialDocuments={documents}
      currentUser={currentUser}
      storageMode={storageMode}
    />
  );
}

function DashboardFallback() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center text-secondary text-[14px]">
      Loading workspace...
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardLoader />
    </Suspense>
  );
}
