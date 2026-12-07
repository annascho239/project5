#!/usr/bin/env python3
"""Export breakdown/breakdown.md to breakdown/breakdown.pdf.

A small converter for the Markdown subset the breakdown uses (headings, paragraphs, lists, images,
bold, italics, code, links), then Chrome prints the page to a letter-size PDF. The temporary HTML is
written next to the Markdown so its relative image paths work, and is removed afterwards.

Run from the project root:  python3 tools/make-breakdown-pdf.py
Needs Google Chrome (macOS path below).
"""
import html, os, re, subprocess, sys

SRC = os.path.join("breakdown", "breakdown.md")
OUT = os.path.join("breakdown", "breakdown.pdf")
TMP = os.path.join("breakdown", "_breakdown_print.html")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

CSS = """
@page { size: 8.5in 11in; margin: 0.7in 0.75in; }
* { box-sizing: border-box; }
body { margin: 0; font: 10.2pt/1.45 -apple-system, "Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif; color: #1b1b1b; }
h1 { font-size: 26pt; line-height: 1.1; margin: 4pt 0 6pt; color: #1b1f4b; }
h2 { font-size: 14pt; margin: 16pt 0 5pt; color: #3b2fa0; border-bottom: 1.5px solid #d9d5ff; padding-bottom: 3pt; break-after: avoid; }
p { margin: 0 0 7pt; }
ul, ol { margin: 0 0 7pt; padding-left: 18pt; }
li { margin: 0 0 4pt; }
a { color: #3b2fa0; word-break: break-all; }
code { font: 9pt ui-monospace, Menlo, monospace; background: #f1efff; padding: 0 2pt; border-radius: 2pt; }
figure { margin: 8pt 0 10pt; text-align: center; break-inside: avoid; }
figure img { max-width: 100%; max-height: 2.9in; border-radius: 6pt; }
figure.logo img { max-height: 1.6in; }
figcaption, p.caption { font-size: 8.8pt; color: #555; margin-top: 3pt; }
p.caption { text-align: center; }
hr { border: 0; border-top: 1px solid #ddd; margin: 12pt 0; }
"""


def inline(text):
    text = html.escape(text, quote=False)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![*\w])\*([^*\n]+)\*(?!\w)", r"<em>\1</em>", text)
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r'<a href="\2">\1</a>', text)
    text = re.sub(r'(?<!["=>])(https?://[^\s<)]+[^\s<).,;])', r'<a href="\1">\1</a>', text)
    return text


def convert(markdown):
    out, paragraph, items, ordered = [], [], [], False
    figures = 0

    def flush_paragraph():
        if paragraph:
            out.append("<p>" + "<br>".join(inline(line) for line in paragraph) + "</p>")
            paragraph.clear()

    def flush_list():
        nonlocal items
        if items:
            tag = "ol" if ordered else "ul"
            out.append(f"<{tag}>" + "".join(f"<li>{inline(item)}</li>" for item in items) + f"</{tag}>")
            items = []

    for raw in markdown.splitlines():
        line = raw.rstrip()
        image = re.fullmatch(r"!\[([^\]]*)\]\(([^)]+)\)", line.strip())
        bullet = re.match(r"^\s*[-*] (.*)", line)
        number = re.match(r"^\s*\d+\. (.*)", line)
        if image:
            flush_paragraph(); flush_list()
            figures += 1
            css = ' class="logo"' if figures == 1 else ""
            out.append(f'<figure{css}><img src="{html.escape(image.group(2))}" alt="{html.escape(image.group(1))}"></figure>')
        elif line.startswith("# "):
            flush_paragraph(); flush_list(); out.append(f"<h1>{inline(line[2:])}</h1>")
        elif line.startswith("## "):
            flush_paragraph(); flush_list(); out.append(f"<h2>{inline(line[3:])}</h2>")
        elif line.strip() == "---":
            flush_paragraph(); flush_list(); out.append("<hr>")
        elif bullet or number:
            flush_paragraph()
            is_ordered = bool(number)
            if items and is_ordered != ordered:
                flush_list()
            ordered = is_ordered
            items.append((number or bullet).group(1))
        elif not line.strip():
            flush_paragraph(); flush_list()
        elif re.fullmatch(r"\*[^*].*[^*]\*", line.strip()) and out and out[-1].startswith("<figure"):
            out.append('<p class="caption">' + inline(line.strip()) + "</p>")
        else:
            flush_list()
            paragraph.append(line)
    flush_paragraph(); flush_list()
    return "\n".join(out)


def main():
    with open(SRC, encoding="utf-8") as handle:
        body = convert(handle.read())
    page = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Outer Orbit — Project Breakdown</title><style>{CSS}</style></head><body>{body}</body></html>'
    with open(TMP, "w", encoding="utf-8") as handle:
        handle.write(page)
    try:
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=8000",
                        f"--print-to-pdf={OUT}", "file://" + os.path.abspath(TMP)], check=True, capture_output=True)
    finally:
        os.remove(TMP)  # the temporary file this script just made
    print(f"wrote {OUT} ({os.path.getsize(OUT)} bytes)")


if __name__ == "__main__":
    sys.exit(main())
