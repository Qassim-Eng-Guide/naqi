# naqi

Turns your files into clean text for AI assistants, Arabic first: PDF, Word, PowerPoint, Excel, scanned pages and photos. Ask a question and it picks only the passages that hold the answer, with page numbers, so you don't send the whole file.

Everything runs on your device. No file and no text is uploaded.

**Try it:** https://mansouer-dev.github.io/naqi/

[العربية](README.md)

![The page after reading an example file](docs/page.png)

## Why

- Text copied from Arabic PDFs is often reversed, broken into loose letters, or has its numbers turned around.
- Automatic numbering in Word is not stored as text, so extractors lose question numbers and answer letters.
- Sending a whole file with every question spends your usage and slows the answer.

## What it reads

| Kind | Formats | What you get |
|-|-|-|
| PDF | digital, scanned or both | reading order, vowel marks, tables, answer choices, headings, without hidden white text |
| Word | docx, doc, odt, rtf | automatic numbers, equations as LaTeX, tables, notes, text boxes |
| PowerPoint | pptx, ppt, odp | slides in reading order, speaker notes, chart data |
| Excel | xlsx, xls, ods, csv | every sheet with its tables, dates and percentages as shown |
| Pictures | jpg, png, webp and others | text by OCR, also from phone photos with shadows or tilt |
| Others | epub, html, txt, srt, zip | the text without the clutter |

The page needs a browser from 2023 or later. It was tried on Chrome 109, on current Chrome, on Firefox and on WebKit, the engine of Safari; the command line was tried on Windows and Linux. GitHub repeats these checks with every change.

## What it saves

| The example file, 10 pages | Tokens |
|-|-|
| the whole text with every question | about 1,930 |
| the question with its passages | about 400 |

The mean of 12 questions, counted with GPT's tokenizer; the passages held the answer every time (`tests/files/questions.json`). The longer the file, the larger the difference: a question stays near 2,500 tokens however long the file is, and you can lower or raise that limit.

## Command line

Needs [Node](https://nodejs.org) 20.16 or later and [Git](https://git-scm.com). Without Git, write `https://github.com/mansouer-dev/naqi/archive/refs/heads/main.tar.gz` in place of `github:mansouer-dev/naqi`.

```bash
npx github:mansouer-dev/naqi file.pdf -o file.md
npx github:mansouer-dev/naqi ask file.pdf "What is the notice period?" --prompt
```

## With any assistant

**On a chat site or app:** copy the question with its passages and paste it. It was tried on ChatGPT and Gemini, and since it is plain text it suits the others too. Where messages are limited in length, cut the text into parts.

**In a program that speaks MCP,** the assistant opens the file itself and reads only the part it needs. Add this to the program's MCP settings, with your own folder:

```json
{
  "mcpServers": {
    "naqi": { "command": "npx", "args": ["-y", "github:mansouer-dev/naqi", "mcp", "/path/to/folder"] }
  }
}
```

For Codex, in `~/.codex/config.toml`:

```toml
[mcp_servers.naqi]
command = "npx"
args = ["-y", "github:mansouer-dev/naqi", "mcp", "/path/to/folder"]
```

- On Windows write the path with forward slashes: `C:/Users/name/Documents`. If your program does not find `npx`, use `cmd` as the command and start the arguments with `"/c", "npx"`.
- The connection was tried with Claude Code, Gemini CLI (once it trusts the folder), Qwen Code, OpenCode and Codex. The server speaks both generations of the protocol: the versions with a handshake up to 2025-11-25, and 2026-07-28.

## Privacy and security

- The page talks to no other site, and its content security policy keeps it so even if a file tries. It stores neither your files nor their text.
- Nothing inside a file is ever run: no scripts, links or macros.
- A file made to hang the program or fill the memory is given up with a clear message, and the next one is read.
- Over MCP the server only reads, and only in the folders you name. It opens no hidden files such as `.env` and nothing that is not a document. The passages it reads are sent to the assistant you use.
- The command line keeps what it read for a month in `~/.cache/naqi`, for your account only, to save reading it again. Files with a password are not kept, and `--no-cache` turns this off.
- A file from someone else may hold orders meant for an assistant. A question copied with its passages begins by telling the assistant not to follow them, but check its answer when you do not know the source.

## As a library

```js
import { readFile, toMarkdown } from "naqi-reader";
import { env } from "naqi-reader/node"; // or "naqi-reader/browser"

const doc = await readFile(bytes, "file.pdf", env());
toMarkdown(doc);
doc.pages[0].source; // "text", "ocr", "picture", "unreadable" or "empty"
```

## Accuracy

| Test | Result |
|-|-|
| Digital PDF: 14 Arabic articles, each drawn in three ways | 0.03% to 0.33% of letters wrong |
| Pictures of pages: 8 pages in 4 conditions (clean, scanned, phone photo, dark) | 3.1% to 3.6% of letters wrong |
| A table of numbers as a picture | 42 of 42 Arabic numbers (٠١٢٣) and 41 of 42 Latin ones right |
| Numbers within the pictured pages themselves | 61 of 75 right on clean pages and 53 of 75 in phone photos; most of the lost ones are small question numbers in coloured circles |
| 1,277 PDF files from the test suites of pdf.js, docling and arafix | 1,262 opened; the rest have a password (12) or are damaged (3) |
| 3,077 Office files from the test suites of LibreOffice, Apache POI and docling | 2,992 opened; the rest are password-protected, empty, damaged, older than Office 95 or made to hang programs |

The articles come from the [arafix](https://github.com/bio-colab/arafix) test set. The pictured pages were kept out of training. To measure your own files: `node tools/accuracy.mjs folder`.

The Arabic OCR model is Tesseract's `script/Arabic` trained further here, because the original reads no Arabic digits. `tools/train` has the scripts.

## Limits

- OCR makes mistakes, above all in Quranic verses, decorative type and faint pictures. Pages read by OCR are marked, and a button shows the original beside the text.
- No handwriting, and no explanation of figures. Pictures above 150 megapixels are not read.
- Office files with a password are not opened. PDF files are, once you enter the password.
- xlsb and files older than Office 95 are not supported.
- Search matches words and their forms, not meaning.
- Token counts are estimates and differ between assistants.

## Development

```bash
npm install
npm start      # the page at http://localhost:8080
npm test
node tools/pack.mjs hosted   # a copy of the page for hosts that refuse some file types
```

The engine in `src/` is plain JavaScript with no build step; the page is in `web/`.

## Support

Free, with no ads. If it helped you, pass the link on, star this repository, or follow Mansour on X: [@mansouer_](https://x.com/mansouer_).

## Licence

© 2026 Mansour.

Code: [MIT](LICENSE). Bundled libraries, models and fonts keep their own licences: [THIRD_PARTY.md](THIRD_PARTY.md).
