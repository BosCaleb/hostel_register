import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  id: z.number().int().positive().nullable().optional(),
  /** Needed only when the user has more than one hostel. */
  hostelId: z.number().int().positive().nullable().optional(),
  code: z.string().trim().min(1, "A learner code is required.").max(32),
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  grade: z.number().int().min(0).max(13).nullable().optional(),
  house: z.string().trim().max(80).nullable().optional(),
  fingerprintId: z.string().trim().max(128).nullable().optional(),
  isActive: z.boolean().default(true),
  guardians: z
    .array(
      z.object({
        id: z.number().int().positive().nullable().optional(),
        name: z.string().trim().min(1, "A guardian name is required.").max(120),
        relationship: z.string().trim().max(60).nullable().optional(),
        phone: z.string().trim().min(1, "A phone number is required.").max(40),
        receivesSms: z.boolean().default(true),
      }),
    )
    .max(6)
    .default([]),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { id: number };

export const postLearnerSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/learner_save`, {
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