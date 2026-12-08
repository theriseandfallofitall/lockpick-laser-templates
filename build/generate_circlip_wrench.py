#!/usr/bin/env python3
"""Circlip wrench: flat lock-disassembly multitool (clip hooks, serrated clip pusher, plug stands).

Writes generated/lock-tools/circlip-wrench__*.svg/.dxf, mm 1:1, no kerf offset. Sizes, steel and use: docs/circlip-wrench.md.
The openings are set by the lock sizes below; the body stays 127 x 22 mm.

  python build/generate_circlip_wrench.py --plug-large 13 --plug-small 10.1 --clearance 0.5
"""
import argparse, math, sys
from pathlib import Path

from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parent))
import laser_io as W

ap = argparse.ArgumentParser()
ap.add_argument("--plug-large", type=float, default=13.0, help="plug diameter for the large stand hole, mm (euro, Yale, Schlage, Kwikset)")
ap.add_argument("--plug-small", type=float, default=10.1, help="plug diameter for the small stand hole, mm (padlocks)")
ap.add_argument("--clearance", type=float, default=0.5, help="added to both plug diameters, mm")
ap.add_argument("--body", type=float, default=17.0, help="cylinder body diameter the serrated scoop fits round, mm")
ap.add_argument("--hook-large", type=float, default=15.9, help="large hook opening, mm")
ap.add_argument("--hook-medium", type=float, default=11.6, help="medium hook opening, mm")
ap.add_argument("--hook-small", type=float, default=9.6, help="small hook opening, mm")
ap.add_argument("--tab", type=float, default=1.5, help="width and height of the keyway tab in each stand hole, mm (0 = none)")
ap.add_argument("--lanyard", type=float, default=5.0, help="lanyard hole diameter, mm (0 = none)")
ap.add_argument("--serration", type=float, default=0.25, help="serration depth, mm (0 = smooth)")
a = ap.parse_args()
for opt, lo, hi in (("hook_large", 12, 18), ("hook_medium", 9, 13), ("hook_small", 7, 11), ("body", 12, 25)):
    if not lo <= getattr(a, opt) <= hi:        # outside this the hook tip or the post between the hooks is lost
        ap.error(f"--{opt.replace('_', '-')} must be {lo} to {hi} mm")

L, H, MIN_WEB = 127.0, 22.0, 1.2
PITCH = 0.7                                    # serration pitch along the arc, mm
X_SCOOP, X_SMALL, X_LANYARD, X_LARGE, X_HOOK = 40.4, 51.1, 68.2, 85.5, 108.7


