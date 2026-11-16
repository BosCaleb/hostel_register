import { z } from "zod";
import superjson from "superjson";
import type { MovementReceipt } from "../../helpers/recordMovement";

export const schema = z.object({
  learnerId: z.number().int().positive(),
  /** Leave out for a missed scan: it is worked out from the movements around that time. */
  direction: z.enum(["in", "out"]).optional(),
  /** When it happened. Leave out for "now". */
  at: z.date().optional(),
  /** Required when this turns out to be a sign-out. */
  reasonId: z.number().int().positive().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = MovementReceipt;

export const postManualMovement = async (
  body: InputType,
  init?: RequestInit,
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/manual_movement`, {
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
