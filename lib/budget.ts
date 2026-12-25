import { addMonths, daysInMonth, monthDiff, monthOf } from "./dates";
import type { Bucket, Category, Cents, Planned, Transaction, Workspace } from "./types";

export interface BucketSummary {
  bucket: Bucket;
  actualCents: Cents;
  targetCents: Cents;
  /** Share of income, or null when there is no income to compare with. */
  shareOfIncome: number | null;
}

export interface Summary {
  month: string;
  incomeCents: Cents;
  /** Money that left for good: needs + wants + unsorted. */
  spendingCents: Cents;
  /** Always income - spending. Never typed in, may be negative. */
  savedCents: Cents;
  /** Entries deliberately moved to savings. */
  movedToSavingsCents: Cents;
  unsortedCents: Cents;
  unsortedCount: number;
  /** Income - spending - moved to savings. */
  leftCents: Cents;
  plannedSetAsideCents: Cents;
  safeToSpendCents: Cents;
  safePerDayCents: Cents | null;
  buckets: BucketSummary[];
  categories: { id: string; name: string; bucket: Bucket; spentCents: Cents; limitCents: Cents | null }[];
  trend: { month: string; incomeCents: Cents; spendingCents: Cents }[];
  /** Lowest income among recent earlier months; a safe number to plan on when pay varies. */
  baselineIncomeCents: Cents | null;
}

const sum = (list: Transaction[]) => list.reduce((t, x) => t + x.amountCents, 0);

/** How much to put away this month so a future bill is covered by its due date. */
export function monthlySetAside(p: Planned, month: string): Cents {
  const remaining = Math.max(0, p.amountCents - p.savedCents);
  const monthsLeft = Math.max(1, monthDiff(month, monthOf(p.dueDate)) + 1);
  return Math.ceil(remaining / monthsLeft);
}

export const TREND_MONTHS = 6;

export function summarize(input: {
  month: string;
  today: string;
  workspace: Workspace;
  /** Must cover `month` and the TREND_MONTHS - 1 months before it. */
  transactions: Transaction[];
  categories: Category[];
  planned: Planned[];
}): Summary {
  const { month, today, workspace, transactions, categories, planned } = input;
  const current = transactions.filter((t) => monthOf(t.date) === month);
  const income = current.filter((t) => t.type === "income");
  const expenses = current.filter((t) => t.type === "expense");
  const inBucket = (b: Bucket | null) => expenses.filter((t) => t.bucket === b);

  const incomeCents = sum(income);
  const movedToSavingsCents = sum(inBucket("savings"));
  const spendingCents = sum(expenses) - movedToSavingsCents;
  const savedCents = incomeCents - spendingCents;
  const leftCents = savedCents - movedToSavingsCents;
  const plannedSetAsideCents = planned.reduce((t, p) => t + monthlySetAside(p, month), 0);
  // Money already moved to savings counts towards the set-aside, so it is not reserved twice.
  const safeToSpendCents = leftCents - Math.max(0, plannedSetAsideCents - movedToSavingsCents);

  const pct: Record<Bucket, number> = {
    needs: workspace.needsPct, wants: workspace.wantsPct, savings: workspace.savingsPct,
  };
  const buckets = (["needs", "wants", "savings"] as Bucket[]).map((bucket) => {
    const actualCents = sum(inBucket(bucket));
    return {
      bucket,
      actualCents,
      targetCents: Math.round((incomeCents * pct[bucket]) / 100),
      shareOfIncome: incomeCents > 0 ? actualCents / incomeCents : null,
    };
  });

  const trend = Array.from({ length: TREND_MONTHS }, (_, i) => {
    const m = addMonths(month, i - TREND_MONTHS + 1);
    const inMonth = transactions.filter((t) => monthOf(t.date) === m);
    return {
      month: m,
      incomeCents: sum(inMonth.filter((t) => t.type === "income")),
      spendingCents: sum(inMonth.filter((t) => t.type === "expense" && t.bucket !== "savings")),
    };
  });
  const earlierIncome = trend.slice(0, -1).map((t) => t.incomeCents).filter((c) => c > 0);

  const daysLeft = monthOf(today) === month ? daysInMonth(month) - Number(today.slice(8, 10)) + 1 : null;

  return {
    month,
    incomeCents,
    spendingCents,
    savedCents,
    movedToSavingsCents,
    unsortedCents: sum(inBucket(null)),
    unsortedCount: inBucket(null).length,
    leftCents,
    plannedSetAsideCents,
    safeToSpendCents,
    safePerDayCents: daysLeft && safeToSpendCents > 0 ? Math.floor(safeToSpendCents / daysLeft) : null,
    buckets,
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      bucket: c.bucket,
      limitCents: c.monthlyLimitCents,
      spentCents: sum(expenses.filter((t) => t.categoryId === c.id)),
    })),
    trend,
    baselineIncomeCents: earlierIncome.length >= 2 ? Math.min(...earlierIncome) : null,
  };
}
