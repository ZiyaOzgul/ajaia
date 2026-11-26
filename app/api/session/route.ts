import { NextResponse, connection } from "next/server";
import { getSessionContext, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getDocumentRepository } from "@/lib/data";
import { RepositoryError } from "@/lib/data/types";

export async function GET() {
  await connection();
  try {
    const session = await getSessionContext();
    return NextResponse.json(session);
  } catch (err) {
    console.error("GET /api/session error:", err);
    return NextResponse.json(
      { error: "Failed to load session." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      userId?: string;
      email?: string;
      name?: string;
    };

    const repo = getDocumentRepository();
    let targetUser = body.userId
      ? await repo.getUserById(body.userId)
      : null;

    if (!targetUser && body.email) {
      targetUser = await repo.findOrCreateUserByEmail(body.email, body.name);
    }

    if (!targetUser) {
      return NextResponse.json(
        { error: "Please enter a valid email address to continue." },
        { status: 400 }
      );
    }

    const response = NextResponse.json({
      currentUser: targetUser,
      storageMode: repo.mode,
    });

    response.cookies.set(SESSION_COOKIE_NAME, targetUser.id, {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (err) {
    if (err instanceof RepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("POST /api/session error:", err);
    return NextResponse.json(
      { error: "Failed to start workspace session." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete({ name: SESSION_COOKIE_NAME, path: "/" });
  return response;
}
