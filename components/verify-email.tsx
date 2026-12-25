"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ErrorNote } from "./ui";

const RESEND_WAIT = 60;

/** `resend` asks for a new email and returns a problem to show, or null. `finish` runs once the code is accepted. */
export function VerifyEmail({ email, type, resend, finish, onBack }: {
  email: string; type: "email" | "recovery"; resend: () => Promise<string | null>; finish: () => Promise<string | null>; onBack: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_WAIT);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    const { error } = await createClient().auth.verifyOtp({ email, token: code, type });
    const problem = error
      ? error.code === "otp_expired" ? "That code is wrong or has expired. Check it, or send a new one." : error.message
      : await finish();
    if (problem) { setBusy(false); setError(problem); }
  }
  async function again() {
    setBusy(true); setError(null); setNotice(null);
    const problem = await resend();
    setBusy(false);
    if (problem) return setError(problem);
    setCode(""); setWait(RESEND_WAIT); setNotice("A new email is on its way. Use the newest code.");
  }

  return (
    <form onSubmit={verify} className="card grid gap-5 p-6 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-muted">{type === "email" ? "We sent an email to " : "If there is an account for "}<strong className="break-all text-ink">{email}</strong>{type === "email" ? ". Enter the code from it." : ", a code is on its way. Enter it here."}</p>
      </div>
      <label className="field">Code
        <input className="input text-center text-xl tracking-[0.4em]" name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus required
          pattern="[0-9]{6,10}" maxLength={10} title="The numbers from the email" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      {notice && <p role="status" className="rounded-xl bg-subtle px-3.5 py-2.5 text-sm">{notice}</p>}
      <button className="btn" disabled={busy}>Continue</button>
      <div className="flex flex-wrap justify-between text-sm">
        <button type="button" className="btn-text" onClick={onBack}>Back</button>
        <button type="button" className="btn-text" onClick={again} disabled={busy || wait > 0}>{wait > 0 ? `Send again in ${wait}s` : "Send again"}</button>
      </div>
      <p className="text-xs text-muted">Nothing after a few minutes? Check your spam folder and the spelling of your email.</p>
    </form>
  );
}
