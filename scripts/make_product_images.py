"""Create product images for catalog items that have no render.

Copies the closest existing render from ~/livevital-product-assets/products,
covers the old label text with a per-row interpolated patch sampled from the
label itself, and draws the new name in the same position. Originals are never
modified. Existing renders are copied to dist/assets/products/<slug>.png.

Run: python3 scripts/make_product_images.py
"""
import json
import os
import shutil

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HOME = os.path.expanduser("~")
SRC = os.path.join(HOME, "livevital-product-assets", "products")
CATALOG = os.path.join(HOME, "livevital-product-assets", "catalog.json")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "products")

BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
REG = "/System/Library/Fonts/Supplemental/Arial.ttf"

# Base render profiles. rect = old text area to cover (x0, y0, x1, y1).
# refl = reflected text area to cover (or None).
BASES = {
    "vial": dict(rect=(376, 668, 648, 768), refl=None, vertical_fill=True, text_box=(392, 676, 632, 756), max_w=226, one=47, two=33,
                 color=(236, 236, 236), font=BOLD, mode="plain"),
    "troche": dict(rect=(390, 704, 634, 744), refl=(380, 880, 644, 930), max_w=230, one=27, two=19, two_dy=10,
                   color=(205, 207, 210), font=REG, mode="spaced"),
    "tablet": dict(rect=(394, 706, 632, 744), inpaint=True, text_box=(392, 704, 634, 744), refl=(380, 896, 644, 940), max_w=228, one=27, two=22,
                   color=(104, 106, 108), font=BOLD, mode="engraved"),
    "capsule": dict(rect=(488, 553, 530, 760), refl=(484, 880, 534, 1024), max_w=190, one=40, two=30,
                    color=(18, 18, 18), font=BOLD, mode="vertical"),
}

PLAN = {
    "testosterone-injections": ("testosterone-cypionate.png", "vial", "TESTOSTERONE"),
    "olympus": ("anastrozole.png", "troche", "OLYMPUS"),
    "olympus-plus": ("anastrozole.png", "troche", "OLYMPUS +"),
    "olympus-peak": ("anastrozole.png", "troche", "OLYMPUS PEAK"),
    "olympus-max-peak": ("anastrozole.png", "troche", "OLYMPUS\nMAX PEAK"),
    "vast": ("anastrozole.png", "troche", "VAST"),
    "olympus-max": ("anastrozole.png", "troche", "OLYMPUS MAX"),
    "rapid-response": ("anastrozole.png", "troche", "RAPID\nRESPONSE"),
    "deep-connect": ("anastrozole.png", "troche", "DEEP\nCONNECT"),
    "desire-plus": ("anastrozole.png", "troche", "DESIRE PLUS"),
    "spark-spray": ("nad.png", "vial", "SPARK\nSPRAY"),
    "endurapro": ("tadalafil.png", "capsule", "ENDURAPRO"),
    "enclomiphene": ("sildenafil.png", "capsule", "ENCLOMIPHENE"),
    "pt-141": ("mots-c.png", "vial", "PT-141\nNASAL SPRAY"),
    "oxytocin": ("hcg.png", "vial", "OXYTOCIN\nNASAL SPRAY"),
    "pt-141-injection": ("mots-c.png", "vial", "PT-141"),
    "oral-bpc-157": ("sildenafil.png", "capsule", "BPC-157"),
    "oral-kpv": ("tadalafil.png", "capsule", "KPV"),
    "sermorelin": ("tesamorelin.png", "vial", "SERMORELIN"),
    "klow": ("glow.png", "vial", "KLOW"),
    "semax": ("bpc-157.png", "vial", "SEMAX\nNASAL SPRAY"),
    "semax-selank": ("cjc-1295-ipamorelin.png", "vial", "SEMAX\nSELANK"),
    "oral-minoxidil": ("enclomiphene.png", "tablet", "MINOXIDIL"),
    "topical-minoxidil-finasteride": ("glutathione.png", "vial", "MINOXIDIL\nFINASTERIDE"),
}


def cover(arr, rect):
    """Replace rect with a per-row linear blend of the pixels just outside it."""
    x0, y0, x1, y1 = rect
    h, w, _ = arr.shape
    y1 = min(y1, h)
    for y in range(y0, y1):
        left = arr[y, max(x0 - 4, 0):x0 - 1].mean(axis=0)
        right = arr[y, x1 + 1:min(x1 + 4, w)].mean(axis=0)
        t = np.linspace(0, 1, x1 - x0)[:, None]
        arr[y, x0:x1] = left * (1 - t) + right * t
    return arr


def vcover(arr, rect):
    """Replace rect with a per-column linear blend of the rows just above and below it."""
    x0, y0, x1, y1 = rect
    top = arr[y0 - 4:y0 - 1, x0:x1].mean(axis=0)
    bot = arr[y1 + 1:y1 + 4, x0:x1].mean(axis=0)
    t = np.linspace(0, 1, y1 - y0)[:, None, None]
    arr[y0:y1, x0:x1] = top[None] * (1 - t) + bot[None] * t
    return arr


