// Makes web/sample.json, the example shown before any file is chosen.
import { fileURLToPath } from "url";
import fs from "fs";
import { env as make } from "../src/env-node.js";
import { readFile } from "../src/index.js";
const root = fileURLToPath(new URL("..", import.meta.url)), env = make();
const { kind, title, total, pages } = await readFile(new Uint8Array(fs.readFileSync(`${root}tests/files/policy.pdf`)), "policy.pdf", env, { ocr: "never" });
const slim = pages.map(({ number, source, blocks }) => ({ number, source, notes: [], blocks }));
fs.writeFileSync(`${root}web/sample.json`, JSON.stringify({ name: "دليل سياسات شركة المثال.pdf", question: "كم مهلة الإشعار قبل إنهاء العقد؟", result: { kind, title, total, pages: slim } }));
process.exit(0);
