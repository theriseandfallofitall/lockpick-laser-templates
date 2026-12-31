#!/usr/bin/env python3
"""Build the library page: one clean page, current files only, tabs for Picks / Tension / Handles / Lock tools /
Fit tests / Blade layouts / Print / Customise. Click any card image to see it large.
Families whose files are absent (e.g. the private originals in the public repo) are simply left out.

  python build/build_site.py                 # writes INDEX.html (+ LASER-FILES.html redirect)
  python build/build_site.py --page index.html   # public / GitHub Pages build

Sizes and the hacksaw-fit flag come from validation/LASER-FILE-CHECKS.json, so run
tools/check_laser_files.py first. Repo-relative. Writes INDEX.html, a redirect at LASER-FILES.html
(old link) and display-only thumbnails in previews/laser-index/.
Superseded families are not shown; they stay in git and archive/ (see CURRENT-RELEASE.md).
"""
import argparse, html, json, re, sys
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser(); ap.add_argument("--page", default="INDEX.html"); ARGS = ap.parse_args()
checks = {r["stem"]: r for r in json.loads((ROOT / "validation/LASER-FILE-CHECKS.json").read_text(encoding="utf-8"))["files"]}
esc = html.escape
THUMBS = ROOT / "previews/laser-index"
sys.path.insert(0, str(ROOT / "build"))
import pick_shapes as PS   # the same numbers the generators used, handed to the customiser
# Public repo that takes design submissions (opens a prefilled new-issue page). Empty = the dialog only downloads the file
# and tells the person to send it to the library owner. Taken from the public export's git remote (lockpick-laser-templates).
SUBMIT_URL = "https://github.com/theriseandfallofitall/lockpick-laser-templates"
MADE = set()   # thumbnails written this run; the rest are left over from removed designs


def thumb(stem):
    """Display-only copy for the dark page: every cut shape gets the same fill and a visible non-scaling stroke,
    whatever colour the cut file uses (red, black, none); blue guide lines stay blue. Cut files are untouched."""
    src = (ROOT / (stem + ".svg")).read_text(encoding="utf-8")

    def recolour(m):
        tag = m.group(0)
        guide = re.search(r'stroke="(#0000ff|blue)"', tag, re.I)
        tag = re.sub(r'\s(fill|stroke|stroke-width|vector-effect|style)="[^"]*"', "", tag)
        attrs = ('fill="none" stroke="#8fd3ff"' if guide else 'fill="#d6d6da" fill-opacity=".16" stroke="#d6d6da"') + ' stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"'
        return tag[:-2].rstrip() + " " + attrs + "/>" if tag.endswith("/>") else tag[:-1].rstrip() + " " + attrs + ">"
    src = re.sub(r"<(?:path|circle|rect|polygon|polyline|ellipse)(?=[\s/>])[^>]*>", recolour, src)
    out = THUMBS / (stem.replace("/", "__") + ".svg")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(src, encoding="utf-8")
    MADE.add(out.name)
    return out.relative_to(ROOT).as_posix()


def stems(pattern):
    return sorted(s for s in checks if re.search(pattern, s) and checks[s].get("svg_bbox_mm"))


def pretty(s):
    s = s.replace("-", " ").replace("_", " ")
    s = re.sub(r"\bpick ", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:1].upper() + s[1:]


def laser_card(stem, name, extra=()):
    r = checks[stem]
    bb = r.get("dxf_bbox_mm") or r["svg_bbox_mm"]
    fit = r.get("fits_hacksaw_12.7mm")
    pdf = [("PDF", stem + ".pdf")] if (ROOT / (stem + ".pdf")).exists() else []
    return dict(name=name, size=f"{bb[0]:.1f} × {bb[1]:.1f} mm", fit=fit, thumb=thumb(stem),
                links=[("SVG", stem + ".svg"), ("DXF", stem + ".dxf")] + pdf + list(extra))


def file_card(name, img, size, links):
    return dict(name=name, size=size, fit=None, thumb=img, links=links)


# ---------------------------------------------------------------- "Customise this": library design -> customiser values
# Only designs the customiser can draw get a button. Values match build/pick_shapes.py and the generator, so the
# customiser starts from the same shape (its outline code is its own, so tiny differences in rounding are possible).
HOOKS = {i: dict(tip="hook", tipH=h, bendR=R, lean=90 - a, tipW=w) for i, h, R, a, w, _ in PS.HOOKS}
DIAMONDS = {i: dict(tip="halfDiamond", tipH=h, tipL=b) for i, h, b, _ in PS.DIAMONDS}
FIXED = {
    "rake-bogota-2": dict(tip="rake", waveStyle="up", peaks=2, tipL=9, tipH=1.65, tipW=0.9),
    "rake-bogota-3": dict(tip="rake", waveStyle="up", peaks=3, tipL=13.5, tipH=1.65, tipW=0.9),
    "rake-snake": dict(tip="rake", waveStyle="both", peaks=4, tipL=12, tipH=0.85, tipW=0.9),
    "rake-city": dict(tip="custom", tipL=12.6, custom="0 2.2 2.2 0.6 0.6 2.8 2.8 1.2 1.2 2.4 2.4 -1.2"),
    "rake-triple-peak": dict(tip="custom", tipL=8.6, custom="0 2.4 0.9 2.8 0.9 2.4 -1.2"),
    "wafer-half-ball": dict(tip="halfBall", tipH=3.2),
    "wafer-single-ball": dict(tip="ball", tipH=4.0),
    "wafer-zigzag-rake": dict(tip="custom", tipL=16.2, custom="0 2.4 0 2.4 0 2.4 0 2.4 0 -1.4"),
    "wafer-wide-rocker": dict(tip="rake", waveStyle="up", peaks=2, tipL=14, tipH=2.4, tipW=1.2),
    "lever-lifter-hook-3.5": dict(tip="hook", tipH=3.5, bendR=1.8, lean=5, tipW=1.2),
    "lever-lifter-hook-5.0": dict(tip="hook", tipH=5.0, bendR=1.8, lean=5, tipW=1.2),
    "dimple-flat-flag": dict(tip="dimple", tipL=2.0, tipW=2.5),
}
WARDED_L, WARDED_T, CURTAIN = (4.0, 5.5, 6.8), (2.5, 3.5), (6, 8)
FIXED.update({f"warded-L-{b:.1f}": dict(tip="warded", tipW=2.0, tipH=b) for b in WARDED_L})
FIXED.update({f"warded-T-{b:.1f}": dict(tip="wardedT", tipW=2.0, tipH=b) for b in WARDED_T})
FIXED.update({f"lever-curtain-wrench-{b}": dict(tip="curtain", tipW=3.5, tipH=float(b)) for b in CURTAIN})


