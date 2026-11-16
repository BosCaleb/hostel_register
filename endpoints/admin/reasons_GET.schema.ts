import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type AdminReason = {
  id: number;
  label: string;
  description: string | null;
  notifyParents: boolean;
  expectedMinutes: number | null;
  sortOrder: number;
  isActive: boolean;
  /** Weekday digits (0 = Sunday) on which a fingerprint sign-out gets this reason automatically. */
  autoDays: string | null;
  /** "HH:MM" in hostel time. */
  autoStart: string | null;
  autoEnd: string | null;
  usageCount: number;
};

export type OutputType = { reasons: AdminReason[] };

export const getAdminReasons = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/reasons`, {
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