import { publish } from "@floot/realtime";
import { db } from "./db";
import { pickAutoReason } from "./autoReason";
import { channels } from "./realtimeChannels";
import { sendMovementSms, type MovementSmsSummary } from "./sendMovementSms";
import type { MovementDirection, MovementMethod } from "./schema";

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

/** Two reads of the same finger inside this window count as one scan. */
const DEBOUNCE_SECONDS = 20;

/**
 * BACKEND ONLY. The single path through which every sign-in and sign-out is
 * written — the scanner, the kiosk and every manual action come through here,
 * so the rules (direction, debounce, reason, pairing, parent SMS) exist once.
 * The caller checks that the learner is one the user may touch.
 */
export const recordMovement = async (input: {
  learnerId: number;
  /** "auto" takes the opposite of the learner's last movement; a fixed direction must agree with it. */
  direction: MovementDirection | "auto";
  reasonId?: number | null;
  note?: string | null;
  method: MovementMethod;
  deviceId?: number | null;
  /** The staff member entering this by hand. */
  userId?: number | null;
  /** When it really happened, for a scan that was missed. Later movements are corrected to fit. */
  at?: Date | null;
}): Promise<MovementReceipt> => {
  const now = new Date();
  const at = input.at ?? now;

  const saved = await db.transaction().execute(async (trx) => {
    // Locking the learner makes two scans at the same instant take turns, so
    // they cannot both read the same "last movement" and both sign out.
    const learner = await trx
      .selectFrom("learners")
      .where("id", "=", input.learnerId)
      .forUpdate()
      .select(["id", "code", "firstName", "lastName", "grade", "house", "hostelId", "isActive"])
      .executeTakeFirst();

    if (!learner) throw new Error("Learner not found.");
    if (!learner.isActive) throw new Error(`${learner.firstName} ${learner.lastName} is no longer an active boarder.`);

    const { schoolId } = await trx
      .selectFrom("hostels")
      .where("id", "=", learner.hostelId)
      .select("schoolId")
      .executeTakeFirstOrThrow();

    const previous = await trx
      .selectFrom("movements")
      .where("learnerId", "=", learner.id)
      .where("recordedAt", "<=", at)
      .orderBy("recordedAt", "desc")
      .orderBy("id", "desc")
      .selectAll()
      .executeTakeFirst();

    // Only a movement entered for an earlier time can have others after it.
    const later = input.at
      ? await trx
          .selectFrom("movements")
          .where("learnerId", "=", learner.id)
          .where("recordedAt", ">", at)
          .orderBy("recordedAt", "asc")
          .orderBy("id", "asc")
          .selectAll()
          .execute()
      : [];

    const { hostelId: _hostelId, isActive: _isActive, ...learnerSummary } = learner;

    // A second read of the same finger. A scan straight after a hand-entered
    // movement is a real one, so only a previous scan counts.
    if (
      input.method === "fingerprint" &&
      previous?.method === "fingerprint" &&
      now.getTime() - new Date(previous.recordedAt).getTime() < DEBOUNCE_SECONDS * 1000
    ) {
      return { duplicate: true as const, previous, learnerSummary };
    }

    const wasOut = previous?.direction === "out";
    const direction: MovementDirection =
      input.direction === "auto" ? (wasOut ? "in" : "out") : input.direction;
    const when = input.at ? " at that time" : "";

    if (direction === "out" && wasOut) {
      throw new Error(`${learner.firstName} was already signed out${when}. Sign in first.`);
    }
    if (direction === "in" && !wasOut) {
      throw new Error(`${learner.firstName} was already signed in${when}.`);
    }

    let reason: { id: number; label: string; notifyParents: boolean; expectedMinutes: number | null } | null = null;

    if (direction === "out" && input.reasonId != null) {
      const found = await trx
        .selectFrom("reasons")
        .where("id", "=", input.reasonId)
        .where("schoolId", "=", schoolId)
        .select(["id", "label", "notifyParents", "expectedMinutes", "isActive"])
        .executeTakeFirst();

      if (!found) throw new Error("That reason no longer exists.");
      if (!found.isActive) throw new Error(`"${found.label}" is no longer available as a reason.`);
      reason = found;
    } else if (direction === "out" && input.method === "manual") {
      // Nothing proves a hand-entered sign-out except what the staff member records with it.
      throw new Error("Choose a reason for a sign-out entered by hand.");
    } else if (direction === "out" && input.method === "fingerprint") {
      reason = pickAutoReason(
        await trx
          .selectFrom("reasons")
          .where("schoolId", "=", schoolId)
          .where("isActive", "=", true)
          .where("autoDays", "is not", null)
          .orderBy("sortOrder", "asc")
          .orderBy("id", "asc")
          .select(["id", "label", "notifyParents", "expectedMinutes", "autoDays", "autoStart", "autoEnd"])
          .execute(),
        at,
      );
    }

    const expectedReturnAt =
      reason?.expectedMinutes != null ? new Date(at.getTime() + reason.expectedMinutes * 60_000) : null;

    const inserted = await trx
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
        recordedAt: at,
        expectedReturnAt,
        recordedByUserId: input.userId ?? null,
        reasonSetByUserId: input.reasonId != null && reason ? (input.userId ?? null) : null,
      })
      .returning(["id", "recordedAt"])
      .executeTakeFirstOrThrow();

    // A sign-in closes the open sign-out so the pair can be measured later.
    if (direction === "in" && previous) {
      await trx
        .updateTable("movements")
        .set({ closedByMovementId: inserted.id })
        .where("id", "=", previous.id)
        .execute();
    }

    // A scan carries no direction of its own: each is the opposite of the one
    // before it. So a movement added in the past flips every later one, and
    // each sign-out is re-paired with the sign-in that now follows it.
    let before: { id: number; direction: MovementDirection } = { id: inserted.id, direction };
    for (const movement of later) {
      const flipped: MovementDirection = movement.direction === "out" ? "in" : "out";
      await trx
        .updateTable("movements")
        .set({
          direction: flipped,
          closedByMovementId: null,
          ...(flipped === "in"
            ? { reasonId: null, reasonLabel: null, expectedReturnAt: null, reasonSetByUserId: null }
            : {}),
          note: [
            movement.note,
            `Was recorded as a sign-${movement.direction}${movement.reasonLabel ? ` (${movement.reasonLabel})` : ""} until a missed scan was added before it.`,
          ]
            .filter(Boolean)
            .join(" "),
        })
        .where("id", "=", movement.id)
        .execute();
      if (before.direction === "out") {
        await trx
          .updateTable("movements")
          .set({ closedByMovementId: movement.id })
          .where("id", "=", before.id)
          .execute();
      }
      before = { id: movement.id, direction: flipped };
    }

    return {
      duplicate: false as const,
      learnerSummary,
      schoolId,
      direction,
      reason,
      expectedReturnAt,
      movementId: inserted.id,
      recordedAt: new Date(inserted.recordedAt),
      awayMinutes:
        direction === "in" && previous
          ? Math.max(0, Math.round((at.getTime() - new Date(previous.recordedAt).getTime()) / 60_000))
          : null,
    };
  });

  if (saved.duplicate) {
    const { previous } = saved;
    return {
      movementId: previous.id,
      direction: previous.direction,
      recordedAt: new Date(previous.recordedAt),
      expectedReturnAt: previous.expectedReturnAt ? new Date(previous.expectedReturnAt) : null,
      duplicate: true,
      pendingReason: previous.direction === "out" && previous.reasonId === null,
      learner: saved.learnerSummary,
      reason: null,
      awayMinutes: null,
      sms: noSms,
    };
  }

  // The movement is committed. A failed SMS or board push must not make it
  // look as if it was not, so neither can fail the request from here on.
  const sms =
    saved.direction === "out"
      ? await sendMovementSms(saved.movementId).catch((error) => {
          console.error(`recordMovement: SMS for movement ${saved.movementId} failed`, error);
          return noSms;
        })
      : noSms;

  // Keeps every open supervisor board current without any of them polling.
  await publish(channels.board(saved.schoolId), {
    type: "movement",
    movementId: saved.movementId,
    learnerId: saved.learnerSummary.id,
    direction: saved.direction,
  }).catch((error) => console.error("recordMovement: board push failed", error));

  const { reason } = saved;
  return {
    movementId: saved.movementId,
    direction: saved.direction,
    recordedAt: saved.recordedAt,
    expectedReturnAt: saved.expectedReturnAt,
    duplicate: false,
    pendingReason: saved.direction === "out" && reason === null,
    learner: saved.learnerSummary,
    reason: reason ? { id: reason.id, label: reason.label, notifyParents: reason.notifyParents } : null,
    awayMinutes: saved.awayMinutes,
    sms,
  };
};
