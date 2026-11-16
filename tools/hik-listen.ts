/**
 * Local listener / bridge for Hikvision access terminals.
 *
 * Two ways to receive events (same parser, same captures, same forwarding):
 *
 *   PULL (alertStream) — the laptop/bridge connects to the terminal and holds the
 *   connection open. No terminal configuration needed. Use this for the
 *   DS-K1T804AMF (its HTTP Listening can't be set over ISAPI and has no HTTPS).
 *     npx tsx tools/hik-listen.ts --stream 192.168.0.64
 *     (password from HIK_PASSWORD, otherwise prompted; user from HIK_USER, default admin)
 *
 *   PUSH (HTTP Listening) — the terminal posts to us.
 *     npx tsx tools/hik-listen.ts --port 8099
 *
 *   Either mode + relay to the app (the HTTP -> HTTPS bridge):
 *     ... --forward "https://<app>/_api/scanner/event?token=..."
 *
 * Every event is saved verbatim to captures/ (gitignored — payloads hold learner
 * ids) and summarised on one line.
 */
import { createServer, type IncomingMessage } from "node:http";
import { mkdirSync, writeFileSync, appendFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { networkInterfaces } from "node:os";
import { parseHikvisionEvent } from "../helpers/hikvisionEvent";
import { digestHeader, promptHidden, rawRequest, readAll } from "./hikClient";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};

const STREAM_HOST = arg("stream");
const PORT = Number(arg("port") ?? 8099);
const FORWARD = arg("forward");
const OUT = path.resolve(import.meta.dirname, "..", "captures");
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- shared handling

// Continue numbering after earlier captures so a restart never overwrites them.
let count = readdirSync(OUT)
  .map((f) => /^(\d+)\.http$/.exec(f)?.[1])
  .reduce((max, n) => (n ? Math.max(max, Number(n)) : max), 0);
let lastSerial: number | null = null;

const handleEvent = async (body: Buffer, contentType: string | null, headerBlock: string) => {
  const receivedAt = new Date();
  const n = String(++count).padStart(4, "0");
  writeFileSync(
    path.join(OUT, `${n}.http`),
    Buffer.concat([Buffer.from(`${headerBlock}x-received-at: ${receivedAt.toISOString()}\r\n\r\n`), body]),
  );

  const ev = parseHikvisionEvent(body.toString("utf8"), contentType);
  const lagSec = ev.deviceTime ? Math.round((receivedAt.getTime() - ev.deviceTime.getTime()) / 1000) : null;
  const serialNote =
    ev.serialNo !== null && lastSerial !== null && ev.serialNo <= lastSerial ? " [serial went backwards: replay?]" : "";
  if (ev.serialNo !== null) lastSerial = Math.max(lastSerial ?? 0, ev.serialNo);

  console.log(
    `#${n} ${receivedAt.toLocaleTimeString()} ${ev.kind.toUpperCase().padEnd(11)} ${ev.label}` +
      (ev.employeeNo ? ` | employeeNo=${ev.employeeNo}` : "") +
      (ev.minor !== null ? ` | major=${ev.major} minor=${ev.minor}` : "") +
      (ev.serialNo !== null ? ` | serial=${ev.serialNo}` : "") +
      (lagSec !== null ? ` | deviceLag=${lagSec}s` : "") +
      serialNote,
  );

  appendFileSync(
    path.join(OUT, "events.jsonl"),
    JSON.stringify({ n, receivedAt, contentType, bytes: body.length, ...ev }) + "\n",
  );

  if (FORWARD && ev.kind !== "heartbeat") {
    try {
      const r = await fetch(FORWARD, {
        method: "POST",
        headers: contentType ? { "Content-Type": contentType } : {},
        body: new Uint8Array(body),
      });
      console.log(`      -> forwarded: ${r.status} ${(await r.text()).slice(0, 200)}`);
    } catch (e) {
      console.log(`      -> forward FAILED: ${e instanceof Error ? e.message : e}`);
    }
  }
};

// ---------------------------------------------------------------- PUSH mode

const startPushServer = () => {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      // Answer the device first: it waits on us and retries on a slow response.
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      const headerBlock =
        `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n` +
        Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n") +
        `\r\nx-remote: ${req.socket.remoteAddress}\r\n`;
      void handleEvent(Buffer.concat(chunks), req.headers["content-type"] ?? null, headerBlock);
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    const ips = Object.values(networkInterfaces())
      .flat()
      .filter((i) => i && i.family === "IPv4" && !i.internal)
      .map((i) => i!.address);
    console.log(`PUSH mode: listening on port ${PORT}. Saving to ${OUT}`);
    console.log(`Point HTTP Listening at one of: ${ips.join(", ")}  port ${PORT}  URL /hik`);
  });
};

// ---------------------------------------------------------------- PULL mode (alertStream)

