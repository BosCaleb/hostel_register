import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, requireStatEdge } from "../../helpers/auth";
import type { OutputType } from "./overview_GET.schema";

export async function handle(request: Request) {
  const me = await requireStatEdge(request);
  if (me instanceof Response) return me;
  try {
    const [schools, hostels, users] = await Promise.all([
      db.selectFrom("schools").orderBy("name", "asc").selectAll().execute(),
      db.selectFrom("hostels").orderBy("name", "asc").select(["id", "schoolId", "name"]).execute(),
      db
        .selectFrom("users")
        .where("role", "=", "school")
        .orderBy("displayName", "asc")
        .select(["id", "schoolId", "hostelId", "email", "displayName", "isActive", "mustChangePassword"])
        .execute(),
    ]);

    return new Response(
      superjson.stringify({
        schools: schools.map((s) => ({
          id: s.id,
          name: s.name,
          defaultMaxAwayMinutes: s.defaultMaxAwayMinutes,
          isActive: s.isActive,
          hostels: hostels.filter((h) => h.schoolId === s.id).map(({ id, name }) => ({ id, name })),
          users: users
            .filter((u) => u.schoolId === s.id)
            .map(({ schoolId: _schoolId, ...user }) => user),
        })),
      } satisfies OutputType),
    );
  } catch (error) {
    console.error("statedge/overview_GET failed", error);
    return deny(500, "Could not load the schools.");
  }
}
