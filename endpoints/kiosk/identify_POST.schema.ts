import { z } from "zod";
import superjson from "superjson";

export const schema = z
  .object({
    code: z.string().trim().min(1).max(32).optional(),
    fingerprintId: z.string().trim().min(1).max(128).optional(),
  })
  .refine((v) => Boolean(v.code || v.fingerprintId), {
    message: "Provide a learner code or a fingerprint id.",
  });

export type InputType = z.infer<typeof schema>;

export type IdentifiedLearner = {
  id: number;
  code: string;
  firstName: string;
  lastName: string;
  grade: number | null;
  house: string | null;
};

export type OutputType = {
  learner: IdentifiedLearner;
  isOut: boolean;
  openMovement: {
    id: number;
    reasonLabel: string | null;
    recordedAt: Date;
    expectedReturnAt: Date | null;
  } | null;
};

export const postKioskIdentify = async (
  body: InputType,
  init?: RequestInit,
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/kiosk/identify`, {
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