import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutLearner = {
  movementId: number;
  learnerId: number;
  code: string;
  firstName: string;
  lastName: string;
  grade: number | null;
  house: string | null;
  reasonLabel: string | null;
  notifyParents: boolean;
  recordedAt: Date;
  expectedReturnAt: Date | null;
  minutesOut: number;
  overdue: boolean;
  pendingReason: boolean;
  smsSent: number;
  smsFailed: number;
  method: "fingerprint" | "code" | "manual";
  /** The staff member who entered this sign-out by hand. */
  recordedBy: string | null;
  /** True when the reason's time window chose the reason, not a person. */
  reasonAuto: boolean;
  /** Still out after this moment means flagged for review. */
  flagAt: Date;
  /** A supervisor has already looked into this sign-out. */
  reviewed: boolean;
};

/** A learner who is back, but stayed away past their limit and has not been reviewed. */
export type LateReturn = {
  movementId: number;
  learnerId: number;
  learnerName: string;
  reasonLabel: string | null;
  recordedAt: Date;
  returnedAt: Date;
  flagAt: Date;
};

/**
 * Every ACTIVE boarder with their current status — the live board's left pane
 * lists the whole hostel, not only the learners who are out, so a supervisor
 * can look anyone up without switching screens.
 *
 * Added alongside `out` rather than replacing it: `out` is part of the shape
 * the published native app already consumes.
 */
export type RosterEntry = {
  learnerId: number;
  code: string;
  firstName: string;
  lastName: string;
  grade: number | null;
  house: string | null;
  isOut: boolean;
  /** Null when the learner is in, or out with no reason chosen yet. */
  reasonLabel: string | null;
  /** The open sign-out's movement id — null when the learner is in. */
  movementId: number | null;
  /** When the open sign-out was recorded. Null when the learner is in. */
  recordedAt: Date | null;
  expectedReturnAt: Date | null;
  minutesOut: number | null;
  overdue: boolean;
  /** True when they are out and no reason was ever set, so no parent was told. */
  pendingReason: boolean;
  notifyParents: boolean;
  smsSent: number;
  smsFailed: number;
  /** The five below describe the open sign-out; see OutLearner. Null or false when the learner is in. */
  method: "fingerprint" | "code" | "manual" | null;
  recordedBy: string | null;
  reasonAuto: boolean;
  flagAt: Date | null;
  reviewed: boolean;
  guardians: {
    id: number;
    name: string;
    relationship: string | null;
    phone: string;
    receivesSms: boolean;
  }[];
};

export type RecentMovement = {
  id: number;
  direction: "in" | "out";
  learnerId: number;
  learnerName: string;
  reasonLabel: string | null;
  recordedAt: Date;
  method: "fingerprint" | "code" | "manual";
};

export type OutputType = {
  out: OutLearner[];
  /** Every active boarder, out-learners first. Drives the live board's list. */
  roster: RosterEntry[];
  lateReturns: LateReturn[];
  recent: RecentMovement[];
  counts: {
    boarders: number;
    signedIn: number;
    signedOut: number;
    overdue: number;
    pendingReason: number;
  };
};

export const getAdminBoard = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/board`, {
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