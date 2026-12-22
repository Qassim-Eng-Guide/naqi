# Third-party work in this repository

| Part | Where | Licence |
|-|-|-|
| [pdf.js](https://github.com/mozilla/pdf.js) 6.5.438, minified, with the changes described below | `vendor/pdfjs` | Apache-2.0 |
| Character maps, standard fonts and image decoders shipped with pdf.js | `vendor/pdfjs/cmaps`, `standard_fonts`, `wasm` | see the licence files in each folder |
| [tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 and its WebAssembly build of [Tesseract](https://github.com/tesseract-ocr/tesseract) | `vendor/tesseract` | Apache-2.0, with one change described below |
| [fflate](https://github.com/101arrowz/fflate) 0.8.4 | `vendor/fflate.js` | MIT |
| [Tesseract models](https://github.com/tesseract-ocr/tessdata_best) `script/Arabic` and `eng` | `models` | Apache-2.0 |
| Letter statistics computed from [wordfreq](https://github.com/rspeer/wordfreq) | `src/text/model.js` | CC BY-SA 4.0 |
| [IBM Plex Sans Arabic](https://github.com/IBM/plex) | `web/fonts` | SIL Open Font License 1.1 |

**Changes to pdf.js.** The worker passes `/ActualText` on with the marked-content operator, because Chrome and Google Docs keep the letters of Arabic ligatures there. Both files begin with two functions that phones on iOS 16 lack. The worker also refuses font tables, colour meshes and compressed data without end, which small hostile files use to hang a reader, and reports a picture that is too large instead of dropping it silently.

**Change to tesseract.js.** The worker named a model that arrives as data by its data instead of by its code; it now uses the code.

`tools/vendor.mjs` applies all of these.

**Changes to the models.** The word lists were removed, which makes them small and no less accurate. `Arabic.traineddata` was then trained further, from the official `script/Arabic` model, on 430 computer-made pages (sentences from Arabic Wikipedia and words from wordfreq, set in 40 fonts and aged like scans), because the original cannot read Arabic digits (٠١٢٣٤٥٦٧٨٩) and lacks the Arabic comma.
