# Stitch Design Port & Scope Decisions

## Source Project
- **Stitch Project**: `projects/9094202574242157360` — **Ajaia Docs Editor**
- **Design System**: *Calm Editorial Canvas* (Light mode, `Inter` + `JetBrains Mono`, Indigo primary `#4f46e5` / `#3525cd`, ambient `#f9f9ff` surface with `#ffffff` editorial paper canvas).
- **Imported Screens**:
  1. `Workspace / Documents Dashboard` -> `components/dashboard-shell.tsx` (`app/page.tsx`)
  2. `Document Editor` -> `components/document-editor-shell.tsx` (`app/docs/[id]/page.tsx`)
  3. `Document Editor - Share Modal` -> `components/share-modal.tsx`
  4. `Document Editor - Import File Modal` -> `components/import-file-modal.tsx`

## Deliberate Scope Cuts (Per Assessment Constraints)
To prioritize core full-stack depth within the 4-6 hour timebox, decorative/non-core Stitch mock elements were intentionally omitted or replaced with real data:
- **Removed from Dashboard**: Non-functional sidebar links (`Templates`, `Trash`, `Favorites`, `Settings`, `Pro Plan`) and mock infrastructure telemetry (`124 MB of 5 GB used`, `CRDT Mesh Online (12ms)`). Replaced bottom summary cards with live workspace counts (`Owned by You`, `Shared with You`, `Collaborators`).
- **Removed from Editor**: Mock inline latency SVG chart, simulated `Maya Lin` cursor marker, mock marginalia comment card, and out-of-scope toolbar/footer triggers (`Add Comment`, `Insert Image`, `Zen`, `Outline`, `Revision History`, `Page 1 of 4`).
- **Kept & Implemented End-to-End**:
  - Document creation, inline renaming, rich-text editing (Headings 1–3, Bold, Italic, Underline, Strikethrough, Inline Code, Bullet/Numbered/Task Lists, Blockquote, Code Block, Undo/Redo), auto-save + manual save (`Cmd/Ctrl+S`), and `.md` export.
  - File import (`.txt`, `.md`, `.docx` up to 5 MB) with both "Create as new document" and "Append into current document" modes.
  - Explicit owner/editor/viewer sharing model with collaborator management, role changes, revocation, and a live Account Switcher to test permissions immediately.
