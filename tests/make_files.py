# Makes the Office files used by the tests. Needs python-docx, python-pptx, openpyxl and LibreOffice.
import datetime, subprocess, sys, os
from docx import Document
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import qn, nsdecls
from docx.shared import Pt
out = sys.argv[1]; os.makedirs(out, exist_ok=True)

# --- Word: an exam with automatic numbers, choices, a table, an equation and a footnote-like note
d = Document(); d.core_properties.title = "اختبار تجريبي"
num = d.part.numbering_part.element
num.insert(0, parse_xml(f'''<w:abstractNum {nsdecls("w")} w:abstractNumId="77"><w:multiLevelType w:val="multilevel"/>
<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
<w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="arabicAbjad"/><w:lvlText w:val="%2)"/></w:lvl></w:abstractNum>'''))
num.append(parse_xml(f'<w:num {nsdecls("w")} w:numId="77"><w:abstractNumId w:val="77"/></w:num>'))
def para(text, level=None, style=None):
    p = d.add_paragraph(style=style); pr = p._p.get_or_add_pPr(); pr.append(OxmlElement("w:bidi"))
    r = p.add_run(text); r._r.get_or_add_rPr().append(OxmlElement("w:rtl"))
    if level is not None: pr.append(parse_xml(f'<w:numPr {nsdecls("w")}><w:ilvl w:val="{level}"/><w:numId w:val="77"/></w:numPr>'))
    return p
d.sections[0].header.paragraphs[0].text = "جامعة المثال – مادة الموائع"
para("اختبار الموائع الأول", style="Title"); para("الجزء الأول: اختر الإجابة", style="Heading 1")
Q = [("ما وحدة قياس الضغط في النظام الدولي؟", ["الجول", "الباسكال", "النيوتن", "الواط"]), ("عدد رينولدز الأقل من 2300 داخل الأنابيب يدل على جريان:", ["مضطرب", "انتقالي", "طبقي", "فوق صوتي"])]
for q, opts in Q:
    para(q, 0)
    for o in opts: para(o, 1)
para("الجزء الثاني: القوانين", style="Heading 1")
p = para("معادلة عدد رينولدز هي ")
m = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
p._p.append(parse_xml(f'<m:oMath {m}><m:r><m:t>Re=</m:t></m:r><m:f><m:num><m:r><m:t>ρVD</m:t></m:r></m:num><m:den><m:r><m:t>μ</m:t></m:r></m:den></m:f></m:oMath>'))
t = d.add_table(rows=3, cols=3); t.style = "Table Grid"
for r, row in enumerate([["السائل", "الكثافة", "اللزوجة"], ["الماء", "998", "0.001"], ["الزيت", "870", "0.104"]]):
    for c, v in enumerate(row): t.cell(r, c).text = v
hidden = para("ملاحظة: "); h = hidden.add_run("نص مخفي لا يظهر"); h.font.hidden = True; hidden.add_run("المدة ساعة واحدة.")
d.add_page_break(); para("مفتاح الإجابة", style="Heading 1"); para("1. ب) الباسكال"); para("2. ج) طبقي")
d.save(f"{out}/exam.docx")

# --- PowerPoint: two columns in Arabic order, a table, a chart, notes
from pptx import Presentation
from pptx.util import Inches
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE
s = Presentation(); a = s.slides.add_slide(s.slide_layouts[0]); a.shapes.title.text = "مقدمة في التصنيع"; a.placeholders[1].text = "المحاضرة الأولى"
b = s.slides.add_slide(s.slide_layouts[5]); b.shapes.title.text = "مقارنة بين طريقتين"
for x, head, items in [(0.5, "السباكة", ["قوالب رملية", "أشكال معقدة"]), (5.2, "التشغيل", ["دقة عالية", "فاقد في المادة"])]:
    box = b.shapes.add_textbox(Inches(x), Inches(1.6), Inches(4), Inches(0.6)); box.text_frame.text = head
    box = b.shapes.add_textbox(Inches(x), Inches(2.4), Inches(4), Inches(1.5)); box.text_frame.text = items[0]; box.text_frame.add_paragraph().text = items[1]
b.notes_slide.notes_text_frame.text = "اشرح الفرق بمثال من الورشة."
c = s.slides.add_slide(s.slide_layouts[5]); c.shapes.title.text = "النتائج"
cd = CategoryChartData(); cd.categories = ["2024", "2025"]; cd.add_series("الإنتاج", (120, 175)); c.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(1), Inches(1.5), Inches(4), Inches(3), cd)
tb = c.shapes.add_table(2, 2, Inches(5.5), Inches(1.5), Inches(3), Inches(1)).table
for r, row in enumerate([["المادة", "القوة"], ["الفولاذ", "400 MPa"]]):
    for k, v in enumerate(row): tb.cell(r, k).text = v
s.save(f"{out}/slides.pptx")

# --- Excel: dates, percentages, a merged group and two tables on one sheet
from openpyxl import Workbook
w = Workbook(); g = w.active; g.title = "الدرجات"; g.sheet_view.rightToLeft = True
g["A1"] = "كشف درجات تجريبي"; g.append([]); rows = [["الشعبة", "الرقم", "التاريخ", "النسبة", "المعدل"], ["أ", 441200123456789, datetime.date(2026, 12, 21), 0.875, 4.3333333], [None, 441200987654321, datetime.date(2026, 12, 22), 0.9, 4.5]]
for r in rows: g.append(r)
g.merge_cells("A4:A5")
for r in (4, 5): g.cell(r, 3).number_format = "dd/mm/yyyy"; g.cell(r, 4).number_format = "0.0%"; g.cell(r, 5).number_format = "0.00"; g.cell(r, 2).number_format = "0"
g["G3"] = "التقدير"; g["H3"] = "من"; g["G4"] = "ممتاز"; g["H4"] = 90; g["G5"] = "جيد"; g["H5"] = 70
h = w.create_sheet("فارغة"); w.save(f"{out}/grades.xlsx")

for name, to in (("exam.docx", "doc"), ("slides.pptx", "ppt"), ("grades.xlsx", "xls"), ("exam.docx", "rtf"), ("exam.docx", "odt"), ("grades.xlsx", "ods"), ("slides.pptx", "odp")):
    subprocess.run(["soffice", "-env:UserInstallation=file:///tmp/lo_fx", "--headless", "--convert-to", to, "--outdir", out, f"{out}/{name}"], capture_output=True)
