import { User } from "lucide-react";
import { Logo } from "@/components/logo";
import { Nav, NewTransaction } from "@/components/nav";
import { SignOut } from "@/components/settings-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { isDemo } from "@/lib/config";
import { getPageContext } from "@/lib/context";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const { email } = await getPageContext();
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="shell flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 md:flex-nowrap">
          <Logo />
          <div className="order-last w-full md:order-none md:w-auto"><Nav /></div>
          <div className="flex items-center gap-2">
            <NewTransaction />
            <ThemeToggle />
            {!isDemo && (
              <details className="relative">
                <summary className="btn-icon list-none" aria-label="Account"><User size={17} /></summary>
                <div className="absolute right-0 z-20 mt-2 w-60 rounded-2xl border border-line bg-surface p-2 shadow-lg">
                  <p className="truncate px-2 py-1 text-sm" title={email ?? undefined}>{email}</p>
                  <SignOut />
                </div>
              </details>
            )}
          </div>
        </div>
      </header>
      <main className="shell py-8">
        {isDemo && <p className="mb-6 rounded-xl bg-subtle px-4 py-2.5 text-sm text-muted">Sample data. Changes are lost when the server restarts. Connect Supabase to keep them.</p>}
        {children}
      </main>
    </>
  );
}
