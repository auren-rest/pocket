/** All money is an integer number of hundredths (cents). Never store floats. */
export type Cents = number;
export type Bucket = "needs" | "wants" | "savings";
export type TransactionType = "income" | "expense";

export const BUCKETS: Bucket[] = ["needs", "wants", "savings"];
export const BUCKET_LABEL: Record<Bucket, string> = {
  needs: "Needs",
  wants: "Wants",
  savings: "Savings",
};
export const CURRENCIES = ["LKR", "USD", "EUR", "GBP", "INR", "AUD", "CAD", "SGD", "AED"] as const;

export interface Workspace {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
}
export type WorkspaceInput = Omit<Workspace, "id">;

export interface Profile {
  username: string;
  fullName: string;
  telephone: string | null;
}

export interface TransactionInput {
  type: TransactionType;
  date: string; // YYYY-MM-DD
  description: string;
  amountCents: Cents;
  bucket: Bucket | null;
  categoryId: string | null;
  notes: string | null;
}
export interface Transaction extends TransactionInput {
  id: string;
}

export interface CategoryInput {
  name: string;
  bucket: Bucket;
  monthlyLimitCents: Cents | null;
}
export interface Category extends CategoryInput {
  id: string;
}

export interface PlannedInput {
  name: string;
  amountCents: Cents;
  savedCents: Cents;
  dueDate: string;
  bucket: Bucket;
  repeatMonths: number | null;
}
export interface Planned extends PlannedInput {
  id: string;
}
