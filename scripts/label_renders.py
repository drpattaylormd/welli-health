"""Add product names to the blank-label Higgsfield renders (nasal spray and cream jar).

Bases (photoreal, blank label) live in source-images/bases/: spray.png (Spray B) and jar.png
(Jar A), troche.png (navy troche), generated in Higgsfield from the BPC-157 vial render on Nov 6 2026. Labeled
images go to source-images/products/<slug>.png; add_gradient.py then writes the final
images into assets/products/.

Tablets and troches use the *-engraved bases from engrave_bases.py (logo and name pressed in,
like oral minoxidil; Pat, Nov 6 2026).

Run: python3 scripts/engrave_bases.py && python3 scripts/label_renders.py && python3 scripts/add_gradient.py
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASES = os.path.join(ROOT, "source-images", "bases")
OUT = os.path.join(ROOT, "source-images", "products")
BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
WHITE = (236, 236, 236)
GREY = (168, 174, 178)

# slug -> (base, lines, small subline)
LABELS = {
    "pt-141": ("spray", ["PT-141"], "NASAL SPRAY"),
    "oxytocin": ("spray", ["OXYTOCIN"], "NASAL SPRAY"),
    "spark-spray": ("spray", ["SPARK SPRAY"], "PT-141 / OXYTOCIN"),
    "semax": ("spray", ["SEMAX"], "NASAL SPRAY"),
    "semax-selank": ("spray", ["SEMAX / SELANK"], "NASAL SPRAY"),
    "testosterone-cream": ("jar-relaid", ["TESTOSTERONE CREAM"], None),
    # Olympus family and VAST are Strive flex-dose tablets (navy pressed tablet); the rest are troches
    "olympus-max": ("tablet-engraved", ["OLYMPUS MAX"], None),
    "olympus-peak": ("tablet-engraved", ["OLYMPUS PEAK"], None),
    "olympus-max-peak": ("tablet-engraved", ["OLYMPUS PEAK MAX"], None),
    "vast": ("tablet-engraved", ["VAST"], None),
    "endurapro": ("tablet-engraved", ["ENDURAPRO"], None),
    # topical minoxidil/finasteride: dropper bottle (Higgsfield Dropper A, Nov 6 2026)
    "topical-minoxidil-finasteride": ("dropper", ["MINOXIDIL", "FINASTERIDE"], "TOPICAL SOLUTION"),
    "rapid-response": ("troche-engraved", ["RAPID RESPONSE"], None),
    "deep-connect": ("troche-engraved", ["DEEP CONNECT"], None),
    "desire-plus": ("troche-engraved", ["DESIRE PLUS"], None),
    "pt-141-troche": ("troche-engraved", ["PT-141"], None),
}

# label geometry measured on the bases: centre x, first text line y, max text width
GEOM = {
    "spray": dict(cx=512, y=694, max_w=232, size=32, sub=15),
    "jar-relaid": dict(cx=512, y=691, max_w=440, size=30, sub=15),
    "troche-engraved": dict(cx=511, y=664, max_w=286, size=26, sub=15),
    "tablet-engraved": dict(cx=510, y=646, max_w=262, size=25, sub=15),
    "dropper": dict(cx=512, y=678, max_w=270, size=30, sub=15),
}


def relay_jar():
    """The jar render's mark leaves no room for a name, so rebuild its label band from a
    clean strip of the same render and set the mark 26% smaller and higher."""
    a = np.asarray(Image.open(os.path.join(BASES, "jar.png")).convert("RGB")).astype(float)
    x0, x1, y0, y1 = 440, 584, 515, 722          # mark box with margin
    band_top, band_bot = 510, 733
    clean = a[722:730].mean(axis=0)               # clean label row below the mark
    out = a.copy()
    out[band_top:band_bot, 236:788] = clean[236:788]
    crop = a[y0:y1, x0:x1]
    alpha = np.clip((crop - clean[x0:x1][None]).max(axis=2).clip(0) / 45.0, 0, 1)
    s = 0.74
    size = (int((x1 - x0) * s), int((y1 - y0) * s))
    mk = Image.fromarray(crop.astype(np.uint8)).resize(size, Image.LANCZOS)
    al = Image.fromarray((alpha * 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    res = Image.fromarray(out.astype(np.uint8))
    res.paste(mk, (512 - mk.width // 2, band_top + 16), al)
    res.save(os.path.join(BASES, "jar-relaid.png"))


def fit(draw, text, size, max_w):
    while size > 14:
        f = ImageFont.truetype(BOLD, size)
        if draw.textlength(text, font=f) <= max_w:
            return f
        size -= 1
    return ImageFont.truetype(BOLD, size)


def engraved_text(img, g, lines):
    """Name pressed into the tablet, like oral minoxidil: the letters catch the light (a light tint
    of the tablet colour) with a 1 px shadow on the upper edge of the cut; the tablet stays its own navy."""
    a = np.asarray(img).astype(float)
    cx, y = g["cx"], g["y"]
    surf = a[y - 6:y + 40, cx - 150:cx + 150].reshape(-1, 3).mean(axis=0)
    fill = tuple(int(min(255, c)) for c in (surf * 2.3 + 45)) + (245,)
    shade = tuple(int(c) for c in (surf * 0.4)) + (255,)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for ln in lines:
        f = fit(d, ln, g["size"], g["max_w"])
        x = cx - d.textlength(ln, font=f) / 2
        d.text((x - 1, y - 1), ln, font=f, fill=shade)
        d.text((x, y), ln, font=f, fill=fill)
        y += f.size + 6
    layer = layer.filter(ImageFilter.GaussianBlur(0.5))
    img.paste(layer, (0, 0), layer)
    return img


def label(base, lines, sub):
    g = GEOM[base]
    img = Image.open(os.path.join(BASES, base + ".png")).convert("RGB")
    if base.endswith("-engraved"):
        return engraved_text(img, g, lines)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    y = g["y"]
    for ln in lines:
        f = fit(d, ln, g["size"], g["max_w"])
        w = d.textlength(ln, font=f)
        d.text((g["cx"] - w / 2, y), ln, font=f, fill=WHITE + (255,))
        y += f.size + 6
    if sub:
        fs = ImageFont.truetype(BOLD, g["sub"])
        d.text((g["cx"] - d.textlength(sub, font=fs) / 2, y + 4), sub, font=fs, fill=GREY + (255,))
    # very slight softening so printed text sits in the render instead of on top of it
    layer = layer.filter(ImageFilter.GaussianBlur(0.4))
    img.paste(layer, (0, 0), layer)
    return img


# The spray render fills the frame top to bottom (nozzle ~23 px from the top), so after
# labeling it is scaled down and moved so it sits like the vials: nozzle near y 130,
# bottle base near the vials' floor line, centred left to right.
REFRAME = {
    "spray": dict(scale=0.84, top=111),
    # object box (top, bottom) on the base render, excluding the floor reflection
    "jar-relaid": dict(scale=1.0, obj=(326, 776)),
    "tablet-engraved": dict(scale=1.15, obj=(335, 740)),
    "troche-engraved": dict(scale=1.15, obj=(350, 738)),
    "dropper": dict(scale=0.92, obj=(68, 810)),
}
MID_Y = 472     # vertical centre of the vial renders (cap top 128, base 815)


def reframe(img, base):
    r = REFRAME.get(base)
    if not r:
        return img
    w = int(img.width * r["scale"])
    small = img.resize((w, w), Image.LANCZOS)
    canvas = Image.new("RGB", img.size, (0, 0, 0))
    if "top" in r:
        canvas.paste(small, ((img.width - w) // 2, r["top"]))
    else:
        cy = sum(r["obj"]) / 2
        oy = int(round(MID_Y - r["scale"] * cy))
        ox = int(round(img.width / 2 - r["scale"] * img.width / 2))
        canvas.paste(small, (ox, oy))
    return canvas


def main():
    os.makedirs(OUT, exist_ok=True)
    relay_jar()
    for slug, (base, lines, sub) in LABELS.items():
        reframe(label(base, lines, sub), base).save(os.path.join(OUT, slug + ".png"), optimize=True)
        print("labeled", slug)


if __name__ == "__main__":
    main()
