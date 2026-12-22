#!/bin/bash
# Trains models/Arabic.traineddata further. Took 90 minutes on two cores.
#
# Needs: tesseract with its training tools, Python with wordfreq, numpy, Pillow and fontTools,
#   fonts/           the fonts named in fonts.list (from the Debian packages fonts-kacst,
#                    fonts-arabeyes, fonts-hosny-amiri, fonts-sil-*, fonts-noto-* and others)
#   sentences/*.txt  ordinary Arabic text, one paragraph a line
#   td/              Arabic.traineddata from tessdata_best/script
#
# The model has no Arabic comma, dash or percent sign, so pages.py teaches it to write
# "٬", "—" and "%" for them and src/ocr.js turns them back.
set -e
cd "$(dirname "$0")"
mkdir -p pages out
python3 fonts.py
combine_tessdata -e td/Arabic.traineddata Arabic.lstm
python3 pages.py 0 2 20000 & python3 pages.py 1 2 20000 & wait
ls "$PWD"/pages/*.lstmf | shuf --random-source=<(yes) > all.list
head -20 all.list > eval.list; tail -n +21 all.list > train.list
lstmtraining --model_output out/ar --continue_from Arabic.lstm --traineddata td/Arabic.traineddata \
  --train_listfile train.list --eval_listfile eval.list --learning_rate 0.0002 --max_iterations 14000 --max_image_MB 3000
best=$(ls out/ar_[0-9]*.checkpoint | sort -t_ -k2 -n | head -1)
lstmtraining --stop_training --convert_to_int --continue_from "$best" --traineddata td/Arabic.traineddata --model_output full.traineddata
combine_tessdata -u full.traineddata slim.
rm -f slim.*dawg*
combine_tessdata slim.
cp slim.traineddata ../../models/Arabic.traineddata
