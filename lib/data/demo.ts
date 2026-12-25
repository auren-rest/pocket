import { addMonthsToDate } from "../dates";
import type { Bucket, Category, Planned, Profile, Transaction, Workspace } from "../types";
import { DataError, type Repository } from "./repository";

/** In-memory data for trying the app without Supabase. Resets when the server restarts. */
interface Store { profile: Profile; workspace: Workspace; transactions: Transaction[]; categories: Category[]; planned: Planned[] }

const id = () => crypto.randomUUID();

export function seed(): Store {
  const cat = (name: string, bucket: Bucket, monthlyLimitCents: number | null = null): Category => ({ id: id(), name, bucket, monthlyLimitCents });
  const categories = [
    cat("Bills and internet", "needs"), cat("Groceries", "needs"), cat("Transport", "needs", 3000),
    cat("Going out", "wants", 5000), cat("Shopping", "wants"), cat("Emergency fund", "savings"),
  ];
  const by = (name: string) => categories.find((c) => c.name === name)!.id;
  const tx = (date: string, description: string, bucket: Bucket | null, category?: string, amountCents = 2000): Transaction => ({
    id: id(), type: bucket ? "expense" : "income", date, description, amountCents, bucket,
    categoryId: category ? by(category) : null, notes: null,
  });
  return {
    profile: { username: "sample", fullName: "Sample Person", telephone: null },
    workspace: {
      id: id(), name: "Sample budget", currency: "LKR", timezone: "Asia/Colombo", needsPct: 50, wantsPct: 30, savingsPct: 20,
    },
    categories,
    planned: [
      { id: id(), name: "Vehicle insurance", amountCents: 24000, savedCents: 6000, dueDate: "2027-05-15", bucket: "needs", repeatMonths: 12 },
    ],
    // One overspent month, to show how the app handles it.
    transactions: [
      tx("2026-11-09", "Kettle", "needs", "Shopping"),
      tx("2026-11-08", "Bus fare", "needs", "Transport"),
      tx("2026-11-06", "Soap", "needs", "Groceries"),
      tx("2026-11-06", "Desk lamp", "needs", "Shopping"),
      tx("2026-11-06", "Notebook", "needs", "Shopping"),
      tx("2026-11-06", "Taxi", "needs", "Transport"),
      tx("2026-11-06", "Coffee", "wants", "Going out"),
      tx("2026-11-06", "Board game", "wants", "Shopping"),
      tx("2026-11-06", "Light bulbs", "needs", "Shopping"),
      tx("2026-11-04", "Cinema", "wants", "Going out"),
      tx("2026-11-02", "Internet", "needs", "Bills and internet"),
      tx("2026-11-02", "Weekly shop", "needs", "Groceries"),
      tx("2026-11-02", "School shoes", "needs", "Shopping"),
      tx("2026-11-02", "Streaming", "wants", "Going out"),
      tx("2026-11-01", "Job 1", null),
      tx("2026-11-01", "Job 2", null),
    ],
  };
}

export function demoRepository(s: Store): Repository {
  const replace = <T extends { id: string }>(list: T[], rowId: string, input: Omit<T, "id">): T | null => {
    const i = list.findIndex((x) => x.id === rowId);
    return i < 0 ? null : (list[i] = { ...input, id: rowId } as T);
  };
  const remove = (list: { id: string }[], rowId: string) => {
    const i = list.findIndex((x) => x.id === rowId);
    if (i >= 0) list.splice(i, 1);
    return i >= 0;
  };
  const checkCategory = (c: string | null) => {
    if (c && !s.categories.some((x) => x.id === c)) throw new DataError("That category does not exist.");
  };
  const checkName = (name: string, except?: string) => {
    if (s.categories.some((c) => c.id !== except && c.name.toLowerCase() === name.toLowerCase())) {
      throw new DataError("That name is already in use.", 409);
    }
  };

  return {
    getProfile: async () => ({ ...s.profile }),
    saveProfile: async (input) => (s.profile = input),

    getWorkspace: async () => ({ ...s.workspace }),
    updateWorkspace: async (input) => (s.workspace = { ...input, id: s.workspace.id }),

    listTransactions: async ({ from, to }) =>
      s.transactions.filter((t) => t.date >= from && t.date <= to).sort((a, b) => b.date.localeCompare(a.date)),
    async createTransactions(input) {
      input.forEach((t) => checkCategory(t.categoryId));
      const rows = input.map((t) => ({ ...t, id: id() }));
      s.transactions.unshift(...rows);
      return rows;
    },
    async updateTransaction(rowId, input) {
      checkCategory(input.categoryId);
      return replace(s.transactions, rowId, input);
    },
    deleteTransaction: async (rowId) => remove(s.transactions, rowId),

    listCategories: async () =>
      [...s.categories].sort((a, b) => a.bucket.localeCompare(b.bucket) || a.name.localeCompare(b.name)),
    async createCategory(input) {
      checkName(input.name);
      const row = { ...input, id: id() };
      s.categories.push(row);
      return row;
    },
    async updateCategory(rowId, input) {
      checkName(input.name, rowId);
      return replace(s.categories, rowId, input);
    },
    async deleteCategory(rowId) {
      s.transactions.forEach((t) => { if (t.categoryId === rowId) t.categoryId = null; });
      return remove(s.categories, rowId);
    },

    listPlanned: async () => [...s.planned].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    async createPlanned(input) {
      const row = { ...input, id: id() };
      s.planned.push(row);
      return row;
    },
    updatePlanned: async (rowId, input) => replace(s.planned, rowId, input),
    deletePlanned: async (rowId) => remove(s.planned, rowId),
    async payPlanned(rowId, { date, amountCents }) {
      const p = s.planned.find((x) => x.id === rowId);
      if (!p) return false;
      s.transactions.unshift({
        id: id(), type: "expense", date, description: p.name, amountCents, bucket: p.bucket, categoryId: null, notes: null,
      });
      if (p.repeatMonths) Object.assign(p, { dueDate: addMonthsToDate(p.dueDate, p.repeatMonths), savedCents: 0 });
      else remove(s.planned, rowId);
      return true;
    },
  };
}

const g = globalThis as typeof globalThis & { __demoStore?: Store };
export const sharedDemoRepository = () => demoRepository((g.__demoStore ??= seed()));
