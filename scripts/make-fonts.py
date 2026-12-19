# Rebuilds public/fonts/ from the @fontsource-variable packages.
#   pip install fonttools brotli && python3 scripts/make-fonts.py
# Only needed if you change which widths/weights the site uses.
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

A = "node_modules/@fontsource-variable/archivo/files/"
I = "node_modules/@fontsource-variable/instrument-sans/files/"

def make(src, dst, limits=None, unicodes=None):
    font = TTFont(src)
    if limits:
        font = instancer.instantiateVariableFont(font, limits)
    if unicodes:
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["*"]
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=unicodes)
        sub.subset(font)
    font.flavor = "woff2"
    font.save(dst)
    print("wrote", dst)

ARCHIVO = {"wdth": (62, 100), "wght": (600, 900)}
make(A + "archivo-latin-wdth-normal.woff2", "public/fonts/archivo-latin.woff2", ARCHIVO)
make(A + "archivo-latin-ext-wdth-normal.woff2", "public/fonts/archivo-rupee.woff2", ARCHIVO, [0x20B9])
make(I + "instrument-sans-latin-wght-normal.woff2", "public/fonts/instrument-latin.woff2")
make(I + "instrument-sans-latin-ext-wght-normal.woff2", "public/fonts/instrument-rupee.woff2", None, [0x20B9])
