# AI-Native Workflow Note

## AI Tools Used
- **Google Stitch MCP** (`https://stitch.googleapis.com/mcp`): Generated the initial 4-screen UI design system (*Calm Editorial Canvas*) and HTML/Tailwind reference layouts.
- **Antigravity Agent**: Ported the Stitch HTML screens into modular React/Next.js components, implemented the TipTap editor, file upload pipeline, API routes, and automated test suite.
- **Supabase MCP**: Applied database migrations, inspected security/performance/health advisors, and verified Postgres RLS policies directly against the live project.

## Where AI Materially Sped Up Work
- **Design-to-Code Translation**: Extracting the exact color tokens, typography scale, modal structure, and editorial paper canvas directly from Stitch eliminated UI boilerplate guesswork.
- **Database Schema & Advisors**: Using Supabase MCP `apply_migration` and `get_advisors` surfaced foreign-key indexing and `SECURITY DEFINER` lints immediately after schema creation.
- **Boilerplate & Test Scaffolding**: Rapidly generated typed API route handlers and comprehensive unit/integration tests for permissions and file sanitization.

## What AI-Generated Output Was Changed or Rejected
1. **Stripped Stitch Mock Surfaces**: Stitch generated several speculative UI elements outside the assessment scope—fake CRDT latency SVG charts, simulated `Maya Lin` cursor markers, `124 MB of 5 GB used` storage widgets, and non-functional `Templates` / `Trash` / `Zen` buttons. All mock telemetry and dead buttons were intentionally removed or replaced with real workspace metrics.
2. **Fixed TipTap v3 Duplicate Extension Registration**: TipTap v3 `StarterKit` already bundles `Underline`; we verified `node_modules/@tiptap/starter-kit/package.json` and removed the redundant `Underline` extension import to avoid runtime extension collisions.
3. **Fixed Postgres `STABLE` RLS `INSERT ... RETURNING` Bug**: Our initial RLS `documents_select` policy queried `public.documents` inside a `STABLE` helper function, which fails during `INSERT ... RETURNING *` because a `STABLE` function executes against the pre-statement snapshot. Live end-to-end probing caught the `500` immediately, and we refactored the policy with `ALTER POLICY` to evaluate `owner_id` directly on the inserted row tuple.
4. **Refactored React 19 `setState`-in-Effect Patterns**: Replaced effect-based prop/localStorage synchronization with `key`-based remounting and `useSyncExternalStore` so `eslint-config-next` (`react-hooks/set-state-in-effect`) passes with zero warnings.

## How Correctness & Reliability Were Verified
- **Automated Vitest Suite (`tests/ajaia-core.test.ts`)**: Verified permission math, XSS HTML sanitization, `.txt`/`.md`/`.docx` parsing & size/type limits, and end-to-end repository CRUD + role enforcement.
- **Static & Build Checks**: Ran `npm run lint`, `npx tsc --noEmit`, and `npm run build` (Next.js `16.4.6` with `cacheComponents: true`).
- **Live End-to-End HTTP Probing**: Started the compiled production server (`next start`) against live Supabase and verified authentication redirects, cookie session creation, document persistence, role-based `403` enforcement, and clean teardown.
