# Ajaia Docs — Lightweight Collaborative Document Editor

A focused, full-stack collaborative document workspace built with **Next.js 16 (App Router)**, **TipTap**, **Tailwind CSS**, and **Supabase (Postgres + Row Level Security)**.

## Core Capabilities

1. **Email Workspace Entry (`/login`)**:
   - Visitors sign in with any email address (and optional display name) to enter a clean, empty workspace.
   - Collaborators can switch between accounts or open shared links directly (`/docs/[id]` redirects to `/login?next=/docs/[id]` when unauthenticated).
2. **Document Creation & Rich-Text Editing**:
   - Create, rename inline, auto-save (`800ms` debounce) or manually save (`Cmd/Ctrl+S`), and delete owned documents.
   - TipTap editor supporting Headings (`H1`–`H3`), **Bold**, *Italic*, Underline, Strikethrough, Inline Code, Bulleted Lists, Numbered Lists, Checklists, Blockquotes, Code Blocks, Undo/Redo, live word count, and `.md` export.
3. **File Upload & Import**:
   - Supports **`.txt`**, **`.md`**, and **`.docx`** files up to **5 MB** (`MAX_UPLOAD_BYTES = 5 * 1024 * 1024`).
   - Unsupported file types, empty files, corrupted `.docx` archives, and oversized payloads return structured `400`/`413` validation errors.
   - Two import modes: **Create as new document** or **Append into current document**.
4. **Sharing & Access Control**:
   - Clear distinction between **Owner**, **Shared · Can edit**, and **Shared · View only** documents in both the Dashboard and Editor.
   - Owners can invite collaborators by email, switch roles (`Can edit` / `Can view`), and revoke access.
   - Enforced both in Next.js API Route Handlers and in Postgres via Supabase Row Level Security (`public.app_users`, `public.documents`, `public.document_shares`).

---

## Local Setup & Running

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Storage (Optional: Supabase vs Local JSON Fallback)

- **Local fallback (zero config):** Leave `.env.local` unset to persist data automatically to `.data/ajaia-store.json`.
- **Supabase Postgres (recommended for production/Netlify):**
  1. Run [`supabase/schema.sql`](./supabase/schema.sql) in your Supabase SQL Editor.
  2. Copy `.env.example` to `.env.local` and fill in:
     ```env
     NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
     NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
     NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
     ```

### 3. Run Locally & Verify Tests

```bash
npm test        # Vitest unit & repository integration tests
npm run lint    # ESLint checks
npm run dev     # Start local dev server at http://localhost:3000
```

---

## Testing Sharing Flows (Reviewer Guide)

1. Open `/` — you will be redirected to `/login`.
2. Sign in with **User A** (e.g. `alex@ajaia.io`). You start with an empty workspace.
3. Create a document (or import a `.md` / `.txt` / `.docx` file) and edit its content.
4. Click **Share**, invite **User B** (e.g. `maya@ajaia.io`) with **Can view** or **Can edit**.
5. Use the **Account Switcher** in the top-right header to switch to `maya@ajaia.io` and verify:
   - The document appears under **Shared with Me** with the corresponding access badge.
   - **Can view** locks editing controls and rejects `PATCH` requests with `403`.
   - Switching to an uninvited third email (e.g. `sarah@ajaia.io`) blocks access (`403 Access Restricted`).

---

## Deploying to Netlify

1. Connect the GitHub repository (`ajaia`) in Netlify (`netlify.toml` is pre-configured with `NODE_VERSION = "22"` and `npm run build`).
2. Add the Supabase environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) in **Site configuration -> Environment variables**.
3. Deploy — Netlify's Next.js runtime handles App Router pages and `/api/*` route handlers automatically.
