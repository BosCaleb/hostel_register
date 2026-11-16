import superjson from "superjson";
import { db } from "../helpers/db";
import { requireSchool } from "../helpers/auth";
import type { OutputType } from "./doors_GET.schema";

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    // Note: webhookToken is deliberately NOT selected — it is a device secret
    // and belongs only to the admin device screen.
    const doors = await db
      .selectFrom("devices")
      .where("hostelId", "in", me.hostelIds)
      .where("isActive", "=", true)
      .orderBy("id", "asc")
      .select(["id", "name", "location", "externalId"])
      .execute();

    return new Response(
      superjson.stringify({
        doors,
        branding: {
          schoolName: me.school?.name ?? "",
          hostelName: me.hostels.length === 1 ? me.hostels[0].name : "",
        },
      } satisfies OutputType),
    );
  } catch (error) {
    console.error("doors_GET failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load doors." }),
      { status: 500 },
    );
  }
}