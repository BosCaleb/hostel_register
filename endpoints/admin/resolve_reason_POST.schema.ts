import { z } from "zod";
import superjson from "superjson";
import type { MovementSmsSummary } from "../../helpers/sendMovementSms";

export const schema = z.object({
  movementId: z.number().int().positive(),
  reasonId: z.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  movementId: number;
  reasonLabel: string;
  sms: MovementSmsSummary;
};

export const postResolveReason = async (
  body: InputType,
  init?: RequestInit,
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/admin/resolve_reason`, {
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