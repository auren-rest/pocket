import type { Metadata } from "next";
import { PageHead } from "@/components/page-head";
import { PasswordForm, SettingsForm } from "@/components/settings-form";
import { isDemo } from "@/lib/config";
import { getPageContext } from "@/lib/context";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const workspace = await (await getPageContext()).repo.getWorkspace();
  const timezones = [...new Set([workspace.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])];
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHead title="Settings" detail="Your budget's name, currency and targets" />
      <SettingsForm workspace={workspace} timezones={timezones} />
      {!isDemo && <PasswordForm />}
    </div>
  );
}
