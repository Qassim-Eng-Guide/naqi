// The page: files in, clean text out. The engine lives in ../src and knows nothing of the page.

import { readFile, toMarkdown } from "../src/index.js";
import { passages, buildIndex, pick, passagesText, promptFor, needsAll, matcher, split, above, sharedTitle } from "../src/search.js";
import { countTokens } from "../src/tokens.js";
import { stripMarks } from "../src/text/arabic.js";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
const number = (n) => Math.round(n).toLocaleString("en");
const near = (n) => number(n < 1000 ? n : Math.round(n / (n < 10000 ? 10 : 100)) * (n < 10000 ? 10 : 100));

const docs = [];
let running = false, ready = null, hits = null, engine = null;
const load = () => (engine ??= import("../src/env-browser.js").then((m) => ({ ...m, env: m.env() })).catch((e) => { engine = null; throw e; }));
// How browsers say that a part of the page itself did not arrive.
const LOST = /fake worker|imported module|importing a module|failed to fetch|networkerror|load failed/i;
const done = () => docs.filter((d) => d.result);

// ---- reading files -----------------------------------------------------------------------

function add(files) {
  const list = [...files].filter((f) => f.size || f.name);
  if (!list.length) return;
  for (let i = docs.length - 1; i >= 0; i--) if (docs[i].sample) docs.splice(i, 1);
  if ($("question").dataset.sample) { $("question").value = ""; delete $("question").dataset.sample; }
  if ($("size-1").dataset.sample) { delete $("size-1").dataset.sample; $("size-2").checked = true; }
  for (const file of list) docs.push({ file, name: file.name || "صورة ملصقة.png", state: "wait", at: 0, of: 0 });
  document.body.classList.add("busy");
  document.querySelector(".pick .main").textContent = "أضف ملفات";
  changed();
  run();
}

/** "1-20، 35" to page numbers. */
function wanted(text) {
  const out = new Set();
  for (const m of text.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).matchAll(/(\d+)(?:\s*[-–:]\s*(\d+))?/g)) for (let n = +m[1], to = Math.min(+(m[2] || m[1]), n + 5000); n <= to; n++) out.add(n);
  return out.size ? [...out] : undefined;
}

async function run() {
  if (running) return;
  running = true;
  for (let d; (d = docs.find((x) => x.state === "wait")); ) {
    d.state = "read";
    d.stop = new AbortController();
    d.began = performance.now();
    d.live = [];
    showList();
    try {
      const { env } = await load();
      const bytes = new Uint8Array(await d.file.arrayBuffer()), only = wanted($("range").value);
      d.result = await readFile(bytes, d.name, env, {
        ocr: $("ocr").value, pages: only, password: d.password, signal: d.stop.signal,
        onPage: async (n, of, page) => {
          Object.assign(d, { at: n, of });
          d.live.push(page);
          drawProgress(d);
          await new Promise((next) => setTimeout(next)); // let the screen breathe
        },
        onPicture: (n, of) => { Object.assign(d, { at: n, of, pictures: true }); drawProgress(d); },
      });
      d.state = d.stop.signal.aborted ? "stopped" : "done";
      d.took = performance.now() - d.began;
      d.tokens = countTokens(toMarkdown(d.result));
    } catch (error) {
      d.state = "error";
      d.code = error.code;
      d.why = LOST.test(error?.message) ? "لم يكتمل تحميل أداة القراءة. تأكد من الاتصال ثم حدّث الصفحة." : error.code ? error.message : `تعذرت قراءة الملف (${String(error?.message || error).slice(0, 90)})`;
    }
    delete d.live;
    if (docs.includes(d)) changed();
  }
  running = false;
}

/** The set of files changed: forget the index and draw everything again. */
function changed() {
  ready = null;
  hits = null;
  showList();
  showText();
  if ($("question").value.trim() && done().length) ask(); else { $("hits").replaceChildren(); $("send").hidden = true; $("advice").hidden = true; }
}

