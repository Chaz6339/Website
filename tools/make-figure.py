#!/usr/bin/env python3
"""Dev-only (not deployed): draws the Career page stick figure into career-frames/*.svg.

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


def draw(pose, faces_left):
    """One frame from a pose dict. Coordinates are for a figure facing right."""
    hx, hy = pose["hip"]
    nx, ny = pose.get("neck", (hx + 2, hy - 98))
    headx, heady = nx + pose.get("look", 2), ny - 50
    tilt = pose.get("tilt", 0)
    (back_foot, back_knee, back_toe), (front_foot, front_knee, front_toe) = pose["legs"]
    (back_hand, back_elbow), (front_hand, front_elbow) = pose["arms"]
    shoulder = (nx, ny + 16)

    def limb(d):
        return (d, None)

    def shoe(at, angle):
        return (SHOE, f"translate({num(at[0])} {num(at[1])}) rotate({num(angle)})")

    def hand(at):
        return (f"M{num(at[0])} {num(at[1])}h.1", None)

    # (kind, path, transform), back to front.
    parts = []
    for side in ("back", "front"):
        foot, knee, toe = (back_foot, back_knee, back_toe) if side == "back" else (front_foot, front_knee, front_toe)
        hand_at, elbow = (back_hand, back_elbow) if side == "back" else (front_hand, front_elbow)
        if side == "front":
            parts.append(("line", curve((nx, ny), (hx, hy), pose.get("spine", 6)), None))
        parts.append(("line", *limb(curve(shoulder, hand_at, elbow))))
        parts.append(("hand", *hand(hand_at)))
        parts.append(("line", *limb(curve((hx, hy), foot, knee))))
        parts.append(("shoe", *shoe(foot, toe)))

    head_at = f"translate({num(headx)} {num(heady)}) rotate({num(tilt)})"
    head = "M0-46C32-48 56-28 55 0C54 30 28 46-4 45C-34 44-55 26-54-2C-53-28-32-45 0-46Z"
    parts.append(("head", head, head_at))
    lift = pose.get("lift", 1)
    parts.append(("hair", HAIR, f"{head_at} translate(0 -38) scale(1 {num(lift)}) translate(0 38)"))
    mouth = {"smile": "M14 20Q26 30 38 17", "grin": "M10 17Q26 40 42 15Z", "oh": "M22 20q8-4 9 5t-8 7q-6-3-1-12Z"}
    parts.append(("face", "M14-12v12M37-13v12", head_at))
    parts.append(("face", mouth[pose.get("mouth", "smile")], head_at))

    widths = {"line": LIMB, "hand": 22, "shoe": 3, "head": 10, "hair": 7, "face": 8}
    fills = {"shoe": INK, "head": "#fff", "hair": BLONDE}

    def path(kind, d, transform, stroke, width, fill):
        t = f' transform="{transform}"' if transform else ""
        c = ' class="hair"' if kind == "hair" and stroke == INK else ""
        return f'<path{c} d="{d}"{t} fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'

    halo = [
        path(k, d, t, "#fff", widths[k] + HALO, "#fff" if k in fills else "none")
        for k, d, t in parts
        if k != "face"
    ]
    ink = [path(k, d, t, INK, widths[k], fills.get(k, "none")) for k, d, t in parts]
    for i, (k, d, t) in enumerate(parts):  # white seam along the sole
        if k == "shoe":
            ink[i] += f'<path d="M-13-3H27" transform="{t}" fill="none" stroke="#fff" stroke-width="3"/>'

    mirror = f' transform="translate({W} 0) scale(-1 1)"' if faces_left else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">\n'
        f'<g stroke-linecap="round" stroke-linejoin="round"{mirror}>\n'
        '<g class="halo">\n' + "\n".join(halo) + "\n</g>\n" + "\n".join(ink) + "\n</g>\n</svg>\n"
    )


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
    dest = Path(__file__).resolve().parent.parent / "career-frames"
    dest.mkdir(exist_ok=True)
    for name, svg in frames().items():
        (dest / f"{name}.svg").write_text(svg)
    print(f"wrote {len(frames())} frames to {dest}")
