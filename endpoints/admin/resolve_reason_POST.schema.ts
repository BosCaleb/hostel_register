import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  /** One sign-out, or many at once after a bulk exit. */
  movementIds: z.array(z.number().int().positive()).min(1).max(500),
  reasonId: z.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  updated: number;
  reasonLabel: string;
  smsSent: number;
  smsFailed: number;
};

export const postResolveReason = async (
  body: InputType,
  init?: RequestInit,
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/resolve_reason`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
