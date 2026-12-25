import { z } from "zod";
import { MONTH_RE } from "./dates";
import { MAX_CENTS } from "./money";
import { CURRENCIES } from "./types";

const name = (max: number) => z.string().trim().min(1, "Required").max(max);
const cents = z.number().int().positive().max(MAX_CENTS);
const bucket = z.enum(["needs", "wants", "savings"]);
const date = z.iso.date();

export const monthSchema = z.string().regex(MONTH_RE, "Use YYYY-MM");
export const idSchema = z.uuid();

export const transactionSchema = z.object({
  type: z.enum(["income", "expense"]),
  date,
  description: name(200),
  amountCents: cents,
  bucket: bucket.nullable().default(null),
  categoryId: z.uuid().nullable().default(null),
  notes: z.string().trim().max(500).nullable().default(null),
}).refine((t) => t.type === "expense" || (t.bucket === null && t.categoryId === null), {
  message: "Income has no bucket or category", path: ["bucket"],
});

export const profileSchema = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, "Use 3 to 30 letters, numbers or underscores"),
  fullName: name(100),
  telephone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a phone number such as +94 77 123 4567").nullable().default(null),
});

const email = z.email("Enter a valid email address").trim().toLowerCase().max(254);
export const signupSchema = profileSchema.extend({ email });
export const recoverSchema = z.object({ email });

export const importSchema = z.object({ transactions: z.array(transactionSchema).min(1).max(5000) });

export const categorySchema = z.object({ name: name(60), bucket, monthlyLimitCents: cents.nullable().default(null) });

export const plannedSchema = z.object({
  name: name(200),
  amountCents: cents,
  savedCents: z.number().int().min(0).max(MAX_CENTS).default(0),
  dueDate: date,
  bucket: bucket.default("needs"),
  repeatMonths: z.number().int().min(1).max(60).nullable().default(null),
});
export const paymentSchema = z.object({ date, amountCents: cents });

const pct = z.number().int().min(0).max(100);
export const workspaceSchema = z.object({
  name: name(80),
  currency: z.enum(CURRENCIES),
  timezone: z.string().refine((tz) => {
    try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
  }, "Unknown time zone"),
  needsPct: pct, wantsPct: pct, savingsPct: pct,
}).refine((w) => w.needsPct + w.wantsPct + w.savingsPct === 100, {
  message: "Targets must add up to 100%", path: ["needsPct"],
});
