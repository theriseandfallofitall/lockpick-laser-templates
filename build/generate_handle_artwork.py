"""Two-colour artwork inlays for the DIY handle shells (Bambu P2S / AMS, black body + white art).

Reads generated/diy-handle/{top,bottom}shell.3mf, cuts each design 0.6 mm into the flat outer face
(the face that sits on the print bed) and writes one Bambu Studio 3MF per design with both shells
already flipped face-down: part 1 = shell (filament 1, black), part 2 = artwork (filament 2, white).

    python build/generate_handle_artwork.py            # all designs
    python build/generate_handle_artwork.py tuxedo     # one design
    python build/generate_handle_artwork.py --combine 02 04 05   # several designs on one plate

Art is drawn as seen from outside, pick end (+x) on the right, for both sides (the bottom side is
seen by rolling the handle over its long axis). Features under 0.5 mm, white or black, are removed.
"""
import math
import sys
import uuid
import zipfile
from pathlib import Path

import numpy as np
import trimesh
import manifold3d as mf
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from skimage import measure

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "generated" / "diy-handle"
OUT = SRC / "artwork"
DEPTH = 0.6          # inlay depth, mm (3 layers at 0.2); bottom shell is 1.0 mm at its thinnest
MIN_FEATURE = 0.5    # smallest white line / black gap kept, mm
EDGE_MARGIN = 0.6    # art keeps this far inside the flat face (the edge fillet starts there)


# ---------- geometry helpers ----------

def U(*gs):
    return unary_union([g for g in gs if g is not None and not g.is_empty])


def stroke(points, w):
    return LineString(points).buffer(w / 2, cap_style=1, join_style=1)


def ring(c, r_out, r_in):
    return Point(c).buffer(r_out, 96).difference(Point(c).buffer(r_in, 96))


def field_region(fn, mask_lo=-45, mask_hi=45, res=0.05, level=0.0):
    """Region where fn(u, v) > level, as polygons (closed by padding the grid)."""
    us = np.arange(mask_lo, mask_hi + res, res)
    vs = np.arange(-6, 6 + res, res)
    Uu, Vv = np.meshgrid(us, vs)
    f = fn(Uu, Vv) - level
    f = np.pad(f, 1, constant_values=-1.0)
    region = Polygon()
    for c in measure.find_contours(f, 0.0):
        if len(c) < 4:
            continue
        pts = [(mask_lo + (j - 1) * res, -6 + (i - 1) * res) for i, j in c]
        p = Polygon(pts).buffer(0)
        region = region.symmetric_difference(p)
    return region


def field_lines(fn, levels, w, res=0.05):
    us = np.arange(-45, 45 + res, res)
    vs = np.arange(-6, 6 + res, res)
    Uu, Vv = np.meshgrid(us, vs)
    f = fn(Uu, Vv)
    out = []
    for lv in levels:
        for c in measure.find_contours(f, lv):
            if len(c) < 3:
                continue
            pts = [(-45 + j * res, -6 + i * res) for i, j in c]
            out.append(LineString(pts).simplify(0.02).buffer(w / 2, 8))
    return U(*out)


def noise(seed, n=7, scale=1.0):
    rng = np.random.default_rng(seed)
    terms = [(rng.uniform(0.08, 0.45) * scale, rng.uniform(0, 2 * math.pi), rng.uniform(0.2, 0.9),
              rng.uniform(0, 2 * math.pi), rng.uniform(0.4, 1.0) / (k + 1) ** 0.6) for k in range(n)]

    def f(u, v):
        s = 0
        for ku, ang, kv, ph, a in terms:
            s = s + a * np.sin(ku * (u * math.cos(ang) + v * math.sin(ang) * 3) + kv * v + ph)
        return s
    return f


# ---------- designs (u along the handle, pick end +u; v across) ----------

def tuxedo_top():
    shirt = Polygon([(29.5, 3.9), (29.5, -3.9), (-26, 0)])
    collar = box(27, -3.9, 36.5, 3.9)
    bow = U(Polygon([(32, 0), (35.5, 2.9), (35.5, -2.9)]), Polygon([(32, 0), (28.5, 2.9), (28.5, -2.9)]),
            box(31, -0.9, 33, 0.9))
    studs = U(*[Point(u, 0).buffer(0.6, 48) for u in (21, 12, 3, -6)])
    white = U(shirt, collar).difference(U(bow, studs))
    jacket_buttons = U(ring((-31, 0), 1.3, 0.65), ring((-36.5, 0), 1.3, 0.65))
    pocket = Polygon([(-14, 4.2), (-9, 4.2), (-11.5, 2.4)])
    return U(white, jacket_buttons, pocket)


def tuxedo_bottom():
    stripes = U(*[stroke([(-46, v), (46, v)], 0.65) for v in np.arange(-3.6, 3.7, 1.8)])
    vent = Polygon([(-46, 1.6), (-24, 0.45), (-24, -0.45), (-46, -1.6)])
    return stripes.difference(vent.buffer(0.6))


