import { NextResponse, connection } from "next/server";
import { requireSessionContext } from "@/lib/auth";
import { getDocumentRepository } from "@/lib/data";
import { RepositoryError } from "@/lib/data/types";

export async function GET() {
  await connection();
  try {
    const { currentUser, storageMode } = await requireSessionContext();
    const repo = getDocumentRepository();
    const documents = await repo.listDocumentsForUser(currentUser.id);
    return NextResponse.json({ documents, currentUser, storageMode });
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("GET /api/documents error:", err);
    return NextResponse.json(
      { error: "Failed to load documents." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
      content?: string;
      sourceFileName?: string | null;
    };

    const { currentUser } = await requireSessionContext();
    const repo = getDocumentRepository();

    const document = await repo.createDocument({
      title: typeof body.title === "string" ? body.title : "Untitled Document",
      content: typeof body.content === "string" ? body.content : "<p></p>",
      ownerId: currentUser.id,
      sourceFileName: body.sourceFileName ?? null,
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("POST /api/documents error:", err);
    return NextResponse.json(
      { error: "Failed to create document." },
      { status: 500 }
    );
  }
}
