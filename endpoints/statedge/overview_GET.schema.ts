import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type ConsoleUser = {
  id: number;
  email: string;
  displayName: string;
  /** Null = every hostel in the school. */
  hostelId: number | null;
  isActive: boolean;
  mustChangePassword: boolean;
};

export type ConsoleSchool = {
  id: number;
  name: string;
  defaultMaxAwayMinutes: number;
  isActive: boolean;
  hostels: { id: number; name: string }[];
  users: ConsoleUser[];
};

export type OutputType = { schools: ConsoleSchool[] };

export const getStatedgeOverview = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/statedge/overview`, {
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
