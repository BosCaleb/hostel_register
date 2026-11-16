import { z } from "zod";
import superjson from "superjson";

/**
 * Hikvision access controllers post their event notifications here.
 *
 * The payload shape differs across firmware, so the schema is deliberately
 * permissive: the handler pulls the person identifier out of whichever field
 * the device happens to use. Authentication is the per-device token, passed as
 * ?token= on the listening URL configured in the device's HTTP Listening
 * settings (Hikvision cannot set custom headers).
 */
export const schema = z.object({}).passthrough();

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  ok: boolean;
  action: "signed-out" | "signed-in" | "ignored";
  message: string;
};