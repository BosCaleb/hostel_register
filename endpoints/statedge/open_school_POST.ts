import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, requireStatEdge, sessionKey } from "../../helpers/auth";
import { schema, type OutputType } from "./open_school_POST.schema";

/** A StatEdge admin picks the school whose screens they want to work in. */
export async function handle(request: Request) {
  const me = await requireStatEdge(request);
  if (me instanceof Response) return me;
  try {
    const input = schema.parse(superjson.parse(await request.text()));
    await db
      .updateTable("sessions")
      .set({ actingSchoolId: input.schoolId })
      .where("tokenHash", "=", sessionKey(request) ?? "")
      .execute();
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    console.error("statedge/open_school_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not open that school.");
  }
}
