import superjson from "superjson";
import { db } from "../../helpers/db";
import { deny, hashPassword, startSession, verifyPassword } from "../../helpers/auth";
import { schema, type OutputType } from "./login_POST.schema";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

// Checked when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = hashPassword("not a real password");

export async function handle(request: Request) {
  try {
    const input = schema.parse(superjson.parse(await request.text()));
    let user = await db.selectFrom("users").where("email", "=", input.email).selectAll().executeTakeFirst();

    // First run: the StatEdge admin named in the environment is created at their first sign-in.
    const env = process.env as Record<string, string | undefined>;
    if (
      !user &&
      env.STATEDGE_ADMIN_PASSWORD &&
      input.email === env.STATEDGE_ADMIN_EMAIL?.toLowerCase() &&
      input.password === env.STATEDGE_ADMIN_PASSWORD &&
      !(await db.selectFrom("users").where("role", "=", "statedge_admin").select("id").executeTakeFirst())
    ) {
      user = await db
        .insertInto("users")
        .values({
          email: input.email,
          passwordHash: hashPassword(input.password),
          role: "statedge_admin",
          displayName: "StatEdge admin",
          mustChangePassword: false,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    }

    if (user?.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      const minutes = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60_000);
      return deny(429, `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
    }

    const passwordOk = verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.isActive || !passwordOk) {
      if (user) {
        const failed = user.failedAttempts + 1;
        await db
          .updateTable("users")
          .set(
            failed >= MAX_ATTEMPTS
              ? { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) }
              : { failedAttempts: failed },
          )
          .where("id", "=", user.id)
          .execute();
      }
      return deny(401, "That email or password is not right.");
    }

    await db.updateTable("users").set({ failedAttempts: 0, lockedUntil: null }).where("id", "=", user.id).execute();

    return new Response(superjson.stringify({ ok: true } satisfies OutputType), {
      headers: { "Set-Cookie": await startSession(request, user.id) },
    });
  } catch (error) {
    console.error("auth/login_POST failed", error);
    return deny(400, error instanceof Error ? error.message : "Could not sign in.");
  }
}
