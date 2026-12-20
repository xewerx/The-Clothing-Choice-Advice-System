#!/usr/bin/env python3
"""Generates the flat outfit illustrations used by the demo seed (backend/seed/images).

Run:  python3 backend/scripts/generate-seed-images.py   (requires Pillow)
The images are committed, so this only needs to run when outfits are changed.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

W, H = 600, 800
CX = W // 2
OUT = Path(__file__).resolve().parent.parent / "seed" / "images"

SKIN = ["#f1c7a5", "#d9a07a", "#a8714f", "#7a4a2e", "#f5d6c0"]
HAIR = ["#2b1d14", "#6b4226", "#c99a4b", "#111111", "#8a3b1f"]


def hexrgb(h):
    if isinstance(h, tuple):
        return h
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def shade(color, f):
    r, g, b = hexrgb(color)
    if f < 1:
        return (int(r * f), int(g * f), int(b * f))
    return tuple(min(255, int(c + (255 - c) * (f - 1))) for c in (r, g, b))


def pattern_tile(base, kind, accent):
    tile = Image.new("RGB", (W, H), hexrgb(base))
    d = ImageDraw.Draw(tile)
    if kind == "stripes":
        for x in range(0, W, 22):
            d.rectangle([x, 0, x + 7, H], fill=hexrgb(accent))
    elif kind == "checks":
        for x in range(0, W, 36):
            d.rectangle([x, 0, x + 10, H], fill=hexrgb(accent))
        for y in range(0, H, 36):
            d.rectangle([0, y, W, y + 10], fill=hexrgb(accent))
    elif kind == "dots":
        for y in range(0, H, 26):
            for x in range((y // 26 % 2) * 13, W, 26):
                d.ellipse([x, y, x + 8, y + 8], fill=hexrgb(accent))
    return tile


def fill(img, polys, color, pattern=None, accent="#ffffff", outline=True):
    mask = Image.new("L", (W, H), 0)
    md = ImageDraw.Draw(mask)
    for p in polys:
        if p[0] == "ellipse":
            md.ellipse(p[1], fill=255)
        else:
            md.polygon(p, fill=255)
    src = pattern_tile(color, pattern, accent) if pattern else Image.new("RGB", (W, H), hexrgb(color))
    img.paste(src, (0, 0), mask)
    if outline:
        edge = mask.filter(ImageFilter.FIND_EDGES)
        img.paste(Image.new("RGB", (W, H), shade(color, 0.62)), (0, 0), edge)


def background(img, o):
    d = ImageDraw.Draw(img)
    top, bottom = hexrgb(o["wall"]), hexrgb(shade(o["wall"], 0.85))
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    if o.get("scene") == "fitting":  # fitting room curtain
        for x in range(0, W, 40):
            d.rectangle([x, 0, x + 20, 640], fill=shade(o["wall"], 0.92))
        d.rectangle([0, 0, W, 14], fill=(120, 120, 120))
    elif o.get("scene") == "mirror":  # mirror frame at home
        d.rounded_rectangle([90, 30, 510, 690], radius=200, outline=hexrgb("#c8a96a"), width=14)
    d.rectangle([0, 690, W, H], fill=shade(o["floor"], 1.0))
    d.line([(0, 690), (W, 690)], fill=shade(o["floor"], 0.8), width=3)
    # soft floor shadow
    sh = Image.new("L", (W, H), 0)
    ImageDraw.Draw(sh).ellipse([200, 690, 400, 730], fill=110)
    img.paste(Image.new("RGB", (W, H), (0, 0, 0)), (0, 0), sh.filter(ImageFilter.GaussianBlur(10)))


def figure(img, o):
    d = ImageDraw.Draw(img)
    skin, hair = o["skin"], o["hair"]
    top, bottom = o["top"], o.get("bottom")
    long_hair = o.get("long_hair", False)

    # hair behind head
    if long_hair:
        fill(img, [[(250, 120), (350, 120), (365, 290), (235, 290)]], hair)
    if top["type"] == "hoodie":
        fill(img, [("ellipse", [235, 175, 365, 265])], top["color"])

    # legs (skin) – visible under skirts / shorts / dresses
    fill(img, [[(240, 470), (296, 470), (290, 700), (250, 700)], [(304, 470), (360, 470), (350, 700), (310, 700)]], skin)

    # bottoms
    bt = bottom["type"] if bottom else None
    if bt in ("trousers", "jeans"):
        fill(img, [[(226, 465), (302, 465), (296, 700), (238, 700)], [(298, 465), (374, 465), (362, 700), (304, 700)]],
             bottom["color"], bottom.get("pattern"), bottom.get("accent", "#ffffff"))
        if bt == "jeans":
            d.line([(300, 470), (300, 520)], fill=shade(bottom["color"], 0.7), width=2)
            d.line([(240, 485), (285, 485)], fill=hexrgb("#e3b04b"), width=2)
            d.line([(315, 485), (360, 485)], fill=hexrgb("#e3b04b"), width=2)
    elif bt == "shorts":
        fill(img, [[(226, 465), (302, 465), (300, 575), (234, 575)], [(298, 465), (374, 465), (366, 575), (300, 575)]], bottom["color"])
    elif bt == "skirt":
        length = bottom.get("length", 600)
        fill(img, [[(228, 462), (372, 462), (400, length), (200, length)]], bottom["color"], bottom.get("pattern"),
             bottom.get("accent", "#ffffff"))

    # shoes
    for x0 in (228, 302):
        fill(img, [("ellipse", [x0, 690, x0 + 70, 718])], o.get("shoes", "#222222"))

    # arms
    sleeve_len = 480 if top["type"] not in ("tshirt",) else 330
    if top["type"] == "dress" and top.get("sleeveless"):
        sleeve_len = 0
    arms_skin = [[(200, 245), (172, 255), (150, 470), (182, 476), (212, 300)], [(400, 245), (428, 255), (450, 470), (418, 476), (388, 300)]]
    fill(img, arms_skin, skin)
    for side in (-1, 1):
        hx = CX + side * 134
        fill(img, [("ellipse", [hx - 18, 462, hx + 18, 500])], skin)
    if sleeve_len:
        t = (sleeve_len - 245) / (470 - 245)
        def lerp(a, b):
            return (int(a[0] + (b[0] - a[0]) * t), int(a[1] + (b[1] - a[1]) * t))
        left = [(200, 238), (168, 250), lerp((168, 250), (148, 470)), lerp((214, 300), (184, 476)), (216, 300)]
        right = [(400, 238), (432, 250), lerp((432, 250), (452, 470)), lerp((386, 300), (416, 476)), (384, 300)]
        fill(img, [left, right], top.get("sleeve", top["color"]), top.get("pattern"), top.get("accent", "#ffffff"))

    # neck + head
    fill(img, [[(284, 190), (316, 190), (318, 235), (282, 235)]], skin)
    fill(img, [("ellipse", [252, 98, 348, 202])], skin)
    # hair on top
    fill(img, [[(250, 150), (252, 118), (275, 96), (325, 96), (348, 118), (350, 150), (330, 122), (270, 122)]], hair)
    # face
    d.ellipse([280, 145, 288, 153], fill=(40, 30, 30))
    d.ellipse([312, 145, 320, 153], fill=(40, 30, 30))
    d.arc([287, 160, 313, 182], start=20, end=160, fill=(150, 70, 70), width=3)

    # torso
    tt = top["type"]
    hem = {"coat": 590, "dress": top.get("length", 620)}.get(tt, 480)
    if tt == "dress":
        torso = [(205, 238), (395, 238), (378, 455), (top.get("flare", 410), hem), (600 - top.get("flare", 410), hem), (222, 455)]
    elif tt == "coat":
        torso = [(198, 236), (402, 236), (392, hem), (208, hem)]
    else:
        torso = [(200, 238), (400, 238), (378, hem), (222, hem)]
    if tt == "dress" and top.get("sleeveless"):
        torso[0], torso[1] = (225, 238), (375, 238)
        fill(img, [[(225, 238), (205, 245), (215, 260)]], skin, outline=False)
    fill(img, [torso], top["color"], top.get("pattern"), top.get("accent", "#ffffff"))

    if tt in ("blazer", "coat"):
        inner = top.get("inner", "#ffffff")
        fill(img, [[(282, 236), (318, 236), (300, 340)]], inner)
        if top.get("tie"):
            fill(img, [[(294, 240), (306, 240), (310, 330), (300, 345), (290, 330)]], top["tie"])
        fill(img, [[(282, 236), (255, 250), (292, 360)], [(318, 236), (345, 250), (308, 360)]], shade(top["color"], 0.85))
        d.line([(300, 345), (300, hem)], fill=shade(top["color"], 0.6), width=2)
        for y in (380, 425) if tt == "blazer" else (330, 400, 470, 540):
            d.ellipse([306, y, 316, y + 10], fill=shade(top["color"], 0.5))
        if tt == "coat":
            d.line([(225, hem - 60), (375, hem - 60)], fill=shade(top["color"], 0.75), width=3)
    elif tt == "shirt":
        fill(img, [[(280, 232), (300, 262), (300, 236)], [(320, 232), (300, 262), (300, 236)]], top.get("collar", "#ffffff"))
        for y in range(280, hem, 40):
            d.ellipse([297, y, 303, y + 6], fill=shade(top["color"], 0.55))
        if top.get("tie"):
            fill(img, [[(295, 258), (305, 258), (310, 380), (300, 395), (290, 380)]], top["tie"])
    elif tt == "sweater":
        for y in range(hem - 22, hem, 6):
            d.line([(224, y), (376, y)], fill=shade(top["color"], 0.8), width=2)
        d.arc([270, 220, 330, 255], start=0, end=180, fill=shade(top["color"], 0.7), width=6)
        if top.get("motif"):
            for i, x in enumerate(range(240, 370, 26)):
                d.polygon([(x, 340), (x + 10, 320), (x + 20, 340)], fill=hexrgb(top["motif"]))
    elif tt == "hoodie":
        d.line([(288, 240), (286, 300)], fill=(240, 240, 240), width=3)
        d.line([(312, 240), (314, 300)], fill=(240, 240, 240), width=3)
        d.rounded_rectangle([250, 390, 350, 450], radius=12, outline=shade(top["color"], 0.7), width=3)
    elif tt == "tshirt":
        d.arc([272, 222, 328, 256], start=0, end=180, fill=shade(top["color"], 0.7), width=4)
        if top.get("print"):
            d.ellipse([270, 300, 330, 360], fill=hexrgb(top["print"]))
    elif tt == "dress" and top.get("belt"):
        d.rectangle([220, 440, 380, 455], fill=hexrgb(top["belt"]))

    if o.get("bag"):
        d.line([(205, 245), (420, 470)], fill=hexrgb(o["bag"]), width=4)
        fill(img, [[(400, 440), (455, 440), (460, 500), (395, 500)]], o["bag"])


OUTFITS = {
    "white-shirt-navy-trousers": dict(wall="#e9e4dc", floor="#b9a58c", scene="fitting", skin=SKIN[0], hair=HAIR[1],
        top=dict(type="shirt", color="#f8f8f8", collar="#ffffff"), bottom=dict(type="trousers", color="#24324f"), shoes="#1a1a1a"),
    "grey-suit-blue-tie": dict(wall="#dfe5ea", floor="#8f8f8f", scene="mirror", skin=SKIN[0], hair=HAIR[0],
        top=dict(type="blazer", color="#7a7f87", inner="#ffffff", tie="#2856a8"), bottom=dict(type="trousers", color="#6f747c"), shoes="#2a1a10"),
    "grey-hoodie-jeans": dict(wall="#efe9f3", floor="#c9b79c", scene="mirror", skin=SKIN[2], hair=HAIR[3],
        top=dict(type="hoodie", color="#9aa0a6"), bottom=dict(type="jeans", color="#3e5f8a"), shoes="#f2f2f2"),
    "red-evening-dress": dict(wall="#f3e6e3", floor="#a8836a", scene="mirror", skin=SKIN[4], hair=HAIR[2], long_hair=True,
        top=dict(type="dress", color="#c0172f", sleeveless=True, length=680, flare=430), shoes="#c0172f"),
    "green-christmas-sweater": dict(wall="#f1ece2", floor="#9c7b5b", scene="mirror", skin=SKIN[0], hair=HAIR[2],
        top=dict(type="sweater", color="#1f6b45", motif="#f4f4f4"), bottom=dict(type="trousers", color="#3b3b3b"), shoes="#5a3a22"),
    "camel-coat": dict(wall="#e7e7e7", floor="#9a9a9a", scene="fitting", skin=SKIN[1], hair=HAIR[0], long_hair=True,
        top=dict(type="coat", color="#c19a6b", inner="#f0ead6"), bottom=dict(type="trousers", color="#2c2c2c"), shoes="#2c2c2c"),
    "checked-skirt-cream-sweater": dict(wall="#f6eee8", floor="#b4987c", scene="mirror", skin=SKIN[4], hair=HAIR[4], long_hair=True,
        top=dict(type="sweater", color="#efe3cc"), bottom=dict(type="skirt", color="#8c2a2a", pattern="checks", accent="#2d2d4a", length=610), shoes="#3a2a1a"),
    "white-tee-jeans": dict(wall="#e8f0f2", floor="#b0a090", scene="mirror", skin=SKIN[1], hair=HAIR[1], long_hair=True,
        top=dict(type="tshirt", color="#fafafa", print="#f2a541"), bottom=dict(type="jeans", color="#4a6fa5"), shoes="#ffffff", bag="#8b5a2b"),
    "navy-blazer-pencil-skirt": dict(wall="#e4e8ef", floor="#8b8b8b", scene="fitting", skin=SKIN[1], hair=HAIR[0], long_hair=True,
        top=dict(type="blazer", color="#1f2d4d", inner="#f5f5f5"), bottom=dict(type="skirt", color="#1f2d4d", length=590), shoes="#111111"),
    "little-black-dress": dict(wall="#efe8f1", floor="#9d8572", scene="mirror", skin=SKIN[0], hair=HAIR[1], long_hair=True,
        top=dict(type="dress", color="#1b1b1f", length=600, flare=400, belt="#c9a227"), shoes="#1b1b1f"),
    "striped-shirt-shorts": dict(wall="#eef4ea", floor="#c2b08f", scene="mirror", skin=SKIN[0], hair=HAIR[2],
        top=dict(type="shirt", color="#ffffff", pattern="stripes", accent="#4f86c6", collar="#ffffff"), bottom=dict(type="shorts", color="#d8c7a0"), shoes="#8a5a3a"),
    "black-tuxedo": dict(wall="#e9e2d6", floor="#7d6a58", scene="mirror", skin=SKIN[3], hair=HAIR[3],
        top=dict(type="blazer", color="#16161a", inner="#ffffff", tie="#16161a"), bottom=dict(type="trousers", color="#16161a"), shoes="#0d0d0d"),
    "polka-dot-dress": dict(wall="#fbf0e6", floor="#c7a98a", scene="fitting", skin=SKIN[2], hair=HAIR[0], long_hair=True,
        top=dict(type="dress", color="#2b4c7e", pattern="dots", accent="#ffffff", length=640, flare=420), shoes="#e9d8c4"),
    "burgundy-sweater-chinos": dict(wall="#ece6e1", floor="#a48a74", scene="fitting", skin=SKIN[1], hair=HAIR[1],
        top=dict(type="sweater", color="#7b2235"), bottom=dict(type="trousers", color="#c8b38a"), shoes="#4a2f1d"),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, o in OUTFITS.items():
        img = Image.new("RGB", (W, H))
        background(img, o)
        figure(img, o)
        img.save(OUT / f"{name}.jpg", quality=88)
        print("wrote", name)


if __name__ == "__main__":
    main()
