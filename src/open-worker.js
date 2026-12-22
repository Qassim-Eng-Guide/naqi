// The thread that reads files for the command line and the MCP server: see desk.js.
import fs from "fs";
import { parentPort } from "worker_threads";
import { openFile, engine } from "./open.js";

/** One page of a PDF as a picture, in base64. */
async function pagePicture(file, { page: number, width }) {
  const { openPdf, paint } = engine(), doc = await openPdf(new Uint8Array(fs.readFileSync(file)));
  try {
    if (number > doc.numPages) throw new Error(`the file has ${doc.numPages} pages`);
    const page = await doc.getPage(number);
    return (await paint(page, width / page.getViewport({ scale: 1 }).width)).toString("base64");
  } finally { await doc.close(); }
}

parentPort.on("message", async ({ id, file, options, picture }) => {
  try {
    const result = picture ? await pagePicture(file, picture) : await openFile(file, { ...options, onPage: (page, total) => parentPort.postMessage({ id, page: page || 1, total }) });
    parentPort.postMessage({ id, result });
  } catch (error) { parentPort.postMessage({ id, error: String(error?.message || error) }); }
});
