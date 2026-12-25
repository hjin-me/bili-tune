#!/usr/bin/env python3
"""Generate BiliTune's app icon (PNG + macOS .icns) with Pillow."""
from pathlib import Path
import shutil
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)
SIZE = 1024


def gradient():
    yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    t = np.clip((xx + yy) / (2 * SIZE - 2), 0, 1)
    starts = np.array([255, 154, 111], dtype=np.float32)   # #FF9A6F
    middle = np.array([255, 123, 131], dtype=np.float32)   # #FF7B83
    end = np.array([244, 91, 156], dtype=np.float32)       # #F45B9C
    rgb = np.empty((SIZE, SIZE, 3), dtype=np.float32)
    lower = t < 0.55
    a = t / 0.55
    b = (t - 0.55) / 0.45
    rgb[lower] = starts + (middle - starts) * a[lower, None]
    rgb[~lower] = middle + (end - middle) * b[~lower, None]
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("RGBA")


def rounded_mask(box, radius):
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=radius, fill=255)
    return mask


def main():
    # Subtle macOS-style shadow underneath the squircle.
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((104, 122, 920, 944), radius=198, fill=(0, 0, 0, 96))
    shadow = shadow.filter(ImageFilter.GaussianBlur(26))

    icon = gradient()
    # Gentle gloss from the top-left.
    gloss = np.zeros((SIZE, SIZE, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    strength = np.clip(1 - (xx + yy) / (SIZE * 0.85), 0, 1) * 64
    gloss[..., 0:3] = 255
    gloss[..., 3] = strength.astype(np.uint8)
    layer = Image.fromarray(gloss, "RGBA")
    box = (96, 96, 928, 928)
    mask = rounded_mask(box, 198)
    icon = Image.composite(Image.alpha_composite(icon, layer), Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)), mask)

    draw = ImageDraw.Draw(icon)
    # Four equalizer bars, bottom-aligned, matching the in-app brand mark.
    bars = [
        (306, 568, 376, 708),
        (438, 472, 508, 708),
        (570, 388, 640, 708),
        (702, 510, 772, 708),
    ]
    for bar in bars:
        draw.rounded_rectangle(bar, radius=35, fill=(41, 18, 27, 255))
    # The little warm pin-light from the logo.
    draw.ellipse((716, 242, 782, 308), fill=(255, 246, 236, 255))

    final = Image.alpha_composite(shadow, icon)
    final.save(ASSETS / "icon.png")

    # Build the .iconset and .icns for the macOS bundle.
    iconset = ASSETS / "icon.iconset"
    if iconset.exists():
        shutil.rmtree(iconset)
    iconset.mkdir()
    for size in (16, 32, 128, 256, 512):
        small = final.resize((size, size), Image.LANCZOS)
        small.save(iconset / f"icon_{size}x{size}.png")
        large = final.resize((size * 2, size * 2), Image.LANCZOS)
        large.save(iconset / f"icon_{size}x{size}@2x.png")
    subprocess.run(["iconutil", "-c", "icns", str(iconset), "-o", str(ASSETS / "icon.icns")], check=True)
    print("Generated", ASSETS / "icon.png")
    print("Generated", ASSETS / "icon.icns")


if __name__ == "__main__":
    main()
