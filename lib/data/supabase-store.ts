import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  canDelete,
  canEdit,
  canManageShares,
  canView,
  deriveUserIdentity,
  getDocumentAccess,
  normalizeTitle,
  validateEmail,
} from "./permissions";
import { FALLBACK_UNKNOWN_USER } from "./seed";
import {
  RepositoryError,
  type CollaboratorShare,
  type CreateDocumentInput,
  type DocumentRepository,
  type DocumentWithAccess,
  type ShareRole,
  type UpdateDocumentPatch,
  type User,
} from "./types";
import { sanitizeRichHtml } from "@/lib/import/sanitize";

interface DbUserRow {
  id: string;
  name: string;
  email: string;
  initials: string;
  avatar_color: string;
}

interface DbDocumentRow {
  id: string;
  title: string;
  content: string;
  owner_id: string;
  last_edited_by_id: string;
  source_file_name: string | null;
  created_at: string;
  updated_at: string;
}

interface DbShareRow {
  document_id: string;
  user_id: string;
  role: ShareRole;
  created_at: string;
}

interface AccessSummaryRow {
  id: string;
  title: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

const AVATAR_PALETTE = ["#4f46e5", "#3525cd", "#a44100", "#585f6c", "#0f766e"];
const BOOTSTRAP_ACTOR_ID = "session-bootstrap";

export class SupabaseRepository implements DocumentRepository {
  public readonly mode = "supabase" as const;

  constructor(
    private readonly url: string,
    private readonly key: string
  ) {}

