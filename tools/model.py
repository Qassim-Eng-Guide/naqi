"""Builds src/text/model.js: letter statistics that tell real text from a broken text layer.

Word frequencies come from wordfreq (Robyn Speer, CC BY-SA 4.0). pip install wordfreq
"""
import math, re, unicodedata
from collections import Counter
from wordfreq import top_n_list, word_frequency

AR = " ءابتثجحخدذرزسشصضطظعغفقكلمنهوي"
FA = " ءابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی"
LA = " abcdefghijklmnopqrstuvwxyz"
FOLD = str.maketrans("أإآٱىةؤئ", "ااااي" + "هوي")
DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

def clean(word, letters):
    word = re.sub("[\u064b-\u065f\u0670\u0640]", "", word)
    if letters is LA:
        word = "".join(c for c in unicodedata.normalize("NFD", word.lower()) if not unicodedata.combining(c))
    elif letters is AR:
        word = word.translate(FOLD)
    else:
        word = word.translate(str.maketrans("أإآٱىيةؤئك", "اااا" + "ییهوی" + "ک"))
    return word if word and all(c in letters for c in word) else None

def table(langs, letters, n):
    count = Counter()
    for lang in langs:
        for w in top_n_list(lang, n):
            f = word_frequency(w, lang) ** 0.6
            w = clean(w, letters)
            if w:
                s = "  " + w + " "
                for i in range(len(s) - 2):
                    count[s[i:i + 3]] += f
    k = len(letters)
    out = []
    small = min(count.values()) * 0.5
    for a in letters:
        for b in letters:
            row = [count[a + b + c] for c in letters]
            total = sum(row)
            # Back off to the pair when a triple is rare.
            pair = [sum(count[x + b + c] for x in letters) for c in letters]
            pt = sum(pair) + small * k
            for r, p in zip(row, pair):
                q = 0.8 * (r / total if total else 0) + 0.2 * (p + small) / pt
                out.append(DIGITS[min(63, round(-math.log2(q) * 4))])
    return "".join(out)

js = ["// Letter statistics, built by tools/model.py from wordfreq (CC BY-SA 4.0). Do not edit.", ""]
for name, langs, letters, n in (("arabic", ["ar"], AR, 80000), ("persian", ["fa"], FA, 40000), ("latin", ["en", "fr", "es", "de", "tr"], LA, 40000)):
    t = table(langs, letters, n)
    js.append(f'export const {name} = {{ letters: "{letters}", bits: "{t}" }};')
open(__file__.replace("tools/model.py", "src/text/model.js"), "w").write("\n".join(js) + "\n")
