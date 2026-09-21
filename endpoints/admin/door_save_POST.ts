import superjson from "superjson";
import { db } from "../../helpers/db";
import { schema, type OutputType } from "./door_save_POST.schema";

const newToken = () => crypto.randomUUID().replace(/-/g, "");

export async function handle(request: Request) {
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const base = {
      name: input.name,
      location: input.location || null,
      externalId: input.externalId || null,
      isActive: input.isActive,
    };

    if (input.id) {
      const updated = await db
        .updateTable("devices")
        .set(input.rotateToken ? { ...base, webhookToken: newToken() } : base)
        .where("id", "=", input.id)
        .returning(["id", "webhookToken"])
        .executeTakeFirst();

      if (!updated) {
        return new Response(superjson.stringify({ error: "That door no longer exists." }), { status: 404 });
      }
      return new Response(
        superjson.stringify({ id: updated.id, webhookToken: updated.webhookToken } satisfies OutputType),
      );
    }

    const created = await db
      .insertInto("devices")
      .values({ ...base, webhookToken: newToken() })
      .returning(["id", "webhookToken"])
      .executeTakeFirstOrThrow();

    return new Response(
      superjson.stringify({ id: created.id, webhookToken: created.webhookToken } satisfies OutputType),
    );
  } catch (error) {
    console.error("admin/door_save_POST failed", error);
    const message = error instanceof Error ? error.message : "Could not save that door.";
    return new Response(
      superjson.stringify({
        error: message.includes("devices_external_id_key")
          ? "Another door already uses that device id."
          : message,
      }),
      { status: 400 },
    );
  }
}