import superjson from "superjson";
import { publish } from "@floot/realtime";
import { db } from "../../helpers/db";
import { deny, requireSchool } from "../../helpers/auth";
import { channels } from "../../helpers/realtimeChannels";
import { schema, type OutputType } from "./review_movement_POST.schema";

/** The supervisor has looked into a flagged sign-out: keep what she found and clear the flag. */
export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const updated = await db
      .updateTable("movements")
      .set({ reviewNote: input.note, reviewedByUserId: me.userId, reviewedAt: new Date() })
      .where("id", "=", input.movementId)
      .where("direction", "=", "out")
      .where("learnerId", "in", db.selectFrom("learners").where("hostelId", "in", me.hostelIds).select("id"))
      .returning("id")
      .executeTakeFirst();
    if (!updated) return deny(404, "That sign-out no longer exists.");

    await publish(channels.board(me.schoolId), { type: "movement", direction: "out" });

    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    console.error("admin/review_movement_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not clear that flag.");
  }
}