def _tip_top(build):
    return build(0.0)[0].bounds[1]   # highest point of the tip (y down) above the shaft centreline


TIP_TOP = {i: _tip_top(lambda x, h=h, R=R, a=a, w=w: PS.hook(x, h, R, a, w)) for i, h, R, a, w, _ in PS.HOOKS}
TIP_TOP.update({f"hook-swept-{h:.1f}": _tip_top(lambda x, h=h: PS.swept_hook(x, h, PS.swept_reach(h))) for h in PS.SWEPT})
TIP_TOP.update({i: _tip_top(lambda x, h=h, b=b: PS.profile(x, PS.half_diamond(h, b))) for i, h, b, _ in PS.DIAMONDS})
TIP_TOP.update({i: _tip_top(f) for i, f, _ in PS.RAKES})
TIP_TOP.update({f"lever-lifter-hook-{h:.1f}": _tip_top(lambda x, h=h: PS.hook(x, h, 1.8, 85, 1.2, 2.0)) for h in (3.5, 5.0)})
# warded / curtain / dimple tips: bounds of the shapes in generate_home_workshop.py (tip_warded_L / _T, tip_curtain, tip_dimple_flag;
# that module generates on import, so the boxes are reproduced here: shaft 2.2 mm tall, dimple shaft 1.6 mm, flag 2.5 mm tall)
from shapely.geometry import box as _box
from shapely.ops import unary_union as _union
for _b in WARDED_L:
    TIP_TOP[f"warded-L-{_b:.1f}"] = _union([_box(0, -1.1, 3, 1.1), _box(1, -1.1 - _b, 3, 1.1)]).bounds[1]
for _b in WARDED_T:
    TIP_TOP[f"warded-T-{_b:.1f}"] = _union([_box(1, -1.1 - _b, 3, 1.1 + _b), _box(0, -1.1, 3, 1.1)]).bounds[1]
for _b in CURTAIN:
    TIP_TOP[f"lever-curtain-wrench-{_b}"] = _union([_box(0, -1.1, 3.5, 1.1), _box(0, -1.1 - _b, 3.5, 1.1)]).bounds[1]
TIP_TOP["dimple-flat-flag"] = _union([_box(0, -0.8, 8, 0.8), _box(6, -1.25, 8, 1.25)]).bounds[1]
TIP_TOP["wafer-wide-rocker"] = _tip_top(lambda x: PS.wave_rake(x, 2, 14.0, 2.6, sh=1.6, w_end=1.2))


def pick_custom(base, style, shaft):
    """Customiser values (as a URL query) for an own-design pick, or None when the customiser cannot draw it."""
    comb = re.match(r"pin-comb-(kwikset|schlage)-(\d)$", base)
    if comb:
        first, pitch = PS.COMB_LOCKS[comb.group(1)]
        p = dict(tip="comb", n=int(comb.group(2)), pitch=round(pitch, 2), first=round(first, 2), tipW=PS.COMB_TOOTH_W,
                 tipH=PS.COMB_TOOTH_H, shaftH=PS.COMB_BODY)   # the customiser joins a comb straight to the handle, as the generator does
    else:
        p = HOOKS.get(base) or DIAMONDS.get(base) or FIXED.get(base)
        if base.startswith("hook-swept-"):
            h = float(base.rsplit("-", 1)[1])
            p = dict(tip="swept", tipH=h, tipL=round(PS.swept_reach(h), 2), tipW=0.9)
        if p is None or not shaft:
            return None
        sl, sh = shaft
        # generator: neck to x0 + 10, tip at x0 + sl; a tip taller than the handle is lowered until it fits (dy in
        # build_other), which the customiser does with its shaft offset (sweep, + = down)
        top = TIP_TOP.get(base, -sh / 2)
        drop = max(0.0, -(5.0 if style == "xacto" else 4.5) - top)
        p = dict(p, shaftL=sl - 10, shaftH=sh, sweep=round(drop, 2), neckL=17 if style == "xacto" else 26)
    q = dict(tool="pick", handle="xacto" if style == "xacto" else "full", holes=1 if style != "xacto" else 0, flatEdge=1 if style == "flush" else 0, **p)
    return q


