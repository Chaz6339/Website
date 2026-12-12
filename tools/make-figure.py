#!/usr/bin/env python3
"""Dev-only (not deployed): draws the site's stick figure: the Career page animation
(career-frames/*.svg) and the scenes on Contact and Home (figure-art/*.svg).

An original character: bean-shaped head, a blonde wave of a quiff, dash eyes, noodle
limbs, mitten-dot hands and chunky black sneakers. Every frame is the same little rig in
a different pose, on a 312x385 canvas with the soles at ~97% of the height (career.js
FEET). Black ink over a white halo, so it reads on light and dark pages unchanged.

Run from the project root:  python3 tools/make-figure.py
"""
import math
from pathlib import Path

W, H = 312, 385
GROUND = 369  # ankle height of a planted shoe; the sole reaches 4 lower
INK, BLONDE = "#111", "#ffd54a"
LIMB = 11  # stroke width of limbs and torso
HALO = 9  # extra width of the white underlay

HAIR = (
    "M-50-18C-52-56-18-78 14-76C40-86 74-72 72-46C71-34 58-32 52-40"
    "C62-44 60-56 48-56C40-44 20-36-2-38C-24-38-38-30-50-18Z"
)
BUN = (
    "M-52-6C-60-40-30-60 2-56C34-60 62-40 56-6C40-30 14-32-4-30C-24-28-40-22-52-6Z"
    "M-30-52C-48-60-46-86-24-86C-4-86 0-62-14-54Z"
)
SHOE = "M-14-16C-2-22 8-14 22-12C34-10 36 4 26 4L-14 4C-20 4-20-12-14-16Z"


def num(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def curve(a, b, bend):
    """A noodle limb from a to b, bowed sideways by `bend`."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dy) or 1
    cx = (a[0] + b[0]) / 2 - dy / length * bend
    cy = (a[1] + b[1]) / 2 + dx / length * bend
    return f"M{num(a[0])} {num(a[1])}Q{num(cx)} {num(cy)} {num(b[0])} {num(b[1])}"


def body(pose):
    """The figure's parts, back to front: (kind, path, transform, group). Facing right."""
    hx, hy = pose["hip"]
    nx, ny = pose.get("neck", (hx + 2, hy - 98))
    headx, heady = nx + pose.get("look", 2), ny - 50
    tilt = pose.get("tilt", 0)
    (back_foot, back_knee, back_toe), (front_foot, front_knee, front_toe) = pose["legs"]
    (back_hand, back_elbow), (front_hand, front_elbow) = pose["arms"]
    shoulder = (nx, ny + 16)

    def shoe(at, angle):
        return (SHOE, f"translate({num(at[0])} {num(at[1])}) rotate({num(angle)})")

    def hand(at):
        return f"M{num(at[0])} {num(at[1])}h.1"

    parts = []
    for side in ("back", "front"):
        foot, knee, toe = (back_foot, back_knee, back_toe) if side == "back" else (front_foot, front_knee, front_toe)
        hand_at, elbow = (back_hand, back_elbow) if side == "back" else (front_hand, front_elbow)
        if side == "front":
            parts.append(("line", curve((nx, ny), (hx, hy), pose.get("spine", 6)), None, None))
        arm = f"{side}-arm"
        parts.append(("line", curve(shoulder, hand_at, elbow), None, arm))
        parts.append(("hand", hand(hand_at), None, arm))
        parts.append(("line", curve((hx, hy), foot, knee), None, None))
        parts.append(("shoe", *shoe(foot, toe), None))

    head_at = f"translate({num(headx)} {num(heady)}) rotate({num(tilt)})"
    head = "M0-46C32-48 56-28 55 0C54 30 28 46-4 45C-34 44-55 26-54-2C-53-28-32-45 0-46Z"
    parts.append(("head", head, head_at, None))
    lift = pose.get("lift", 1)
    hair = pose.get("hair", "quiff")
    if hair == "quiff":
        parts.append(("hair", HAIR, f"{head_at} translate(0 -38) scale(1 {num(lift)}) translate(0 38)", None))
    else:  # someone else: a black bun
        parts.append(("bun", BUN, head_at, None))
    mouth = {"smile": "M14 20Q26 30 38 17", "grin": "M10 17Q26 40 42 15Z", "oh": "M22 20q8-4 9 5t-8 7q-6-3-1-12Z"}
    parts.append(("face", "M14-12v12M37-13v12", head_at, None))
    parts.append(("face", mouth[pose.get("mouth", "smile")], head_at, None))
    return parts


WIDTHS = {"line": LIMB, "hand": 22, "shoe": 3, "head": 10, "hair": 7, "bun": 7, "face": 8, "prop": 7}
FILLS = {"shoe": INK, "head": "#fff", "hair": BLONDE, "bun": INK}


def path(d, stroke, width, fill="none", transform=None, extra=""):
    t = f' transform="{transform}"' if transform else ""
    return f'<path{extra} d="{d}"{t} fill="{fill}" stroke="{stroke}" stroke-width="{num(width)}"/>'


def paint(parts, classes=None):
    """(halo, ink) markup for parts. `classes` wraps a named part group so CSS can move it."""
    classes = classes or {}
    halo, ink = [], []
    for kind, d, t, group in parts:
        fill = FILLS.get(kind, "none")
        under = ""
        if kind != "face":
            under = path(d, "#fff", WIDTHS[kind] + HALO, "#fff" if kind in FILLS else "none", t)
        over = path(d, INK, WIDTHS[kind], fill, t, ' class="hair"' if kind == "hair" else "")
        if kind == "shoe":  # white seam along the sole
            over += path("M-13-3H27", "#fff", 3, transform=t)
        if group in classes:
            under = under and f'<g class="{classes[group]}">{under}</g>'
            over = f'<g class="{classes[group]}">{over}</g>'
        if under:
            halo.append(under)
        ink.append(over)
    return halo, ink


def document(width, height, halo, ink, group="", style=""):
    rest = "@media (prefers-reduced-motion: reduce){*{animation:none!important}}"
    css = f"<style>{style}{rest}</style>\n" if style else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">\n'
        f'{css}<g stroke-linecap="round" stroke-linejoin="round"{group}>\n'
        '<g class="halo">\n' + "\n".join(halo) + "\n</g>\n" + "\n".join(ink) + "\n</g>\n</svg>\n"
    )


