"use client";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ProfileFields } from "./profile-fields";
import { ErrorNote } from "./ui";
import { VerifyEmail } from "./verify-email";

export function AuthForm({ mode, linkFailed = false }: { mode: "login" | "signup"; linkFailed?: boolean }) {
  const signup = mode === "signup";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkFailed ? "That link could not sign you in. If you just confirmed your email, sign in below. Otherwise the link has expired." : null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    const f = new FormData(e.currentTarget);
    const problem = await (signup ? register(f) : signIn());
    setBusy(false);
    if (problem) setError(problem);
  }
  async function signIn() {
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    if (error?.code === "email_not_confirmed") return setVerifying(true);
    if (error) return error.message;
    location.assign("/app");
  }
  async function register(f: FormData) {
    const db = createClient();
    const username = String(f.get("username")).trim().toLowerCase();
    const { data: free, error: checkError } = await db.rpc("username_available", { wanted: username });
    if (checkError) return "Accounts can't be created right now. Please try again later.";
    if (!free) return "That username is taken. Try another one.";
    const { data, error } = await db.auth.signUp({
      email, password,
      options: {
        emailRedirectTo: `${location.origin}/auth/callback`,
        data: { username, full_name: String(f.get("fullName")).trim(), telephone: String(f.get("telephone")).trim() },
      },
    });
    // The database refuses the whole sign-up if the username went to someone else a moment ago.
    if (error) return /database error/i.test(error.message) ? "Your account could not be created. Check your details or try another username." : error.message;
    if (data.session) location.assign("/app");
    else setVerifying(true);
  }
  async function reset() {
    if (!email) return setError("Enter your email first, then choose Forgot password.");
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/app/settings` });
    if (error) return setError(error.message);
    setNotice("If that email has an account, a link to set a new password is on its way.");
  }

  if (verifying) return <VerifyEmail email={email} onBack={() => setVerifying(false)} />;

  return (
    <form onSubmit={submit} className="card grid gap-5 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">{signup ? "Create your account" : "Sign in"}</h1>
      {signup && <ProfileFields />}
      <label className="field">Email<input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field">Password<input className="input" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} />
        {signup && <span className="text-xs">At least 8 characters</span>}
      </label>
      <ErrorNote>{error}</ErrorNote>
      {notice && <p role="status" className="rounded-xl bg-subtle px-3.5 py-2.5 text-sm">{notice}</p>}
      <button className="btn" disabled={busy}>{signup ? "Create account" : "Sign in"}</button>
      <div className="flex flex-wrap justify-between text-sm">
        <Link className="btn-text" href={signup ? "/login" : "/signup"}>{signup ? "I have an account" : "Create an account"}</Link>
        {!signup && <button type="button" className="btn-text" onClick={reset}>Forgot password</button>}
      </div>
    </form>
  );
}
