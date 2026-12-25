import { accountTools, startRecovery } from "@/lib/accounts";
import { handleErrors, noContent } from "@/lib/api";
import { recoverSchema } from "@/lib/validation";

export const POST = (request: Request) => handleErrors(async () => {
  await startRecovery(accountTools(request), recoverSchema.parse(await request.json()).email);
  return noContent();
});
