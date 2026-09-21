import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type DoorOption = {
  id: number;
  name: string;
  location: string | null;
  externalId: string | null;
};

export type OutputType = {
  doors: DoorOption[];
  /** Whose name leads on the kiosk — the school's, not StatEdge's. */
  branding: {
    schoolName: string;
    hostelName: string;
  };
};

export const getDoors = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/doors`, {
    method: "GET",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};