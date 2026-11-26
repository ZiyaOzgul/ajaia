import { LocalJsonRepository } from "./local-store";
import { SupabaseRepository } from "./supabase-store";
import type { DocumentRepository } from "./types";

let cachedRepository: DocumentRepository | null = null;
let cachedModeKey = "";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export function getDocumentRepository(): DocumentRepository {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "";

  const modeKey = url && key ? `supabase:${url}` : "local";

  if (!cachedRepository || cachedModeKey !== modeKey) {
    cachedModeKey = modeKey;
    cachedRepository =
      url && key
        ? new SupabaseRepository(url, key)
        : new LocalJsonRepository();
  }

  return cachedRepository;
}
