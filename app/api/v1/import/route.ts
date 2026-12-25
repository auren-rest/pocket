import { ok, route } from "@/lib/api";
import { withoutDuplicates } from "@/lib/import-workbook";
import { importSchema } from "@/lib/validation";

/** Takes rows already read from a file. Safe to repeat: rows already recorded are left out. */
export const POST = route(async ({ request, repo }) => {
  const { transactions } = importSchema.parse(await request.json());
  const dates = transactions.map((t) => t.date).sort();
  const existing = await repo.listTransactions({ from: dates[0], to: dates[dates.length - 1] });
  const { fresh, duplicates } = withoutDuplicates(transactions, existing);
  if (fresh.length) await repo.createTransactions(fresh);
  return ok({ imported: fresh.length, duplicates }, 201);
});
