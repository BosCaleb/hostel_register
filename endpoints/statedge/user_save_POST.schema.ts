import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  id: z.number().int().positive().nullable().optional(),
  schoolId: z.number().int().positive(),
  /** Null = every hostel in the school. */
  hostelId: z.number().int().positive().nullable().optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
  displayName: z.string().trim().min(1, "A name is required.").max(120),
  /** Temporary password. Required for a new user; on an existing user it resets theirs. */
  password: z.string().min(10, "Use at least 10 characters for the password.").max(200).nullable().optional(),
  isActive: z.boolean().default(true),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { id: number };

export const postUserSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/statedge/user_save`, {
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
