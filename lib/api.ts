import "server-only";
import { z } from "zod";
import { getApiContext, type Context } from "./context";
import { DataError } from "./data/repository";
import { idSchema } from "./validation";

export const fail = (status: number, message: string, fields?: Record<string, string>) =>
  Response.json({ error: { message, ...(fields && { fields }) } }, { status });
export const notFound = () => fail(404, "Not found.");
export const ok = (data: unknown, status = 200) =>
  Response.json({ data }, { status, headers: { "Cache-Control": "private, no-store" } });
export const noContent = () => new Response(null, { status: 204 });

type Handler = (args: { request: Request; id: string } & Context) => Promise<Response>;

/** One error format for every route. */
export async function handleErrors(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof z.ZodError) {
      const fields = Object.fromEntries(e.issues.map((i) => [i.path.join("."), i.message]));
      return fail(400, "Some values are not valid.", fields);
    }
    if (e instanceof SyntaxError) return fail(400, "The request body is not valid JSON.");
    if (e instanceof DataError) return fail(e.status, e.message);
    console.error(e);
    return fail(500, "Something went wrong. Please try again.");
  }
}

/** Wraps a route with sign-in and id validation. */
export const route = (handler: Handler) =>
  (request: Request, { params }: { params: Promise<object> }): Promise<Response> => handleErrors(async () => {
    const context = await getApiContext(request);
    if (!context) return fail(401, "Sign in first.");
    // Next passes undefined params to routes without a dynamic segment.
    const id = ((await params) as { id?: string } | undefined)?.id;
    if (id !== undefined && !idSchema.safeParse(id).success) return notFound();
    return handler({ request, id: id ?? "", ...context });
  });
