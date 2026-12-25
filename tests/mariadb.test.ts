import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "mariadb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { findWorkspace, mariadbRepository, openPool, syncSecondary } from "@/lib/data/mariadb";
import type { Row, Secondary, Snapshot, Table } from "@/lib/data/secondary";
import type { TransactionInput } from "@/lib/types";

// Needs a disposable MariaDB, such as the one in ci.yml. Never point this at a real one.
const port = Number(process.env.MARIADB_TEST_PORT);
const time = "2026-11-01T08:30:00.123456+00:00";
const spend = (over: Partial<TransactionInput> = {}): TransactionInput =>
  ({ type: "expense", date: "2026-11-02", description: "Rent", amountCents: 4050, bucket: "needs", categoryId: null, notes: null, ...over });

/** Stands in for Supabase and can be told to fail. */
class Copy implements Secondary {
  down = false;
  tables: Record<Table, Map<string, Row>> = { workspaces: new Map(), categories: new Map(), transactions: new Map(), planned_expenses: new Map() };
  constructor(readonly start: Snapshot | null) {
    if (!start) return;
    this.tables.workspaces.set(String(start.workspace.id), start.workspace);
    for (const [t, rows] of [["categories", start.categories], ["transactions", start.transactions], ["planned_expenses", start.planned]] as const) {
      rows.forEach((r) => this.tables[t].set(String(r.id), r));
    }
  }
  load = async () => this.start;
  async save(table: Table, rows: Row[]) {
    if (this.down) throw new Error("Supabase is down");
    for (const r of rows) {
      if (table === "transactions" && r.category_id && !this.tables.categories.has(String(r.category_id))) throw new Error("category missing");
      this.tables[table].set(String(r.id), r);
    }
  }
  async remove(table: Table, _ws: string, ids: string[]) {
    if (this.down) throw new Error("Supabase is down");
    ids.forEach((id) => this.tables[table].delete(id));
  }
}

const account = () => {
  const ws = randomUUID(), category = randomUUID();
  return new Copy({
    role: "owner",
    workspace: { id: ws, name: "My budget", currency: "LKR", timezone: "Asia/Colombo", needs_pct: 50, wants_pct: 30, savings_pct: 20, created_at: time },
    categories: [{ id: category, workspace_id: ws, name: "Groceries", bucket: "needs", monthly_limit_cents: null, created_at: time }],
    transactions: [{ id: randomUUID(), workspace_id: ws, type: "expense", date: "2026-11-01", description: "සිංහල 🛒", amount_cents: 999_999_999_999, bucket: "needs", category_id: category, notes: null, created_at: time }],
    planned: [{ id: randomUUID(), workspace_id: ws, name: "Insurance", amount_cents: 120000, saved_cents: 500, due_date: "2026-11-30", bucket: "needs", repeat_months: 3, created_at: time }],
  });
};
const all = { from: "2000-01-01", to: "2100-01-01" };

