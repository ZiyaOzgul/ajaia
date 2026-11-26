"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  Database,
  Eye,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  Menu,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { AccountSwitcher } from "./account-switcher";
import { ImportFileModal } from "./import-file-modal";
import { ShareModal } from "./share-modal";
import { formatRelativeTime } from "@/lib/format";
import type { DocumentWithAccess, StorageMode, User } from "@/lib/data/types";

type FilterTab = "all" | "owned" | "shared";
type ViewMode = "list" | "grid";

interface DashboardShellProps {
  initialDocuments: DocumentWithAccess[];
  currentUser: User;
  storageMode: StorageMode;
}

export function DashboardShell({
  initialDocuments,
  currentUser,
  storageMode,
}: DashboardShellProps) {
  const router = useRouter();
  const [documents, setDocuments] =
    useState<DocumentWithAccess[]>(initialDocuments);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [query, setQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [creating, setCreating] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [sharingDoc, setSharingDoc] = useState<DocumentWithAccess | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Cmd/Ctrl+K shortcut to focus search filter
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const ownedCount = useMemo(
    () => documents.filter((d) => d.access === "owner").length,
    [documents]
  );
  const sharedCount = useMemo(
    () => documents.filter((d) => d.access !== "owner").length,
    [documents]
  );

  const uniqueCollaboratorsCount = useMemo(() => {
    const ids = new Set<string>();
    for (const d of documents) {
      if (d.ownerId !== currentUser.id) ids.add(d.ownerId);
      for (const s of d.shares) {
        if (s.userId !== currentUser.id) ids.add(s.userId);
      }
    }
    return ids.size;
  }, [documents, currentUser.id]);

  const filteredDocuments = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filter === "owned" && doc.access !== "owner") return false;
      if (filter === "shared" && doc.access === "owner") return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.owner.name.toLowerCase().includes(q) ||
        (doc.sourceFileName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [documents, filter, query]);

  async function handleCreateDocument() {
    setCreating(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Untitled Document",
          content: "<p></p>",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not create document.");
        return;
      }
      router.push(`/docs/${data.document.id}`);
    } catch {
      setErrorBanner("Network error while creating document.");
    } finally {
      setCreating(false);
    }
  }

  async function submitRename(docId: string) {
    const nextTitle = renameDraft.trim() || "Untitled Document";
    setRenamingId(null);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: nextTitle }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not rename document.");
        return;
      }
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? data.document : d))
      );
    } catch {
      setErrorBanner("Network error while renaming document.");
    }
  }

  async function handleDelete(doc: DocumentWithAccess) {
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not delete document.");
        return;
      }
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
    } catch {
      setErrorBanner("Network error while deleting document.");
    }
  }

  function renderAccessBadge(doc: DocumentWithAccess) {
    if (doc.access === "owner") {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface-container-high text-on-surface-variant">
          Owner
        </span>
      );
    }
    if (doc.access === "editor") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-primary-fixed text-on-primary-fixed-variant">
          <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
          Shared · Can edit
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-tertiary-fixed text-on-tertiary-fixed">
        <Eye className="w-3 h-3" />
        Shared · View only
      </span>
    );
  }

  const filterLabel =
    filter === "all"
      ? "All Documents"
      : filter === "owned"
      ? "Owned by Me"
      : "Shared with Me";

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full py-3">
      <div className="flex flex-col">
        <div className="px-3 h-12 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary-container flex items-center justify-center text-on-primary">
              <FileText className="w-4 h-4" />
            </div>
            <span className="text-[16px] font-semibold text-on-surface tracking-tight">
              Ajaia Docs
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 rounded-lg text-secondary hover:bg-surface-container"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 mt-2 mb-1">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              searchInputRef.current?.focus();
            }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors text-[13px] font-medium"
          >
            <span className="flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" />
              <span>Search &amp; Jump</span>
            </span>
            <span className="font-mono text-[11px] text-on-surface-variant bg-surface-container-lowest px-1.5 py-0.5 rounded">
              ⌘K
            </span>
          </button>
        </div>

        <div className="px-3 pt-3">
          <p className="px-2 pb-1.5 text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
            Workspace
          </p>
          <nav className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                filter === "all"
                  ? "bg-secondary-container text-on-secondary-container font-semibold"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-medium"
              }`}
            >
              <span className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4" />
                <span>All Documents</span>
              </span>
              <span className="text-[11px] opacity-80">{documents.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFilter("owned");
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                filter === "owned"
                  ? "bg-secondary-container text-on-secondary-container font-semibold"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-medium"
              }`}
            >
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <span>Owned by Me</span>
              </span>
              <span className="text-[11px] opacity-80">{ownedCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFilter("shared");
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                filter === "shared"
                  ? "bg-secondary-container text-on-secondary-container font-semibold"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-medium"
              }`}
            >
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Shared with Me</span>
              </span>
              <span className="text-[11px] opacity-80">{sharedCount}</span>
            </button>
          </nav>
        </div>
      </div>

      <div className="px-3 pt-3 space-y-2">
        <div className="px-2.5 py-2 rounded-lg bg-surface-container/70 border border-outline-variant/40 flex items-center gap-2">
          <Database className="w-3.5 h-3.5 text-primary shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-on-surface truncate">
              {storageMode === "supabase" ? "Supabase Postgres" : "Local JSON Store"}
            </p>
            <p className="text-[10px] text-secondary truncate">
              {storageMode === "supabase"
                ? "Cloud persistence active"
                : "Supabase-ready persistence"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-on-primary text-[12px] font-semibold shrink-0"
            style={{ backgroundColor: currentUser.avatarColor }}
          >
            {currentUser.initials}
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[13px] text-on-surface truncate font-semibold">
              {currentUser.name}
            </span>
            <span className="text-[11px] text-on-surface-variant truncate">
              {currentUser.email}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block fixed left-0 top-0 h-full w-[240px] bg-surface-container-low border-r border-outline-variant/30 z-40">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[240px] h-full bg-surface-container-low shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="lg:pl-[240px]">
        {/* Top Header */}
        <header className="fixed top-0 left-0 lg:left-[240px] right-0 h-14 bg-surface/85 backdrop-blur-xl border-b border-outline-variant/30 z-30 flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 text-on-surface-variant text-[13px] font-medium">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-on-surface hover:bg-surface-container"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="hidden sm:inline">Workspace</span>
            <ChevronRight className="w-4 h-4 hidden sm:inline" />
            <span className="text-on-surface font-semibold">{filterLabel}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/50 hover:bg-surface-container text-on-surface text-[13px] font-medium transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-secondary" />
              <span>Import</span>
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateDocument}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-[13px] font-medium shadow-xs transition-colors disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{creating ? "Creating..." : "New Document"}</span>
            </button>
            <AccountSwitcher currentUser={currentUser} compact />
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="pt-14 min-h-screen">
          <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-8">
            {/* Context Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6">
              <div>
                <div className="flex items-center gap-2.5 mb-1">
                  <h1 className="text-[24px] font-semibold text-on-surface tracking-tight">
                    {filterLabel}
                  </h1>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] bg-surface-container-high text-on-surface-variant font-medium">
                    {filteredDocuments.length} shown
                  </span>
                </div>
                <p className="text-[13px] text-on-surface-variant">
                  Create, edit, import (.txt, .md, .docx), and share collaborative team documents.
                </p>
              </div>

              <div className="flex sm:hidden items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/50 text-[13px] font-medium"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  disabled={creating}
                  onClick={handleCreateDocument}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-[13px] font-medium"
                >
                  <Plus className="w-4 h-4" />
                  <span>New</span>
                </button>
              </div>
            </div>

            {errorBanner && (
              <div className="mb-4 px-4 py-2.5 rounded-xl bg-error-container text-on-error-container text-[13px] flex items-center justify-between">
                <span>{errorBanner}</span>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="p-1 rounded hover:bg-black/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Filter & Control Toolbar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-2.5 bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-[0_1px_3px_rgba(0,0,0,0.03)] mb-6">
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: "all", label: "All Documents" },
                    { id: "owned", label: "Owned by Me" },
                    { id: "shared", label: "Shared with Me" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-all ${
                      filter === tab.id
                        ? "bg-secondary-container text-on-secondary-container font-semibold"
                        : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-medium"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter titles or owners... (⌘K)"
                    className="w-full bg-surface-container-low pl-8 pr-3 py-1.5 rounded-lg text-[13px] text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:bg-surface-container-lowest focus:ring-1 focus:ring-primary-container transition-all"
                  />
                </div>
                <div className="flex items-center bg-surface-container-low p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={`p-1.5 rounded-md transition-colors ${
                      viewMode === "list"
                        ? "bg-surface-container-lowest text-primary shadow-xs"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                    title="List View"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={`p-1.5 rounded-md transition-colors ${
                      viewMode === "grid"
                        ? "bg-surface-container-lowest text-primary shadow-xs"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                    title="Grid View"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Document List or Grid */}
            {filteredDocuments.length === 0 ? (
              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 p-12 text-center">
                <div className="w-11 h-11 rounded-xl bg-primary-fixed/60 text-primary flex items-center justify-center mx-auto mb-3">
                  <FileText className="w-5 h-5" />
                </div>
                {documents.length === 0 ? (
                  <>
                    <h2 className="text-[17px] font-semibold text-on-surface mb-1">
                      Welcome, {currentUser.name.split(" ")[0]} — your workspace is ready
                    </h2>
                    <p className="text-[13px] text-secondary mb-5 max-w-md mx-auto">
                      Start with a blank collaborative document or import an existing{" "}
                      <code className="font-mono text-[12px]">.txt</code>,{" "}
                      <code className="font-mono text-[12px]">.md</code>, or{" "}
                      <code className="font-mono text-[12px]">.docx</code> file.
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="text-[16px] font-semibold text-on-surface mb-1">
                      No matching documents
                    </h2>
                    <p className="text-[13px] text-secondary mb-5">
                      {query
                        ? "Try clearing your search filter or switching tabs."
                        : filter === "shared"
                        ? `No documents have been shared with ${currentUser.email} yet.`
                        : "You haven't created any documents yet."}
                    </p>
                  </>
                )}
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="px-3.5 py-2 rounded-lg border border-outline-variant/60 bg-surface-container-lowest hover:bg-surface-container text-[13px] font-medium"
                  >
                    Import File
                  </button>
                  <button
                    type="button"
                    disabled={creating}
                    onClick={handleCreateDocument}
                    className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-[13px] font-medium"
                  >
                    New Document
                  </button>
                </div>
              </div>
            ) : viewMode === "list" ? (
              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="grid grid-cols-12 px-4 py-2.5 text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider bg-surface-container-low">
                  <div className="col-span-12 sm:col-span-5">Title</div>
                  <div className="hidden sm:block sm:col-span-3">Access</div>
                  <div className="hidden sm:block sm:col-span-2">People</div>
                  <div className="hidden sm:block sm:col-span-2 text-right">
                    Modified
                  </div>
                </div>

                <div className="divide-y divide-outline-variant/20">
                  {filteredDocuments.map((doc) => {
                    const isRenaming = renamingId === doc.id;
                    const canEditDoc =
                      doc.access === "owner" || doc.access === "editor";
                    const canDeleteDoc = doc.access === "owner";

                    return (
                      <div
                        key={doc.id}
                        className="grid grid-cols-12 items-center px-4 py-3.5 hover:bg-surface-container/50 transition-colors group"
                      >
                        <div className="col-span-12 sm:col-span-5 flex items-center gap-3 min-w-0 pr-2">
                          <FileText className="w-4.5 h-4.5 text-primary shrink-0" />
                          <div className="min-w-0 flex-1">
                            {isRenaming ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  submitRename(doc.id);
                                }}
                                className="flex items-center gap-1"
                              >
                                <input
                                  autoFocus
                                  type="text"
                                  value={renameDraft}
                                  onChange={(e) =>
                                    setRenameDraft(e.target.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") setRenamingId(null);
                                  }}
                                  className="w-full px-2 py-0.5 rounded border border-primary-container bg-surface-container-lowest text-[13px] font-semibold focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  className="p-1 rounded text-primary hover:bg-primary-fixed"
                                  title="Save name"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            ) : (
                              <>
                                <Link
                                  href={`/docs/${doc.id}`}
                                  className="text-[13px] font-semibold text-on-surface hover:text-primary truncate block transition-colors"
                                >
                                  {doc.title}
                                </Link>
                                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                  <span className="text-[11px] text-secondary truncate">
                                    {doc.ownerId === currentUser.id
                                      ? "Owned by you"
                                      : `Owner: ${doc.owner.name}`}
                                  </span>
                                  {doc.sourceFileName && (
                                    <span className="px-1.5 py-0.2 rounded bg-surface-container text-[10px] font-mono text-on-surface-variant">
                                      {doc.sourceFileName}
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="hidden sm:flex sm:col-span-3 items-center">
                          {renderAccessBadge(doc)}
                        </div>

                        <div className="hidden sm:flex sm:col-span-2 items-center">
                          <div className="flex items-center -space-x-2">
                            <span
                              className="w-6 h-6 rounded-full flex items-center justify-center text-on-primary text-[10px] font-semibold ring-2 ring-surface-container-lowest"
                              style={{ backgroundColor: doc.owner.avatarColor }}
                              title={`Owner: ${doc.owner.name}`}
                            >
                              {doc.owner.initials}
                            </span>
                            {doc.shares.slice(0, 3).map((s) => (
                              <span
                                key={s.userId}
                                className="w-6 h-6 rounded-full flex items-center justify-center text-on-primary text-[10px] font-semibold ring-2 ring-surface-container-lowest"
                                style={{
                                  backgroundColor: s.user.avatarColor,
                                }}
                                title={`${s.user.name} (${s.role})`}
                              >
                                {s.user.initials}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="col-span-12 sm:col-span-2 flex items-center justify-between sm:justify-end gap-2 mt-2 sm:mt-0">
                          <span className="text-[11px] text-on-surface-variant whitespace-nowrap">
                            {formatRelativeTime(doc.updatedAt)}
                          </span>
                          <div className="flex items-center gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            {canEditDoc && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingId(doc.id);
                                  setRenameDraft(doc.title);
                                }}
                                className="p-1.5 rounded-md text-secondary hover:text-on-surface hover:bg-surface-container-high"
                                title="Rename document"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSharingDoc(doc)}
                              className="p-1.5 rounded-md text-secondary hover:text-on-surface hover:bg-surface-container-high"
                              title="Share & Permissions"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                            {canDeleteDoc && (
                              <button
                                type="button"
                                onClick={() => handleDelete(doc)}
                                className="p-1.5 rounded-md text-secondary hover:text-error hover:bg-error-container/50"
                                title="Delete document"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:border-primary-fixed-dim transition-colors flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="w-8 h-8 rounded-lg bg-primary-fixed/50 text-primary flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        {renderAccessBadge(doc)}
                      </div>
                      <Link
                        href={`/docs/${doc.id}`}
                        className="text-[15px] font-semibold text-on-surface hover:text-primary line-clamp-2 transition-colors"
                      >
                        {doc.title}
                      </Link>
                      <p className="text-[12px] text-secondary mt-1">
                        {doc.ownerId === currentUser.id
                          ? "Owned by you"
                          : `Owner: ${doc.owner.name}`}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-outline-variant/25 flex items-center justify-between text-[11px] text-secondary">
                      <span>{formatRelativeTime(doc.updatedAt)}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSharingDoc(doc)}
                          className="p-1 rounded hover:bg-surface-container text-secondary hover:text-on-surface"
                          title="Share"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                        {doc.access === "owner" && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc)}
                            className="p-1 rounded hover:bg-error-container/50 text-secondary hover:text-error"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Live Workspace Metrics */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/30 shadow-[0_1px_2px_rgba(0,0,0,0.02)] flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
                    Owned by You
                  </p>
                  <p className="text-[16px] text-on-surface font-semibold">
                    {ownedCount} document{ownedCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/30 shadow-[0_1px_2px_rgba(0,0,0,0.02)] flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-tertiary">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
                    Shared with You
                  </p>
                  <p className="text-[16px] text-on-surface font-semibold">
                    {sharedCount} document{sharedCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/30 shadow-[0_1px_2px_rgba(0,0,0,0.02)] flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-primary-container">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
                    Collaborators
                  </p>
                  <p className="text-[16px] text-on-surface font-semibold">
                    {uniqueCollaboratorsCount} teammate
                    {uniqueCollaboratorsCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {importOpen && (
        <ImportFileModal
          onClose={() => setImportOpen(false)}
          onCreated={(doc) => router.push(`/docs/${doc.id}`)}
        />
      )}

      {sharingDoc && (
        <ShareModal
          document={sharingDoc}
          currentUser={currentUser}
          onClose={() => setSharingDoc(null)}
          onUpdated={(updated) => {
            setSharingDoc(updated);
            setDocuments((prev) =>
              prev.map((d) => (d.id === updated.id ? updated : d))
            );
          }}
        />
      )}
    </div>
  );
}
