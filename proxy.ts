import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabase, SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";

/** Refreshes the session and sends signed-out visitors to /login. Data access is checked again in lib/context.ts. */
export async function proxy(request: NextRequest) {
  if (!hasSupabase) return NextResponse.next({ request });

  // Supabase sends people to the bare Site URL when the full address is not on its redirect list.
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/") {
    const url = new URL("/auth/callback", request.url);
    url.searchParams.set("code", searchParams.get("code") ?? "");
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  // Keep this directly after createServerClient: it is what refreshes the session.
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims && pathname.startsWith("/app")) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = { matcher: ["/app/:path*", "/api/v1/:path*", "/login", "/signup", { source: "/", has: [{ type: "query", key: "code" }] }] };
