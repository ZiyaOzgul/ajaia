import { cookies } from "next/headers";
import { getDocumentRepository } from "./data";
import { RepositoryError, type StorageMode, type User } from "./data/types";

export const SESSION_COOKIE_NAME = "ajaia_user_id";

export interface SessionContext {
  currentUser: User | null;
  storageMode: StorageMode;
}

export interface AuthenticatedSessionContext {
  currentUser: User;
  storageMode: StorageMode;
}

export async function getSessionContext(): Promise<SessionContext> {
  const repo = getDocumentRepository();
  const cookieStore = await cookies();
  const cookieUserId = cookieStore.get(SESSION_COOKIE_NAME)?.value?.trim();

  if (!cookieUserId) {
    return {
      currentUser: null,
      storageMode: repo.mode,
    };
  }

  const user = await repo.getUserById(cookieUserId);
  return {
    currentUser: user,
    storageMode: repo.mode,
  };
}

export async function requireSessionContext(): Promise<AuthenticatedSessionContext> {
  const session = await getSessionContext();
  if (!session.currentUser) {
    throw new RepositoryError(
      "Authentication required. Please sign in with your email.",
      401
    );
  }
  return {
    currentUser: session.currentUser,
    storageMode: session.storageMode,
  };
}
