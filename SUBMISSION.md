# Submission Checklist — Ajaia Docs

## Included Files & Deliverables
- **Source Code**: Full Next.js 16 + TypeScript + TipTap + Supabase application (`app/`, `components/`, `lib/`, `supabase/`, `tests/`).
- **Setup & Run Instructions**: [`README.md`](./README.md)
- **Architecture Note**: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- **AI Workflow Note**: [`AI_WORKFLOW.md`](./AI_WORKFLOW.md)
- **Database Schema**: [`supabase/schema.sql`](./supabase/schema.sql)
- **Netlify Build Config**: [`netlify.toml`](./netlify.toml)
- **Automated Tests**: [`tests/ajaia-core.test.ts`](./tests/ajaia-core.test.ts) (`npm test`)

## Status Summary
- **Working End-to-End**:
  - Email workspace entry (`/login`) + browser account switcher + sign-out
  - Empty initial workspace ready for first-time user onboarding
  - Document creation, inline renaming, rich-text formatting, debounced auto-save + `Cmd/Ctrl+S`, Markdown export, and deletion
  - File upload & import (`.txt`, `.md`, `.docx`, up to 5 MB) as new documents or appended sections
  - Owner / Editor / Viewer sharing model enforced in API routes and Supabase RLS
- **Intentionally Deprioritized**:
  - Real-time multi-user CRDT cursor syncing, inline comment threads, folders/trash, and OAuth/magic-link password auth (documented in [`ARCHITECTURE.md`](./ARCHITECTURE.md)).
