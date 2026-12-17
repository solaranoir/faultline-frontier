"""Compute the size-matched fallback faces in src/index.css (issue 259).

Each web font gets a local fallback face whose glyphs are scaled
(`size-adjust`) so a line of text is as wide as it will be once the web font
arrives, and whose vertical metrics (`ascent-override`, `descent-override`,
`line-gap-override`) put the baseline where the web font puts it. The swap
then changes glyph shapes but not line breaks. See docs/design/fonts.md,
"Size-matched fallbacks".

Method (the one Next.js, fontaine and Capsize use):

- Average advance width, in em, of each font over a corpus: every lesson
  title and summary in src/content/lessons, the text the trail cards show.
  For the variable fonts the width is measured at each weight the site uses,
  by instancing the `wght` axis.
- size-adjust = web average width / fallback average width.
- ascent-override = web hhea ascent / unitsPerEm / size-adjust, and the same
  for descent and line gap. (Chrome scales the override values by
  size-adjust, hence the division.) The three shipped fonts set
  USE_TYPO_METRICS and their typo and hhea values agree, so either table
  gives the same numbers.

The fallbacks are fonts that ship on macOS and Windows, with metric-compatible
twins on Linux (fonts-liberation, part of Playwright's Chromium dependencies):
Arial / Liberation Sans, Times New Roman / Liberation Serif,
Courier New / Liberation Mono. One set of numbers therefore fits all three.

Run (from the repository root; fontTools is not a project dependency):

    python3 -I -m venv .claude/scratch/venv
    .claude/scratch/venv/bin/pip install fonttools brotli
    .claude/scratch/venv/bin/python -I docs/design/font-fallback-metrics.py

Pass `--fallback-dir DIR` to read the fallback .ttf files from somewhere other
than macOS's /System/Library/Fonts/Supplemental.
"""

import argparse
import pathlib
import re

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
FONTS = ROOT / "public" / "fonts"

# (CSS family, web font file, weights the site uses, fallback .ttf per weight)
FACES = [
    (
        "Inter",
        "inter/inter-latin-wght-normal.woff2",
        {400: "Arial.ttf", 500: "Arial.ttf", 600: "Arial Bold.ttf", 700: "Arial Bold.ttf"},
    ),
    (
        "Fraunces",
        "fraunces/fraunces-latin-wght-normal.woff2",
        {400: "Times New Roman.ttf", 700: "Times New Roman Bold.ttf", 800: "Times New Roman Bold.ttf"},
    ),
    (
        "IBM Plex Mono",
        None,  # static files, one per weight (below)
        {400: "Courier New.ttf", 500: "Courier New.ttf"},
    ),
]
PLEX = {
    400: "ibm-plex-mono/ibm-plex-mono-latin-400-normal.woff2",
    500: "ibm-plex-mono/ibm-plex-mono-latin-500-normal.woff2",
}


def corpus() -> str:
    """Every lesson title and summary, joined by spaces."""
    text = []
    pattern = re.compile(r'^\s*(?:title|summary):\s*"((?:[^"\\]|\\.)*)"', re.MULTILINE)
    for path in sorted((ROOT / "src" / "content" / "lessons").glob("*.ts")):
        source = re.sub(r":\s*\n\s*\"", ': "', path.read_text(encoding="utf-8"))
        text.extend(match.group(1) for match in pattern.finditer(source))
    if not text:
        raise SystemExit("no lesson titles or summaries found")
    return " ".join(text)


def average_width(font: TTFont, text: str) -> float:
    """Mean advance width of the text's characters, in em."""
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    widths = [hmtx[cmap[ord(c)]][0] for c in text if ord(c) in cmap]
    return sum(widths) / len(widths) / font["head"].unitsPerEm


def at_weight(path: pathlib.Path, weight: int) -> TTFont:
    font = TTFont(path)
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": weight})
    return font


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--fallback-dir", default="/System/Library/Fonts/Supplemental")
    args = parser.parse_args()
    fallback_dir = pathlib.Path(args.fallback_dir)
    text = corpus()
    print(f"corpus: {len(text)} characters of lesson titles and summaries\n")
    for family, file, weights in FACES:
        for weight, fallback_file in weights.items():
            web = at_weight(FONTS / (file or PLEX[weight]), weight)
            fallback = TTFont(fallback_dir / fallback_file)
            size_adjust = average_width(web, text) / average_width(fallback, text)
            upm = web["head"].unitsPerEm
            hhea = web["hhea"]
            ascent = hhea.ascent / upm / size_adjust
            descent = -hhea.descent / upm / size_adjust
            line_gap = hhea.lineGap / upm / size_adjust
            print(
                f"{family} {weight} vs {fallback_file}: "
                f"size-adjust: {size_adjust * 100:.2f}%; "
                f"ascent-override: {ascent * 100:.2f}%; "
                f"descent-override: {descent * 100:.2f}%; "
                f"line-gap-override: {line_gap * 100:.2f}%"
            )


if __name__ == "__main__":
    main()
