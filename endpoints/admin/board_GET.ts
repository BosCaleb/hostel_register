import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../../helpers/db";
import { requireSchool } from "../../helpers/auth";
import type { LateReturn, OutLearner, OutputType, RecentMovement, RosterEntry } from "./board_GET.schema";

/**
 * The moment a sign-out becomes one to look into: the school's limit after it
 * was recorded, or the reason's expected return if that is later (so "Out
 * weekend" is simply a reason with a long expected time).
 */
const flagAt = sql<Date>`greatest(
  movements.recorded_at + make_interval(mins => schools.default_max_away_minutes),
  coalesce(movements.expected_return_at, movements.recorded_at)
)`;

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const now = Date.now();

    // "Currently out" is an open sign-out: recorded with direction 'out' and
    // never closed by a matching sign-in.
    const openRows = await db
      .selectFrom("movements")
      .innerJoin("learners", "learners.id", "movements.learnerId")
      .innerJoin("hostels", "hostels.id", "learners.hostelId")
      .innerJoin("schools", "schools.id", "hostels.schoolId")
      .leftJoin("reasons", "reasons.id", "movements.reasonId")
      .leftJoin("users as recorder", "recorder.id", "movements.recordedByUserId")
      .where("learners.hostelId", "in", me.hostelIds)
      .where("movements.direction", "=", "out")
      .where("movements.closedByMovementId", "is", null)
      .where("learners.isActive", "=", true)
      .orderBy("movements.recordedAt", "asc")
      .select([
        "movements.id as movementId",
        "movements.reasonLabel",
        "movements.recordedAt",
        "movements.expectedReturnAt",
        "movements.reasonId",
        "movements.reasonSetByUserId",
        "movements.method",
        "movements.reviewedAt",
        "learners.id as learnerId",
        "learners.code",
        "learners.firstName",
        "learners.lastName",
        "learners.grade",
        "learners.house",
        "reasons.notifyParents",
        "recorder.displayName as recordedBy",
        flagAt.as("flagAt"),
      ])
      .execute();

    const movementIds = openRows.map((r) => r.movementId);

    const smsRows = movementIds.length
      ? await db
          .selectFrom("smsMessages")
          .where("movementId", "in", movementIds)
          .select(["movementId", "status"])
          .execute()
      : [];

    const out: OutLearner[] = openRows.map((row) => {
      const recordedAt = new Date(row.recordedAt);
      const expectedReturnAt = row.expectedReturnAt ? new Date(row.expectedReturnAt) : null;
      const forThis = smsRows.filter((s) => s.movementId === row.movementId);

      return {
        movementId: row.movementId,
        learnerId: row.learnerId,
        code: row.code,
        firstName: row.firstName,
        lastName: row.lastName,
        grade: row.grade,
        house: row.house,
        reasonLabel: row.reasonLabel,
        notifyParents: row.notifyParents ?? false,
        recordedAt,
        expectedReturnAt,
        minutesOut: Math.max(0, Math.round((now - recordedAt.getTime()) / 60_000)),
        overdue: expectedReturnAt !== null && expectedReturnAt.getTime() < now,
        pendingReason: row.reasonId === null,
        smsSent: forThis.filter((s) => s.status === "sent").length,
        smsFailed: forThis.filter((s) => s.status === "failed").length,
        method: row.method,
        recordedBy: row.recordedBy,
        // A reason nobody chose was set by the reason's time window.
        reasonAuto: row.reasonId !== null && row.reasonSetByUserId === null && row.method === "fingerprint",
        flagAt: new Date(row.flagAt),
        reviewed: row.reviewedAt !== null,
      };
    });

    // Learners who are back, but stayed away past their limit and nobody has looked into it yet.
    const lateRows = await db
      .selectFrom("movements")
      .innerJoin("movements as closing", "closing.id", "movements.closedByMovementId")
      .innerJoin("learners", "learners.id", "movements.learnerId")
      .innerJoin("hostels", "hostels.id", "learners.hostelId")
      .innerJoin("schools", "schools.id", "hostels.schoolId")
      .where("learners.hostelId", "in", me.hostelIds)
      .where("movements.direction", "=", "out")
      .where("movements.reviewedAt", "is", null)
      .where(sql<boolean>`closing.recorded_at > ${flagAt}`)
      .orderBy("closing.recordedAt", "desc")
      .limit(50)
      .select([
        "movements.id as movementId",
        "movements.reasonLabel",
        "movements.recordedAt",
        "closing.recordedAt as returnedAt",
        "learners.id as learnerId",
        "learners.firstName",
        "learners.lastName",
        flagAt.as("flagAt"),
      ])
      .execute();

    const lateReturns: LateReturn[] = lateRows.map((row) => ({
      movementId: row.movementId,
      learnerId: row.learnerId,
      learnerName: `${row.firstName} ${row.lastName}`,
      reasonLabel: row.reasonLabel,
      recordedAt: new Date(row.recordedAt),
      returnedAt: new Date(row.returnedAt),
      flagAt: new Date(row.flagAt),
    }));

    const recentRows = await db
      .selectFrom("movements")
      .innerJoin("learners", "learners.id", "movements.learnerId")
      .where("learners.hostelId", "in", me.hostelIds)
      .orderBy("movements.recordedAt", "desc")
      .orderBy("movements.id", "desc")
      .limit(20)
      .select([
        "movements.id",
        "movements.direction",
        "movements.reasonLabel",
        "movements.recordedAt",
        "movements.method",
        "learners.id as learnerId",
        "learners.firstName",
        "learners.lastName",
      ])
      .execute();

    const recent: RecentMovement[] = recentRows.map((row) => ({
      id: row.id,
      direction: row.direction,
      learnerId: row.learnerId,
      learnerName: `${row.firstName} ${row.lastName}`,
      reasonLabel: row.reasonLabel,
      recordedAt: new Date(row.recordedAt),
      method: row.method,
    }));

    // ---- the full roster: every active boarder, in or out ----------------
    // The live board lists the whole hostel so a supervisor can look anyone up
    // without leaving the screen, so this replaces the old bare head-count.
    const activeLearners = await db
      .selectFrom("learners")
      .where("hostelId", "in", me.hostelIds)
      .where("isActive", "=", true)
      .orderBy("lastName", "asc")
      .orderBy("firstName", "asc")
      .select(["id", "code", "firstName", "lastName", "grade", "house"])
      .execute();

    const guardianRows = activeLearners.length
      ? await db
          .selectFrom("guardians")
          .where(
            "learnerId",
            "in",
            activeLearners.map((l) => l.id),
          )
          .orderBy("id", "asc")
          .select(["id", "learnerId", "name", "relationship", "phone", "receivesSms"])
          .execute()
      : [];

    const openByLearner = new Map(out.map((o) => [o.learnerId, o]));

    const roster: RosterEntry[] = activeLearners
      .map((learner) => {
        const open = openByLearner.get(learner.id);
        return {
          learnerId: learner.id,
          code: learner.code,
          firstName: learner.firstName,
          lastName: learner.lastName,
          grade: learner.grade,
          house: learner.house,
          isOut: open !== undefined,
          reasonLabel: open?.reasonLabel ?? null,
          movementId: open?.movementId ?? null,
          recordedAt: open?.recordedAt ?? null,
          expectedReturnAt: open?.expectedReturnAt ?? null,
          minutesOut: open?.minutesOut ?? null,
          overdue: open?.overdue ?? false,
          pendingReason: open?.pendingReason ?? false,
          notifyParents: open?.notifyParents ?? false,
          smsSent: open?.smsSent ?? 0,
          smsFailed: open?.smsFailed ?? 0,
          method: open?.method ?? null,
          recordedBy: open?.recordedBy ?? null,
          reasonAuto: open?.reasonAuto ?? false,
          flagAt: open?.flagAt ?? null,
          reviewed: open?.reviewed ?? false,
          guardians: guardianRows
            .filter((g) => g.learnerId === learner.id)
            .map((g) => ({
              id: g.id,
              name: g.name,
              relationship: g.relationship,
              phone: g.phone,
              receivesSms: g.receivesSms,
            })),
        };
      })
      // Out first (overdue at the very top), then everyone who is in. Within a
      // group, longest-out first, then alphabetically.
      .sort((a, b) => {
        if (a.isOut !== b.isOut) return a.isOut ? -1 : 1;
        if (a.isOut && b.isOut) {
          if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
          const at = a.recordedAt?.getTime() ?? 0;
          const bt = b.recordedAt?.getTime() ?? 0;
          if (at !== bt) return at - bt;
        }
        return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
      });

    const boarders = activeLearners.length;

    return new Response(
      superjson.stringify({
        out,
        roster,
        lateReturns,
        recent,
        counts: {
          boarders,
          signedIn: Math.max(0, boarders - out.length),
          signedOut: out.length,
          overdue: out.filter((o) => o.overdue).length,
          pendingReason: out.filter((o) => o.pendingReason).length,
        },
      } satisfies OutputType),
    );
  } catch (error) {
    console.error("admin/board_GET failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load the board." }),
      { status: 500 },
    );
  }
}
