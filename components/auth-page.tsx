import { redirect } from "next/navigation";
import { hasSupabase, isDemo } from "@/lib/config";
import { AuthForm } from "./auth-form";
import { Logo } from "./logo";

export function AuthPage({ mode, linkFailed }: { mode: "login" | "signup"; linkFailed?: boolean }) {
  if (isDemo) redirect("/app");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-subtle px-4 py-10">
      <Logo />
      <div className="w-full max-w-md">
        {hasSupabase ? <AuthForm mode={mode} linkFailed={linkFailed} /> : (
          <div className="card p-6"><h1 className="text-xl font-semibold">Supabase is not connected</h1>
            <p className="mt-2 text-sm text-muted">Add the project URL and publishable key to <code>.env.local</code> and restart, or set <code>DEMO_MODE=true</code> to look around with sample data.</p></div>
        )}
      </div>
    </main>
  );
}
