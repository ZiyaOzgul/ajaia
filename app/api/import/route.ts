import { NextResponse } from "next/server";
import { requireSessionContext } from "@/lib/auth";
import { getDocumentRepository } from "@/lib/data";
import { canEdit } from "@/lib/data/permissions";
import { RepositoryError } from "@/lib/data/types";
import { ImportValidationError, parseUploadedFile } from "@/lib/import/parse-file";

export async function POST(request: Request) {
  try {
    const { currentUser } = await requireSessionContext();
    const formData = await request.formData();
    const fileEntry = formData.get("file");
    const mode = String(formData.get("mode") ?? "create");
    const documentId = String(formData.get("documentId") ?? "").trim();

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: "Please select a .txt, .md, or .docx file to upload." },
        { status: 400 }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const parsed = await parseUploadedFile({
      fileName: fileEntry.name,
      byteLength: fileEntry.size,
      buffer,
    });

    const repo = getDocumentRepository();

    if (mode === "append") {
      if (!documentId) {
        return NextResponse.json(
          { error: "Target document ID is required to append content." },
          { status: 400 }
        );
      }

      const existing = await repo.getDocumentForUser(documentId, currentUser.id);
      if (!existing) {
        return NextResponse.json(
          { error: "Target document not found." },
          { status: 404 }
        );
      }
      if (!canEdit(existing.access)) {
        return NextResponse.json(
          { error: "You have view-only access to this document." },
          { status: 403 }
        );
      }

      const appendedHtml = `<hr /><h2>Imported from ${parsed.sourceFileName}</h2>${parsed.html}`;
      const combinedContent =
        existing.content.trim() === "<p></p>"
          ? parsed.html
          : `${existing.content}\n${appendedHtml}`;

      const updated = await repo.updateDocument(existing.id, currentUser.id, {
        content: combinedContent,
        sourceFileName: existing.sourceFileName ?? parsed.sourceFileName,
      });

      return NextResponse.json({
        document: updated,
        appendedHtml:
          existing.content.trim() === "<p></p>" ? parsed.html : appendedHtml,
      });
    }

    const created = await repo.createDocument({
      title: parsed.title,
      content: parsed.html,
      ownerId: currentUser.id,
      sourceFileName: parsed.sourceFileName,
    });

    return NextResponse.json({ document: created }, { status: 201 });
  } catch (err) {
    if (err instanceof ImportValidationError || err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("POST /api/import error:", err);
    return NextResponse.json(
      { error: "Failed to import file." },
      { status: 500 }
    );
  }
}