def draw(pose, faces_left):
    """One Career animation frame."""
    mirror = f' transform="translate({W} 0) scale(-1 1)"' if faces_left else ""
    return document(W, H, *paint(body(pose)), group=mirror)


# --- Scenes ------------------------------------------------------------------


def props(*items):
    """(halo, ink) for loose strokes: (path, colour, width, class)."""
    halo, ink = [], []
    for d, colour, width, name in items:
        extra = f' class="{name}"' if name else ""
        halo.append(path(d, "#fff", width + HALO, extra=extra))
        ink.append(path(d, colour, width, extra=extra))
    return halo, ink


def join(*layers):
    """Stacks (halo, ink) layers, each optionally moved: ((halo, ink), transform)."""
    halo, ink = [], []
    for (under, over), transform in layers:
        wrap = (lambda items: [f'<g transform="{transform}">' + "".join(items) + "</g>"]) if transform else list
        halo += wrap(under)
        ink += wrap(over)
    return halo, ink


def fishing(catch=True):
    """Fly fishing, shin deep: the rod sweeps the line back and forth, a fish jumps
    (or, without a `catch`, nothing does: the not-found page)."""
    pose = show(0)
    pose.update(mouth="smile" if catch else "oh", tilt=-4)
    pose["arms"] = [((196, 232), 22), ((232, 196), 16)]
    rod = props(
        ("M214 232Q262 150 318 62", INK, 7, "cast"),
        ("M318 62C372 10 446 34 430 78C420 106 384 92 398 120C408 142 446 150 462 196", INK, 3.5, "cast"),
        ("M462 196l-7 9M462 196l8 8M462 196v11", "#f44336", 4, "cast"),
    )
    water = props(
        ("M40 356q22-12 44 0t44 0t44 0t44 0t44 0", "#4a62a3", 6, "drift"),
        ("M236 378q22-12 44 0t44 0t44 0t44 0", "#4a62a3", 6, "drift"),
        ("M352 350q20-10 40 0t40 0t40 0t40 0", "#4a62a3", 6, "drift"),
    )
    fish = props(("M408 318C424 298 456 298 470 314L486 302L482 334L470 322C454 340 424 338 408 318ZM424 313h.1", "#4a62a3", 6, "leap"))
    style = (
        ".cast{transform-origin:214px 232px;animation:cast 4s ease-in-out infinite}"
        "@keyframes cast{0%,100%{transform:rotate(0)}30%{transform:rotate(-22deg)}55%{transform:rotate(5deg)}}"
        ".drift{animation:drift 3s ease-in-out infinite alternate}@keyframes drift{to{transform:translateX(-16px)}}"
        ".leap{transform-origin:445px 318px;animation:leap 4s ease-in-out infinite}"
        "@keyframes leap{0%,55%,100%{transform:translateY(46px);opacity:0}65%{opacity:1}"
        "75%{transform:translateY(-44px) rotate(-8deg);opacity:1}88%{opacity:1}}"
    )
    layers = [paint(body(pose)), rod, water] + ([fish] if catch else [])
    # Headroom above him for the line at the top of the cast.
    return document(500, 470, *join(*((layer, "translate(0 70)") for layer in layers)), style=style)


