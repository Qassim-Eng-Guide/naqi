"""One training page: render large, then shrink and age it the way scans and screens do."""
import subprocess, random, sys, os, io, re
import numpy as np
from PIL import Image, ImageFilter
part, parts, base = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]); PY=sys.executable
os.environ["OMP_THREAD_LIMIT"]="1"
fonts=[]
for l in open("fonts.list"):
    f,c=l.strip().split("|"); fonts+= [f]*(int(c)*2)
JOIN="بتثجحخسشصضطظعغفقكلمنهي"
def stretch(line, rnd):
    if rnd.random()>.09: return line
    def one(w):
        s=[i for i in range(len(w)-1) if w[i] in JOIN and "\u0621"<=w[i+1]<="\u064a" and not (w[i]=="ل" and w[i+1] in "اأإآ")]
        if not s or rnd.random()>.3: return w
        i=rnd.choice(s); return w[:i+1]+"ـ"*rnd.randint(1,3)+w[i+1:]
    return " ".join(one(w) for w in line.split(" "))
MAP=str.maketrans({"،":"٬","–":"—","ـ":"","٪":"%"})
for i,font in enumerate(fonts):
    if i%parts!=part: continue
    n=base+i; o=f"pages/p{n}"; rnd=random.Random(n); np.random.seed(n)
    if os.path.exists(o+".lstmf"): continue
    t=subprocess.run([PY,"text.py",str(n),"70"],capture_output=True,text=True).stdout.splitlines()
    open(o+".txt","w").write("\n".join(stretch(x,rnd) for x in t)+"\n")
    pt=rnd.choice([8,9,10,11,12,12,13,14,16,20])
    subprocess.run(["text2image",f"--fontconfig_tmpdir=/tmp/fc{part}","--fonts_dir=fonts",f"--font={font}",f"--text={o}.txt",f"--outputbase={o}",f"--ptsize={pt}","--xsize=5100","--ysize=6600","--margin=150",f"--leading={rnd.choice([30,50,70])}","--max_pages=1","--resolution=600","--degrade_image=false","--rotate_image=false","--strip_unrenderable_words=false"],capture_output=True)
    if not os.path.exists(o+".tif") or not os.path.getsize(o+".box"): print("skip",font); continue
    im=Image.open(o+".tif").convert("L"); dpi=rnd.choice([150,200,200,200,250,300]); k=dpi/600
    w,h=round(im.width*k),round(im.height*k); im=im.resize((w,h),Image.BOX if rnd.random()<.5 else Image.LANCZOS)
    kind=rnd.random()
    if kind>.4:
        im=im.filter(ImageFilter.GaussianBlur(rnd.uniform(.3,1.0)))
        a=np.asarray(im).astype(np.float32); ink=rnd.uniform(0,70); paper=rnd.uniform(200,255)
        a=ink+(paper-ink)*a/255
        if rnd.random()<.5: a=a+np.linspace(-1,1,w)[None,:]*rnd.uniform(-25,25)
        a+=np.random.normal(0,rnd.uniform(1,11),a.shape); im=Image.fromarray(np.clip(a,0,255).astype(np.uint8))
        if rnd.random()<.6:
            b=io.BytesIO(); im.save(b,"JPEG",quality=rnd.randint(28,75)); im=Image.open(b).convert("L")
        if rnd.random()<.15: im=im.point(lambda v:0 if v<rnd.choice([120,140,160]) else 255)
    im.save(o+".png",dpi=(dpi,dpi)); os.remove(o+".tif")
    out=[]
    for l in open(o+".box",encoding="utf8").read().split("\n"):
        m=re.match(r"^(.+?) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (\d+)$",l,re.S)
        if not m: continue
        c=m[1].translate(MAP) if m[1]!="\t" else m[1]
        if not c: continue
        x0,y0,x1,y1=[max(0,round(int(v)*k)) for v in m.groups()[1:5]]; out.append(f"{c} {x0} {y0} {max(x1,x0+1)} {max(y1,y0+1)} 0")
    open(o+".box","w",encoding="utf8").write("\n".join(out)+"\n")
    subprocess.run(["tesseract",o+".png",o,"--tessdata-dir","td","-l","Arabic","--psm","6","--dpi",str(dpi),"lstm.train"],capture_output=True)
