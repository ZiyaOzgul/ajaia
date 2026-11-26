import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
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
  type DocumentRecord,
  type DocumentRepository,
  type DocumentShareRecord,
  type DocumentWithAccess,
  type ShareRole,
  type UpdateDocumentPatch,
  type User,
} from "./types";
import { sanitizeRichHtml } from "@/lib/import/sanitize";

interface StoredDocument extends DocumentRecord {
  shares: DocumentShareRecord[];
}

interface StoreFileShape {
  users: User[];
  documents: StoredDocument[];
}

const DEFAULT_STORE_PATH = path.join(process.cwd(), ".data", "ajaia-store.json");
const TMP_STORE_PATH = path.join(os.tmpdir(), "ajaia-store.json");

const AVATAR_PALETTE = ["#4f46e5", "#3525cd", "#a44100", "#585f6c", "#0f766e"];

export class LocalJsonRepository implements DocumentRepository {
  public readonly mode = "local" as const;
  private writeQueue: Promise<void> = Promise.resolve();
  private activeFilePath: string;

  constructor(filePath: string = DEFAULT_STORE_PATH) {
    this.activeFilePath = filePath;
  }

  private async readStore(): Promise<StoreFileShape> {
    for (const candidate of [this.activeFilePath, TMP_STORE_PATH]) {
      try {
        const raw = await fs.readFile(/*turbopackIgnore: true*/ candidate, "utf-8");
        const parsed = JSON.parse(raw) as StoreFileShape;
        if (Array.isArray(parsed.users) && Array.isArray(parsed.documents)) {
          this.activeFilePath = candidate;
          return parsed;
        }
      } catch {
        // Try next candidate or initialize empty store below
      }
    }

    const emptyStore: StoreFileShape = {
      users: [],
      documents: [],
    };
    await this.writeStore(emptyStore);
    return emptyStore;
  }

