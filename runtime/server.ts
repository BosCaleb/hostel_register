// Local stand-in for Floot's hosting: serves the built SPA, routes
// /_api/<path> to endpoints/<path>_<METHOD>.ts `handle(request)`, and hosts
// the realtime WebSocket that `@floot/realtime` (runtime/flootRealtime.ts) feeds.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebSocketServer } from "ws";
import { WS_PATH, handleConnection, requestContext } from "@floot/realtime";

const ROOT = path.resolve(import.meta.dirname, "..");
const ENDPOINTS = path.join(ROOT, "endpoints");
const DIST = path.join(ROOT, "dist");
const PORT = Number(process.env.PORT ?? 3000);

if (!process.env.FLOOT_DATABASE_URL) {
  console.warn("FLOOT_DATABASE_URL is not set; every endpoint that touches the database will fail.");
}

type Handler = (request: Request) => Promise<Response> | Response;
const handlerCache = new Map<string, Handler | null>();

async function loadHandler(route: string, method: string): Promise<Handler | null> {
  const key = `${route}_${method}`;
  if (handlerCache.has(key)) return handlerCache.get(key)!;
  // Only plain path segments, so a crafted URL can't reach outside endpoints/.
  if (!/^[A-Za-z0-9_\-]+(\/[A-Za-z0-9_\-]+)*$/.test(route)) return null;
  const file = path.join(ENDPOINTS, `${key}.ts`);
  const handler = existsSync(file) ? ((await import(pathToFileURL(file).href)).handle as Handler) : null;
  handlerCache.set(key, handler);
  return handler;
}

const app = new Hono();

app.all("/_api/*", async (c) => {
  const route = c.req.path.slice("/_api/".length).replace(/\/$/, "");
  const handler = await loadHandler(route, c.req.method.toUpperCase());
  if (!handler) return c.json({ error: `No endpoint for ${c.req.method} ${c.req.path}` }, 404);
  try {
    return await requestContext.run(c.req.raw, () => handler(c.req.raw));
  } catch (error) {
    console.error(`${c.req.method} ${c.req.path} threw`, error);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// Floot-hosted assets (e.g. the StatEdge icon) are not part of the export.
app.get("/_cdn/*", (c) => c.notFound());

if (existsSync(DIST)) {
  const indexHtml = readFileSync(path.join(DIST, "index.html"), "utf8");
  app.use("/*", serveStatic({ root: path.relative(process.cwd(), DIST) || "." }));
  app.get("*", (c) => c.html(indexHtml)); // SPA fallback for client-side routes
} else {
  app.get("/", (c) => c.text("API server running. No dist/ build found; use `npm run dev` and open :5173."));
}

const server = serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`Hostel Register listening on http://localhost:${info.port}`);
});

const wss = new WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => {
  if (new URL(req.url ?? "", "http://local").pathname !== WS_PATH) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => handleConnection(ws, req));
});
