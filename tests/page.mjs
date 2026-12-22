// The page in a real browser: node tests/page.mjs chromium|firefox|webkit
// Reads files of every kind, asks a question, and makes sure that nothing leaves the device
// and that words inside a file never run as code. CHROME=/path uses a browser that is installed already.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as playwright from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url)), engine = process.argv[2] || "chromium";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".wasm": "application/wasm", ".woff2": "font/woff2" };
const server = http.createServer((request, answer) => {
  const file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname).replace(/^\/naqi\//, "").replace(/^$/, "index.html"));
  if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return answer.writeHead(404).end();
  answer.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }).end(fs.readFileSync(file));
}).listen(0, "127.0.0.1");
await new Promise((ready) => server.once("listening", ready));
const home = `http://127.0.0.1:${server.address().port}/`;

const browser = await playwright[engine].launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "ar" }), page = await context.newPage();
const errors = [], away = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("dialog", (d) => { errors.push(`dialog ${d.message()}`); d.dismiss(); });
context.on("request", (r) => { if (!r.url().startsWith(home) && !/^(?:blob|data):/.test(r.url())) away.push(r.url()); if (r.method() !== "GET") away.push(`${r.method()} ${r.url()}`); });

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "naqi-")), sample = (name) => path.join(root, "tests", "files", name);
const tricky = path.join(folder, "note.html");
fs.writeFileSync(tricky, '<p>bonus <b>&lt;img src=x onerror=alert(1)&gt;</b></p><img src="http://evil.example/x.png" onerror="alert(2)"><script>alert(3)</script><svg onload=alert(4)></svg>');
const files = [...["exam.docx", "exam.doc", "slides.pptx", "slides.ppt", "grades.xlsx", "grades.xls", "exam.odt", "policy.pdf", "scan.pdf"].map(sample), tricky];
try {
  await page.goto(`${home}naqi/`);
  await page.waitForSelector("#list li");
  const began = Date.now();
  await page.setInputFiles("#files", files);
  await page.waitForFunction((n) => { const all = [...document.querySelectorAll("#list li")]; return all.length === n && all.every((li) => !li.querySelector("progress") && /توكن/.test(li.textContent)); }, files.length, { timeout: 180_000 });
  console.log(`${engine} ${browser.version()}: ${files.length} files in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  await page.fill("#question", "كم بدل السفر خارج المملكة؟");
  await page.click("#form button");
  await page.waitForFunction(() => /900/.test(document.querySelector("#hits").innerText));
  await page.click("#tab-text");
  const text = await page.evaluate(() => [...document.querySelectorAll("#pages")].map((e) => e.textContent).join("\n"));
  for (const part of ["ما وحدة قياس الضغط", "كشف درجات", "دليل سياسات شركة المثال", "bonus <img src=x onerror=alert(1)>"]) assert.ok(text.includes(part), `missing: ${part}`);
  assert.equal(await page.evaluate(() => document.querySelectorAll("#pages script, #pages svg, #pages [onerror], #hits [onerror], #list [onerror]").length), 0, "markup from a file reached the page");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, "the page scrolls sideways");
  assert.deepEqual(errors, []);
  assert.deepEqual(away, [], "something left the device");
  console.log("ok");
} finally {
  await browser.close();
  server.close();
  fs.rmSync(folder, { recursive: true });
}