def meeting():
    """Shaking hands with someone new."""
    def greeter(**extra):
        pose = show(0)
        pose.update(mouth="grin", tilt=4, **extra)
        pose["arms"] = [((118, 250), 14), ((262, 226), 18)]
        return paint(body(pose), {"front-arm": "shake"})

    hello = props(
        ("M196 18C262 4 330 18 330 56C330 92 290 100 252 96L222 118L228 92C196 84 180 70 182 52C182 36 186 24 204 17", INK, 5, "pop"),
        ("M222 38v38M222 62q14-14 22-2v16M262 58v18M262 44h.1M286 38l-2 24M283 75h.1", "#f44336", 6, "pop"),
    )
    style = (
        ".shake{animation:shake 1.6s ease-in-out infinite}@keyframes shake{50%{transform:translateY(-10px)}}"
        ".pop{transform-origin:222px 118px;animation:pop 5s ease-in-out infinite}"
        "@keyframes pop{0%,100%{transform:scale(1)}8%{transform:scale(1.07)}16%{transform:scale(1)}}"
    )
    me = greeter()
    other = greeter(hair="bun")
    # The other person is mirrored, so the two hands meet in the middle.
    # Headroom above the two of them for the speech bubble.
    return document(500, 480, *join((other, "translate(524 80) scale(-1 1)"), (me, "translate(0 80)"), (hello, None)), style=style)


def icon():
    """The tab icon: just his head. Rasterised to icon.png (screenshot it at 180x180)."""
    head = [part for part in body(show(0)) if part[0] in ("head", "hair", "face")]
    return document(146, 146, *join((paint(head), "translate(-94 -28)")))


def peek():
    """Pops up from the bottom edge of the screen and waves."""
    pose = show(0)
    pose.update(mouth="grin", tilt=-8)
    pose["arms"] = [((118, 250), 14), ((248, 88), 40)]
    halo, ink = paint(body(pose), {"front-arm": "wave"})
    style = (
        ".rise{animation:rise 1s 1.5s cubic-bezier(.2,1.4,.4,1) both}"
        "@keyframes rise{from{transform:translateY(230px)}}"
        ".wave{transform-origin:156px 180px;animation:wave 2.4s 2.5s ease-in-out infinite}"
        "@keyframes wave{0%,45%,100%{transform:rotate(0)}10%,30%{transform:rotate(12deg)}20%,40%{transform:rotate(-9deg)}}"
    )
    move = "translate(-66 0)"
    risen = tuple([f'<g class="rise">' + "".join(layer) + "</g>"] for layer in (halo, ink))
    return document(210, 220, *join((risen, move)), style=style)


def stride(phase, amount):
    """Walking pose at `phase` (0..1) of the cycle; `amount` 0 = standing still."""
    bob = -7 * abs(math.sin(2 * math.pi * phase)) * amount
    hip = (154, 262 + bob)
    neck = (hip[0] + 2 + 4 * amount, hip[1] - 98)
    legs, arms = [], []
    for side, rest in ((0.5, -22), (0.0, 24)):  # back, front
        a = 2 * math.pi * (phase + side)
        forward, lift = math.cos(a), max(0, -math.sin(a))
        x = hip[0] + rest * (1 - amount) + 54 * forward * amount
        legs.append(((x, GROUND - 30 * lift * amount), -8 - 20 * lift * amount, -18 * lift * amount * forward))
        swing = -forward * amount  # arms swing against the legs
        arm_rest = -34 if side else 36
        arms.append(((neck[0] + arm_rest * (1 - amount) + 46 * swing, neck[1] + 90 - 14 * abs(swing)), 14))
    return {"hip": hip, "neck": neck, "legs": legs, "arms": arms}