def damascus(seed, ladder=False):
    nf = noise(seed, scale=1.2)

    def f(u, v):
        w = v * 1.9 + 1.6 * nf(u, v)
        if ladder:
            w = w + 1.3 * np.sin(u * 0.55) * np.cos(v * 0.4)
        return np.sin(w * 2.1)
    return field_region(f)


def topo(seed, peak=None):
    nf = noise(seed, n=5, scale=0.6)

    def f(u, v):
        s = nf(u, v)
        if peak is not None:
            s = s + 2.2 * np.exp(-((u - peak[0]) ** 2 / 60 + (v - peak[1]) ** 2 / 25))
        return s
    levels = np.arange(-3, 4, 0.55)
    art = field_lines(f, levels, 0.65)
    if peak is not None:
        art = U(art, Point(peak).buffer(0.55, 48))
    return art


def pins_top():
    parts = []
    shear = -1.0
    for i, (u, key_len) in enumerate(zip((-22, -11, 0, 11, 22), (2.6, 1.4, 3.2, 1.9, 2.3))):
        w = 2.4
        kp_bottom = shear - key_len
        key_pin = U(box(u - w / 2, kp_bottom + 0.6, u + w / 2, shear - 0.25),
                    Polygon([(u - w / 2, kp_bottom + 0.6), (u, kp_bottom - 0.4), (u + w / 2, kp_bottom + 0.6)]))
        driver = box(u - w / 2, shear + 0.25, u + w / 2, shear + 2.4)
        zig = [(u + (0.8 if k % 2 else -0.8), shear + 2.95 + k * 0.62) for k in range(4)]
        spring = stroke(zig, 0.65)
        parts += [key_pin, driver, spring]
    shear_line = U(*[stroke([(a, shear), (a + 1.6, shear)], 0.65) for a in np.arange(-40, 30, 3.2)])
    shear_line = shear_line.difference(U(*[box(u - 1.7, -6, u + 1.7, 6) for u in (-22, -11, 0, 11, 22)]))
    keyway = U(ring((33.5, 1.1), 1.9, 1.15), Polygon([(32.6, 0.1), (34.4, 0.1), (35.2, -3.6), (31.8, -3.6)])
               .difference(Polygon([(33.05, -0.3), (33.95, -0.3), (34.45, -3.0), (32.55, -3.0)])))
    return U(*parts, shear_line, keyway)


def pins_bottom():
    bow = ring((-34.5, 0), 4.2, 2.0)
    cuts = [(-27, 1.8), (-20, 0.6), (-13, 2.6), (-6, 1.2), (1, 2.2), (8, 0.4), (15, 1.9)]
    top = [(-30.6, 3.0)]
    for u, d in cuts:
        top += [(u - 2.6, 3.0), (u - 0.5, 3.0 - d), (u + 0.5, 3.0 - d), (u + 2.6, 3.0)]
    top += [(24, 3.0), (35, 1.0), (38, -0.6)]
    blade = Polygon(top + [(38, -2.4), (-30.6, -2.4)])
    groove = stroke([(-29, -0.9), (34, -0.9)], 0.6)
    return U(bow, blade.difference(groove))


def circuit(seed, chip=False):
    rng = np.random.default_rng(seed)
    traces, pads = [], []
    for v0 in np.arange(-3.6, 3.7, 1.2):
        u = rng.uniform(-40, -26) if rng.random() < 0.7 else -45
        v = v0
        pts = [(u, v)]
        end = rng.uniform(24, 40) if rng.random() < 0.7 else 45
        while u < end:
            step = rng.uniform(5, 12)
            u = min(u + step, end)
            pts.append((u, v))
            if u < end - 3 and rng.random() < 0.45:
                dv = rng.choice([-1.2, 1.2])
                if -3.7 < v + dv < 3.7:
                    u += 1.2
                    v += dv
                    pts.append((u, v))
        traces.append(stroke(pts, 0.55))
        for p in (pts[0], pts[-1]):
            if abs(p[0]) < 44:
                pads.append(p)
    art = U(*traces)
    via_holes = []
    for p in pads:
        art = U(art, Point(p).buffer(0.85, 48))
        via_holes.append(Point(p).buffer(0.32, 32))
    if chip:
        body = box(-6, -3.9, 6, 3.9)
        art = art.difference(body.buffer(0.6))
        pins = U(*[box(u - 0.35, -4.6, u + 0.35, 4.6) for u in np.arange(-4.5, 4.6, 1.5)])
        chip_art = U(pins.difference(box(-6.6, -3.5, 6.6, 3.5)), ring((-4.0, 1.9), 0.85, 0.35),
                     body.difference(box(-5.4, -3.3, 5.4, 3.3)))
        art = U(art, chip_art)
    return art.difference(U(*via_holes))


def seigaiha():
    r, du, dv = 2.6, 5.2, 1.3
    region = Polygon()
    rows = np.arange(6.5, -7.5, -dv)
    for k, v in enumerate(rows):
        off = du / 2 if k % 2 else 0
        for u in np.arange(-46 + off, 47, du):
            disk = Point(u, v).buffer(r, 96)
            rings = U(ring((u, v), r, r - 0.55), ring((u, v), r - 1.1, r - 1.65), Point(u, v).buffer(0.5, 48))
            region = U(region.difference(disk), rings)
    return region


