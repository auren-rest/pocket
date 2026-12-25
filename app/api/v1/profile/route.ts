import { ok, route } from "@/lib/api";
import { profileSchema } from "@/lib/validation";

/** `data` is null for an account that has not added its details yet. */
export const GET = route(async ({ repo }) => ok(await repo.getProfile()));
export const PUT = route(async ({ request, repo }) =>
  ok(await repo.saveProfile(profileSchema.parse(await request.json()))));
