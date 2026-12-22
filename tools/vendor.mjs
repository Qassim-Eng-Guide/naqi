// Copies the libraries the app ships with, so that nothing loads from another site.
// Run after `npm install` when a version changes: npm run vendor
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { transform } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const from = (p) => path.join(root, "node_modules", p), to = (p) => path.join(root, "vendor", p);
fs.rmSync(to(""), { recursive: true, force: true });
fs.mkdirSync(to("pdfjs"), { recursive: true });

// pdf.js skips /ActualText, where Chrome and Google Docs keep the letters of Arabic
// ligatures. This passes it on with the marked-content operator.
let worker = fs.readFileSync(from("pdfjs-dist/legacy/build/pdf.worker.mjs"), "utf8");
const before = 'args = [args[0].name, args[1] instanceof Dict ? args[1].get("MCID") : null];';
if (worker.split(before).length !== 2) throw new Error("pdf.js changed: update the ActualText patch in tools/vendor.mjs");
worker = worker.replace(before, `{
              const props = args[1] instanceof Name ? resources?.get("Properties")?.get?.(args[1].name) : args[1];
              const actual = props instanceof Dict ? props.get("ActualText") : null;
              args = [args[0].name, props instanceof Dict ? props.get("MCID") : null, typeof actual === "string" ? stringToPDFString(actual) : null];
            }`);
// Files of a thousand bytes that keep pdf.js busy for ever or fill the memory. Its next version
// closes two of these doors (its issues 22630 and 2099432); here all of them are closed.
const guard = (old, now, times = 1) => {
  if (worker.split(old).length !== times + 1) throw new Error(`pdf.js changed: update the guards in tools/vendor.mjs (${old.slice(0, 40)})`);
  worker = worker.replaceAll(old, now);
};
guard("for (let j = start; j <= code; j++) {", "for (let j = Math.max(0, start), last = Math.min(code, 65535); j <= last; j++) {", 2); // no font has more letters
guard("const reader = new MeshStreamReader(stream, decodeContext);", `if (![1, 2, 4, 8, 12, 16, 24, 32].includes(decodeContext.bitsPerCoordinate) || ![1, 2, 4, 8, 12, 16].includes(decodeContext.bitsPerComponent) || (this.shadingType !== ShadingType.LATTICE_FORM_MESH && ![2, 4, 8].includes(decodeContext.bitsPerFlag))) throw new FormatError("mesh without bits");
    const reader = new MeshStreamReader(stream, decodeContext);`);
// A picture above maxImageSize is left out without a word. Say so, or its page would pass for a blank one.
guard("      warn(msg);\n      return;\n    }\n    let optionalContent;", "      warn(msg);\n      operatorList.addOp(OPS.markPoint, [\"picture left out\"]);\n      return;\n    }\n    let optionalContent;");
guard("  get hasData() {\n    if (this.stream.end) {", "  get hasData() {\n    if ((this.seen = (this.seen || 0) + 1) > 2e6) return false;\n    if (this.stream.end) {");
guard("totalLength += chunk.byteLength;", "totalLength += chunk.byteLength;\n        if (totalLength > 6e8) {\n          await reader.cancel();\n          return { decompressed: new Uint8Array(0), compressed: bytes };\n        }");
guard("    let size = this.minBufferLength;\n    while (size < requested) {", "    if (requested > 6e8) throw new FormatError(\"stream without end\");\n    let size = this.minBufferLength;\n    while (size < requested) {");
// Phones that stay on iOS 16 or 17 lack two functions that pdf.js takes for granted.
const older = `Promise.withResolvers ??= function () { let resolve, reject; const promise = new this((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
ArrayBuffer.prototype.transferToFixedLength ??= function (n = this.byteLength) { const out = new Uint8Array(n); out.set(new Uint8Array(this, 0, Math.min(n, this.byteLength))); return out.buffer; };
`;
const small = async (code) => (await transform(code, { minify: true, format: "esm", target: "es2022", legalComments: "inline" })).code;
fs.writeFileSync(to("pdfjs/pdf.worker.mjs"), await small(older + worker));
fs.writeFileSync(to("pdfjs/pdf.mjs"), await small(older + fs.readFileSync(from("pdfjs-dist/legacy/build/pdf.mjs"), "utf8")));
for (const d of ["cmaps", "standard_fonts", "wasm"]) fs.cpSync(from(`pdfjs-dist/${d}`), to(`pdfjs/${d}`), { recursive: true, filter: (f) => !/quickjs/i.test(f) }); // no scripts run in files
fs.copyFileSync(from("pdfjs-dist/LICENSE"), to("pdfjs/LICENSE"));
fs.copyFileSync(from("fflate/esm/browser.js"), to("fflate.js"));
fs.copyFileSync(from("fflate/LICENSE"), to("fflate.LICENSE"));
fs.mkdirSync(to("tesseract"), { recursive: true });
// tesseract.js takes a model as data, then names it by that data instead of by its code.
const reader = fs.readFileSync(from("tesseract.js/dist/worker.min.js"), "utf8"), slip = '"string"==typeof t?t:t.data';
if (reader.split(slip).length !== 2) throw new Error("tesseract.js changed: update the model name patch in tools/vendor.mjs");
fs.writeFileSync(to("tesseract/worker.js"), reader.replace(slip, '"string"==typeof t?t:t.code'));
fs.copyFileSync(from("tesseract.js/dist/tesseract.esm.min.js"), to("tesseract/tesseract.js"));
fs.copyFileSync(from("tesseract.js/LICENSE.md"), to("tesseract/LICENSE.md"));
for (const core of ["tesseract-core-simd-lstm.wasm.js", "tesseract-core-lstm.wasm.js"]) fs.copyFileSync(from(`tesseract.js-core/${core}`), to(`tesseract/${core}`));
console.log("vendor ready");
