import { ok, route } from "@/lib/api";
import { categorySchema } from "@/lib/validation";

export const GET = route(async ({ repo }) => ok(await repo.listCategories()));
export const POST = route(async ({ request, repo }) =>
  ok(await repo.createCategory(categorySchema.parse(await request.json())), 201));