def meander():
    h, w, lw = 7.4, 0.6, 0.6
    y0, y1 = -h / 2 + lw / 2, h / 2 - lw / 2
    s = (y1 - y0) / 4
    pts = []
    unit = 4 * s
    for k in range(-12, 13):
        x = k * unit
        pts += [(x, y0), (x, y1 - s), (x + 3 * s, y1 - s), (x + 3 * s, y0 + s), (x + s, y0 + s), (x + s, y0 + 2 * s),
                (x + 2 * s, y0 + 2 * s), (x + 2 * s, y0 + 0.0001)]
        pts += [(x + 2 * s, y0)]
    path = stroke(pts, w)
    border = U(stroke([(-46, h / 2 + 0.2), (46, h / 2 + 0.2)], 0.65), stroke([(-46, -h / 2 - 0.2), (46, -h / 2 - 0.2)], 0.65))
    return U(path, border)


MORSE = {"O": "---", "P": ".--.", "E": ".", "N": "-.", "S": "...", "A": ".-", "M": "--"}


def morse(text="OPEN SESAME"):
    dot, dash, gap, lgap, wgap, hgt = 1.3, 3.4, 0.8, 2.2, 3.6, 1.3
    items, u = [], 0.0
    for wi, word in enumerate(text.split()):
        if wi:
            u += wgap - lgap
        for li, ch in enumerate(word):
            if li or wi:
                u += lgap - gap
            for sym in MORSE[ch]:
                L = dot if sym == "." else dash
                items.append((u, L))
                u += L + gap
    total = u - gap
    k = 72 / total
    shapes = []
    for a, L in items:
        a, L = a * k - 36, L * k
        if L < 2:
            shapes.append(Point(a + L / 2, 0).buffer(hgt * 0.62, 48))
        else:
            shapes.append(stroke([(a + hgt / 2, 0), (a + L - hgt / 2, 0)], hgt))
    rails = U(stroke([(-46, 3.0), (46, 3.0)], 0.6), stroke([(-46, -3.0), (46, -3.0)], 0.6))
    return U(*shapes, rails)


def honeycomb(seed):
    rng = np.random.default_rng(seed)
    R = 1.55
    dx, dy = 1.5 * R, math.sqrt(3) * R
    hexes, filled = [], []
    for i in range(-32, 33):
        for j in range(-4, 5):
            cu, cv = i * dx, j * dy + (dy / 2 if i % 2 else 0)
            hx = Polygon([(cu + R * math.cos(a), cv + R * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 7)[:-1]])
            hexes.append(hx.exterior)
            p_fill = max(0.0, (cu + 10) / 40)
            if rng.random() < p_fill * 0.85:
                filled.append(hx.buffer(-0.65, join_style=2))
    lines = U(*[LineString(h.coords).buffer(0.33, join_style=2) for h in hexes])
    return U(lines, *filled)


# ----- batch 2: more Damascus, lock and circuit designs -----

def damascus_raindrop(seed):
    nf = noise(seed, scale=1.0)
    rng = np.random.default_rng(seed)
    drops = [(u + rng.uniform(-1.5, 1.5), rng.choice([-1.6, 1.6]) + rng.uniform(-0.6, 0.6)) for u in np.arange(-38, 40, 8.5)]

    def f(u, v):
        w = v * 1.2 + 0.35 * nf(u, v)
        for du, dv in drops:
            d = np.hypot(u - du, v - dv)
            w = w + 2.4 * np.clip(3.8 - d, 0, None)
        return np.sin(w * 2.1)
    return field_region(f)


def damascus_feather():
    nf = noise(77, scale=1.3)

    def f(u, v):
        w = 2.2 * np.abs(v) - 0.55 * u + 0.5 * nf(u, v)
        return np.sin(w * 2.1)
    seam = stroke([(-46, 0), (46, 0)], 0.7)
    return field_region(f).difference(seam)


def damascus_twist(seed):
    nf = noise(seed, scale=0.9)

    def f(u, v):
        w = v * 1.5 + 2.2 * np.sin(u * 0.38 + v * 0.5) + 0.7 * nf(u, v)
        return np.sin(w * 2.1)
    return field_region(f)


def mokume(seed):
    nf = noise(seed, n=6, scale=0.55)
    nf2 = noise(seed + 1, n=4, scale=1.4)

    def f(u, v):
        return np.sin((nf(u, v) * 3.2 + 0.25 * nf2(u, v)) * 3.0)
    return field_region(f)


