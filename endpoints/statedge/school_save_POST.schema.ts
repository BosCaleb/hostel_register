import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  id: z.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1, "A school name is required.").max(120),
  /** A sign-out longer than this is flagged, unless its reason expects longer. */
  defaultMaxAwayMinutes: z.number().int().min(60).max(10080).default(720),
  isActive: z.boolean().default(true),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { id: number };

export const postSchoolSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/statedge/school_save`, {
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
