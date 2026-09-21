import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  id: z.number().int().positive().nullable().optional(),
  label: z.string().trim().min(1, "A label is required.").max(120),
  description: z.string().trim().max(240).nullable().optional(),
  notifyParents: z.boolean().default(false),
  expectedMinutes: z.number().int().min(1).max(20160).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).default(100),
  isActive: z.boolean().default(true),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { id: number };

export const postReasonSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/reason_save`, {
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