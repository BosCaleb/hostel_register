/**
 * Minimal ISAPI client for Hikvision terminals: HTTP Digest auth, JSON or XML
 * bodies, and a hidden password prompt. Shared by the hik-* tools.
 */
import { request as httpRequest, type IncomingMessage } from "node:http";
import { createHash, randomBytes } from "node:crypto";

const md5 = (s: string) => createHash("md5").update(s).digest("hex");

export const digestHeader = (challenge: string, method: string, uri: string, user: string, pass: string) => {
  const field = (k: string) => challenge.match(new RegExp(`${k}="?([^",]*)"?`, "i"))?.[1] ?? "";
  const realm = field("realm");
  const nonce = field("nonce");
  const opaque = field("opaque");
  const qop = field("qop") ? "auth" : "";
  const nc = "00000001";
  const cnonce = randomBytes(8).toString("hex");
  const ha1 = md5(`${user}:${realm}:${pass}`);
  const ha2 = md5(`${method}:${uri}`);
  const response = qop ? md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : md5(`${ha1}:${nonce}:${ha2}`);
  return (
    `Digest username="${user}", realm="${realm}", nonce="${nonce}", uri="${uri}", response="${response}"` +
    (qop ? `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"` : "") +
    (opaque ? `, opaque="${opaque}"` : "")
  );
};

/** One raw HTTP request; resolves with the response stream (not yet read). */
export const rawRequest = (
  host: string,
  method: string,
  uri: string,
  headers: Record<string, string> = {},
  body?: string,
  /** Idle timeout; 0 disables it (needed for the long-lived alertStream). */
  timeoutMs = 15_000,
) =>
  new Promise<IncomingMessage>((resolve, reject) => {
    const [hostname, port] = host.split(":");
    const req = httpRequest(
      {
        host: hostname,
        port: Number(port ?? 80),
        path: uri,
        method,
        headers: body !== undefined ? { ...headers, "Content-Length": String(Buffer.byteLength(body)) } : headers,
      },
      resolve,
    );
    req.on("error", reject);
    if (timeoutMs > 0) req.setTimeout(timeoutMs, () => req.destroy(new Error(`Timed out: ${method} ${uri}`)));
    if (body !== undefined) req.write(body);
    req.end();
  });

export const readAll = (res: IncomingMessage) =>
  new Promise<string>((resolve) => {
    let s = "";
    res.setEncoding("utf8");
    res.on("data", (c) => (s += c));
    res.on("end", () => resolve(s));
  });

export type Device = { host: string; user: string; pass: string };

/** A request with the Digest challenge/response handled. */
export const isapi = async (dev: Device, method: string, uri: string, body?: unknown) => {
  const payload = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
  const contentType =
    payload === undefined ? {} : { "Content-Type": payload.trimStart().startsWith("<") ? "application/xml" : "application/json" };

  const first = await rawRequest(dev.host, method, uri, contentType, payload);
  if (first.statusCode !== 401) return { status: first.statusCode ?? 0, text: await readAll(first) };

  const challenge = String(first.headers["www-authenticate"] ?? "");
  await readAll(first);
  const res = await rawRequest(
    dev.host,
    method,
    uri,
    { ...contentType, Authorization: digestHeader(challenge, method, uri, dev.user, dev.pass) },
    payload,
  );
  const text = await readAll(res);
  if (res.statusCode === 401) throw new Error("Wrong username or password (or account locked).");
  return { status: res.statusCode ?? 0, text };
};

export const promptHidden = (question: string) =>
  new Promise<string>((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    if (!stdin.isTTY) {
      stdin.once("data", (d) => resolve(String(d).trim()));
      return;
    }
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chars: string) => {
      for (const c of chars) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });

/** Device from --device / HIK_DEVICE, user from HIK_USER, password from HIK_PASSWORD or a prompt. */
export const deviceFromEnv = async (hostArg?: string): Promise<Device> => {
  const host = hostArg ?? process.env.HIK_DEVICE ?? "192.168.0.64";
  const user = process.env.HIK_USER ?? "admin";
  const pass = process.env.HIK_PASSWORD ?? (await promptHidden(`Password for ${user}@${host}: `));
  return { host, user, pass };
};
