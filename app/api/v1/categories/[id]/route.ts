import { noContent, notFound, ok, route } from "@/lib/api";
import { categorySchema } from "@/lib/validation";

export const PUT = route(async ({ request, repo, id }) => {
  const row = await repo.updateCategory(id, categorySchema.parse(await request.json()));
  return row ? ok(row) : notFound();
});
export const DELETE = route(async ({ repo, id }) => ((await repo.deleteCategory(id)) ? noContent() : notFound()));
