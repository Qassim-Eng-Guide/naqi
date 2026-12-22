"""Many Arabic fonts lack Latin digits or brackets. Copies them in from Liberation."""
import glob,os,io
from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools import subset
from fontTools.merge import Merger
need=set(range(0x21,0x7f))|{0xd7,0xb0,0x2014,0x2013,0xab,0xbb}
serif="/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"; sans=serif.replace("Serif","Sans")
n=0
for f in sorted(glob.glob("fonts/*.ttf")):
    try:
        t=TTFont(f)
        if "glyf" not in t: continue
        have=set(t.getBestCmap()); miss=need-have
        if len(miss)<8: continue
        src=sans if any(k in f for k in("Titr","Homa","Digital","Screen","Office","KacstOne","Kufi")) else serif
        d=TTFont(src); s=subset.Subsetter(subset.Options(layout_features=[],notdef_outline=True,glyph_names=False,hinting=False)); s.populate(unicodes=miss); s.subset(d)
        for k in("GSUB","GPOS","GDEF","kern","DSIG","fpgm","prep","cvt "): 
            if k in d: del d[k]
        scale_upem(d,t["head"].unitsPerEm); b=io.BytesIO(); d.save(b); b.seek(0)
        for k in("DSIG","kern","fpgm","prep","cvt ","LTSH","VDMX","hdmx","gasp","meta","PfEd","FFTM","BDF ","morx","mort","feat","prop"):
            if k in t: del t[k]
        a=io.BytesIO(); t.save(a); a.seek(0)
        m=Merger().merge([a,b]); m["name"]=t["name"]; m.save(f+".new"); os.replace(f+".new",f); n+=1
    except Exception as e: print("fail",os.path.basename(f),repr(e)[:90])
print("patched",n)
