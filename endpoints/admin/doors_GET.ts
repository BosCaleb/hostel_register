import superjson from "superjson";
import { db } from "../../helpers/db";
import type { AdminDoor, OutputType } from "./doors_GET.schema";

export async function handle(request: Request) {
  try {
    const rows = await db
      .selectFrom("devices")
      .leftJoin("movements", "movements.deviceId", "devices.id")
      .groupBy([
        "devices.id",
        "devices.name",
        "devices.location",
        "devices.externalId",
        "devices.webhookToken",
        "devices.isActive",
        "devices.lastSeenAt",
      ])
      .orderBy("devices.isActive", "desc")
      .orderBy("devices.id", "asc")
      .select(({ fn }) => [
        "devices.id",
        "devices.name",
        "devices.location",
        "devices.externalId",
        "devices.webhookToken",
        "devices.isActive",
        "devices.lastSeenAt",
        fn.count<string>("movements.id").as("eventCount"),
      ])
      .execute();

    const doors: AdminDoor[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      location: r.location,
      externalId: r.externalId,
      webhookToken: r.webhookToken,
      isActive: r.isActive,
      lastSeenAt: r.lastSeenAt ? new Date(r.lastSeenAt) : null,
      eventCount: Number(r.eventCount ?? 0),
    }));

    return new Response(superjson.stringify({ doors } satisfies OutputType));
  } catch (error) {
    console.error("admin/doors_GET failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load doors." }),
      { status: 500 },
    );
  }
}