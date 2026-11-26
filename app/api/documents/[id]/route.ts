import { NextRequest, NextResponse, connection } from "next/server";
import { requireSessionContext } from "@/lib/auth";
import { getDocumentRepository } from "@/lib/data";
import { canView } from "@/lib/data/permissions";
import { RepositoryError } from "@/lib/data/types";

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/documents/[id]">
) {
  await connection();
  try {
    const { id } = await ctx.params;
    const { currentUser } = await requireSessionContext();
    const repo = getDocumentRepository();
    const document = await repo.getDocumentForUser(id, currentUser.id);

    if (!document) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    if (!canView(document.access)) {
      return NextResponse.json(
        { error: "You do not have access to this document." },
        { status: 403 }
      );
    }

    return NextResponse.json({ document });
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("GET /api/documents/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load document." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/documents/[id]">
) {
  try {
    const { id } = await ctx.params;
    const body = (await request.json().catch(() => ({}))) as {
      title?: unknown;
      content?: unknown;
    };

    if (body.title !== undefined && typeof body.title !== "string") {
      return NextResponse.json(
        { error: "Document title must be a string." },
        { status: 400 }
      );
    }

    if (body.content !== undefined && typeof body.content !== "string") {
      return NextResponse.json(
        { error: "Document content must be a string." },
        { status: 400 }
      );
    }

    if (body.title === undefined && body.content === undefined) {
      return NextResponse.json(
        { error: "No document fields provided to update." },
        { status: 400 }
      );
    }

    const { currentUser } = await requireSessionContext();
    const repo = getDocumentRepository();
    const document = await repo.updateDocument(id, currentUser.id, {
      title: body.title as string | undefined,
      content: body.content as string | undefined,
    });

    return NextResponse.json({ document });
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("PATCH /api/documents/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to save document." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/documents/[id]">
) {
  try {
    const { id } = await ctx.params;
    const { currentUser } = await requireSessionContext();
    const repo = getDocumentRepository();
    await repo.deleteDocument(id, currentUser.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("DELETE /api/documents/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete document." },
      { status: 500 }
    );
  }
}
