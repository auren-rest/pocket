import "server-only";
import { summarize, TREND_MONTHS } from "./budget";
import type { Repository } from "./data/repository";
import { addMonths, monthEnd, monthOf, monthStart, todayIn } from "./dates";

export async function loadSummary(repo: Repository, requestedMonth?: string) {
  const workspace = await repo.getWorkspace();
  const today = todayIn(workspace.timezone);
  const month = requestedMonth ?? monthOf(today);
  const [transactions, categories, planned] = await Promise.all([
    repo.listTransactions({ from: monthStart(addMonths(month, 1 - TREND_MONTHS)), to: monthEnd(month) }),
    repo.listCategories(),
    repo.listPlanned(),
  ]);
  return { workspace, today, planned, summary: summarize({ month, today, workspace, transactions, categories, planned }) };
}
