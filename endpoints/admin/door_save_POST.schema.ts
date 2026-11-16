import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  id: z.number().int().positive().nullable().optional(),
  /** Needed only when the school has more than one hostel. */
  hostelId: z.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1, "A name is required.").max(80),
  location: z.string().trim().max(120).nullable().optional(),
  externalId: z.string().trim().max(120).nullable().optional(),
  isActive: z.boolean().default(true),
  /** Issues a new token, which immediately stops the old one working. */
  rotateToken: z.boolean().default(false),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { id: number; webhookToken: string };

export const postDoorSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/door_save`, {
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