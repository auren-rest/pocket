import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Category, CategoryInput, Planned, PlannedInput, Profile, Transaction, TransactionInput, Workspace } from "../types";
import { DataError, type Repository } from "./repository";
import { COPIED, type Row as CopiedRow, type Secondary } from "./secondary";

type Row = Record<string, unknown>;

const toWorkspace = (r: Row) => ({
  id: r.id, name: r.name, currency: r.currency, timezone: r.timezone,
  needsPct: r.needs_pct, wantsPct: r.wants_pct, savingsPct: r.savings_pct,
}) as Workspace;
const toTransaction = (r: Row) => ({
  id: r.id, type: r.type, date: r.date, description: r.description, amountCents: Number(r.amount_cents),
  bucket: r.bucket, categoryId: r.category_id, notes: r.notes,
}) as Transaction;
const toCategory = (r: Row) => ({
  id: r.id, name: r.name, bucket: r.bucket,
  monthlyLimitCents: r.monthly_limit_cents === null ? null : Number(r.monthly_limit_cents),
}) as Category;
const toPlanned = (r: Row) => ({
  id: r.id, name: r.name, amountCents: Number(r.amount_cents), savedCents: Number(r.saved_cents),
  dueDate: r.due_date, bucket: r.bucket, repeatMonths: r.repeat_months,
}) as Planned;

const toProfile = (r: Row) => ({ username: r.username, fullName: r.full_name, telephone: r.telephone }) as Profile;

const fromTransaction = (t: TransactionInput) => ({
  type: t.type, date: t.date, description: t.description, amount_cents: t.amountCents,
  bucket: t.bucket, category_id: t.categoryId, notes: t.notes,
});
const fromCategory = (c: CategoryInput) => ({ name: c.name, bucket: c.bucket, monthly_limit_cents: c.monthlyLimitCents });
const fromPlanned = (p: PlannedInput) => ({
  name: p.name, amount_cents: p.amountCents, saved_cents: p.savedCents, due_date: p.dueDate,
  bucket: p.bucket, repeat_months: p.repeatMonths,
});

function check(error: PostgrestError | null): void {
  if (!error) return;
  if (error.code === "23505") throw new DataError("That name is already in use.", 409);
  if (error.code === "23503") throw new DataError("That category does not exist.");
  throw new Error(`Database error ${error.code}: ${error.message}`);
}

const PAGE = 1000; // Supabase caps a response at 1,000 rows by default.

/** The person's own details, kept next to their sign-in whichever database holds the budgets. */
export const supabaseProfile = (db: SupabaseClient, userId: string): Pick<Repository, "getProfile" | "saveProfile"> => ({
  async getProfile() {
    const { data, error } = await db.from("profiles").select().eq("user_id", userId).maybeSingle();
    check(error);
    return data && toProfile(data);
  },
  async saveProfile(p) {
    const { data, error } = await db.from("profiles")
      .upsert({ user_id: userId, username: p.username, full_name: p.fullName, telephone: p.telephone }).select().single();
    check(error);
    return toProfile(data as Row);
  },
});

/** Supabase as the second copy when MariaDB is the main database. */
export function supabaseSecondary(db: SupabaseClient, userId: string): Secondary {
  const chunks = <T>(list: T[], size: number) =>
    Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
  return {
    async load() {
      const { data: member, error } = await db.from("workspace_members").select("workspace_id, role")
        .eq("user_id", userId).order("created_at").limit(1).maybeSingle();
      check(error);
      if (!member) return null;
      const all = async (table: "categories" | "transactions" | "planned_expenses") => {
        const rows: CopiedRow[] = [];
        for (;;) {
          const { data, error } = await db.from(table).select(COPIED[table].join(",")).eq("workspace_id", member.workspace_id)
            .order("id").range(rows.length, rows.length + PAGE - 1);
          check(error);
          rows.push(...((data ?? []) as unknown as CopiedRow[]));
          if ((data ?? []).length < PAGE) return rows;
        }
      };
      const { data: workspace, error: failed } = await db.from("workspaces").select(COPIED.workspaces.join(",")).eq("id", member.workspace_id).single();
      check(failed);
      const [categories, transactions, planned] = await Promise.all([all("categories"), all("transactions"), all("planned_expenses")]);
      return { role: member.role, workspace: workspace as unknown as CopiedRow, categories, transactions, planned };
    },
    async save(table, rows) {
      if (table === "workspaces") {
        // People may change these columns only, and may not create a workspace.
        for (const { id, name, currency, timezone, needs_pct, wants_pct, savings_pct } of rows) {
          check((await db.from(table).update({ name, currency, timezone, needs_pct, wants_pct, savings_pct }).eq("id", id)).error);
        }
        return;
      }
      for (const part of chunks(rows, 500)) check((await db.from(table).upsert(part)).error);
    },
    async remove(table, workspaceId, ids) {
      for (const part of chunks(ids, 100)) check((await db.from(table).delete().eq("workspace_id", workspaceId).in("id", part)).error);
    },
  };
}

