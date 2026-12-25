import type { Profile } from "@/lib/types";

/** Shared by sign-up and Settings, so both ask the same way. The database enforces the same rules. */
export function ProfileFields({ initial }: { initial?: Profile | null }) {
  return (
    <>
      <label className="field">Full name<input className="input" name="fullName" autoComplete="name" required maxLength={100} defaultValue={initial?.fullName} /></label>
      <label className="field">Username
        <input className="input" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={30}
          pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores only" defaultValue={initial?.username} />
        <span className="text-xs">3 to 30 letters, numbers or underscores</span>
      </label>
      <label className="field">Telephone (optional)
        <input className="input" name="telephone" type="tel" autoComplete="tel" maxLength={20} pattern="\+?[0-9 \(\)\-]{7,20}" title="7 to 20 digits, such as +94 77 123 4567" defaultValue={initial?.telephone ?? ""} />
      </label>
    </>
  );
}
