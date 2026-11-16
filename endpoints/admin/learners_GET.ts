import superjson from "superjson";
import { db } from "../../helpers/db";
import { requireSchool } from "../../helpers/auth";
import type { LearnerRow, OutputType } from "./learners_GET.schema";

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const learners = await db
      .selectFrom("learners")
      .where("hostelId", "in", me.hostelIds)
      .orderBy("isActive", "desc")
      .orderBy("lastName", "asc")
      .orderBy("firstName", "asc")
      .selectAll()
      .execute();

    const guardians = await db
      .selectFrom("guardians")
      .innerJoin("learners", "learners.id", "guardians.learnerId")
      .where("learners.hostelId", "in", me.hostelIds)
      .orderBy("guardians.id", "asc")
      .selectAll("guardians")
      .execute();

    // One open sign-out per learner is all we need to show status.
    const open = await db
      .selectFrom("movements")
      .innerJoin("learners", "learners.id", "movements.learnerId")
      .where("learners.hostelId", "in", me.hostelIds)
      .where("movements.direction", "=", "out")
      .where("movements.closedByMovementId", "is", null)
      .select("movements.learnerId")
      .execute();

    const outIds = new Set(open.map((o) => o.learnerId));

    const rows: LearnerRow[] = learners.map((learner) => ({
      id: learner.id,
      hostelId: learner.hostelId,
      code: learner.code,
      firstName: learner.firstName,
      lastName: learner.lastName,
      grade: learner.grade,
      house: learner.house,
      fingerprintId: learner.fingerprintId,
      isActive: learner.isActive,
      isOut: outIds.has(learner.id),
      guardians: guardians
        .filter((g) => g.learnerId === learner.id)
        .map((g) => ({
          id: g.id,
          name: g.name,
          relationship: g.relationship,
          phone: g.phone,
          receivesSms: g.receivesSms,
        })),
    }));

    const houses = Array.from(
      new Set(learners.map((l) => l.house).filter((h): h is string => Boolean(h))),
    ).sort();

    return new Response(superjson.stringify({ learners: rows, houses } satisfies OutputType));
  } catch (error) {
    console.error("admin/learners_GET failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load learners." }),
      { status: 500 },
    );
  }
}
