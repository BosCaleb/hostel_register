import superjson from "superjson";
import { deny, endSession } from "../../helpers/auth";
import type { OutputType } from "./logout_POST.schema";

export async function handle(request: Request) {
  try {
    return new Response(superjson.stringify({ ok: true } satisfies OutputType), {
      headers: { "Set-Cookie": await endSession(request) },
    });
  } catch (error) {
    console.error("auth/logout_POST failed", error);
    return deny(500, "Could not sign out.");
  }
}
