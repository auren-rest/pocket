import type {
  Category, CategoryInput, Planned, PlannedInput, Profile, Transaction, TransactionInput, Workspace, WorkspaceInput,
} from "../types";

/**
 * The only door to stored data. Pages and API routes use this interface, so another
 * database (MariaDB, for example) means one new implementation, not an app rewrite.
 *
 * Every implementation MUST limit every call to one workspace. Supabase does it with
 * row level security as well; a MariaDB version has to do it in each WHERE clause.
 *
 * Methods that take an id return null / false when the row is not in the workspace.
 */
export interface Repository {
  /** The signed-in person's own details, or null if they have not added them. */
  getProfile(): Promise<Profile | null>;
  saveProfile(input: Profile): Promise<Profile>;

  getWorkspace(): Promise<Workspace>;
  updateWorkspace(input: WorkspaceInput): Promise<Workspace>;

  /** Inclusive dates, newest first, with no row cap. */
  listTransactions(range: { from: string; to: string }): Promise<Transaction[]>;
  /** All or nothing. */
  createTransactions(input: TransactionInput[]): Promise<Transaction[]>;
  updateTransaction(id: string, input: TransactionInput): Promise<Transaction | null>;
  deleteTransaction(id: string): Promise<boolean>;

  listCategories(): Promise<Category[]>;
  createCategory(input: CategoryInput): Promise<Category>;
  updateCategory(id: string, input: CategoryInput): Promise<Category | null>;
  /** Transactions in the category are kept and lose only their category. */
  deleteCategory(id: string): Promise<boolean>;

  listPlanned(): Promise<Planned[]>;
  createPlanned(input: PlannedInput): Promise<Planned>;
  updatePlanned(id: string, input: PlannedInput): Promise<Planned | null>;
  deletePlanned(id: string): Promise<boolean>;
  /** Atomically records the expense, then rolls the bill forward or removes a one-off. */
  payPlanned(id: string, payment: { date: string; amountCents: number }): Promise<boolean>;
}

/** A problem the caller can fix; the API turns it into a 4xx response. */
export class DataError extends Error {
  constructor(message: string, readonly status: 400 | 409 | 429 = 400) {
    super(message);
  }
}
