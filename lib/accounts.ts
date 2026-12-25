import "server-only";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import { getPool } from "./data/mariadb";
import { DataError } from "./data/repository";
import { existingAccountEmail, recoveryEmail, sendEmail, signupEmail, type Message } from "./email";
import { limitEmail } from "./email-limit";
import type { Profile } from "./types";

const SETTINGS = ["SUPABASE_SECRET_KEY", "RESEND_API_KEY", "EMAIL_FROM"] as const;

export interface AccountTools {
  /** Uses the secret key, so it must never leave the server. */
  admin: SupabaseClient;
  usernameTaken: (username: string) => Promise<boolean>;
  allow: (email: string) => Promise<void>;
  send: (to: string, message: Message) => Promise<void>;
}

export function accountTools(request: Request): AccountTools {
  const missing = SETTINGS.filter((name) => !process.env[name]);
  if (!SUPABASE_URL || missing.length) throw new Error(`Account emails are not set up. Missing: ${missing.join(", ") || "Supabase URL"}`);
  const secret = process.env.SUPABASE_SECRET_KEY!;
  const visitor = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const auth = { persistSession: false, autoRefreshToken: false };
  return {
    admin: createClient(SUPABASE_URL, secret, { auth }),
    usernameTaken: async (username) =>
      (await createClient(SUPABASE_URL, SUPABASE_KEY, { auth }).rpc("username_available", { wanted: username })).data === false,
    allow: (email) => limitEmail(getPool(), secret, email, visitor),
    send: sendEmail,
  };
}

/**
 * Creates an unconfirmed account and emails its code. Supabase makes the code but sends nothing.
 * The answer is the same when the address already has an account; only its owner is told, by email.
 *
 * The account starts with a random password. The browser sets the real one after the code is accepted,
 * so a password always belongs to someone who can read the inbox.
 */
export async function startSignup({ admin, usernameTaken, allow, send }: AccountTools, email: string, profile: Profile): Promise<void> {
  await allow(email);
  const { data, error } = await admin.auth.admin.generateLink({
    type: "signup", email, password: randomBytes(32).toString("base64url"),
    options: { data: { username: profile.username, full_name: profile.fullName, telephone: profile.telephone ?? "" } },
  });
  if (!error) return send(email, signupEmail(data.properties.email_otp));
  if (error.code === "email_exists") return send(email, existingAccountEmail());
  if (error.code === "email_address_invalid" || error.code === "validation_failed") throw new DataError("Enter a valid email address.");
  // The sign-up trigger refuses a taken username, which arrives here as a general database error.
  if (await usernameTaken(profile.username)) throw new DataError("That username is taken. Try another one.", 409);
  throw new Error(`Could not create the account: ${error.code} ${error.message}`);
}

/** Emails a sign-in code. An address without an account gets the same answer and no email. */
export async function startRecovery({ admin, allow, send }: AccountTools, email: string): Promise<void> {
  await allow(email);
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (!error) return send(email, recoveryEmail(data.properties.email_otp));
  if (error.code !== "user_not_found") throw new Error(`Could not create a code: ${error.code} ${error.message}`);
}
