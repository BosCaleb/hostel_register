import superjson from "superjson";
import { db } from "../../helpers/db";
import { requireSchool } from "../../helpers/auth";
import { schema, type OutputType } from "./reason_save_POST.schema";

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const values = {
      label: input.label,
      description: input.description || null,
      notifyParents: input.notifyParents,
      expectedMinutes: input.expectedMinutes ?? null,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
      autoDays: input.autoDays || null,
      autoStart: input.autoStart || null,
      autoEnd: input.autoEnd || null,
    };

    const saved = input.id
      ? await db
          .updateTable("reasons")
          .set(values)
          .where("id", "=", input.id)
          .where("schoolId", "=", me.schoolId)
          .returning("id")
          .executeTakeFirst()
      : await db
          .insertInto("reasons")
          .values({ ...values, schoolId: me.schoolId })
          .returning("id")
          .executeTakeFirst();

    if (!saved) {
      return new Response(superjson.stringify({ error: "That reason no longer exists." }), { status: 404 });
    }

    return new Response(superjson.stringify({ id: saved.id } satisfies OutputType));
  } catch (error) {
    console.error("admin/reason_save_POST failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not save that reason." }),
      { status: 400 },
    );
  }
}