describe.skipIf(!port)("MariaDB as the main database", () => {
  let pool: Pool;
  const open = async (copy = account()) => {
    const user = randomUUID();
    const ws = (await findWorkspace(pool, user, copy))!;
    const changed = vi.fn();
    return { user, ws, copy, changed, repo: mariadbRepository(pool, ws, changed) };
  };
  let a: Awaited<ReturnType<typeof open>>;
  let b: Awaited<ReturnType<typeof open>>;

  beforeAll(async () => {
    pool = openPool({ host: "127.0.0.1", port, user: "root", password: "test-only", database: "pocket_test" });
    const sql = readFileSync("mariadb/schema.sql", "utf8").replace(/^\s*--.*$/gm, "");
    for (let run = 0; run < 2; run++) for (const s of sql.split(";")) if (s.trim()) await pool.query(s);
  });
  beforeEach(async () => { [a, b] = [await open(), await open()]; });
  afterAll(() => pool.end());

  it("uses an encrypted connection", async () => {
    const [row] = await pool.query("SHOW STATUS LIKE 'Ssl_cipher'");
    expect(row.Value).not.toBe("");
  });

  it("brings an existing budget over exactly once", async () => {
    expect(await a.repo.getWorkspace()).toMatchObject({ id: a.ws, currency: "LKR", needsPct: 50 });
    const [t] = await a.repo.listTransactions(all);
    expect(t).toMatchObject({ date: "2026-11-01", description: "සිංහල 🛒", amountCents: 999_999_999_999 });
    expect(await a.repo.listPlanned()).toMatchObject([{ dueDate: "2026-11-30", savedCents: 500, repeatMonths: 3 }]);

    const copy = account(), user = randomUUID();
    const found = await Promise.all(Array.from({ length: 8 }, () => findWorkspace(pool, user, copy)));
    expect(new Set(found).size).toBe(1);
    expect(await mariadbRepository(pool, found[0]!, () => {}).listTransactions(all)).toHaveLength(1);
    expect(await findWorkspace(pool, randomUUID(), new Copy(null))).toBeNull();
  });

  it("adds, changes and removes", async () => {
    const [one, two] = await a.repo.createTransactions([spend(), spend({ date: "2026-11-05", notes: "It's \"paid\"; --" })]);
    expect((await a.repo.listTransactions({ from: "2026-11-02", to: "2026-11-05" })).map((t) => t.id)).toEqual([two.id, one.id]);
    expect(await a.repo.updateTransaction(one.id, spend({ amountCents: 1 }))).toMatchObject({ id: one.id, amountCents: 1 });
    expect(await a.repo.updateTransaction(one.id, spend({ amountCents: 1 }))).not.toBeNull();
    expect(await a.repo.deleteTransaction(one.id)).toBe(true);
    expect(await a.repo.deleteTransaction(one.id)).toBe(false);
    expect((await a.repo.listTransactions(all)).find((t) => t.id === two.id)?.notes).toBe("It's \"paid\"; --");
    const w = { name: "Home", currency: "USD", timezone: "UTC", needsPct: 60, wantsPct: 20, savingsPct: 20 };
    expect(await a.repo.updateWorkspace(w)).toEqual({ ...w, id: a.ws });
  });

  it("saves an import completely or not at all", async () => {
    await expect(a.repo.createTransactions([spend(), spend({ amountCents: -1 })])).rejects.toThrow();
    expect(await a.repo.listTransactions(all)).toHaveLength(1);
    expect(a.changed).not.toHaveBeenCalled();
    expect(await a.repo.createTransactions(Array.from({ length: 1200 }, () => spend()))).toHaveLength(1200);
    expect(await a.repo.listTransactions(all)).toHaveLength(1201);
  });

  it("keeps budgets apart", async () => {
    const [theirs] = await b.repo.listTransactions(all);
    const [category] = await b.repo.listCategories();
    const [bill] = await b.repo.listPlanned();
    expect(await a.repo.updateTransaction(theirs.id, spend())).toBeNull();
    expect(await a.repo.deleteTransaction(theirs.id)).toBe(false);
    expect(await a.repo.updateCategory(category.id, { name: "X", bucket: "needs", monthlyLimitCents: null })).toBeNull();
    expect(await a.repo.deleteCategory(category.id)).toBe(false);
    expect(await a.repo.deletePlanned(bill.id)).toBe(false);
    expect(await a.repo.payPlanned(bill.id, { date: "2026-11-30", amountCents: 1 })).toBe(false);
    await expect(a.repo.createTransactions([spend({ categoryId: category.id })])).rejects.toThrow("That category does not exist.");
    expect(await b.repo.listTransactions(all)).toEqual([theirs]);
    expect(await b.repo.listCategories()).toEqual([category]);
  });

  it("handles category names and deletion like Supabase", async () => {
    await expect(a.repo.createCategory({ name: "GROCERIES", bucket: "wants", monthlyLimitCents: null })).rejects.toMatchObject({ status: 409 });
    await a.repo.createCategory({ name: "Café", bucket: "wants", monthlyLimitCents: 5000 });
    await a.repo.createCategory({ name: "Cafe", bucket: "wants", monthlyLimitCents: null });
    const old = (await a.repo.listCategories()).find((c) => c.name === "Groceries")!;
    expect(await a.repo.deleteCategory(old.id)).toBe(true);
    expect((await a.repo.listTransactions(all))[0].categoryId).toBeNull();
  });

  it("pays a repeating bill and a one-off", async () => {
    const [bill] = await a.repo.listPlanned();
    await a.repo.payPlanned(bill.id, { date: "2026-11-29", amountCents: 119000 });
    expect(await a.repo.listPlanned()).toMatchObject([{ dueDate: "2027-02-28", savedCents: 0 }]);
    const once = await a.repo.createPlanned({ name: "Trip", amountCents: 100, savedCents: 0, dueDate: "2026-12-01", bucket: "wants", repeatMonths: null });
    expect(await a.repo.payPlanned(once.id, { date: "2026-12-01", amountCents: 100 })).toBe(true);
    expect(await a.repo.listPlanned()).toHaveLength(1);
    expect((await a.repo.listTransactions(all)).map((t) => t.description)).toEqual(["Trip", "Insurance", "සිංහල 🛒"]);
  });

  it("keeps the Supabase copy equal, and catches up after an outage", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { repo, copy, ws } = a;
    copy.down = true;
    const [old] = await repo.listCategories();
    await repo.deleteCategory(old.id);
    const fresh = await repo.createCategory({ name: "Groceries", bucket: "needs", monthlyLimitCents: 100 });
    const [kept, dropped] = await repo.createTransactions([spend({ categoryId: fresh.id }), spend()]);
    await repo.deleteTransaction(dropped.id);
    await repo.payPlanned((await repo.listPlanned())[0].id, { date: "2026-11-30", amountCents: 5 });
    expect(a.changed).toHaveBeenCalled();
    expect(await syncSecondary(pool, ws, copy)).toBeGreaterThan(0);
    expect(copy.tables.categories.has(old.id)).toBe(true);

    copy.down = false;
    expect(await syncSecondary(pool, ws, copy)).toBe(0);
    expect([...copy.tables.categories.keys()]).toEqual([fresh.id]);
    expect(copy.tables.transactions.get(kept.id)).toMatchObject({ workspace_id: ws, category_id: fresh.id, amount_cents: 4050, date: "2026-11-02" });
    expect(String(copy.tables.transactions.get(kept.id)!.created_at)).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
    expect(copy.tables.transactions.has(dropped.id)).toBe(false);
    expect([...copy.tables.transactions.keys()].sort()).toEqual((await repo.listTransactions(all)).map((t) => t.id).sort());
    expect([...copy.tables.planned_expenses.values()]).toMatchObject([{ due_date: "2027-02-28", saved_cents: 0 }]);
    vi.restoreAllMocks();
  });

  it("copies a long queue in several rounds", async () => {
    await a.repo.createTransactions(Array.from({ length: 1100 }, () => spend()));
    expect(await syncSecondary(pool, a.ws, a.copy)).toBe(0);
    expect(a.copy.tables.transactions.size).toBe(1101);
  });
});
