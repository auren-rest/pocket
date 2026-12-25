"use client";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ErrorNote } from "./ui";

export function AuthForm({ mode, linkFailed = false }: { mode: "login" | "signup"; linkFailed?: boolean }) {
  const signup = mode === "signup";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkFailed ? "That link has expired or was already used. Sign in, or ask for a new one." : null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    const auth = createClient().auth;
    const { data, error } = signup
      ? await auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } })
      : await auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.session) return location.assign("/app");
    setNotice("Check your email and open the link to finish creating your account.");
  }
  async function reset() {
    if (!email) return setError("Enter your email first, then choose Forgot password.");
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/app/settings` });
    if (error) return setError(error.message);
    setNotice("If that email has an account, a link to set a new password is on its way.");
  }

  return (
    <form onSubmit={submit} className="card grid gap-5 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">{signup ? "Create your account" : "Sign in"}</h1>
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
