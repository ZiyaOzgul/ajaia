const DANGEROUS_BLOCK_TAGS =
  /<\s*(script|style|iframe|object|embed|form|meta|link)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DANGEROUS_SELF_CLOSING_TAGS =
  /<\s*(script|style|iframe|object|embed|meta|link|base)\b[^>]*\/?>/gi;

/**
 * Strips executable HTML (script/iframe/style tags, event handlers, javascript: URIs)
 * while preserving semantic rich-text tags produced by TipTap, marked, and mammoth.
 */
export function sanitizeRichHtml(html: string): string {
  if (!html) return "<p></p>";

  let clean = html
    .replace(DANGEROUS_BLOCK_TAGS, "")
    .replace(DANGEROUS_SELF_CLOSING_TAGS, "");

  // Strip inline event handlers such as onclick="..." or onerror=...
  clean = clean.replace(
    /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ""
  );

  // Neutralize javascript: or data:text/html URLs inside href/src attributes
  clean = clean.replace(
    /\s+(href|src)\s*=\s*(?:"\s*(?:javascript:|data:text\/html)[^"]*"|'\s*(?:javascript:|data:text\/html)[^']*')/gi,
    ' $1="#"'
  );

  const trimmed = clean.trim();
  return trimmed.length > 0 ? trimmed : "<p></p>";
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
