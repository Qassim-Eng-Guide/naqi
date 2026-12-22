import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { env as makeEnv } from "../src/env-node.js";
import { readFile } from "../src/index.js";
import { passages, buildIndex, pick, search, stem, split, needsAll, promptFor } from "../src/search.js";
import { countTokens } from "../src/tokens.js";
import { normalize } from "../src/text/arabic.js";

const env = makeEnv();
const read = (name) => readFile(new Uint8Array(fs.readFileSync(new URL(`files/${name}`, import.meta.url))), name, env, { ocr: "never" });
const policy = await read("policy.pdf"), index = buildIndex(passages([policy]));

// Everyday questions about the example policy, and words that the answer holds.
const QUESTIONS = JSON.parse(fs.readFileSync(new URL("files/questions.json", import.meta.url), "utf8"));
for (const [question, answer] of QUESTIONS) test(question, () => {
  const got = pick(index, question, { budget: 600 });
  assert.ok(normalize(got.text).includes(normalize(answer)), got.text);
  assert.ok(got.tokens < 700);
});

test("word forms meet", () => {
  for (const [a, b] of [["الإجازات", "إجازة"], ["وبالموظفين", "موظف"], ["شروطها", "شروط"]]) assert.equal(stem(normalize(a)), stem(normalize(b)));
});
const page = (number, ...blocks) => ({ number, blocks: blocks.map((text) => ({ kind: "text", text, item: /^(?:\d+\.|[أ-د]\))/.test(text) })) });
test("a question brings its answer from the key at the end", () => {
  const list = passages([{ total: 2, pages: [page(1, "1. ما عاصمة المملكة؟", "أ) جدة", "ب) الرياض", "2. كم عدد المناطق الإدارية؟", "أ) 13", "ب) 20"), page(2, "مفتاح الإجابة", "1. ب) الرياض", "2. أ) 13")] }]);
  const got = pick(buildIndex(list), "كم عدد المناطق", { budget: 200 });
  assert.match(got.text, /2\. كم عدد المناطق[\s\S]*الإجابة من المفتاح \(ص 2\): 2\. أ\) 13/);
});
test("a direct reference wins", () => {
  const list = passages([{ total: 3, pages: [page(1, "السؤال 1: عرف الضغط."), page(2, "السؤال 2: عرف الكثافة."), page(3, "المادة 15: تلغى الأحكام السابقة.")] }]);
  assert.equal(search(buildIndex(list), "جاوب السؤال 2")[0].page, 2);
  assert.equal(search(buildIndex(list), "وش تقول المادة 15")[0].page, 3);
});
const blocks = (...list) => [{ total: 1, pages: [{ number: 1, blocks: list.map(([kind, text, level]) => ({ kind, text, level, item: /^[أ-د]\)/.test(text) })) }] }];
test("a question stays whole when its number, its text and its answer are titles", () => {
  const one = (n, ask, answer) => [["heading", `السؤال ${n}`, 3], ["heading", ask, 3], ["text", `أ) ${answer}`], ["text", "ب) غير ذلك"], ["text", `الإجابة الصحيحة: ${answer}`]];
  const index = buildIndex(passages(blocks(["heading", "اختبار", 1], ...one("٢٠", "ما وحدة القوة؟", "النيوتن"), ...one("٢١", "ما وحدة الضغط؟", "الباسكال"), ...one("٢٢", "ما وحدة الطاقة؟", "الجول"))));
  assert.equal(pick(index, "جاوب السؤال ٢١").text, "[اختبار]\nالسؤال ٢١\nما وحدة الضغط؟\nأ) الباسكال\nب) غير ذلك\nالإجابة الصحيحة: الباسكال");
});
test("a title brings all that stands under it", () => {
  const index = buildIndex(passages(blocks(["heading", "التقرير", 1], ["heading", "المحتويات", 2], ["heading", "1 النتائج", 4], ["heading", "2 التوصيات", 4], ["heading", "النتائج", 2], ["text", "ارتفع الإنتاج هذا العام."], ["heading", "التوصيات", 2], ["heading", "الصيانة", 4], ["text", "تفحص الآلات كل شهر."], ["heading", "التدريب", 4], ["text", "يتدرب العمال قبل الموسم."])));
  const got = pick(index, "وش التوصيات؟").text;
  assert.ok(got.includes("تفحص الآلات كل شهر.") && got.includes("يتدرب العمال قبل الموسم.") && !got.includes("ارتفع الإنتاج"), got);
});
test("a line without end does not fill the answer", () => {
  const index = buildIndex(passages(blocks(["text", "المدة ستون يومًا."], ["text", `بيانات ${"س".repeat(1e6)}`])));
  assert.ok(pick(index, "بيانات", { budget: 500 }).tokens < 2500);
  assert.match(pick(index, "كم المدة؟", { budget: 500 }).text, /ستون يومًا/);
});
test("questions about the whole file are recognised", () => { assert.ok(needsAll("لخص لي الملف")); assert.ok(!needsAll("كم مدة العقد")); });
test("long text is cut without losing any of it", () => {
  const wall = `[ورقة: الدرجات]\n|الاسم|الدرجة|\n|-|-|\n${Array.from({ length: 900 }, (_, i) => `|طالب ${i}|${i % 100}|`).join("\n")}\n\n${"كلمة طويلة ".repeat(4000)}`;
  const pieces = split(wall, 1000);
  assert.ok(pieces.length > 8 && pieces.every((p) => countTokens(p) <= 1100), pieces.map(countTokens).join());
  assert.ok(pieces.slice(0, 5).every((p) => p.includes("|الاسم|الدرجة|")));
  assert.equal(pieces.join("\n").match(/طالب \d+/g).length, 900);
  const text = Array.from({ length: 60 }, (_, i) => `[ص ${i + 1}]\nفقرة رقم ${i + 1} من نص طويل.`).join("\n\n"), parts = split(text, 200);
  assert.ok(parts.length > 3 && parts.every((p) => countTokens(p) <= 230));
  assert.equal(parts.join("\n\n"), text);
});
test("the prompt speaks the language of the question", () => { assert.match(promptFor("كم المدة؟", "x"), /السؤال: كم المدة؟/); assert.match(promptFor("How long?", "x"), /Question: How long\?/); });
test("the prompt asks for a page only when the file has pages", () => {
  assert.match(promptFor("كم المدة؟", "[ص 3]\nنص"), /واذكر رقم الصفحة/);
  assert.match(promptFor("كم المدة؟", "[slides.pptx · شريحة 3]\nنص"), /واذكر رقم الشريحة/);
  assert.doesNotMatch(promptFor("كم المدة؟", "[الباب الأول]\nنص"), /واذكر/);
});
