// What was read before, so that a long scan is read only once. The texts stay in the user's
// home folder, closed to other accounts, and go after a month. Files with a password are never kept.

import fs from "fs";
import os from "os";
import path from "path";
import { createHash } from "crypto";

const VERSION = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const home = process.env.NAQI_CACHE || path.join(os.homedir(), ".cache", "naqi"), shelf = path.join(home, VERSION), MONTH = 30 * 24 * 3600 * 1000;

const place = (bytes, file, { ocr = "auto", pages } = {}) => path.join(shelf, `${createHash("sha256").update(bytes).update(JSON.stringify([ocr, pages || null, path.extname(file).toLowerCase()])).digest("hex")}.json`);

/** The text of a file as it was read before, or null. */
export function remembered(file, options, bytes) {
  try {
    const at = place(bytes || fs.readFileSync(file), file, options), doc = JSON.parse(fs.readFileSync(at, "utf8"));
    fs.utimesSync(at, new Date(), new Date());
    return { ...doc, name: path.basename(file) };
  } catch { return null; }
}

export function remember(file, options, bytes, doc) {
  try {
    fs.mkdirSync(shelf, { recursive: true, mode: 0o700 });
    fs.chmodSync(home, 0o700);
    const at = place(bytes, file, options), draft = `${at}.${process.pid}`;
    fs.writeFileSync(draft, JSON.stringify(doc), { mode: 0o600 });
    fs.renameSync(draft, at); // whole or not at all, even with two programs reading the same file
    tidy();
  } catch { /* a read-only home folder is fine */ }
}

let tidied = false;
function tidy() {
  if (tidied) return;
  tidied = true;
  for (const version of fs.readdirSync(home)) for (const name of fs.readdirSync(path.join(home, version))) {
    const at = path.join(home, version, name);
    if (/^[0-9a-f]{64}\.json(?:\.\d+)?$/.test(name) && Date.now() - fs.statSync(at).mtimeMs > MONTH) fs.unlinkSync(at);
  }
}

/** "1-20, 35" as page numbers. */
export function pageList(text) {
  if (text === undefined || text === null || text === "") return undefined;
  const out = new Set();
  for (const m of [text].flat().join(",").matchAll(/(\d+)(?:\s*[-–]\s*(\d+))?/g)) for (let n = +m[1], to = Math.min(+(m[2] || m[1]), n + 5000); n <= to; n++) out.add(n);
  return out.size ? [...out] : undefined;
}

/** What the reader should know before trusting the text. */
export function warnings(doc) {
  const list = (test) => doc.pages.filter(test).map((p) => p.number), out = [];
  const scanned = list((p) => p.source === "ocr"), lost = list((p) => p.source === "unreadable" || p.source === "picture");
  if (scanned.length) out.push(`read by OCR, so letters and numbers may be wrong: pages ${ranges(scanned)}`);
  if (lost.length) out.push(`no readable text: pages ${ranges(lost)}`);
  return out;
}
const ranges = (list) => { const out = []; for (const n of list) { const last = out[out.length - 1]; if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]); } return out.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(", "); };