def arc(cx, cy, r, a0, a1, step=0.15):
    """Points from angle a0 to a1 in degrees; y is down, so 90 points at the bottom edge and 270 at the top."""
    n = max(8, math.ceil(abs(math.radians(a1 - a0)) * r / step))
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def toothed(cx, cy, r, a0, a1, depth):
    """Arc with V teeth. Valleys sit `depth` outside r (depth < 0: inside), so tooth tips stay on the nominal radius."""
    n = max(2, round(abs(math.radians(a1 - a0)) * r / PITCH)) * 2
    return [(cx + (r + depth * (i % 2)) * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + (r + depth * (i % 2)) * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def round_corners(g, r):
    """Round outside corners only: inside corners, where a clip end sits, stay sharp."""
    return g.buffer(-r, quad_segs=24).buffer(r, quad_segs=24)


def bite(cx, d, depth, ledge, run):
    """Small clip hook opening on the bottom edge: an arc, then a step that stops the free end of the clip.
    depth = height above the bottom edge, ledge = height of the step, run = width of the flank below it."""
    r = d / 2; cy = H - depth + r
    end = -math.degrees(math.asin((cy - (H - ledge)) / r))
    start = 180.0 if cy <= H else 180.0 + math.degrees(math.asin((cy - H) / r))
    pts = arc(cx, cy, r, start, 360 + end)
    x, y = pts[-1]
    pts += [(x + 0.5, y + 0.45), (x + 1.8, y - 0.1), (x + 1.8 + run, H + 0.01), (x + 2.2 + run, H + 2), (pts[0][0], H + 2)]
    return Polygon(pts)


# body: full-radius right end, swept left end that runs down to the hook tip
R = H / 2
sweep = [(14.1 - 14.1 * math.sin(t * math.pi / 160), 17.0 - 17.0 * math.cos(t * math.pi / 160)) for t in range(81)]
nose = [((1 - t) ** 2 * 0 + 2 * t * (1 - t) * 0 + t * t * 2.9, (1 - t) ** 2 * 17 + 2 * t * (1 - t) * 20.6 + t * t * H) for t in (i / 24 for i in range(1, 25))]
body = Polygon(sweep + nose + [(L - R, H)] + arc(L - R, R, R, 90, -90))

# left end: medium and small hooks
cut = [bite(8.9, a.hook_medium, 7.4, 4.8, 1.8), bite(26.0, a.hook_small, 5.4, 3.7, 1.4)]
body = round_corners(body.difference(unary_union(cut)), 0.2)

# right end: large hook with an inward claw, and a serrated heel opposite it
r = a.hook_large / 2; cy = H - 9.5 + r
claw_y = H - 3.3
ang = math.degrees(math.asin((claw_y - cy) / r))
pts = arc(X_HOOK, cy, r, 180, 360 + ang)
x, y = pts[-1]
hook = Polygon(pts + [(x - 1.8, y + 0.1), (x + 0.2, H + 0.01), (x + 0.2, H + 2), (X_HOOK - r, H + 2)])
body = body.difference(hook)
hr, hx = 3.2, X_HOOK - r                       # heel: rounded bottom-left corner of the hook opening
heel_c = (hx - hr, H - hr)
heel = Polygon([(hx + 0.5, H - hr)] + toothed(*heel_c, hr, 0, 90, -a.serration) + [(hx - hr, H + 0.5), (hx + 0.5, H + 0.5)])
body = body.difference(heel)

# top edge: serrated scoop, 5.2 mm deep, pushes a clip back on round the cylinder body
sr = a.body / 2 + 0.1; scy = 5.2 - sr
half = math.degrees(math.acos(-scy / sr))
scoop = toothed(X_SCOOP, scy, sr, 90 + half, 90 - half, a.serration)
body = body.difference(Polygon(scoop + [(scoop[-1][0], -2), (scoop[0][0], -2)]))

# plug stands: hole plus a tab that sits in the keyway, so the plug cannot roll
stands = []
for cx, plug in ((X_SMALL, a.plug_small), (X_LARGE, a.plug_large)):
    pr = (plug + a.clearance) / 2; pcy = H - 1.7 - pr
    hole = Point(cx, pcy).buffer(pr, quad_segs=64)
    stands.append(hole)
    if a.tab:
        hole = hole.difference(box(cx - a.tab / 2, pcy + pr - a.tab, cx + a.tab / 2, pcy + pr + 1))
    body = body.difference(hole)
if a.lanyard:
    stands.append(Point(X_LANYARD, R).buffer(a.lanyard / 2, quad_segs=48)); body = body.difference(stands[-1])

# refuse sizes that break the part or leave it too thin to survive prying
b = body.bounds
if (body.geom_type != "Polygon" or not body.is_valid or not all(c.is_valid for c in cut + [hook]) or len(body.interiors) != len(stands)
        or r > 9.5 or abs(b[2] - b[0] - L) > 0.3 or abs(b[3] - b[1] - H) > 0.05 or body.buffer(-MIN_WEB / 2).geom_type != "Polygon"):
    sys.exit("These sizes do not fit in the 127 x 22 mm body: reduce the hook, body or plug sizes.")
edge = body.exterior
webs = [s.distance(edge) for s in stands] + [p.distance(q) for i, p in enumerate(stands) for q in stands[i + 1:]]
if min(webs) < MIN_WEB:
    sys.exit(f"Thinnest web is {min(webs):.2f} mm; at least {MIN_WEB} mm is needed: reduce the plug sizes.")

OUT = W.ROOT / "generated/lock-tools"; OUT.mkdir(parents=True, exist_ok=True)
stem = OUT / f"circlip-wrench__plugs-{a.plug_small:g}-{a.plug_large:g}__steel-0.80mm"
for old in OUT.glob("circlip-wrench__*"):
    if old.name[:-4] != stem.name:             # plug sizes are in the name: do not leave the last size behind
        old.unlink()
W.write_pair(stem, [("circlip-wrench", W.place(body))], title="Circlip wrench, 0.8 mm hard spring steel, mm 1:1, no kerf offset")
print(f"{stem.relative_to(W.ROOT).as_posix()}: {b[2] - b[0]:.1f} x {b[3] - b[1]:.1f} mm, thinnest web {min(webs):.2f} mm")
