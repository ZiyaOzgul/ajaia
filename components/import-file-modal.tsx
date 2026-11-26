"use client";

import { useState, useRef } from "react";
import { CloudUpload, FileDown, FileText, Info, Upload, X } from "lucide-react";
import type { DocumentWithAccess } from "@/lib/data/types";

interface ImportFileModalProps {
  currentDocumentId?: string;
  canAppend?: boolean;
  onClose: () => void;
  onCreated: (doc: DocumentWithAccess) => void;
  onAppended?: (doc: DocumentWithAccess, appendedHtml: string) => void;
}

const ALLOWED_EXTENSIONS = [".txt", ".md", ".docx"];
const MAX_BYTES = 5 * 1024 * 1024;

export function ImportFileModal({
  currentDocumentId,
  canAppend = false,
  onClose,
  onCreated,
  onAppended,
}: ImportFileModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"create" | "append">("create");
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function validateAndSelectFile(file: File | undefined | null) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasValidExt) {
      setError(
        `Unsupported file type. Please choose a .txt, .md, or .docx file.`
      );
      setSelectedFile(null);
      return;
    }
    if (file.size === 0) {
      setError("The selected file is empty.");
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("File exceeds the 5 MB limit.");
      setSelectedFile(null);
      return;
    }
    setError(null);
    setSelectedFile(file);
  }

  async function handleSubmit() {
    if (!selectedFile) {
      setError("Please select a .md, .txt, or .docx file first.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("mode", mode);
      if (mode === "append" && currentDocumentId) {
        formData.append("documentId", currentDocumentId);
      }

      const res = await fetch("/api/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to import file.");
        return;
      }

      if (mode === "append" && onAppended) {
        onAppended(data.document, data.appendedHtml ?? "");
      } else {
        onCreated(data.document);
      }
      onClose();
    } catch {
      setError("Network error while importing file.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] bg-surface-container-lowest rounded-2xl shadow-[0_12px_24px_-4px_rgba(17,24,39,0.12)] border border-outline-variant/50 overflow-hidden text-on-surface"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-outline-variant/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary-fixed/60 flex items-center justify-center text-primary">
              <Upload className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2
                id="import-modal-title"
                className="text-[16px] font-semibold text-on-surface leading-tight"
              >
                Import a File
              </h2>
              <p className="text-[12px] text-secondary mt-0.5">
                Turn a local file into editable rich text.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.docx"
            className="hidden"
            onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
          />

          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              validateAndSelectFile(e.dataTransfer.files?.[0]);
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
              dragging
                ? "border-primary-container bg-primary-fixed/40"
                : "border-primary-fixed-dim bg-surface-container-low/70 hover:border-primary-container hover:bg-surface-container-low"
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-surface-container-lowest shadow-xs flex items-center justify-center text-primary-container mx-auto mb-2.5">
              <CloudUpload className="w-5 h-5" />
            </div>
            <p className="text-[14px] font-medium text-on-surface mb-1.5">
              Drag and drop a file here, or click to browse
            </p>
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {ALLOWED_EXTENSIONS.map((ext) => (
                <span
                  key={ext}
                  className="px-2 py-0.5 rounded-md bg-surface-container-lowest border border-outline-variant/50 text-on-surface-variant font-mono text-[11px] font-medium"
                >
                  {ext}
                </span>
              ))}
              <span className="text-secondary text-[11px] ml-1">Up to 5 MB</span>
            </div>
          </div>

          {selectedFile && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-primary-fixed/40 border border-primary-fixed-dim">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[13px] font-medium text-on-surface truncate">
                  {selectedFile.name}
                </span>
              </div>
              <span className="text-[11px] text-secondary shrink-0">
                {(selectedFile.size / 1024).toFixed(1)} KB
              </span>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-[12px]">
              {error}
            </div>
          )}

          {/* Import Target */}
          <div>
            <div className="text-[11px] uppercase tracking-wider font-semibold text-secondary mb-2.5">
              Import Target
            </div>
            <div className="space-y-2.5">
              <label
                onClick={() => setMode("create")}
                className={`border rounded-xl p-3.5 flex items-start gap-3 cursor-pointer transition-colors block ${
                  mode === "create"
                    ? "border-primary-container bg-primary-fixed/30"
                    : "border-outline-variant/60 hover:border-outline"
                }`}
              >
                <div
                  className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    mode === "create"
                      ? "border-primary-container"
                      : "border-outline-variant"
                  }`}
                >
                  {mode === "create" && (
                    <div className="w-2 h-2 rounded-full bg-primary-container" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="text-[13px] font-semibold text-on-surface leading-snug">
                    Create as new document
                  </div>
                  <div className="text-[12px] text-secondary mt-0.5">
                    Generates a fresh workspace document ready for editing
                  </div>
                </div>
              </label>

              {currentDocumentId && canAppend && (
                <label
                  onClick={() => setMode("append")}
                  className={`border rounded-xl p-3.5 flex items-start gap-3 cursor-pointer transition-colors block ${
                    mode === "append"
                      ? "border-primary-container bg-primary-fixed/30"
                      : "border-outline-variant/60 hover:border-outline"
                  }`}
                >
                  <div
                    className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      mode === "append"
                        ? "border-primary-container"
                        : "border-outline-variant"
                    }`}
                  >
                    {mode === "append" && (
                      <div className="w-2 h-2 rounded-full bg-primary-container" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="text-[13px] font-semibold text-on-surface leading-snug">
                      Append into current document
                    </div>
                    <div className="text-[12px] text-secondary mt-0.5">
                      Inserts parsed content at the end of this draft
                    </div>
                  </div>
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-surface-container-low/70 border-t border-outline-variant/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-secondary">
            <Info className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="text-[11px]">
              Supports .txt, .md, and .docx formatting.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-lowest hover:bg-surface-container text-on-surface text-[13px] font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || !selectedFile}
              onClick={handleSubmit}
              className="px-4 py-1.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-[13px] font-medium shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{submitting ? "Importing..." : "Import Document"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
