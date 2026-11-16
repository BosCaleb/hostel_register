import superjson from "superjson";
import { db } from "../helpers/db";
import { requireSchool } from "../helpers/auth";
import type { OutputType } from "./reasons_GET.schema";

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const reasons = await db
      .selectFrom("reasons")
      .where("schoolId", "=", me.schoolId)
      .where("isActive", "=", true)
      .orderBy("sortOrder", "asc")
      .orderBy("label", "asc")
      .select(["id", "label", "description", "notifyParents", "expectedMinutes", "sortOrder"])
      .execute();

    return new Response(superjson.stringify({ reasons } satisfies OutputType));
  } catch (error) {
    console.error("reasons_GET failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load reasons." }),
      { status: 500 },
    );
  }
}