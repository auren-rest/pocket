import { noContent, notFound, route } from "@/lib/api";
import { paymentSchema } from "@/lib/validation";

export const POST = route(async ({ request, repo, id }) =>
  ((await repo.payPlanned(id, paymentSchema.parse(await request.json()))) ? noContent() : notFound()));
