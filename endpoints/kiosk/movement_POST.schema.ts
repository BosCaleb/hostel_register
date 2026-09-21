import { z } from "zod";
import superjson from "superjson";
import type { MovementReceipt } from "../../helpers/recordMovement";

export const schema = z.object({
  learnerId: z.number().int().positive(),
  direction: z.enum(["out", "in", "auto"]),
  reasonId: z.number().int().positive().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  method: z.enum(["fingerprint", "code", "manual"]).default("code"),
  deviceId: z.number().int().positive().nullable().optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = MovementReceipt;

export const postKioskMovement = async (
  body: InputType,
  init?: RequestInit,
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/kiosk/movement`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};