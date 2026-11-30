#!/usr/bin/env python3
"""Derive branding assets from the official logo.

The original supplied file is never modified. This script reads it and writes
derived variants into ``frontend/public/branding``.

Algorithm for background removal: the artwork is navy + gold on a flat white
background, so the alpha channel is derived from colour distance to white. This
preserves antialiased edges far better than a hard colour-key, and avoids the
white halo a naive threshold produces on dark themes.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BRANDING = ROOT / "frontend" / "public" / "branding"
ORIGINAL = BRANDING / "logo-original.jpg"

WHITE_THRESHOLD = 6          # channel value above which a pixel is pure background
EDGE_FEATHER = 34            # distance range over which alpha ramps 0 -> 255
NAVY_MAX_LUMA = 120          # pixels darker than this are considered "navy"
DARK_VARIANT_INK = (223, 231, 245)


def remove_white_background(image: Image.Image) -> Image.Image:
    image = image.convert("RGB")
    width, height = image.size
    pixels = image.load()
    out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    out_pixels = out.load()

    for y in range(height):
        for x in range(width):
            r, g, b = pixels[x, y]
            distance = 255 - min(r, g, b)
            if distance <= WHITE_THRESHOLD:
                continue
            alpha = min(255, int((distance - WHITE_THRESHOLD) * 255 / EDGE_FEATHER))
            out_pixels[x, y] = (r, g, b, alpha)
    return out


def trim(image: Image.Image, padding: int = 12) -> Image.Image:
    bbox = image.getbbox()
    if not bbox:
        return image
    left, top, right, bottom = bbox
    left = max(0, left - padding)
    top = max(0, top - padding)
    right = min(image.width, right + padding)
    bottom = min(image.height, bottom + padding)
    return image.crop((left, top, right, bottom))


def recolor_for_dark(image: Image.Image) -> Image.Image:
    """Keep gold, lift the navy ink so it stays legible on dark surfaces."""
    out = image.copy()
    pixels = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = pixels[x, y]
            if a == 0:
                continue
            luma = 0.299 * r + 0.587 * g + 0.114 * b
            is_gold = r > 140 and g > 90 and b < 120
            if luma < NAVY_MAX_LUMA and not is_gold:
                pixels[x, y] = (*DARK_VARIANT_INK, a)
    return out


def crop_emblem(image: Image.Image) -> Image.Image:
    """Top portion of the artwork: shield + circuit ring, without the wordmark."""
    top = 0
    bottom = int(image.height * 0.66)
    return image.crop((0, top, image.width, bottom))


def save_scaled(image: Image.Image, path: Path, width: int) -> None:
    if image.width != width:
        ratio = width / image.width
        height = max(1, round(image.height * ratio))
        image = image.resize((width, height), Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "PNG", optimize=True)


def main() -> int:
    if not ORIGINAL.exists():
        print(f"Original logo not found at {ORIGINAL}", file=sys.stderr)
        return 1

    original = Image.open(ORIGINAL)

    transparent = trim(remove_white_background(original))
    transparent.save(BRANDING / "logo-transparent.png", "PNG", optimize=True)
    save_scaled(transparent, BRANDING / "logo-full.png", 1200)
    save_scaled(transparent, BRANDING / "logo-full@512.png", 512)

    dark = trim(recolor_for_dark(remove_white_background(original)))
    dark.save(BRANDING / "logo-dark.png", "PNG", optimize=True)
    save_scaled(dark, BRANDING / "logo-dark@512.png", 512)

    emblem = trim(crop_emblem(remove_white_background(original)), padding=4)
    emblem.save(BRANDING / "logo-mark.png", "PNG", optimize=True)
    save_scaled(emblem, BRANDING / "logo-mark@256.png", 256)
    save_scaled(emblem, BRANDING / "logo-mark@64.png", 64)

    emblem_dark = trim(recolor_for_dark(crop_emblem(remove_white_background(original))), padding=4)
    emblem_dark.save(BRANDING / "logo-mark-dark.png", "PNG", optimize=True)

    # Favicons: square canvas around the mark, transparent background.
    for size in (16, 32, 48, 64, 180, 192, 512):
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        scale = int(size * 0.94)
        mark = emblem.copy()
        mark.thumbnail((scale, scale), Image.LANCZOS)
        canvas.paste(mark, ((size - mark.width) // 2, (size - mark.height) // 2), mark)
        canvas.save(BRANDING / f"favicon-{size}.png", "PNG", optimize=True)

    ico_source = emblem.copy()
    ico_source.thumbnail((256, 256), Image.LANCZOS)
    ico_source.save(BRANDING / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

    print("Branding assets written:")
    for path in sorted(BRANDING.iterdir()):
        print(f"  {path.name:28} {path.stat().st_size:>8,} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
