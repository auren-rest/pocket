import { noContent, notFound, ok, route } from "@/lib/api";
import { transactionSchema } from "@/lib/validation";

export const PUT = route(async ({ request, repo, id }) => {
  const row = await repo.updateTransaction(id, transactionSchema.parse(await request.json()));
  return row ? ok(row) : notFound();
});
export const DELETE = route(async ({ repo, id }) => ((await repo.deleteTransaction(id)) ? noContent() : notFound()));
