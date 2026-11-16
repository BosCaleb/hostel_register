import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, learnerInScope, requireSchool } from "../../helpers/auth";
import { recordMovement } from "../../helpers/recordMovement";
import { schema, type OutputType } from "./movement_POST.schema";

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    if (!(await learnerInScope(me, input.learnerId))) return deny(404, "Learner not found.");

    // The door is recorded only if it is one of this user's own.
    const door =
      input.deviceId == null
        ? undefined
        : await db
            .selectFrom("devices")
            .where("id", "=", input.deviceId)
            .where("hostelId", "in", me.hostelIds)
            .select("id")
            .executeTakeFirst();

    const receipt = await recordMovement({
      learnerId: input.learnerId,
      direction: input.direction,
      reasonId: input.reasonId ?? null,
      note: input.note ?? null,
      // The kiosk is the keypad: it cannot claim a fingerprint or a staff entry.
      method: "code",
      deviceId: door?.id ?? null,
    });

    return new Response(superjson.stringify(receipt satisfies OutputType));
  } catch (error) {
    console.error("kiosk/movement_POST failed", error);
    return new Response(
      superjson.stringify({
        error: error instanceof Error ? error.message : "Could not record that movement.",
      }),
      { status: 400 },
    );
  }
}
