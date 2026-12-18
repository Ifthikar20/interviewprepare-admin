// Serves the app on this computer with the headers a host should send (README, "Hosting").
//
//   node scripts/serve.mjs                          http://localhost:5180, reading config.json
//   node scripts/serve.mjs --api http://localhost:8000 --port 5180
//
// --api replaces config.json's apiBase for this run only. It listens on 127.0.0.1 only.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { values } = parseArgs({ options: { port: { type: "string", default: "5180" }, api: { type: "string" } } });
const port = Number(values.port);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

async function apiBase() {
  if (values.api) return new URL(values.api).origin;
  return new URL(JSON.parse(await readFile(join(root, "config.json"), "utf8")).apiBase).origin;
}

/** The security headers for every answer: the page may only talk to the site's API. */
function headers(api) {
  return {
    "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' ${api}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "X-Frame-Options": "DENY",
  };
}

// Only these are served: the page, its config, its icon and src/.
function allowed(path) {
  return path === "index.html" || path === "config.json" || path === "favicon.svg" || (path.startsWith(`src${sep}`) && [".js", ".css"].includes(extname(path)));
}

const api = await apiBase();
const common = { ...headers(api), "Cache-Control": "no-store" };
const plain = { ...common, "Content-Type": "text/plain; charset=utf-8" };

const server = createServer(async (req, res) => {
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url, "http://localhost").pathname)).replace(/^[\\/]+/, "");
  } catch {
    res.writeHead(400, plain).end("Bad address");
    return;
  }
  if (path === "" || path === ".") path = "index.html";
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { ...plain, Allow: "GET, HEAD" }).end();
    return;
  }
  if (!allowed(path)) {
    res.writeHead(404, plain).end("Not found");
    return;
  }
  try {
    const body = path === "config.json" && values.api ? JSON.stringify({ apiBase: api }) : await readFile(join(root, path));
    res.writeHead(200, { ...common, "Content-Type": TYPES[extname(path)] || "application/octet-stream" });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, plain).end("Not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`JobPrepping admin on http://localhost:${port}, reading ${api}`);
});
