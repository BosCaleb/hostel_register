import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type AdminDoor = {
  id: number;
  hostelId: number;
  name: string;
  location: string | null;
  externalId: string | null;
  webhookToken: string;
  isActive: boolean;
  lastSeenAt: Date | null;
  eventCount: number;
};

export type OutputType = { doors: AdminDoor[] };

export const getAdminDoors = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/doors`, {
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