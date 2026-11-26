import type { AccessLevel, ShareRole } from "./types";

/**
 * Computes the effective access level a given user has for a document.
 */
export function getDocumentAccess(
  doc: { ownerId: string; shares: { userId: string; role: ShareRole }[] },
  userId: string
): AccessLevel {
  if (!userId) return "none";
  if (doc.ownerId === userId) return "owner";
  const share = doc.shares.find((item) => item.userId === userId);
  return share ? share.role : "none";
}

export function canView(access: AccessLevel): boolean {
  return access === "owner" || access === "editor" || access === "viewer";
}

export function canEdit(access: AccessLevel): boolean {
  return access === "owner" || access === "editor";
}

export function canManageShares(access: AccessLevel): boolean {
  return access === "owner";
}

export function canDelete(access: AccessLevel): boolean {
  return access === "owner";
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

/**
 * Normalizes document titles: trims whitespace, caps length at 160 chars,
 * and falls back to "Untitled Document" when empty.
 */
export function normalizeTitle(title: string): string {
  const trimmed = title.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return "Untitled Document";
  }
  return trimmed.slice(0, 160);
}

/**
 * Derives initials and a deterministic display name from an email if none is provided.
 */
export function deriveUserIdentity(email: string, providedName?: string) {
  const cleanEmail = email.trim().toLowerCase();
  const rawName =
    providedName?.trim() ||
    cleanEmail
      .split("@")[0]
      .replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase());

  const parts = rawName.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : rawName.slice(0, 2).toUpperCase();

  return {
    name: rawName,
    email: cleanEmail,
    initials: initials || "AJ",
  };
}
