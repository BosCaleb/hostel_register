import { db } from "./db";
import { sendMovementSms, type MovementSmsSummary } from "./sendMovementSms";
import type { MovementDirection, MovementMethod } from "./schema";
import { publish } from "@floot/realtime";
import { channels } from "./realtimeChannels";

export type MovementReceipt = {
  movementId: number;
  direction: MovementDirection;
  recordedAt: Date;
  expectedReturnAt: Date | null;
  /** True when the same learner scanned again within the debounce window. */
  duplicate: boolean;
  /** A sign-out recorded without a reason — the supervisor must set one before parents are told. */
  pendingReason: boolean;
  learner: {
    id: number;
    code: string;
    firstName: string;
    lastName: string;
    grade: number | null;
    house: string | null;
  };
  reason: {
    id: number;
    label: string;
    notifyParents: boolean;
  } | null;
  /** How long the learner was away, in minutes — only on a sign-in that closes a sign-out. */
  awayMinutes: number | null;
  sms: MovementSmsSummary;
};

const noSms: MovementSmsSummary = {
  attempted: false,
  sent: 0,
  failed: 0,
  skipped: 0,
  recipients: [],
  body: null,
};

/** Two scans of the same finger inside this window count as one event. */
const DEBOUNCE_SECONDS = 20;

/**
 * BACKEND ONLY. The single path through which every sign-in and sign-out is
 * written — the kiosk, the Hikvision webhook and any manual admin action all
 * come through here, so the rules (debounce, direction, reason snapshot,
 * parent SMS) can only be expressed once.
 */
export const recordMovement = async (input: {
  learnerId: number;
  direction: MovementDirection | "auto";
  reasonId?: number | null;
  note?: string | null;
  method: MovementMethod;
  deviceId?: number | null;
}): Promise<MovementReceipt> => {
  const learner = await db
    .selectFrom("learners")
    .where("id", "=", input.learnerId)
    .select(["id", "code", "firstName", "lastName", "grade", "house", "isActive"])
    .executeTakeFirst();

  if (!learner) throw new Error("Learner not found.");
  if (!learner.isActive) throw new Error(`${learner.firstName} ${learner.lastName} is no longer an active boarder.`);

  const last = await db
    .selectFrom("movements")
    .where("learnerId", "=", learner.id)
    .orderBy("recordedAt", "desc")
    .orderBy("id", "desc")
    .selectAll()
    .executeTakeFirst();

  const now = new Date();
  const learnerSummary = {
    id: learner.id,
    code: learner.code,
    firstName: learner.firstName,
    lastName: learner.lastName,
    grade: learner.grade,
    house: learner.house,
  };

  // A scanner that reads the same finger twice must not produce two rows.
  if (last && now.getTime() - new Date(last.recordedAt).getTime() < DEBOUNCE_SECONDS * 1000) {
    return {
      movementId: last.id,
      direction: last.direction,
      recordedAt: new Date(last.recordedAt),
      expectedReturnAt: last.expectedReturnAt ? new Date(last.expectedReturnAt) : null,
      duplicate: true,
      pendingReason: last.direction === "out" && last.reasonId === null,
      learner: learnerSummary,
      reason: null,
      awayMinutes: null,
      sms: noSms,
    };
  }

  const currentlyOut = last?.direction === "out";
  const direction: MovementDirection =
    input.direction === "auto" ? (currentlyOut ? "in" : "out") : input.direction;

  if (direction === "out" && currentlyOut) {
    throw new Error(`${learner.firstName} is already signed out. Sign in first.`);
  }
  if (direction === "in" && !currentlyOut) {
    throw new Error(`${learner.firstName} is already signed in.`);
  }

  let reason: { id: number; label: string; notifyParents: boolean; expectedMinutes: number | null } | null = null;

  if (direction === "out" && input.reasonId != null) {
    const found = await db
      .selectFrom("reasons")
      .where("id", "=", input.reasonId)
      .select(["id", "label", "notifyParents", "expectedMinutes", "isActive"])
      .executeTakeFirst();

    if (!found) throw new Error("That reason no longer exists.");
    if (!found.isActive) throw new Error(`"${found.label}" is no longer available as a reason.`);

    reason = {
      id: found.id,
      label: found.label,
      notifyParents: found.notifyParents,
      expectedMinutes: found.expectedMinutes,
    };
  }

  const expectedReturnAt =
    reason?.expectedMinutes != null ? new Date(now.getTime() + reason.expectedMinutes * 60_000) : null;

  const inserted = await db
    .insertInto("movements")
    .values({
      learnerId: learner.id,
      direction,
      reasonId: reason?.id ?? null,
      // Snapshot the label so history stays truthful if the reason is later renamed or removed.
      reasonLabel: reason?.label ?? null,
      note: input.note ?? null,
      method: input.method,
      deviceId: input.deviceId ?? null,
      recordedAt: now,
      expectedReturnAt,
    })
    .returning(["id", "recordedAt"])
    .executeTakeFirstOrThrow();

  let awayMinutes: number | null = null;

  // A sign-in closes the open sign-out so the pair can be measured later.
  if (direction === "in" && last && last.direction === "out") {
    await db
      .updateTable("movements")
      .set({ closedByMovementId: inserted.id })
      .where("id", "=", last.id)
      .execute();

    awayMinutes = Math.max(
      0,
      Math.round((now.getTime() - new Date(last.recordedAt).getTime()) / 60_000),
    );
  }

  const sms = direction === "out" ? await sendMovementSms(inserted.id) : noSms;

  const receipt: MovementReceipt = {
    movementId: inserted.id,
    direction,
    recordedAt: new Date(inserted.recordedAt),
    expectedReturnAt,
    duplicate: false,
    pendingReason: direction === "out" && reason === null,
    learner: learnerSummary,
    reason: reason ? { id: reason.id, label: reason.label, notifyParents: reason.notifyParents } : null,
    awayMinutes,
    sms,
  };

  // Keeps every open supervisor board current without any of them polling.
  await publish(channels.board(), {
    type: "movement",
    movementId: receipt.movementId,
    learnerId: learner.id,
    direction,
  });

  return receipt;
};