  private clientForUser(userId: string): SupabaseClient {
    return createClient(this.url, this.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        headers: {
          "x-ajaia-user-id": userId || BOOTSTRAP_ACTOR_ID,
        },
      },
    });
  }

  private mapUser(row: DbUserRow): User {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      initials: row.initials,
      avatarColor: row.avatar_color,
    };
  }

  private hydrateDocument(
    doc: DbDocumentRow,
    shareRows: DbShareRow[],
    usersById: Map<string, User>,
    viewerId: string
  ): DocumentWithAccess {
    const owner = usersById.get(doc.owner_id) ?? FALLBACK_UNKNOWN_USER;
    const lastEditedBy = usersById.get(doc.last_edited_by_id) ?? owner;
    const shares: CollaboratorShare[] = shareRows
      .filter((s) => s.document_id === doc.id)
      .map((s) => {
        const user = usersById.get(s.user_id);
        if (!user) return null;
        return {
          userId: s.user_id,
          user,
          role: s.role,
          createdAt: s.created_at,
        };
      })
      .filter((item): item is CollaboratorShare => item !== null);

    return {
      id: doc.id,
      title: doc.title,
      content: doc.content,
      ownerId: doc.owner_id,
      lastEditedById: doc.last_edited_by_id,
      sourceFileName: doc.source_file_name,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
      owner,
      lastEditedBy,
      shares,
      access: getDocumentAccess(
        {
          ownerId: doc.owner_id,
          shares: shares.map((s) => ({ userId: s.userId, role: s.role })),
        },
        viewerId
      ),
    };
  }

  async listUsers(): Promise<User[]> {
    const client = this.clientForUser(BOOTSTRAP_ACTOR_ID);
    const { data, error } = await client
      .from("app_users")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      throw new RepositoryError(error.message, 500);
    }

    return ((data ?? []) as DbUserRow[]).map((r) => this.mapUser(r));
  }

  async getUserById(id: string): Promise<User | null> {
    if (!id) return null;
    const client = this.clientForUser(id);
    const { data } = await client
      .from("app_users")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    return data ? this.mapUser(data as DbUserRow) : null;
  }

  async findOrCreateUserByEmail(email: string, name?: string): Promise<User> {
    if (!validateEmail(email)) {
      throw new RepositoryError("Please enter a valid email address.", 400);
    }

    const client = this.clientForUser(BOOTSTRAP_ACTOR_ID);
    const normalized = email.trim().toLowerCase();
    const { data: existing } = await client
      .from("app_users")
      .select("*")
      .eq("email", normalized)
      .maybeSingle();

    if (existing) {
      const mapped = this.mapUser(existing as DbUserRow);
      if (name?.trim()) {
        const updatedIdentity = deriveUserIdentity(normalized, name);
        if (
          updatedIdentity.name !== mapped.name ||
          updatedIdentity.initials !== mapped.initials
        ) {
          const { data: updated } = await this.clientForUser(mapped.id)
            .from("app_users")
            .update({
              name: updatedIdentity.name,
              initials: updatedIdentity.initials,
            })
            .eq("id", mapped.id)
            .select("*")
            .maybeSingle();

          if (updated) {
            return this.mapUser(updated as DbUserRow);
          }
        }
      }
      return mapped;
    }

    const identity = deriveUserIdentity(normalized, name);
    const id = `user-${crypto.randomUUID().slice(0, 8)}`;
    const avatarColor =
      AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

    const { data: created, error } = await client
      .from("app_users")
      .insert({
        id,
        name: identity.name,
        email: identity.email,
        initials: identity.initials,
        avatar_color: avatarColor,
      })
      .select("*")
      .single();

    if (error || !created) {
      throw new RepositoryError(
        error?.message ?? "Failed to create workspace account.",
        500
      );
    }

    return this.mapUser(created as DbUserRow);
  }

  async listDocumentsForUser(userId: string): Promise<DocumentWithAccess[]> {
    const client = this.clientForUser(userId);
    const [usersRes, docsRes, sharesRes] = await Promise.all([
      client.from("app_users").select("*"),
      client
        .from("documents")
        .select("*")
        .order("updated_at", { ascending: false }),
      client.from("document_shares").select("*"),
    ]);

    if (docsRes.error) throw new RepositoryError(docsRes.error.message, 500);
    if (usersRes.error) throw new RepositoryError(usersRes.error.message, 500);
    if (sharesRes.error) {
      throw new RepositoryError(sharesRes.error.message, 500);
    }

    const usersById = new Map(
      ((usersRes.data ?? []) as DbUserRow[]).map((u) => [u.id, this.mapUser(u)])
    );
    const shareRows = (sharesRes.data ?? []) as DbShareRow[];

    return ((docsRes.data ?? []) as DbDocumentRow[])
      .map((doc) => this.hydrateDocument(doc, shareRows, usersById, userId))
      .filter((doc) => canView(doc.access));
  }

  async getDocumentForUser(
    docId: string,
    userId: string
  ): Promise<DocumentWithAccess | null> {
    const client = this.clientForUser(userId);
    const [docRes, sharesRes, usersRes] = await Promise.all([
      client.from("documents").select("*").eq("id", docId).maybeSingle(),
      client.from("document_shares").select("*").eq("document_id", docId),
      client.from("app_users").select("*"),
    ]);

    if (docRes.error) throw new RepositoryError(docRes.error.message, 500);
    if (usersRes.error) throw new RepositoryError(usersRes.error.message, 500);

    const usersById = new Map(
      ((usersRes.data ?? []) as DbUserRow[]).map((u) => [u.id, this.mapUser(u)])
    );

    if (!docRes.data) {
      const { data: summaryData, error: summaryError } = await client.rpc(
        "get_document_access_summary",
        { p_doc_id: docId }
      );
      if (summaryError) {
        throw new RepositoryError(summaryError.message, 500);
      }

      const summary = Array.isArray(summaryData)
        ? (summaryData[0] as AccessSummaryRow | undefined)
        : undefined;
      if (!summary) return null;

      const owner = usersById.get(summary.owner_id) ?? FALLBACK_UNKNOWN_USER;
      return {
        id: summary.id,
        title: summary.title,
        content: "<p></p>",
        ownerId: summary.owner_id,
        lastEditedById: summary.owner_id,
        sourceFileName: null,
        createdAt: summary.created_at,
        updatedAt: summary.updated_at,
        owner,
        lastEditedBy: owner,
        shares: [],
        access: "none",
      };
    }

    return this.hydrateDocument(
      docRes.data as DbDocumentRow,
      (sharesRes.data ?? []) as DbShareRow[],
      usersById,
      userId
    );
  }

  async createDocument(
    input: CreateDocumentInput
  ): Promise<DocumentWithAccess> {
    const owner = await this.getUserById(input.ownerId);
    if (!owner) {
      throw new RepositoryError("Active user account not found.", 401);
    }

    const client = this.clientForUser(owner.id);
    const now = new Date().toISOString();
    const id = `doc-${crypto.randomUUID().slice(0, 12)}`;
    const { data, error } = await client
      .from("documents")
      .insert({
        id,
        title: normalizeTitle(input.title),
        content: sanitizeRichHtml(input.content ?? "<p></p>"),
        owner_id: owner.id,
        last_edited_by_id: owner.id,
        source_file_name: input.sourceFileName ?? null,
        created_at: now,
        updated_at: now,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new RepositoryError(
        error?.message ?? "Failed to create document.",
        500
      );
    }

    const doc = await this.getDocumentForUser(id, owner.id);
    if (!doc) throw new RepositoryError("Document not found.", 404);
    return doc;
  }

  async updateDocument(
    docId: string,
    userId: string,
    patch: UpdateDocumentPatch
  ): Promise<DocumentWithAccess> {
    const existing = await this.getDocumentForUser(docId, userId);
    if (!existing) {
      throw new RepositoryError("Document not found.", 404);
    }
    if (!canEdit(existing.access)) {
      throw new RepositoryError(
        "You have view-only access to this document.",
        403
      );
    }

    const client = this.clientForUser(userId);
    const updates: Record<string, unknown> = {
      last_edited_by_id: userId,
      updated_at: new Date().toISOString(),
    };
    if (typeof patch.title === "string") {
      updates.title = normalizeTitle(patch.title);
    }
    if (typeof patch.content === "string") {
      updates.content = sanitizeRichHtml(patch.content);
    }
    if (patch.sourceFileName !== undefined) {
      updates.source_file_name = patch.sourceFileName;
    }

    const { error } = await client
      .from("documents")
      .update(updates)
      .eq("id", docId);

    if (error) {
      throw new RepositoryError(error.message, 500);
    }

    const updated = await this.getDocumentForUser(docId, userId);
    if (!updated) throw new RepositoryError("Document not found.", 404);
    return updated;
  }

  async deleteDocument(docId: string, userId: string): Promise<void> {
    const existing = await this.getDocumentForUser(docId, userId);
    if (!existing) {
      throw new RepositoryError("Document not found.", 404);
    }
    if (!canDelete(existing.access)) {
      throw new RepositoryError(
        "Only the document owner can delete this document.",
        403
      );
    }

    const client = this.clientForUser(userId);
    const { error } = await client.from("documents").delete().eq("id", docId);
    if (error) throw new RepositoryError(error.message, 500);
  }

  async upsertShare(
    docId: string,
    actorId: string,
    targetEmail: string,
    role: ShareRole
  ): Promise<DocumentWithAccess> {
    if (!validateEmail(targetEmail)) {
      throw new RepositoryError(
        "Please provide a valid collaborator email.",
        400
      );
    }
    if (role !== "editor" && role !== "viewer") {
      throw new RepositoryError("Invalid permission role.", 400);
    }

    const existing = await this.getDocumentForUser(docId, actorId);
    if (!existing) {
      throw new RepositoryError("Document not found.", 404);
    }
    if (!canManageShares(existing.access)) {
      throw new RepositoryError(
        "Only the document owner can manage sharing permissions.",
        403
      );
    }

    const targetUser = await this.findOrCreateUserByEmail(targetEmail);
    if (targetUser.id === existing.ownerId) {
      throw new RepositoryError(
        "The document owner already has full access.",
        400
      );
    }

    const client = this.clientForUser(actorId);
    const now = new Date().toISOString();
    const { error } = await client.from("document_shares").upsert({
      document_id: docId,
      user_id: targetUser.id,
      role,
      created_at: now,
    });
    if (error) throw new RepositoryError(error.message, 500);

    await client
      .from("documents")
      .update({ updated_at: now })
      .eq("id", docId);

    const updated = await this.getDocumentForUser(docId, actorId);
    if (!updated) throw new RepositoryError("Document not found.", 404);
    return updated;
  }

  async removeShare(
    docId: string,
    actorId: string,
    targetUserId: string
  ): Promise<DocumentWithAccess> {
    const existing = await this.getDocumentForUser(docId, actorId);
    if (!existing) {
      throw new RepositoryError("Document not found.", 404);
    }
    if (!canManageShares(existing.access)) {
      throw new RepositoryError(
        "Only the document owner can remove collaborators.",
        403
      );
    }

    const client = this.clientForUser(actorId);
    const { error } = await client
      .from("document_shares")
      .delete()
      .eq("document_id", docId)
      .eq("user_id", targetUserId);
    if (error) throw new RepositoryError(error.message, 500);

    await client
      .from("documents")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", docId);

    const updated = await this.getDocumentForUser(docId, actorId);
    if (!updated) throw new RepositoryError("Document not found.", 404);
    return updated;
  }
}
