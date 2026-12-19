#!/usr/bin/env python3
"""Generate the launcher icons for the Android build (no PIL required)."""
import os
import struct
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def write_png(path, size, rows):
    raw = b"".join(b"\x00" + bytes(v for px in row for v in px) for row in rows)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw, 9))
           + chunk(b"IEND", b""))
    with open(path, "wb") as fh:
        fh.write(png)


def icon(size):
    rows = []
    for y in range(size):
        row = []
        for x in range(size):
            u = (x + 0.5) / size * 2.0 - 1.0
            v = (y + 0.5) / size * 2.0 - 1.0

            # deep space backdrop with a warm glow behind the crystal
            d = (u * u + (v + 0.15) * (v + 0.15)) ** 0.5
            glow = max(0.0, 1.0 - d / 1.25) ** 2
            r = int(9 + 120 * glow * 0.55)
            g = int(12 + 55 * glow * 0.55)
            b = int(24 + 26 * glow * 0.55)

            # faceted crystal (diamond)
            k = abs(u) * 1.05 + abs(v) * 0.92
            if k < 0.66:
                t = max(0.0, min(1.0, (0.66 - k) / 0.18))       # edge softness
                light = max(0.0, min(1.0, 0.55 - v * 0.75))     # lit from above
                r = int(r + (255 - r) * t * (0.55 + 0.45 * light))
                g = int(g + (150 - g) * t * (0.35 + 0.55 * light))
                b = int(b + (46 - b) * t * (0.30 + 0.30 * light))
                # inner core
                if k < 0.26:
                    c = max(0.0, min(1.0, (0.26 - k) / 0.14))
                    r = int(r + (255 - r) * c)
                    g = int(g + (238 - g) * c)
                    b = int(b + (170 - b) * c)
                # facet split
                if abs(abs(u) - abs(v)) < 0.035:
                    r, g, b = int(r * 0.72), int(g * 0.72), int(b * 0.78)

            row.append((max(0, min(255, r)), max(0, min(255, g)),
                        max(0, min(255, b)), 255))
        rows.append(row)
    return rows


def main():
    for density, size in SIZES.items():
        out = os.path.join(HERE, "res", "mipmap-" + density)
        os.makedirs(out, exist_ok=True)
        path = os.path.join(out, "ic_launcher.png")
        write_png(path, size, icon(size))
        print("wrote", path, size)


if __name__ == "__main__":
    main()