def _pick(u0, tip):
    """Horizontal pick, grip at the left, tip at the right, baseline v=-1.2."""
    b = -1.2
    grip = box(u0, b - 1.3, u0 + 5, b + 1.3).buffer(0.3)
    shaft = box(u0 + 4, b - 0.5, u0 + 16.5, b + 0.5)
    e = u0 + 16.5
    if tip == "hook":
        head = stroke([(e - 0.6, b), (e + 0.6, b + 0.2), (e + 1.0, b + 2.6), (e + 1.8, b + 3.3)], 1.0)
    elif tip == "diamond":
        head = Polygon([(e - 3.2, b + 0.4), (e - 1.2, b + 3.2), (e + 0.8, b + 0.4)]).union(box(e - 1, b - 0.5, e + 1.4, b + 0.5))
    elif tip == "snake":
        xs = np.linspace(e - 6, e + 1.2, 60)
        top = [(x, b + 0.5 + 1.5 * abs(math.sin((x - e) * 1.25))) for x in xs]
        head = Polygon(top + [(e + 1.2, b - 0.5), (e - 6, b - 0.5)]).buffer(0)
    else:  # city rake
        pts = [(e - 6.5, b + 0.5)]
        for k, x in enumerate(np.arange(e - 6, e + 1, 1.4)):
            h = (1.2, 2.6, 1.8, 3.0, 2.2)[k % 5]
            pts += [(x, b + h), (x + 0.8, b + h), (x + 1.1, b + 0.5)]
        head = Polygon(pts + [(e + 1.2, b + 0.5), (e + 1.2, b - 0.5), (e - 6.5, b - 0.5)]).buffer(0)
    hole = Point(u0 + 1.6, b).buffer(0.55, 32)
    return U(grip, shaft, head).difference(hole)


def pick_set():
    return U(*[_pick(u0, t) for u0, t in zip((-40, -20.5, -1, 18.5), ("hook", "diamond", "snake", "city"))])


def tension_set():
    parts = []
    # L-shaped wrenches: long bar along the handle, short leg turned up
    for u0, L, leg, w in ((-40, 20, 2.6, 1.1), (-16.5, 20, 4.0, 1.4)):
        parts.append(stroke([(u0, -2.8), (u0 + L, -2.8), (u0 + L, -2.8 + leg)], w))
    # twist-flex wrench
    xs = np.linspace(8, 25, 80)
    parts.append(LineString([(x, -1.2 + 1.4 * math.sin((x - 8) * 0.75) * math.exp(-(x - 8) / 12)) for x in xs]).buffer(0.55))
    parts.append(stroke([(25, -1.2), (26.5, -1.2), (26.5, 1.8)], 1.1))
    # padlock
    body = box(29.5, -3.6, 39, 1.2).buffer(0.5)
    shackle = Point(34.25, 1.4).buffer(3.4, 64).difference(Point(34.25, 1.4).buffer(2.3, 64)).intersection(box(28, 1.2, 41, 6))
    kh = U(Point(34.25, -0.6).buffer(0.9, 32), Polygon([(33.75, -0.8), (34.75, -0.8), (35.1, -2.8), (33.4, -2.8)]))
    return U(*parts, U(body, shackle).difference(kh))


def disc_detainer():
    rng = np.random.default_rng(5)
    parts = []
    for k, u in enumerate(np.arange(-35, 36, 10)):
        disc = Point(u, 0).buffer(4.0, 96)
        a = rng.uniform(0, 2 * math.pi)
        gate = affinity.rotate(box(u - 0.6, 2.9, u + 0.6, 4.5), math.degrees(a), origin=(u, 0))
        false_gates = [affinity.rotate(box(u - 0.45, 3.5, u + 0.45, 4.5), math.degrees(a + d), origin=(u, 0)) for d in (1.9, -2.2)]
        key = Point(u, 0).buffer(1.7, 64).difference(affinity.rotate(box(u - 2, -2, u + 2, -0.55), k * 40, origin=(u, 0)))
        parts.append(disc.difference(U(gate, key, *false_gates)))
    return U(*parts)


def dimple_key():
    bow = box(-41, -3.9, -31, 3.9).buffer(0.6).difference(Point(-37.5, 0).buffer(1.8, 64))
    blade = Polygon([(-31.5, -2.7), (35.5, -2.7), (38.5, 0), (35.5, 2.7), (-31.5, 2.7)])
    rng = np.random.default_rng(12)
    dimples = []
    for row, v in enumerate((1.2, -1.2)):
        for u in np.arange(-26 + row * 2.6, 32, 5.2):
            dimples.append(Point(u, v).buffer(rng.choice([0.45, 0.65, 0.85]), 48))
    shoulder = stroke([(-30.5, -3.3), (-30.5, 3.3)], 0.6)
    return U(bow, blade).difference(U(*dimples, shoulder))


