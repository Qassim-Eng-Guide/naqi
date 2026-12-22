// Makes a copy of the page for hosts that serve only common file types, such as a claude.ai
// artifact: the letter models, fonts and character maps go inside scripts. node tools/pack.mjs FOLDER
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = fileURLToPath(new URL("..", import.meta.url)), out = path.resolve(process.argv[2] || "hosted");
if (fs.existsSync(out)) { console.error(`${out} exists already`); process.exit(1); }
const node = new Set(["env-node.js", "desk.js", "open.js", "open-worker.js", "shelf.js", "mcp.js"]);
for (const p of ["web", "src", "vendor", "LICENSE"]) fs.cpSync(path.join(root, p), path.join(out, p), { recursive: true, filter: (f) => !node.has(path.basename(f)) });
fs.writeFileSync(path.join(out, "index.html"), fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, "")); // the host sets its own

for (const [folder, type] of [["models", ".traineddata"], ["vendor/pdfjs/cmaps", ".bcmap"], ["vendor/pdfjs/standard_fonts", ".pfb"]]) {
  const from = path.join(root, folder), to = path.join(out, folder), files = {};
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from).filter((f) => f.endsWith(type)).sort()) {
    files[f] = fs.readFileSync(path.join(from, f)).toString("base64");
    fs.rmSync(path.join(to, f), { force: true });
  }
  fs.writeFileSync(path.join(to, "pack.js"), `export default ${JSON.stringify(files)};\n`);
}
for (const f of fs.readdirSync(out, { recursive: true })) if (/(^|[\\/])(LICENSE[^.]*|[^.]*\.LICENSE)$/.test(f)) fs.renameSync(path.join(out, f), path.join(out, `${f}.txt`));
console.log(`${fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length} files in ${out}`);
