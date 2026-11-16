import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  movementId: z.number().int().positive(),
  /** What the supervisor found, e.g. "Stayed at a friend, mother confirmed by phone". */
  note: z.string().trim().min(1, "Write what you found before clearing the flag.").max(500),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { ok: true };

export const postReviewMovement = async (
  body: InputType,
  init?: RequestInit,
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/review_movement`, {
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