def schematic():
    w = 0.6
    parts = [stroke([(-37, 2.6), (40, 2.6)], w), stroke([(-37, -2.6), (40, -2.6)], w)]
    # battery on the left: long plate (+) over short plate (-)
    parts += [stroke([(-37, 2.6), (-37, 0.9)], w), stroke([(-37, -2.6), (-37, -0.9)], w),
              stroke([(-38.8, 0.9), (-35.2, 0.9)], w), stroke([(-37.9, -0.9), (-36.1, -0.9)], 0.9)]

    def resistor(u0, v0):
        zz = [(u0, v0)] + [(u0 + 0.8 + i * 1.1, v0 + (1.0 if i % 2 == 0 else -1.0)) for i in range(5)] + [(u0 + 6.6, v0)]
        return stroke(zz, w), box(u0, v0 - 0.4, u0 + 6.6, v0 + 0.4)

    r1, gap1 = resistor(-31, 2.6)
    parts[0] = parts[0].difference(gap1)
    # LED on the top rail
    led = U(Polygon([(-15, 1.0), (-15, 4.2), (-12, 2.6)]), stroke([(-11.8, 1.0), (-11.8, 4.2)], w))
    parts[0] = parts[0].difference(box(-15, 2.2, -11.8, 3.0))
    # capacitor across the rails
    cap = U(stroke([(0, 2.6), (0, 0.5)], w), stroke([(-1.6, 0.5), (1.6, 0.5)], w),
            stroke([(-1.6, -0.5), (1.6, -0.5)], w), stroke([(0, -0.5), (0, -2.6)], w))
    # second resistor upright
    zz = [(12, 2.6), (12, 2.2)] + [(12 + (1.0 if i % 2 == 0 else -1.0), 1.6 - i * 0.8) for i in range(5)] + [(12, -2.2), (12, -2.6)]
    r2 = stroke(zz, w)
    # switch on the bottom rail
    parts[1] = parts[1].difference(box(22, -3.2, 28, -2.0))
    sw = U(Point(22.4, -2.6).buffer(0.6, 32), Point(27.6, -2.6).buffer(0.6, 32), stroke([(22.4, -2.6), (27.2, -0.6)], w))
    # ground symbol at the right
    gnd = U(stroke([(40, 2.6), (40, -2.6)], w), stroke([(38, -2.6), (42, -2.6)], w))
    dots = U(*[Point(p).buffer(0.75, 32) for p in ((0, 2.6), (0, -2.6), (12, 2.6), (12, -2.6))])
    return U(*parts, r1, led, cap, r2, sw, gnd, dots)


def binary_open():
    bits = "".join(f"{ord(c):08b}" for c in "OPEN")
    pitch = 74 / len(bits)
    parts = []
    for k, b in enumerate(bits):
        u = -37 + (k + 0.5) * pitch
        if b == "1":
            parts.append(stroke([(u, -2.4), (u, 2.4)], 1.0))
        else:
            parts.append(Point(u, 0).buffer(0.6, 32))
    for k in range(1, 4):   # byte separators
        u = -37 + k * 8 * pitch
        parts.append(stroke([(u, -3.6), (u, -3.0)], 0.6))
        parts.append(stroke([(u, 3.0), (u, 3.6)], 0.6))
    parts += [stroke([(-46, 3.6), (46, 3.6)], 0.6), stroke([(-46, -3.6), (46, -3.6)], 0.6)]
    return U(*parts)


def smd_board(seed):
    rng = np.random.default_rng(seed)
    parts, holes = [], []
    comps = []
    for u in np.arange(-36, 37, 9):
        v = rng.choice([-1.8, 1.8])
        kind = rng.choice(["r", "c", "sot"])
        comps.append((u, v, kind))
        if kind in ("r", "c"):
            L = 3.4 if kind == "r" else 2.6
            parts += [box(u - L / 2, v - 0.8, u - L / 2 + 1.0, v + 0.8), box(u + L / 2 - 1.0, v - 0.8, u + L / 2, v + 0.8)]
            if kind == "r":
                parts.append(box(u - 0.5, v - 0.75, u + 0.5, v + 0.75).exterior.buffer(0.3))
        else:
            parts += [box(u - 1.6, v - 1.4, u - 0.6, v - 0.6), box(u + 0.6, v - 1.4, u + 1.6, v - 0.6), box(u - 0.5, v + 0.6, u + 0.5, v + 1.4)]
    # traces between neighbouring parts
    for (u1, v1, _), (u2, v2, _) in zip(comps, comps[1:]):
        a, b = (u1 + 1.7, v1), (u2 - 1.7, v2)
        mid = (a[0] + b[0]) / 2
        parts.append(stroke([a, (mid - abs(v2 - v1) / 2, v1), (mid + abs(v2 - v1) / 2, v2), b], 0.6))
    for u in np.arange(-31.5, 33, 9):
        v = rng.choice([-3.2, 0, 3.2])
        parts.append(Point(u, v).buffer(0.85, 32))
        holes.append(Point(u, v).buffer(0.32, 24))
        parts.append(stroke([(u, v), (u, 0 if v else 1.8)], 0.6))
    return U(*parts)


def bga_field(seed):
    nf = noise(seed, n=4, scale=0.5)
    dots = []
    for u in np.arange(-40, 41, 1.3):
        for v in np.arange(-3.9, 4.0, 1.3):
            d = nf(np.array(u), np.array(v)) + (u / 40) * 1.6
            if d > -0.2:
                r = 0.48 if d < 0.8 else 0.62
                dots.append(Point(u, v).buffer(r, 24))
    return U(*dots)


