export const APP_NAME = "Pocket";
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Shared in-memory sample data with no sign-in. Never active once Supabase is configured. */
export const isDemo = !hasSupabase && process.env.DEMO_MODE === "true";
