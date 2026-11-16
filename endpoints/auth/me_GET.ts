import superjson from "superjson";
import { getMe } from "../../helpers/auth";
import type { OutputType } from "./me_GET.schema";

export async function handle(request: Request) {
  try {
    return new Response(superjson.stringify({ me: await getMe(request) } satisfies OutputType));
  } catch (error) {
    console.error("auth/me_GET failed", error);
    return new Response(superjson.stringify({ error: "Could not check who is signed in." }), { status: 500 });
  }
}
