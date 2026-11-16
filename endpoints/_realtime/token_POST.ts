import { createToken } from "@floot/realtime";
import superjson from "superjson";
import { db } from "../../helpers/db";
import { requireSchool } from "../../helpers/auth";
import { channels } from "../../helpers/realtimeChannels";

const json = (data: unknown, status = 200) =>
  new Response(superjson.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// Mints a realtime token for a signed-in user. They may listen to their own
// school's board and to the doors of their own hostels, and nothing else.
export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;

  const doors = await db
    .selectFrom("devices")
    .where("hostelId", "in", me.hostelIds)
    .where("externalId", "is not", null)
    .select("externalId")
    .execute();

  const result = await createToken({
    userId: `user_${me.userId}`,
    channels: [channels.board(me.schoolId), ...doors.map((d) => channels.door(d.externalId as string))],
    ttlSeconds: 3600,
  });
  if (!result.ok) {
    return json({ error: result.error.message }, 500);
  }
  return json({ token: result.token, wssEndpoint: result.wssEndpoint, userId: `user_${me.userId}` });
}
