#!/usr/bin/env python3
"""
Generates 3 rich 512x512 album cover JPEGs for starter tracks so users can
immediately see how real track cover art renders vs tracks without cover art.
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COVERS_DIR = os.path.join(PROJECT_ROOT, "android", "assets", "www", "img", "covers")
os.makedirs(COVERS_DIR, exist_ok=True)


def make_synthwave_cover(path):
    sz = 512
    img = Image.new("RGB", (sz, sz), (14, 10, 34))
    draw = ImageDraw.Draw(img)
    # Dusk sky gradient
    for y in range(sz):
        t = y / sz
        r = int(18 + 140 * (t ** 1.6))
        g = int(12 + 35 * t)
        b = int(48 + 95 * (1 - abs(t - 0.5) * 1.4))
        draw.line([(0, y), (sz, y)], fill=(min(255, r), min(255, g), min(255, b)))

    # Retro sun with horizontal slices
    sun_r = 118
    cx, cy = sz // 2, int(sz * 0.46)
    sun = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(sun)
    for dy in range(-sun_r, sun_r):
        y = cy + dy
        norm = (dy + sun_r) / (2 * sun_r)
        if norm > 0.52 and (dy % 14) < 5:
            continue
        w = int(math.sqrt(max(0, sun_r * sun_r - dy * dy)))
        col = (255, int(215 - 145 * norm), int(70 + 95 * norm), 255)
        sdraw.line([(cx - w, y), (cx + w, y)], fill=col)
    img = Image.alpha_composite(img.convert("RGBA"), sun).convert("RGB")
    draw = ImageDraw.Draw(img)

    # Horizon mountains + neon grid
    horizon = int(sz * 0.62)
    mtn = [
        (0, horizon),
        (70, horizon - 46),
        (145, horizon - 18),
        (230, horizon - 68),
        (315, horizon - 24),
        (410, horizon - 58),
        (512, horizon - 14),
        (512, horizon),
    ]
    draw.polygon(mtn, fill=(18, 12, 38))
    draw.rectangle([(0, horizon), (sz, sz)], fill=(12, 8, 28))

    # Perspective neon grid lines
    for i in range(-8, 9):
        x_top = cx + i * 18
        x_bot = cx + i * 95
        draw.line([(x_top, horizon), (x_bot, sz)], fill=(195, 55, 255), width=2)
    for j in range(1, 9):
        yy = horizon + int(((j / 8.0) ** 1.9) * (sz - horizon))
        draw.line([(0, yy), (sz, yy)], fill=(0, 210, 255), width=2)

    img.save(path, "JPEG", quality=90)


def make_aurora_cover(path):
    sz = 512
    img = Image.new("RGB", (sz, sz), (6, 16, 28))
    draw = ImageDraw.Draw(img)
    for y in range(sz):
        t = y / sz
        draw.line(
            [(0, y), (sz, y)],
            fill=(int(6 + 10 * t), int(18 + 38 * (1 - t)), int(34 + 52 * (1 - t))),
        )

    ribbon = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(ribbon)
    for x in range(0, sz, 3):
        wave1 = int(sz * 0.34 + 48 * math.sin(x * 0.016) + 22 * math.cos(x * 0.031))
        rdraw.line([(x, wave1 - 75), (x, wave1 + 45)], fill=(0, 230, 175, 115), width=3)
        wave2 = int(sz * 0.44 + 40 * math.cos(x * 0.013))
        rdraw.line([(x, wave2 - 55), (x, wave2 + 40)], fill=(59, 130, 246, 95), width=3)
    ribbon = ribbon.filter(ImageFilter.GaussianBlur(radius=14))
    img = Image.alpha_composite(img.convert("RGBA"), ribbon).convert("RGB")
    draw = ImageDraw.Draw(img)

    # Snowy fjord silhouette + reflection lake
    lake_y = int(sz * 0.72)
    peaks = [
        (0, lake_y),
        (95, lake_y - 95),
        (190, lake_y - 38),
        (310, lake_y - 115),
        (430, lake_y - 52),
        (512, lake_y - 80),
        (512, lake_y),
    ]
    draw.polygon(peaks, fill=(10, 22, 36))
    for y in range(lake_y, sz):
        t = (y - lake_y) / (sz - lake_y)
        draw.line(
            [(0, y), (sz, y)],
            fill=(int(8 + 8 * t), int(48 * (1 - t * 0.6)), int(58 * (1 - t * 0.4))),
        )
    img.save(path, "JPEG", quality=90)


def make_lofi_cover(path):
    sz = 512
    img = Image.new("RGB", (sz, sz), (34, 20, 42))
    draw = ImageDraw.Draw(img)
    for y in range(sz):
        t = y / sz
        draw.line(
            [(0, y), (sz, y)],
            fill=(int(44 + 65 * t), int(24 + 28 * t), int(58 + 32 * (1 - t))),
        )
    # Warm glowing window / moon & rain streaks
    glow = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    gdraw.ellipse((280, 75, 420, 215), fill=(255, 182, 115, 220))
    gdraw.ellipse((250, 45, 450, 245), fill=(255, 120, 160, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=8))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    draw = ImageDraw.Draw(img)

    # Cozy rain diagonal droplets
    for i in range(65):
        rx = (i * 79) % sz
        ry = (i * 113) % sz
        draw.line([(rx, ry), (rx - 14, ry + 34)], fill=(255, 215, 235), width=2)

    # Vinyl sleeve silhouette at bottom
    draw.rounded_rectangle((56, 330, 246, 470), radius=18, fill=(24, 15, 32), outline=(255, 150, 185), width=3)
    draw.ellipse((180, 350, 300, 465), fill=(16, 12, 22), outline=(255, 182, 115), width=3)
    draw.ellipse((228, 396, 252, 420), fill=(255, 120, 160))

    img.save(path, "JPEG", quality=90)


if __name__ == "__main__":
    make_synthwave_cover(os.path.join(COVERS_DIR, "cover_neon.jpg"))
    make_aurora_cover(os.path.join(COVERS_DIR, "cover_aurora.jpg"))
    make_lofi_cover(os.path.join(COVERS_DIR, "cover_lofi.jpg"))
    print("Generated 3 album cover JPEGs!")
