# Architecture Note — Ajaia Docs

## Stack & Prioritization

- **Framework**: Next.js `16.4.6` (App Router, `cacheComponents: true` with `<Suspense>` streaming boundaries and dynamic API Route Handlers using `connection()`).
- **Rich-Text Editor**: **TipTap v3** (`StarterKit`, `Placeholder`, `TaskList`, `TaskItem`) storing sanitized semantic HTML. TipTap provides reliable formatting primitives and clean undo/redo without building a custom `contentEditable` engine from scratch.
- **Database & Persistence**: **Supabase Postgres** with **Row Level Security (RLS)** behind a `DocumentRepository` interface (`lib/data/types.ts`), paired with a local JSON fallback (`lib/data/local-store.ts`) for offline testing.
- **File Ingestion**: `marked` for `.md`, `mammoth` for `.docx`, and escaping/paragraph splitting for `.txt`, all passed through `sanitizeRichHtml()` (`lib/import/sanitize.ts`) to strip `<script>`, `<iframe>`, `on*` event handlers, and `javascript:` URIs.

## Security & Sharing Model

- Lightweight email sign-in sets an `HttpOnly` session cookie (`ajaia_user_id`), avoiding password friction for rapid reviewer testing while keeping API endpoints protected (`requireSessionContext()`).
- Every Supabase request forwards `x-ajaia-user-id` to Postgres, where `private` schema `SECURITY DEFINER` helpers evaluate ownership and `document_shares` roles directly inside RLS policies (`documents_select`, `documents_insert`, `documents_update`, `documents_delete`, `document_shares_*`).
- A non-content RPC (`public.get_document_access_summary`) allows the UI to distinguish between an unknown document ID (`404`) and a restricted document (`403 Access Restricted`) without exposing document body content.

## Intentional Scope Cuts (Timebox Tradeoffs)

- **No CRDT / WebSocket live cursors**: Real-time multi-cursor editing adds substantial operational complexity; instead, we focused on rock-solid persistence, clear role enforcement, and smooth debounced auto-save.
- **No folder hierarchies, trash recovery, or inline comments**: Dropped decorative/secondary Stitch surfaces (`Templates`, `Trash`, `Favorites`, mock telemetry charts, inline comment cards) to ensure every visible control works end-to-end.
- **Demo email session vs full OAuth/Magic Links**: Kept email entry frictionless so reviewers can test multi-user sharing in seconds from one browser.

## What I Would Build Next (With 2–4 Additional Hours)

1. **Supabase Auth (Magic Link / OAuth)**: Replace cookie-based email entry with `auth.uid()` JWT verification in RLS.
2. **Real-Time Presence & Live Updates**: Use Supabase Realtime Broadcast/Postgres Changes to reflect concurrent edits and active viewer indicators.
3. **Document Version Snapshots**: Persist periodic revisions in a `document_versions` table with one-click restore.
4. **PDF Export & Richer Import**: Support printable PDF export and embedded image uploads via Supabase Storage.
