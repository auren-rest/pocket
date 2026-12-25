"use client";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ProfileFields } from "./profile-fields";
import { ErrorNote } from "./ui";
import { VerifyEmail } from "./verify-email";

/** Returns the problem to show, or null. */
async function request(method: "POST" | "PUT", path: string, body: object): Promise<string | null> {
  try {
    const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (response.ok) return null;
    const { error } = await response.json();
    return Object.values(error.fields ?? {})[0] as string ?? error.message;
  } catch {
    return "Pocket could not be reached. Check your connection and try again.";
  }
}

type Step = { type: "email"; profile: object } | { type: "recovery"; keepPassword: boolean };

export function AuthForm({ mode, linkFailed = false }: { mode: "login" | "signup"; linkFailed?: boolean }) {
  const signup = mode === "signup";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkFailed ? "That link could not sign you in. If you just confirmed your email, sign in below. Otherwise choose Forgot password." : null);
  const [step, setStep] = useState<Step | null>(null);

  const ask = (s: Step) => s.type === "email"
    ? request("POST", "/api/auth/signup", { ...s.profile, email })
    : request("POST", "/api/auth/recover", { email });
  async function start(s: Step) {
    const problem = await ask(s);
    if (problem) setError(problem); else setStep(s);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    if (signup) {
      await start({ type: "email", profile: { username: f.get("username"), fullName: f.get("fullName"), telephone: String(f.get("telephone")).trim() || null } });
    } else {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (!error) return location.assign("/app");
      // The password was right, but the email was never confirmed.
      if (error.code === "email_not_confirmed") await start({ type: "recovery", keepPassword: true });
      else setError(error.message);
    }
    setBusy(false);
  }
  async function reset() {
    if (!email) return setError("Enter your email first, then choose Forgot password.");
    setBusy(true); setError(null);
    await start({ type: "recovery", keepPassword: false });
    setBusy(false);
  }
  async function finish(s: Step) {
    if (s.type === "recovery" && !s.keepPassword) { location.assign("/app/settings"); return null; }
    const { error } = await createClient().auth.updateUser({ password });
    if (error && error.code !== "same_password") {
      return `Your email is confirmed, but the password was not saved: ${error.message} Go back and choose Forgot password on the sign-in page.`;
    }
    // Matters only when someone signs up again before confirming. The first details stay if this fails.
    if (s.type === "email") await request("PUT", "/api/v1/profile", s.profile);
    location.assign("/app");
    return null;
  }

  if (step) return <VerifyEmail email={email.trim()} type={step.type} resend={() => ask(step)} finish={() => finish(step)} onBack={() => setStep(null)} />;

  return (
    <form onSubmit={submit} className="card grid gap-5 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">{signup ? "Create your account" : "Sign in"}</h1>
      {signup && <ProfileFields />}
      <label className="field">Email<input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field">Password<input className="input" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} />
        {signup && <span className="text-xs">At least 8 characters</span>}
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn" disabled={busy}>{signup ? "Create account" : "Sign in"}</button>
      <div className="flex flex-wrap justify-between text-sm">
        <Link className="btn-text" href={signup ? "/login" : "/signup"}>{signup ? "I have an account" : "Create an account"}</Link>
        {!signup && <button type="button" className="btn-text" onClick={reset} disabled={busy}>Forgot password</button>}
      </div>
    </form>
  );
}