def tension_custom(stem):
    """Customiser values for the tension-tools-v2 bars it can draw (U, Z, single, BOK L), else None."""
    n = stem.rsplit("/", 1)[1]
    m = re.match(r"TOK-C__tip-([\d.]+)-([\d.]+)__short-([\d.]+)$", n)
    if m:
        return dict(tool="tension", dirA="up", tipA=m[1], linA=m[3], dirB="up", tipB=m[2], linB=m[3])
    m = re.match(r"TOK-Z__tip-([\d.]+)__short-([\d.]+)-long-([\d.]+)$", n)
    if m:
        return dict(tool="tension", dirA="up", tipA=m[1], linA=m[2], dirB="down", tipB=m[1], linB=m[3])
    m = re.match(r"TOK-L-SINGLE__tip-([\d.]+)__short-([\d.]+)$", n)
    if m:
        return dict(tool="tension", dirA="up", tipA=m[1], linA=m[2], dirB="none")
    m = re.match(r"BOK-L__tip-([\d.]+)__leg-([\d.]+)$", n)
    if m:
        return dict(tool="tension", shaftW=3.0, dirA="none", dirB="down", tipB=m[1], linB=round(float(m[2]) - 1.5, 2))   # customiser counts the leg below its 1.5 mm step
    return None


def custom_link(c, q):
    if q:
        c["custom"] = urlencode(dict(q, name=c["name"]))
    return c


# ---------------------------------------------------------------- content (current files only; absent families skipped)
exists = lambda rel: (ROOT / rel).exists()
MAN = json.loads((ROOT / "manifest-home-workshop.json").read_text(encoding="utf-8")) if exists("manifest-home-workshop.json") else []
T = {}

# Picks: one card per design PER HANDLE STYLE ("flat" / "xacto"); a switch on the Picks tab shows one style at a time.
# Each card has labelled rows of SVG / DXF / PDF buttons instead of one long list.
def fmt_row(label, svg):
    """[label, [(SVG, ...), (DXF, ...), (PDF, ...)]] for one variant, given its SVG path (PDF only if built)."""
    st = svg[:-4]
    return [label, [("SVG", st + ".svg"), ("DXF", st + ".dxf")] + ([("PDF", st + ".pdf")] if (ROOT / (st + ".pdf")).exists() else [])]


def styled(stem, name, rows, style, note=""):
    c = laser_card(stem, name); c["links"] = [l for _, ls in rows for l in ls]; c["rows"] = rows; c["style"] = style
    if note:
        c["note"] = note
    return c


LOCKS = [("pin tumbler", "Pin tumbler"), ("wafer", "Wafer"), ("warded", "Warded"), ("lever (mortice)", "Lever (mortice)"), ("dimple", "Dimple")]
by_id = {r["id"]: r for r in MAN}
for lock, chip in LOCKS:
    cards = []
    for r in MAN:
        if r["family"] != "other-lock-picks" or r.get("lock_type") != lock:
            continue
        base = r["id"].split("__")[0]
        if r.get("handle") == "full-handle":
            holes = next(f for f in r["files"] if "__holes" in f and f.endswith(".svg"))
            plain = next(f for f in r["files"] if "__no-holes" in f and f.endswith(".svg"))
            cards.append(custom_link(styled(holes[:-4], pretty(base), [fmt_row("With holes", holes), fmt_row("No holes", plain)], "flat flush" if base.startswith("pin-comb") else "flat", r.get("note", "")),   # combs already run along the bottom edge
                                     pick_custom(base, "flat", r.get("shaft_mm"))))
            br = by_id.get(base + "__full-handle-flush")            # the pick runs along the bottom of the handle
            if br:
                bs = [f for f in br["files"] if f.endswith(".svg")]
                cards.append(custom_link(styled(bs[0][:-4], pretty(base), [fmt_row("With holes", bs[0]), fmt_row("No holes", bs[1])], "flush", r.get("note", "")),
                                         pick_custom(base, "flush", r.get("shaft_mm"))))
            xr = by_id.get(base + "__xacto")
            if xr:
                xs = [f for f in xr["files"] if f.endswith(".svg")]
                rows = [fmt_row("Plain", xs[0])] + ([fmt_row("Tang hole", xs[1])] if len(xs) > 1 else [])
                fr = by_id.get(base + "__xacto-flat-edge")          # optional flat-edge version (one side = the blade's back)
                if fr:
                    fs = [f for f in fr["files"] if f.endswith(".svg")]
                    rows += [fmt_row("Flat edge", fs[0])] + ([fmt_row("Flat edge + hole", fs[1])] if len(fs) > 1 else [])
                cards.append(custom_link(styled(xs[0][:-4], pretty(base), rows, "xacto", r.get("note", "")),
                                         pick_custom(base, "xacto", xr.get("shaft_mm"))))
        elif r.get("handle") == "bar":
            c = laser_card(r["files"][0][:-4], pretty(base) + " " + r["id"].split("__")[1] + " mm"); c["note"] = r.get("note", "")
            cards.append(c)                                     # no handle: shown in both styles
    T[("picks", chip)] = cards


def oid(s):
    return re.sub(r"__steel.*", "", s.rsplit("/", 1)[1])


orig = []
for s in stems(r"^generated/picks/pick-.*steel-0\.50mm$"):
    hp = f"generated/picks-with-holes/{oid(s)}__holes-3.40mm-at-15-50.svg"
    orig.append(styled(hp[:-4] if (ROOT / hp).exists() else s, pretty(oid(s)),
                       ([fmt_row("With holes", hp)] if (ROOT / hp).exists() else []) + [fmt_row("No holes", s + ".svg")], "flat"))
