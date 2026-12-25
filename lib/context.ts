import "server-only";
import { createClient as createTokenClient, type SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { hasSupabase, isDemo, SUPABASE_KEY, SUPABASE_URL } from "./config";
import { sharedDemoRepository } from "./data/demo";
import { findWorkspace, getPool, mariadbRepository, syncSecondary, usesMariadb } from "./data/mariadb";
import type { Repository } from "./data/repository";
import { supabaseProfile, supabaseRepository, supabaseSecondary } from "./data/supabase";
import { createClient } from "./supabase/server";

export interface Context { repo: Repository; email: string | null }

/** Budgets live in MariaDB when it is configured, with Supabase as the second copy. Otherwise they live in Supabase. */
async function openRepository(db: SupabaseClient, userId: string): Promise<Repository | null> {
  if (!usesMariadb()) return supabaseRepository(db, userId);
  const pool = getPool();
  const secondary = supabaseSecondary(db, userId);
  const ws = await findWorkspace(pool, userId, secondary);
  if (!ws) return null;
  const changed = () => after(() => syncSecondary(pool, ws, secondary).catch((e) => console.error("Supabase copy is behind:", e)));
  return { ...supabaseProfile(db, userId), ...mariadbRepository(pool, ws, changed) };
}

async function resolve(db: SupabaseClient, token?: string): Promise<Context | null> {
  const { data, error } = await db.auth.getClaims(token);
  if (error || !data?.claims) return null;
  const repo = await openRepository(db, data.claims.sub);
  if (!repo) throw new Error("This account has no workspace. Was the database migration applied before sign-up?");
  return { repo, email: typeof data.claims.email === "string" ? data.claims.email : null };
}

/** API routes: a browser session, or `Authorization: Bearer <Supabase access token>`. Null means 401. */
export async function getApiContext(request: Request): Promise<Context | null> {
  if (isDemo) return { repo: sharedDemoRepository(), email: null };
  if (!hasSupabase) return null;
  const token = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return resolve(await createClient());
  const db = createTokenClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return resolve(db, token);
}

/** Pages: redirects to /login when there is no session. */
export const getPageContext = cache(async (): Promise<Context> => {
  if (isDemo) return { repo: sharedDemoRepository(), email: null };
  const context = hasSupabase ? await resolve(await createClient()) : null;
  return context ?? redirect("/login");
});
