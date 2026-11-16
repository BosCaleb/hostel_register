import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type Me = {
  userId: number;
  email: string;
  displayName: string;
  role: "statedge_admin" | "school";
  mustChangePassword: boolean;
  /** The school being worked in: a school user's own, or the one a StatEdge admin has opened. */
  school: { id: number; name: string } | null;
  /** The hostels this user may see and change. */
  hostels: { id: number; name: string }[];
};

export type OutputType = { me: Me | null };

export const getAuthMe = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/auth/me`, {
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
