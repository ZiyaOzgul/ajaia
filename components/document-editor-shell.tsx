"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import {
  AlertCircle,
  ArrowLeft,
  Bold,
  CheckCircle2,
  CheckSquare,
  Cloud,
  Code,
  Download,
  Eye,
  FileCode2,
  FileText,
  Italic,
  List,
  ListOrdered,
  Lock,
  Quote,
  Redo2,
  Save,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  Upload,
  UserPlus,
} from "lucide-react";
import { AccountSwitcher } from "./account-switcher";
import { ImportFileModal } from "./import-file-modal";
import { ShareModal } from "./share-modal";
import { formatRelativeTime, getTextStats, htmlToMarkdown } from "@/lib/format";
import type { DocumentWithAccess, User } from "@/lib/data/types";

interface DocumentEditorShellProps {
  initialDocument: DocumentWithAccess | null;
  documentId: string;
  currentUser: User;
}

type SaveState = "saved" | "saving" | "unsaved" | "error";

export function DocumentEditorShell({
  initialDocument,
  documentId,
  currentUser,
}: DocumentEditorShellProps) {
  const router = useRouter();
  const [doc, setDoc] = useState<DocumentWithAccess | null>(initialDocument);
  const [title, setTitle] = useState(initialDocument?.title ?? "");
  const [content, setContent] = useState(initialDocument?.content ?? "<p></p>");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [, setToolbarTick] = useState(0);

  const canEdit = doc?.access === "owner" || doc?.access === "editor";
  const hasAccess = doc !== null && doc.access !== "none";

  const latestTitleRef = useRef(title);
  const latestContentRef = useRef(content);
  const dirtyRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistDocument = useCallback(
    async (nextTitle: string, nextContent: string) => {
      if (!doc || !canEdit) return;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      setSaveState("saving");
      setSaveError(null);

      try {
        const res = await fetch(`/api/documents/${doc.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: nextTitle,
            content: nextContent,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setSaveState("error");
          setSaveError(data.error || "Could not save changes.");
          return;
        }
        dirtyRef.current = false;
        setDoc(data.document);
        setSaveState("saved");
      } catch {
        setSaveState("error");
        setSaveError("Network error while saving.");
      }
    },
    [doc, canEdit]
  );

  const scheduleAutoSave = useCallback(() => {
    if (!canEdit) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      void persistDocument(latestTitleRef.current, latestContentRef.current);
    }, 800);
  }, [canEdit, persistDocument]);

  const editor = useEditor({
    immediatelyRender: false,
    editable: Boolean(canEdit),
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: "Start writing your document...",
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
    ],
    content: initialDocument?.content ?? "<p></p>",
    onTransaction: () => {
      setToolbarTick((t) => t + 1);
    },
    onSelectionUpdate: () => {
      setToolbarTick((t) => t + 1);
    },
    onUpdate: ({ editor: ed }) => {
      const nextHtml = ed.getHTML();
      latestContentRef.current = nextHtml;
      setContent(nextHtml);
      dirtyRef.current = true;
      setSaveState("unsaved");
      scheduleAutoSave();
    },
  });

  // Keep editor editability synchronized
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(Boolean(canEdit));
  }, [editor, canEdit]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Cmd/Ctrl+S manual save shortcut
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (canEdit) {
          void persistDocument(latestTitleRef.current, latestContentRef.current);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canEdit, persistDocument]);

  const stats = useMemo(() => getTextStats(content), [content]);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    latestTitleRef.current = nextTitle;
    if (!canEdit) return;
    dirtyRef.current = true;
    setSaveState("unsaved");
    scheduleAutoSave();
  }

  function handleExportMarkdown() {
    if (!doc) return;
    const md = htmlToMarkdown(title || doc.title, content);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const safeName = (title || doc.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    link.download = `${safeName || "document"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const activeHeadingValue = editor?.isActive("heading", { level: 1 })
    ? "h1"
    : editor?.isActive("heading", { level: 2 })
    ? "h2"
    : editor?.isActive("heading", { level: 3 })
    ? "h3"
    : "p";

  function handleHeadingSelect(val: string) {
    if (!editor || !canEdit) return;
    const chain = editor.chain().focus();
    if (val === "p") {
      chain.setParagraph().run();
    } else if (val === "h1") {
      chain.toggleHeading({ level: 1 }).run();
    } else if (val === "h2") {
      chain.toggleHeading({ level: 2 }).run();
    } else if (val === "h3") {
      chain.toggleHeading({ level: 3 }).run();
    }
  }

  if (!doc) {
    return (
      <div className="min-h-screen bg-surface flex flex-col">
        <header className="h-14 px-5 bg-surface-container-lowest/95 border-b border-outline-variant/30 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-[13px] font-medium text-on-surface-variant hover:text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Docs</span>
          </Link>
          <AccountSwitcher currentUser={currentUser} />
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-8 text-center shadow-sm">
            <div className="w-11 h-11 rounded-xl bg-error-container text-on-error-container flex items-center justify-center mx-auto mb-3">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h1 className="text-[18px] font-semibold text-on-surface mb-1">
              Document not found
            </h1>
            <p className="text-[13px] text-secondary mb-5">
              No document exists with ID <code className="font-mono">{documentId}</code>.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-[13px] font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Workspace</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-surface flex flex-col">
        <header className="h-14 px-5 bg-surface-container-lowest/95 border-b border-outline-variant/30 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-[13px] font-medium text-on-surface-variant hover:text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Docs</span>
          </Link>
          <AccountSwitcher currentUser={currentUser} />
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-8 text-center shadow-sm">
            <div className="w-11 h-11 rounded-xl bg-primary-fixed text-primary flex items-center justify-center mx-auto mb-3">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-[18px] font-semibold text-on-surface mb-1.5">
              Access Restricted
            </h1>
            <p className="text-[13px] text-secondary mb-5">
              You are signed in as <strong>{currentUser.name}</strong> ({currentUser.email}), who has not been granted access to{" "}
              <strong>&ldquo;{doc.title}&rdquo;</strong>. Switch accounts in the top-right or ask {doc.owner.name} to share it with you.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-[13px] font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to All Documents</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      {/* Top Document Bar */}
      <header className="fixed top-0 left-0 right-0 z-30 h-14 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant/30 shadow-[0_1px_8px_rgba(0,0,0,0.03)]">
        <div className="h-14 w-full px-4 sm:px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors text-[12px] font-semibold shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Docs</span>
            </Link>
            <div className="h-4 w-px bg-outline-variant/60 shrink-0" />
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-md bg-primary-container text-on-primary flex items-center justify-center shrink-0">
                <FileText className="w-3.5 h-3.5" />
              </div>
              <input
                type="text"
                value={title}
                readOnly={!canEdit}
                onChange={(e) => handleTitleChange(e.target.value)}
                onBlur={() => {
                  if (canEdit && dirtyRef.current) {
                    void persistDocument(
                      latestTitleRef.current,
                      latestContentRef.current
                    );
                  }
                }}
                aria-label="Document title"
                className={`text-[13px] font-semibold text-on-surface bg-transparent px-2 py-1 rounded-md min-w-[120px] max-w-[240px] sm:max-w-[320px] truncate focus:outline-none ${
                  canEdit
                    ? "hover:bg-surface-container focus:bg-surface-container-low focus:ring-1 focus:ring-primary-container"
                    : "cursor-default"
                }`}
              />
            </div>

            {doc.access === "owner" ? (
              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-[11px] font-medium shrink-0">
                Owner
              </span>
            ) : doc.access === "editor" ? (
              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full bg-primary-fixed text-primary text-[11px] font-medium shrink-0">
                Shared · Can edit
              </span>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed text-[11px] font-medium shrink-0">
                <Eye className="w-3 h-3" />
                View only
              </span>
            )}
          </div>

          {/* Save Status */}
          <div className="hidden lg:flex items-center gap-1.5 text-[12px] text-secondary shrink-0">
            {saveState === "saving" ? (
              <>
                <Cloud className="w-4 h-4 text-primary animate-pulse" />
                <span>Saving...</span>
              </>
            ) : saveState === "unsaved" ? (
              <button
                type="button"
                onClick={() =>
                  void persistDocument(
                    latestTitleRef.current,
                    latestContentRef.current
                  )
                }
                className="flex items-center gap-1 text-on-surface hover:text-primary font-medium"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Unsaved · Save now</span>
              </button>
            ) : saveState === "error" ? (
              <button
                type="button"
                onClick={() =>
                  void persistDocument(
                    latestTitleRef.current,
                    latestContentRef.current
                  )
                }
                className="flex items-center gap-1 text-error font-medium"
              >
                <AlertCircle className="w-4 h-4" />
                <span>{saveError || "Retry save"}</span>
              </button>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-primary" />
                <span>Saved</span>
              </>
            )}
          </div>

          {/* Global Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-on-surface bg-surface-container-lowest border border-outline-variant/50 hover:bg-surface-container transition-colors"
              title="Download as Markdown (.md)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium text-on-surface bg-surface-container-lowest border border-outline-variant/50 hover:bg-surface-container transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import File</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-medium text-on-primary bg-primary-container hover:bg-primary shadow-xs transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>

            <AccountSwitcher currentUser={currentUser} />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full pt-14 bg-surface min-h-screen">
        {/* Sticky Formatting Toolbar OR View-Only Banner */}
        {canEdit ? (
          <aside
            aria-label="Formatting Toolbar"
            className="sticky top-14 z-20 w-full py-2.5 px-4 bg-surface/90 backdrop-blur-md flex justify-center items-center"
          >
            <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-lg shadow-xs px-2.5 py-1.5 flex items-center gap-1 max-w-full overflow-x-auto">
              <select
                value={activeHeadingValue}
                onChange={(e) => handleHeadingSelect(e.target.value)}
                aria-label="Text style"
                className="px-2 py-1 rounded-md text-[12px] font-semibold text-on-surface bg-transparent hover:bg-surface-container focus:outline-none cursor-pointer"
              >
                <option value="p">Normal Text</option>
                <option value="h1">Heading 1</option>
                <option value="h2">Heading 2</option>
                <option value="h3">Heading 3</option>
              </select>

              <div className="h-4 w-px bg-outline-variant/60 mx-1" />

              <ToolbarButton
                active={Boolean(editor?.isActive("bold"))}
                onClick={() => editor?.chain().focus().toggleBold().run()}
                title="Bold (Cmd+B)"
              >
                <Bold className="w-3.5 h-3.5" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("italic"))}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
                title="Italic (Cmd+I)"
              >
                <Italic className="w-3.5 h-3.5" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("underline"))}
                onClick={() => editor?.chain().focus().toggleUnderline().run()}
                title="Underline (Cmd+U)"
              >
                <UnderlineIcon className="w-3.5 h-3.5" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("strike"))}
                onClick={() => editor?.chain().focus().toggleStrike().run()}
                title="Strikethrough"
              >
                <Strikethrough className="w-3.5 h-3.5" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("code"))}
                onClick={() => editor?.chain().focus().toggleCode().run()}
                title="Inline Code"
              >
                <Code className="w-3.5 h-3.5" />
              </ToolbarButton>

              <div className="h-4 w-px bg-outline-variant/60 mx-1" />

              <ToolbarButton
                active={Boolean(editor?.isActive("bulletList"))}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
                title="Bulleted List"
              >
                <List className="w-4 h-4" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("orderedList"))}
                onClick={() =>
                  editor?.chain().focus().toggleOrderedList().run()
                }
                title="Numbered List"
              >
                <ListOrdered className="w-4 h-4" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("taskList"))}
                onClick={() => editor?.chain().focus().toggleTaskList().run()}
                title="Checklist"
              >
                <CheckSquare className="w-3.5 h-3.5" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("blockquote"))}
                onClick={() => editor?.chain().focus().toggleBlockquote().run()}
                title="Blockquote"
              >
                <Quote className="w-3.5 h-3.5" />
              </ToolbarButton>

              <ToolbarButton
                active={Boolean(editor?.isActive("codeBlock"))}
                onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
                title="Code Block"
              >
                <FileCode2 className="w-3.5 h-3.5" />
              </ToolbarButton>

              <div className="h-4 w-px bg-outline-variant/60 mx-1" />

              <ToolbarButton
                active={false}
                disabled={!editor?.can().undo()}
                onClick={() => editor?.chain().focus().undo().run()}
                title="Undo (Cmd+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </ToolbarButton>

              <ToolbarButton
                active={false}
                disabled={!editor?.can().redo()}
                onClick={() => editor?.chain().focus().redo().run()}
                title="Redo (Cmd+Shift+Z)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </ToolbarButton>

              <div className="h-4 w-px bg-outline-variant/60 mx-1" />

              <button
                type="button"
                onClick={() =>
                  void persistDocument(
                    latestTitleRef.current,
                    latestContentRef.current
                  )
                }
                className="flex items-center gap-1 px-2.5 h-7 rounded text-[12px] font-medium text-primary hover:bg-primary-fixed/50 transition-colors"
                title="Save (Cmd+S)"
              >
                <Save className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Save</span>
              </button>
            </div>
          </aside>
        ) : (
          <div className="sticky top-14 z-20 w-full py-2 px-4 flex justify-center">
            <div className="px-4 py-2 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed border border-tertiary-fixed-dim text-[12px] font-medium flex items-center gap-2 shadow-xs">
              <Eye className="w-4 h-4 shrink-0" />
              <span>
                View-only access — Ask <strong>{doc.owner.name}</strong> for
                edit permission to modify this document.
              </span>
            </div>
          </div>
        )}

        {/* Editorial Paper Canvas */}
        <div className="w-full py-6 sm:py-8 px-4 sm:px-6 flex justify-center">
          <article className="w-full max-w-[780px] bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-[0_1px_3px_rgba(0,0,0,0.03),0_1px_2px_-1px_rgba(0,0,0,0.02)] px-6 py-10 sm:px-12 sm:py-14 md:px-16 md:py-16">
            {/* Document Meta & Editable Headline */}
            <header className="mb-8 pb-6 border-b border-outline-variant/25">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="px-2.5 py-0.5 rounded-md bg-surface-container text-[11px] font-medium text-secondary">
                  Owner: {doc.owner.name}
                </span>
                {doc.sourceFileName && (
                  <span className="px-2.5 py-0.5 rounded-md bg-primary-fixed/50 text-primary font-mono text-[11px] font-medium">
                    Imported: {doc.sourceFileName}
                  </span>
                )}
              </div>

              <input
                type="text"
                value={title}
                readOnly={!canEdit}
                onChange={(e) => handleTitleChange(e.target.value)}
                onBlur={() => {
                  if (canEdit && dirtyRef.current) {
                    void persistDocument(
                      latestTitleRef.current,
                      latestContentRef.current
                    );
                  }
                }}
                placeholder="Untitled Document"
                aria-label="Document headline"
                className="w-full text-[30px] sm:text-[34px] font-bold leading-tight tracking-[-0.025em] text-on-surface bg-transparent border-none outline-none placeholder:text-outline mb-3"
              />

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-secondary">
                <span>
                  Updated {formatRelativeTime(doc.updatedAt)} by{" "}
                  {doc.lastEditedBy.name}
                </span>
                <span className="text-outline-variant">•</span>
                <span>{stats.readMinutes} min read</span>
                <span className="text-outline-variant">•</span>
                <span>{stats.words} words</span>
                <span className="text-outline-variant">•</span>
                <span>
                  {doc.shares.length + 1} participant
                  {doc.shares.length === 0 ? "" : "s"}
                </span>
              </div>
            </header>

            {/* Rich-Text TipTap Editor */}
            <div className="ajaia-editor">
              <EditorContent editor={editor} />
            </div>

            {/* Canvas Footer */}
            <footer className="pt-8 mt-10 border-t border-outline-variant/25 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-secondary">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                <span>
                  {saveState === "saving"
                    ? "Saving changes..."
                    : saveState === "unsaved"
                    ? "Unsaved changes (Cmd+S to save)"
                    : "Persisted to workspace storage"}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span>{stats.words} words</span>
                <span>{stats.characters} characters</span>
              </div>
            </footer>
          </article>
        </div>
      </main>

      {shareOpen && (
        <ShareModal
          document={doc}
          currentUser={currentUser}
          onClose={() => setShareOpen(false)}
          onUpdated={(updated) => setDoc(updated)}
        />
      )}

      {importOpen && (
        <ImportFileModal
          currentDocumentId={doc.id}
          canAppend={Boolean(canEdit)}
          onClose={() => setImportOpen(false)}
          onCreated={(created) => router.push(`/docs/${created.id}`)}
          onAppended={(updated, appendedHtml) => {
            setDoc(updated);
            if (editor && appendedHtml) {
              editor.commands.setContent(updated.content, {
                emitUpdate: false,
              });
              latestContentRef.current = updated.content;
              setContent(updated.content);
              dirtyRef.current = false;
              setSaveState("saved");
            }
          }}
        />
      )}
    </div>
  );
}

function ToolbarButton({
  active,
  disabled = false,
  onClick,
  title,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`w-7 h-7 rounded flex items-center justify-center transition-colors shrink-0 disabled:opacity-35 ${
        active
          ? "bg-primary-fixed text-primary shadow-[inset_0_0_0_1px_rgba(53,37,205,0.22)]"
          : "text-secondary hover:bg-surface-container hover:text-on-surface"
      }`}
    >
      {children}
    </button>
  );
}
