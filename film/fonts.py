"""The site's fonts in the weights that the film uses.  python3 film/fonts.py site/fonts OUT   (needs fonttools and brotli)"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

source, out = sys.argv[1:]
for file, at, name, family in [
    ("newsreader", {"wght": 440, "opsz": 72}, "serif", "GivenSerif"),
    ("inter", {"wght": 400}, "sans", "GivenSans"),
    ("inter", {"wght": 600}, "sansb", "GivenSansBold"),
    ("jetbrains-mono", {"wght": 420}, "mono", "GivenMono"),
    ("jetbrains-mono", {"wght": 700}, "monob", "GivenMonoBold"),
]:
    font = instantiateVariableFont(TTFont(f"{source}/{file}.woff2"), at)
    font.flavor = None
    for record in font["name"].names:
        if record.nameID in (1, 4, 6, 16):
            record.string = family
        if record.nameID in (2, 17):
            record.string = "Regular"
    font.save(f"{out}/{name}.ttf")
