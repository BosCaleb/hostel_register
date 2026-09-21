import superjson from "superjson";
import { publish } from "@floot/realtime";
import { db } from "../../helpers/db";
import { channels } from "../../helpers/realtimeChannels";
import { sendMovementSms } from "../../helpers/sendMovementSms";
import { schema, type OutputType } from "./resolve_reason_POST.schema";

/**
 * A scanner can open a sign-out without a reason (the learner walked away from
 * the tablet). The supervisor fills it in here, and the parent SMS goes out at
 * that point — never before, because the reason is what decides whether it is
 * sent at all.
 */
export async function handle(request: Request) {
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const movement = await db
      .selectFrom("movements")
      .where("id", "=", input.movementId)
      .select(["id", "direction", "reasonId", "recordedAt", "closedByMovementId"])
      .executeTakeFirst();

    if (!movement) {
      return new Response(superjson.stringify({ error: "That movement no longer exists." }), { status: 404 });
    }
    if (movement.direction !== "out") {
      return new Response(superjson.stringify({ error: "Only a sign-out can be given a reason." }), { status: 400 });
    }
    if (movement.reasonId !== null) {
      return new Response(
        superjson.stringify({ error: "That sign-out already has a reason. Parents were notified at the time." }),
        { status: 409 },
      );
    }

    const reason = await db
      .selectFrom("reasons")
      .where("id", "=", input.reasonId)
      .select(["id", "label", "expectedMinutes", "isActive"])
      .executeTakeFirst();

    if (!reason) {
      return new Response(superjson.stringify({ error: "That reason no longer exists." }), { status: 404 });
    }
    if (!reason.isActive) {
      return new Response(
        superjson.stringify({ error: `"${reason.label}" is no longer available.` }),
        { status: 400 },
      );
    }

    const recordedAt = new Date(movement.recordedAt);
    const expectedReturnAt =
      reason.expectedMinutes != null
        ? new Date(recordedAt.getTime() + reason.expectedMinutes * 60_000)
        : null;

    await db
      .updateTable("movements")
      .set({ reasonId: reason.id, reasonLabel: reason.label, expectedReturnAt })
      .where("id", "=", movement.id)
      .execute();

    const sms = await sendMovementSms(movement.id);

    await publish(channels.board(), { type: "movement", movementId: movement.id, direction: "out" });

    return new Response(
      superjson.stringify({ movementId: movement.id, reasonLabel: reason.label, sms } satisfies OutputType),
    );
  } catch (error) {
    console.error("admin/resolve_reason_POST failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not set that reason." }),
      { status: 400 },
    );
  }
}