/** Returns null when the user belongs to no workspace. */
export async function supabaseRepository(db: SupabaseClient, userId: string): Promise<Repository | null> {
  const { data: member, error } = await db.from("workspace_members").select("workspace_id")
    .eq("user_id", userId).order("created_at").limit(1).maybeSingle();
  check(error);
  if (!member) return null;
  const ws = member.workspace_id as string;

  async function insert(table: string, row: Row): Promise<Row> {
    const { data, error } = await db.from(table).insert({ ...row, workspace_id: ws }).select().single();
    check(error);
    return data as Row;
  }
  async function update(table: string, id: string, row: Row): Promise<Row | null> {
    const { data, error } = await db.from(table).update(row).eq("id", id).eq("workspace_id", ws).select().maybeSingle();
    check(error);
    return data as Row | null;
  }
  async function remove(table: string, id: string): Promise<boolean> {
    const { data, error } = await db.from(table).delete().eq("id", id).eq("workspace_id", ws).select("id");
    check(error);
    return (data ?? []).length > 0;
  }

  return {
    ...supabaseProfile(db, userId),

    async getWorkspace() {
      const { data, error } = await db.from("workspaces").select().eq("id", ws).single();
      check(error);
      return toWorkspace(data as Row);
    },
    async updateWorkspace(w) {
      const { data, error } = await db.from("workspaces").update({
        name: w.name, currency: w.currency, timezone: w.timezone,
        needs_pct: w.needsPct, wants_pct: w.wantsPct, savings_pct: w.savingsPct,
      }).eq("id", ws).select().single();
      check(error);
      return toWorkspace(data as Row);
    },

    async listTransactions({ from, to }) {
      const all: Transaction[] = [];
      for (let start = 0; ; start += PAGE) {
        const { data, error } = await db.from("transactions").select()
          .eq("workspace_id", ws).gte("date", from).lte("date", to)
          .order("date", { ascending: false }).order("created_at", { ascending: false }).order("id")
          .range(start, start + PAGE - 1);
        check(error);
        all.push(...(data ?? []).map(toTransaction));
        if ((data ?? []).length < PAGE) return all;
      }
    },
    async createTransactions(input) {
      const { data, error } = await db.from("transactions")
        .insert(input.map((t) => ({ ...fromTransaction(t), workspace_id: ws }))).select();
      check(error);
      return (data ?? []).map(toTransaction);
    },
    async updateTransaction(id, input) {
      const row = await update("transactions", id, fromTransaction(input));
      return row && toTransaction(row);
    },
    deleteTransaction: (id) => remove("transactions", id),

    async listCategories() {
      const { data, error } = await db.from("categories").select().eq("workspace_id", ws).order("bucket").order("name");
      check(error);
      return (data ?? []).map(toCategory);
    },
    createCategory: async (input) => toCategory(await insert("categories", fromCategory(input))),
    async updateCategory(id, input) {
      const row = await update("categories", id, fromCategory(input));
      return row && toCategory(row);
    },
    deleteCategory: (id) => remove("categories", id),

    async listPlanned() {
      const { data, error } = await db.from("planned_expenses").select().eq("workspace_id", ws).order("due_date");
      check(error);
      return (data ?? []).map(toPlanned);
    },
    createPlanned: async (input) => toPlanned(await insert("planned_expenses", fromPlanned(input))),
    async updatePlanned(id, input) {
      const row = await update("planned_expenses", id, fromPlanned(input));
      return row && toPlanned(row);
    },
    deletePlanned: (id) => remove("planned_expenses", id),
    async payPlanned(id, { date, amountCents }) {
      const { data, error } = await db.rpc("pay_planned_expense", { planned_id: id, paid_on: date, paid_cents: amountCents });
      check(error);
      return data === true;
    },
  };
}
