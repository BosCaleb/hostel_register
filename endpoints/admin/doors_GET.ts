import superjson from "superjson";
import { db } from "../../helpers/db";
import { requireSchool } from "../../helpers/auth";
import type { AdminDoor, OutputType } from "./doors_GET.schema";

// Doors carry the scanner's secret address, so only StatEdge sets them up.
export async function handle(request: Request) {
  const me = await requireSchool(request, { statedgeOnly: true });
  if (me instanceof Response) return me;
  try {
    const rows = await db
      .selectFrom("devices")
      .leftJoin("movements", "movements.deviceId", "devices.id")
      .where("devices.hostelId", "in", me.hostelIds)
      .groupBy("devices.id")
      .orderBy("devices.isActive", "desc")
      .orderBy("devices.id", "asc")
      .select(({ fn }) => [
        "devices.id",
        "devices.hostelId",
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
      ...r,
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
