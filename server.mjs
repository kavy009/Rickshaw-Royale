// Portable Node adapter. The hosted version uses the same handler on Workers with D1.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { connect } from "./tests/local-db.mjs";
import { handle } from "./app/api/race/server.mjs";
const db = connect(process.env.DB_FILE || "royale.sqlite");
const types = {
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
createServer(async (req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    });
    res.end(body);
  };
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (req.method === "POST" && path === "/api/race") {
      if (!req.headers["content-type"]?.startsWith("application/json"))
        return send(415, "text/plain", "Expected JSON");
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 9000) return send(413, "text/plain", "Too large");
      }
      return send(
        200,
        "application/json",
        JSON.stringify(await handle(db, JSON.parse(raw), Date.now())),
      );
    }
    if (path === "/")
      return send(
        200,
        "text/html; charset=utf-8",
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Rickshaw Royale</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/globals.css"><main id="game"><b class="load">RICKSHAW ROYALE</b></main><script type="module" src="/game.mjs"></script></html>',
      );
    if (!/^\/[\w.-]+$/.test(path) || !types[extname(path)])
      return send(404, "text/plain", "Missing");
    send(
      200,
      types[extname(path)],
      await readFile(
        path === "/globals.css" ? "app/globals.css" : "public" + path,
      ),
    );
  } catch {
    send(400, "text/plain", "Request failed");
  }
}).listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "127.0.0.1",
  () =>
    console.log("Rickshaw Royale ready on port " + (process.env.PORT || 3000)),
);