for s in stems(r"^generated/xacto-tang-v2/pick-"):
    if "__hole-" in s:
        continue
    hs = s + "__hole-2.2.svg"
    orig.append(styled(s, pretty(re.sub(r"-xacto-v2.*", "", s.rsplit("/", 1)[1])),
                       [fmt_row("Plain", s + ".svg")] + ([fmt_row("Tang hole", hs)] if (ROOT / hs).exists() else []), "xacto"))
T[("picks", "Originals")] = orig


def tension_name(s):
    n = s.rsplit("/", 1)[1]
    tips = re.search(r"tip-([\d.]+)(?:-([\d.]+))?", n)
    t = (f"tips {tips.group(1)} / {tips.group(2)} mm" if tips and tips.group(2) else f"tip {tips.group(1)} mm") if tips else ""
    kinds = [("TOK-STRAIGHT-BEND-SERRATED", "TOK straight, serrated (bend)"), ("TOK-STRAIGHT-BEND", "TOK straight (bend)"),
             ("BOK-STRAIGHT-BEND", "BOK straight (bend)"), ("TOK-C", "TOK U-bar, both ends up"), ("TOK-L-SINGLE", "TOK single-ended"),
             ("TOK-Z", "TOK Z-bar, short + recessed"), ("BOK-L", "BOK L-wrench"), ("ADV__flex-gauge", "Flex-gauge tensioner"),
             ("ADV__curved", "Curved finger-pad TOK"), ("ADV__Z-bar", "TOK + BOK combo"), ("ADV__tension-card", "Tension card 85 × 54")]
    kinds += [("ADV__multi-arm", "Multi-arm wrench"), ("ADV__tension-wheel", "Tension wheel Ø40"), ("ADV__comb-bar", "Comb bar (tension + comb)")]
    k = next((v for key, v in kinds if n.startswith(key)), pretty(n.replace("ADV__", "").split("__")[0]))
    if n.startswith("ADV__comb-bar"):
        lk, pins = re.match(r"([a-z]+)-(\d+)-pin", n.split("comb-bar-")[1]).groups()
        k += f" · {lk.capitalize()} {pins}-pin"
        t = ""
    return f"{k} · {t}" if t else k


tt = sorted(stems(r"^generated/tension-tools-v2/"), key=lambda s: "/TOK-C" not in s)   # U-bars first: the usual first tool
T[("tension", "Fits a hacksaw blade")] = [custom_link(laser_card(s, tension_name(s)), tension_custom(s)) for s in tt if checks[s].get("fits_hacksaw_12.7mm")]
T[("tension", "Wider sheet")] = [custom_link(laser_card(s, tension_name(s)), tension_custom(s)) for s in tt
                                 if not checks[s].get("fits_hacksaw_12.7mm") and "/ADV__" not in s]
T[("tension", "Advanced")] = [laser_card(s, tension_name(s)) for s in tt if "/ADV__" in s]

def bar_thumb():
    """Card picture of the DIY bar (100 x 10 mm, slotted and tapped at both ends) with an X-Acto-tang hook in it."""
    s = next(s for s in stems(r"^generated/other-lock-picks/.*hook-deep__xacto") if "flat-edge" not in s)
    d = re.search(r'<path[^>]*\sd="([^"]+)"', (ROOT / (s + ".svg")).read_text(encoding="utf-8")).group(1)
    pts = [(float(a), float(b)) for a, b in re.findall(r"(-?[\d.]+)[ ,]+(-?[\d.]+)", d)]
    x0 = min(x for x, _ in pts); ys = [y for x, y in pts if x < x0 + 2]
    dx, dy = 90 - x0, 12 - (min(ys) + max(ys)) / 2                       # the 10 mm tang sits in the right-hand slot
    w = 90 + max(x for x, _ in pts) - x0 + 3
    line = 'stroke="#d6d6da" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"'
    out = THUMBS / "diy-bar-handle.svg"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 0 {w + 3:.1f} 24"><path d="{d}" transform="translate({dx:.2f} {dy:.2f})" fill="#d6d6da" fill-opacity=".16" {line}/>'
                   f'<rect x="0" y="7" width="100" height="10" rx="1" fill="#333338" {line}/>'
                   f'<path d="M0 12H12M88 12H100" stroke-dasharray="4 3" {line}/><g fill="#0f0f10" {line}><circle cx="5" cy="9.4" r="1.5"/><circle cx="95" cy="9.4" r="1.5"/></g></svg>', encoding="utf-8")
    MADE.add(out.name)
    return out.relative_to(ROOT).as_posix()


# Handles
dh = "generated/diy-handle/"
if exists(dh + "DIY-HANDLE__drawing-preview.png"):
    T[("handles", "DIY bar handle")] = [file_card("Bar handle, Ø10 with M3 grub screws · takes every X-Acto-tang pick", bar_thumb(),
                                                  "Hand tools or lathe · print at 100 %",
                                                  [("Drawing + marking wrap PDF", dh + "DIY-HANDLE__drawing-and-marking-wrap__A4.pdf"),
                                                   ("End disc SVG", dh + "DIY-HANDLE__end-marking-disc.svg"), ("End disc DXF", dh + "DIY-HANDLE__end-marking-disc.dxf")])]
