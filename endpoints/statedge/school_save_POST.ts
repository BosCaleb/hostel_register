import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, requireStatEdge } from "../../helpers/auth";
import { schema, type OutputType } from "./school_save_POST.schema";

export async function handle(request: Request) {
  const me = await requireStatEdge(request);
  if (me instanceof Response) return me;
  try {
    const { id, ...values } = schema.parse(superjson.parse(await request.text()));

    const saved = id
      ? await db.updateTable("schools").set(values).where("id", "=", id).returning("id").executeTakeFirst()
      : await db.insertInto("schools").values(values).returning("id").executeTakeFirst();
    if (!saved) return deny(404, "That school no longer exists.");

    return new Response(superjson.stringify({ id: saved.id } satisfies OutputType));
  } catch (error) {
    console.error("statedge/school_save_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not save that school.");
  }
}
