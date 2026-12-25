import "server-only";
import { randomUUID } from "node:crypto";
import { createPool, type Pool, type PoolConnection } from "mariadb";
import { addMonthsToDate } from "../dates";
import type { Category, CategoryInput, Planned, PlannedInput, Transaction, TransactionInput, Workspace } from "../types";
import { DataError, type Repository } from "./repository";
import { COPIED, type Row, type Secondary, type Table } from "./secondary";

/** The person's own details stay with their account in Supabase. */
export type BudgetRepository = Omit<Repository, "getProfile" | "saveProfile">;

const SETTINGS = ["MARIADB_HOST", "MARIADB_PORT", "MARIADB_USER", "MARIADB_PASSWORD", "MARIADB_DATABASE"] as const;

/** True once any MariaDB setting exists, so a forgotten one is an error and never a silent switch to Supabase. */
export const usesMariadb = () => SETTINGS.some((name) => process.env[name]);

const g = globalThis as typeof globalThis & { __mariadb?: Pool };
export function getPool(): Pool {
  if (g.__mariadb) return g.__mariadb;
  const missing = SETTINGS.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`MariaDB settings are missing: ${missing.join(", ")}`);
  return (g.__mariadb = openPool({
    host: process.env.MARIADB_HOST!, port: Number(process.env.MARIADB_PORT), user: process.env.MARIADB_USER!,
    password: process.env.MARIADB_PASSWORD!, database: process.env.MARIADB_DATABASE!,
  }));
}

export const openPool = (server: { host: string; port: number; user: string; password: string; database: string }): Pool =>
  createPool({
    ...server,
    ssl: true, // Always encrypted. The driver also checks the server's identity.
    connectionLimit: 5, minimumIdle: 0, idleTimeout: 30, connectTimeout: 5_000, acquireTimeout: 10_000,
    dateStrings: true, bigIntAsNumber: true, insertIdAsNumber: true,
  });

const toWorkspace = (r: Row) => ({
  id: r.id, name: r.name, currency: r.currency, timezone: r.timezone,
  needsPct: r.needs_pct, wantsPct: r.wants_pct, savingsPct: r.savings_pct,
}) as Workspace;
const toTransaction = (r: Row) => ({
  id: r.id, type: r.type, date: r.date, description: r.description, amountCents: r.amount_cents,
  bucket: r.bucket, categoryId: r.category_id, notes: r.notes,
}) as Transaction;
const toCategory = (r: Row) => ({ id: r.id, name: r.name, bucket: r.bucket, monthlyLimitCents: r.monthly_limit_cents }) as Category;
const toPlanned = (r: Row) => ({
  id: r.id, name: r.name, amountCents: r.amount_cents, savedCents: r.saved_cents,
  dueDate: r.due_date, bucket: r.bucket, repeatMonths: r.repeat_months,
}) as Planned;

// Postgres sends 2026-12-25T05:27:35.32+00:00 and MariaDB stores UTC as 2026-12-25 05:27:35.320000.
const toMariaTime = (iso: string) => iso.replace("T", " ").replace(/(Z|\+00:00)$/, "");
const toIsoTime = (time: string) => `${time.replace(" ", "T")}Z`;

const insertSql = (table: Table) =>
  `INSERT INTO ${table} (${COPIED[table].join(", ")}) VALUES (${COPIED[table].map(() => "?").join(", ")})`;
const values = (table: Table, row: Row) =>
  COPIED[table].map((c) => (c === "created_at" ? toMariaTime(String(row[c])) : row[c] ?? null));

async function transaction<T>(c: PoolConnection, work: () => Promise<T>): Promise<T> {
  try {
    await c.beginTransaction();
    const result = await work();
    await c.commit();
    return result;
  } catch (e) {
    await c.rollback().catch(() => {});
    const code = (e as { errno?: number }).errno;
    if (code === 1062) throw new DataError("That name is already in use.", 409);
    if (code === 1452) throw new DataError("That category does not exist.");
    throw e;
  }
}

/** Runs work while no other request holds the same named lock. Work must use the given connection only. */
async function locked<T>(pool: Pool, name: string, work: (c: PoolConnection) => Promise<T>): Promise<T> {
  const c = await pool.getConnection();
  try {
    const [row] = await c.query<{ ok: number | null }[]>("SELECT GET_LOCK(?, 8) AS ok", [name]);
    if (row.ok !== 1) throw new Error(`Timed out waiting for ${name}`);
    try { return await work(c); } finally { await c.query("DO RELEASE_LOCK(?)", [name]); }
  } finally {
    await c.release();
  }
}

/**
 * Finds the person's workspace. The first time, it copies their budget over from Supabase.
 * Returns null when they have no workspace in either database.
 */
