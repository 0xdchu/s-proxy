// Serves dist/ with the Tauri CSP and the fake backend injected, so UI checks run against the
// PRODUCTION bundle under the SAME Content-Security-Policy as the real app.  node dev/serve.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL("..", import.meta.url)), "dist");
const port = Number(process.argv[2] || 4173);
const mock = await readFile(new URL("./mock-tauri.js", import.meta.url));
const conf = JSON.parse(await readFile(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const csp = Object.entries(conf.app.security.csp).map(([k, v]) => `${k} ${v}`).join("; ");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/__mock.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(mock); }
  const rel = url.pathname === "/" ? "/index.html" : normalize(url.pathname).replace(/^(\.\.[/\\])+/, "");
  try {
    let body = await readFile(join(root, rel));
    if (rel === "/index.html") {
      body = Buffer.from(String(body).replace("<head>", `<head>\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<script src="/__mock.js"></script>`));
    }
    res.writeHead(200, { "content-type": types[extname(rel)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
}).listen(port, () => console.log(`dist + mock + Tauri CSP on http://localhost:${port}  (CSP: ${csp})`));
