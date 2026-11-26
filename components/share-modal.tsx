"use client";

import { useState } from "react";
import {
  Check,
  Info,
  Link2,
  Lock,
  UserPlus,
  X,
} from "lucide-react";
import { useRecentAccounts } from "@/lib/recent-accounts";
import type { DocumentWithAccess, ShareRole, User } from "@/lib/data/types";

interface ShareModalProps {
  document: DocumentWithAccess;
  currentUser: User;
  onClose: () => void;
  onUpdated: (doc: DocumentWithAccess) => void;
}

export function ShareModal({
  document: doc,
  currentUser,
  onClose,
  onUpdated,
}: ShareModalProps) {
  const recentAccounts = useRecentAccounts();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isOwner = doc.ownerId === currentUser.id;

  const existingEmails = new Set([
    doc.owner.email.toLowerCase(),
    ...doc.shares.map((s) => s.user.email.toLowerCase()),
  ]);
  const suggestions = recentAccounts.filter(
    (u) => !existingEmails.has(u.email.toLowerCase())
  );

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !isOwner) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to share document.");
        return;
      }
      setEmail("");
      onUpdated(data.document);
    } catch {
      setError("Network error while updating sharing permissions.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(targetEmail: string, nextRole: ShareRole) {
    if (!isOwner) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to update role.");
        return;
      }
      onUpdated(data.document);
    } catch {
      setError("Network error while updating collaborator role.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(userId: string) {
    if (!isOwner) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/documents/${doc.id}/shares?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to remove collaborator.");
        return;
      }
      onUpdated(data.document);
    } catch {
      setError("Network error while removing collaborator.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyLink() {
    const shareUrl = `${window.location.origin}/docs/${doc.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(`Copy this URL manually: ${shareUrl}`);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] bg-surface-container-lowest rounded-2xl shadow-[0_12px_24px_-4px_rgba(17,24,39,0.12)] border border-outline-variant/50 overflow-hidden text-on-surface"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-outline-variant/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary-fixed/60 flex items-center justify-center text-primary shrink-0">
              <UserPlus className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="share-modal-title"
                className="text-[16px] font-semibold text-on-surface leading-tight truncate"
              >
                Share &ldquo;{doc.title}&rdquo;
              </h2>
              <p className="text-[12px] text-secondary mt-0.5">
                Manage team access and permissions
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
          {isOwner ? (
            <form onSubmit={handleInvite} className="space-y-2.5">
              <div className="flex gap-2">
                <div className="relative flex-1 flex items-center border border-outline-variant/60 rounded-lg px-3 py-1.5 focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary-container transition-all bg-surface-container-lowest">
                  <span className="text-outline text-[13px] mr-1.5">@</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Add teammate email..."
                    className="w-full text-[13px] text-on-surface bg-transparent border-none outline-none placeholder:text-outline"
                  />
                </div>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as ShareRole)}
                  aria-label="Permission role"
                  className="px-2.5 py-2 rounded-lg border border-outline-variant/60 bg-surface-container-low text-on-surface text-[13px] font-medium focus:outline-none focus:border-primary-container"
                >
                  <option value="editor">Can edit</option>
                  <option value="viewer">Can view</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting || !email.trim()}
                  className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-[13px] font-medium shadow-sm transition-colors disabled:opacity-50"
                >
                  Share
                </button>
              </div>

              {suggestions.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-secondary">
                    Recent:
                  </span>
                  {suggestions.map((u) => (
                    <button
                      key={u.email}
                      type="button"
                      onClick={() => setEmail(u.email)}
                      className="px-2 py-0.5 rounded-full bg-surface-container-low hover:bg-surface-container text-on-surface-variant text-[11px] font-medium transition-colors"
                    >
                      {u.email}
                    </button>
                  ))}
                </div>
              )}
            </form>
          ) : (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-container-low border border-outline-variant/40 text-[12px] text-on-surface-variant">
              <Lock className="w-4 h-4 text-primary shrink-0" />
              <span>
                Only the document owner (<strong>{doc.owner.name}</strong>) can
                invite or remove collaborators.
              </span>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-[12px]">
              {error}
            </div>
          )}

          {/* People with access */}
          <div>
            <div className="text-[11px] uppercase tracking-wider font-semibold text-secondary mb-3">
              People with access
            </div>
            <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
              {/* Owner row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-on-primary font-medium text-[12px] shrink-0"
                    style={{ backgroundColor: doc.owner.avatarColor }}
                  >
                    {doc.owner.initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-on-surface truncate">
                        {doc.owner.name}
                      </span>
                      {doc.owner.id === currentUser.id && (
                        <span className="px-1.5 py-0.5 rounded bg-surface-container text-secondary text-[10px] font-medium">
                          You
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] text-secondary truncate block">
                      {doc.owner.email}
                    </span>
                  </div>
                </div>
                <span className="text-[12px] font-medium text-secondary px-2 py-1 shrink-0">
                  Owner
                </span>
              </div>

              {/* Collaborator rows */}
              {doc.shares.map((share) => (
                <div
                  key={share.userId}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-on-primary font-medium text-[12px] shrink-0"
                      style={{ backgroundColor: share.user.avatarColor }}
                    >
                      {share.user.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-on-surface truncate">
                          {share.user.name}
                        </span>
                        {share.user.id === currentUser.id && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-container text-secondary text-[10px] font-medium">
                            You
                          </span>
                        )}
                      </div>
                      <span className="text-[12px] text-secondary truncate block">
                        {share.user.email}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isOwner ? (
                      <>
                        <select
                          value={share.role}
                          disabled={submitting}
                          onChange={(e) =>
                            handleRoleChange(
                              share.user.email,
                              e.target.value as ShareRole
                            )
                          }
                          aria-label={`Permission for ${share.user.name}`}
                          className="px-2 py-1 rounded-md text-[12px] font-medium text-on-surface bg-surface-container-low hover:bg-surface-container border border-outline-variant/50 focus:outline-none"
                        >
                          <option value="editor">Can edit</option>
                          <option value="viewer">Can view</option>
                        </select>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleRemove(share.userId)}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-secondary hover:text-error hover:bg-error-container/50 transition-colors"
                          title={`Remove ${share.user.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <span className="text-[12px] font-medium text-secondary px-2 py-1">
                        {share.role === "editor" ? "Can edit" : "Can view"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Link sharing utility */}
          <div className="pt-3 border-t border-outline-variant/30 flex items-center justify-between gap-2">
            <div>
              <div className="text-[12px] font-medium text-on-surface">
                Direct document link
              </div>
              <div className="text-[11px] text-secondary">
                Accessible only to owner and invited collaborators
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline-variant/60 hover:bg-surface-container-low text-[12px] font-medium text-on-surface transition-colors shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-primary" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Copy link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-surface-container-low/70 border-t border-outline-variant/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-secondary">
            <Info className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="text-[11px]">
              Tip: Share with any email, then switch accounts from top-right to preview access.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 hover:bg-surface-container text-on-surface text-[13px] font-medium shadow-xs transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
