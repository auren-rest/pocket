import { accountTools, startSignup } from "@/lib/accounts";
import { handleErrors, noContent } from "@/lib/api";
import { signupSchema } from "@/lib/validation";

export const POST = (request: Request) => handleErrors(async () => {
  const { email, ...profile } = signupSchema.parse(await request.json());
  await startSignup(accountTools(request), email, profile);
  return noContent();
});
