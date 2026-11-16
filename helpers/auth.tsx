import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import superjson from "superjson";
import { db } from "./db";
import type { Me } from "../endpoints/auth/me_GET.schema";

/** BACKEND ONLY. Passwords, sessions and the access check every endpoint starts with. */

const COOKIE = "hr_session";
const SESSION_SECONDS = 24 * 60 * 60;

export const hashPassword = (password: string): string => {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
};

export const verifyPassword = (password: string, stored: string): boolean => {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, "hex"), expected.length), expected);
};

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

const cookieFor = (request: Request, value: string, maxAge: number) => {
  const https =
    (request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "")) === "https";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? "; Secure" : ""}`;
};

/** The stored key of this request's session, or null when it carries no session cookie. */
export const sessionKey = (request: Request): string | null => {
  const token = /(?:^|;\s*)hr_session=([a-f0-9]{64})/.exec(request.headers.get("cookie") ?? "")?.[1];
  return token ? sha256(token) : null;
};

/** Creates a session and returns the Set-Cookie header value that carries it. */
export const startSession = async (request: Request, userId: number): Promise<string> => {
  const token = randomBytes(32).toString("hex");
  // Each sign-in also clears out sessions that have run out, so the table stays small.
  await db.deleteFrom("sessions").where("expiresAt", "<", new Date()).execute();
  await db
    .insertInto("sessions")
    .values({ tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000) })
    .execute();
  return cookieFor(request, token, SESSION_SECONDS);
};

/** Deletes this request's session and returns the Set-Cookie header value that clears it. */
export const endSession = async (request: Request): Promise<string> => {
  const key = sessionKey(request);
  if (key) await db.deleteFrom("sessions").where("tokenHash", "=", key).execute();
  return cookieFor(request, "", 0);
};

export const getMe = async (request: Request): Promise<Me | null> => {
  const key = sessionKey(request);
  if (!key) return null;

  const row = await db
    .selectFrom("sessions")
    .innerJoin("users", "users.id", "sessions.userId")
    .where("sessions.tokenHash", "=", key)
    .where("sessions.expiresAt", ">", new Date())
    .where("users.isActive", "=", true)
    .select([
      "users.id",
      "users.email",
      "users.displayName",
      "users.role",
      "users.mustChangePassword",
      "users.schoolId",
      "users.hostelId",
      "sessions.actingSchoolId",
    ])
    .executeTakeFirst();
  if (!row) return null;

  const schoolId = row.role === "school" ? row.schoolId : row.actingSchoolId;
  const school =
    schoolId === null
      ? undefined
      : await db
          .selectFrom("schools")
          .where("id", "=", schoolId)
          .select(["id", "name", "isActive"])
          .executeTakeFirst();

  // A school that has been switched off locks its own users out.
  if (row.role === "school" && !school?.isActive) return null;

  let hostels: { id: number; name: string }[] = [];
  if (school) {
    let query = db.selectFrom("hostels").where("schoolId", "=", school.id);
    if (row.hostelId !== null) query = query.where("id", "=", row.hostelId);
    hostels = await query.orderBy("name", "asc").select(["id", "name"]).execute();
  }

  return {
    userId: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    mustChangePassword: row.mustChangePassword,
    school: school ? { id: school.id, name: school.name } : null,
    hostels,
  };
};

export const deny = (status: number, error: string) =>
  new Response(superjson.stringify({ error }), { status });

export type SchoolScope = Me & { schoolId: number; hostelIds: number[] };

/**
 * The first line of every school endpoint. Returns who is asking and which
 * school and hostels they may touch, or the Response to send back instead.
 */
export const requireSchool = async (
  request: Request,
  opts?: { statedgeOnly?: boolean },
): Promise<SchoolScope | Response> => {
  const me = await getMe(request);
  if (!me) return deny(401, "Sign in to continue.");
  if (me.mustChangePassword) return deny(403, "Choose a new password first.");
  if (opts?.statedgeOnly && me.role !== "statedge_admin") return deny(403, "Only StatEdge can do this.");
  if (!me.school) return deny(403, "Open a school first.");
  if (me.hostels.length === 0) return deny(409, "This school has no hostel yet. Add one in the StatEdge console.");
  return { ...me, schoolId: me.school.id, hostelIds: me.hostels.map((h) => h.id) };
};

export const requireStatEdge = async (request: Request): Promise<Me | Response> => {
  const me = await getMe(request);
  if (!me) return deny(401, "Sign in to continue.");
  if (me.role !== "statedge_admin") return deny(403, "Only StatEdge can do this.");
  return me;
};

/** True when the learner lives in one of this user's hostels. */
export const learnerInScope = async (me: SchoolScope, learnerId: number): Promise<boolean> =>
  Boolean(
    await db
      .selectFrom("learners")
      .where("id", "=", learnerId)
      .where("hostelId", "in", me.hostelIds)
      .select("id")
      .executeTakeFirst(),
  );

/** The hostel a new learner or door goes into: the one given, or the only one this user has. */
export const pickHostel = (me: SchoolScope, hostelId: number | null | undefined): number => {
  const chosen = hostelId ?? (me.hostelIds.length === 1 ? me.hostelIds[0] : null);
  if (chosen == null) throw new Error("Choose a hostel.");
  if (!me.hostelIds.includes(chosen)) throw new Error("That hostel is not one of yours.");
  return chosen;
};
