"""Turn the chrome logo on the navy tablet and troche bases into an engraved, same-colour logo,
like the oral minoxidil tablet (Pat, Nov 6 2026: "more subtle, engraved look").

The chrome inlay is found as low-saturation bright pixels on the navy surface. Its own light and
shade (the bevel) is kept, but recoloured to the navy around it at low contrast, so the mark reads
as pressed into the tablet rather than a metal badge.

Writes source-images/bases/<base>-engraved.png. label_renders.py uses these.
Run: python3 scripts/engrave_bases.py
"""
import os

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASES = os.path.join(ROOT, "source-images", "bases")
# region holding the logo on each base (x0, y0, x1, y1)
BOX = {"tablet": (420, 380, 620, 640), "troche": (420, 390, 620, 650)}


# front-face light (Pat, Nov 6: "too dark, light the front like minoxidil"):
# centre and radius of the face, and how much brighter its centre gets
FACE = {"tablet": dict(c=(512, 540), r=230, top=740), "troche": dict(c=(512, 545), r=240, top=742)}
GAIN = 0.85     # +100% at the face centre, easing off toward the edges
LIFT = 0.6      # gamma below 1 opens up the deep navy shadows


def relight(a, base):
    f = FACE[base]
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy = f["c"]
    # light from slightly above front, like the minoxidil render
    r2 = ((xx - cx) ** 2 + (yy - (cy - 40)) ** 2) / float(f["r"] ** 2)
    gain = 1 + GAIN * np.exp(-r2 * 1.1)
    gain[yy > f["top"]] = 1 + (gain[yy > f["top"]] - 1) * 0.35   # floor reflection: much less
    lum = a.max(axis=2, keepdims=True) / 255.0
    lifted = 255 * np.power(np.clip(a / 255.0, 0, 1), LIFT)
    obj = np.clip((lum - 0.03) / 0.05, 0, 1)        # leave the black background black
    out = a + (lifted - a) * obj * (gain[..., None] - 1) / GAIN
    return (out * gain[..., None] ** 0.5).clip(0, 255)


def engrave(base):
    a = np.asarray(Image.open(os.path.join(BASES, base + ".png")).convert("RGB")).astype(float)
    x0, y0, x1, y1 = BOX[base]
    hsv = cv2.cvtColor(a.astype("uint8"), cv2.COLOR_RGB2HSV).astype(float)
    s, v = hsv[..., 1], hsv[..., 2]
    chrome = (s < 70) & (v > 70)
    mask = np.zeros(chrome.shape, "uint8")
    mask[y0:y1, x0:x1] = chrome[y0:y1, x0:x1].astype("uint8") * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), "uint8"))
    mask_d = cv2.dilate(mask, np.ones((3, 3), "uint8"))
    # navy surface under the logo
    bg = cv2.inpaint(a.astype("uint8"), mask_d, 9, cv2.INPAINT_TELEA).astype(float)
    bg = cv2.GaussianBlur(bg, (0, 0), 2)
    lum = cv2.cvtColor(a.astype("uint8"), cv2.COLOR_RGB2GRAY).astype(float)
    m = mask_d > 0
    mean = lum[m].mean()
    # bevel shading, brighter than the surface as if a light shines on the marks; about 0.7 (shadow side) to 1.27 (lit edge)
    shade = np.clip(1.25 + (lum - mean) / 255 * 1.2, 0.8, 1.9)   # marks catch the light
    out = a.copy()
    alpha = cv2.GaussianBlur((mask_d > 0).astype(float), (0, 0), 0.8)[..., None]
    # light catching the cut edges: the logo's own bevel highlights, added back as a pale navy glow
    tint = np.array([0.80, 0.88, 1.0])
    glint = np.clip(lum - mean, 0, None)[..., None] * 0.55 * tint
    rec = bg * shade[..., None] + glint + 14 * tint
    out = out * (1 - alpha) + rec * alpha
    # no relight: Pat, Nov 6, "washed out, keep the tablet's own colour, light only the marks"
    Image.fromarray(out.clip(0, 255).astype("uint8")).save(os.path.join(BASES, base + "-engraved.png"))
    print("engraved", base, int(m.sum()), "px")


if __name__ == "__main__":
    for b in BOX:
        engrave(b)
