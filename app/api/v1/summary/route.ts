import { ok, route } from "@/lib/api";
import { loadSummary } from "@/lib/load";
import { monthSchema } from "@/lib/validation";

export const GET = route(async ({ request, repo }) => {
  const month = monthSchema.optional().parse(new URL(request.url).searchParams.get("month") ?? undefined);
  return ok((await loadSummary(repo, month)).summary);
});
