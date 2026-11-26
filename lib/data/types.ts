export type ShareRole = "editor" | "viewer";

export type AccessLevel = "owner" | ShareRole | "none";

export type StorageMode = "local" | "supabase";

export interface User {
  id: string;
  name: string;
  email: string;
  initials: string;
  avatarColor: string;
}

export interface DocumentShareRecord {
  userId: string;
  role: ShareRole;
  createdAt: string;
}

export interface CollaboratorShare {
  userId: string;
  user: User;
  role: ShareRole;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  content: string;
  ownerId: string;
  lastEditedById: string;
  sourceFileName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentWithAccess extends DocumentRecord {
  owner: User;
  lastEditedBy: User;
  shares: CollaboratorShare[];
  access: AccessLevel;
}

export interface CreateDocumentInput {
  title: string;
  content?: string;
  ownerId: string;
  sourceFileName?: string | null;
}

export interface UpdateDocumentPatch {
  title?: string;
  content?: string;
  sourceFileName?: string | null;
}

export interface DocumentRepository {
  readonly mode: StorageMode;
  listUsers(): Promise<User[]>;
  getUserById(id: string): Promise<User | null>;
  findOrCreateUserByEmail(email: string, name?: string): Promise<User>;
  listDocumentsForUser(userId: string): Promise<DocumentWithAccess[]>;
  getDocumentForUser(
    docId: string,
    userId: string
  ): Promise<DocumentWithAccess | null>;
  createDocument(input: CreateDocumentInput): Promise<DocumentWithAccess>;
  updateDocument(
    docId: string,
    userId: string,
    patch: UpdateDocumentPatch
  ): Promise<DocumentWithAccess>;
  deleteDocument(docId: string, userId: string): Promise<void>;
  upsertShare(
    docId: string,
    actorId: string,
    targetEmail: string,
    role: ShareRole
  ): Promise<DocumentWithAccess>;
  removeShare(
    docId: string,
    actorId: string,
    targetUserId: string
  ): Promise<DocumentWithAccess>;
}

export class RepositoryError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}