# Lock tools (taking locks apart)
T[("tools", "Lock disassembly")] = [dict(laser_card(s, "Circlip wrench · plug stands for " + " and ".join(re.search(r"plugs-([\d.]+)-([\d.]+)", s).groups()) + " mm plugs"),
                                         note="0.8 mm hard spring steel. Hooks pull or push clips off, the serrated scoop pushes them on, the holes hold a plug upright. "
                                              "Try a card or plastic copy on your locks first.")
                                    for s in stems(r"^generated/lock-tools/circlip-wrench__")]
# Fit tests
fit = ([laser_card(s, "Laser / printer scale check · must measure 50 × 20 mm") for s in stems(r"^generated/calibration/")]
       + [laser_card(s, "X-Acto tang " + re.search(r"tang-([\d.]+)", s).group(1) + " mm · " + re.search(r"(\d+)-holes", s).group(1) + " hole(s)")
          for s in stems(r"^generated/xacto-tang-v2/fit-tests/FIT-TEST")])
T[("fit", "Cut these first")] = fit
# Blade layouts: holes / no-holes pairs share one card (labelled rows); spine-edge layouts have their own chips
LAY = json.loads((ROOT / "generated/hacksaw-blade-layouts/layouts.json").read_text(encoding="utf-8"))["layouts"]
SETNAME = [("own-picks-xacto", "", "Picks · X-Acto"), ("own-picks-full-handle", "", "Picks · flat, centred"),
           ("own-picks-full-handle", "spine", "Picks · flat, on the blade edge"), ("own-picks-xacto-flat-edge", "spine", "Picks · X-Acto, on the blade edge"), ("tension-tools-v2", "", "Tension tools"),
           ("xacto-v2-picks", "", "Originals · X-Acto"), ("original-picks", "", "Originals · centred"),
           ("original-picks", "spine", "Originals · on the blade edge"), ("jig", "", "Jig")]
NOTE_SPINE = "Each handle's straight edge sits on the blade's smooth back edge: that side is already cut. Teeth side down."
for key, mode, label in SETNAME:
    cards = []
    for l in LAY:
        parts = l["set"].split("__")
        if parts[0] != key or "with-holes" in parts or ("spine" in parts) != (mode == "spine"):
            continue
        stem = l["files"][0][:-4]
        nm = ("Blade jig · cut once from 3 mm sheet" if key == "jig" else
              f"Blade {l['sheet']:02d} · " + ", ".join(pretty(re.sub(r"(-xacto-v2|__xacto|__full-handle|__tip.*|__short.*)$", "", o)) for o in l["outlines"]))
        if "no-holes" in parts:
            twin = stem.replace("__no-holes__", "__with-holes__")
            c = styled(stem, nm, [fmt_row("No holes", stem + ".svg")] + ([fmt_row("With holes", twin + ".svg")] if (ROOT / (twin + ".svg")).exists() else []), None)
        else:
            c = laser_card(stem, nm)
        if mode == "spine":
            c["note"] = NOTE_SPINE
        elif l.get("ends_use_blade_pin_holes"):
            c["note"] = "End picks sit flush at the blade ends: the blade's pin hole becomes a lanyard hole."
        cards.append(c)
    T[("blade", label)] = cards
# Print
pdfs = sorted((ROOT / "generated/print-sheets").glob("*.pdf")) if exists("generated/print-sheets") else []
SHEETS = {"fit-tests": "Fit tests (print these first)", "own-picks-full-handle-with-holes": "Picks · centred · with holes", "own-picks-full-handle-no-holes": "Picks · centred · no holes",
          "own-picks-full-handle-flush": "Picks · flush with the bottom", "own-picks-xacto": "Picks · X-Acto tang", "own-picks-xacto-flat-edge": "Picks · X-Acto tang · flat edge",
          "tension-tools": "Tension tools", "original-picks-with-holes": "Originals · with holes", "original-picks-no-holes": "Originals · no holes", "xacto-picks": "Originals · X-Acto tang"}
sheet = lambda p: p.stem.split("__")[0]
pdfs.sort(key=lambda p: list(SHEETS).index(sheet(p)) if sheet(p) in SHEETS else 99)
T[("print", "A4 sheets")] = [file_card(SHEETS.get(sheet(p), pretty(sheet(p))), "", "A4 · print at 100 % / Actual size",
                                       [("Download A4 PDF", p.relative_to(ROOT).as_posix())]) for p in pdfs]

# Community: designs submitted with consent (CC BY 4.0), imported by build/import_submissions.py
CD = ROOT / "generated/community/designs.json"
COMMUNITY = json.loads(CD.read_text(encoding="utf-8")) if CD.exists() else []
if COMMUNITY:
    def _size(svg):
        m = re.search(r'<svg[^>]*\swidth="([\d.]+)(?:mm)?"[^>]*\sheight="([\d.]+)', (ROOT / svg).read_text(encoding="utf-8"))
        return f"{float(m[1]):.1f} × {float(m[2]):.1f} mm" if m else "1:1 mm"
    cards = []
    for d in COMMUNITY:
        svg = next(f for f in d["files"] if f.endswith(".svg"))
        c = dict(name=d["title"], size=_size(svg), fit=None, thumb=thumb(svg[:-4]),
                 links=[(f.rsplit(".", 1)[1].upper(), f) for f in d["files"]],
                 note=("Design by " + d["credit"] + " · " if d.get("credit") else "") + "licence " + d.get("licence", "CC-BY-4.0").replace("CC-BY-", "CC BY "))
        if d.get("query"):
            c["custom"] = d["query"]
        cards.append(c)
    T[("community", "Community designs")] = cards

