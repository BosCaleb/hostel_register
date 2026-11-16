import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, getMe, hashPassword, sessionKey, verifyPassword } from "../../helpers/auth";
import { schema, type OutputType } from "./password_POST.schema";

export async function handle(request: Request) {
  try {
    const me = await getMe(request);
    if (!me) return deny(401, "Sign in to continue.");
    const input = schema.parse(superjson.parse(await request.text()));

    const user = await db
      .selectFrom("users")
      .where("id", "=", me.userId)
      .select("passwordHash")
      .executeTakeFirstOrThrow();
    if (!verifyPassword(input.currentPassword, user.passwordHash)) {
      return deny(400, "Your current password is not right.");
    }
    if (input.newPassword === input.currentPassword) {
      return deny(400, "Choose a password that is different from the current one.");
    }

    await db
      .updateTable("users")
      .set({ passwordHash: hashPassword(input.newPassword), mustChangePassword: false })
      .where("id", "=", me.userId)
      .execute();
    // Any other device signed in with the old password is signed out.
    await db
      .deleteFrom("sessions")
      .where("userId", "=", me.userId)
      .where("tokenHash", "!=", sessionKey(request) ?? "")
      .execute();

    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    console.error("auth/password_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not change the password.");
  }
}