export async function findWorkspace(pool: Pool, userId: string, secondary: Secondary): Promise<string | null> {
  const find = async (db: Pool | PoolConnection) => {
    const [row] = await db.query<{ workspace_id: string }[]>(
      "SELECT workspace_id FROM workspace_members WHERE user_id = ? ORDER BY created_at LIMIT 1", [userId]);
    return row?.workspace_id ?? null;
  };
  return (await find(pool)) ?? locked(pool, `pocket-first-${userId}`, async (c) => {
    const existing = await find(c);
    if (existing) return existing;
    const copy = await secondary.load();
    if (!copy) return null;
    const ws = String(copy.workspace.id);
    await transaction(c, async () => {
      const known = await c.query<Row[]>("SELECT id FROM workspaces WHERE id = ? FOR UPDATE", [ws]);
      if (!known.length) {
        await c.query(insertSql("workspaces"), values("workspaces", copy.workspace));
        for (const [table, rows] of [["categories", copy.categories], ["transactions", copy.transactions], ["planned_expenses", copy.planned]] as const) {
          if (rows.length) await c.batch(insertSql(table), rows.map((r) => values(table, r)));
        }
      }
      await c.query("INSERT INTO workspace_members (user_id, workspace_id, role, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP(6))", [userId, ws, copy.role]);
    });
    return ws;
  });
}

/** `changed` is called after each saved change, so the Supabase copy can catch up. */
export function mariadbRepository(pool: Pool, ws: string, changed: () => void): BudgetRepository {
  const list = <T>(sql: string, params: unknown[]) => pool.query<T[]>(sql, params);

  async function write<T>(work: (c: PoolConnection, copy: (table: Table, ids: string[]) => Promise<void>) => Promise<T>): Promise<T> {
    let queued = false;
    const c = await pool.getConnection();
    try {
      return await transaction(c, () => work(c, async (table, ids) => {
        if (!ids.length) return;
        await c.batch("INSERT INTO sync_queue (workspace_id, table_name, row_id) VALUES (?, ?, ?)", ids.map((id) => [ws, table, id]));
        queued = true;
      }));
    } finally {
      await c.release();
      if (queued) changed();
    }
  }
  const insert = <T extends object>(table: Exclude<Table, "workspaces">, items: T[], toRow: (item: T) => Row) =>
    write(async (c, copy) => {
      const created_at = new Date().toISOString();
      const rows = items.map((item) => ({ ...toRow(item), id: randomUUID(), workspace_id: ws, created_at }));
      if (rows.length) await c.batch(insertSql(table), rows.map((r) => values(table, r)));
      await copy(table, rows.map((r) => r.id));
      return rows as Row[];
    });
  const update = (table: Exclude<Table, "workspaces">, id: string, row: Row) =>
    write(async (c, copy) => {
      const columns = Object.keys(row);
      const { affectedRows } = await c.query(
        `UPDATE ${table} SET ${columns.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND workspace_id = ?`,
        [...Object.values(row), id, ws]);
      if (!affectedRows) return false;
      await copy(table, [id]);
      return true;
    });
  const remove = (table: Exclude<Table, "workspaces">, id: string) =>
    write(async (c, copy) => {
      // Transactions outlive their category. Supabase does the same for its copy.
      if (table === "categories") await c.query("UPDATE transactions SET category_id = NULL WHERE category_id = ? AND workspace_id = ?", [id, ws]);
      const { affectedRows } = await c.query(`DELETE FROM ${table} WHERE id = ? AND workspace_id = ?`, [id, ws]);
      if (!affectedRows) return false;
      await copy(table, [id]);
      return true;
    });

  const fromTransaction = (t: TransactionInput): Row => ({
    type: t.type, date: t.date, description: t.description, amount_cents: t.amountCents,
    bucket: t.bucket, category_id: t.categoryId, notes: t.notes,
  });
  const fromCategory = (x: CategoryInput): Row => ({ name: x.name, bucket: x.bucket, monthly_limit_cents: x.monthlyLimitCents });
  const fromPlanned = (p: PlannedInput): Row => ({
    name: p.name, amount_cents: p.amountCents, saved_cents: p.savedCents, due_date: p.dueDate, bucket: p.bucket, repeat_months: p.repeatMonths,
  });

  const getWorkspace = async () => {
    const [row] = await list<Row>("SELECT * FROM workspaces WHERE id = ?", [ws]);
    return toWorkspace(row);
  };

  return {
    getWorkspace,
    async updateWorkspace(w) {
      await write(async (c, copy) => {
        await c.query("UPDATE workspaces SET name = ?, currency = ?, timezone = ?, needs_pct = ?, wants_pct = ?, savings_pct = ? WHERE id = ?",
          [w.name, w.currency, w.timezone, w.needsPct, w.wantsPct, w.savingsPct, ws]);
        await copy("workspaces", [ws]);
      });
      return getWorkspace();
    },

    listTransactions: async ({ from, to }) =>
      (await list<Row>("SELECT * FROM transactions WHERE workspace_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC, created_at DESC, id", [ws, from, to])).map(toTransaction),
    createTransactions: async (input) => (await insert("transactions", input, fromTransaction)).map(toTransaction),
    updateTransaction: async (id, input) => ((await update("transactions", id, fromTransaction(input))) ? { ...input, id } : null),
    deleteTransaction: (id) => remove("transactions", id),

    listCategories: async () =>
      (await list<Row>("SELECT * FROM categories WHERE workspace_id = ? ORDER BY bucket, name", [ws])).map(toCategory),
    createCategory: async (input) => toCategory((await insert("categories", [input], fromCategory))[0]),
    updateCategory: async (id, input) => ((await update("categories", id, fromCategory(input))) ? { ...input, id } : null),
    deleteCategory: (id) => remove("categories", id),

    listPlanned: async () =>
      (await list<Row>("SELECT * FROM planned_expenses WHERE workspace_id = ? ORDER BY due_date, created_at", [ws])).map(toPlanned),
    createPlanned: async (input) => toPlanned((await insert("planned_expenses", [input], fromPlanned))[0]),
    updatePlanned: async (id, input) => ((await update("planned_expenses", id, fromPlanned(input))) ? { ...input, id } : null),
    deletePlanned: (id) => remove("planned_expenses", id),
    payPlanned: (id, { date, amountCents }) =>
      write(async (c, copy) => {
        const [row] = await c.query<Row[]>("SELECT * FROM planned_expenses WHERE id = ? AND workspace_id = ? FOR UPDATE", [id, ws]);
        if (!row) return false;
        const p = toPlanned(row);
        const paid = randomUUID();
        await c.query(insertSql("transactions"), values("transactions", {
          id: paid, workspace_id: ws, type: "expense", date, description: p.name, amount_cents: amountCents,
          bucket: p.bucket, category_id: null, notes: null, created_at: new Date().toISOString(),
        }));
        if (p.repeatMonths) {
          await c.query("UPDATE planned_expenses SET due_date = ?, saved_cents = 0 WHERE id = ?", [addMonthsToDate(p.dueDate, p.repeatMonths), id]);
        } else {
          await c.query("DELETE FROM planned_expenses WHERE id = ?", [id]);
        }
        await copy("transactions", [paid]);
        await copy("planned_expenses", [id]);
        return true;
      }),
  };
}

