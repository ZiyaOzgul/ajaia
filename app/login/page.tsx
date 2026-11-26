import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";

function sanitizeNextPath(raw: string | string[] | undefined): string {
  if (typeof raw !== "string") return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

async function LoginLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, { currentUser, storageMode }] = await Promise.all([
    searchParams,
    getSessionContext(),
  ]);

  const nextPath = sanitizeNextPath(params.next);
  const wantsSwitch = params.switch === "1";

  if (currentUser && !wantsSwitch) {
    redirect(nextPath);
  }

  return (
    <LoginForm
      nextPath={nextPath}
      currentUser={currentUser}
      storageMode={storageMode}
    />
  );
}

function LoginFallback() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center text-secondary text-[14px]">
      Loading sign-in...
    </div>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginLoader searchParams={props.searchParams} />
    </Suspense>
  );
}
