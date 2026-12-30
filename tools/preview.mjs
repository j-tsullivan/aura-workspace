#!/usr/bin/env node
// Local preview under /aura-workspace/, the same subpath GitHub Pages uses. Rebuilds as content changes.
//   node tools/preview.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, sep } from "node:path";
import { build } from "./build.mjs";

const BASE = "/aura-workspace/";
const port = Number(process.argv[2] ?? 4173);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".txt": "text/plain; charset=utf-8" };

let { out } = build();
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path === "/" || path + "/" === BASE) return void res.writeHead(302, { location: BASE }).end();
    const name = path.startsWith(BASE) ? path.slice(BASE.length) || "index.html" : "";
    const full = join(out, name);
    if (!name || !full.startsWith(out + sep)) throw new Error("outside the site");
    if (name === "index.html" || name === "data.json") for (const p of build().problems) console.log(`Warning: ${p}`);
    const body = await readFile(full);
    res.writeHead(200, { "content-type": TYPES[extname(full)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
  } catch { res.writeHead(404).end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log(`Preview: http://localhost:${port}${BASE}  (Ctrl+C to stop)`));
