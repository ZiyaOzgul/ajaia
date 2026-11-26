"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, LogOut, UserPlus } from "lucide-react";
import { saveRecentAccount, useRecentAccounts } from "@/lib/recent-accounts";
import type { User } from "@/lib/data/types";

interface AccountSwitcherProps {
  currentUser: User;
  compact?: boolean;
  onSwitched?: (user: User) => void;
}

export function AccountSwitcher({
  currentUser,
  compact = false,
  onSwitched,
}: AccountSwitcherProps) {
  const router = useRouter();
  const recentAccounts = useRecentAccounts();
  const [open, setOpen] = useState(false);
  const [customEmail, setCustomEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveRecentAccount(currentUser);
  }, [currentUser]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const displayedAccounts = recentAccounts.some(
    (u) => u.email.toLowerCase() === currentUser.email.toLowerCase()
  )
    ? recentAccounts
    : [currentUser, ...recentAccounts];

  async function switchAccount(email: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not switch account.");
        return;
      }
      if (data.currentUser) {
        saveRecentAccount(data.currentUser);
      }
      setOpen(false);
      setCustomEmail("");
      onSwitched?.(data.currentUser);
      router.refresh();
    } catch {
      setError("Network error while switching account.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setLoading(true);
    try {
      await fetch("/api/session", { method: "DELETE" });
      setOpen(false);
      router.push("/login");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 rounded-full bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/40 transition-colors cursor-pointer ${
          compact
            ? "pl-1 pr-2 py-1"
            : "pl-1.5 pr-2.5 py-1 shadow-[0_1px_4px_rgba(0,0,0,0.04)]"
        }`}
        aria-expanded={open}
        title="Manage account or switch email"
      >
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center text-on-primary text-[11px] font-semibold shrink-0"
          style={{ backgroundColor: currentUser.avatarColor }}
        >
          {currentUser.initials}
        </span>
        <span className="text-[13px] font-medium text-on-surface hidden sm:inline max-w-[120px] truncate">
          {currentUser.name}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-secondary shrink-0" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl bg-surface-container-lowest border border-outline-variant/50 shadow-[0_12px_24px_-4px_rgba(17,24,39,0.12)] z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-outline-variant/30 bg-surface-container-low/60">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
              Workspace Account
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5 truncate">
              Signed in as {currentUser.email}
            </p>
          </div>

          <div className="max-h-52 overflow-y-auto py-1">
            {displayedAccounts.map((user) => {
              const active =
                user.email.toLowerCase() === currentUser.email.toLowerCase();
              return (
                <button
                  key={user.email}
                  type="button"
                  disabled={loading}
                  onClick={() => void switchAccount(user.email)}
                  className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                    active
                      ? "bg-primary-fixed/50 text-on-surface"
                      : "hover:bg-surface-container-low text-on-surface"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-on-primary text-[11px] font-semibold shrink-0"
                      style={{ backgroundColor: user.avatarColor }}
                    >
                      {user.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-secondary truncate">
                        {user.email}
                      </p>
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 text-primary shrink-0" />}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!customEmail.trim()) return;
              void switchAccount(customEmail.trim());
            }}
            className="p-3 border-t border-outline-variant/30 bg-surface-container-low/40 space-y-2"
          >
            <label className="block text-[11px] font-medium text-secondary">
              Switch / sign in with another email
            </label>
            <div className="flex gap-1.5">
              <input
                type="email"
                value={customEmail}
                onChange={(e) => setCustomEmail(e.target.value)}
                placeholder="teammate@company.com"
                className="flex-1 min-w-0 rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-[12px] text-on-surface placeholder:text-outline focus:outline-none focus:border-primary-container"
              />
              <button
                type="submit"
                disabled={loading || !customEmail.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-[12px] font-medium disabled:opacity-50 flex items-center gap-1 transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Go</span>
              </button>
            </div>
            {error && <p className="text-[11px] text-error">{error}</p>}
          </form>

          <div className="p-2 border-t border-outline-variant/30">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSignOut()}
              className="w-full px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-error hover:bg-error-container/50 flex items-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