// ---- the list of files -------------------------------------------------------------------

const ranges = (list) => {
  const out = [];
  for (const n of list) { const last = out[out.length - 1]; if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]); }
  return out.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join("، ");
};
const PAGE = ["صفحة", "صفحتان", "صفحات", "الصفحات"], UNIT = { slide: ["شريحة", "شريحتان", "شرائح", "الشرائح"], sheet: ["ورقة", "ورقتان", "أوراق", "الأوراق"] };
/** Arabic counts change the noun: صفحة واحدة، صفحتان، ٣ صفحات، ١١ صفحة. */
const counted = (n, [one, two, few]) => (n === 1 ? `${one} واحدة` : n === 2 ? two : `${number(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : one}`);

function showList() {
  $("list").replaceChildren(...docs.map((d) => {
    const li = make("li"), name = make("b", {}, make("bdi", { textContent: d.name }));
    if (d.sample) name.append(make("span", { className: "tag", textContent: "مثال" }));
    const button = make("button", { textContent: d.state === "read" ? "أوقف" : "أزل", onclick: () => { if (d.state === "read") d.stop.abort(); else { docs.splice(docs.indexOf(d), 1); changed(); } } });
    button.setAttribute("aria-label", `${button.textContent} ${d.name}`);
    li.append(name, button);
    const say = (text, warn) => li.append(make("p", { className: warn ? "say warn" : "say", textContent: text }));
    if (d.state === "wait") say("في الانتظار");
    else if (d.state === "read") { d.bar = make("progress", { max: 1 }); d.note = make("p", { className: "say", textContent: "يقرأ…" }); li.append(d.bar, d.note); drawProgress(d); }
    else if (d.state === "error") {
      say(d.code === "password" && !/\.pdf$/i.test(d.name) ? "الملف محمي بكلمة مرور. أزلها من البرنامج الذي أنشأه ثم أعد اختياره." : d.why, true);
      if (d.code === "password" && /\.pdf$/i.test(d.name)) {
        const input = make("input", { type: "password", autocomplete: "off", placeholder: "كلمة مرور الملف" });
        input.setAttribute("aria-label", "كلمة مرور الملف");
        li.append(make("form", { onsubmit: (e) => { e.preventDefault(); d.password = input.value; d.state = "wait"; showList(); run(); } }, input, make("button", { textContent: "افتح" })));
      }
    } else {
      const pages = d.result.pages, unit = UNIT[d.result.unit] || PAGE, many = pages.length, which = (list) => `${unit[3]} ${ranges(list.map((p) => p.number))}`;
      say(`${many > 1 || d.result.unit ? `${counted(many, unit)} · ` : ""}نحو ${near(d.tokens)} توكن${d.state === "stopped" ? ` · توقفت قبل النهاية${d.result.total ? ` (من ${number(d.result.total)})` : ""}` : ""}`);
      const scanned = pages.filter((p) => p.source === "ocr"), inner = pages.filter((p) => p.read), lost = pages.filter((p) => p.source === "unreadable" || p.source === "picture");
      if (scanned.length) say(many > 1 ? `قُرئت كصورة، فراجع أرقامها: ${which(scanned)}` : "قُرئ كصورة، فراجع الأرقام");
      if (inner.length) say(many > 1 ? `فيها صور قُرئ نصها: ${which(inner)}` : "فيه صور قُرئ نصها");
      if (lost.length) say(many > 1 ? `بلا نص مقروء: ${which(lost)}` : "لم أجد فيه نصاً مقروءاً", true);
      if (lost.some((p) => p.notes?.some((n) => LOST.test(n)))) say("لم يكتمل تحميل أداة قراءة الصور. تأكد من الاتصال ثم حدّث الصفحة.", true);
    }
    return li;
  }));
}

