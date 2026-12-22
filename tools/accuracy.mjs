// Letter and number errors against known texts: node tools/accuracy.mjs folder
// The folder holds pairs such as page.pdf and page.txt, or photo.jpg and photo.txt.
import fs from "fs";
import path from "path";
import { env as make } from "../src/env-node.js";
import { readFile, toMarkdown } from "../src/index.js";
import { fixLookalikes, latinDigits, stripMarks, unshape } from "../src/text/arabic.js";

const folder = process.argv[2], env = make();
if (!folder) { console.error("node tools/accuracy.mjs folder"); process.exit(2); }

/** Vowel marks, Markdown signs and the style of digits do not count. */
const plain = (s) => latinDigits(fixLookalikes(stripMarks(unshape(s)))).replace(/^#+ /gm, "").replace(/^\|(?:-\|)+$/gm, "").replace(/<br>/g, " ").replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[|✓•]/g, " ").replace(/\s+/g, " ").trim();
const numbers = (s) => plain(s).match(/\d[\d.,/]*\d|\d/g) || [];

function distance(a, b) {
  let before = Int32Array.from({ length: b.length + 1 }, (_, i) => i), now = new Int32Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    now[0] = i;
    for (let j = 1; j <= b.length; j++) now[j] = Math.min(before[j] + 1, now[j - 1] + 1, before[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [before, now] = [now, before];
  }
  return before[b.length];
}

let wrong = 0, all = 0, hit = 0, asked = 0;
for (const name of fs.readdirSync(folder).sort()) {
  const known = path.join(folder, `${name.replace(/\.[^.]+$/, "")}.txt`);
  if (name.endsWith(".txt") || !fs.existsSync(known)) continue;
  const truth = fs.readFileSync(known, "utf8"), doc = await readFile(new Uint8Array(fs.readFileSync(path.join(folder, name))), name, env), text = toMarkdown(doc, { marks: false });
  const a = plain(truth), errors = distance(a, plain(text)), pool = numbers(text), wanted = numbers(truth);
  let found = 0;
  for (const n of wanted) { const i = pool.indexOf(n); if (i >= 0) { found++; pool.splice(i, 1); } }
  wrong += errors; all += a.length; hit += found; asked += wanted.length;
  console.log(`${((100 * errors) / a.length).toFixed(2)}% letters  ${found}/${wanted.length} numbers  ${name}`);
}
console.log(`\n${((100 * wrong) / Math.max(1, all)).toFixed(2)}% of letters wrong, ${hit} of ${asked} numbers right`);
await env.reader.close();
process.exit(0);
