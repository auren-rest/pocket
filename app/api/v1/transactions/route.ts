import { ok, route } from "@/lib/api";
import { monthEnd, monthOf, monthStart, todayIn } from "@/lib/dates";
import { monthSchema, transactionSchema } from "@/lib/validation";

export const GET = route(async ({ request, repo }) => {
  const asked = monthSchema.optional().parse(new URL(request.url).searchParams.get("month") ?? undefined);
  const month = asked ?? monthOf(todayIn((await repo.getWorkspace()).timezone));
  return ok(await repo.listTransactions({ from: monthStart(month), to: monthEnd(month) }));
});
export const POST = route(async ({ request, repo }) => {
  const [created] = await repo.createTransactions([transactionSchema.parse(await request.json())]);
  return ok(created, 201);
});
