import superjson from "superjson";
import { db } from "../helpers/db";
import { getAppSettings } from "../helpers/getAppSettings";
import type { OutputType } from "./doors_GET.schema";

export async function handle(request: Request) {
  try {
    // Note: webhookToken is deliberately NOT selected — it is a device secret
    // and belongs only to the admin device screen.
    const doors = await db
      .selectFrom("devices")
      .where("isActive", "=", true)
      .orderBy("id", "asc")
      .select(["id", "name", "location", "externalId"])
      .execute();

    const settings = await getAppSettings();

    return new Response(
      superjson.stringify({
        doors,
        branding: {
          schoolName: settings.school_name,
          hostelName: settings.hostel_name,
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