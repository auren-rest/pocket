import { noContent, notFound, ok, route } from "@/lib/api";
import { plannedSchema } from "@/lib/validation";

export const PUT = route(async ({ request, repo, id }) => {
  const row = await repo.updatePlanned(id, plannedSchema.parse(await request.json()));
  return row ? ok(row) : notFound();
});
export const DELETE = route(async ({ repo, id }) => ((await repo.deletePlanned(id)) ? noContent() : notFound()));
