"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CURRENCIES, type Profile, type Workspace } from "@/lib/types";
import { ProfileFields } from "./profile-fields";
import { ErrorNote } from "./ui";
import { useSave } from "./use-save";

export function SettingsForm({ workspace, timezones }: { workspace: Workspace; timezones: string[] }) {
  const { save, busy, error } = useSave();
  const [saved, setSaved] = useState(false);
  const [pct, setPct] = useState({ needsPct: workspace.needsPct, wantsPct: workspace.wantsPct, savingsPct: workspace.savingsPct });
  const total = pct.needsPct + pct.wantsPct + pct.savingsPct;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaved(false);
    setSaved(!!(await save("PUT", "workspace", { name: f.get("name"), currency: f.get("currency"), timezone: f.get("timezone"), ...pct })));
  }
  return (
    <form onSubmit={submit} onChange={() => setSaved(false)} className="card grid gap-4 sm:grid-cols-3">
      <label className="field">Budget name<input className="input" name="name" required maxLength={80} defaultValue={workspace.name} /></label>
      <label className="field">Currency<select className="input" name="currency" defaultValue={workspace.currency}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="field">Time zone<select className="input" name="timezone" defaultValue={workspace.timezone}>{timezones.map((t) => <option key={t}>{t}</option>)}</select></label>
      {([["needsPct", "Needs"], ["wantsPct", "Wants"], ["savingsPct", "Savings"]] as const).map(([k, label]) => (
        <label key={k} className="field">{label} target, %
          <input className="input" type="number" min={0} max={100} required value={pct[k]} onChange={(e) => setPct({ ...pct, [k]: Number(e.target.value) })} />
        </label>
      ))}
      <p className={`text-sm sm:col-span-3 ${total === 100 ? "text-muted" : "text-danger"}`}>
        {total === 100 ? "50/30/20 is a starting point. Raise needs if rent or food takes more where you live." : `Targets add up to ${total}%. They need to reach 100%.`}
      </p>
      <div className="grid gap-3 sm:col-span-3">
        <ErrorNote>{error}</ErrorNote>
        <div className="flex items-center gap-3"><button className="btn" disabled={busy || total !== 100}>Save settings</button>{saved && <span role="status" className="text-sm text-muted">Settings saved</span>}</div>
      </div>
    </form>
  );
}

export function ProfileForm({ profile }: { profile: Profile | null }) {
  const { save, busy, error } = useSave();
  const [saved, setSaved] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaved(false);
    setSaved(!!(await save("PUT", "profile", { username: f.get("username"), fullName: f.get("fullName"), telephone: String(f.get("telephone")).trim() || null })));
  }
  return (
    <form onSubmit={submit} onChange={() => setSaved(false)} className="card grid items-start gap-4 sm:grid-cols-3">
      <h2 className="title sm:col-span-3">Your details</h2>
      <ProfileFields initial={profile} />
      <div className="grid gap-3 sm:col-span-3">
        <ErrorNote>{error}</ErrorNote>
        <div className="flex items-center gap-3"><button className="btn" disabled={busy}>Save details</button>{saved && <span role="status" className="text-sm text-muted">Details saved</span>}</div>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password: String(new FormData(form).get("password")) });
    setBusy(false);
    setMessage(error ? { ok: false, text: error.message } : { ok: true, text: "Password changed" });
    if (!error) form.reset();
  }
  return (
    <form onSubmit={submit} className="card grid gap-4 sm:max-w-sm">
      <label className="field">New password<input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      {message && (message.ok ? <p role="status" className="text-sm text-muted">{message.text}</p> : <ErrorNote>{message.text}</ErrorNote>)}
      <div><button className="btn" disabled={busy}>Change password</button></div>
    </form>
  );
}

export function SignOut() {
  return <button className="btn-text w-full text-left hover:bg-subtle" onClick={async () => { await createClient().auth.signOut({ scope: "local" }); location.assign("/login"); }}>Sign out</button>;
}
