import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type ReasonOption = {
  id: number;
  label: string;
  description: string | null;
  notifyParents: boolean;
  expectedMinutes: number | null;
  sortOrder: number;
};

export type OutputType = {
  reasons: ReasonOption[];
};

export const getReasons = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/reasons`, {
    method: "GET",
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