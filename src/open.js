// Reads files from disk and remembers them. Runs in the thread of open-worker.js.

import fs from "fs";
import path from "path";
import { env as makeEnv } from "./env-node.js";
import { readFile, FileError } from "./index.js";
import { countTokens } from "./tokens.js";
import { toMarkdown } from "./document.js";
import { remembered, remember } from "./shelf.js";

let env = null;
export const engine = () => (env ??= makeEnv());
export const stop = async () => { await env?.reader.close(); };

/** The text of a file. A file that was read before comes from the shelf, however long OCR took. */
export async function openFile(file, options = {}) {
  let bytes;
  try { bytes = new Uint8Array(fs.readFileSync(file)); } catch (error) { throw new FileError("missing", error.code === "EISDIR" ? "is a folder" : "cannot be opened"); }
  const { ocr = "auto", password = "", pages } = options, keep = options.cache !== false && !password;
  const known = keep && remembered(file, { ocr, pages }, bytes);
  if (known) return known;
  const doc = await readFile(bytes.slice(), path.basename(file), engine(), { ocr, password: password || undefined, pages, onPage: options.onPage });
  const slim = { kind: doc.kind, unit: doc.unit, title: doc.title, total: doc.total, name: path.basename(file), pages: doc.pages.map(({ number, label, source, confidence, read, notes, blocks }) => ({ number, label, source, confidence, read, notes, blocks })) };
  slim.tokens = countTokens(toMarkdown(slim));
  if (keep) remember(file, { ocr, pages }, bytes, slim);
  return slim;
}