def show(t):
    """Presenting: the front arm sweeps out to the text, the other hand goes to the hip."""
    hip = (150, 262)
    neck = (154 - 4 * t, 164)
    return {
        "hip": hip,
        "neck": neck,
        "tilt": 7 * t,
        "look": 2 + 3 * t,
        "mouth": "grin" if t > 0.6 else "smile",
        "spine": 6 + 5 * t,
        "legs": [((128 - 4 * t, GROUND), -8, 0), ((180 + 8 * t, GROUND), 8 * t - 4, -10 * t)],
        "arms": [
            ((neck[0] - 34 + 26 * t, neck[1] + 92 - 4 * t), 10 + 30 * t),
            ((neck[0] + 36 + 78 * t, neck[1] + 90 - 82 * t), 14 + 8 * t),
        ],
    }


def fall(i):
    """Mid-hop: arms up, legs tucked, hair streaming; wobbles from frame to frame."""
    w = math.sin(2 * math.pi * i / 5)
    v = math.cos(2 * math.pi * i / 5)
    hip = (146, 262)
    neck = (156, 166)
    return {
        "hip": hip,
        "neck": neck,
        "tilt": -8 + 4 * w,
        "lift": 1.3 + 0.12 * v,
        "mouth": "oh" if i % 5 in (1, 2) else "grin",
        "legs": [
            ((108 + 14 * w, 338 - 8 * v), -26, 22 + 8 * w),
            ((214 - 6 * v, 322 + 14 * w), -30, -20 + 8 * v),
        ],
        "arms": [
            ((74 - 8 * v, 120 + 16 * w), -24),
            ((244 + 8 * w, 108 - 12 * v), 24),
        ],
    }


def land(i):
    """Touch down, squash, spring back up."""
    hip_y = (292, 312, 296, 276, 264)[i]
    squash = (hip_y - 262) / 50
    hip = (152, hip_y)
    neck = (156 + 6 * squash, hip_y - 98 + 12 * squash)
    return {
        "hip": hip,
        "neck": neck,
        "tilt": 6 * squash,
        "lift": 1 - 0.3 * squash,
        "spine": 6 + 12 * squash,
        "legs": [
            ((126 - 30 * squash, GROUND), -8 - 32 * squash, 0),
            ((180 + 30 * squash, GROUND), 4 + 32 * squash, 0),
        ],
        "arms": [
            ((neck[0] - 36 - 48 * squash, neck[1] + 90 - 54 * squash), 14),
            ((neck[0] + 38 + 46 * squash, neck[1] + 90 - 54 * squash), -14),
        ],
    }


def frames():
    """name -> SVG text. Walking and arriving face left (that's the way he comes in)."""
    out = {}
    for i in range(8):
        out[f"walk-{i + 1:02d}"] = draw(stride(i / 8, 1), True)
    for i, (phase, amount) in enumerate(((0.0, 0.75), (0.2, 0.5), (0.4, 0.25), (0.5, 0.0))):
        out[f"arrive-{i + 1:02d}"] = draw(stride(phase, amount), True)
    for i, t in enumerate((0.1, 0.45, 0.8, 1.08, 1.0)):  # a little overshoot
        out[f"show-{i + 2:02d}"] = draw(show(t), False)
    for i in range(5):
        out[f"fall-{i + 1:02d}"] = draw(fall(i), False)
        out[f"land-{i + 1:02d}"] = draw(land(i), False)
    return out


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    scenes = {"fishing": fishing(), "nothing": fishing(catch=False), "meeting": meeting(), "peek": peek(), "icon": icon()}
    for folder, drawings in (("career-frames", frames()), ("figure-art", scenes)):
        dest = root / folder
        dest.mkdir(exist_ok=True)
        for name, svg in drawings.items():
            (dest / f"{name}.svg").write_text(svg)
        print(f"wrote {len(drawings)} drawings to {dest}")
