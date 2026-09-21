import superjson from "superjson";
import { recordMovement } from "../../helpers/recordMovement";
import { schema, type OutputType } from "./movement_POST.schema";

export async function handle(request: Request) {
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const receipt = await recordMovement({
      learnerId: input.learnerId,
      direction: input.direction,
      reasonId: input.reasonId ?? null,
      note: input.note ?? null,
      method: input.method,
      deviceId: input.deviceId ?? null,
    });

    return new Response(superjson.stringify(receipt satisfies OutputType));
  } catch (error) {
    console.error("kiosk/movement_POST failed", error);
    return new Response(
      superjson.stringify({
        error: error instanceof Error ? error.message : "Could not record that movement.",
      }),
      { status: 400 },
    );
  }
}