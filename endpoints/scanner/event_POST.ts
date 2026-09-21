import superjson from "superjson";
import { publish } from "@floot/realtime";
import { db } from "../../helpers/db";
import { channels } from "../../helpers/realtimeChannels";
import { recordMovement } from "../../helpers/recordMovement";
import type { OutputType } from "./event_POST.schema";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/** Digs the person identifier out of whichever field this firmware used. */
const extractPersonId = (payload: unknown): string | null => {
  const seen = new Set<unknown>();
  const keys = [
    "employeeNoString",
    "employeeNo",
    "personId",
    "personNo",
    "fingerprintId",
    "userId",
    "cardNo",
  ];

  const walk = (node: unknown): string | null => {
    if (!node || typeof node !== "object" || seen.has(node)) return null;
    seen.add(node);
    const record = node as Record<string, unknown>;

    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value.trim();
      if (typeof value === "number") return String(value);
    }
    for (const value of Object.values(record)) {
      const found = walk(value);
      if (found) return found;
    }
    return null;
  };

  return walk(payload);
};

export async function handle(request: Request) {
  try {
    const url = new URL(request.url);
    const token = url.searchParams.get("token");

    if (!token) {
      return json({ ok: false, error: "Missing device token." }, 401);
    }

    const device = await db
      .selectFrom("devices")
      .where("webhookToken", "=", token)
      .where("isActive", "=", true)
      .select(["id", "name", "externalId"])
      .executeTakeFirst();

    if (!device) {
      return json({ ok: false, error: "Unknown or inactive device token." }, 401);
    }

    await db
      .updateTable("devices")
      .set({ lastSeenAt: new Date() })
      .where("id", "=", device.id)
      .execute();

    // Hikvision posts JSON on most firmware and multipart on some; both arrive
    // as text here, so parse leniently and pull the JSON part out if wrapped.
    const raw = await request.text();
    let payload: unknown = null;
    try {
      payload = JSON.parse(raw);
    } catch {
      const start = raw.indexOf("{");
      const end = raw.lastIndexOf("}");
      if (start !== -1 && end > start) {
        try {
          payload = JSON.parse(raw.slice(start, end + 1));
        } catch {
          payload = null;
        }
      }
    }

    const personId = extractPersonId(payload);
    const doorChannel = channels.door(device.externalId ?? String(device.id));

    if (!personId) {
      console.warn(`scanner/event: no person id in payload from ${device.name}`, raw.slice(0, 500));
      return json({ ok: true, action: "ignored", message: "No person identifier in payload." } satisfies OutputType);
    }

    const learner = await db
      .selectFrom("learners")
      .where("fingerprintId", "=", personId)
      .where("isActive", "=", true)
      .select(["id", "code", "firstName", "lastName", "grade", "house"])
      .executeTakeFirst();

    if (!learner) {
      await publish(doorChannel, {
        type: "unknown",
        personId,
        at: new Date().toISOString(),
      });
      return json({
        ok: true,
        action: "ignored",
        message: `No learner is linked to fingerprint id ${personId}.`,
      } satisfies OutputType);
    }

    const last = await db
      .selectFrom("movements")
      .where("learnerId", "=", learner.id)
      .orderBy("recordedAt", "desc")
      .orderBy("id", "desc")
      .select(["direction", "reasonLabel", "recordedAt"])
      .executeTakeFirst();

    // Coming back in needs no reason, so the scan alone completes it.
    if (last?.direction === "out") {
      const receipt = await recordMovement({
        learnerId: learner.id,
        direction: "in",
        method: "fingerprint",
        deviceId: device.id,
      });

      await publish(doorChannel, { type: "completed", receipt });

      return json({
        ok: true,
        action: "signed-in",
        message: `${learner.firstName} ${learner.lastName} signed in.`,
      } satisfies OutputType);
    }

    // Going out needs a reason, so the scan only puts the learner on the tablet
    // standing at this door — nothing is recorded until they choose one.
    await publish(doorChannel, {
      type: "identified",
      learner,
      isOut: false,
      at: new Date().toISOString(),
    });

    return json({
      ok: true,
      action: "identified",
      message: `${learner.firstName} ${learner.lastName} must choose a reason at the kiosk.`,
    } satisfies OutputType);
  } catch (error) {
    console.error("scanner/event_POST failed", error);
    return json(
      { ok: false, error: error instanceof Error ? error.message : "Could not process the scanner event." },
      500,
    );
  }
}