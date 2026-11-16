import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, hashPassword, requireStatEdge } from "../../helpers/auth";
import { schema, type OutputType } from "./user_save_POST.schema";

export async function handle(request: Request) {
  const me = await requireStatEdge(request);
  if (me instanceof Response) return me;
  try {
    const input = schema.parse(superjson.parse(await request.text()));

    if (input.hostelId != null) {
      const hostel = await db
        .selectFrom("hostels")
        .where("id", "=", input.hostelId)
        .where("schoolId", "=", input.schoolId)
        .select("id")
        .executeTakeFirst();
      if (!hostel) return deny(400, "That hostel does not belong to this school.");
    }

    const values = {
      email: input.email,
      displayName: input.displayName,
      hostelId: input.hostelId ?? null,
      isActive: input.isActive,
    };
    // A password typed here is temporary: the user must replace it at their next sign-in.
    const password = input.password
      ? { passwordHash: hashPassword(input.password), mustChangePassword: true, failedAttempts: 0, lockedUntil: null }
      : null;

    let id: number;
    if (input.id) {
      const updated = await db
        .updateTable("users")
        .set({ ...values, ...password })
        .where("id", "=", input.id)
        .where("schoolId", "=", input.schoolId)
        .where("role", "=", "school")
        .returning("id")
        .executeTakeFirst();
      if (!updated) return deny(404, "That user no longer exists.");
      id = updated.id;
      // A reset password or a switched-off account takes effect now, not at the next sign-in.
      if (password || !input.isActive) {
        await db.deleteFrom("sessions").where("userId", "=", id).execute();
      }
    } else {
      if (!password) return deny(400, "Give the new user a temporary password.");
      const created = await db
        .insertInto("users")
        .values({ ...values, ...password, role: "school", schoolId: input.schoolId })
        .returning("id")
        .executeTakeFirstOrThrow();
      id = created.id;
    }

    return new Response(superjson.stringify({ id } satisfies OutputType));
  } catch (error) {
    console.error("statedge/user_save_POST failed", error);
    const message = error instanceof Error ? error.message : "Could not save that user.";
    return deny(400, message.includes("users_email_key") ? "Another user already has that email address." : message);
  }
}
