import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  /** Null closes the school and returns to the console. */
  schoolId: z.number().int().positive().nullable(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { ok: true };

export const postOpenSchool = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/statedge/open_school`, {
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