TABS = [("picks", "Picks", "Choose where the pick sits on its handle. The holes are Ø3.40 mm, 15 and 50 mm from the end, for bolting on handle scales."),
        ("tension", "Tension tools", "TOK = top of the keyway, BOK = bottom of the keyway. New to this? Start with a U-bar. "
                                     "Use the 4.7 mm end for normal plugs and the 10.7 mm end for recessed ones. Blue lines are bend lines."),
        ("handles", "Handles", "The DIY bar handle takes every X-Acto-tang pick."),
        ("tools", "Lock tools", "For taking apart and reassembling locks you own."),
        ("fit", "Fit tests", "Cut or print these before a full set. X-Acto tangs: hole count = position in the series; use the widest that clamps without forcing."),
        ("blade", "Blade layouts", "One file per 12.7 × 315 mm hacksaw blade, parts evenly spaced with at least 6 mm between them to saw apart. "
                                   "Cut the jig once, leave it on the bed, drop a blade in, run a layout at the same origin. Blue = blade outline, do not output."),
        ("print", "Print at home", "No laser? Print these at 100 % (Actual size) on any printer, check the 100 mm bar, cut out, glue to the steel and file to the line."),
        ("community", "Community", "Designs shared by other people, each under CC BY 4.0 with credit to the designer. Same rules as everything else: cut or print a test piece first."),
        ("custom", "Customise", "")]
ORDER = ["custom", "picks", "tension", "print", "blade", "fit", "handles", "tools", "community"]   # what most visitors look for first
TABS.sort(key=lambda t: ORDER.index(t[0]))
STYLE = {"flat": "centred", "flush": "flush with the bottom", "xacto": "X-Acto tang"}


def card_html(c, tab="", group=""):
    style = STYLE.get((c.get("style") or "").split(" ")[0], "")
    full = c["name"] + (", " + style if style else "")          # links are read out one by one: each names its design
    badge = "" if c["fit"] is None else ('<span class="ok">fits blade</span>' if c["fit"] else '<span class="no">needs wider sheet</span>')
    if c.get("rows"):
        links = "".join(f'<div class="dl"><span class="rl">{esc(lab)}</span>' + "".join(f'<a download href="{esc(h)}" aria-label="{esc(f)}: {esc(full)}, {esc(lab.lower())}">{esc(f)}</a>' for f, h in ls) + "</div>"
                        for lab, ls in c["rows"])
    else:
        links = '<div class="dl">' + "".join(f'<a download href="{esc(h)}" aria-label="{esc(l)}: {esc(full)}">{esc(l)}</a>' for l, h in c["links"]) + "</div>"
    words = [c["name"], tab, group, style, c.get("note") or "", "fits hacksaw blade" if c["fit"] else "", " ".join(h for _, h in c["links"])]
    q = esc(re.sub(r"[-‑]", "", " ".join(words)).lower())          # the search box drops hyphens too: x-acto = xacto
    img = (f'<button class="img" data-big="{esc(c["thumb"])}" aria-label="Enlarge {esc(c["name"])}"><img loading="lazy" src="{esc(c["thumb"])}" alt=""></button>'
           if c["thumb"] else "")
    n = len(re.findall("<a ", links))   # one button; site/download.js opens a pop-up with these files. A single file needs no pop-up
    links = (f'<div class="files" hidden>{links}</div><button type="button" class="get" data-name="{esc(full)}" aria-label="Download {esc(full)}" aria-haspopup="dialog">Download</button>' if n > 1
             else re.sub(r">(?:Download )?([^<>]+)</a>", r">Download \1</a>", links))
    if c.get("custom"):   # opens the Customise tab with this design loaded (shareable link)
        links += f'<div class="dl"><a class="cust" href="#custom?{esc(c["custom"])}" data-ck="{esc(c["custom"])}" aria-label="Customise this: {esc(full)}">Customise this</a></div>'
    note = f'<p class="note">{esc(c["note"])}</p>' if c.get("note") else ""
    st = f' data-style="{c["style"]}"' if c.get("style") else ""
    return f'<article data-q="{q}"{st}>{img}<h3>{esc(c["name"])}</h3><p>{esc(c["size"])} {badge}</p>{note}<div class="dls">{links}</div></article>'

