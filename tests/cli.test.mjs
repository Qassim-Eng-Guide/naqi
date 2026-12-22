import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/naqi.mjs", import.meta.url)), files = fileURLToPath(new URL("files/", import.meta.url));
const run = (...args) => execFileSync(process.execPath, [bin, ...args, "--no-cache"], { encoding: "utf8" });

test("prints a file as Markdown", () => assert.match(run(`${files}grades.xlsx`), /\|الشعبة\|الرقم\|/));
test("answers a question", () => assert.match(run("ask", `${files}policy.pdf`, "كم مهلة الإشعار؟", "-b", "400"), /60 يومًا/));
test("fails clearly", () => { const r = spawnSync(process.execPath, [bin, "nothing.pdf"], { encoding: "utf8" }); assert.equal(r.status, 1); assert.equal(r.stderr, "nothing.pdf: cannot be opened\n"); });

const temporary = (work) => { const folder = fs.mkdtempSync(path.join(os.tmpdir(), "naqi-")); try { return work(folder); } finally { fs.rmSync(folder, { recursive: true }); } };
test("two files of one name keep a text each", () => temporary((folder) => { run(`${files}grades.xls`, `${files}grades.xlsx`, "-d", folder); assert.deepEqual(fs.readdirSync(folder).sort(), ["grades.md", "grades.xlsx.md"]); }));
test("files made to keep the reader busy for ever do not", () => temporary((folder) => {
  const pdf = (name, resources, content, ...rest) => {
    const at = path.join(folder, name), objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", `<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]/Resources<<${resources}>>/Contents 4 0 R>>`, `<</Length ${content.length}>>stream\n${content}\nendstream`, ...rest];
    fs.writeFileSync(at, `%PDF-1.7\n${objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join("")}trailer <</Root 1 0 R>>\n%%EOF`);
    return at;
  };
  const wide = (name, direction, widths) => pdf(name, "/Font<</F 5 0 R>>", "BT /F 12 Tf 72 200 Td <0001> Tj ET", `<</Type/Font/Subtype/Type0/BaseFont/Any/Encoding/Identity-${direction}/DescendantFonts[6 0 R]>>`, `<</Type/Font/Subtype/CIDFontType2/BaseFont/Any/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>${widths}/FontDescriptor 7 0 R>>`, "<</Type/FontDescriptor/FontName/Any/Flags 4/FontBBox[0 -200 1000 900]/ItalicAngle 0/Ascent 800/Descent -200/CapHeight 700/StemV 80>>");
  const traps = [
    wide("a.pdf", "H", "/W[0 9007199254740990 500]"), wide("b.pdf", "H", "/W[9007199254740992 9007199254740992 500]"), wide("c.pdf", "V", "/W2[9007199254740992 9007199254740992 -1000 500 880]"),
    pdf("d.pdf", "/Font<</F 5 0 R>>/Shading<</S 6 0 R>>", "/S sh BT /F 12 Tf 72 200 Td (after the mesh) Tj ET", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>", "<</ShadingType 4/ColorSpace/DeviceGray/BitsPerFlag 0/BitsPerCoordinate 0/BitsPerComponent 0/Decode[0 1 0 1 0 1]/Length 8>>stream\n00000000\nendstream"),
  ];
  const text = execFileSync(process.execPath, [bin, ...traps, `${files}grades.xlsx`, "--no-cache"], { encoding: "utf8", timeout: 60_000 });
  assert.match(text, /after the mesh/);
  assert.match(text, /\|الشعبة\|/);
}));

test("serves assistants, and only from the shared folder", () => {
  const ask = [
    { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, { method: "notifications/initialized" }, { id: 2, method: "tools/list" },
    { id: 3, method: "tools/call", params: { name: "search_file", arguments: { paths: ["policy.pdf"], question: "كم نسبة التحمل في التأمين؟", budget: 500 } } },
    { id: 4, method: "tools/call", params: { name: "read_file", arguments: { path: bin } } },
    { id: 5, method: "tools/call", params: { name: "read_file", arguments: { path: "../../package.json" } } },
    { id: 6, method: "nothing" },
  ].map((m) => JSON.stringify({ jsonrpc: "2.0", ...m })).join("\n");
  const out = new Map(execFileSync(process.execPath, [bin, "mcp", files], { input: `${ask}\n`, encoding: "utf8" }).trim().split("\n").map((l) => { const m = JSON.parse(l); return [m.id, m]; }));
  assert.equal(out.get(1).result.serverInfo.name, "naqi");
  assert.ok(out.get(2).result.tools.length >= 5);
  assert.match(out.get(3).result.content[0].text, /20%/);
  assert.ok(out.get(4).result.isError && out.get(5).result.isError);
  assert.equal(out.get(6).error.code, -32601);
});

test("speaks the protocol without a handshake too", () => {
  const meta = (version) => ({ _meta: { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientCapabilities": {} } });
  temporary((folder) => {
    fs.copyFileSync(`${files}grades.xlsx`, path.join(folder, "grades.xlsx"));
    fs.writeFileSync(path.join(folder, ".env"), "KEY=secret");
    fs.writeFileSync(path.join(folder, "server.key"), "secret");
    const ask = [
      { id: 1, method: "server/discover", params: meta("2026-07-28") }, { id: 2, method: "tools/list", params: meta("2026-07-28") }, { id: 3, method: "tools/list", params: meta("2031-01-01") },
      { id: 4, method: "tools/call", params: { name: "read_file", arguments: { path: "grades.xlsx" }, ...meta("2026-07-28") } },
      { id: 5, method: "tools/call", params: { name: "read_file", arguments: { path: ".env" }, ...meta("2026-07-28") } },
      { id: 6, method: "tools/call", params: { name: "read_file", arguments: { path: "server.key" }, ...meta("2026-07-28") } },
      { id: 7, method: "tools/call", params: { name: "list_files", arguments: {}, ...meta("2026-07-28") } },
    ].map((m) => JSON.stringify({ jsonrpc: "2.0", ...m })).join("\n");
    const out = new Map(execFileSync(process.execPath, [bin, "mcp", folder], { input: `${ask}\n`, encoding: "utf8" }).trim().split("\n").map((l) => { const m = JSON.parse(l); return [m.id, m]; }));
    assert.deepEqual(out.get(1).result.supportedVersions, ["2026-07-28"]);
    assert.equal(out.get(2).result.resultType, "complete");
    assert.ok(out.get(2).result.ttlMs > 0);
    assert.equal(out.get(3).error.code, -32022);
    assert.match(out.get(4).result.content[0].text, /\|الشعبة\|/);
    for (const id of [5, 6]) { assert.ok(out.get(id).result.isError); assert.ok(!JSON.stringify(out.get(id)).includes("secret")); }
    assert.equal(out.get(7).result.content[0].text.split("\n").length, 1);
  });
});
