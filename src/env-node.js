// What the engine needs from Node: pdf.js, a canvas and OCR workers.
import os from "os";
import { fileURLToPath } from "url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { createWorker } from "tesseract.js";
import * as pdfjs from "../vendor/pdfjs/pdf.mjs";
import { createReader } from "./ocr.js";
import { prepare } from "./picture.js";

const folder = (name) => fileURLToPath(new URL(name, import.meta.url)).replaceAll("\\", "/"); // Windows too
const vendor = folder("../vendor/");
pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.mjs", import.meta.url).href;

export async function openPdf(data, password) {
  const task = pdfjs.getDocument({
    data, password, fontExtraProperties: true, verbosity: 0, isEvalSupported: false, maxImageSize: 1.5e8,
    cMapUrl: vendor + "pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: vendor + "pdfjs/standard_fonts/", wasmUrl: vendor + "pdfjs/wasm/",
  });
  const doc = await task.promise;
  doc.close = () => task.destroy();
  return doc;
}

async function draw(page, scale, turn = 0) {
  const view = page.getViewport({ scale, rotation: (page.rotate + turn) % 360 });
  const canvas = createCanvas(Math.ceil(view.width), Math.ceil(view.height));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport: view }).promise;
  return { canvas, ctx };
}
export async function render(page, scale, turn = 0) {
  const { canvas, ctx } = await draw(page, scale, turn), ready = prepare(ctx.getImageData(0, 0, canvas.width, canvas.height));
  return { ...ready, file: Buffer.from(ready.file) };
}
/** A page as a PNG picture. */
export const paint = async (page, scale) => (await draw(page, scale)).canvas.encode("png");

const lanes = Math.max(1, Math.min(4, os.availableParallelism() - 1));
export const reader = () => createReader(async (lang) => {
  const worker = await createWorker(lang, 1, { langPath: folder("../models/"), cacheMethod: "none", gzip: false });
  await worker.setParameters({ user_defined_dpi: "200" });
  return worker;
}, lanes);
/** A picture file that can be drawn at any size and turned. */
export async function openImage(bytes) {
  const image = await loadImage(Buffer.from(bytes)), { width, height } = image;
  return {
    width, height,
    async draw(scale, turn = 0) {
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale)), side = turn % 180 !== 0;
      const canvas = createCanvas(side ? h : w, side ? w : h), ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((turn * Math.PI) / 180);
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      const ready = prepare(ctx.getImageData(0, 0, canvas.width, canvas.height));
      return { ...ready, file: Buffer.from(ready.file) };
    },
  };
}
export const env = () => ({ OPS: pdfjs.OPS, openPdf, openImage, render, paint, reader: reader(), lanes });
