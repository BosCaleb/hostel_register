import { db } from "./db";
import { getAppSettings } from "./getAppSettings";
import { normalizePhone } from "./normalizePhone";
import { sendSms } from "./sendSms";

export type MovementSmsRecipient = {
  guardianId: number | null;
  name: string;
  phone: string;
  status: "sent" | "failed" | "skipped";
  error: string | null;
};

export type MovementSmsSummary = {
  attempted: boolean;
  sent: number;
  failed: number;
  skipped: number;
  recipients: MovementSmsRecipient[];
  body: string | null;
};

const timeZone = "Africa/Johannesburg";

const formatTime = (value: Date) =>
  new Intl.DateTimeFormat("en-ZA", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value);

const formatDay = (value: Date) =>
  new Intl.DateTimeFormat("en-ZA", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(value);

/**
 * BACKEND ONLY. Sends the parent notification for a sign-out movement and
 * records every attempt in sms_messages.
 *
 * Only fires when the movement is a sign-out AND its reason is flagged
 * notify_parents. Internal reasons (dining hall, study hall) stay silent by
 * design. Safe to call twice: if messages already exist for the movement it
 * returns without sending again.
 */
export const sendMovementSms = async (movementId: number): Promise<MovementSmsSummary> => {
  const empty: MovementSmsSummary = {
    attempted: false,
    sent: 0,
    failed: 0,
    skipped: 0,
    recipients: [],
    body: null,
  };

  const movement = await db
    .selectFrom("movements")
    .where("movements.id", "=", movementId)
    .innerJoin("learners", "learners.id", "movements.learnerId")
    .innerJoin("hostels", "hostels.id", "learners.hostelId")
    .innerJoin("schools", "schools.id", "hostels.schoolId")
    .leftJoin("reasons", "reasons.id", "movements.reasonId")
    .select([
      "movements.id as movementId",
      "movements.direction",
      "movements.recordedAt",
      "movements.expectedReturnAt",
      "movements.reasonLabel",
      "movements.closedByMovementId",
      "learners.id as learnerId",
      "learners.firstName",
      "learners.lastName",
      "schools.name as schoolName",
      "reasons.notifyParents",
    ])
    .executeTakeFirst();

  if (!movement) return empty;
  if (movement.direction !== "out") return empty;
  if (!movement.notifyParents) return empty;
  // The learner is already back (the reason was set late, or the sign-out was
  // added afterwards): telling parents now would only alarm them.
  if (movement.closedByMovementId !== null) return empty;

  const already = await db
    .selectFrom("smsMessages")
    .where("movementId", "=", movementId)
    .select("id")
    .executeTakeFirst();
  if (already) return empty;

  const guardians = await db
    .selectFrom("guardians")
    .where("learnerId", "=", movement.learnerId)
    .where("receivesSms", "=", true)
    .selectAll()
    .execute();

  if (guardians.length === 0) return { ...empty, attempted: true };

  const settings = await getAppSettings();
  const recordedAt = new Date(movement.recordedAt);
  const expected = movement.expectedReturnAt ? new Date(movement.expectedReturnAt) : null;

  const body = [
    `${movement.schoolName}: ${movement.firstName} ${movement.lastName} signed OUT of the hostel at ${formatTime(recordedAt)} (${formatDay(recordedAt)}).`,
    `Reason: ${movement.reasonLabel ?? "Not given"}.`,
    expected ? `Expected back ${formatTime(expected)}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const recipients: MovementSmsRecipient[] = [];

  for (const guardian of guardians) {
    const phone = normalizePhone(guardian.phone);

    if (!phone) {
      await db
        .insertInto("smsMessages")
        .values({
          movementId,
          guardianId: guardian.id,
          toPhone: guardian.phone,
          body,
          status: "failed",
          provider: settings.sms_provider,
          error: "Phone number could not be read as a valid mobile number",
        })
        .execute();
      recipients.push({
        guardianId: guardian.id,
        name: guardian.name,
        phone: guardian.phone,
        status: "failed",
        error: "Invalid phone number",
      });
      continue;
    }

    const result = await sendSms({
      to: phone,
      body,
      provider: settings.sms_provider,
      senderId: settings.sms_sender_id,
    });

    await db
      .insertInto("smsMessages")
      .values({
        movementId,
        guardianId: guardian.id,
        toPhone: phone,
        body,
        status: result.status,
        provider: result.provider,
        providerMessageId: result.providerMessageId,
        error: result.error,
        sentAt: result.status === "sent" ? new Date() : null,
      })
      .execute();

    recipients.push({
      guardianId: guardian.id,
      name: guardian.name,
      phone,
      status: result.status,
      error: result.error,
    });
  }

  return {
    attempted: true,
    sent: recipients.filter((r) => r.status === "sent").length,
    failed: recipients.filter((r) => r.status === "failed").length,
    skipped: recipients.filter((r) => r.status === "skipped").length,
    recipients,
    body,
  };
};