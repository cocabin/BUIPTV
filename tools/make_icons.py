"""Draws app/icon.png (80x80) and app/largeIcon.png (130x130): a blue-violet tile with a light ray and a play mark.
python tools/make_icons.py   (needs Pillow)"""
import os
from PIL import Image, ImageDraw, ImageFilter

APP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app")


def icon(size):
    s = size * 4  # draw large, then downscale for smooth edges
    grad = Image.new("RGBA", (s, s))
    px = grad.load()
    a, b = (0x3D, 0x8B, 0xFF), (0x7A, 0x5C, 0xFF)  # --accent, --accent2 in style.css
    for y in range(s):
        for x in range(s):
            t = (x + y) / (2 * s)
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s - 1, s - 1), radius=s // 4.5, fill=255)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(grad, (0, 0), mask)
    glow = Image.new("RGBA", (s, s), (0, 0, 0, 0))  # soft light behind the play mark
    ImageDraw.Draw(glow).ellipse((s * .18, s * .18, s * .82, s * .82), fill=(255, 255, 255, 70))
    out = Image.alpha_composite(out, glow.filter(ImageFilter.GaussianBlur(s / 14)))
    d = ImageDraw.Draw(out)
    d.polygon([(s * .38, s * .28), (s * .38, s * .72), (s * .76, s * .50)], fill=(255, 255, 255, 255))
    return out.resize((size, size), Image.LANCZOS)


icon(80).save(os.path.join(APP, "icon.png"))
icon(130).save(os.path.join(APP, "largeIcon.png"))
print("icons written")