CUSTOM = """<div class="custom"><form id="ck-form" onsubmit="return false"></form><div class="ck-out"><div class="ck-pin"><div class="ck-res"><p id="ck-info"></p><div class="dl"><button type="button" id="ck-get" class="get-b" aria-haspopup="dialog">Download or submit</button><a id="ck-submit" hidden href="#" data-submit="__SUBMIT__">Submit to the library</a></div></div>
<p id="ck-warn"></p><div id="ck-view"></div></div><div id="ck-ol-slot" hidden></div>
<p class="note">Built in your browser: mm 1:1, no kerf. Make a test piece first; custom shapes are only checked for size.</p></div></div>"""
sections, tabs = [], []
for key, title, intro in TABS:
    if key == "custom":
        if exists("site/customizer.js"):
            tabs.append('<button data-tab="custom" class="cta">Customise</button>')
            sections.append('<section id="sec-custom" hidden><p class="intro">Design a pick or tension bar step by step, or draw your own, then download the file.</p>' + CUSTOM.replace("__SUBMIT__", esc(SUBMIT_URL)) + '</section>')
        continue
    groups = [(chip, cards) for (k, chip), cards in T.items() if k == key and cards]
    if not groups:
        continue
    n = sum(sum(1 for x in c if "flat" in (x.get("style") or "flat")) for _, c in groups)
    tabs.append(f'<button data-tab="{key}">{esc(title)} <small>{n}</small></button>')
    count = lambda cards: sum(1 for c in cards if "flat" in (c.get("style") or "flat"))
    chips = "".join(f'<button data-chip="{i}">{esc(chip)} <small>{count(cards)}</small></button>' for i, (chip, cards) in enumerate(groups))
    switch = ('<div class="switch" role="group" aria-label="Handle style"><button data-style="flat" class="on" aria-pressed="true">Centred</button>'
              '<button data-style="flush" aria-pressed="false">Flush with the bottom</button><button data-style="xacto" aria-pressed="false">X-Acto tang</button></div>') if key == "picks" else ""
    few = key != "picks" and sum(len(c) for _, c in groups) <= 20        # a short tab shows everything under headings, no filter
    head = lambda chip: f"<h2>{esc(chip)}</h2>" if few and len(groups) > 1 else f'<h2 class="found">{esc(title)} · {esc(chip)}</h2>'
    chips = "" if few else f'<div class="chips" role="group" aria-label="{"Lock type" if key == "picks" else "Show"}">{chips}</div>'
    body = "".join(f'<div class="group" data-group="{i}">{head(groups[i][0])}<div class="grid">{"".join(card_html(c, title, groups[i][0]) for c in cards)}</div></div>'
                   for i, (_, cards) in enumerate(groups))
    sections.append(f'<section id="sec-{key}" data-style="flat" hidden><p class="intro">{esc(intro)}</p>{switch}{chips}{body}</section>')

CSS = (ROOT / "site/library.css").read_text(encoding="utf-8")
JS = """
const $=s=>document.querySelectorAll(s);
const setHdr=()=>{const n=document.querySelector('nav');document.documentElement.style.setProperty('--hdr',(getComputedStyle(n).position==='sticky'?n.offsetHeight:0)+'px')};addEventListener('resize',setHdr);
function tab(k,push){document.body.dataset.tab=k;setHdr();const on=document.querySelector('nav [data-tab="'+k+'"]');if(on){const w=on.parentNode;w.scrollTo({left:on.offsetLeft-w.clientWidth/2+on.offsetWidth/2})}$('nav button').forEach(b=>{const on=b.dataset.tab===k;b.classList.toggle('on',on);on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});$('main section').forEach(s=>s.hidden=s.id!=='sec-'+k);
 const sec=document.getElementById('sec-'+k);if(sec&&sec.querySelector('.chips')&&!sec.querySelector('.chips .on'))chip(sec,0);if(location.hash.slice(1).split('?')[0]!==k)history[push?'pushState':'replaceState'](null,'','#'+k);if(k==='custom'&&window.ckShown)ckShown()}
function chip(sec,i){sec.querySelectorAll('.chips button').forEach(b=>{const on=+b.dataset.chip===+i;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
 sec.querySelectorAll('.group').forEach(g=>g.hidden=+g.dataset.group!==+i)}
$('nav button').forEach(b=>b.onclick=()=>{q.value='';q.oninput();tab(b.dataset.tab,true);scrollTo(0,0)});
// Back and Forward move between tabs (site/customizer.js reloads the design in a #custom? address)
addEventListener('popstate',()=>{const h=location.hash.slice(1).split('?')[0]||'picks';if(document.getElementById('sec-'+h)){q.value='';q.oninput();tab(h)}});
$('.chips button').forEach(b=>b.onclick=()=>chip(b.closest('section'),b.dataset.chip));
$('.switch button').forEach(b=>b.onclick=()=>{const sec=b.closest('section');sec.dataset.style=b.dataset.style;
 sec.querySelectorAll('.switch button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});
 // chips count the cards of this style; a group without any is not offered
 const st=b.dataset.style;let first=null;sec.querySelectorAll('.chips button').forEach(c=>{const g=sec.querySelector('.group[data-group="'+c.dataset.chip+'"]');
  const n=[...g.querySelectorAll('article')].filter(a=>!a.dataset.style||a.dataset.style.split(' ').includes(st)).length;c.querySelector('small').textContent=n;c.hidden=!n;if(n&&!first)first=c});
 const cur=sec.querySelector('.chips .on');if((!cur||cur.hidden)&&first)chip(sec,first.dataset.chip)});
$('button.img').forEach(b=>b.onclick=()=>{const a=b.closest('article');document.getElementById('big-t').textContent=a.querySelector('h3').textContent;
 document.getElementById('big-i').src=b.dataset.big;document.getElementById('big-d').innerHTML=a.querySelector('.dls').innerHTML;big.showModal()});
document.querySelector('header form').onsubmit=e=>{e.preventDefault();q.blur()};
big.onclick=e=>{if(e.target===big)big.close()};
document.addEventListener('click',e=>{const a=e.target.closest('a.cust');if(!a||!window.ckLoad)return;e.preventDefault();
 if(big.open)big.close();q.value='';q.oninput();history.pushState(null,'','#custom?'+a.dataset.ck);window.ckLoad(a.dataset.ck);tab('custom');scrollTo(0,0)});
q.oninput=()=>{const v=q.value.toLowerCase().replace(/[-‑]/g,'').trim();document.body.classList.toggle('searching',!!v);
 if(!v){const k=(document.querySelector('nav .on')||{dataset:{}}).dataset.tab||'picks';$('main section').forEach(s=>s.hidden=s.id!=='sec-'+k);
  $('main section').forEach(s=>{if(s.querySelector('.chips'))chip(s,(s.querySelector('.chips .on')||{dataset:{chip:0}}).dataset.chip)});$('article').forEach(a=>a.hidden=false);none.hidden=found.hidden=true;return}
 $('main section').forEach(s=>s.hidden=s.id==='sec-custom');$('.group').forEach(g=>g.hidden=false);
 $('article').forEach(a=>a.hidden=!v.split(/\\s+/).every(w=>a.dataset.q.includes(w)));
 $('.group').forEach(g=>g.hidden=!g.querySelector('article:not([hidden])'));const n=$('article:not([hidden])').length,t=q.value.trim();
 found.hidden=none.hidden=false;found.textContent=n?n+(n===1?' design':' designs')+' for “'+t+'”':'No designs match “'+t+'”';none.hidden=!!n};
document.getElementById('clear').onclick=()=>{q.value='';q.oninput();q.focus()};
const p=new URLSearchParams(location.search),h=location.hash.slice(1).split('?')[0];
const legacy={corbeau:'picks',knife:'picks',tension:'tension'}[p.get('family')]||({wood:'handles',cases:'handles'}[p.get('view')]||p.get('view'));
const start=document.getElementById('sec-'+h)?h:(legacy&&document.getElementById('sec-'+legacy)?legacy:'picks');
$('main section').forEach(s=>{if(s.querySelector('.chips'))chip(s,0)});tab(start);
"""
# words people search for: they are in the title, the heading and the text, not in a hidden list
TITLE = "Lockpick templates: free SVG, DXF and PDF cut files"
DESC = ("Free lockpick templates and tension tool templates as SVG, DXF and print-ready PDF files, for laser cutting, CNC or filing by hand. "
        "Hooks, rakes, half-diamonds, combs and handles, plus a lockpick designer in the browser.")
