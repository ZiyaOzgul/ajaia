"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { User } from "@/lib/data/types";

const STORAGE_KEY = "ajaia_recent_accounts";
const CHANGE_EVENT = "ajaia-recent-accounts-change";
const MAX_ACCOUNTS = 6;

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CHANGE_EVENT, handler);
  };
}

function getSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return "[]";
}

export function saveRecentAccount(user: User): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? "[]";
    const parsed = JSON.parse(raw);
    const list: User[] = Array.isArray(parsed) ? parsed : [];
    const next = [
      user,
      ...list.filter(
        (u) => u && u.email?.toLowerCase() !== user.email.toLowerCase()
      ),
    ].slice(0, MAX_ACCOUNTS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function useRecentAccounts(): User[] {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as User[]) : [];
    } catch {
      return [];
    }
  }, [raw]);
}
