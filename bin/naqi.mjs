#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { parseArgs } from "util";

const HELP = `naqi: clean text for AI assistants from your files, on your own machine

  naqi file.pdf                     print the text as Markdown
  naqi *.docx -d texts              write one .md for each file into a folder
  naqi ask file.pdf "كم المدة؟"      print only the passages that answer a question
  naqi mcp ~/Documents              let Claude and other assistants read this folder (MCP)

  -o, --out FILE      write to a file            -d, --dir FOLDER   one file each
  -p, --pages 1-20,35                            -b, --budget N     tokens for "ask" (2500)
      --ocr auto|always|never                        --password TEXT
      --no-marks      without page numbers           --no-tashkeel  without vowel marks
      --prompt        "ask": add instructions for the assistant
      --no-cache      read again                     --json         blocks instead of text`;

const { values, positionals } = (() => {
  try {
    return parseArgs({ allowPositionals: true, allowNegative: true, options: { out: { type: "string", short: "o" }, dir: { type: "string", short: "d" }, pages: { type: "string", short: "p" }, budget: { type: "string", short: "b", default: "2500" }, ocr: { type: "string", default: "auto" }, password: { type: "string" }, marks: { type: "boolean", default: true }, tashkeel: { type: "boolean", default: true }, cache: { type: "boolean", default: true }, prompt: { type: "boolean", default: false }, json: { type: "boolean", default: false }, help: { type: "boolean", short: "h", default: false }, version: { type: "boolean", short: "v", default: false } } });
  } catch (error) { console.error(error.message); process.exit(2); }
})();

if (values.version) { console.log(JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version); process.exit(0); }
if (values.help || !positionals.length) { console.log(HELP); process.exit(values.help ? 0 : 2); }

if (positionals[0] === "mcp") {
  const roots = positionals.slice(1);
  if (!roots.length) { console.error("name the folders to share, such as: naqi mcp ~/Documents"); process.exit(2); }
  const { serve } = await import("../src/mcp.js");
  try { await serve(roots); } catch (error) { console.error(error.message); process.exit(1); }
  process.exit(0);
}

const { warnings, pageList } = await import("../src/shelf.js");
const reader = (await import("../src/desk.js")).desk();
const { toMarkdown } = await import("../src/document.js");
const show = process.stderr.isTTY;
const options = { ocr: values.ocr, password: values.password, cache: values.cache, pages: pageList(values.pages) };
process.stdout.on("error", () => process.exit(0)); // the next program in the pipe stopped reading
const write = (text) => (values.out ? fs.writeFileSync(values.out, text) : new Promise((next) => process.stdout.write(text, next)));
/** Windows leaves *.pdf to the program. */
const expand = (name) => {
  if (!/[*?]/.test(name) || fs.existsSync(name)) return [name];
  const folder = path.dirname(name), like = new RegExp(`^${path.basename(name).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "i");
  let found = [];
  try { found = fs.readdirSync(folder).filter((f) => like.test(f)).sort().map((f) => path.join(folder, f)); } catch { /* no such folder */ }
  return found.length ? found : [name];
};
const asking = positionals[0] === "ask";
const files = (asking ? positionals.slice(1, -1) : positionals).flatMap(expand);
let failed = false;
const docs = [];
for (const file of files) {
  try {
    const doc = await reader.read({ file, options }, (n, total) => { if (show) process.stderr.write(`\r${path.basename(file)}: ${n}/${total}\u001b[K`); });
    if (show) process.stderr.write("\r\u001b[K");
    for (const w of warnings(doc)) console.error(`${doc.name}: ${w}`);
    docs.push(doc);
  } catch (error) { if (show) process.stderr.write("\r\u001b[K"); console.error(`${path.basename(file)}: ${error.message}`); failed = true; }
}
if (asking && docs.length) {
  const { passages, buildIndex, pick, promptFor } = await import("../src/search.js"), question = positionals[positionals.length - 1];
  const got = pick(buildIndex(passages(docs)), question, { budget: +values.budget, names: docs.length > 1 ? docs.map((d) => d.name) : [""] });
  if (!got.passages.length) { console.error("no passage matches these words"); failed = true; } else await write(`${values.prompt ? promptFor(question, got.text, { name: docs.length === 1 ? docs[0].name : "" }) : got.text}\n`);
} else if (docs.length) {
  const text = (doc) => (values.json ? `${JSON.stringify(doc, null, 1)}\n` : toMarkdown(doc, { marks: values.marks, tashkeel: values.tashkeel }));
  if (values.dir) {
    fs.mkdirSync(values.dir, { recursive: true });
    const taken = new Set(); // grades.xls and grades.xlsx must not share grades.md
    for (const d of docs) {
      const end = values.json ? "json" : "md", short = d.name.replace(/\.[^.]+$/, "");
      let name = `${short}.${end}`;
      for (let n = 1; taken.has(name.toLowerCase()); n++) name = `${d.name}${n > 1 ? ` ${n}` : ""}.${end}`;
      taken.add(name.toLowerCase());
      fs.writeFileSync(path.join(values.dir, name), text(d));
    }
  }
  else await write(docs.map((d) => (docs.length > 1 && !values.json ? `# ${d.name}\n\n` : "") + text(d)).join("\n"));
}
await reader.close();
process.exit(failed ? 1 : 0);
