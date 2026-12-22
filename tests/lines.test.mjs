// Draws lines the way a correct program does and reads them back from the ink.
import test from "node:test";
import assert from "node:assert/strict";
import bidiFactory from "bidi-js";
import { readLine } from "../src/pdf/lines.js";
import { isMark, fixBrackets, fixPercent } from "../src/text/arabic.js";

const bidi = bidiFactory();

/** Letters at the places where the eye sees them. `shapes`: brackets are stored as drawn, not as meant. */
function draw(text, rtl, shapes) {
  const levels = bidi.getEmbeddingLevels(text, rtl ? "rtl" : "ltr"), mirrored = bidi.getMirroredCharactersMap(text, levels.levels);
  const items = [], spaces = [];
  let x = 0;
  for (const i of bidi.getReorderedIndices(text, levels)) {
    const c = (shapes && mirrored.get(i)) || text[i];
    if (isMark(c)) continue;
    if (c === " ") { spaces.push({ x0: x, x1: x + 3, y: 0, size: 10 }); x += 3; continue; }
    let marks = "";
    for (let k = i + 1; k < text.length && isMark(text[k]); k++) marks += text[k];
    items.push({ s: c, marks, x0: x, x1: x + 5, y: 0, size: 10 });
    x += 5;
  }
  return { items, spaces };
}
const read = (text, rtl, shapes) => { const { items, spaces } = draw(text, rtl, shapes); return fixPercent(fixBrackets(readLine(items, spaces, rtl, shapes))); };

const ARABIC = `يلتزم الطرف الأول بدفع مبلغ 1,250,000 ريال خلال 30 يومًا.
بلغت النسبة 12.5% مقارنة بعام 2025.
للتواصل: 0500000000 أو info@example.com قبل 15/03/2026.
يستخدم المهندس برنامج SolidWorks 2024 لتصميم الأجزاء.
لا يجوز الإلغاء بعد (30) يومًا، إلا بموافقة الإدارة (المدير العام).
1. أي زر يفتح قائمة الـ settings؟
10. ما معنى اختصار الـ graphics processing unit (GPU)؟
21. b) B — B فيها طبقة رقيقة من الطلاء.
9. b) B — في B يدور الذراع مع عقارب الساعة (slow mode).
السرعة الزاوية ω — ω = θ/t في الدوران المنتظم.
الضغط 25 MPa ودرجة الحرارة 180 °C والسرعة 1500 rpm.
راجع المواصفة ASTM D638 ثم ISO 9001:2015 قبل التسليم.
قال تعالى: ﴿إِنَّ مَعَ الْعُسْرِ يُسْرًا﴾ [الشرح: 6].
العام الجامعي 1446هـ الموافق 2024م.
من الساعة 8:30 ص إلى 4:00 م.
السعر: $45.99 شامل الضريبة (15%).
«الفهرس» هو قائمة العناوين، و«الملحق» هو إضافة.
يبلغ الطول ٢٫٥ متر والعرض ٣٠ سم بتاريخ ١٤٤٦/٠٣/٢٥هـ.
المادة (١٢): يحق للموظف إجازة مدتها (٣٠) يومًا.
لغة C++ ولغة C# من لغات البرمجة.
تحميل الملف من www.example.com/files/report.pdf مجانًا.
الاسم/ محمد - الرقم: 12345
يتراوح الوزن بين 5 kg و 10 kg تقريبًا.
الفصل 3.2: خواص المواد
أ) الطقس المعتدل
- البند الأول: التسليم خلال 5 أيام عمل
هل تعلم أن H2O هو الماء؟
رقم الآيبان SA03 8000 0000 6080 1016 7519
13. b) البطارية (battery) — A هو قطب النحاس.
11. c) غرفة التبريد (cold room) — C هو المدخل.
المعيار (ASTM D638) و(ISO 527) للشد.
اختبار Final Exam لمادة Fluid Mechanics يوم الأحد 4/1/2027 الساعة 9:00`.split("\n");

const LATIN = `The word كتاب means book.
Section 5: التصنيع (Manufacturing) is required.
1. Which button opens the settings?
Total: 1,250.50 SAR (مئتان) paid on 15/03/2026.
See المادة 12 of the contract.`.split("\n");

for (const text of ARABIC) test(text, () => {
  assert.equal(read(text, true, true).normalize("NFC"), text.normalize("NFC"));
  assert.equal(read(text, true, false).normalize("NFC"), text.normalize("NFC"));
});
for (const text of LATIN) test(text, () => assert.equal(read(text, false, true), text));
