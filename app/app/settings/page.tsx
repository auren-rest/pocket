import type { Metadata } from "next";
import { PageHead } from "@/components/page-head";
import { PasswordForm, ProfileForm, SettingsForm } from "@/components/settings-form";
import { isDemo } from "@/lib/config";
import { getPageContext } from "@/lib/context";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { repo } = await getPageContext();
  const [workspace, profile] = await Promise.all([repo.getWorkspace(), repo.getProfile()]);
  const timezones = [...new Set([workspace.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])];
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHead title="Settings" detail="Your details, and your budget's currency and targets" />
      <ProfileForm profile={profile} />
      <SettingsForm workspace={workspace} timezones={timezones} />
      {!isDemo && <PasswordForm />}
    </div>
  );
}
