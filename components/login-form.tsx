"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileText, Mail, ShieldCheck, User as UserIcon } from "lucide-react";
import { saveRecentAccount, useRecentAccounts } from "@/lib/recent-accounts";
import type { StorageMode, User } from "@/lib/data/types";

interface LoginFormProps {
  nextPath: string;
  currentUser: User | null;
  storageMode: StorageMode;
}

export function LoginForm({
  nextPath,
  currentUser,
  storageMode,
}: LoginFormProps) {
  const router = useRouter();
  const recentAccounts = useRecentAccounts();

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signInWith(payload: { email: string; name?: string }) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not sign in. Please check your email.");
        return;
      }
      if (data.currentUser) {
        saveRecentAccount(data.currentUser);
      }
      router.push(nextPath || "/");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    void signInWith({
      email: email.trim(),
      name: name.trim() || undefined,
    });
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between p-4 sm:p-6">
      {/* Top minimal brand bar */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary-container flex items-center justify-center text-on-primary shadow-xs">
            <FileText className="w-4 h-4" />
          </div>
          <span className="text-[16px] font-semibold tracking-tight text-on-surface">
            Ajaia Docs
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-[11px] font-medium text-secondary">
          <ShieldCheck className="w-3.5 h-3.5 text-primary" />
          <span>
            {storageMode === "supabase" ? "Supabase Postgres" : "Local Store"}
          </span>
        </span>
      </header>

      {/* Center Sign-In Card */}
      <main className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-[440px] bg-surface-container-lowest rounded-2xl border border-outline-variant/45 shadow-[0_12px_32px_-8px_rgba(20,27,43,0.08)] overflow-hidden">
          <div className="p-6 sm:p-8">
            <div className="mb-6">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-fixed text-primary text-[11px] font-semibold mb-3">
                Collaborative Workspace
              </span>
              <h1 className="text-[24px] font-bold tracking-[-0.02em] text-on-surface leading-tight">
                Sign in with your email
              </h1>
              <p className="text-[13px] text-secondary mt-1.5 leading-relaxed">
                Enter your email to open your private document workspace, create
                and import drafts, or access documents shared with you.
              </p>
            </div>

            {currentUser && (
              <div className="mb-5 p-3 rounded-xl bg-surface-container-low border border-outline-variant/40 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-secondary">
                    Currently signed in as
                  </p>
                  <p className="text-[13px] font-semibold text-on-surface truncate">
                    {currentUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => router.push(nextPath || "/")}
                  className="px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 hover:bg-surface-container text-[12px] font-medium text-on-surface shrink-0 transition-colors"
                >
                  Continue
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[12px] font-semibold text-on-surface mb-1.5"
                >
                  Email address
                </label>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full rounded-xl border border-outline-variant/70 bg-surface-container-lowest pl-9 pr-3 py-2.5 text-[14px] text-on-surface placeholder:text-outline focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary/15 transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-name"
                  className="block text-[12px] font-semibold text-on-surface mb-1.5"
                >
                  Display name{" "}
                  <span className="font-normal text-secondary">(optional)</span>
                </label>
                <div className="relative flex items-center">
                  <UserIcon className="w-4 h-4 text-outline absolute left-3 pointer-events-none" />
                  <input
                    id="login-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Chen"
                    className="w-full rounded-xl border border-outline-variant/70 bg-surface-container-lowest pl-9 pr-3 py-2.5 text-[14px] text-on-surface placeholder:text-outline focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary/15 transition-all"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-error-container text-on-error-container text-[12px]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-primary-container hover:bg-primary text-on-primary text-[14px] font-semibold shadow-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <span>{loading ? "Entering workspace..." : "Continue to Workspace"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {recentAccounts.length > 0 && (
              <div className="mt-6 pt-5 border-t border-outline-variant/30">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary mb-2.5">
                  Recent accounts on this browser
                </p>
                <div className="space-y-1.5">
                  {recentAccounts.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={loading}
                      onClick={() => void signInWith({ email: acc.email })}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 hover:border-primary-fixed-dim hover:bg-surface-container-low flex items-center justify-between gap-2 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center text-on-primary text-[11px] font-semibold shrink-0"
                          style={{ backgroundColor: acc.avatarColor }}
                        >
                          {acc.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-on-surface truncate">
                            {acc.name}
                          </p>
                          <p className="text-[11px] text-secondary truncate">
                            {acc.email}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-secondary shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="px-6 sm:px-8 py-3.5 bg-surface-container-low/70 border-t border-outline-variant/30 text-[11px] text-secondary leading-relaxed">
            New accounts start with a clean empty workspace. Share any document
            with another email and switch accounts to test collaboration.
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-[11px] text-secondary py-2">
        Ajaia Docs — Lightweight Collaborative Document Editor
      </footer>
    </div>
  );
}