  private async writeStore(data: StoreFileShape): Promise<void> {
    const serialized = JSON.stringify(data, null, 2);
    try {
      const dir = path.dirname(this.activeFilePath);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(this.activeFilePath, serialized, "utf-8");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (
        (code === "EROFS" || code === "EACCES" || code === "EPERM") &&
        this.activeFilePath !== TMP_STORE_PATH
      ) {
        this.activeFilePath = TMP_STORE_PATH;
        await fs.mkdir(path.dirname(TMP_STORE_PATH), { recursive: true });
        await fs.writeFile(TMP_STORE_PATH, serialized, "utf-8");
        return;
      }
      throw err;
    }
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(fn, fn);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private hydrateDocument(
    doc: StoredDocument,
    usersById: Map<string, User>,
    viewerId: string
  ): DocumentWithAccess {
    const owner = usersById.get(doc.ownerId) ?? FALLBACK_UNKNOWN_USER;
    const lastEditedBy = usersById.get(doc.lastEditedById) ?? owner;
    const shares: CollaboratorShare[] = doc.shares
      .map((s) => {
        const user = usersById.get(s.userId);
        if (!user) return null;
        return {
          userId: s.userId,
          user,
          role: s.role,
          createdAt: s.createdAt,
        };
      })
      .filter((item): item is CollaboratorShare => item !== null);

    return {
      id: doc.id,
      title: doc.title,
      content: doc.content,
      ownerId: doc.ownerId,
      lastEditedById: doc.lastEditedById,
      sourceFileName: doc.sourceFileName,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      owner,
      lastEditedBy,
      shares,
      access: getDocumentAccess(doc, viewerId),
    };
  }

  async listUsers(): Promise<User[]> {
    const store = await this.readStore();
    return store.users;
  }

  async getUserById(id: string): Promise<User | null> {
    const store = await this.readStore();
    return store.users.find((u) => u.id === id) ?? null;
  }

  async findOrCreateUserByEmail(email: string, name?: string): Promise<User> {
    if (!validateEmail(email)) {
      throw new RepositoryError("Please enter a valid email address.", 400);
    }

    return this.enqueue(async () => {
      const store = await this.readStore();
      const normalized = email.trim().toLowerCase();
      const existing = store.users.find(
        (u) => u.email.toLowerCase() === normalized
      );

      if (existing) {
        if (name?.trim()) {
          const updatedIdentity = deriveUserIdentity(normalized, name);
          if (
            updatedIdentity.name !== existing.name ||
            updatedIdentity.initials !== existing.initials
          ) {
            existing.name = updatedIdentity.name;
            existing.initials = updatedIdentity.initials;
            await this.writeStore(store);
          }
        }
        return existing;
      }

      const identity = deriveUserIdentity(normalized, name);
      const user: User = {
        id: `user-${crypto.randomUUID().slice(0, 8)}`,
        name: identity.name,
        email: identity.email,
        initials: identity.initials,
        avatarColor:
          AVATAR_PALETTE[store.users.length % AVATAR_PALETTE.length],
      };
      store.users.push(user);
      await this.writeStore(store);
      return user;
    });
  }

  async listDocumentsForUser(userId: string): Promise<DocumentWithAccess[]> {
    const store = await this.readStore();
    const usersById = new Map(store.users.map((u) => [u.id, u]));
    return store.documents
      .map((doc) => this.hydrateDocument(doc, usersById, userId))
      .filter((doc) => canView(doc.access))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async getDocumentForUser(
    docId: string,
    userId: string
  ): Promise<DocumentWithAccess | null> {
    const store = await this.readStore();
    const doc = store.documents.find((d) => d.id === docId);
    if (!doc) return null;
    const usersById = new Map(store.users.map((u) => [u.id, u]));
    return this.hydrateDocument(doc, usersById, userId);
  }

  async createDocument(
    input: CreateDocumentInput
  ): Promise<DocumentWithAccess> {
    return this.enqueue(async () => {
      const store = await this.readStore();
      const owner = store.users.find((u) => u.id === input.ownerId);
      if (!owner) {
        throw new RepositoryError("Active user account not found.", 401);
      }

      const now = new Date().toISOString();
      const newDoc: StoredDocument = {
        id: `doc-${crypto.randomUUID().slice(0, 12)}`,
        title: normalizeTitle(input.title),
        content: sanitizeRichHtml(input.content ?? "<p></p>"),
        ownerId: owner.id,
        lastEditedById: owner.id,
        sourceFileName: input.sourceFileName ?? null,
        createdAt: now,
        updatedAt: now,
        shares: [],
      };

      store.documents.unshift(newDoc);
      await this.writeStore(store);

      const usersById = new Map(store.users.map((u) => [u.id, u]));
      return this.hydrateDocument(newDoc, usersById, owner.id);
    });
  }

  async updateDocument(
    docId: string,
    userId: string,
    patch: UpdateDocumentPatch
  ): Promise<DocumentWithAccess> {
    return this.enqueue(async () => {
      const store = await this.readStore();
      const doc = store.documents.find((d) => d.id === docId);
      if (!doc) {
        throw new RepositoryError("Document not found.", 404);
      }

      const access = getDocumentAccess(doc, userId);
      if (!canEdit(access)) {
        throw new RepositoryError(
          "You have view-only access to this document.",
          403
        );
      }

      if (typeof patch.title === "string") {
        doc.title = normalizeTitle(patch.title);
      }
      if (typeof patch.content === "string") {
        doc.content = sanitizeRichHtml(patch.content);
      }
      if (patch.sourceFileName !== undefined) {
        doc.sourceFileName = patch.sourceFileName;
      }

      doc.lastEditedById = userId;
      doc.updatedAt = new Date().toISOString();

      await this.writeStore(store);

      const usersById = new Map(store.users.map((u) => [u.id, u]));
      return this.hydrateDocument(doc, usersById, userId);
    });
  }

  async deleteDocument(docId: string, userId: string): Promise<void> {
    return this.enqueue(async () => {
      const store = await this.readStore();
      const index = store.documents.findIndex((d) => d.id === docId);
      if (index === -1) {
        throw new RepositoryError("Document not found.", 404);
      }

      const access = getDocumentAccess(store.documents[index], userId);
      if (!canDelete(access)) {
        throw new RepositoryError(
          "Only the document owner can delete this document.",
          403
        );
      }

      store.documents.splice(index, 1);
      await this.writeStore(store);
    });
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

    return this.enqueue(async () => {
      const store = await this.readStore();
      const doc = store.documents.find((d) => d.id === docId);
      if (!doc) {
        throw new RepositoryError("Document not found.", 404);
      }

      const access = getDocumentAccess(doc, actorId);
      if (!canManageShares(access)) {
        throw new RepositoryError(
          "Only the document owner can manage sharing permissions.",
          403
        );
      }

      const normalizedEmail = targetEmail.trim().toLowerCase();
      let targetUser = store.users.find(
        (u) => u.email.toLowerCase() === normalizedEmail
      );

      if (!targetUser) {
        const identity = deriveUserIdentity(normalizedEmail);
        targetUser = {
          id: `user-${crypto.randomUUID().slice(0, 8)}`,
          name: identity.name,
          email: identity.email,
          initials: identity.initials,
          avatarColor:
            AVATAR_PALETTE[store.users.length % AVATAR_PALETTE.length],
        };
        store.users.push(targetUser);
      }

      if (targetUser.id === doc.ownerId) {
        throw new RepositoryError(
          "The document owner already has full access.",
          400
        );
      }

      const existingShare = doc.shares.find(
        (s) => s.userId === targetUser!.id
      );
      if (existingShare) {
        existingShare.role = role;
      } else {
        doc.shares.push({
          userId: targetUser.id,
          role,
          createdAt: new Date().toISOString(),
        });
      }

      doc.updatedAt = new Date().toISOString();
      await this.writeStore(store);

      const usersById = new Map(store.users.map((u) => [u.id, u]));
      return this.hydrateDocument(doc, usersById, actorId);
    });
  }

  async removeShare(
    docId: string,
    actorId: string,
    targetUserId: string
  ): Promise<DocumentWithAccess> {
    return this.enqueue(async () => {
      const store = await this.readStore();
      const doc = store.documents.find((d) => d.id === docId);
      if (!doc) {
        throw new RepositoryError("Document not found.", 404);
      }

      const access = getDocumentAccess(doc, actorId);
      if (!canManageShares(access)) {
        throw new RepositoryError(
          "Only the document owner can remove collaborators.",
          403
        );
      }

      doc.shares = doc.shares.filter((s) => s.userId !== targetUserId);
      doc.updatedAt = new Date().toISOString();
      await this.writeStore(store);

      const usersById = new Map(store.users.map((u) => [u.id, u]));
      return this.hydrateDocument(doc, usersById, actorId);
    });
  }
}
