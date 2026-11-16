import superjson from "superjson";
import { publish } from "@floot/realtime";
import { db } from "../../helpers/db";
import { channels } from "../../helpers/realtimeChannels";
import { recordMovement } from "../../helpers/recordMovement";
import { parseHikvisionEvent } from "../../helpers/hikvisionEvent";
import type { OutputType } from "./event_POST.schema";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/**
 * Events older than this (by the device clock) are replays from the terminal's
 * offline buffer. Acting on them would put a learner on the tablet hours late or
 * flip their direction, so they are logged and ignored.
 */
const STALE_AFTER_MS = 10 * 60_000;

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

    // DS-K1T804AMF posts multipart/form-data with a JSON part; the shared
    // parser also accepts plain JSON from other firmware.
    const raw = await request.text();
    const event = parseHikvisionEvent(raw, request.headers.get("content-type"));
    const doorChannel = channels.door(device.externalId ?? String(device.id));

    // Only a verified person may move a learner. Failed fingerprints, denials,
    // door-state events and heartbeats are acknowledged and dropped.
    if (event.kind !== "granted" || !event.employeeNo) {
      if (event.kind === "unparseable") {
        console.warn(`scanner/event: unreadable payload from ${device.name}`, raw.slice(0, 500));
      }
      return json({ ok: true, action: "ignored", message: `${event.kind}: ${event.label}` } satisfies OutputType);
    }

    if (event.deviceTime && Date.now() - event.deviceTime.getTime() > STALE_AFTER_MS) {
      console.warn(
        `scanner/event: stale event from ${device.name} (serial ${event.serialNo}, device time ${event.deviceTime.toISOString()}) ignored`,
      );
      return json({ ok: true, action: "ignored", message: "Stale event replayed from the device buffer." } satisfies OutputType);
    }

    const personId = event.employeeNo;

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