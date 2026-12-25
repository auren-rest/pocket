import { NextResponse } from "next/server";
import { hasSupabase } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

/** Landing point for confirmation and password-reset emails. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  // Only these two destinations are ever used, so nothing else is accepted.
  const next = url.searchParams.get("next") === "/app/settings" ? "/app/settings" : "/app";
  if (code && hasSupabase) {
    const { error } = await (await createClient()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url));
  }
  return NextResponse.redirect(new URL("/login?error=link", url));
}
