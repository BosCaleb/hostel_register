import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, requireStatEdge } from "../../helpers/auth";
import { schema, type OutputType } from "./hostel_save_POST.schema";

export async function handle(request: Request) {
  const me = await requireStatEdge(request);
  if (me instanceof Response) return me;
  try {
    const input = schema.parse(superjson.parse(await request.text()));

    const saved = input.id
      ? await db
          .updateTable("hostels")
          .set({ name: input.name })
          .where("id", "=", input.id)
          .where("schoolId", "=", input.schoolId)
          .returning("id")
          .executeTakeFirst()
      : await db
          .insertInto("hostels")
          .values({ schoolId: input.schoolId, name: input.name })
          .returning("id")
          .executeTakeFirst();
    if (!saved) return deny(404, "That hostel no longer exists.");

    return new Response(superjson.stringify({ id: saved.id } satisfies OutputType));
  } catch (error) {
    console.error("statedge/hostel_save_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not save that hostel.");
  }
}