const get = (host: string, uri: string, headers: Record<string, string> = {}) =>
  rawRequest(host, "GET", uri, headers, undefined, 0);
const drain = readAll;

/** Opens the authenticated stream, trying JSON format first. */
const openStream = async (host: string, user: string, pass: string) => {
  for (const uri of ["/ISAPI/Event/notification/alertStream?format=json", "/ISAPI/Event/notification/alertStream"]) {
    const first = await get(host, uri);
    if (first.statusCode !== 401) {
      if (first.statusCode === 200) return { res: first, uri };
      await drain(first);
      continue;
    }
    const challenge = String(first.headers["www-authenticate"] ?? "");
    await drain(first);
    const res = await get(host, uri, { Authorization: digestHeader(challenge, "GET", uri, user, pass) });
    if (res.statusCode === 200) return { res, uri };
    const text = await drain(res);
    if (res.statusCode === 401) throw new Error("Wrong username or password (or account locked).");
    console.log(`  ${uri} -> ${res.statusCode}: ${text.slice(0, 200)}`);
  }
  throw new Error("The terminal refused alertStream in both formats.");
};

/** Splits a multipart/mixed stream into parts as they arrive. */
const consumeStream = (res: IncomingMessage, onPart: (body: Buffer, headers: string) => void) => {
  const boundary = String(res.headers["content-type"] ?? "").match(/boundary="?([^";]+)"?/i)?.[1] ?? "boundary";
  const delim = Buffer.from(`--${boundary}`);
  let buf: Buffer = Buffer.alloc(0);
  let part: { headers: string; length: number | null } | null = null;

  res.on("data", (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (!part) {
        const at = buf.indexOf(delim);
        if (at === -1) break;
        const headerEnd = buf.indexOf("\r\n\r\n", at);
        if (headerEnd === -1) break;
        const headers = buf.subarray(at + delim.length, headerEnd).toString("utf8").trim();
        const len = headers.match(/content-length:\s*(\d+)/i)?.[1];
        part = { headers, length: len ? Number(len) : null };
        buf = buf.subarray(headerEnd + 4);
      }
      if (part.length !== null) {
        if (buf.length < part.length) break;
        onPart(buf.subarray(0, part.length), part.headers);
        buf = buf.subarray(part.length);
        part = null;
        continue;
      }
      // No Content-Length: the part ends at the next delimiter, or as soon as it parses.
      const next = buf.indexOf(delim);
      if (next !== -1) {
        onPart(buf.subarray(0, next), part.headers);
        buf = buf.subarray(next);
        part = null;
        continue;
      }
      const text = buf.toString("utf8").trim();
      const complete =
        (text.startsWith("{") && (() => { try { JSON.parse(text); return true; } catch { return false; } })()) ||
        (text.startsWith("<") && /<\/EventNotificationAlert>\s*$/.test(text));
      if (!complete) break;
      onPart(buf, part.headers);
      buf = Buffer.alloc(0);
      part = null;
    }
  });
};

const startPull = async (host: string) => {
  const user = process.env.HIK_USER ?? "admin";
  const pass = process.env.HIK_PASSWORD ?? (await promptHidden(`Password for ${user}@${host}: `));
  console.log(`PULL mode: connecting to ${host} alertStream. Saving to ${OUT}`);

  for (let attempt = 0; ; attempt++) {
    try {
      const { res, uri } = await openStream(host, user, pass);
      console.log(`Connected (${uri}). Waiting for events — scan a finger.`);
      attempt = 0;

      await new Promise<void>((resolve) => {
        // Heartbeats arrive regularly; silence this long means the link is dead.
        let watchdog = setTimeout(() => res.destroy(), 120_000);
        res.on("data", () => {
          clearTimeout(watchdog);
          watchdog = setTimeout(() => res.destroy(), 120_000);
        });
        consumeStream(res, (body, headers) => {
          const contentType = headers.match(/content-type:\s*([^\r\n]+)/i)?.[1] ?? null;
          void handleEvent(body, contentType, `STREAM ${host}${uri}\r\n${headers}\r\n`);
        });
        res.on("close", () => {
          clearTimeout(watchdog);
          resolve();
        });
        res.on("error", () => {});
      });
      console.log("Stream closed. Reconnecting…");
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      console.log(`Connection failed: ${message}`);
      if (message.startsWith("Wrong username")) process.exit(1);
    }
    await new Promise((r) => setTimeout(r, Math.min(30_000, 2_000 * 2 ** Math.min(attempt, 4))));
  }
};

// ---------------------------------------------------------------- start

if (FORWARD) console.log(`Forwarding events to ${FORWARD.replace(/token=[^&]+/, "token=***")}`);
if (STREAM_HOST) void startPull(STREAM_HOST);
else startPushServer();
