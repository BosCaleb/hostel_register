import superjson from "superjson";
import { db } from "../../helpers/db";
import { requireSchool } from "../../helpers/auth";
import { schema, type OutputType } from "./identify_POST.schema";

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    let query = db
      .selectFrom("learners")
      .where("hostelId", "in", me.hostelIds)
      .where("isActive", "=", true);

    if (input.fingerprintId) {
      query = query.where("fingerprintId", "=", input.fingerprintId);
    } else {
      query = query.where("code", "=", input.code as string);
    }

    const learner = await query
      .select(["id", "code", "firstName", "lastName", "grade", "house"])
      .executeTakeFirst();

    if (!learner) {
      return new Response(
        superjson.stringify({
          error: "No learner matches that. Check with the hostel supervisor.",
        }),
        { status: 404 },
      );
    }

    const last = await db
      .selectFrom("movements")
      .where("learnerId", "=", learner.id)
      .orderBy("recordedAt", "desc")
      .orderBy("id", "desc")
      .select(["id", "direction", "reasonLabel", "recordedAt", "expectedReturnAt"])
      .executeTakeFirst();

    const isOut = last?.direction === "out";

    return new Response(
      superjson.stringify({
        learner,
        isOut,
        openMovement:
          isOut && last
            ? {
                id: last.id,
                reasonLabel: last.reasonLabel,
                recordedAt: new Date(last.recordedAt),
                expectedReturnAt: last.expectedReturnAt ? new Date(last.expectedReturnAt) : null,
              }
            : null,
      } satisfies OutputType),
    );
  } catch (error) {
    console.error("kiosk/identify_POST failed", error);
    return new Response(
      superjson.stringify({
        error: error instanceof Error ? error.message : "Could not identify that learner.",
      }),
      { status: 400 },
    );
  }
}