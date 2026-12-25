/** Rows travel between the two databases with the column names both share. */
export type Row = Record<string, string | number | null>;

export const COPIED = {
  workspaces: ["id", "name", "currency", "timezone", "needs_pct", "wants_pct", "savings_pct", "created_at"],
  categories: ["id", "workspace_id", "name", "bucket", "monthly_limit_cents", "created_at"],
  transactions: ["id", "workspace_id", "type", "date", "description", "amount_cents", "bucket", "category_id", "notes", "created_at"],
  planned_expenses: ["id", "workspace_id", "name", "amount_cents", "saved_cents", "due_date", "bucket", "repeat_months", "created_at"],
} as const;
export type Table = keyof typeof COPIED;

export interface Snapshot { role: string; workspace: Row; categories: Row[]; transactions: Row[]; planned: Row[] }

/** The copy kept in Supabase, reached as the signed-in person. */
export interface Secondary {
  /** Everything in the person's workspace, or null if they have none. */
  load(): Promise<Snapshot | null>;
  save(table: Table, rows: Row[]): Promise<void>;
  remove(table: Table, workspaceId: string, ids: string[]): Promise<void>;
}
