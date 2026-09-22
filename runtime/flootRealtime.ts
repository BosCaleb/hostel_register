// Local, in-process replacement for the hosted `@floot/realtime` package.
// Mapped via tsconfig "paths", so the exported endpoints run unchanged.
// Speaks the same wire protocol as helpers/RealtimeClient:
//   client -> server  {action: "subscribe" | "unsubscribe" | "ping", channel?}
//   server -> client  {channel, data}
// Single-process only: state lives in memory, so run one app container.
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { WebSocket } from "ws";

type Result<T> = ({ ok: true } & T) | { ok: false; error: { message: string } };

type Grant = { userId: string; channels: string[]; expiresAt: number };

const grants = new Map<string, Grant>();
const subscribers = new Map<string, Set<WebSocket>>();

export const WS_PATH = "/_realtime/ws";

/** The current HTTP request, so createToken can build an absolute wss URL. */
export const requestContext = new AsyncLocalStorage<Request>();

const wsEndpointFor = (request: Request | undefined) => {
  if (!request) return `ws://localhost:${process.env.PORT ?? 3000}${WS_PATH}`;
  const url = new URL(request.url);
  const proto = (request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "")) === "https" ? "wss" : "ws";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  return `${proto}://${host}${WS_PATH}`;
};

// "door:*" matches "door:HIK-MAIN-001"; exact names match themselves.
const allowed = (patterns: string[], channel: string) =>
  patterns.some((p) => (p.endsWith("*") ? channel.startsWith(p.slice(0, -1)) : p === channel));

export async function createToken(args: {
  userId: string;
  channels: string[];
  ttlSeconds?: number;
}): Promise<Result<{ token: string; wssEndpoint: string }>> {
  const token = randomUUID();
  grants.set(token, {
    userId: args.userId,
    channels: args.channels,
    expiresAt: Date.now() + (args.ttlSeconds ?? 3600) * 1000,
  });
  return { ok: true, token, wssEndpoint: wsEndpointFor(requestContext.getStore()) };
}

export async function publish(channel: string, data: unknown): Promise<Result<{ delivered: number }>> {
  const frame = JSON.stringify({ channel, data });
  let delivered = 0;
  for (const ws of subscribers.get(channel) ?? []) {
    if (ws.readyState === ws.OPEN) {
      ws.send(frame);
      delivered++;
    }
  }
  return { ok: true, delivered };
}

export async function lastSeen(
  _channel: string,
  _userIds: string[],
): Promise<Result<{ lastSeen: Record<string, number> }>> {
  return { ok: true, lastSeen: {} };
}

/** Wire a freshly upgraded socket into the channel registry. */
export function handleConnection(ws: WebSocket, req: IncomingMessage) {
  const token = new URL(req.url ?? "", "http://local").searchParams.get("token") ?? "";
  const grant = grants.get(token);
  if (!grant || grant.expiresAt < Date.now()) {
    ws.close(4001, "invalid or expired token");
    return;
  }
  const mine = new Set<string>();

  ws.on("message", (raw) => {
    let msg: { action?: string; channel?: string };
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    const { action, channel } = msg;
    if (action === "subscribe" && channel && allowed(grant.channels, channel)) {
      if (!subscribers.has(channel)) subscribers.set(channel, new Set());
      subscribers.get(channel)!.add(ws);
      mine.add(channel);
    } else if (action === "unsubscribe" && channel) {
      subscribers.get(channel)?.delete(ws);
      mine.delete(channel);
    }
  });

  ws.on("close", () => {
    for (const channel of mine) {
      const set = subscribers.get(channel);
      set?.delete(ws);
      if (set?.size === 0) subscribers.delete(channel);
    }
  });
}

// Drop expired tokens so the map doesn't grow forever.
setInterval(() => {
  const now = Date.now();
  for (const [token, g] of grants) if (g.expiresAt < now) grants.delete(token);
}, 10 * 60 * 1000).unref();
