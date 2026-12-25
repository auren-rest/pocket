import { ok, route } from "@/lib/api";
import { plannedSchema } from "@/lib/validation";

export const GET = route(async ({ repo }) => ok(await repo.listPlanned()));
export const POST = route(async ({ request, repo }) =>
  ok(await repo.createPlanned(plannedSchema.parse(await request.json())), 201));
