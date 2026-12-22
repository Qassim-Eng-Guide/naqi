// A small local server for the page: npm start
import { fileURLToPath } from "url";
import http from "http";
import fs from "fs";
import path from "path";
const root = path.resolve(fileURLToPath(new URL("..", import.meta.url))), port = +process.env.PORT || 8080;
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", woff2: "font/woff2", wasm: "application/wasm" };
http.createServer((request, response) => {
  let name = "/";
  try { name = decodeURIComponent(request.url.split("?")[0]); } catch { /* a broken address */ }
  const file = path.join(root, name), whole = file.endsWith(path.sep) ? `${file}index.html` : file;
  if (!whole.startsWith(root + path.sep) || !fs.existsSync(whole) || fs.statSync(whole).isDirectory()) { response.writeHead(404).end("not found"); return; }
  response.writeHead(200, { "content-type": TYPES[path.extname(whole).slice(1)] || "application/octet-stream" });
  fs.createReadStream(whole).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
