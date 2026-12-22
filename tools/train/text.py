"""Training text for the OCR model: ordinary Arabic, numbers in both digit styles, mixed terms."""
import glob, os, random, re, sys
from wordfreq import top_n_list, word_frequency
random.seed(int(sys.argv[1])); N=int(sys.argv[2])
HELD={"heart","nile"}   # pages used for testing never enter training
G=os.environ.get("SENTENCES","sentences/*.txt")   # plain Arabic text files, any topic
sents=[]
for f in glob.glob(G):
    if os.path.basename(f).split(".")[0] in HELD: continue
    for line in open(f,encoding="utf8"):
        line=re.sub(r"={2,}","",line).strip()
        if len(line)>30: sents+= [s.strip() for s in re.split(r"(?<=[.؟!])\s+",line) if len(s)>15]
words=[w for w in top_n_list("ar",30000) if re.fullmatch("[\u0621-\u064a]+",w)]
wt=[word_frequency(w,"ar")**0.55 for w in words]
en=[w for w in top_n_list("en",12000) if re.fullmatch("[a-z]{2,}",w)]
terms="SolidWorks Python Excel Word PowerPoint PDF Final Exam Fluid Mechanics Thermodynamics HVAC Laser Milling Turning Casting Welding Extrusion Polymer Steel Aluminum Copper Tensile Strength Stress Strain Modulus Young's Hardness Rockwell Brinell ASTM ISO DIN ANSI ASME IEEE Reynolds Bernoulli Rankine Brayton Otto Diesel Entropy Enthalpy Boiler Turbine Pump Valve Pipe Flange Gasket Bearing Shaft Gear Cam Kaizen TQM Lean Six Sigma KPI ROI SWOT ERP CRM API URL Wi-Fi USB CPU GPU RAM LED LCD CAD CAM CNC MATLAB AutoCAD Google Microsoft Apple Android iPhone Windows Linux Email WhatsApp Twitter YouTube".split()
AR="٠١٢٣٤٥٦٧٨٩"
def a(s): return "".join(AR[int(c)] if c.isdigit() and c.isascii() else c for c in s)
R=random.randint
def num():
    k=R(0,13)
    if k==0: return f"{R(1,99999)}"
    if k==1: return f"{R(1000,9999999):,}"
    if k==2: return f"{R(0,999)}.{R(0,99):02d}"
    if k==3: return f"{R(1,30):02d}/{R(1,12):02d}/{random.choice([R(1390,1450),R(1980,2030)])}"
    if k==4: return f"{random.choice([R(1390,1450),R(1980,2030)])}/{R(1,12)}/{R(1,30)}"
    if k==5: return f"{R(1,100)}%"
    if k==6: return f"05{R(10000000,99999999)}"
    if k==7: return f"{R(1,12)}:{R(0,59):02d}"
    if k==8: return f"{R(1,2)}{R(100000000,999999999)}"
    if k==9: return f"{R(1000,99999):,}.{R(0,99):02d}"
    if k==10: return f"({R(1,200)})"
    if k==11: return f"{R(1,60)}-{R(1,60)}"
    if k==12: return f"{R(1390,1450)}"
    return f"{R(0,9)}"
def n(): 
    s=num(); return a(s) if random.random()<.68 else s
def w(k): return random.choices(words,wt,k=k)
def tan(x):  # يومًا / يوماً
    if x.endswith("ا") and len(x)>3: return x[:-1]+("ًا" if random.random()<.6 else "اً")
    return x
before="المادة رقم الفصل الباب البند الفقرة صفحة العام سنة بتاريخ مبلغ قدره بقيمة خلال نسبة عدد هاتف جوال ص.ب الرمز فاتورة الطلب السجل العقد الهوية الإجمالي المجموع الكمية السعر الدرجة الوزن الطول العرض الارتفاع الضغط الحرارة السرعة المدة الساعة".split()
after="ريال ريالًا يومًا أيام شهرًا سنوات هـ م متر كم كجم درجة نقطة صفحات طالبًا موظفًا سم مم ساعة دقيقة % سنة ألف مليون".split()
punct=["،",".","؛",":","؟","!"," -"," –","،","."]
def line():
    k=random.random()
    if k<.40:
        s=random.choice(sents).split(); i=R(0,max(0,len(s)-6)); return " ".join(s[i:i+R(6,13)])
    if k<.52:
        x=[tan(y) for y in w(R(5,11))]
        for _ in range(R(1,2)): j=R(0,len(x)-1); x[j]+=random.choice(punct)
        if random.random()<.2: j=R(0,len(x)-2); x[j]=random.choice("(«[")+x[j]; x[j+1]+={"(":")","«":"»","[":"]"}[x[j][0]]
        return " ".join(x)
    if k<.80:
        x=[]
        for _ in range(R(2,4)):
            r=random.random()
            x.append(f"{random.choice(before)} {n()} {random.choice(after)}" if r<.4 else f"{' '.join(w(R(1,3)))} {n()}{random.choice(['','،','.',''])}" if r<.8 else f"{random.choice(before)}: {n()}")
        return " ".join(x)
    if k<.86: return "  ".join(n() for _ in range(R(3,7)))          # table rows
    if k<.94:
        t=random.choice(terms) if random.random()<.6 else random.choice(en).title() if random.random()<.4 else random.choice(en)
        x=w(R(2,5))+[random.choice([t,f"({t})",f"{t}،",t+" "+n()])]+w(R(1,4)); return " ".join(x)
    if k<.97: return " ".join(random.choice(["أ","ب","ج","د","A","B","C","D","a","b"])+random.choice([") ",". ","- "])+" ".join(w(R(1,3))) for _ in range(R(2,3)))
    x=random.choices(en,k=R(4,9)); x[0]=x[0].title(); return " ".join(x)+random.choice([".",",",":",""])+(" "+num() if random.random()<.4 else "")
for _ in range(N): print(line())
