"""Replace the flat black background of each product image with a soft radial gradient
(pitch black at the edges, a lighter charcoal glow behind the product).

Originals are kept in source-images/products/ (copied there on first run) and every run
starts from them, so this is safe to re-run. The product itself is untouched: only the
background region connected to the image border (flood fill on near-black pixels) changes.

Run: python3 scripts/add_gradient.py
"""
import os
import shutil

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "products")
SRC = os.path.join(ROOT, "source-images", "products")

CENTER = (0.5, 0.46)      # glow centre, as a fraction of width / height
RADIUS = 0.62             # fraction of the image size where the glow fades to black
GLOW = np.array([62, 66, 72], dtype=np.float32)   # lightest shade, slightly cool charcoal
THRESH = 6                # pixels at or below this brightness can be background


def background_mask(rgb):
    lum = rgb.max(axis=2)
    dark = lum <= THRESH
    labels, _ = ndimage.label(dark)
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    border = border[border != 0]
    mask = np.isin(labels, border).astype(np.float32)
    # soften the edge so the product blends into the glow without a halo
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    return np.asarray(m, dtype=np.float32) / 255.0


def gradient(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((x / w) - CENTER[0]) ** 2 + ((y / h) - CENTER[1]) ** 2) / RADIUS
    t = np.clip(1.0 - d, 0.0, 1.0) ** 1.6   # eased falloff
    return t[..., None] * GLOW


def main():
    os.makedirs(SRC, exist_ok=True)
    for f in sorted(os.listdir(OUT)):
        if not f.endswith(".png"):
            continue
        src = os.path.join(SRC, f)
        if not os.path.exists(src):
            shutil.copy2(os.path.join(OUT, f), src)
        rgb = np.asarray(Image.open(src).convert("RGB"), dtype=np.float32)
        mask = background_mask(rgb)[..., None]
        g = gradient(*rgb.shape[:2])
        # background: gradient (keeps the faint floor reflection by adding it on top)
        out = rgb * (1 - mask) + np.clip(g + rgb, 0, 255) * mask
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(os.path.join(OUT, f), optimize=True)
        print(f, f"background {mask.mean():.0%}")


if __name__ == "__main__":
    main()
