import { NextRequest, NextResponse } from "next/server";
import { requireSessionContext } from "@/lib/auth";
import { getDocumentRepository } from "@/lib/data";
import { RepositoryError, type ShareRole } from "@/lib/data/types";

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/documents/[id]/shares">
) {
  try {
    const { id } = await ctx.params;
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      role?: ShareRole;
    };

    if (typeof body.email !== "string" || !body.email.trim()) {
      return NextResponse.json(
        { error: "Please enter a collaborator email address." },
        { status: 400 }
      );
    }

    const role: ShareRole = body.role === "viewer" ? "viewer" : "editor";
    const { currentUser } = await requireSessionContext();
    const repo = getDocumentRepository();

    const document = await repo.upsertShare(
      id,
      currentUser.id,
      body.email,
      role
    );

    return NextResponse.json({ document });
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("POST /api/documents/[id]/shares error:", err);
    return NextResponse.json(
      { error: "Failed to share document." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/documents/[id]/shares">
) {
  try {
    const { id } = await ctx.params;
    let targetUserId = request.nextUrl.searchParams.get("userId") ?? "";

    if (!targetUserId) {
      const body = (await request.json().catch(() => ({}))) as {
        userId?: string;
      };
      targetUserId = body.userId ?? "";
    }

    if (!targetUserId) {
      return NextResponse.json(
        { error: "Missing userId to revoke access." },
        { status: 400 }
      );
    }

    const { currentUser } = await requireSessionContext();
    const repo = getDocumentRepository();
    const document = await repo.removeShare(id, currentUser.id, targetUserId);
    return NextResponse.json({ document });
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("DELETE /api/documents/[id]/shares error:", err);
    return NextResponse.json(
      { error: "Failed to remove collaborator." },
      { status: 500 }
    );
  }
}
