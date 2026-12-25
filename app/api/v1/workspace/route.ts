import { ok, route } from "@/lib/api";
import { workspaceSchema } from "@/lib/validation";

export const GET = route(async ({ repo }) => ok(await repo.getWorkspace()));
export const PUT = route(async ({ request, repo }) =>
  ok(await repo.updateWorkspace(workspaceSchema.parse(await request.json()))));
