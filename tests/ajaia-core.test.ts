import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, afterEach } from "vitest";
import { LocalJsonRepository } from "@/lib/data/local-store";
import {
  canDelete,
  canEdit,
  canManageShares,
  canView,
  getDocumentAccess,
  normalizeTitle,
  validateEmail,
} from "@/lib/data/permissions";
import { RepositoryError } from "@/lib/data/types";
import {
  ImportValidationError,
  MAX_UPLOAD_BYTES,
  parseUploadedFile,
} from "@/lib/import/parse-file";
import { sanitizeRichHtml } from "@/lib/import/sanitize";

const tempDirs: string[] = [];

async function createTempRepo(): Promise<LocalJsonRepository> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ajaia-test-"));
  tempDirs.push(dir);
  return new LocalJsonRepository(path.join(dir, "store.json"));
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe("Permissions & validation helpers", () => {
  it("computes owner, editor, viewer, and none access accurately", () => {
    const doc = {
      ownerId: "user-alex",
      shares: [
        { userId: "user-maya", role: "editor" as const },
        { userId: "user-liam", role: "viewer" as const },
      ],
    };

    expect(getDocumentAccess(doc, "user-alex")).toBe("owner");
    expect(getDocumentAccess(doc, "user-maya")).toBe("editor");
    expect(getDocumentAccess(doc, "user-liam")).toBe("viewer");
    expect(getDocumentAccess(doc, "user-sarah")).toBe("none");

    expect(canManageShares("owner")).toBe(true);
    expect(canDelete("owner")).toBe(true);
    expect(canEdit("editor")).toBe(true);
    expect(canManageShares("editor")).toBe(false);
    expect(canView("viewer")).toBe(true);
    expect(canEdit("viewer")).toBe(false);
    expect(canView("none")).toBe(false);
  });

  it("validates emails and normalizes titles", () => {
    expect(validateEmail("maya@ajaia.io")).toBe(true);
    expect(validateEmail("not-an-email")).toBe(false);
    expect(normalizeTitle("   ")).toBe("Untitled Document");
    expect(normalizeTitle("  Q3   Launch  ")).toBe("Q3 Launch");
  });
});

describe("File upload parser & HTML sanitizer", () => {
  it("strips dangerous script tags and event handlers while keeping formatting", () => {
    const dirty =
      '<h1>Title</h1><p onclick="alert(1)">Hello <strong>world</strong></p><script>alert("xss")</script><a href="javascript:alert(2)">bad</a>';
    const clean = sanitizeRichHtml(dirty);
    expect(clean).toContain("<h1>Title</h1>");
    expect(clean).toContain("<strong>world</strong>");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
  });

  it("parses .txt and .md files into sanitized rich HTML", async () => {
    const txt = await parseUploadedFile({
      fileName: "meeting-notes.txt",
      byteLength: 32,
      buffer: Buffer.from("Line one\nLine two\n\nSecond para"),
    });
    expect(txt.title).toBe("meeting notes");
    expect(txt.html).toContain("<p>Line one<br />Line two</p>");
    expect(txt.html).toContain("<p>Second para</p>");

    const md = await parseUploadedFile({
      fileName: "product_brief.md",
      byteLength: 48,
      buffer: Buffer.from("# Launch Plan\n\n- **Bold** item\n- _Italic_ item"),
    });
    expect(md.title).toBe("product brief");
    expect(md.html).toContain("<h1>Launch Plan</h1>");
    expect(md.html).toContain("<strong>Bold</strong>");
    expect(md.html).toContain("<em>Italic</em>");
  });

  it("rejects unsupported extensions, empty files, and oversized uploads", async () => {
    await expect(
      parseUploadedFile({
        fileName: "payload.exe",
        byteLength: 10,
        buffer: Buffer.from("1234567890"),
      })
    ).rejects.toThrow(ImportValidationError);

    await expect(
      parseUploadedFile({
        fileName: "empty.txt",
        byteLength: 0,
        buffer: Buffer.alloc(0),
      })
    ).rejects.toThrow(ImportValidationError);

    await expect(
      parseUploadedFile({
        fileName: "huge.md",
        byteLength: MAX_UPLOAD_BYTES + 1,
        buffer: Buffer.from("x"),
      })
    ).rejects.toThrow(/5 MB/);
  });

  it("rejects corrupted .docx buffers cleanly", async () => {
    await expect(
      parseUploadedFile({
        fileName: "broken.docx",
        byteLength: 12,
        buffer: Buffer.from("not-a-zip-docx"),
      })
    ).rejects.toThrow(ImportValidationError);
  });
});

describe("LocalJsonRepository empty workspace, sign-in & sharing flow", () => {
  it("starts completely empty and supports email sign-in, editing, sharing, and revocation", async () => {
    const repo = await createTempRepo();

    expect(await repo.listUsers()).toHaveLength(0);

    const alex = await repo.findOrCreateUserByEmail(
      "alex@ajaia.io",
      "Alex Chen"
    );
    expect(await repo.listDocumentsForUser(alex.id)).toHaveLength(0);

    const alexUpdated = await repo.findOrCreateUserByEmail(
      "alex@ajaia.io",
      "Alex C."
    );
    expect(alexUpdated.id).toBe(alex.id);
    expect(alexUpdated.name).toBe("Alex C.");

    const sarah = await repo.findOrCreateUserByEmail(
      "sarah@ajaia.io",
      "Sarah Kim"
    );

    const created = await repo.createDocument({
      title: "Architecture Spec",
      content: "<p>Initial draft</p>",
      ownerId: alex.id,
    });
    expect(created.access).toBe("owner");

    // Share with Sarah as viewer
    const shared = await repo.upsertShare(
      created.id,
      alex.id,
      "sarah@ajaia.io",
      "viewer"
    );
    expect(shared.shares).toHaveLength(1);
    expect(shared.shares[0].role).toBe("viewer");

    // Viewer can read but cannot edit or share
    const sarahView = await repo.getDocumentForUser(created.id, sarah.id);
    expect(sarahView?.access).toBe("viewer");

    await expect(
      repo.updateDocument(created.id, sarah.id, { title: "Hijacked" })
    ).rejects.toThrow(RepositoryError);

    await expect(
      repo.upsertShare(created.id, sarah.id, "liam@ajaia.io", "editor")
    ).rejects.toThrow(RepositoryError);

    // Upgrade Sarah to editor -> edit succeeds
    await repo.upsertShare(created.id, alex.id, "sarah@ajaia.io", "editor");
    const updated = await repo.updateDocument(created.id, sarah.id, {
      title: "Architecture Spec v2",
      content: "<h2>Updated</h2><p>Saved by Sarah</p>",
    });
    expect(updated.title).toBe("Architecture Spec v2");
    expect(updated.lastEditedById).toBe(sarah.id);

    // Revoke Sarah's access
    await repo.removeShare(created.id, alex.id, sarah.id);
    const afterRevoke = await repo.getDocumentForUser(created.id, sarah.id);
    expect(afterRevoke?.access).toBe("none");
  });
});