def inpaint(arr, rect):
    """Inpaint engraved text inside rect (text found as local contrast)."""
    import cv2
    img = arr.clip(0, 255).astype("uint8")
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(float)
    smooth = cv2.GaussianBlur(gray, (0, 0), 6)
    mask = np.zeros(gray.shape, "uint8")
    x0, y0, x1, y1 = rect
    sub = np.abs(gray - smooth)[y0:y1, x0:x1] > 5
    mask[y0:y1, x0:x1] = sub.astype("uint8") * 255
    mask = cv2.dilate(mask, np.ones((5, 5), "uint8"))
    out = cv2.inpaint(img, mask, 7, cv2.INPAINT_TELEA)
    return out.astype(float)


def text_size(draw, txt, font, spacing=0):
    b = draw.textbbox((0, 0), txt, font=font)
    return b[2] - b[0] + spacing * max(len(txt) - 1, 0), b[3] - b[1], b


def fit(draw, lines, path, start, max_w, spacing=0):
    size = start
    while size > 8:
        font = ImageFont.truetype(path, size)
        if all(text_size(draw, ln, font, spacing)[0] <= max_w for ln in lines):
            return font
        size -= 1
    return ImageFont.truetype(path, 8)


def draw_line(draw, cx, cy, txt, font, fill, spacing=0):
    w, h, b = text_size(draw, txt, font, spacing)
    x = cx - w / 2
    y = cy - h / 2 - b[1]
    if spacing:
        for ch in txt:
            draw.text((x, y), ch, font=font, fill=fill)
            x += draw.textbbox((0, 0), ch, font=font)[2] + spacing
    else:
        draw.text((x, y), txt, font=font, fill=fill)


def render(base_file, kind, label):
    prof = BASES[kind]
    im = Image.open(os.path.join(SRC, base_file)).convert("RGB")
    arr = np.asarray(im).astype(float)
    if prof.get("inpaint"):
        arr = inpaint(arr, prof["rect"])
        if prof["refl"]:
            arr = inpaint(arr, prof["refl"])
    else:
        arr = vcover(arr, prof["rect"]) if prof.get("vertical_fill") else cover(arr, prof["rect"])
        if prof["refl"]:
            arr = cover(arr, prof["refl"])
    im = Image.fromarray(arr.clip(0, 255).astype("uint8"))
    # soften the patch edges very slightly
    x0, y0, x1, y1 = prof["rect"]
    if not prof.get("vertical_fill") and not prof.get("inpaint"):
        patch = im.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(1.2))
        im.paste(patch, (x0, y0))
    x0, y0, x1, y1 = prof.get("text_box", prof["rect"])

    lines = label.split("\n")
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    spacing = 3 if prof["mode"] == "spaced" else 0

    if prof["mode"] == "vertical":
        # capsule: text runs bottom-to-top, drawn on a temp canvas then rotated
        length = y1 - y0 - 12
        canvas = Image.new("RGBA", (length + 40, 80), (0, 0, 0, 0))
        d = ImageDraw.Draw(canvas)
        font = fit(d, lines, prof["font"], prof["one"], min(prof["max_w"], length))
        draw_line(d, canvas.width / 2, canvas.height / 2, lines[0], font, prof["color"] + (255,))
        rot = canvas.rotate(90, expand=True, resample=Image.BICUBIC)
        # anchor text toward the bottom end like the originals
        tw = text_size(d, lines[0], font)[0]
        top = int(y1 - 8 - tw / 2 - rot.height / 2)
        im.paste(rot, (int(cx - rot.width / 2), top), rot)
        return im

    d = ImageDraw.Draw(im)
    if len(lines) == 1:
        font = fit(d, lines, prof["font"], prof["one"], prof["max_w"], spacing)
        positions = [cy]
    else:
        font = fit(d, lines, prof["font"], prof["two"], prof["max_w"], spacing)
        lh = text_size(d, "H", font)[1]
        gap = lh * 0.55
        total = lh * len(lines) + gap * (len(lines) - 1)
        start = cy - total / 2 + lh / 2 + prof.get("two_dy", 0)
        positions = [start + i * (lh + gap) for i in range(len(lines))]

    for ln, py in zip(lines, positions):
        if prof["mode"] == "engraved":
            draw_line(d, cx + 1, py + 1, ln, font, (250, 250, 250), spacing)
            draw_line(d, cx, py, ln, font, prof["color"], spacing)
        else:
            draw_line(d, cx, py, ln, font, prof["color"], spacing)
    return im


ZOOM = {"anastrozole.png", "enclomiphene.png"}  # small round renders: crop in so they read at card size


def zoom(im):
    return im.crop((172, 280, 852, 960)).resize((1024, 1024), Image.LANCZOS)


def main():
    # nasal sprays and the cream jar are Higgsfield renders labeled by label_renders.py
    from label_renders import LABELS as SPRAYS
    os.makedirs(OUT, exist_ok=True)
    catalog = json.load(open(CATALOG))
    for p in catalog:
        if p["slug"] in SPRAYS:
            continue
        dst = os.path.join(OUT, p["slug"] + ".png")
        if p["image"]:
            if p["image"] in ZOOM:
                zoom(Image.open(os.path.join(SRC, p["image"])).convert("RGB")).save(dst, optimize=True)
            else:
                shutil.copyfile(os.path.join(SRC, p["image"]), dst)
        else:
            base, kind, label = PLAN[p["slug"]]
            im = render(base, kind, label)
            if base in ZOOM:
                im = zoom(im)
            im.save(dst, optimize=True)
            print("made", p["slug"], "from", base)


if __name__ == "__main__":
    main()
