import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type GuardianRow = {
  id: number;
  name: string;
  relationship: string | null;
  phone: string;
  receivesSms: boolean;
};

export type LearnerRow = {
  id: number;
  hostelId: number;
  code: string;
  firstName: string;
  lastName: string;
  grade: number | null;
  house: string | null;
  fingerprintId: string | null;
  isActive: boolean;
  isOut: boolean;
  guardians: GuardianRow[];
};

export type OutputType = {
  learners: LearnerRow[];
  houses: string[];
};

export const getAdminLearners = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/learners`, {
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