def circuit_key():
    bow = Point(-35, 0).buffer(4.2, 96).difference(Point(-35, 0).buffer(2.2, 96))
    neck = Polygon([(-31.2, -1.4), (-27.5, -2.9), (-27.5, 2.9), (-31.2, 1.4)])
    parts = [bow, neck]
    for v, e in zip(np.arange(-2.4, 2.5, 1.2), (10, 30, 18, 36, 24)):
        parts.append(stroke([(-28, v), (e, v)], 0.6))
        parts.append(Point(e + 0.3, v).buffer(0.55, 32))
    return U(*parts)


def circuit_pins():
    solid = pins_top()
    vias = []
    for u in (-22, -11, 0, 11, 22):
        vias += [Point(u, 0.4).buffer(0.4, 24), Point(u, -2.2).buffer(0.4, 24)]
    return solid.difference(U(*vias))


DESIGNS = {
    "tuxedo": ("Tuxedo: shirt front and bow tie / pinstripes", tuxedo_top, tuxedo_bottom),
    "damascus": ("Damascus steel: random / ladder", lambda: damascus(11), lambda: damascus(23, ladder=True)),
    "topo": ("Topographic map: summit / valley", lambda: topo(5, peak=(14, 0.5)), lambda: topo(8)),
    "pin-tumbler": ("Pin tumbler cutaway / key", pins_top, pins_bottom),
    "circuit": ("Circuit board: chip / traces", lambda: circuit(3, chip=True), lambda: circuit(9)),
    "waves": ("Seigaiha waves / Greek key", seigaiha, meander),
    "morse-hex": ("Morse 'OPEN SESAME' / honeycomb", morse, lambda: honeycomb(4)),
    "damascus-raindrop-feather": ("Damascus: raindrop / feather", lambda: damascus_raindrop(31), damascus_feather),
    "damascus-twist-mokume": ("Damascus: twist / mokume-gane", lambda: damascus_twist(41), lambda: mokume(52)),
    "pick-set": ("Pick set: hook, half-diamond, rakes / tension wrenches and padlock", pick_set, tension_set),
    "disc-dimple": ("Disc detainer discs / dimple key", disc_detainer, dimple_key),
    "schematic-binary": ("Circuit schematic / 'OPEN' in binary", schematic, binary_open),
    "smd-bga": ("SMD parts and traces / BGA pad field", lambda: smd_board(61), lambda: bga_field(62)),
    "circuit-lock": ("Circuit key / circuit pin stacks", circuit_key, circuit_pins),
}


# ---------- shells ----------

def load_shell(name):
    m = trimesh.load(SRC / f"{name}.3mf").to_geometry()
    z = m.bounds[0][2] if name == "bottomshell" else m.bounds[1][2]
    sgn = -1 if name == "bottomshell" else 1
    sel = (m.face_normals[:, 2] * sgn > 0.999) & (np.abs(m.triangles_center[:, 2] - z) < 1e-3)
    face = unary_union([Polygon(t[:, :2]) for t in m.triangles[sel]]).buffer(0.01).buffer(-0.01)
    return m, z, face


def to_manifold(m):
    return mf.Manifold(mf.Mesh(vert_properties=np.asarray(m.vertices, np.float32),
                               tri_verts=np.asarray(m.faces, np.uint32)))


def from_manifold(man):
    mesh = man.to_mesh()
    return np.asarray(mesh.vert_properties)[:, :3].astype(float), np.asarray(mesh.tri_verts)


def cross_section(geom):
    contours = []
    geoms = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    for g in geoms:
        if g.is_empty or g.area < 1e-4:
            continue
        g = orient(g, 1.0)
        contours.append(np.asarray(g.exterior.coords)[:-1])
        contours += [np.asarray(h.coords)[:-1] for h in g.interiors]
    return mf.CrossSection(contours, mf.FillRule.Positive)


def clean(art, face):
    h = MIN_FEATURE / 2
    art = art.intersection(face.buffer(-EDGE_MARGIN))
    art = art.buffer(-h, 16).buffer(h, 16)    # drop white features thinner than MIN_FEATURE
    art = art.buffer(h, 16).buffer(-h, 16)    # fill black gaps narrower than MIN_FEATURE
    art = art.intersection(face.buffer(-EDGE_MARGIN))
    art = art.buffer(0)
    if isinstance(art, Polygon):
        art = MultiPolygon([art])
    elif not isinstance(art, MultiPolygon):
        art = MultiPolygon([g for g in getattr(art, "geoms", []) if isinstance(g, Polygon)])
    return MultiPolygon([g for g in art.geoms if g.area > 0.15])