const QUEUE_LIMIT = 500;

/**
 * Brings the Supabase copy up to date. It always sends a row's newest state, so repeating it is harmless.
 * Whatever fails stays in the queue and is tried again after the next change. Returns how many are left.
 */
export function syncSecondary(pool: Pool, ws: string, secondary: Secondary): Promise<number> {
  return locked(pool, `pocket-sync-${ws}`, async (c) => {
    for (;;) {
      const queue = await c.query<{ id: number; table_name: Table; row_id: string }[]>(
        "SELECT id, table_name, row_id FROM sync_queue WHERE workspace_id = ? ORDER BY id LIMIT ?", [ws, QUEUE_LIMIT]);
      const failed = new Set<string>();
      const current = {} as Record<Table, { rows: Row[]; gone: string[] }>;
      for (const table of Object.keys(COPIED) as Table[]) {
        const ids = [...new Set(queue.filter((q) => q.table_name === table).map((q) => q.row_id))];
        const rows = ids.length
          ? await c.query<Row[]>(`SELECT ${COPIED[table].join(", ")} FROM ${table} WHERE id IN (?) AND ${table === "workspaces" ? "id" : "workspace_id"} = ?`, [ids, ws])
          : [];
        const found = new Set(rows.map((r) => r.id));
        current[table] = { rows: rows.map((r) => ({ ...r, created_at: toIsoTime(String(r.created_at)) })), gone: ids.filter((id) => !found.has(id)) };
      }
      const attempt = async (table: Table, ids: string[], work: () => Promise<void>) => {
        try {
          if (ids.length) await work();
          return true;
        } catch (e) {
          console.error(`Supabase copy of ${table} is behind:`, e);
          ids.forEach((id) => failed.add(`${table}:${id}`));
          return false;
        }
      };
      // Removals first, so a freed category name can be used again.
      for (const table of ["transactions", "planned_expenses", "categories"] as const) {
        const { gone } = current[table];
        await attempt(table, gone, () => secondary.remove(table, ws, gone));
      }
      // Categories before the transactions that point at them.
      for (const table of ["workspaces", "categories", "transactions", "planned_expenses"] as const) {
        const { rows } = current[table];
        await attempt(table, rows.map((r) => String(r.id)), () => secondary.save(table, rows));
      }
      const done = queue.filter((q) => !failed.has(`${q.table_name}:${q.row_id}`)).map((q) => q.id);
      if (done.length) await c.query("DELETE FROM sync_queue WHERE id IN (?)", [done]);
      if (failed.size || queue.length < QUEUE_LIMIT) {
        const [left] = await c.query<{ n: number }[]>("SELECT COUNT(*) AS n FROM sync_queue WHERE workspace_id = ?", [ws]);
        return left.n;
      }
    }
  });
}
