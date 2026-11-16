import superjson from "superjson";
import { deny, learnerInScope, requireSchool } from "../../helpers/auth";
import { recordMovement } from "../../helpers/recordMovement";
import { schema, type OutputType } from "./manual_movement_POST.schema";

const MAX_BACKDATE_DAYS = 14;

/**
 * A sign-out or sign-in the supervisor enters by hand: now, when the scanner
 * could not be used, or for an earlier time, when a learner walked past it.
 * The movement keeps who entered it and when, and is marked as manual.
 */
export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    if (!(await learnerInScope(me, input.learnerId))) return deny(404, "Learner not found.");

    if (input.at) {
      const ageMs = Date.now() - input.at.getTime();
      if (ageMs < 0) return deny(400, "That time has not happened yet.");
      if (ageMs > MAX_BACKDATE_DAYS * 24 * 60 * 60_000) {
        return deny(400, `A missed scan can only be added for the last ${MAX_BACKDATE_DAYS} days.`);
      }
    }

    const receipt = await recordMovement({
      learnerId: input.learnerId,
      direction: input.direction ?? "auto",
      reasonId: input.reasonId ?? null,
      note: input.note || null,
      method: "manual",
      userId: me.userId,
      at: input.at ?? null,
    });

    return new Response(superjson.stringify(receipt satisfies OutputType));
  } catch (error) {
    console.error("admin/manual_movement_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not record that movement.");
  }
}