def build_side(shell_name, art_view):
    """art_view is in outside-view coords; returns (shell_mesh, art_mesh) face-down at z=0, plus art in mesh XY."""
    m, z, face = SHELLS[shell_name]
    art_xy = art_view if shell_name == "topshell" else affinity.scale(art_view, 1, -1, origin=(0, 0))
    art_xy = clean(art_xy, face)
    man = to_manifold(m)
    cs = cross_section(art_xy)
    if shell_name == "bottomshell":
        cutter = mf.Manifold.extrude(cs, DEPTH + 0.1).translate((0, 0, z - 0.1))
    else:
        cutter = mf.Manifold.extrude(cs, DEPTH + 0.1).translate((0, 0, z - DEPTH))
    body, inlay = man - cutter, man ^ cutter
    out = []
    for part in (body, inlay):
        v, f = from_manifold(part)
        if shell_name == "topshell":          # roll over the long axis so the art face is on the bed
            v = v * np.array([1, -1, -1])
            v[:, 2] += z
        else:
            v[:, 2] -= z
        out.append((v, f))
    return out, art_xy, abs(inlay.volume())


# ---------- Bambu Studio 3MF ----------

def mesh_xml(oid, v, f):
    vs = "\n".join(f'     <vertex x="{a:.5f}" y="{b:.5f}" z="{c:.5f}"/>' for a, b, c in v)
    ts = "\n".join(f'     <triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in f)
    return (f'  <object id="{oid}" p:UUID="{uuid.uuid4()}" type="model">\n   <mesh>\n    <vertices>\n{vs}\n'
            f'    </vertices>\n    <triangles>\n{ts}\n    </triangles>\n   </mesh>\n  </object>\n')


def write_3mf(path, objects, title):
    """objects: list of (name, [(part_name, extruder, v, f), ...], (x, y)) placed on a 256 mm bed."""
    ns = ('xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" '
          'xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" '
          'xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06"')
    sub, main_objs, items, cfg_objs, plate, assemble = [], [], [], [], [], []
    pid = 1
    oid = 100
    for k, (name, parts, (x, y)) in enumerate(objects):
        oid += 1
        comps, cfg_parts = [], []
        for pname, ext, v, f in parts:
            sub.append(mesh_xml(pid, v, f))
            comps.append(f'    <component p:path="/3D/Objects/object_1.model" objectid="{pid}" '
                         f'p:UUID="{uuid.uuid4()}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>')
            cfg_parts.append(f'    <part id="{pid}" subtype="normal_part">\n'
                             f'      <metadata key="name" value="{pname}"/>\n'
                             f'      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n'
                             f'      <metadata key="extruder" value="{ext}"/>\n    </part>')
            pid += 1
        main_objs.append(f'  <object id="{oid}" p:UUID="{uuid.uuid4()}" type="model">\n   <components>\n'
                         + "\n".join(comps) + '\n   </components>\n  </object>')
        tr = f"1 0 0 0 1 0 0 0 1 {x} {y} 0"
        items.append(f'  <item objectid="{oid}" p:UUID="{uuid.uuid4()}" transform="{tr}" printable="1"/>')
        cfg_objs.append(f'  <object id="{oid}">\n    <metadata key="name" value="{name}"/>\n'
                        f'    <metadata key="extruder" value="1"/>\n' + "\n".join(cfg_parts) + '\n  </object>')
        plate.append(f'    <model_instance>\n      <metadata key="object_id" value="{oid}"/>\n'
                     f'      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="{oid * 10}"/>\n'
                     f'    </model_instance>')
        assemble.append(f'   <assemble_item object_id="{oid}" instance_id="0" transform="{tr}" offset="0 0 0"/>')
    head = ('<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<model unit="millimeter" xml:lang="en-US" {ns} requiredextensions="p">\n'
            ' <metadata name="BambuStudio:3mfVersion">1</metadata>\n'
            f' <metadata name="Title">{title}</metadata>\n')
    main = (head + ' <resources>\n' + "\n".join(main_objs) + '\n </resources>\n'
            f' <build p:UUID="{uuid.uuid4()}">\n' + "\n".join(items) + '\n </build>\n</model>\n')
    subm = (head + ' <resources>\n' + "".join(sub) + ' </resources>\n <build/>\n</model>\n')
    cfg = ('<?xml version="1.0" encoding="UTF-8"?>\n<config>\n' + "\n".join(cfg_objs) +
           '\n  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value=""/>\n'
           '    <metadata key="locked" value="false"/>\n' + "\n".join(plate) +
           '\n  </plate>\n  <assemble>\n' + "\n".join(assemble) + '\n  </assemble>\n</config>\n')
    rel = '<Relationship Target="{}" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>'
    rels = ('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n '
            + rel.format("/3D/3dmodel.model") + '\n</Relationships>\n')
    mrels = ('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n '
             + rel.format("/3D/Objects/object_1.model") + '\n</Relationships>\n')
    ctypes = ('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
              ' <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n'
              ' <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n'
              ' <Default Extension="png" ContentType="image/png"/>\n'
              ' <Default Extension="config" ContentType="text/xml"/>\n</Types>\n')
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", ctypes)
        z.writestr("_rels/.rels", rels)
        z.writestr("3D/3dmodel.model", main)
        z.writestr("3D/_rels/3dmodel.model.rels", mrels)
        z.writestr("3D/Objects/object_1.model", subm)
        z.writestr("Metadata/model_settings.config", cfg)


# ---------- previews ----------

def draw(ax, face, art_view, title):
    from matplotlib.patches import PathPatch
    from matplotlib.path import Path as MPath

    def patch(g, color):
        geoms = g.geoms if hasattr(g, "geoms") else [g]
        for p in geoms:
            if p.is_empty:
                continue
            rings = [p.exterior] + list(p.interiors)
            verts, codes = [], []
            for r in rings:
                c = list(r.coords)
                verts += c
                codes += [MPath.MOVETO] + [MPath.LINETO] * (len(c) - 2) + [MPath.CLOSEPOLY]
            ax.add_patch(PathPatch(MPath(verts, codes), facecolor=color, edgecolor="none"))
    patch(face.buffer(1.0), "#1d1d1f")
    patch(art_view, "#f4f4f2")
    ax.set_xlim(-43, 43)
    ax.set_ylim(-6.5, 6.5)
    ax.set_aspect("equal")
    ax.axis("off")
    ax.set_title(title, fontsize=9, loc="left")


def main(names):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    global SHELLS
    SHELLS = {n: load_shell(n) for n in ("topshell", "bottomshell")}
    (OUT / "previews").mkdir(parents=True, exist_ok=True)
    sheet = []
    for i, name in enumerate(DESIGNS, 1):
        if names and name not in names:
            continue
        title, top_fn, bot_fn = DESIGNS[name]
        (top_parts, top_xy, top_vol) = build_side("topshell", top_fn())
        (bot_parts, bot_xy, bot_vol) = build_side("bottomshell", bot_fn())
        top_view = top_xy
        bot_view = affinity.scale(bot_xy, 1, -1, origin=(0, 0))
        objs = [
            (f"{name}-top", [("topshell", 1, *top_parts[0]), (f"{name}-top-art", 2, *top_parts[1])], (128, 142)),
            (f"{name}-bottom", [("bottomshell", 1, *bot_parts[0]), (f"{name}-bottom-art", 2, *bot_parts[1])], (128, 114)),
        ]
        stem = f"handle-art-{i:02d}-{name}"
        write_3mf(OUT / f"{stem}.3mf", objs, title)
        fig, axs = plt.subplots(2, 1, figsize=(10, 3.2))
        draw(axs[0], SHELLS["topshell"][2], top_view, f"{title}  —  TOP shell (outside view, pick end right)")
        draw(axs[1], SHELLS["topshell"][2], bot_view, "BOTTOM shell (outside view, handle rolled over, pick end right)")
        fig.tight_layout()
        fig.savefig(OUT / "previews" / f"{stem}.png", dpi=160, facecolor="white")
        plt.close(fig)
        sheet.append((stem, title, top_view, bot_view))
        print(f"{stem}: top art {top_vol:.1f} mm3, {len(top_xy.geoms)} pieces; bottom art {bot_vol:.1f} mm3, {len(bot_xy.geoms)} pieces")
    if not names:
        for s in range(0, len(sheet), 7):          # one contact sheet per 7 designs
            chunk = sheet[s:s + 7]
            fig, axs = plt.subplots(len(chunk) * 2, 1, figsize=(10, 1.45 * len(chunk) * 2))
            for k, (stem, title, tv, bv) in enumerate(chunk):
                draw(axs[2 * k], SHELLS["topshell"][2], tv, f"{s + k + 1}. {title} — top")
                draw(axs[2 * k + 1], SHELLS["topshell"][2], bv, "bottom")
            fig.tight_layout()
            suffix = "" if s == 0 else f"-{s // 7 + 1}"
            fig.savefig(OUT / f"handle-art-contact-sheet{suffix}.png", dpi=130, facecolor="white")
            plt.close(fig)


def combine(numbers):
    """One plate holding both shells of each design, e.g. combine(["02", "04", "05"])."""
    global SHELLS
    SHELLS = {n: load_shell(n) for n in ("topshell", "bottomshell")}
    keys = list(DESIGNS)
    objs = []
    ys = 128 + 16 * (np.arange(2 * len(numbers)) - (2 * len(numbers) - 1) / 2)
    for k, num in enumerate(numbers):
        name = keys[int(num) - 1]
        _, top_fn, bot_fn = DESIGNS[name]
        top_parts = build_side("topshell", top_fn())[0]
        bot_parts = build_side("bottomshell", bot_fn())[0]
        objs.append((f"{num}-{name}-top", [("topshell", 1, *top_parts[0]), (f"{name}-top-art", 2, *top_parts[1])], (128, ys[2 * k + 1])))
        objs.append((f"{num}-{name}-bottom", [("bottomshell", 1, *bot_parts[0]), (f"{name}-bottom-art", 2, *bot_parts[1])], (128, ys[2 * k])))
    path = OUT / f"handle-art-combo-{'-'.join(numbers)}.3mf"
    write_3mf(path, objs, "Handle art combo " + " ".join(numbers))
    print(path)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--combine"]:      # python build/generate_handle_artwork.py --combine 02 04 05
        combine(sys.argv[2:])
    else:
        main(sys.argv[1:])