PUBLIC = ARGS.page != "INDEX.html"
SITE_URL = "https://theriseandfallofitall.github.io/lockpick-laser-templates/"
meta = ""
if PUBLIC:
    ld = {"@context": "https://schema.org", "@type": "Dataset", "name": "Lockpick templates", "description": DESC, "url": SITE_URL, "isAccessibleForFree": True,
          "license": "https://creativecommons.org/licenses/by/4.0/", "keywords": ["lockpick templates", "lock pick templates", "lockpick SVG", "lockpick DXF", "tension tool template", "laser cut lock picks", "lockpicking"]}
    meta = (f'<link rel="canonical" href="{SITE_URL}"><meta property="og:type" content="website"><meta property="og:title" content="{esc(TITLE)}">'
            f'<meta property="og:description" content="{esc(DESC)}"><meta property="og:url" content="{SITE_URL}"><meta property="og:image" content="{SITE_URL}docs/screenshot.png">'
            f'<meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">{json.dumps(ld)}</script>')
page = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        f'<meta name="color-scheme" content="dark"><meta name="theme-color" content="#0a0a0b"><title>{esc(TITLE)}</title><meta name="description" content="{esc(DESC)}">{meta}<style>' + CSS + '</style></head><body>'
        '<header class="wrap"><form class="top" role="search"><div><h1>Lockpick templates</h1><p class="tag">Free lockpick SVG, DXF and PDF files to laser cut, print or file by hand, all at 1:1 in millimetres.</p></div>'
        '<input id="q" type="search" aria-label="Search every design" placeholder="Search: wafer, hook, comb, U-bar"></form></header>'
        '<nav aria-label="Library"><div class="wrap">' + "".join(tabs) + '</div></nav><main><p id="found" role="status" hidden></p>' + "".join(sections) + '<p id="none" hidden>Try a shorter word, such as hook, rake or tension. <button type="button" id="clear">Clear search</button></p></main>'
        '<dialog id="big" aria-labelledby="big-t"><div class="bar"><h3 id="big-t"></h3><button class="x" onclick="big.close()">Close</button></div><img id="big-i" alt=""><div class="dls" id="big-d"></div></dialog>'
        '<footer><p>These lockpick templates are 1:1 in millimetres. Import at 100 % (never “fit to bed” or “fit to page”), no kerf offset. '
        'Red / layer CUT = cut line. Blue / layer REFERENCE-DO-NOT-CUT = guide only. Cut or print the fit tests first. Only use these tools on locks you own or have permission to pick.</p></footer>'
        + "".join(f'<script src="site/{n}.js"></script>' for n in ("download", "trace-image", "freehand", "customizer", "submit") if exists(f"site/{n}.js")) + '<script>' + JS + '</script></body></html>')
(ROOT / ARGS.page).write_text(page, encoding="utf-8")
for old in [p for p in THUMBS.glob("*.svg") if p.name not in MADE]:
    old.unlink()
if ARGS.page == "INDEX.html":
    (ROOT / "LASER-FILES.html").write_text('<!doctype html><meta charset="utf-8"><title>Moved</title>'
                                           '<meta http-equiv="refresh" content="0; url=INDEX.html"><a href="INDEX.html">This page moved to INDEX.html</a>',
                                           encoding="utf-8")
print(ARGS.page, sum(len(v) for v in T.values()), "cards")
