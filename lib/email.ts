import "server-only";
import { APP_NAME } from "./config";

export interface Message { subject: string; html: string; text: string }

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function write(subject: string, title: string, intro: string, code: string | null, note: string): Message {
  const box = code && `<p style="margin:0 0 24px;padding:18px;background:#f5f5f5;border-radius:12px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px">${escape(code)}</p>`;
  return {
    subject,
    text: [title, intro, code, note].filter(Boolean).join("\n\n"),
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#0c0c0c"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #e6e6e6;border-radius:16px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:18px;font-weight:bold">${APP_NAME}</p>
<h1 style="margin:0 0 8px;font-size:22px;line-height:1.3">${escape(title)}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#5c5c5c">${escape(intro)}</p>
${box ?? ""}
<p style="margin:0;font-size:13px;line-height:1.5;color:#5c5c5c">${escape(note)}</p>
</td></tr></table></td></tr></table>`,
  };
}

export const signupEmail = (code: string) => write(
  `${code} is your ${APP_NAME} code`, "Confirm your email", `Enter this code in ${APP_NAME} to finish creating your account.`, code,
  `The code expires soon and works once. If you did not sign up for ${APP_NAME}, ignore this email.`);

export const recoveryEmail = (code: string) => write(
  `${code} is your ${APP_NAME} code`, "Sign in with a code", `Enter this code in ${APP_NAME}. You can then set a new password in Settings.`, code,
  "The code expires soon and works once. If you did not ask for it, ignore this email and never share the code.");

export const existingAccountEmail = () => write(
  `You already have a ${APP_NAME} account`, "You already have an account", `Someone, probably you, tried to sign up for ${APP_NAME} with this email. Sign in instead, or choose Forgot password if you need a new one.`, null,
  "If this was not you, you can ignore this email. Nothing has changed.");

export async function sendEmail(to: string, message: Message): Promise<void> {
  const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, ...message }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
}