function drawProgress(d) {
  if (!d.bar) return;
  if (d.of) d.bar.value = d.at / d.of;
  const spent = performance.now() - d.began, left = d.at > 2 ? (spent / d.at) * (d.of - d.at) / 1000 : 0, slow = d.live?.some((p) => p.source === "ocr") || d.pictures;
  d.note.textContent = d.of ? `${d.pictures ? "صورة" : "صفحة"} ${number(d.at)} من ${number(d.of)}${slow ? " · يقرأ الصور" : ""}${left > 8 ? ` · باقي نحو ${left > 90 ? `${Math.round(left / 60)} دقائق` : `${Math.round(left / 5) * 5} ثانية`}` : ""}` : "يقرأ…";
}

// ---- asking ------------------------------------------------------------------------------

const names = () => (done().length > 1 ? done().map((d) => d.name) : [""]);
const budget = () => +document.querySelector("[name=size]:checked").value;
const total = () => done().reduce((n, d) => n + d.tokens, 0);

function ask() {
  const question = $("question").value.trim(), list = done();
  $("hits").replaceChildren();
  $("send").hidden = true;
  $("advice").hidden = true;
  hits = null;
  const advise = (text) => { $("advice").textContent = text; $("advice").hidden = false; };
  if (!question) return;
  if (!list.length) return advise(docs.length ? "انتظر حتى تنتهي قراءة الملفات." : "اختر ملفاً أولاً.");
  const all = needsAll(question), small = total() <= 1.15 * budget();
  if (all || small) {
    hits = { question, whole: true };
    advise(all ? "هذا السؤال يحتاج الملف كاملاً، فالأفضل نسخ النص كله معه." : "الملف قصير، فالأفضل نسخ نصه كله مع السؤال.");
    $("send").hidden = false;
    return cost();
  }
  ready ??= buildIndex(passages(list.map((d) => d.result)));
  const got = pick(ready, question, { budget: budget(), names: names() });
  if (!got.passages.length) return advise("لم أجد هذه الكلمات في الملفات. جرّب كلمات أخرى، أو انسخ النص كاملاً.");
  hits = { question, passages: got.passages, chosen: new Set(got.passages) };
  const lit = matcher(question), shared = sharedTitle(got.passages);
  const best = [...got.passages].sort((a, b) => b.score - a.score); // the likeliest first; the copy keeps the order of the file
  $("hits").replaceChildren(...best.map((p, i) => {
    const li = make("li"), box = make("input", { type: "checkbox", checked: true, id: `hit-${i}` });
    box.onchange = () => { if (box.checked) hits.chosen.add(p); else hits.chosen.delete(p); li.classList.toggle("off", !box.checked); cost(); };
    const where = [names().length > 1 ? names()[p.doc] : "", p.to && p.to !== p.page ? `${p.label}–${p.to}` : p.label].filter(Boolean).join(" · "), path = above(p).filter((h) => h !== shared);
    li.append(make("label", { htmlFor: box.id }, box, make("span", {}, make("bdi", { textContent: where || "مقطع" }), path.length ? make("small", { textContent: ` ${path.join(" › ")}` }) : null)), body(p.text, lit));
    for (const a of p.answers || []) li.append(make("div", { className: "body key" }, make("b", { textContent: "من مفتاح الإجابات: " }), ...light(a.text, lit)));
    return li;
  }));
  $("send").hidden = false;
  cost();
}

