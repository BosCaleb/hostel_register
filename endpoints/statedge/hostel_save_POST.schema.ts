import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  id: z.number().int().positive().nullable().optional(),
  schoolId: z.number().int().positive(),
  name: z.string().trim().min(1, "A hostel name is required.").max(120),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { id: number };

export const postHostelSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/statedge/hostel_save`, {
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
