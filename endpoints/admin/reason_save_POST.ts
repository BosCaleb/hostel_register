import superjson from "superjson";
import { db } from "../../helpers/db";
import { schema, type OutputType } from "./reason_save_POST.schema";

export async function handle(request: Request) {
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
    };

    let id: number;

    if (input.id) {
      const updated = await db
        .updateTable("reasons")
        .set(values)
        .where("id", "=", input.id)
        .returning("id")
        .executeTakeFirst();
      if (!updated) {
        return new Response(superjson.stringify({ error: "That reason no longer exists." }), { status: 404 });
      }
      id = updated.id;
    } else {
      const created = await db
        .insertInto("reasons")
        .values(values)
        .returning("id")
        .executeTakeFirstOrThrow();
      id = created.id;
    }

    return new Response(superjson.stringify({ id } satisfies OutputType));
  } catch (error) {
    console.error("admin/reason_save_POST failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not save that reason." }),
      { status: 400 },
    );
  }
}