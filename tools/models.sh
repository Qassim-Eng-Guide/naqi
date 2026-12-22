#!/bin/sh
# Rebuilds models/eng.traineddata from the official Tesseract model, without its word list:
# 0.4 MB instead of 4. models/Arabic.traineddata comes from tools/train/train.sh.
# Needs combine_tessdata (package tesseract-ocr).
set -e
cd "$(dirname "$0")/.."
work=$(mktemp -d)
curl -fsSL -o "$work/eng.src" https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata
combine_tessdata -u "$work/eng.src" "$work/eng."
rm -f "$work/eng."*dawg* "$work/eng.config"
combine_tessdata "$work/eng."
cp "$work/eng.traineddata" models/eng.traineddata
rm -r "$work"