/** Words of the question marked inside a passage. */
function light(text, lit) {
  const out = [];
  let plain = "";
  for (const piece of text.split(/([\p{L}\p{M}\d]+)/u)) {
    if (/[\p{L}\d]/u.test(piece) && lit(piece)) { if (plain) out.push(plain); plain = ""; out.push(make("mark", { textContent: piece })); } else plain += piece;
  }
  if (plain) out.push(plain);
  return out;
}
function body(text, lit) {
  const box = make("div", { className: "body" });
  const lines = text.split("\n"), way = (t) => (/[\u0621-\u064a]/.test(t) ? "rtl" : "auto");
  for (let i = 0; i < lines.length; i++) {
    if (/^\|/.test(lines[i])) { const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]); i--; box.append(table(rows.filter((r) => !/^\|(?:-\|)+$/.test(r)).map((r) => r.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|"))), lit)); } else box.append(make("p", { dir: way(lines[i]) }, ...light(lines[i], lit)));
  }
  return box;
}

const prompt = () => (hits.whole ? promptFor(hits.question, wholeText(), { name: one(), whole: true }) : promptFor(hits.question, passagesText([...hits.chosen], names()), { name: one() }));
const one = () => (done().length === 1 ? done()[0].name : "");
function cost() {
  const mine = countTokens(prompt());
  $("copy-ask").textContent = hits.whole ? "انسخ السؤال مع النص كاملاً" : "انسخ السؤال مع المقاطع";
  $("copy-ask").disabled = !hits.whole && !hits.chosen.size;
  $("cost").textContent = hits.whole ? `نحو ${near(mine)} توكن` : `نحو ${near(mine)} توكن بدل ${near(total())}`;
}

// ---- the text ----------------------------------------------------------------------------

const options = () => ({ marks: $("marks").checked, tashkeel: $("tashkeel").checked });
const wholeText = () => done().map((d) => (done().length > 1 ? `# ملف: ${d.name}\n\n` : "") + toMarkdown(d.result, options())).join("\n\n");

function showText() {
  const list = done();
  for (const id of ["copy-all", "save", "cut"]) $(id).disabled = !list.length;
  $("total").textContent = list.length ? `${near(total())} توكن تقريباً${list.length > 1 ? ` في ${counted(list.length, ["ملف", "ملفين", "ملفات"])}` : ""}` : docs.length ? "" : "اختر ملفاً ليظهر نصه هنا.";
  $("parts").hidden = true;
  const keep = $("tashkeel").checked ? (t) => t : stripMarks, out = [];
  for (const d of list) {
    if (list.length > 1) out.push(make("h3", { textContent: d.name, dir: "auto" }));
    for (const p of d.result.pages) out.push(sheet(d, p, keep));
  }
  $("pages").replaceChildren(...out);
}

const MANY = 3000, LONG = 20000; // paragraphs on a page and letters in a paragraph that a screen can carry; copies hold everything
function sheet(d, p, keep) {
  const head = make("header"), name = p.label || (d.result.pages.length > 1 ? `صفحة ${p.number}` : "");
  if (name) head.append(make("b", { textContent: name }));
  if (p.source === "ocr" || p.read) head.append(make("span", { className: "tag", textContent: p.confidence ? `قُرئت كصورة · ثقة ${Math.round(p.confidence)}%` : "فيها نص من صورة" }));
  const note = { unreadable: "النص المخزن في هذه الصفحة مكسور ولم أستطع قراءته", picture: "صورة بلا نص مقروء", empty: "صفحة فارغة" }[p.source];
  if (p.blocks.length) head.append(make("button", { textContent: "انسخها", onclick: () => copy(toMarkdown({ pages: [{ ...p, label: "" }] }, options()), "نُسخت الصفحة") }));
  if (d.file && (d.result.kind === "pdf" || d.result.kind === "image")) { const b = make("button", { textContent: "الأصل" }); b.onclick = () => original(d, p, page, b); head.append(b); }
  const page = make("article", {}, head);
  if (note) page.append(make("p", { className: "advice", textContent: note }));
  const short = (t) => (t.length > LONG ? `${t.slice(0, LONG)}…` : t);
  if (p.blocks.length > MANY || p.blocks.some((b) => b.text?.length > LONG)) page.append(make("p", { className: "advice", textContent: "النص طويل فيظهر هنا أوله، والنسخ يشمله كله." }));
  for (const b of p.blocks.slice(0, MANY)) {
    if (b.kind === "table") page.append(table(b.rows, null, (c) => keep(short(c))));
    else if (b.kind === "image") page.append(make("p", { className: "advice", textContent: "[صورة]" }));
    else page.append(make(b.kind === "heading" ? (b.level < 3 ? "h3" : "h4") : "p", { textContent: keep(short(b.text)), dir: b.item && /[\u0621-\u064a]/.test(b.text) ? "rtl" : "auto", className: b.item ? "item" : "" }));
  }
  return page;
}

function table(rows, lit, clean = (c) => c) {
  const cell = (tag, text) => make(tag, { dir: "auto" }, ...(lit ? light(text.replace(/<br>/g, "\n"), lit) : [text.replace(/<br>/g, "\n")]));
  const line = (r, tag) => make("tr", {}, ...r.map((c) => cell(tag, c)));
  const shown = rows.slice(0, 301).map((r) => r.slice(0, 200).map(clean)), box = make("div", { className: "scroll", dir: "auto" }, make("table", {}, make("thead", {}, line(shown[0], "th")), make("tbody", {}, ...shown.slice(1).map((r) => line(r, "td")))));
  if (shown.some((r) => r.some((c) => /[\u0621-\u064a]/.test(c)))) box.dir = "rtl";
  const cut = [rows.length > shown.length && `أول 300 صف من ${number(rows.length - 1)}`, rows[0].length > 200 && `أول 200 عمود من ${number(rows[0].length)}`].filter(Boolean);
  return cut.length ? make("div", {}, box, make("p", { className: "advice", textContent: `يظهر هنا ${cut.join("، و")}، والنسخ يشملها كلها.` })) : box;
}

/** Shows the page as it was, to check doubtful words against it. */
async function original(d, p, page, button) {
  const known = page.querySelector("img");
  if (known) { known.remove(); button.textContent = "الأصل"; return; }
  button.disabled = true;
  try {
    let url;
    if (d.result.kind === "image") url = URL.createObjectURL(d.file);
    else {
      const { openPdf, paint } = await load(), doc = await openPdf(new Uint8Array(await d.file.arrayBuffer()), d.password);
      const sheet = await doc.getPage(p.number), size = sheet.getViewport({ scale: 1 }), { canvas } = await paint(sheet, Math.min(2.2, 1500 / size.width));
      url = URL.createObjectURL(await new Promise((next) => canvas.toBlob(next, "image/jpeg", 0.85)));
      await doc.close();
    }
    page.querySelector("header").after(make("img", { src: url, alt: `الصفحة ${p.number} كما في الملف` }));
    button.textContent = "أخفِ الأصل";
  } catch { say("تعذر عرض الصفحة الأصلية"); }
  button.disabled = false;
}

// ---- out ---------------------------------------------------------------------------------

let timer;
function say(text) { const t = $("toast"); t.textContent = text; t.classList.add("on"); clearTimeout(timer); timer = setTimeout(() => t.classList.remove("on"), 2600); }

async function copy(text, message) {
  try { await navigator.clipboard.writeText(text); } catch {
    const area = make("textarea", { value: text, readOnly: true });
    area.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) return say("المتصفح منع النسخ");
  }
  say(`${message} · نحو ${near(countTokens(text))} توكن`);
}

$("copy-ask").onclick = () => copy(prompt(), "نُسخ السؤال ومعه النص");
$("copy-all").onclick = () => copy(wholeText(), "نُسخ النص كاملاً");

const SIZES = [2500, 8000, 16000, 30000]; // Copilot takes about 10,000 letters in a message, others far more
let part = 8000;
function cutText() {
  const pieces = split(wholeText(), part), n = pieces.length;
  const size = make("select", { onchange: () => { part = +size.value; cutText(); } }, ...SIZES.map((s) => make("option", { value: s, textContent: `كل جزء ${number(s)} توكن${s === 2500 ? " (يناسب Copilot)" : ""}`, selected: s === part })));
  size.setAttribute("aria-label", "حجم الجزء");
  size.id = "part-size";
  $("parts").replaceChildren(size, ...pieces.map((text, i) => make("button", { textContent: `جزء ${i + 1} من ${n}`, onclick: (e) => { copy(n > 1 ? `هذا الجزء ${i + 1} من ${n} من نص الملف.${i + 1 < n ? " انتظر بقية الأجزاء قبل أن تجيب." : " هذا آخر جزء."}\n\n${text}` : text, `نُسخ الجزء ${i + 1}`); e.target.textContent = `✓ جزء ${i + 1} من ${n}`; } })));
  $("parts").hidden = false;
}
$("cut").onclick = () => { if ($("parts").hidden) cutText(); else $("parts").hidden = true; };

const filename = () => (done().length === 1 ? done()[0].name.replace(/\.[^.]+$/, "") : "نصوص الملفات") + ".md";
const inside = !!window.claude?.use;
if (!inside) {
  $("save").hidden = false;
  $("save").onclick = () => { const url = URL.createObjectURL(new Blob([wholeText()], { type: "text/markdown" })); make("a", { href: url, download: filename() }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000); };
} else window.claude.use("downloads").then((downloads) => {
  if (!downloads) return;
  $("save").hidden = false;
  $("save").onclick = async () => { try { await downloads.save({ filename: filename(), data: wholeText() }); } catch { say("لم يُحفظ الملف"); } };
}).catch(() => {});

// ---- events ------------------------------------------------------------------------------

$("files").onchange = (e) => { add(e.target.files); e.target.value = ""; };
$("form").onsubmit = (e) => { e.preventDefault(); ask(); };
$("question").oninput = () => { delete $("question").dataset.sample; };
for (const r of document.querySelectorAll("[name=size]")) r.onchange = () => { delete $("size-1").dataset.sample; ask(); };
for (const id of ["marks", "tashkeel"]) $(id).onchange = showText;
addEventListener("dragover", (e) => { e.preventDefault(); $("pick").classList.add("over"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("pick").classList.remove("over"); });
addEventListener("drop", (e) => { e.preventDefault(); $("pick").classList.remove("over"); add(e.dataTransfer.files); });
addEventListener("paste", (e) => { if (e.clipboardData?.files.length) { e.preventDefault(); add(e.clipboardData.files); } });

// Passing the tool on: the phone's own share sheet, or the address to paste.
$("pass").onclick = async () => {
  const url = "https://mansouer-dev.github.io/naqi/", text = "حوّل ملفات PDF ووورد وبوربوينت والصور إلى نص عربي نظيف للذكاء الاصطناعي، داخل جهازك وبدون رفع.";
  try { if (navigator.maxTouchPoints > 0 && navigator.share) return await navigator.share({ title: "نقي", text, url }); await navigator.clipboard.writeText(`${text}\n${url}`); say("نُسخ الرابط، ألصقه حيث تريد"); } catch (error) { if (error.name !== "AbortError") say(url); }
};

const tabs = { ask: $("tab-ask"), text: $("tab-text") };
function tab(name) { for (const k in tabs) { tabs[k].setAttribute("aria-selected", k === name); $(k).classList.toggle("on", k === name); } }
tabs.ask.onclick = () => tab("ask");
tabs.text.onclick = () => tab("text");
tab("ask");

const site = /^([\w-]+)\.github\.io$/.exec(location.hostname);
if (site) { $("code").href = `https://github.com/${site[1]}/${location.pathname.split("/")[1] || `${site[1]}.github.io`}`; $("code").hidden = false; }
if ((site || location.hostname === "localhost") && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

// A finished example, so that the first look shows what the page does.
fetch(new URL("sample.json", import.meta.url)).then((r) => r.json()).then((sample) => {
  if (docs.length) return;
  docs.push({ ...sample, sample: true, state: "done", tokens: countTokens(toMarkdown(sample.result)) });
  $("question").value = sample.question;
  $("question").dataset.sample = "1";
  $("size-1").checked = true;
  $("size-1").dataset.sample = "1";
  changed();
}).catch(changed);
(window.requestIdleCallback || setTimeout)(() => load().catch(() => {}));
