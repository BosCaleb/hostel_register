import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter your email address.").max(200),
  password: z.string().min(1, "Enter your password.").max(200),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { ok: true };

export const postAuthLogin = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/auth/login`, {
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
