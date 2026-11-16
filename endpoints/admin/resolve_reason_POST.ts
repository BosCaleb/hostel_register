import superjson from "superjson";
import { sql } from "kysely";
import { publish } from "@floot/realtime";
import { db } from "../../helpers/db";
import { deny, requireSchool } from "../../helpers/auth";
import { channels } from "../../helpers/realtimeChannels";
import { sendMovementSms } from "../../helpers/sendMovementSms";
import { schema, type OutputType } from "./resolve_reason_POST.schema";

/**
 * The scanner records a sign-out without a reason; the supervisor sets it here,
 * for one learner or for everyone who left in a bulk exit. It also corrects a
 * reason that was wrong. The parent SMS goes out at this point — never before,
 * because the reason decides whether it is sent at all — and only for learners
 * who are still out and whose parents have not been told already.
 */
export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const reason = await db
      .selectFrom("reasons")
      .where("id", "=", input.reasonId)
      .where("schoolId", "=", me.schoolId)
      .select(["id", "label", "expectedMinutes", "isActive"])
      .executeTakeFirst();

    if (!reason) return deny(404, "That reason no longer exists.");
    if (!reason.isActive) return deny(400, `"${reason.label}" is no longer available.`);

    // Anything in the list that is not a sign-out of one of this user's learners is left alone.
    const mine = await db
      .selectFrom("movements")
      .innerJoin("learners", "learners.id", "movements.learnerId")
      .where("movements.id", "in", input.movementIds)
      .where("movements.direction", "=", "out")
      .where("learners.hostelId", "in", me.hostelIds)
      .select("movements.id")
      .execute();
    const ids = mine.map((m) => m.id);
    if (ids.length === 0) return deny(404, "Those sign-outs no longer exist.");

    await db
      .updateTable("movements")
      .set({
        reasonId: reason.id,
        reasonLabel: reason.label,
        expectedReturnAt:
          reason.expectedMinutes != null
            ? sql<Date>`recorded_at + make_interval(mins => ${reason.expectedMinutes})`
            : null,
        reasonSetByUserId: me.userId,
      })
      .where("id", "in", ids)
      .execute();

    // The reasons are saved; one failed SMS must not hide that from the supervisor.
    let smsSent = 0;
    let smsFailed = 0;
    for (const id of ids) {
      try {
        const sms = await sendMovementSms(id);
        smsSent += sms.sent;
        smsFailed += sms.failed;
      } catch (error) {
        console.error(`admin/resolve_reason: SMS for movement ${id} failed`, error);
        smsFailed += 1;
      }
    }

    await publish(channels.board(me.schoolId), { type: "movement", direction: "out" });

    return new Response(
      superjson.stringify({
        updated: ids.length,
        reasonLabel: reason.label,
        smsSent,
        smsFailed,
      } satisfies OutputType),
    );
  } catch (error) {
    console.error("admin/resolve_reason_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not set that reason.");
  }
}
