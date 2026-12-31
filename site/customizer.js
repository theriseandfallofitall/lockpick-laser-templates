// Pick and tension-tool customiser: builds the outline in the browser and downloads SVG / DXF (mm, 1:1).
// Pure functions at the top (also run under Node for tests: `node site/customizer.js --selftest <dir>`).
"use strict";

const CK = (() => {
  const BLADE_USABLE = 10.7; // 12.7 mm blade minus tooth margin and spine clearance

  // ---------- defaults (also the "Reset all" values) and presets
  const PICK_BASE = { handle: "full", handleL: 62, handleH: 9, handleEnd: "round", holes: true, holeD: 3.4, hole1: 15, hole2: 50,
    tangW: 5.8, tangL: 10, shoulderL: 2, shoulderW: 10, tangHole: false, tangHoleD: 2.2, tangHoleX: 5, tangHole2: false, tangHole2X: 10, flatEdge: false, neckL: 18, shaftL: 40, shaftH: 1.2, sweep: 0,
    tip: "hook", tipH: 3.0, tipW: 0.9, tipL: 10, bendR: 1.8, peaks: 3, waveStyle: "up", lean: 8, n: 5, pitch: 3.81, first: 6.27, custom: "0 2.2 0.6 2.8 1.2 2.4 0", tipDraw: "top", tipEdge: "", tipPath: "0,0 0.6,0.1 1.15,0.35 1.55,0.8 1.78,1.35 1.88,1.95 1.96,2.55 2.05,3.15",
    curl: 40, wardSlot: false, tilt: 0, fillet: false, filletR: 0.4, filletA: 30,
    handleEdge: "", gripButt: 2.0, gripBelly: 0.8, gripWaist: 1.5, gripWaistPos: 0.8, gripSlope: 0 };
  const TENSION_BASE = { length: 76, shaftW: 3.4, dirA: "up", tipA: 2.4, linA: 4.7, dirB: "up", tipB: 2.8, linB: 4.7, serr: false,
    outer: "round", outerR: 0.3, tipCorner: "sharp", tipCornerR: 0.5, legCorner: "round", legCornerR: 0.8, ovalStretch: 1.6, wave: 0, waves: 1,
    tipStyle: "square", stepW: 0.6, pad: 0, padL: 24 };
  const OUTLINE_BASE = { olPts: "", olLen: 100, olSmooth: 0, olSnap: 0, olMix: "whole", olSplit: 50, olBlend: 8, olHoles: false, olCap: true };
  // stock the part is cut from: a 12.7 mm hacksaw blade (10.7 mm usable) by default, any sheet height, or no limit
  const STOCK_BASE = { stock: "blade", stockH: 25 };
  const BASE = { tool: "pick", ...PICK_BASE, ...TENSION_BASE, ...OUTLINE_BASE, ...STOCK_BASE };
  const PRESETS = {
    pick: [
      // same shapes and numbers as build/pick_shapes.py (hooks and rakes are bent strips: no right-angle corners)
      ["hookM", "Medium hook", { tip: "hook", tipH: 3.0, tipW: 0.9, bendR: 1.8, lean: 8 }],
      ["hookS", "Short hook", { tip: "hook", tipH: 2.0, tipW: 0.9, bendR: 1.6, lean: 10 }],
      ["hookD", "Deep hook", { tip: "hook", tipH: 4.2, tipW: 0.9, bendR: 2.0, lean: 6 }],
      ["hookO", "Offset hook (tip leans forward)", { tip: "hook", tipH: 3.0, tipW: 0.9, bendR: 1.8, lean: 28 }],
      ["sweptS", "Swept hook, short (shaft curves up)", { tip: "swept", tipH: 1.6, tipL: 2.9, tipW: 0.9 }],
      ["sweptM", "Swept hook, medium", { tip: "swept", tipH: 3.0, tipL: 4.0, tipW: 0.9 }],
      ["sweptD", "Swept hook, deep", { tip: "swept", tipH: 5.0, tipL: 5.6, tipW: 0.9 }],
      ["diaS", "Small half-diamond", { tip: "halfDiamond", tipH: 1.6, tipL: 1.6 }],
      ["diaM", "Medium half-diamond", { tip: "halfDiamond", tipH: 2.0, tipL: 2.0 }],
      ["diaL", "Large half-diamond", { tip: "halfDiamond", tipH: 2.6, tipL: 2.6 }],
      ["diaD", "Steep half-diamond", { tip: "halfDiamond", tipH: 3.2, tipL: 1.8 }],
      ["bogota2", "Bogota, two humps", { tip: "rake", waveStyle: "up", peaks: 2, tipL: 9, tipH: 1.65, tipW: 0.9 }],
      ["bogota", "Bogota, three humps", { tip: "rake", waveStyle: "up", peaks: 3, tipL: 13.5, tipH: 1.65, tipW: 0.9 }],
      ["snake", "Snake rake", { tip: "rake", waveStyle: "both", peaks: 4, tipL: 12, tipH: 0.85, tipW: 0.9 }],
      ["city", "City rake (L-rake)", { tip: "custom", tipL: 12.6, custom: "0 2.2 2.2 0.6 0.6 2.8 2.8 1.2 1.2 2.4 2.4 -1.2" }],
      ["triple", "Triple-peak rake", { tip: "custom", tipL: 8.6, custom: "0 2.4 0.9 2.8 0.9 2.4 -1.2" }],
      ["saw", "Sawtooth rake (strokes)", { tip: "saw", tipH: 2.4, n: 5, pitch: 2.4 }],
      ["ball", "Single ball", { tip: "ball", tipH: 4 }],
      ["halfBall", "Half ball", { tip: "halfBall", tipH: 4 }],
      ["snowman", "Double ball (snowman)", { tip: "doubleBall", tipH: 4 }],
      ["combK", "Comb, Kwikset 5-pin", { tip: "comb", n: 5, pitch: 3.81, first: 6.27, tipW: 1.6, tipH: 5.0, shaftH: 2.0 }],
      ["combS", "Comb, Schlage 5-pin", { tip: "comb", n: 5, pitch: 3.96, first: 5.87, tipW: 1.6, tipH: 5.0, shaftH: 2.0 }],
      ["warded", "Warded L bit", { tip: "warded", tipH: 4, tipW: 2.0, shaftH: 2.2 }],
      ["lever", "Lever lifter (UK mortice)", { tip: "hook", tipH: 3.5, tipW: 1.2, bendR: 1.8, lean: 5, shaftH: 2.0, shaftL: 60 }],
      ["paw", "High hook, tip curls forward (monkey-paw style)", { tip: "paw", tipH: 4.0, tipW: 0.9, bendR: 1.6, lean: 0, curl: 45 }],
      ["gonzo", "Tall round-nose hook (Gonzo-style)", { tip: "hook", tipH: 3.6, tipW: 1.2, bendR: 1.6, lean: 4 }],
      ["deforest", "Short hook, tip angled forward (DeForest-style)", { tip: "hook", tipH: 2.2, tipW: 0.9, bendR: 1.0, lean: 35 }],
      ["reach", "Long-reach swept hook (Reach-style)", { tip: "swept", tipH: 3.4, tipL: 7.0, tipW: 0.9 }],
      ["worm", "Worm rake (four low humps)", { tip: "rake", waveStyle: "up", peaks: 4, tipL: 14, tipH: 1.2, tipW: 0.9 }],
      ["wrake", "W-rake (three sharp peaks)", { tip: "custom", tipL: 9, custom: "0 2.2 0.5 2.2 0.5 2.2 -1.2" }],
      ["wardT", "Warded T bit", { tip: "wardedT", tipH: 3.5, tipW: 2.0, shaftH: 2.2 }],
      ["curtain", "Curtain wrench (lever locks)", { tip: "curtain", tipH: 6, tipW: 3.5, shaftH: 2.2, shaftL: 56 }],
      ["dimple", "Dimple pick blank (bend the flag)", { tip: "dimple", tipL: 2.0, tipW: 2.5, shaftH: 1.6 }],
      ["draw", "Draw your own tip", { tip: "custom", tipDraw: "line", tipL: 14, custom: "0 1.5 2.5 3 2.5 1.5 0" }],
    ],
    tension: [
      ["U", "Blade-fit U-bar (both ends up)", {}],
      ["single", "Single-ended", { dirB: "none", tipA: 2.8 }],
      ["Z", "SP-style Z (short up, recessed down)", { dirB: "down", tipB: 2.8, linB: 10.7 }],
      ["BOK", "BOK L-wrench (long thin tip)", { length: 70, shaftW: 3, tipA: 1.8, linA: 12, dirB: "none", serr: true }],
      ["reaper", "Reaper-style: S-curve body, oval reliefs, serrated", { shaftW: 4.2, dirB: "down", tipA: 2.4, tipB: 2.8, linB: 10.7, serr: true,
        tipCorner: "oval", tipCornerR: 0.8, legCorner: "round", legCornerR: 1.5, ovalStretch: 1.8, wave: 2.5, waves: 1, outerR: 0.5 }],
      ["flush", "Flush-fit U-bar (mouse-bite tip corners)", { tipCorner: "mouse", tipCornerR: 0.5 }],
      ["tulip", "Stepped tips (tulip / staircase)", { tipStyle: "stepped", stepW: 0.7, linA: 7, linB: 7 }],
      ["pointT", "Pointed tip (bottom-of-keyway diamond)", { dirB: "none", tipStyle: "point", tipA: 2.4, linA: 6 }],
      ["pad", "Thumb-pad bar (wider in the middle)", { pad: 1.2, padL: 26, outer: "round", outerR: 0.4 }],
    ],
    outline: [["start", "The medium hook as an outline (draw over it or redraw)", {}]],
  };

  // ---------- picks: outline = top edge (left->right) + bottom edge (right->left), as functions of x
  function pick(o) {
    o = { ...PICK_BASE, ...o };
    // flush with the bottom of the handle (flatEdge): every handle and tip. A tip that dips below the shaft (ball, snake, T bit,
    // dimple flag) is raised until its lowest point is on the handle's bottom line.
    const flatOk = !!o.flatEdge;
    // flat-edge X-Acto: the stop is on one side only, as tall as one side of the centred shoulders
    // (same as build/generate_home_workshop.py xacto_flat_edge)
    if (flatOk && o.handle === "xacto") o.shoulderW = (o.shoulderW + o.tangW) / 2;
    const sh = o.shaftH, half = sh / 2;
    let x0, handleTop, handleBot, holes = [], midAt = () => 0;
    if (o.handle === "xacto") {
      const tw = o.tangW, tl = o.tangL, c = 0.4;
      x0 = tl + o.shoulderL;                         // shoulders end
      handleTop = x => x < c ? -tw / 2 + c - x : x < tl ? -tw / 2 : -o.shoulderW / 2;
      handleBot = x => -handleTop(x);
    } else if (o.handle === "drawn") {
      const [A, D] = handleEdges(o), low = Math.max(...D.map(q => -q[1]));
      x0 = o.handleL; handleTop = x => -lineAt(A, x); handleBot = x => flatOk ? low : -lineAt(D, x); midAt = x => (handleTop(x) + handleBot(x)) / 2;
      if (o.holes) holes = [o.hole1, o.hole2];
    } else if (o.handle === "contour") {
      const gp = gripProfile(o);
      x0 = o.handleL; handleTop = gp.top; handleBot = gp.bot;
      if (o.holes) holes = [o.hole1, o.hole2]; midAt = gp.mid;
    } else {
      const L = o.handleL, H = o.handleH;
      x0 = L;
      let edge;
      if (o.handleEnd === "square") edge = () => 0;
      else if (o.handleEnd === "point") { const p = Math.min(12, L / 3), k = Math.max(0, H / 2 - 1); edge = x => x < p ? k * (1 - x / p) : 0; }
      else { const r = Math.min(2, H / 2); edge = x => x < r ? r - Math.sqrt(Math.max(0, r * r - (r - x) * (r - x))) : 0; }
      handleTop = x => -H / 2 + edge(x);
      handleBot = x => H / 2 - edge(x);
      if (o.holes) holes = [o.hole1, o.hole2];
    }
    // comb (comb_tool() in build/generate_home_workshop.py): no neck or shaft. A stop block joins the handle
    // (the last 2 mm of a flat handle, or 8 mm after the X-Acto shoulders) and the comb runs along the handle's bottom edge.
    const comb = o.tip === "comb";
    if (comb) o.combStop = o.handle === "xacto" ? 8 : 2;
    const neckStart = comb ? (o.handle === "xacto" ? x0 : x0 - 2) : o.handle === "xacto" ? x0 - Math.min(1.0, o.shoulderL / 2) : x0 - 4;
    const neckEnd = comb ? neckStart : neckStart + o.neckL;
    const tipStart = comb ? neckStart : neckEnd + o.shaftL;
    const tip = TIPS[o.tip](o);
    const xEnd = tipStart + tip.len, xCut = tip.ring ? tipStart - tip.back : xEnd;   // a drawn line: columns up to xCut, then its own outline (it may curl back)
    // flat edge: the X-Acto tang drops so its underside lines up with the shoulders (a flat handle already does)
    const feH = x => flatOk && o.handle === "xacto" ? o.shoulderW / 2 - (x < o.tangL ? o.tangW / 2 : o.shoulderW / 2) : 0;
    const rT = handleTop(neckStart) + feH(neckStart), rB = handleBot(neckStart) + feH(neckStart);   // handle edges where the neck starts
    const ss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    const cos01 = t => 0.5 * (1 + Math.cos(Math.PI * Math.min(1, Math.max(0, t))));
    const sweep = flatOk || comb ? 0 : o.sweep;
    // columns for a shaft centred at yc where it leaves the neck. Flat edge / comb: the shaft's underside is on the handle's.
    function cols(yc) {
      const centre = x => yc + sweep * ss((x - neckEnd) / Math.max(1, o.shaftL));
      const k = x => cos01((x - neckStart) / Math.max(1e-6, neckEnd - neckStart));
      const topAt = x => x < neckStart ? handleTop(x) + feH(x) : x < neckEnd ? (yc - half) + (rT - (yc - half)) * k(x)
        : x < tipStart ? centre(x) - half : centre(tipStart) - half - tip.up(x - tipStart);
      const botAt = x => x < neckStart ? handleBot(x) + feH(x) : x < neckEnd ? (yc + half) + (rB - (yc + half)) * k(x)
        : x < tipStart ? centre(x) + half : centre(tipStart) + half + tip.down(x - tipStart);
      return { centre, topAt, botAt };
    }
    // tilt: the shaft bends up (+) or down (-) over its first few mm, then runs straight at that angle; the tip goes with it
    const tilt = comb ? 0 : (o.tilt || 0) * Math.PI / 180, Lb = Math.min(6, Math.max(2, o.shaftL / 4));
    const bendAt = yc => (x, y) => {
      if (!tilt || x <= neckEnd) return [x, y];
      const s = x - neckEnd, n = y - yc, R = Lb / tilt, ph = tilt * Math.min(s, Lb) / Lb;
      let cx = neckEnd + R * Math.sin(ph), cy = yc - R * (1 - Math.cos(ph));
      if (s > Lb) { cx += (s - Lb) * Math.cos(tilt); cy -= (s - Lb) * Math.sin(tilt); }
      return [cx + n * Math.sin(ph), cy + n * Math.cos(ph)];
    };
    const xs = [];
    for (let x = 0; x < xCut - 1e-6; x += x < tipStart - 1 ? 0.25 : 0.04) xs.push(+x.toFixed(4));
    const breaks = o.handle === "xacto" ? [0.4, o.tangL, x0] : [];   // feature edges: sample both sides so steps stay square
    for (const b of breaks.concat([neckStart, neckEnd, tipStart])) if (b > 0 && b < xCut) xs.push(+(b - 1e-4).toFixed(4), +b.toFixed(4));
    xs.sort((a, b) => a - b);
    for (let i = xs.length - 1; i > 0; i--) if (xs[i] - xs[i - 1] < 5e-5) xs.splice(i, 1);
    while (xs.length && xs[xs.length - 1] >= xCut - 1e-6) xs.pop();
    xs.push(xCut);
    // ring points carry their unbent x as a third value (the fillet keeps the X-Acto tang square; the close-up finds the tip)
    const mk = yc => { const C = cols(yc), B = bendAt(yc);
      const top = xs.map(x => [...B(x, C.topAt(x)), x]), bot = xs.slice().reverse().map(x => [...B(x, C.botAt(x)), x]);
      const mid = (tip.ring || []).map(([dx, dy]) => [...B(tipStart + dx, C.centre(tipStart + dx) - dy), tipStart + dx]);
      return { C, B, yc, ring: top.concat(mid, bot) }; };
    // flat edge: the handle's underside is one straight line; with a downward tilt, or a tip that dips below the shaft, the shaft
    // starts higher so its lowest point is on that line
    let S = mk(flatOk || comb ? rB - half : (rT + rB) / 2);
    if (flatOk) { const ymax = Math.max(...S.ring.filter(p => p[2] > neckEnd).map(p => p[1])); if (ymax > rB + 1e-6) S = mk(S.yc - (ymax - rB)); }
    const { C, B } = S, bx = x => B(x, C.centre(x))[0];
    // screw holes: where asked, else moved (up to 15 mm) to the nearest spot with 1.2 mm of metal all round inside the handle
    // (a short handle would otherwise put a hole in the neck or on the edge)
    const hr = o.holeD / 2, hw = 1.2, notes = [], placed = [];
    holes.forEach((h, n) => {
      const fits = x => { const y = midAt(x); return x >= hr + hw && x <= neckStart - hr - hw && y - hr - handleTop(x) >= hw && handleBot(x) - y - hr >= hw &&
        placed.every(c => Math.hypot(c.x - x, c.y - y) >= 2 * hr + hw); };
      let x = null;
      for (let k = 0; k <= 120 && x === null; k++) { const t = h + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.25; if (fits(t)) x = t; }
      if (x === null) { notes.push(`Hole ${n + 1} left out: no room for a Ø${o.holeD} hole in this handle`); return; }
      placed.push({ x, y: midAt(x) });
      if (Math.abs(x - h) > 0.1) notes.push(`Hole ${n + 1} moved to ${x.toFixed(1)} mm so it sits inside the handle`);
    });
    const holeFit = holes.length ? x => x >= hr + hw && x <= neckStart - hr - hw && midAt(x) - hr - handleTop(x) >= hw && handleBot(x) - midAt(x) - hr >= hw : null;   // room for one hole here
    const circles = placed.map(c => ({ x: c.x, y: c.y + feH(c.x), r: hr }));
    // optional hole through the tang: a cone-point grub screw in the DIY bar handle seats in it (stops pull-out)
    if (o.handle === "xacto" && o.tangHole) { const hx = o.tangL - o.tangHoleX; circles.push({ x: hx, y: feH(hx), r: o.tangHoleD / 2 }); }
    // optional second hole (second grub screw in the DIY bar handle); needs a longer tang, e.g. 14 mm with holes at 4 / 10
    if (o.handle === "xacto" && o.tangHole && o.tangHole2) { const hx = o.tangL - o.tangHole2X; circles.push({ x: hx, y: feH(hx), r: o.tangHoleD / 2 }); }
    const xRight = Math.max(...S.ring.map(p => p[0]));
    // dimension marks for the preview (display only): [label, x from, x to] in raw coordinates
    const marks = o.handle === "xacto"
      ? [["tang", 0, o.tangL], ["shoulder", o.tangL, x0], ["neck", neckStart, neckEnd], ["shaft", neckEnd, bx(tipStart)], ["tip", bx(tipStart), xRight]]
      : [[o.handle === "contour" ? "grip" : "handle", 0, x0], ["neck", neckStart, neckEnd], ["shaft", neckEnd, bx(tipStart)], ["tip", bx(tipStart), xRight]];
    if (comb) marks.splice(-3, 2);
    // vertical dimension marks: [label, x, y top, y bottom, outside] in raw coordinates; "outside" ones are drawn right of the tip
    let pk = tipStart, pkY = C.topAt(tipStart);          // highest point of the tip (measured before any tilt)
    for (let x = tipStart; x <= xEnd; x += 0.02) { const xx = Math.min(x, xEnd - 1e-6), y = C.topAt(xx); if (y < pkY) { pkY = y; pk = x; } }
    for (const [dx, dy] of tip.ring || []) { const y = C.centre(tipStart) - dy; if (y < pkY) { pkY = y; pk = tipStart + dx; } }
    const base = C.centre(tipStart) - half, tipH = base - pkY, baseB = B(tipStart, base), pkB = B(Math.min(pk, xEnd - 1e-6), pkY);
    const sx = comb ? tipStart + o.combStop + 0.6 : (neckEnd + tipStart) / 2, hx = o.handle === "xacto" ? o.tangL / 2 : Math.min(8, neckStart / 2);
    const sT = B(sx, C.topAt(sx)), sB = B(sx, C.botAt(sx));
    const vmarks = [
      [o.handle === "xacto" ? "tang" : o.handle === "contour" ? "grip" : "handle", hx, C.topAt(hx), C.botAt(hx)],
      [comb ? "comb body" : "shaft", sT[0], sT[1], sT[1] + Math.hypot(sB[0] - sT[0], sB[1] - sT[1])],
      [["ball", "doubleBall", "halfBall"].includes(o.tip) ? "ball above shaft" : comb ? "stop above body" : "tip above shaft", pkB[0], baseB[1] - tipH, baseB[1], true],
    ];
    if (comb) {   // tooth height at the front tooth (the tallest point is the stop)
      const xt = tipStart + o.combStop + o.first + (Math.max(1, Math.round(o.n)) - 1) * o.pitch;
      vmarks.push(["tooth", xt, C.topAt(xt), base]);
    }
    if (o.handle === "xacto") vmarks.splice(1, 0, ["shoulder", o.tangL + o.shoulderL / 2, -o.shoulderW / 2 + feH(o.tangL + 0.1), o.shoulderW / 2 + feH(o.tangL + 0.1)]);
    // peaks closer than ~1.2 mm leave valleys narrower than a kerf / needle file
    if (o.tip === "rake" && o.tipL / o.peaks < 1.2) notes.push(`Rake peaks are ${(o.tipL / o.peaks).toFixed(2)} mm apart - lengthen the tip or use fewer peaks (min 1.2 mm)`);
    if (comb) {   // COMB in build/pick_shapes.py: slide in under the pins, lift until the body meets the keyway ceiling (~8.5 mm)
      if (o.shaftH + o.tipH > 7.5) notes.push(`Comb is ${(o.shaftH + o.tipH).toFixed(1)} mm tall: it may not slide in under the pins (keep body + teeth near 7 mm)`);
      if (8.5 + o.tipH < 13.0) notes.push(`Teeth ${o.tipH} mm: lifted, they reach about ${(8.5 + o.tipH).toFixed(1)} mm, short of the 12.7 mm shear line (use about 5 mm)`);
    }
    if (tip.filled) notes.push("The hook closes on itself: the gap inside is filled");
    if (o.tip === "custom" && !tip.ring) {
      const E = edgePts(o), pk = E.filter((q, i) => i > 0 && i < E.length - 1 && q[1] > E[i - 1][1] && q[1] >= E[i + 1][1]).map(q => q[0]);
      const gap = Math.min(...pk.slice(1).map((v, i) => v - pk[i]));
      if (gap < 1.2) notes.push(`Tip peaks are ${gap.toFixed(2)} mm apart - lengthen the tip (min 1.2 mm between peaks)`);
    }
    if (flatOk && S.yc - half < rT - 0.01) notes.push(tilt < 0 ? "The downward tilt starts the shaft above the handle: reduce the tilt or shorten the shaft" : "The tip reaches too far below the shaft to sit flush: make the tip smaller or the handle taller");
    // close-up window: the tip plus 5 mm of shaft
    const near = S.ring.filter(p => p[2] >= tipStart - 5);
    const focus = { x0: Math.min(...near.map(p => p[0])), x1: Math.max(...near.map(p => p[0])), y0: Math.min(...near.map(p => p[1])), y1: Math.max(...near.map(p => p[1])) };
    let ring = S.ring;
    if (o.fillet && o.filletR > 0) ring = fillet(ring, o.filletR, o.filletA, p => o.handle === "xacto" && p[2] <= o.tangL + 1e-3, ANGLED.includes(o.tip) && !tip.ring ? p => p[2] >= tipStart - 0.3 : null);   // the tang stays square: it seats in the collet
    const body = S.ring.filter(p => p[2] <= neckEnd).map(p => p[1]), mid = C.centre(tipStart), ext = { up: mid - Math.min(...body), down: Math.max(...body) - mid };   // the handle, from the middle of the tip
    return finish({ ext, holeFit, rings: [ring.map(p => [p[0], p[1]])], circles, guides: [], marks, vmarks, notes, focus, cuts: [neckStart, neckEnd] });
  }

  // drawn handle: "top points;bottom points", x from the handle end and y up from the middle, in mm; x is stretched to handleL
  const lineAt = (P, x) => { if (x <= P[0][0]) return P[0][1]; let i = 0; while (i < P.length - 2 && P[i + 1][0] < x) i++; const [a, b] = [P[i], P[i + 1]]; return a[1] + (b[1] - a[1]) * Math.min(1, (x - a[0]) / Math.max(1e-9, b[0] - a[0])); };
  function handleEdges(o) {
    let E = String(o.handleEdge || "").split(";").slice(0, 2).map(t => parsePts(t).slice(0, 400).sort((a, b) => a[0] - b[0]).filter((q, i, A) => !i || q[0] - A[i - 1][0] > 0.015));
    if (E.length < 2 || E.some(P => P.length < 2)) { const T = Array.from({ length: 9 }, (_, k) => [3 * (1 - Math.cos(k * Math.PI / 16)), 1.5 + 3 * Math.sin(k * Math.PI / 16)]).concat([[62, 4.5]]); E = [T, T.map(([x, y]) => [x, -y])]; }
    const x0 = Math.min(E[0][0][0], E[1][0][0]), x1 = Math.max(...E.map(P => P[P.length - 1][0])), k = o.handleL / (x1 - x0);
    return E.map((P, i) => P.map(([x, y]) => [(x - x0) * k, i ? Math.max(-15, Math.min(-1, y)) : Math.min(15, Math.max(1, y))]));   // at least 2 mm of metal everywhere
  }
  const edgeStr = E => E.map(P => P.map(q => q.map(v => +v.toFixed(2)).join(",")).join(" ")).join(";");
  // the handle there is now, as edges to draw over
  function sampleHandle(o) {
    o = { ...PICK_BASE, ...o }; const g = pick({ ...o, handle: o.handle === "contour" ? "contour" : "full", tip: "halfDiamond", holes: false, fillet: false }), Q = g.rings[0], n = g.cuts[0] - 1, z = env(Q, g.cuts[0] - 0.01), c = (z[0] + z[1]) / 2, X = [0.01, 0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5];
    for (let x = 3; x < n - 0.3; x += 0.5) X.push(x); const E = [0, 1].map(k => { const P = X.map(x => [x, c - env(Q, 1 + x)[k]]); P[0][0] = 0; P.push([o.handleL, c - z[k]]); return rdp(P, 0.03); });
    return edgeStr(E);
  }

  // contoured grip (own parametric shape, not traced from anyone's handle): a butt that swells downward, a belly under
  // the fingers, a finger notch near the front and a collar before the neck. Edges are smooth curves through stations.
  function gripProfile(o) {
    const L = o.handleL, h = o.handleH / 2, flat = !!o.flatEdge, sl = flat ? 0 : Math.tan((o.gripSlope || 0) * Math.PI / 180);   // flush: a straight bottom, the shape is on top
    const wp = Math.min(0.92, Math.max(0.55, o.gripWaistPos)), wd = Math.min(h - 0.8, Math.max(0, o.gripWaist));
    const col = Math.max(o.shaftH, h * 0.72), bu = Math.max(0, o.gripButt), be = o.gripBelly;
    const X = [0, 0.1, 0.32, 0.55, wp - 0.1, wp, Math.min(0.97, wp + 0.07), 1].map(f => f * L);
    const T = [h * 0.8, h, h * 0.9, h * 0.95, h, h - wd, col, col];
    const Bo = flat ? X.map(() => h) : [h * 0.8 + bu, h + bu * 0.55, h * 0.95 + be * 0.4, h + be, h, h - wd * 0.6, col, col];
    const herm = (Y, x) => {   // cubic Hermite through the stations, flat at both ends
      const n = X.length; if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1];
      let i = 0; while (x > X[i + 1]) i++;
      const m = j => j <= 0 || j >= n - 1 ? 0 : (Y[j + 1] - Y[j - 1]) / (X[j + 1] - X[j - 1]);
      const d = X[i + 1] - X[i], t = (x - X[i]) / d, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * d * m(i) + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * d * m(i + 1);
    };
    const c = Math.min(3, L / 10), cap = x => x >= c ? 1 : Math.sqrt(Math.max(0, 1 - (1 - x / c) ** 2));
    const cy = x => -sl * (L - x);   // + slope raises the butt
    const top = x => cy(x) - herm(T, x) * cap(x), bot = x => cy(x) + herm(Bo, x) * cap(x);
    return { top, bot, mid: x => (top(x) + bot(x)) / 2 };
  }

  // round every corner sharper than minDeg with a tangent curve of radius r (quadratic Bezier, corner as control point).
  // R: closed ring of [x, y, tag]; keep(p) true leaves that corner sharp. tip(p) true = the working end: shallow corners count too
  // (a gentle ramp meets the shaft at 10-30 degrees), and an inside corner is eased over at least r each side, or it still looks sharp.
  function fillet(R, r, minDeg, keep, tip) {
    const P = [];
    for (const p of R) if (!P.length || Math.hypot(p[0] - P[P.length - 1][0], p[1] - P[P.length - 1][1]) > 2e-3) P.push(p);
    while (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) <= 2e-3) P.pop();
    const n = P.length; if (n < 4) return R;
    const s = [0]; for (let i = 1; i <= n; i++) s.push(s[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1]));
    const Lt = s[n];
    const at = d => { d = ((d % Lt) + Lt) % Lt; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= d) lo = m; else hi = m; }
      const a = P[lo], b = P[(lo + 1) % n], t = (d - s[lo]) / Math.max(1e-12, s[lo + 1] - s[lo]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2]]; };
    const dl = 0.06, near = i => tip && tip(P[i]) ? 0.15 : dl, thr0 = minDeg * Math.PI / 180, thrT = Math.min(thr0, 10 * Math.PI / 180), turn = new Float64Array(n), inner = new Uint8Array(n);
    let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    for (let i = 0; i < n; i++) { const w = near(i), p = at(s[i] - w), q = at(s[i] + w), V = P[i];   // the tip is sampled every 0.04 mm: one corner can be two points
      let d = Math.abs(Math.atan2(q[1] - V[1], q[0] - V[0]) - Math.atan2(V[1] - p[1], V[0] - p[0])); if (d > Math.PI) d = 2 * Math.PI - d; turn[i] = d;
      inner[i] = ((V[0] - p[0]) * (q[1] - V[1]) - (V[1] - p[1]) * (q[0] - V[0])) * area < 0 ? 1 : 0; }
    const fwd = (i, k) => ((s[k] - s[i]) % Lt + Lt) % Lt;
    const C = [];
    for (let i = 0; i < n; i++) {
      if (turn[i] < (tip && tip(P[i]) ? thrT : thr0) || (keep && keep(P[i]))) continue;
      let best = true; const dl = near(i);   // the strongest turn within dl either side
      for (let j = 1; j < n && best; j++) { const k = (i + j) % n; if (fwd(i, k) > dl) break; if (turn[k] > turn[i]) best = false; }
      for (let j = 1; j < n && best; j++) { const k = (i - j + n) % n; if (fwd(k, i) > dl) break; if (turn[k] >= turn[i]) best = false; }
      if (best) C.push({ i });
    }
    if (!C.length) return R;
    C.forEach((c, m) => { const p = C[(m - 1 + C.length) % C.length], q = C[(m + 1) % C.length];
      const dp = C.length > 1 ? fwd(p.i, c.i) : Lt, dn = C.length > 1 ? fwd(c.i, q.i) : Lt;
      c.t = Math.min(Math.max(r * Math.tan(Math.min(turn[c.i], 3.0) / 2), tip && inner[c.i] && tip(P[c.i]) ? r : 0), 0.45 * dp, 0.45 * dn, 4 * r); });
    const out = [];
    C.forEach((c, m) => {
      const p = C[(m - 1 + C.length) % C.length];
      let from = s[p.i] + p.t; const to = s[c.i] - c.t;
      if (from >= to) from -= Lt;
      for (let k = -n; k < n; k++) { const sk = s[(k + n) % n] - (k < 0 ? Lt : 0); if (sk > from && sk < to) out.push(P[(k + n) % n]); }
      const a = at(s[c.i] - c.t), b = at(s[c.i] + c.t), V = P[c.i];
      for (let k = 0; k <= 12; k++) { const u = k / 12;
        out.push([(1 - u) ** 2 * a[0] + 2 * u * (1 - u) * V[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * V[1] + u * u * b[1], V[2]]); }
    });
    return out;
  }

  // ---------- freehand / traced outline (tool "outline"): points "x,y x,y" in mm, closed ring
  const parsePts = s => String(s || "").trim().split(/\s+/).map(t => t.split(",").map(Number)).filter(p => p.length === 2 && p.every(isFinite));
  const ptsToStr = P => P.map(p => (+p[0].toFixed(2)) + "," + (+p[1].toFixed(2))).join(" ");
  function rdp(P, tol) {
    if (P.length < 3) return P.slice();
    const [a, b] = [P[0], P[P.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    let k = 0, best = -1;
    for (let i = 1; i < P.length - 1; i++) { const d = L < 1e-12 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : Math.abs(dy * (P[i][0] - a[0]) - dx * (P[i][1] - a[1])) / L; if (d > best) { best = d; k = i; } }
    if (best <= tol) return [a, b];
    return rdp(P.slice(0, k + 1), tol).slice(0, -1).concat(rdp(P.slice(k), tol));
  }
  function rdpClosed(P, tol) {
    if (P.length < 5) return P.map(p => [p[0], p[1]]);
    let k = 0, best = -1; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (d > best) { best = d; k = i; } }
    const a = rdp(P.slice(0, k + 1), tol), b = rdp(P.slice(k).concat([P[0]]), tol);
    return a.slice(0, -1).concat(b.slice(0, -1)).map(p => [p[0], p[1]]);
  }
  // smoothing by cutting corners. cap: a cut takes at most this much of an edge (mm, halved each round), so a long straight side keeps
  // its height right up to the corner. Links made before the cap (no olCap in them) are cut as they always were
  const chaikin = (P, n, cap = Infinity) => { for (let k = 0; k < n; k++, cap /= 2) { const Q = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], t = Math.min(0.25, cap / Math.max(1e-9, Math.hypot(b[0] - a[0], b[1] - a[1])));
    Q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t]); }); P = Q; } return P; };
  // straighten: segments within deg of level (or upright) are made exactly level (upright)
  function straighten(P, deg) {
    const t = Math.tan(deg * Math.PI / 180); P = P.map(p => p.slice());
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1];
      if (Math.abs(dx) > 0.3 && Math.abs(dy) <= t * Math.abs(dx)) a[1] = b[1] = (a[1] + b[1]) / 2;
      else if (Math.abs(dy) > 0.3 && Math.abs(dx) <= t * Math.abs(dy)) a[0] = b[0] = (a[0] + b[0]) / 2; }
    return P;
  }
  let defaultOutline = null;
  const outlineRaw = o => {
    let P = parsePts(o.olPts);
    if (P.length < 3) P = defaultOutline || (defaultOutline = rdpClosed(pick(PICK_BASE).rings[0], 0.03));
    const x0 = Math.min(...P.map(p => p[0])), y0 = Math.min(...P.map(p => p[1])), w = Math.max(...P.map(p => p[0])) - x0, k = (o.olLen || w) / Math.max(1e-6, w);
    return P.map(([x, y]) => [(x - x0) * k, (y - y0) * k]);
  };
  const spans = (P, x) => { const ys = [];   // where a vertical line crosses the outline, top to bottom
    P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if ((a[0] <= x) !== (b[0] <= x)) ys.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); });
    return ys.sort((p, q) => p - q); };
  const env = (P, x) => { const ys = spans(P, x); return ys.length >= 2 ? [ys[0], ys[ys.length - 1]] : null; };   // top and bottom edge at x
  // mix: your outline as the handle with the pick's neck, shaft and tip from Pick settings ("handle"), or the pick's handle
  // with your outline as the working end ("tip"). Joined at olSplit (mm along your outline), centres lined up. Your outline is cut
  // straight at the join: its end cap (the rounded end of a traced or drawn shape) is skipped, and each edge runs into the other
  // part's edge along a tangent-continuous curve olBlend mm long (0 = a hard join), so there is no waist unless the shapes have
  // one. Built as columns, so overhangs (a nose that curls back) are filled in.
  function mixOutline(P, o) {
    // only the borrowed half counts: a setting of the other half (hidden, and not in the link) must not change the cut
    const b = { ...o, fillet: false }; for (const k in PICK_BASE) if (/^(handle|grip|tang|shoulder)/.test(k) ? o.olMix !== "tip" : o.olMix === "tip" && !/^(hole|flatEdge|fillet)/.test(k)) b[k] = PICK_BASE[k];
    const g = pick(b), Q = g.rings[0], [nS] = g.cuts;
    const qx0 = Math.min(...Q.map(p => p[0])), qx1 = Math.max(...Q.map(p => p[0])), px0 = Math.min(...P.map(p => p[0])), px1 = Math.max(...P.map(p => p[0]));
    const tipMode = o.olMix === "tip", st = 0.1, Bl = Math.max(0, +o.olBlend || 0), cen = e => (e[0] + e[1]) / 2;
    const S = Math.min(px1 - 0.5, Math.max(tipMode ? px0 : px0 + 0.5, o.olSplit));
    const top = [], bot = [], push = (x, e) => { if (e) { top.push([x, e[0]]); bot.push([x, e[1]]); } };
    const hgt = (R, x) => { const e = env(R, x); return e ? e[1] - e[0] : 0; };
    // end cap: from the cut, the first column within 4 mm that is 90 % as tall as the tallest one there
    const dir = tipMode ? 1 : -1, cap = (() => { let hm = 0; for (let d = 0; d <= 4; d += st) hm = Math.max(hm, hgt(P, S + dir * d));
      for (let d = 0; d <= 4; d += st) if (hgt(P, S + dir * d) >= 0.9 * hm) return S + dir * d; return S; })();
    // edge slope over 1.5 mm, limited so a ragged traced edge cannot make the blend overshoot
    const slope = (R, x, k) => { const a = env(R, x - 0.5), b = env(R, x + 1); return a && b ? Math.max(-0.5, Math.min(0.5, (b[k] - a[k]) / 1.5)) : 0; };
    // cubic Hermite from (xa, ya, slope ma) to (xb, yb, slope mb)
    // monotone (Fritsch-Carlson): an end slope against the rise, or steeper than 3x it, is cut back, so an edge never dips past
    // either end and the join is never narrower than both parts
    const herm = (xa, ya, ma, xb, yb, mb, x) => { const L = xb - xa, t = (x - xa) / L, t2 = t * t, t3 = t2 * t, dd = (yb - ya) / L;
      const lim = m => Math.abs(dd) < 1e-9 || Math.sign(m) !== Math.sign(dd) ? 0 : Math.sign(dd) * Math.min(Math.abs(m), 3 * Math.abs(dd)); ma = lim(ma); mb = lim(mb);
      return (2 * t3 - 3 * t2 + 1) * ya + (t3 - 2 * t2 + t) * L * ma + (-2 * t3 + 3 * t2) * yb + (t3 - t2) * L * mb; };
    let circles = [];
    if (!tipMode) {
      // flush: the lowest point of your handle is the line the shaft and tip sit on
      // your handle up to the cap, then the blend into the pick's handle end where its neck starts, then neck, shaft and tip
      const xa = Math.max(px0 + 0.5, cap - (Bl > 0 ? 0 : 0)), ea = env(P, xa) || [0, 0], eQ = env(Q, nS + 1e-3) || [0, 0];
      let low = ea[1]; if (o.flatEdge) for (let x = px0; x < xa; x += st) { const e = env(P, x); if (e && e[1] > low) low = e[1]; }
      const dy = o.flatEdge ? low - eQ[1] : cen(ea) - cen(eQ);
      for (let x = px0; x < xa; x += st) push(x, env(P, x));
      const xb = xa + Bl;
      if (Bl > 0) for (let x = xa; x < xb; x += st) push(x, [0, 1].map(k => herm(xa, ea[k], slope(P, xa - 0.5, k), xb, eQ[k] + dy, slope(Q, nS, k), x)));
      if (b.tip === "custom" && b.tipDraw === "line") {   // a drawn line may curl back: take the pick's own edge, not columns
        const i0 = Q.findIndex(p => p[0] >= nS - 1e-6); let i1 = Q.length - 1; while (Q[i1][0] < nS - 1e-6) i1--;
        return { ring: top.concat(Q.slice(i0, i1 + 1).map(p => [xb + p[0] - nS, p[1] + dy]), bot.reverse()), circles, tipLen: qx1 - g.focus.x0 - 5 };
      }
      for (let xp = nS; xp <= qx1; xp += st) { const q = env(Q, xp); if (q) push(xb + xp - nS, [q[0] + dy, q[1] + dy]); }
    } else {
      // the pick's handle (no neck) up to the join, the blend, then your working end from the cap on
      const eH = env(Q, nS - 1e-3) || [0, 0], xb = Math.min(px1 - 0.2, Math.max(cap, S + Bl)), eb = env(P, xb) || [0, 0];
      // flush: the lowest point of your working end sits on the handle's bottom line
      let low = eb[1]; if (o.flatEdge) for (let x = xb; x <= px1; x += st) { const e = env(P, x); if (e && e[1] > low) low = e[1]; }
      const dy = o.flatEdge ? low - eH[1] : cen(eb) - cen(eH), x0 = S;   // the handle ends at the join
      for (let xp = qx0; xp < nS; xp += st) { const q = env(Q, xp); if (q) push(x0 - (nS - xp), [q[0] + dy, q[1] + dy]); }
      circles = g.circles.filter(k => k.x < nS).map(k => ({ x: x0 - (nS - k.x), y: k.y + dy, r: k.r }));   // the handle's screw holes
      if (xb > x0) for (let x = x0; x < xb; x += st) push(x, [0, 1].map(k => herm(x0, eH[k] + dy, slope(Q, nS - 0.6, k), xb, eb[k], slope(P, xb, k), x)));
      for (let x = xb; x <= px1; x += st) push(x, env(P, x));
    }
    return { ring: top.concat(bot.reverse()), circles };
  }
  // holes: as far along as asked, moved (up to 15 mm) to the nearest spot with at least 1.2 mm of metal all round
  function placeHoles(R, o) {
    const r = o.holeD / 2, wall = 1.2, x0 = Math.min(...R.map(p => p[0])), out = [], notes = [];
    const clear = (x, y) => { let d = Infinity; R.forEach((a, i) => { const b = R[(i + 1) % R.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0; d = Math.min(d, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); }); return d; };
    [o.hole1, o.hole2].forEach((h, n) => {
      let best = null;
      for (let k = 0; k <= 60 && !best; k++) {
        const x = x0 + h + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.25, ys = spans(R, x);
        for (let i = 0; i + 1 < ys.length; i += 2) { const y = (ys[i] + ys[i + 1]) / 2;
          if (clear(x, y) >= r + wall && out.every(c => Math.hypot(c.x - x, c.y - y) >= 2 * r + wall) && (!best || ys[i + 1] - ys[i] > best.h)) best = { x, y, h: ys[i + 1] - ys[i] }; }
      }
      if (best) { out.push({ x: best.x, y: best.y, r }); if (Math.abs(best.x - x0 - h) > 0.1) notes.push(`Hole ${n + 1} moved to ${(best.x - x0).toFixed(1)} mm so it sits inside the outline`); }
      else notes.push(`Hole ${n + 1} left out: no room for a Ø${o.holeD} hole near ${h} mm`);
    });
    const holeFit = x => { const ys = spans(R, x0 + x); for (let i = 0; i + 1 < ys.length; i += 2) if (clear(x0 + x, (ys[i] + ys[i + 1]) / 2) >= r + wall) return true; return false; };
    return { circles: out, notes, holeFit };
  }
  // the finished outline in the raw (normalised) frame: straighten, smooth, mix with the pick, round the corners, holes
  function outlineParts(o) {
    o = { ...PICK_BASE, ...OUTLINE_BASE, ...o };
    let P = outlineRaw(o);
    if (o.olSnap > 0) P = straighten(P, o.olSnap);
    if (o.olSmooth > 0) P = chaikin(P, Math.round(o.olSmooth), o.olCap ? 0.8 : Infinity);
    const mix = o.olMix === "handle" || o.olMix === "tip";
    if (!mix) {   // smoothing pulls the ends in: scale back about the middle so the overall length is the one asked for
      const xa = Math.min(...P.map(p => p[0])), xb = Math.max(...P.map(p => p[0])), ya = Math.min(...P.map(p => p[1])), yb = Math.max(...P.map(p => p[1]));
      const k = o.olLen / Math.max(1e-6, xb - xa), cx = (xa + xb) / 2, cy = (ya + yb) / 2;
      P = P.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
    }
    let carried = [], tipX = Infinity;
    if (mix) { const m = mixOutline(P, o); P = m.ring; carried = m.circles; if (m.tipLen && ANGLED.includes(o.tip) && !(o.tip === "custom" && o.tipDraw === "line")) tipX = Math.max(...P.map(p => p[0])) - m.tipLen - 0.3; }
    if (o.fillet && o.filletR > 0) P = fillet(P.map(p => [p[0], p[1], 0]), o.filletR, o.filletA, null, p => p[0] >= tipX).map(p => [p[0], p[1]]);
    const h = o.olMix === "tip" ? { circles: carried, notes: [] } : o.olHoles ? placeHoles(P, o) : { circles: [], notes: [] };
    return { ring: P, circles: h.circles, notes: h.notes, holeFit: h.holeFit };
  }
  const outlineRing = o => outlineParts(o).ring;
  function outline(o) {
    const { ring, circles, notes, holeFit } = outlineParts(o);
    return finish({ holeFit, rings: [ring], circles, guides: [], marks: [], vmarks: [], notes });
  }

  const flat = () => 0;
  const ANGLED = ["custom", "rake", "saw", "halfDiamond"];   // straight ramps and teeth: every corner of these is rounded, shallow ones too
  const FLAT_TIPS = ["hook", "curve", "swept", "gem", "paw", "halfDiamond", "rake", "saw", "halfBall", "comb", "warded", "curtain", "lever", "custom"];   // flat underside
  const flatTip = o => FLAT_TIPS.includes(o.tip) && !(o.tip === "rake" && o.waveStyle === "both");   // a snake dips below the shaft
  const circ = (c, r, d) => Math.sqrt(Math.max(0, r * r - (d - c) * (d - c)));
  const parseHeights = s => String(s).split(/[\s,;]+/).filter(t => t !== "").map(Number).filter(v => isFinite(v));
  // bent strip: discs of varying width along a centreline (same as strip() in build/pick_shapes.py),
  // sampled once into top / bottom columns. cen(t) -> [x, y up], wid(t) -> mm, t in 0..1.
  function stripTip(o, cen, wid, total) {
    const n = Math.max(80, Math.ceil(total / 0.04)), D = [];
    for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = cen(t); D.push([x, y, wid(t) / 2]); }
    let len = 0; for (const [x, , r] of D) len = Math.max(len, x + r);
    const step = 0.01, m = Math.ceil(len / step) + 2, hi = new Float64Array(m), lo = new Float64Array(m);
    for (let j = 0; j < m; j++) {
      const d = j * step; let a = -Infinity, b = Infinity;
      for (const [x, y, r] of D) { const dx = d - x; if (dx * dx < r * r) { const h = Math.sqrt(r * r - dx * dx); if (y + h > a) a = y + h; if (y - h < b) b = y - h; } }
      if (a === -Infinity) a = b = j ? (hi[j - 1] + lo[j - 1]) / 2 : 0;   // past the nose: close at the nose's height
      hi[j] = a; lo[j] = b;
    }
    const at = (arr, d) => { const f = Math.min(m - 1, Math.max(0, d / step)), i = Math.min(m - 2, Math.floor(f)), t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
    const half = o.shaftH / 2;
    return { len, up: d => at(hi, d) - half, down: d => -at(lo, d) - half, line: D.map(p => [p[0], p[1]]) };
  }
  // a drawn line (hook): points x,y in mm from the end of the shaft, y up from the middle of the shaft
  function resampleLine(P, step) {   // evenly spaced points along a line, both ends kept
    const at = [0]; for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const L = at[at.length - 1], n = Math.max(1, Math.round(L / step)), out = [];
    for (let k = 0, i = 1; k <= n; k++) { const s = L * k / n; while (i < P.length - 1 && at[i] < s) i++;
      const d = at[i] - at[i - 1], t = d ? (s - at[i - 1]) / d : 0; out.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]); }
    return out;
  }
  // a smooth curve through points that may be unevenly spaced (centripetal Catmull-Rom: no loops or overshoot), 8 steps a span
  const SPAN = 8;
  function spline(K) {
    const V = [], kn = (a, b) => Math.sqrt(Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let i = 0; i + 1 < K.length; i++) {
      const b = K[i], c = K[i + 1], a = i ? K[i - 1] : [2 * b[0] - c[0], 2 * b[1] - c[1]], d = i + 2 < K.length ? K[i + 2] : [2 * c[0] - b[0], 2 * c[1] - b[1]];
      const t1 = kn(a, b), t2 = t1 + kn(b, c), t3 = t2 + kn(c, d), mix = (p, q, u, v, t) => [0, 1].map(k => (p[k] * (v - t) + q[k] * (t - u)) / (v - u));
      for (let j = 0; j < SPAN; j++) { const t = t1 + (t2 - t1) * j / SPAN, A = mix(a, b, 0, t1, t), B = mix(b, c, t1, t2, t), C = mix(c, d, t2, t3, t); V.push(mix(mix(A, B, 0, t2, t), mix(B, C, t1, t3, t), t1, t2, t)); }
    }
    V.push(K[K.length - 1]); return V;
  }
  // the fewest evenly spaced points whose curve stays within tol of a drawn line: few enough to grab and move
  function fitLine(P, tol = 0.05) {
    const D = resampleLine(P, 0.1); let L = 0; for (let i = 1; i < D.length; i++) L += Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1]);
    const off = (q, V) => { let m = 1e9; for (let i = 1; i < V.length; i++) { const a = V[i - 1], dx = V[i][0] - a[0], dy = V[i][1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-9))); m = Math.min(m, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy)); } return m; };
    for (let n = 2; n < 40; n++) { const K = resampleLine(D, L / n); if (n > 2 && D.every(q => off(q, spline(K)) < tol)) return K; if (L / n < 0.3) return K; }
    return resampleLine(D, L / 40);
  }
  // top edge of a drawn rake: points x,y (mm along the tip, mm above the shaft), scaled to tipL; older designs have evenly spaced heights
  function edgePts(o) {
    let P = parsePts(o.tipEdge).slice(0, 400).sort((a, b) => a[0] - b[0]).filter((q, i, A) => !i || q[0] - A[i - 1][0] > 0.015);
    if (P.length < 2) { const h = parseHeights(o.custom); while (h.length < 2) h.push(0); P = h.map((v, i) => [i, Math.min(6, v)]); }
    const x0 = P[0][0], k = o.tipL / (P[P.length - 1][0] - x0);
    return P.map(([x, y]) => [(x - x0) * k, Math.min(8, Math.max(-o.shaftH, y))]);
  }
  // a stroke S (left to right) drawn over the edge K replaces that stretch. An end that lands beside a point of K joins it; a small gap to
  // the old edge is closed with a short ramp, so there is no step or spike.
  function overdraw(K, S, near, freeA, freeB) {
    const side = (d, q) => { let n = K[0], m = 1e9; for (const p of K) { const e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < m) { m = e; n = p; } }
      const past = x => K.filter(p => (p[0] - x) * d > 0.05), gap = Math.abs(lineAt(K, q[0]) - q[1]);
      if (m < near) { S = S.filter(p => (n[0] - p[0]) * d > 0.05); const end = () => S[d > 0 ? S.length - 1 : 0];
        while (S.length > 2 && Math.abs(n[0] - end()[0]) < 0.5 * Math.abs(n[1] - end()[1]) && Math.abs(n[1] - end()[1]) < near) d > 0 ? S.pop() : S.shift();   // no near-vertical last bit
        return past(n[0]).concat([n]); }
      if (gap <= 0.15) return past(q[0]);
      const x = q[0] + d * Math.min(0.6, Math.max(0.3, 0.6 * gap)); if (x <= K[0][0] || x >= K[K.length - 1][0]) return past(q[0]);
      return past(x).concat([[x, lineAt(K, x)]]); };
    const a = S[0], b = S[S.length - 1], pre = freeA ? [] : side(-1, a), post = freeB ? [] : side(1, b);
    return pre.concat(S, post).sort((p, q) => p[0] - q[0]).filter((q, i, A) => !i || q[0] - A[i - 1][0] > 0.015);
  }
  // the peaks of a rake's edge (indexes; at least 0.25 mm above the valleys beside them), and changing just their height or spacing
  function peaksOf(P) {
    const out = [], low = (i, d) => { let m = P[i][1]; for (let j = i + d; j >= 0 && j < P.length && P[j][1] <= P[i][1]; j += d) m = Math.min(m, P[j][1]); return m; };
    for (let i = 1; i < P.length - 1; i++) if (P[i][1] > P[i - 1][1] && P[i][1] >= P[i + 1][1] && P[i][1] - Math.max(low(i, -1), low(i, 1)) >= 0.25) out.push(i);
    return out;
  }
  function respace(P, s) {
    const X = peaksOf(P).map(i => P[i][0]), n = X.length; if (n < 2) return P;
    return P.map(([x, y]) => { if (x <= X[0]) return [x, y]; if (x >= X[n - 1]) return [X[0] + s * (n - 1) + x - X[n - 1], y];
      let j = 0; while (x > X[j + 1]) j++; return [X[0] + s * (j + (x - X[j]) / (X[j + 1] - X[j])), y]; });
  }
  function setPeak(P, k, h) {
    const I = peaksOf(P), i = I[k]; if (i === undefined) return P; const y0 = P[i][1], Q = P.map(q => q.slice());
    const foot = d => { let m = i; for (let j = i + d; j >= 0 && j < P.length && j !== I[k + d]; j += d) if (P[j][1] < P[m][1]) m = j; return m; }, a = foot(-1), b = foot(1);
    h = Math.max(h, P[a][1] + 0.3, P[b][1] + 0.3);   // lower than this it is no peak any more
    for (let j = a + 1; j < b; j++) { const f = P[j <= i ? a : b][1]; Q[j][1] = f + (P[j][1] - f) * (h - f) / (y0 - f); }
    return Q;
  }
  // a drawn hook: how high its top is above the shaft and how far forward it runs; and the same line stretched to a new height or reach
  const lineSize = o => { const R = lineTip(o).ring; return { h: Math.max(...R.map(p => p[1])) - o.shaftH / 2, reach: Math.max(...R.map(p => p[0])) }; };
  function sizeLine(o, want) {
    let K = tipPts(o.tipPath); const k = "h" in want ? 1 : 0, key = k ? "h" : "reach";
    if (Math.max(...K.map(p => p[k])) < 0.1) return null;
    for (let n = 0; n < 5; n++) { const m = Math.max(...spline(K).map(p => p[k])), f = Math.max(0.05, (m + want[key] - lineSize({ ...o, tipPath: ptsToStr(K) })[key]) / m); K = K.map(p => p.map((v, j) => j === k && (v > 0 || k) ? v * f : v)); }
    return K;
  }
  const smoothLine = (P, n) => { for (; n > 0; n--) P = P.map((q, i) => i && i < P.length - 1 ? [0, 1].map(k => (P[i - 1][k] + 2 * q[k] + P[i + 1][k]) / 4) : q); return P; };
  const TIP_X = [-5, 25], TIP_Y = [-6, 10];
  const tipPts = s => { const P = parsePts(s).slice(0, 300).map(([x, y]) => [Math.min(TIP_X[1], Math.max(TIP_X[0], x)), Math.min(TIP_Y[1], Math.max(TIP_Y[0], y))])
      .filter((q, i, A) => !i || Math.hypot(q[0] - A[i - 1][0], q[1] - A[i - 1][1]) > 0.02);
    return P.length > 1 ? P : parsePts(PICK_BASE.tipPath); };
  // the line gets its width (shaft height at the shaft, tipW at the round nose) as a distance field on a 0.05 mm grid, and the
  // outline is its zero contour: so a tight curl, or a hook that touches itself or the shaft, still gives one clean closed line
  function lineTip(o) {
    const K = tipPts(o.tipPath), h = 0.05, r0 = o.shaftH / 2, r1 = Math.max(0.3, o.tipW / 2), rm = Math.max(r0, r1), V = [], n = K.length;
    if (Math.hypot(K[0][0], K[0][1]) > 0.02) K.unshift([0, 0]); else K[0] = [0, 0];
    V.push(...spline(K));
    const at = [0]; for (let i = 1; i < V.length; i++) at.push(at[i - 1] + Math.hypot(V[i][0] - V[i - 1][0], V[i][1] - V[i - 1][1]));
    const L = at[at.length - 1] || 1, X = V.map(p => p[0]), Y = V.map(p => p[1]);
    const back = Math.min(o.shaftL - 1, Math.max(0.5, rm + 0.8 - Math.min(...X))), gx = -back - 0.5, gy = Math.min(0, ...Y) - rm - 0.2;
    const nx = Math.ceil((Math.max(0, ...X) + rm + 0.2 - gx) / h) + 1, ny = Math.ceil((Math.max(0, ...Y) + rm + 0.2 - gy) / h) + 1, F = new Float64Array(nx * ny).fill(-0.2);
    const seg = (a, b, ra, rb) => { const m = rm + 0.15, dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9;
      const I0 = Math.max(1, Math.floor((Math.min(a[0], b[0]) - m - gx) / h)), I1 = Math.min(nx - 2, Math.ceil((Math.max(a[0], b[0]) + m - gx) / h)), J0 = Math.max(1, Math.floor((Math.min(a[1], b[1]) - m - gy) / h)), J1 = Math.min(ny - 2, Math.ceil((Math.max(a[1], b[1]) + m - gy) / h));
      for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1; i++) { const x = gx + i * h - a[0], y = gy + j * h - a[1], t = Math.min(1, Math.max(0, (x * dx + y * dy) / l2));
        const f = ra + (rb - ra) * t - Math.hypot(x - t * dx, y - t * dy); if (f > F[j * nx + i]) F[j * nx + i] = f; } };
    seg([gx - 2, 0], [0, 0], r0, r0);
    for (let i = 1; i < V.length; i++) seg(V[i - 1], V[i], r0 + (r1 - r0) * at[i - 1] / L, r0 + (r1 - r0) * at[i] / L);
    // marching squares: each cell links the edge where the outline leaves the metal to the next one where it comes back
    const next = new Map(), pt = id => { const e = id >> 1, i = e % nx, j = (e - i) / nx, a = F[e], b = F[id & 1 ? e + nx : e + 1], t = a / (a - b); return id & 1 ? [gx + i * h, gy + (j + t) * h] : [gx + (i + t) * h, gy + j * h]; };
    for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const e = j * nx + i, c = [F[e] > 0, F[e + 1] > 0, F[e + nx + 1] > 0, F[e + nx] > 0];
      if (c[0] === c[1] && c[1] === c[2] && c[2] === c[3]) continue;
      const E = [2 * e, 2 * (e + 1) + 1, 2 * (e + nx), 2 * e + 1];
      for (let k = 0; k < 4; k++) if (c[k] && !c[(k + 1) % 4]) { let m = k + 1; while (!(!c[m % 4] && c[(m + 1) % 4])) m++; next.set(E[k], E[m % 4]); } }
    let best = null, loops = 0; const seen = new Set();
    for (const s of next.keys()) { if (seen.has(s)) continue; const R = []; let e = s; do { seen.add(e); R.push(pt(e)); e = next.get(e); } while (e !== undefined && !seen.has(e));
      loops++; const x = Math.min(...R.map(p => p[0])); if (!best || x < best.x - 1e-9 || (Math.abs(x - best.x) < 1e-9 && R.length > best.R.length)) best = { x, R }; }
    let R = best.R; const cut = R.findIndex(p => p[0] <= -back + 1e-9); R = R.slice(cut).concat(R.slice(0, cut)).filter(p => p[0] > -back + 1e-9);   // open it at the shaft
    if (R[0][1] < R[R.length - 1][1]) R.reverse();
    R = rdp(R, 0.006);
    return { ring: R, back, len: Math.max(0.5, ...R.map(p => p[0])), up: flat, down: flat, filled: loops > 1, line: V };
  }
  // hook centreline: arc of radius R turning up by th, a straight riser, then (paw) a small arc curling the nose forward
  // by curl degrees (hook_centre() in pick_shapes.py, without the curl)
  function hookTip(o, R, thDeg, curlDeg = 0) {
    const sh = o.shaftH, w = o.tipW, rise = Math.max(0.05, o.tipH + sh / 2 - w / 2);
    R = Math.max(0.3, R);
    let th = Math.max(5, Math.min(90, thDeg)) * Math.PI / 180, ar = R * (1 - Math.cos(th));
    if (ar > rise) { th = Math.acos(1 - rise / R); ar = rise; }
    const cu = Math.max(0, Math.min(th - 0.05, curlDeg * Math.PI / 180));
    let rc = Math.max(0.4, 1.4 * w), yc = rc * (Math.cos(th - cu) - Math.cos(th));
    if (cu && ar + yc > rise) { rc *= (rise - ar) / Math.max(1e-6, yc); yc = rise - ar; }
    const Ls = Math.max(0, (rise - ar - yc) / Math.sin(th)), La = R * th, Lc = rc * cu, total = La + Ls + Lc;
    const c = t => { const s = t * total; if (s <= La) { const a = s / R; return [R * Math.sin(a), R * (1 - Math.cos(a))]; }
      const px = R * Math.sin(th), py = ar;
      if (s <= La + Ls) { const d = s - La; return [px + d * Math.cos(th), py + d * Math.sin(th)]; }
      const ph = th - (s - La - Ls) / rc, qx = px + Ls * Math.cos(th), qy = py + Ls * Math.sin(th);
      return [qx + rc * (Math.sin(th) - Math.sin(ph)), qy + rc * (Math.cos(ph) - Math.cos(th))]; };
    return stripTip(o, c, t => sh + (w - sh) * t, total);
  }
  const sweptTip = o => { const rise = o.tipH + o.shaftH / 2 - o.tipW / 2, th = Math.min(Math.PI / 2, 2 * Math.atan2(rise, o.tipL));
    return hookTip(o, o.tipL / Math.sin(th), th * 180 / Math.PI); };
  const TIPS = {
    // hook: bent strip, bend radius bendR, tip leaning forward by `lean` degrees ("gem" kept for old links)
    hook: o => hookTip(o, o.bendR, 90 - o.lean),
    gem: o => hookTip(o, o.bendR, 90 - o.lean),
    // high hook whose nose curls forward (monkey-paw style)
    paw: o => hookTip(o, o.bendR, 90 - o.lean, o.curl),
    // swept hook: one long arc, reach tipL ("curve" kept for old links)
    swept: sweptTip,
    curve: sweptTip,
    // half-diamond: back slope tipL long up to tipH, front slope straight down to the bottom edge (pointed nose)
    halfDiamond: o => { const b = o.tipL, h = o.tipH, sh = o.shaftH, f = 0.85 * (h + sh);
      return { len: b + f, down: flat, up: d => d < b ? h * d / b : h - (h + sh) * (d - b) / f }; },
    ball: o => { const r = o.tipH / 2, p = d => Math.max(0, circ(r, r, d) - o.shaftH / 2); return { len: o.tipH, up: p, down: p }; },
    doubleBall: o => { const r1 = o.tipH / 2, r2 = r1 * 0.64, c2 = r1 + (r1 + r2) * 0.8, half = o.shaftH / 2;
      const p = d => Math.max(0, Math.max(circ(r1, r1, d), circ(c2, r2, d)) - half); return { len: c2 + r2, up: p, down: p }; },
    halfBall: o => ({ len: o.tipH, up: d => circ(o.tipH / 2, o.tipH / 2, d), down: flat }),
    // rake: a strip that waves `peaks` times over tipL; humps up only (Bogota) or up and down (snake). Humps tipH above the shaft top.
    rake: o => { const sh = o.shaftH, w = o.tipW, A = Math.max(0.1, o.tipH + sh / 2 - w / 2), L = o.tipL, k = Math.max(1, Math.round(o.peaks));
      const cy = o.waveStyle === "both" ? t => A * Math.sin(Math.PI * k * t) : t => A * 0.5 * (1 - Math.cos(2 * Math.PI * k * t));
      return stripTip(o, t => [L * t, cy(t)], t => sh + (w - sh) * t, L * 1.5); },
    // sawtooth "strokes": n ramps rising to tipH over `pitch`, then dropping
    saw: o => { const n = Math.max(1, Math.round(o.n)), p = o.pitch;
      return { len: n * p, down: flat, up: d => { const k = Math.min(n - 1, Math.floor(d / p)); return o.tipH * (d - k * p) / p; } }; },
    // comb (COMB in build/pick_shapes.py): stop block (combStop: 2 mm on a flat handle, 8 mm after X-Acto shoulders) rising 10.2 mm above the comb's bottom edge (rests on the lock face),
    // then round-topped teeth tipH tall at first + k * pitch from the stop face. The shaft is the comb body.
    comb: o => { const n = Math.max(1, Math.round(o.n)), p = o.pitch, tw = Math.max(0.3, Math.min(o.tipW, p - 0.5)), r = tw / 2, S = o.combStop || 2;
      const stopUp = Math.max(0, 10.2 - o.shaftH);
      return { len: S + o.first + (n - 1) * p + r + 1.2, down: flat, up: d => {
        if (d < S) return stopUp;
        const k = Math.min(n - 1, Math.max(0, Math.round((d - S - o.first) / p))), dx = Math.abs(d - S - o.first - k * p);
        return dx >= r ? 0 : o.tipH - r + Math.sqrt(r * r - dx * dx); } }; },
    // warded L bit (tip_warded_L in build/generate_home_workshop.py): 1 mm of shaft, then a post tipW wide rising tipH;
    // optional centre slot (half depth) for a ward
    warded: o => { const W = Math.max(1.0, o.tipW), sl = Math.max(0.25, W / 6);
      return { len: 1 + W, down: flat, up: d => d < 1 ? 0 : o.wardSlot && Math.abs(d - 1 - W / 2) < sl ? o.tipH * 0.5 : o.tipH }; },
    // warded T bit (tip_warded_T): the post rises tipH above and below the shaft
    wardedT: o => { const W = Math.max(1.0, o.tipW), f = d => d < 1 ? 0 : o.tipH; return { len: 1 + W, down: f, up: f }; },
    // curtain wrench (tip_curtain): a post tipW wide at the very end, tipH above the shaft
    curtain: o => ({ len: Math.max(1.0, o.tipW), down: flat, up: () => o.tipH }),
    // dimple pick blank (tip_dimple_flag): 6 mm more shaft, then a flag tipL long and tipW tall (bent 90 degrees at the notches)
    dimple: o => { const fl = Math.max(0.5, o.tipL), fw = Math.max(o.shaftH, o.tipW), e = d => d >= 6 ? (fw - o.shaftH) / 2 : Math.abs(d - 6) < 0.15 ? -0.25 : 0;
      return { len: 6 + fl, up: e, down: e }; },
    // lever lifter (old links): a hook with a 5 degree lean
    lever: o => hookTip(o, o.bendR, 85),
    // custom: heights along the tip; a final -shaft height ends on the bottom edge (sloped nose)
    // or a drawn line with a width (tipDraw "line"), for hooks
    custom: o => {
      if (o.tipDraw === "line") return lineTip(o);
      const P = edgePts(o); let i = 0;
      return { len: o.tipL, down: flat, up: d => { while (i > 0 && P[i][0] > d) i--; while (i < P.length - 2 && P[i + 1][0] < d) i++;
        const [a, b] = [P[i], P[i + 1]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (d - a[0]) / (b[0] - a[0]))); } };
    },
  };

  // ---------- tension bars: orthogonal outline with a step shoulder on each working end, then corner treatments
  // Points carry a tag so each corner can be styled: outer (convex) corners, the tip corner (tip meets its shoulder)
  // and the leg corner (leg meets the shaft).
  function tension(o) {
    o = { ...TENSION_BASE, ...o };
    o.waves = Math.max(1, Math.round(o.waves) || 1);   // whole half-waves only: a fraction leaves a step at the wave end
    const SW = o.shaftW, S = 1.5, L = o.length;
    const legPts = (side, dir, tw, lin) => {   // side: 0 left / 1 right; dir: -1 up / +1 down. Points along the edge.
      // tip style: square end, pointed end (diamond, for the bottom of the keyway) or stepped (front half narrower: tulip locks)
      const st = o.tipStyle, step = st === "stepped" ? Math.max(0.2, o.stepW) : 0, tw2 = tw + step;
      // a relief at the tip corner needs a longer shoulder step to sit in: widen the leg just enough
      const rel = (o.tipCorner === "mouse" || o.tipCorner === "oval") ? o.tipCornerR * (o.tipCorner === "oval" ? o.ovalStretch : 1) : 0;
      const lw = Math.max(tw2 + 0.9, SW, tw2 + 2.2 * rel + 0.4), xo = side ? L : 0, s = side ? -1 : 1, y0 = dir * SW / 2;
      const yS = dir * (SW / 2 + S), yE = yS + dir * lin, c = st === "point" ? Math.min(lin * 0.5, tw * 0.6) : 0, yM = yE - dir * lin * 0.5;
      const pts = c ? [[xo, yE - dir * c, "outer"], [xo + s * tw / 2, yE, "outer"], [xo + s * tw, yE - dir * c, "outer"]] : [[xo, yE, "outer"], [xo + s * tw, yE, "outer"]];
      if (o.serr) {   // small V-notches along the inner (bearing) edge of the tip (front step only on a stepped tip)
        const p = 1.2, a = 0.5, dep = 0.35, room = (step ? lin * 0.5 - 0.3 : lin - (o.tipCorner === "sharp" ? 0 : o.tipCornerR)) - c - 1.2;
        const n = Math.max(0, Math.floor(room / p));
        for (let k = 0; k < n; k++) { const yc = yE - dir * (c + 0.6 + a + k * p);
          pts.push([xo + s * tw, yc + dir * a, "serr"], [xo + s * (tw - dep), yc, "serr"], [xo + s * tw, yc - dir * a, "serr"]); }
      }
      if (step) pts.push([xo + s * tw, yM, "step"], [xo + s * tw2, yM, "outer"]);
      return pts.concat([[xo + s * tw2, yS, "tip"], [xo + s * lw, yS, "outer"], [xo + s * lw, y0, "leg"]]);
    };
    const A = o.endA, B = o.endB, on = e => e && e.type !== "none";
    // optional wave: the whole shaft (both edges) follows k half-sine bumps of amplitude `wave`, zero at the ends;
    // optional thumb pad: the bar swells by `pad` on both edges over padL in the middle
    const wavy = (x0, x1, y, reverse, sg) => {
      if ((!o.wave && !o.pad) || x1 - x0 < 4) return [];
      const out = [], mid = (x0 + x1) / 2, hw = Math.max(1, Math.min(o.padL / 2, (x1 - x0) / 2 - 1));
      const pad = x => !o.pad || Math.abs(x - mid) >= hw ? 0 : o.pad * 0.5 * (1 + Math.cos(Math.PI * (x - mid) / hw));
      for (let x = x0 + 1; x < x1 - 0.5; x += 0.5) out.push([x, y + (o.wave ? o.wave * Math.sin(Math.PI * o.waves * (x - x0) / (x1 - x0)) : 0) + sg * pad(x), "wave"]);
      return reverse ? out.reverse() : out;
    };
    const lTop = on(A) && A.dir < 0 ? legPts(0, -1, A.tip, A.lin) : [[0, -SW / 2, "outer"]];
    const rTop = on(B) && B.dir < 0 ? legPts(1, -1, B.tip, B.lin).reverse() : [[L, -SW / 2, "outer"]];
    const rBot = on(B) && B.dir > 0 ? legPts(1, 1, B.tip, B.lin) : [[L, SW / 2, "outer"]];
    const lBot = on(A) && A.dir > 0 ? legPts(0, 1, A.tip, A.lin).reverse() : [[0, SW / 2, "outer"]];
    const legReach = o.legCorner === "sharp" ? 0 : o.legCornerR;
    const pad = 0.6 + 2 * legReach;                       // wave starts clear of any leg-corner relief or fillet
    const xa = Math.max(lTop[lTop.length - 1][0], lBot[0][0]) + pad, xb = Math.min(rTop[0][0], rBot[rBot.length - 1][0]) - pad;
    const top = lTop.concat(wavy(xa, xb, -SW / 2, false, -1), rTop);
    const bot = rBot.concat(wavy(xa, xb, SW / 2, true, 1), lBot);
    const ring = corners(top.concat(bot), {
      outer: [o.outer, o.outerR], tip: [o.tipCorner, o.tipCornerR], leg: [o.legCorner, o.legCornerR], stretch: o.ovalStretch });
    const off = o.wave ? o.wave * Math.sin(Math.PI * o.waves * ((L / 2 - xa) / Math.max(1, xb - xa))) : 0;   // follow the wave at mid-length
    const vmarks = [["bar height", L / 2, -SW / 2 + off - o.pad, SW / 2 + off + o.pad]], marks = [];
    const endMarks = (e, side) => {
      if (!on(e)) return;
      const yS = e.dir * (SW / 2 + S), yE = yS + e.dir * e.lin, x = side ? L - e.tip / 2 : e.tip / 2;
      vmarks.push(["into lock", x, Math.min(yS, yE), Math.max(yS, yE)]);
      marks.push(["tip width", side ? L - e.tip : 0, side ? L : e.tip]);
    };
    endMarks(A, 0); endMarks(B, 1);
    return finish({ rings: [ring], circles: [], guides: [], marks, vmarks });
  }

  // corner treatments: round (tangent fillet), chamfer, mouse (round relief cut past the corner) or oval relief
  function corners(R, opt) {
    const n = R.length, area = R.reduce((a, p, i) => { const q = R[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
    const inside = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, yi] = R[i], [xj, yj] = R[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    // distance from V along unit direction u to the first crossing of the original outline (material depth)
    const depth = (V, u) => { let best = 1e9;
      for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1];
        const den = u[0] * ey - u[1] * ex; if (Math.abs(den) < 1e-12) continue;
        const t = ((a[0] - V[0]) * ey - (a[1] - V[1]) * ex) / den, w = ((a[0] - V[0]) * u[1] - (a[1] - V[1]) * u[0]) / den;
        if (t > 1e-6 && w >= 0 && w <= 1) best = Math.min(best, t); }
      return best; };
    const out = [];
    for (let i = 0; i < n; i++) {
      const P = R[(i - 1 + n) % n], V = R[i], N = R[(i + 1) % n], tag = V[2];
      let [style, size] = opt[tag] || ["sharp", 0];
      if (tag === "leg" && (style === "mouse" || style === "oval")) style = "round";
      if (!style || style === "sharp" || !(size > 0)) { out.push([V[0], V[1]]); continue; }
      const l1 = Math.hypot(V[0] - P[0], V[1] - P[1]), l2 = Math.hypot(N[0] - V[0], N[1] - V[1]);
      if (l1 < 1e-6 || l2 < 1e-6) { out.push([V[0], V[1]]); continue; }
      const d1 = [(V[0] - P[0]) / l1, (V[1] - P[1]) / l1], d2 = [(N[0] - V[0]) / l2, (N[1] - V[1]) / l2];
      if (style === "round" || style === "chamfer") {
        const t = Math.min(size, 0.45 * l1, 0.45 * l2), a = [V[0] - d1[0] * t, V[1] - d1[1] * t], b = [V[0] + d2[0] * t, V[1] + d2[1] * t];
        if (style === "chamfer") { out.push(a, b); continue; }
        for (let k = 0; k <= 10; k++) { const u = k / 10;   // quadratic Bezier with the corner as control point: tangent both ends
          out.push([(1 - u) ** 2 * a[0] + 2 * u * (1 - u) * V[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * V[1] + u * u * b[1]]); }
        continue;
      }
      // reliefs (mouse / oval): an ellipse centred on the corner, axes along the two edges, cut through the material
      const st = style === "oval" ? (opt.stretch || 1.6) : 1;
      let r1 = size * (Math.abs(d1[0]) > Math.abs(d1[1]) ? st : 1), r2 = size * (Math.abs(d2[0]) > Math.abs(d2[1]) ? st : 1);
      r1 = Math.min(r1, 0.5 * l1); r2 = Math.min(r2, 0.5 * l2);   // half an edge each: never meets the next corner
      // and never deeper than 40 % of the metal behind the corner (the arc passes V - d2*r2 and V + d1*r1)
      r2 = Math.min(r2, 0.4 * depth(V, [-d2[0], -d2[1]])); r1 = Math.min(r1, 0.4 * depth(V, d1));   // keep >= 60 % of the section
      const pt = t => [V[0] - d1[0] * r1 * Math.cos(t) + d2[0] * r2 * Math.sin(t), V[1] - d1[1] * r1 * Math.cos(t) + d2[1] * r2 * Math.sin(t)];
      // t = 0 -> on the incoming edge, t = pi/2 -> on the outgoing edge; take the sweep whose middle is inside the material
      const mid = pt(-Math.PI / 2 - Math.PI / 4), dir = inside(mid[0], mid[1]) ? -1 : 1;
      const span = dir < 0 ? -1.5 * Math.PI : 0.5 * Math.PI;
      for (let k = 0; k <= 24; k++) out.push(pt(span * k / 24));
    }
    return out;
  }
  // flat form values -> tension geometry
  function tensionFromForm(o) {
    o = { ...TENSION_BASE, ...o };
    const e = (d, t, l) => d === "none" ? { type: "none" } : { type: "tok", dir: d === "up" ? -1 : 1, tip: t, lin: l };
    return tension({ ...o, endA: e(o.dirA, o.tipA, o.linA), endB: e(o.dirB, o.tipB, o.linB) });
  }
  const build = (tool, o) => fits(tool === "tension" ? tensionFromForm(o) : tool === "outline" ? outline(o) : pick(o), o);
  // does it fit the stock? blade: 10.7 mm usable of a 12.7 mm blade; sheet: the height typed in; none: no limit
  const stockLimit = o => !o || !o.stock || o.stock === "blade" ? BLADE_USABLE : o.stock === "sheet" ? +o.stockH || Infinity : Infinity;
  // make a pick that is too tall fit its stock: first a lower tip (to no less than 40 %), then no tilt or offset, then a lower
  // handle. Returns the changed values, or null when nothing helps.
  function fitPick(o) {
    o = { ...PICK_BASE, ...o }; const lim = stockLimit(o), ok = v => pick({ ...o, ...v }).height <= lim - 0.005; if (ok({})) return {};
    const r1 = v => Math.round(v * 100) / 100, str = P => P.map(q => q.map(r1).join(",")).join(" ");
    const tip = s => o.tip === "dimple" || o.tip === "comb" ? {} : o.tip !== "custom" ? { tipH: Math.max(0.5, Math.floor(o.tipH * s * 10) / 10) } : o.tipDraw === "line" ? { tipPath: str(tipPts(o.tipPath).map(q => [q[0] * s, q[1] * s])) } : { tipEdge: str(edgePts(o).map(([x, y]) => [x, y > 0 ? y * s : y])) };
    const best = base => { if (!ok({ ...base, ...tip(0.4) })) return null; let a = 0.4, b = 1; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; ok({ ...base, ...tip(m) }) ? a = m : b = m; } return { ...base, ...(ok(base) ? {} : tip(a)) }; };
    const hs = o.handle === "xacto" ? [{}] : [{}, 8, 7, 6].map(h => typeof h === "number" && h < o.handleH ? { handleH: h } : {});
    for (const h of hs) for (const t of [{}, { tilt: 0, sweep: 0 }]) { const v = best({ ...t, ...h }); if (v) return v; }
    return null;
  }
  function fits(g, o) { g.stockLimit = stockLimit(o); g.fitsStock = g.height <= g.stockLimit; return g; }

  // the thinnest place with metal on both sides of it (a pointed end is not a thin place): from every spot on the outline straight
  // across the metal; the smaller side must hold more than about four squares of that thickness. { t, x, y } or null
  function thinnest(g) {
    if (g.thin !== undefined) return g.thin;
    const R = []; for (const q of g.rings[0]) if (!R.length || Math.hypot(q[0] - R[R.length - 1][0], q[1] - R[R.length - 1][1]) > 1e-3) R.push(q);
    const n = R.length, cr = (a, b) => a[0] * b[1] - a[1] * b[0], sum = [0]; for (let i = 0; i < 2 * n; i++) sum.push(sum[i] + cr(R[i % n], R[(i + 1) % n]));
    const all = sum[n], sg = all > 0 ? 1 : -1; let out = null, best = 4;
    for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1e-6) continue;
      const nx = -dy / L * sg, ny = dx / L * sg, m = Math.min(200, Math.ceil(L / 0.35));
      for (let k = 0; k < m; k++) { const p = [a[0] + dx * (k + 0.5) / m, a[1] + dy * (k + 0.5) / m], ex = p[0] + nx * best, ey = p[1] + ny * best; let t = best, hit = -1;
        const x0 = Math.min(p[0], ex), x1 = Math.max(p[0], ex), y0 = Math.min(p[1], ey), y1 = Math.max(p[1], ey);
        for (let j = 0; j < n; j++) { if (j === i) continue; const c = R[j], d = R[j + 1 === n ? 0 : j + 1];
          if ((c[0] < x0 && d[0] < x0) || (c[0] > x1 && d[0] > x1) || (c[1] < y0 && d[1] < y0) || (c[1] > y1 && d[1] > y1)) continue;
          const vx = d[0] - c[0], vy = d[1] - c[1], den = nx * vy - ny * vx; if (Math.abs(den) < 1e-12) continue;
          const u = ((c[0] - p[0]) * vy - (c[1] - p[1]) * vx) / den, w = ((c[0] - p[0]) * ny - (c[1] - p[1]) * nx) / den;
          if (u > 1e-6 && u < t && w >= 0 && w <= 1) { t = u; hit = j; } }
        if (hit < 0) continue;
        const q = [p[0] + nx * t, p[1] + ny * t], j = hit > i ? hit : hit + n, A = Math.abs(cr(p, R[(i + 1) % n]) + sum[j] - sum[i + 1] + cr(R[hit], q) + cr(q, p)) / 2;
        if (Math.min(A, Math.abs(all) / 2 - A) > Math.max(0.05, 4 * t * t)) { best = t; out = { t, x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 }; } } }
    return g.thin = out;
  }
  const THIN = 0.5;

  // ---------- validation: self-intersection, hole clearance and thin places
  function validate(g, minWall = 1.2) {
    const warn = [], R = [];
    // merge repeated points (dropping a zero-length segment instead would break the ring and upset the hole test)
    for (const q of g.rings[0]) if (!R.length || Math.hypot(q[0] - R[R.length - 1][0], q[1] - R[R.length - 1][1]) > 1e-9) R.push(q);
    if (R.length > 1 && Math.hypot(R[0][0] - R[R.length - 1][0], R[0][1] - R[R.length - 1][1]) <= 1e-9) R.pop();
    const n = R.length, segs = [];
    for (let i = 0; i < n; i++) segs.push([R[i], R[(i + 1) % n]]);
    const m = segs.length, orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    let cross = 0;
    for (let i = 0; i < m && cross < 1; i++) {
      const [a, b] = segs[i];
      for (let j = i + 2; j < m; j++) {
        if (i === 0 && j === m - 1) continue;
        const [c, d] = segs[j];
        if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) ||
            Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) continue;
        const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
        if (o1 * o2 < -1e-12 && o3 * o4 < -1e-12) { cross++; break; }
      }
    }
    // a line cut twice: two edges on top of each other for more than 0.05 mm (also an edge that doubles straight back)
    const M = R.filter((q, i) => { const a = R[(i + n - 1) % n], c = R[(i + 1) % n], ux = q[0] - a[0], uy = q[1] - a[1], vx = c[0] - q[0], vy = c[1] - q[1];   // straight runs as one edge
      return Math.abs(ux * vy - uy * vx) > 1e-9 || ux * vx + uy * vy < 0; }), runs = M.map((q, i) => [q, M[(i + 1) % M.length]]);
    for (let i = 0; i < runs.length && !cross; i++) { const [a, b] = runs[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, off = q => Math.abs((q[0] - a[0]) * uy - (q[1] - a[1]) * ux), at = q => (q[0] - a[0]) * ux + (q[1] - a[1]) * uy;
      for (let j = i + 1; j < runs.length; j++) { const [c, d] = runs[j]; if (off(c) > 1e-6 || off(d) > 1e-6) continue;
        const p = at(c), q = at(d); if (Math.min(L, Math.max(p, q)) - Math.max(0, Math.min(p, q)) > 0.05) { cross++; break; } } }
    if (cross) warn.push("Outline crosses itself or runs back over itself - redraw that part, or change its sizes");
    const dseg = (p, [a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / l2)) : 0; return Math.hypot(p.x - a[0] - t * dx, p.y - a[1] - t * dy); };
    g.circles.forEach((c, i) => {
      let inside = false;
      for (const [a, b] of segs) if ((a[1] > c.y) !== (b[1] > c.y) && c.x < (b[0] - a[0]) * (c.y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
      const wall = Math.min(...segs.map(s => dseg(c, s))) - c.r;
      if (!inside) warn.push(`Hole ${i + 1} is outside the outline`);
      else if (wall < minWall) warn.push(`Hole ${i + 1} has only ${Math.max(0, wall).toFixed(1)} mm of metal around it (min ${minWall})`);
    });
    g.circles.forEach((c, i) => g.circles.slice(i + 1).forEach((d, j) => {
      const gap = Math.hypot(c.x - d.x, c.y - d.y) - c.r - d.r;
      if (gap < minWall) warn.push(`Holes ${i + 1} and ${i + j + 2} are ${gap < 0 ? "overlapping" : "only " + gap.toFixed(1) + " mm apart"} (min ${minWall})`);
    }));
    { const t = cross ? null : thinnest(g); if (t && t.t < THIN) warn.push(`Only ${t.t.toFixed(2)} mm of metal at the thinnest spot (circled in red): it will bend or break there`); }
    return warn.concat(g.notes || []);
  }

  function finish(g) {
    const pts = g.rings.flat().concat(g.circles.flatMap(c => [[c.x - c.r, c.y - c.r], [c.x + c.r, c.y + c.r]]));
    const minX = Math.min(...pts.map(p => p[0])), minY = Math.min(...pts.map(p => p[1]));
    const m = 1;
    g.rings = g.rings.map(r => r.map(([x, y]) => [x - minX + m, y - minY + m]));
    g.circles = g.circles.map(c => ({ ...c, x: c.x - minX + m, y: c.y - minY + m }));
    g.marks = (g.marks || []).map(([l, a, b]) => [l, a - minX + m, b - minX + m]);
    g.vmarks = (g.vmarks || []).map(([l, x, a, b, out]) => [l, x - minX + m, a - minY + m, b - minY + m, out]);
    if (g.cuts) g.cuts = g.cuts.map(x => x - minX + m);
    if (g.focus) g.focus = { x0: g.focus.x0 - minX + m, x1: g.focus.x1 - minX + m, y0: g.focus.y0 - minY + m, y1: g.focus.y1 - minY + m };
    const all = g.rings.flat();
    g.w = Math.max(...all.map(p => p[0])) + m; g.h = Math.max(...all.map(p => p[1])) + m;
    g.length = g.w - 2 * m; g.height = g.h - 2 * m; g.fitsBlade = g.height <= BLADE_USABLE;
    return g;
  }

  const f = v => (+v).toFixed(4);
  function toSVG(g, title) {
    const d = g.rings.map(r => "M " + r.map(p => f(p[0]) + "," + f(p[1])).join(" L ") + " Z").join(" ");
    const c = g.circles.map(k => `<circle cx="${f(k.x)}" cy="${f(k.y)}" r="${f(k.r)}" fill="none" stroke="#ff0000" stroke-width="0.05"/>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(g.w)}mm" height="${f(g.h)}mm" viewBox="0 0 ${f(g.w)} ${f(g.h)}"><title>${title || "custom"}: mm 1:1, no kerf</title>` +
      `<path d="${d}" fill="none" stroke="#ff0000" stroke-width="0.05"/>${c}</svg>`;
  }
  function toDXF(g) {   // R12 ASCII, millimetres, closed POLYLINEs + CIRCLEs on layer CUT (y flipped: DXF is y-up)
    const L = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "9", "$INSUNITS", "70", "4", "9", "$MEASUREMENT", "70", "1",
      "0", "ENDSEC", "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", "1", "0", "LAYER", "2", "CUT", "70", "0", "62", "1", "6", "CONTINUOUS",
      "0", "ENDTAB", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"];
    for (const r of g.rings) {
      L.push("0", "POLYLINE", "8", "CUT", "66", "1", "70", "1");
      for (const [x, y] of r) L.push("0", "VERTEX", "8", "CUT", "10", f(x), "20", f(-y));
      L.push("0", "SEQEND", "8", "CUT");
    }
    for (const c of g.circles) L.push("0", "CIRCLE", "8", "CUT", "10", f(c.x), "20", f(-c.y), "40", f(c.r));
    L.push("0", "ENDSEC", "0", "EOF");
    return L.join("\n") + "\n";
  }
  return { FLAT_TIPS, flatTip, fitPick, SPAN, spline, fitLine, edgePts, rdp, resampleLine, smoothLine, tipPts, lineTip, pick, tension, tensionFromForm, outline, outlineRing, build, validate, toSVG, toDXF, TIPS, BLADE_USABLE, BASE, PICK_BASE, TENSION_BASE,
    OUTLINE_BASE, PRESETS, parseHeights, parsePts, ptsToStr, rdp, rdpClosed, fillet, stockLimit, outlineParts, handleEdges, edgeStr, sampleHandle, lineAt, overdraw, peaksOf, respace, setPeak, lineSize, sizeLine, thinnest, THIN };
})();

if (typeof module !== "undefined") module.exports = CK;

// ---------- Node: write one design from a customiser query (build/import_submissions.py)
//   node site/customizer.js --emit "tool=pick&tip=hook&tipH=3" out/stem   -> out/stem.svg + out/stem.dxf
if (typeof process !== "undefined" && process.argv && process.argv.includes("--emit")) {
  const fs = require("fs"), path = require("path"), i = process.argv.indexOf("--emit");
  const query = process.argv[i + 1], stem = process.argv[i + 2];
  try {
    if (!query || !stem) throw new Error("usage: --emit <query> <out-stem>");
    const q = new URLSearchParams(query), tool = ["tension", "outline"].includes(q.get("tool")) ? q.get("tool") : "pick", o = { ...CK.BASE, tool };
    for (const [k, v] of q) {
      if (k === "tool" || k === "name" || !(k in CK.BASE)) continue;
      const d = CK.BASE[k];
      o[k] = typeof d === "boolean" ? v === "1" || v === "true" : typeof d === "number" ? +v : v;
      if (typeof d === "number" && !isFinite(o[k])) throw new Error("bad number for " + k);
    }
    if (tool === "pick" && !(o.tip in CK.TIPS)) throw new Error("unknown tip " + o.tip);
    if (tool === "outline" && q.get("blank") === "1") throw new Error("no outline: the design is blank");
    if (tool === "outline" && q.has("olSmooth") && !q.has("olCap")) o.olCap = false;   // a design from before the cap
    const g = CK.build(tool, o);
    if (!g.rings[0] || g.rings[0].length < 3 || !isFinite(g.w)) throw new Error("no outline");
    fs.mkdirSync(path.dirname(path.resolve(stem)), { recursive: true });
    fs.writeFileSync(stem + ".svg", CK.toSVG(g, q.get("name") || path.basename(stem))); fs.writeFileSync(stem + ".dxf", CK.toDXF(g));
    const w = CK.validate(g); if (w.length) console.log("WARN " + w.join("; "));
  } catch (e) { console.error(String(e.message || e)); process.exitCode = 1; }
}

// ---------- Node self-test: write one SVG + DXF per preset (and a few extra cases) for the Python checker
if (typeof process !== "undefined" && process.argv && process.argv.includes("--selftest")) {
  const fs = require("fs"), path = require("path");
  const out = process.argv[process.argv.indexOf("--selftest") + 1] || ".";
  fs.mkdirSync(out, { recursive: true });
  let warned = 0, count = 0;
  const emit = (k, tool, o) => {
    const g = CK.build(tool, o), w = CK.validate(g);
    fs.writeFileSync(path.join(out, k + ".svg"), CK.toSVG(g, k)); fs.writeFileSync(path.join(out, k + ".dxf"), CK.toDXF(g));
    count++; if (w.length) warned++;
    console.log(k.padEnd(22), g.length.toFixed(1).padStart(6), "x", g.height.toFixed(1).padStart(5), g.fitsBlade ? "blade-fit" : "tall     ", w.length ? "WARN " + w.join("; ") : "");
  };
  for (const [id, , p] of CK.PRESETS.pick) emit("pick-" + id, "pick", { ...CK.BASE, ...p });
  for (const [id, , p] of CK.PRESETS.tension) emit("tension-" + id, "tension", { ...CK.BASE, ...p });
  // extras: handle variants, X-Acto tang, sweep, lean, serrations, mixed leg directions, drawn profile
  const B = CK.BASE;
  emit("extra-xacto-rake", "pick", { ...B, handle: "xacto", tip: "rake", tipH: 2.2 });
  emit("extra-xacto-tang-hole-big-shoulders", "pick", { ...B, handle: "xacto", tangHole: true, tangHoleD: 2.4, shoulderL: 3.5, shoulderW: 12 });
  emit("extra-xacto-two-tang-holes", "pick", { ...B, handle: "xacto", tangL: 14, tangHole: true, tangHoleX: 4, tangHole2: true, tangHole2X: 10 });
  emit("extra-square-end", "pick", { ...B, handleEnd: "square" });
  emit("extra-point-end", "pick", { ...B, handleEnd: "point", handleL: 70 });
  emit("extra-ball-sweep", "pick", { ...B, tip: "ball", tipH: 4, sweep: -1.5, holes: false });
  emit("extra-hook-lean", "pick", { ...B, tip: "hook", tipH: 3, lean: 45 });
  emit("extra-holes-moved", "pick", { ...B, holeD: 4, hole1: 12, hole2: 44 });
  emit("extra-xacto-flat-edge-swept", "pick", { ...B, handle: "xacto", tip: "swept", tipH: 3, tipL: 4, tipW: 0.9, flatEdge: true });
  emit("extra-xacto-flat-edge-curve", "pick", { ...B, handle: "xacto", tip: "curve", tipH: 2.8, tipL: 3, tipW: 0.9, flatEdge: true, tangHole: true });
  emit("extra-flat-handle-flat-edge-rake", "pick", { ...B, tip: "rake", tipH: 2.2, tipL: 14, peaks: 4, flatEdge: true });
  emit("extra-tension-serr-U", "tension", { ...B, serr: true });
  emit("extra-tension-downdown", "tension", { ...B, dirA: "down", dirB: "down", serr: true });
  emit("extra-tension-Zserr", "tension", { ...B, dirB: "down", linB: 10.7, serr: true });
  emit("extra-tension-chamfer", "tension", { ...B, outer: "chamfer", outerR: 0.6, legCorner: "chamfer", legCornerR: 1.0 });
  emit("extra-tension-mouse-serr", "tension", { ...B, tipCorner: "mouse", legCorner: "round", legCornerR: 1.5, serr: true });
  emit("extra-tension-oval-big-wave", "tension", { ...B, dirB: "down", linB: 10.7, tipCorner: "oval", tipCornerR: 1.2, ovalStretch: 2.5, legCorner: "round", legCornerR: 2.5, wave: -3, waves: 2 });
  // drawn profile: 0.5 mm samples snapped to 0.1 mm over 17 mm (what the canvas produces)
  const drawn = Array.from({ length: 35 }, (_, i) => Math.max(0, +(2.5 + 1.8 * Math.sin(i * 0.5) * Math.cos(i * 0.11)).toFixed(1)));
  drawn[0] = 0; drawn[34] = 0.4;
  emit("extra-drawn-hook", "pick", { ...B, tip: "custom", tipDraw: "line", tipW: 0.9, tipPath: "0,0 1,0.1 2,0.6 2.6,1.6 2.6,2.8 2,3.7 1,4 0.1,3.6" });
  emit("extra-drawn-hook-flush-outline", "outline", { ...B, olPts: "0,4 30,0 60,1 70,3 70,6 60,8 30,10 2,8", olLen: 70, olMix: "handle", olSplit: 66, flatEdge: true, tip: "custom", tipDraw: "line", tipPath: "0,0 1,0.1 2,0.6 2.6,1.6 2.6,2.8 2,3.7 1,4 0.1,3.6" });
  emit("extra-drawn-tip", "pick", { ...B, tip: "custom", tipL: 17, custom: drawn.join(" ") });
  // new: tilt (also with the flat edge), fillet, contoured grip, curled hook, warded T, dimple, tension tip styles, thumb pad, outline
  emit("extra-tilt-up", "pick", { ...B, tilt: 6 });
  emit("extra-flat-edge-tilt-down", "pick", { ...B, flatEdge: true, tilt: -4 });
  emit("extra-xacto-flat-edge-tilt-up", "pick", { ...B, handle: "xacto", flatEdge: true, tilt: 5, fillet: true, filletR: 0.4 });
  emit("extra-fillet-diamond", "pick", { ...B, tip: "halfDiamond", tipH: 2, tipL: 2, fillet: true, filletR: 0.5, handleEnd: "square" });
  emit("extra-contour-grip", "pick", { ...B, handle: "contour", handleH: 10, gripSlope: 4 });
  emit("extra-contour-paw-fillet", "pick", { ...B, handle: "contour", tip: "paw", tipH: 4, curl: 50, fillet: true, filletR: 0.3 });
  emit("extra-warded-slot", "pick", { ...B, tip: "warded", tipH: 4, tipW: 2.4, wardSlot: true, shaftH: 2.2 });
  emit("extra-tension-stepped-serr", "tension", { ...B, tipStyle: "stepped", stepW: 0.8, linA: 8, linB: 8, serr: true });
  emit("extra-tension-point-pad", "tension", { ...B, tipStyle: "point", pad: 1.5, padL: 30, wave: 1.5 });
  emit("extra-outline-default", "outline", { ...B, olHoles: true, fillet: true, filletR: 0.5 });
  emit("extra-outline-mix-handle", "outline", { ...B, olPts: "0,4 30,0 60,1 70,3 70,6 60,8 30,10 2,8", olLen: 70, olMix: "handle", olSplit: 66, olHoles: true, tip: "paw", tipH: 4 });
  emit("extra-outline-mix-tip", "outline", { ...B, olPts: "0,1 20,1 24,-3 25,-3 26,1 27,2 0,2", olLen: 27, olMix: "tip", olSplit: 6, olSmooth: 1, handle: "contour" });
  emit("extra-drawn-handle", "pick", { ...B, handle: "drawn", handleEdge: "0,3 10,4.5 30,3.2 62,4;0,-3 20,-4.6 62,-4" });
  emit("extra-drawn-handle-flush", "pick", { ...B, handle: "drawn", flatEdge: true });
  emit("extra-outline-drawn", "outline", { ...B, olPts: "0,4 30,0 90,2 120,3 121,5 90,6 30,9 2,8", olLen: 110, olSmooth: 3, olSnap: 4 });
  console.log(count, "files written,", warned, "with warnings");
  if (warned) process.exitCode = 1;
}

// ---------- browser UI
if (typeof document !== "undefined") {
  const P = "pick", T = "tension";
  const num = (tool, grp, label, u, min, max, step, x = {}) => ({ tool, grp, label, u, min, max, step, ...x });
  const sel = (tool, grp, label, opts, x = {}) => ({ tool, grp, label, type: "select", opts, ...x });
  const O = "outline", PO = [P, O];
  // sliders cover the usual sizes, so a small drag does not make a huge pick. Typing (and "Show every setting") allows the full range.
  const SOFT = { shaftL: [25, 55], shaftH: [0.8, 2], tilt: [-8, 8], tipH: [0.5, 5], tipL: [1, 16], neckL: [10, 25], sweep: [-2, 2], handleL: [45, 75], handleH: [6, 10.5], length: [60, 95], linA: [3, 12], linB: [3, 12], shaftW: [2.4, 4.5], olLen: [40, 150] };
  const hasHoles = o => o.tool === O && o.olMix !== "tip" ? o.olHoles : o.handle !== "xacto" && o.holes;
  const flatHandle = o => o.handle === "full" || o.handle === "contour";
  const lineDrawn = o => o.tip === "custom" && o.tipDraw === "line";
  const HOOKISH = ["hook", "gem", "paw", "lever"];
  const F = {
    tool: sel(null, null, "Make a", [["pick", "Pick"], ["tension", "Tension bar"], ["outline", "Freehand / traced outline"]], { bar: true }),
    stock: sel(null, null, "Cut from", [["blade", "Hacksaw blade, 12.7 mm (10.7 usable)"], ["sheet", "Sheet or other stock (I give its height)"], ["none", "No size limit"]], { bar: true }),
    stockH: num(null, null, "Usable height of your stock", "mm", 5, 300, 0.5, { bar: true, only: o => o.stock === "sheet" }),
    // freehand outline (the editor is site/freehand.js)
    olEdit: { tool: O, grp: "Outline", type: "outline", label: "", simple: true },
    olLen: num(O, "Outline", o => o.olMix === "whole" ? "Overall length (scales the whole outline)" : o.olMix === "tip" ? "Length of your working end (scales your drawing / trace)" : "Length of your handle (scales your drawing / trace)", "mm", 20, 250, 0.5, { simple: true }),
    olSmooth: num(O, "Outline", "Smoothing (0 = keep every corner)", "", 0, 4, 1, { simple: true }),
    olSnap: num(O, "Outline", "Straighten lines within this angle of level or upright (0 = off)", "deg", 0, 15, 0.5),
    olMix: sel(O, "Outline", "Use my outline as", [["whole", "The whole pick"], ["handle", "The handle: add the neck, shaft and tip from Pick settings"],
      ["tip", "The working end: add the handle and neck from Pick settings"]], { simple: true }),
    olSplit: num(O, "Outline", o => o.olMix === "tip" ? "Where your working end starts (mm from the left; drag the blue line)" : "Where your handle ends (mm from the left; drag the blue line)",
      "mm", 0, 250, 0.5, { simple: true, only: o => o.olMix !== "whole" }),
    olBlend: num(O, "Outline", "Blend at the join (mm; 0 = a hard join)", "mm", 0, 30, 0.5, { simple: true, only: o => o.olMix !== "whole" }),
    olCap: { tool: O, grp: "Outline", label: "Smoothing keeps long edges straight", type: "check", only: () => false },   // never shown: off only for links from before it
    olPts: { tool: O, grp: "Outline", label: "Outline points, x,y in mm (copy or paste a whole outline)", type: "text" },
    olHoles: { tool: O, grp: "Handle", label: "Two screw holes (moved if needed so they sit inside the outline)", type: "check", simple: true, only: o => o.olMix !== "tip" },
    // handle
    handle: sel(P, "Handle", "Handle type", [["full", "Flat handle"], ["contour", "Contoured grip (own shape: butt, belly, finger notch)"], ["drawn", "Your own edges, drawn"], ["xacto", "X-Acto / DIY bar tang"]], { simple: true }),
    handleL: num(P, "Handle", "Handle length", "mm", 30, 90, 1, { only: o => o.handle !== "xacto" }),
    handleH: num(P, "Handle", "Handle height (top to bottom)", "mm", 6, 14, 0.1, { only: flatHandle }),
    handleEnd: sel(P, "Handle", "Handle end shape", [["round", "Rounded"], ["square", "Square"], ["point", "Pointed"]], { only: o => o.handle === "full" }),
    gripButt: num(P, "Handle", "Butt swell: how far the end drops below the grip", "mm", 0, 4, 0.1, { only: o => o.handle === "contour" && !o.flatEdge }),
    gripBelly: num(P, "Handle", "Belly: bulge under the fingers (minus = hollow)", "mm", -1.5, 3, 0.1, { only: o => o.handle === "contour" && !o.flatEdge }),
    gripWaist: num(P, "Handle", "Finger notch depth", "mm", 0, 3, 0.1, { only: o => o.handle === "contour" }),
    gripWaistPos: num(P, "Handle", "Finger notch position (0.55 = mid grip, 0.92 = near the neck)", "", 0.55, 0.92, 0.01, { only: o => o.handle === "contour" }),
    gripSlope: num(P, "Handle", "Grip slope: butt raised (+) or lowered (−)", "deg", -12, 12, 0.5, { only: o => o.handle === "contour" && !o.flatEdge }),
    handleEdge: { tool: P, grp: "Handle", label: "Handle edges, x,y in mm (x from the handle end, y up from the middle): top edge; bottom edge", type: "text", only: o => o.handle === "drawn" },
    flatEdge: { tool: P, grp: "Handle", label: "Pick flush with the bottom of the handle: one straight line underneath (lay it on a blade's back or a sheet edge: no cutting on that side)", type: "check", simple: true },
    holes: { tool: P, grp: "Handle", label: "Two screw holes (to bolt on handle scales)", type: "check", simple: true, only: o => o.handle !== "xacto" },
    holeD: num(PO, "Handle", "Screw hole diameter (3.4 fits M3)", "mm", 2, 5, 0.05, { only: hasHoles }),
    hole1: num(PO, "Handle", "Hole 1: distance from the handle end", "mm", 5, 85, 0.5, { only: hasHoles }),
    hole2: num(PO, "Handle", "Hole 2: distance from the handle end", "mm", 5, 85, 0.5, { only: hasHoles }),
    tangW: num(P, "Handle", "Tang width (the part the knife grips; cut the fit tests to find yours)", "mm", 5.0, 6.4, 0.05, { only: o => o.handle === "xacto" }),
    tangL: num(P, "Handle", "Tang length (how far it goes into the knife)", "mm", 6, 16, 0.5, { only: o => o.handle === "xacto" }),
    shoulderL: num(P, "Handle", "Shoulder thickness (along the pick)", "mm", 0.8, 6, 0.1, { only: o => o.handle === "xacto" }),
    shoulderW: num(P, "Handle", "Shoulder width (stop against the collet)", "mm", 7, 14, 0.1, { only: o => o.handle === "xacto" }),
    tangHole: { tool: P, grp: "Handle", label: "Hole through the tang (for the DIY bar grub screw)", type: "check", simple: true, only: o => o.handle === "xacto" },
    tangHoleD: num(P, "Handle", "Tang hole diameter", "mm", 1.2, 3.5, 0.05, { only: o => o.handle === "xacto" && o.tangHole }),
    tangHoleX: num(P, "Handle", "Tang hole, distance in front of the shoulders", "mm", 2, 15, 0.1, { only: o => o.handle === "xacto" && o.tangHole }),
    tangHole2: { tool: P, grp: "Handle", label: "Second tang hole (two grub screws; lengthen the tang to ~14 mm)", type: "check", only: o => o.handle === "xacto" && o.tangHole },
    tangHole2X: num(P, "Handle", "Second hole, distance in front of the shoulders", "mm", 2, 15, 0.1, { only: o => o.handle === "xacto" && o.tangHole && o.tangHole2 }),
    // shaft
    neckL: num(P, "Shaft", "Neck length (where the handle narrows to the shaft)", "mm", 6, 30, 0.5, { only: o => o.tip !== "comb" }),
    shaftL: num(P, "Shaft", "Shaft length (the thin part before the tip)", "mm", 15, 75, 0.5, { simple: true, only: o => o.tip !== "comb" }),
    shaftH: num(P, "Shaft", o => o.tip === "comb" ? "Comb body height (under the teeth; 2 mm slides under the pins)" : "Shaft height (taller = stiffer, but less room in the keyway)", "mm", 0.8, 3, 0.05, { simple: true }),
    tilt: num(P, "Shaft", o => o.flatEdge ? "Tilt the shaft and tip up (+) or down (−)" : "Tilt the shaft and tip up (+) or down (−)", "deg", -15, 15, 0.5, { simple: true, only: o => o.tip !== "comb" }),
    sweep: num(P, "Shaft", "Shaft offset at the tip (minus = up, plus = down)", "mm", -4, 4, 0.1, { only: o => !o.flatEdge && o.tip !== "comb" }),
    // tip
    tip: sel(P, "Tip", "Tip shape", [["hook", "Hook"], ["paw", "High hook, curled nose (monkey-paw style)"], ["swept", "Swept hook (shaft curves up)"], ["halfDiamond", "Half-diamond"],
      ["rake", "Rake (waves)"], ["saw", "Sawtooth strokes"], ["halfBall", "Half-ball"], ["ball", "Ball"], ["doubleBall", "Double ball"], ["comb", "Comb"],
      ["warded", "Warded L bit"], ["wardedT", "Warded T bit"], ["curtain", "Curtain wrench (lever locks)"], ["dimple", "Dimple blank (flag)"], ["custom", "✎ Draw my own tip"]]),
    tipH: num(P, "Tip", o => ({ comb: "Tooth height (5 mm reaches past the shear line)", ball: "Ball diameter", doubleBall: "Front ball diameter", halfBall: "Half-ball diameter",
      rake: "Hump height above the shaft (front hump)", warded: "Bit height above the shaft", wardedT: "Bit height each side of the shaft", curtain: "Bit height above the shaft" })[o.tip] || "Tip height above the shaft",
      "mm", 0.5, 8, 0.1, { simple: true, only: o => !["dimple", "custom"].includes(o.tip) }),
    tipW: num(P, "Tip", o => ({ comb: "Tooth width (pin holes are about 2.9 mm)", warded: "Bit width", wardedT: "Bit width", curtain: "Bit width", rake: "Strip width at the tip", dimple: "Flag width (across the shaft)" })[o.tip] || "Width of the hook at its tip",
      "mm", 0.6, 4, 0.05, { only: o => ["hook", "curve", "swept", "gem", "paw", "warded", "wardedT", "curtain", "dimple", "lever", "comb", "rake"].includes(o.tip) || lineDrawn(o) }),
    tipL: num(P, "Tip", o => ({ swept: "Reach: how far forward the curve runs", curve: "Reach: how far forward the curve runs", halfDiamond: "Back slope length (longer = gentler)", rake: "Length of the wavy part", dimple: "Flag length (the part you bend)" })[o.tip] || "Tip length",
      "mm", 0.5, 25, 0.1, { only: o => ["halfDiamond", "rake", "custom", "curve", "swept", "dimple"].includes(o.tip) && !lineDrawn(o) }),
    bendR: num(P, "Tip", "Bend radius where the shaft turns up (bigger = gentler)", "mm", 0.6, 6, 0.1, { only: o => HOOKISH.includes(o.tip) }),
    lean: num(P, "Tip", "Tip lean forward (0 = straight up)", "deg", 0, 60, 1, { only: o => ["hook", "gem", "paw"].includes(o.tip) }),
    curl: num(P, "Tip", "Nose curl: how far the top of the hook turns forward", "deg", 0, 80, 1, { only: o => o.tip === "paw" }),
    wardSlot: { tool: P, grp: "Tip", label: "Slot in the bit (clears a centre ward)", type: "check", only: o => o.tip === "warded" },
    waveStyle: sel(P, "Tip", "Wave direction", [["up", "Up only (Bogota)"], ["both", "Up and down (snake)"]], { only: o => o.tip === "rake" }),
    peaks: num(P, "Tip", "Number of humps", "", 1, 6, 1, { only: o => o.tip === "rake" }),
    n: num(P, "Tip", o => o.tip === "comb" ? "Number of teeth (one per pin)" : "Number of teeth", "", 2, 8, 1, { only: o => ["comb", "saw"].includes(o.tip) }),
    pitch: num(P, "Tip", o => o.tip === "comb" ? "Tooth spacing (Kwikset 3.81, Schlage 3.96)" : "Tooth spacing", "mm", 1.5, 6, 0.01, { only: o => ["comb", "saw"].includes(o.tip) }),
    first: num(P, "Tip", "First tooth from the stop (Kwikset 6.27, Schlage 5.87)", "mm", 3, 9, 0.01, { only: o => o.tip === "comb" }),
    tipDraw: sel(P, "Tip", "What you draw", [["line", "A hook: one line, bent any way you like"], ["top", "A rake: the top edge, humps and teeth"]], { simple: true, only: o => o.tip === "custom" }),
    draw: { tool: P, grp: "Tip", type: "draw", label: "Draw the tip", simple: true, only: o => o.tip === "custom" },
    custom: { tool: P, grp: "Tip", label: "Tip heights in mm, evenly spaced, front to back (end on -shaft height for a pointed nose)", type: "text", only: o => o.tip === "custom" && !lineDrawn(o) && !o.tipEdge },
    tipEdge: { tool: P, grp: "Tip", label: "Points of the top edge, x,y in mm (x along the tip, y above the shaft; -shaft height = the bottom edge)", type: "text", only: o => o.tip === "custom" && !lineDrawn(o) && !!o.tipEdge },
    tipPath: { tool: P, grp: "Tip", label: "Points of the drawn line, x,y in mm from the end of the shaft (y up)", type: "text", only: o => lineDrawn(o) },
    // finish (picks and outlines)
    fillet: { tool: PO, grp: "Finish", label: "Round off sharp corners (fillet)", type: "check", simple: true },
    filletR: num(PO, "Finish", "Fillet radius", "mm", 0.1, 3, 0.05, { simple: true, only: o => o.fillet }),
    filletA: num(PO, "Finish", "Round corners sharper than (90 = right angles only)", "deg", 10, 120, 1, { only: o => o.fillet }),
    // tension
    length: num(T, "Bar", "Overall length", "mm", 50, 110, 0.5, { simple: true }),
    shaftW: num(T, "Bar", "Bar height (top to bottom edge)", "mm", 2.4, 5, 0.1, { simple: true }),
    wave: num(T, "Bar", "Body wave height (0 = straight bar)", "mm", -4, 4, 0.1),
    waves: num(T, "Bar", "Number of bends in the body", "", 1, 4, 1, { only: o => o.wave !== 0 }),
    pad: num(T, "Bar", "Thumb pad: how much the middle swells each side (0 = none)", "mm", 0, 3, 0.1),
    padL: num(T, "Bar", "Thumb pad length", "mm", 8, 60, 0.5, { only: o => o.pad > 0 }),
    dirA: sel(T, "Tension ends", "Left end: tip points", [["up", "Up"], ["down", "Down"], ["none", "None"]]),
    tipA: num(T, "Tension ends", "Left tip width (how much of the keyway height it fills)", "mm", 1.8, 4.5, 0.1, { simple: true, only: o => o.dirA !== "none" }),
    linA: num(T, "Tension ends", "Left tip length into the lock (4.7 stops before pin 1)", "mm", 2, 14, 0.1, { simple: true, only: o => o.dirA !== "none" }),
    dirB: sel(T, "Tension ends", "Right end: tip points", [["up", "Up"], ["down", "Down"], ["none", "None"]]),
    tipB: num(T, "Tension ends", "Right tip width", "mm", 1.8, 4.5, 0.1, { only: o => o.dirB !== "none" }),
    linB: num(T, "Tension ends", "Right tip length into the lock (10.7 for recessed plugs)", "mm", 2, 14, 0.1, { only: o => o.dirB !== "none" }),
    tipStyle: sel(T, "Tension ends", "Tip shape", [["square", "Square end"], ["stepped", "Stepped (staircase, for tulip locks)"], ["point", "Pointed (diamond, bottom of the keyway)"]], { simple: true }),
    stepW: num(T, "Tension ends", "Step: how much wider the back half of the tip is", "mm", 0.2, 1.5, 0.05, { only: o => o.tipStyle === "stepped" }),
    serr: { tool: T, grp: "Tension ends", label: "Grip notches on the tips (serrations)", type: "check" },
    // corners
    outer: sel(T, "Corners", "Outside corners", [["sharp", "Sharp"], ["round", "Rounded (fillet)"], ["chamfer", "Chamfer"]], { simple: true }),
    outerR: num(T, "Corners", "Outside corner radius / chamfer size", "mm", 0.1, 2, 0.05, { only: o => o.outer !== "sharp" }),
    tipCorner: sel(T, "Corners", "Tip corner (tip meets its shoulder)",
      [["sharp", "Sharp"], ["round", "Rounded"], ["mouse", "Mouse bite (sits flush on the plug face)"], ["oval", "Oval relief (Reaper-style scoop)"]], { simple: true }),
    tipCornerR: num(T, "Corners", "Tip corner radius / relief size", "mm", 0.2, 1.5, 0.05, { only: o => o.tipCorner !== "sharp" }),
    legCorner: sel(T, "Corners", "Leg corner (leg meets the bar)",            // no reliefs here: they undercut the shoulder
      [["sharp", "Sharp"], ["round", "Rounded"], ["chamfer", "Chamfer"]]),
    legCornerR: num(T, "Corners", "Leg corner radius / chamfer size", "mm", 0.2, 3, 0.05, { only: o => o.legCorner !== "sharp" }),
    ovalStretch: num(T, "Corners", "Oval relief stretch (1 = round)", "×", 1, 3, 0.1, { only: o => o.tipCorner === "oval" }),
  };
  for (const [k, fl] of Object.entries(F)) fl.v = k === "tool" ? "pick" : CK.BASE[k];
  const DEF = { pick: "hookM", tension: "U", outline: "start" };
  const has = (fl, t) => !!fl.tool && [].concat(fl.tool).includes(t);
  // outline tool, mixed: "tip only" borrows the pick's handle and neck, "handle only" its shaft and tip
  const mixShow = (k, fl, o) => o.tool === O && has(fl, P) && (k === "flatEdge" ? o.olMix !== "whole" : o.olMix === "tip" ? fl.grp === "Handle" : o.olMix === "handle" ? fl.grp === "Shaft" || fl.grp === "Tip" : false);
  // short labels for the step layout (the full label is behind the "?" and in "Show every setting")
  const SHORT = { stockH: "Stock height", olLen: o => o.olMix === "whole" ? "Overall length (scales it all)" : o.olMix === "tip" ? "Working-end length" : "Handle length",
    olSmooth: "Smoothing", olSnap: "Straighten lines", olMix: "My outline is", olSplit: o => o.olMix === "tip" ? "Working end starts at" : "Handle ends at",
    olBlend: "Blend at the join", olPts: "Outline points (x,y mm)", olHoles: "Two screw holes", handleH: "Handle height", handleEnd: "End shape",
    gripButt: "Butt swell", gripBelly: "Belly bulge", gripWaist: "Finger notch depth", gripWaistPos: "Finger notch position", gripSlope: "Grip slope", handleEdge: "Handle edges (x,y mm)",
    flatEdge: "Flush with the bottom", holes: "Two screw holes", holeD: "Hole diameter", hole1: "Hole 1 position", hole2: "Hole 2 position",
    tangW: "Tang width", tangL: "Tang length", shoulderL: "Shoulder thickness", shoulderW: "Shoulder width", tangHole: "Hole through the tang",
    tangHoleX: "Tang hole position", tangHole2: "Second tang hole", tangHole2X: "Second hole position", neckL: "Neck length", shaftL: "Shaft length",
    shaftH: o => o.tip === "comb" ? "Comb body height" : "Shaft height", tilt: "Shaft tilt", sweep: "Shaft offset at the tip",
    tipH: o => ({ comb: "Tooth height", ball: "Ball diameter", doubleBall: "Front ball diameter", halfBall: "Half-ball diameter", rake: "Hump height",
      warded: "Bit height", wardedT: "Bit height", curtain: "Bit height" })[o.tip] || "Tip height",
    tipW: o => ({ comb: "Tooth width", warded: "Bit width", wardedT: "Bit width", curtain: "Bit width", rake: "Strip width", dimple: "Flag width" })[o.tip] || "Hook width at the tip",
    tipL: o => ({ swept: "Reach", curve: "Reach", halfDiamond: "Back slope length", rake: "Wavy part length", dimple: "Flag length" })[o.tip] || "Tip length",
    bendR: "Bend radius", lean: "Tip lean", curl: "Nose curl", wardSlot: "Slot in the bit", pitch: "Tooth spacing", first: "First tooth position",
    custom: "Tip heights (mm)", fillet: "Round sharp corners", filletA: "Only corners sharper than", shaftW: "Bar height", wave: "Body wave height",
    waves: "Number of bends", pad: "Thumb pad swell", dirA: "Left tip points", tipA: "Left tip width", linA: "Left tip length", dirB: "Right tip points",
    tipB: "Right tip width", linB: "Right tip length", stepW: "Step width", serr: "Grip notches", outerR: "Outside corner size", tipCorner: "Tip corner",
    tipCornerR: "Tip corner size", legCorner: "Leg corner", legCornerR: "Leg corner size", ovalStretch: "Oval relief stretch" };
  const shortOf = (k, o) => typeof SHORT[k] === "function" ? SHORT[k](o) : SHORT[k];

  const root = document.getElementById("ck-form"), view = document.getElementById("ck-view"), info = document.getElementById("ck-info"), warnEl = document.getElementById("ck-warn");
  { const pin = view.closest(".ck-pin"), res = pin && pin.querySelector(".ck-res");   // the preview can be folded away (it stays small while you edit)
    if (res) { const b = document.createElement("button"); b.type = "button"; b.className = "ck-hide"; b.id = "ck-pin-toggle"; b.textContent = "Hide preview";
      b.onclick = () => { const m = pin.classList.toggle("min"); b.textContent = m ? "Show preview" : "Hide preview"; };
      const z = document.createElement("button"); z.type = "button"; z.className = "ck-hide ck-tipv"; z.id = "ck-pin-tip"; z.textContent = "Zoom to tip";   // phone: the whole part or the tip close-up
      z.onclick = () => { z.textContent = pin.classList.toggle("tipv") ? "Show whole pick" : "Zoom to tip"; }; res.append(z, b); } }
  if (root) {
    const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
    const els = {}, rngs = {}, rows = {}, sets = {}, labs = {}, rss = {};
    const labelOf = (fl, o) => typeof fl.label === "function" ? fl.label(o) : fl.label;
    // "Neck length (where the handle narrows)": the main words stay bright, the bracket becomes a muted hint; the full text is the tooltip
    // step layout: the short label (.ls) shows instead (CSS), the full text goes behind the "?" (el._q, made in the step-layout block)
    const setLab = (el, t, s) => {
      const m = /^(.*?[^\s(])\s+\(([^()]{5,})\)$/.exec(t); el.textContent = ""; el.title = t;
      const ll = mk("span", "ll", m ? m[1] : t); if (m) { const h = mk("span", "hint", "(" + m[2] + ")"); ll.append(" ", h); }
      el.append(ll, mk("span", "ls", s || (m ? m[1] : t))); el.dataset.more = s && s !== t || m ? "1" : "";
      if (el._q) el._q.title = t;
    };
    // "Show every setting": folding sections, one open at a time. The first (what to make, from what) starts open
    const barD = mk("details", "grp ck-bar"), bar = mk("div", "gb"), barV = mk("span", "v"); { const s = mk("summary", "", "Make a"); s.append(barV); barD.append(s, bar); } root.append(barD);
    const folds = () => [barD, ...Object.values(sets)], fold = d => { for (const x of folds()) x.open = x === d; };
    root.addEventListener("click", e => { const s = e.target.closest("summary"), d = s && s.parentNode; if (!d || !folds().includes(d)) return; e.preventDefault();
      const y = s.getBoundingClientRect().top; fold(d.open ? null : d); { const o = read(); if (tipDrawn(o)) drawCanvas(o); } scrollBy(0, s.getBoundingClientRect().top - y); });   // the pressed heading stays under the finger
    const advBox = document.createElement("input"); advBox.type = "checkbox"; advBox.id = "ck-adv"; advBox.checked = false;   // ticked: every setting in groups (the old layout); unticked: the step layout
    const start = document.createElement("select"); start.id = "ck-start";
    let lastStart = { ...DEF }, canvas = null, applied = { ...DEF };   // applied: preset last loaded (kept while you edit)
    const curTool = () => els.tool.value;
    const fillStart = () => {
      start.innerHTML = ""; start.add(new Option("Custom (your own values)", ""));
      CK.PRESETS[curTool()].forEach(([id, label]) => start.add(new Option(label, id)));
      start.value = lastStart[curTool()] || "";
    };
    // Holes stop where they still have metal round them, and before the other hole. When the handle gets smaller they move along
    // with it, and go back to where you put them (wish) when it grows again. hot = the hole field being dragged or just typed.
    let hot = ""; const wish = {}, auto = {};
    function settleHoles(o) {
      let changed = false;
      const pair = (keys, step, sep, fit) => {
        for (const k of keys) if (o[k] !== auto[k]) { if (k !== hot) wish[k] = o[k]; }
        const near = (t, ok) => { const f = x => x >= F[keys[0]].min && x <= F[keys[0]].max && ok(x), z = Math.round(t / step); if (f(t)) return t;
          for (let i = 0; i <= 200; i++) for (const s of [z - i, z + i]) { const x = +(s * step).toFixed(2); if (f(x)) return x; } return null; };
        const val = {}, [a, b] = keys, beside = (x, y, low) => y === undefined || (low ? x <= y - sep + 1e-9 : x >= y + sep - 1e-9);
        if (keys.includes(hot)) { const u = hot === a ? b : a, U = u && o[u], low = u && (auto[hot] === undefined ? o[hot] : auto[hot]) <= U;
          const v = near(o[hot], x => fit(x) && beside(x, U, low)); val[hot] = v === null ? auto[hot] : v; wish[hot] = val[hot]; }
        else { val[a] = near(wish[a], fit); if (b && val[a] !== null) val[b] = near(wish[b], x => fit(x) && beside(x, val[a], wish[b] < wish[a])); }
        for (const k of keys) { const v = val[k]; if (v === undefined || v === null) { auto[k] = o[k]; continue; }
          if (v !== o[k]) { o[k] = v; changed = true; }
          if (document.activeElement === els[k] && k !== hot) continue;   // still typing: the field is left alone until you finish
          if (+els[k].value !== v) setVal(k, v); auto[k] = v; }
      };
      if (o.tool !== "tension" && hasHoles(o) && (o.tool === "pick" || o.olMix !== "whole" || o.olHoles)) {
        const off = ["hole1", "hole2"].some(k => k === hot || (o[k] === auto[k] && wish[k] !== o[k])) || g.notes.some(n => /^Hole \d/.test(n));
        if (off) { const fit = g.holeFit || CK.pick({ ...o, tip: o.tip === "comb" ? "comb" : "halfDiamond" }).holeFit; if (fit) pair(["hole1", "hole2"], 0.5, o.holeD + 1.2, fit); }
        else for (const k of ["hole1", "hole2"]) { wish[k] = o[k]; if (document.activeElement !== els[k]) auto[k] = o[k]; }   // half-typed numbers do not count
      }
      if (o.tool === "pick" && o.handle === "xacto" && o.tangHole) pair(o.tangHole2 ? ["tangHoleX", "tangHole2X"] : ["tangHoleX"], 0.1, o.tangHoleD + 1.21, x => x <= o.tangL - o.tangHoleD / 2 - 1.2 - 1e-6);
      return changed;
    }
    const isHole = k => /^(hole[12]|tangHole2?X)$/.test(k);
    let mixWas = null;
    const touch = k => {
      if (k === "olMix") {   // tip only: the whole drawing is the working end (join at 0, ~40 mm); handle only: join at its end
        const m = els.olMix.value, now = clampNum(F.olLen, els.olLen.value), L = mixWas && Math.abs(now - mixWas.set) < 0.01 ? mixWas.len : now;   // back again: the size it had before
        const sized = !!(window.CKFreehand && window.CKFreehand.sized && window.CKFreehand.sized());   // a length typed for the photo is kept
        const set = sized ? L : m === "tip" && L > 70 ? 40 : m === "handle" && L > 100 ? 62 : L;
        mixWas = set === L ? null : { len: L, set }; setVal("olLen", set); if (m === "tip") setVal("olSplit", 0); if (m === "handle") setVal("olSplit", set);
      }
      if (k === "tipEdge") { const X = CK.parsePts(els.tipEdge.value).map(q => q[0]); if (X.length > 1) setVal("tipL", +(Math.max(...X) - Math.min(...X)).toFixed(2)); }   // typed points are true mm
      if (k === "tip" && els.tip.value === "custom" && els.custom.value === CK.BASE.custom && !els.tipEdge.value) setVal("tipDraw", "line");   // drawing starts with the hook line
      linkNote = ""; if (k === "tool") fillStart(); else { lastStart[curTool()] = ""; start.value = ""; } draw();
    };
    let olHost = null, tipCap = null, tipSay = null, tipWhy = null; const tipB = {}, kindB = {};
    for (const [k, fl] of Object.entries(F)) {
      const row = mk("div", "f"); row.dataset.k = k; rows[k] = row;
      // per-field reset: back to the started-from preset's value, else the default
      let rs = null;
      if (!fl.bar && fl.type !== "draw" && fl.type !== "outline") {
        rs = mk("button", "rs", "↺"); rs.type = "button"; rs.title = "Reset this field"; rs.setAttribute("aria-label", "Reset " + labelOf(fl, CK.BASE));
        rs.onclick = () => {
          const id = applied[curTool()], p = id ? (CK.PRESETS[curTool()].find(x => x[0] === id) || [])[2] : null;
          setVal(k, p && k in p ? p[k] : fl.v); draw();
        };
      }
      if (rs) rss[k] = rs;
      const hd = lab => { const h = mk("div", "hd"); h.append(lab); if (rs) h.append(rs); return h; };
      let input;
      if (fl.type === "outline") { olHost = mk("div", ""); olHost.id = "ck-ol-host"; row.append(olHost); els[k] = olHost; }
      else if (fl.type === "draw") {
        canvas = document.createElement("canvas"); canvas.id = "ck-canvas"; canvas.width = 500; canvas.height = 120;
        const b = mk("div", "ck-draw-btns"), add = (id, t, tip, fn, to = b) => { const x = mk("button", "", t); x.type = "button"; x.id = id; x.title = tip; x.onclick = fn; to.append(x); return x; };
        const un = add("ck-tip-undo", "Undo", "Take back the last change (Ctrl+Z)", () => tipBack(tipUndo, tipRedo)); un.disabled = true;
        add("ck-tip-redo", "Redo", "Bring back what Undo took away (Ctrl+Y)", () => tipBack(tipRedo, tipUndo)).disabled = true;
        tipB.del = add("ck-tip-del", "Delete dot", "Delete the chosen dot", () => delKnot());
        // smoothing works from the drawing as it was at 0: slide back and it is unchanged. Any other edit starts again at 0
        const smB = mk("label", "ck-smrow"), smI = document.createElement("input"), smO = mk("output", "", "0"); let base = null, last = "";
        Object.assign(smI, { type: "range", min: 0, max: 10, step: 1, value: 0, id: "ck-smooth" }); smB.append(mk("span", "", "Smoothing"), smI, smO); tipB.smooth = smB;
        tipB.smoothSync = () => { if (tipState() !== last) { smI.value = 0; base = null; } smO.textContent = smI.value; };
        smI.addEventListener("input", () => { const n = +smI.value; if (!base || tipState() !== last) { base = tipState(); tipMark(); }
          putTip(base); sel = -1; if (n) smooth(n); else { if (tipUndo[tipUndo.length - 1] === base) tipUndo.pop(); undoBtns(); base = null; mine = tipState(); }
          last = tipState(); smO.textContent = n; if (!n) draw(); });
        const smooth = n => { const o = read(), K = knots(o); if (isLine()) { setKnots(CK.fitLine(CK.smoothLine(CK.resampleLine(CK.spline(K), 0.3), Math.ceil(n * n * 0.8))), true); return; }
          const e = K[K.length - 1][0], m = Math.max(4, Math.round(e / 0.25)), y = CK.edgePts(o); let j = 0; const D = Array.from({ length: m + 1 }, (_, i) => { const x = e * i / m; while (j < y.length - 2 && y[j + 1][0] < x) j++; return [x, y[j][1] + (y[j + 1][1] - y[j][1]) * (x - y[j][0]) / (y[j + 1][0] - y[j][0]) + o.shaftH / 2]; });
          setKnots(CK.rdp(CK.smoothLine(D, Math.ceil(n * n * 0.3)), 0.03), true); };
        tipB.clear = add("ck-clear", "Clear", "Start again from a plain shaft", () => { tipMark(); sel = -1; const K = knots(read()); setKnots(isLine() ? [[0, 0], [3, 0]] : [[0, read().shaftH / 2], [Math.max(3, K[K.length - 1][0]), read().shaftH / 2]]); });
        // lead in and lead out: from the shaft up to the first height, and from the last height down to the bottom edge
        tipB.ends = add("ck-tip-ends", "Slope both ends", "A ramp up from the shaft, and a pointed end down to the bottom edge", () => { const r = read().shaftH / 2, K = knots(read()), f = K[0], z = K[K.length - 1], A = K.slice(); let dx = 0; const up = f[1] - r > 0.05, dn = z[1] + r > 0.05;
          if (!up && !dn) return; tipMark(); sel = -1; if (up) { dx = Math.max(0.6, f[1] - r); A.unshift([-dx, r]); } if (dn) A.push([z[0] + Math.max(0.6, 0.85 * (z[1] + r)), -r]); setKnots(A.map(q => [q[0] + dx, q[1]])); });
        tipCap = mk("span", "t", ""); tipWhy = mk("p", "ck-tipwhy"); tipWhy.setAttribute("role", "status"); tipSay = mk("span", "sr"); tipSay.setAttribute("role", "status"); { const kind = mk("div", "ck-seg ck-kind"); kind.setAttribute("role", "group"); kind.setAttribute("aria-label", "What you draw");
          for (const [v, t2] of [["line", "Hook"], ["top", "Rake"]]) kindB[v] = add("ck-kind-" + v, t2, v === "line" ? "One line, bent any way you like" : "The top edge: humps and teeth", () => { if (els.tipDraw.value === v) return; tipMark(); setVal("tipDraw", v); sel = -1; touch("tipDraw"); }, kind);
          row.append(kind, tipCap, canvas, tipWhy, tipSay, b, tipB.smooth); } els[k] = canvas;
        canvas.setAttribute("role", "application"); canvas.setAttribute("aria-label", "Tip drawing. Left and right arrows choose a dot, Enter picks it up, arrows move it by 0.1 mm, Delete removes it. The points can also be typed under Advanced.");
      } else {
        if (fl.type === "select") { input = document.createElement("select"); fl.opts.forEach(([v, t]) => input.add(new Option(t, v, false, v === fl.v))); }
        else if (fl.type === "check") { input = document.createElement("input"); input.type = "checkbox"; input.checked = fl.v; }
        else if (fl.type === "text") { input = document.createElement("input"); input.type = "text"; input.value = fl.v; }
        else { input = document.createElement("input"); input.type = "number"; Object.assign(input, { min: fl.min, max: fl.max, step: fl.step, value: fl.v }); }
        input.id = "ck-" + k; els[k] = input;
        const lab = mk("label", "t"); setLab(lab, labelOf(fl, CK.BASE), shortOf(k, CK.BASE)); lab.htmlFor = input.id; labs[k] = lab; lab.id = "ck-l-" + k;
        if (fl.type === "check") { row.classList.add("chk"); row.append(input, lab); if (rs) row.append(rs); input.addEventListener("change", () => {
          if (k === "tangHole2" && input.checked && clampNum(F.tangL, els.tangL.value) < 14) { setVal("tangL", 14); setVal("tangHoleX", 4); setVal("tangHole2X", 10); }
          touch(k); }); }
        else if (fl.min !== undefined) {
          const r = document.createElement("input"); r.type = "range"; Object.assign(r, { min: fl.min, max: fl.max, step: fl.step, value: fl.v }); r.id = "ck-" + k + "-r"; rngs[k] = r;
          const rw = mk("div", "row"), u = mk("span", "u", fl.u || "");
          r.addEventListener("input", () => { input.value = r.value; if (isHole(k)) hot = k; touch(k); });
          input.addEventListener("input", () => { r.value = input.value; touch(k); });
          const lim = mk("span", "lim"); lim.id = "ck-n-" + k; lim.setAttribute("role", "status"); r.setAttribute("aria-labelledby", lab.id); for (const i of [r, input]) { i.setAttribute("aria-describedby", lim.id); i.addEventListener("input", () => { lim.textContent = ""; }); } input.title = r.title = `${fl.min}–${fl.max} ${fl.u || ""}`.trim();
          input.addEventListener("change", () => { const t = input.value.trim(), v = clampNum(fl, input.value);
            if (+input.value !== v || t === "") { input.value = r.value = v; touch(k);
              lim.textContent = t === "" ? `Empty: back to ${v} ${fl.u || ""}` : `Allowed ${fl.min}–${fl.max} ${fl.u || ""}: ${t} was changed to ${v}`;
            }
            if (isHole(k)) { hot = k; touch(k); if (+input.value !== v) lim.textContent = `Stops at ${input.value} mm, where the hole still has metal round it`; } });
          rw.append(r, input, u); row.append(hd(lab), rw, lim);
        } else { row.append(hd(lab), input); input.addEventListener(fl.type === "select" ? "change" : "input", () => touch(k)); }
      }
      if (fl.bar) { bar.append(row); continue; }
      if (!sets[fl.grp]) { const fs = mk("details", "grp"), gb = mk("div", "gb"); fs.append(mk("summary", "", fl.grp), gb); fs._b = gb; sets[fl.grp] = fs; root.append(fs); }
      sets[fl.grp]._b.append(row);
    }
    // Handle type: one list with where the pick sits (centred / flush with the bottom). It sets the two stored fields, handle and flatEdge
    const KINDS = [["full", "Flat"], ["contour", "Contoured"], ["drawn", "✎ Draw my own"], ["xacto", "X-Acto tang"]].flatMap(([v, t]) => [[v, `${t}, centred`], [v + "-flush", `${t}, flush with the bottom`]]);
    const kindSel = document.createElement("select"), setKind = v => { if (v.startsWith("drawn") && !els.handleEdge.value) els.handleEdge.value = CK.sampleHandle(read());   // the handle you had is what you draw over
      els.handle.value = v.replace("-flush", ""); els.flatEdge.checked = v.endsWith("-flush"); touch("handle"); };
    KINDS.forEach(([v, t]) => kindSel.add(new Option(t, v))); kindSel.id = "ck-handleKind"; kindSel.onchange = () => setKind(kindSel.value); els.handle.hidden = true; els.handle.after(kindSel); labs.handle.htmlFor = kindSel.id;
    { const b = rss.handle, f = b.onclick; b.onclick = () => { rss.flatEdge.onclick(); f(); }; }
    const kindOf = o => o.handle + (o.flatEdge ? "-flush" : "");
    // toolbar: start-from preset, advanced toggle, reset
    const sRow = mk("div", "f"), sl = mk("label", "t", "Start from"); sl.htmlFor = "ck-start"; sRow.append(sl, start);
    const aRow = mk("div", "ck-actions"), al = mk("label", "chk", ""); al.append(advBox, document.createTextNode(" Show every setting")); al.title = "Every field on one page, in groups, instead of step by step";
    const reset = mk("button", "", "Reset all"); reset.type = "button"; reset.id = "ck-reset"; reset.title = "Put every value back to the design you started from";
    const dimBox = document.createElement("input"); dimBox.type = "checkbox"; dimBox.id = "ck-dims"; dimBox.checked = true;
    const dl = mk("label", "chk", ""); dl.append(dimBox, document.createTextNode(" Show dimensions")); dl.title = "Dimension lines on the preview only; downloads never include them";
    dimBox.addEventListener("change", () => draw());
    aRow.append(dl, al, reset); bar.insertBefore(sRow, rows.stock); bar.append(aRow);
    fillStart();

    // typed values are clamped to the field's range; empty or non-numeric falls back to the default
    const clampNum = (fl, s) => { const v = parseFloat(s); return String(s).trim() === "" || !isFinite(v) ? fl.v : Math.min(fl.max, Math.max(fl.min, v)); };
    const read = () => Object.fromEntries(Object.entries(F).filter(([, fl]) => fl.type !== "draw" && fl.type !== "outline").map(([k, fl]) => {
      const el = els[k];
      return [k, fl.type === "check" ? el.checked : (fl.type === "select" || fl.type === "text") ? el.value : clampNum(fl, el.value)];
    }));
    const setVal = (k, v) => { const fl = F[k]; if (fl.type === "draw" || fl.type === "outline") return; if (fl.type === "check") els[k].checked = !!v; else {
      if (fl.type !== "select" && fl.type !== "text" && typeof fl.min === "number" && String(v).trim() !== "" && isFinite(+v)) v = Math.min(fl.max, Math.max(fl.min, +v));   // the field shows what is used
      els[k].value = v; if (rngs[k]) rngs[k].value = v; } };
    const checkpoint = () => { if (curTool() === "outline" && window.CKFreehand && window.CKFreehand.checkpoint) window.CKFreehand.checkpoint(); };   // Undo can bring the outline back
    let libBlank = false;
    const unclear = () => { if (window.CKFreehand && window.CKFreehand.unclear) { window.CKFreehand.unclear(); if (libBlank && applied[curTool()] === "lib") window.CKFreehand.blank(); } };   // a preset refills an outline wiped by Clear outline
    start.addEventListener("change", () => {
      const id = start.value; if (!id) { lastStart[curTool()] = ""; return; }
      checkpoint();
      const tool = curTool(), p = CK.PRESETS[tool].find(x => x[0] === id)[2], vals = { ...CK.BASE, ...p };
      for (const [k, fl] of Object.entries(F)) if (has(fl, tool) && !(tool === P && fl.grp === "Handle")) setVal(k, vals[k]);   // handle choices are kept
      tipFresh(); lastStart[tool] = id; applied[tool] = id; unclear(); draw();
    });
    // Reset all: keep the tool (pick / tension bar) and the chosen design; put every value back to that design's values
    reset.onclick = () => {
      checkpoint();
      const tool = curTool(), id = applied[tool] || lastStart[tool] || DEF[tool];
      const p = (CK.PRESETS[tool].find(x => x[0] === id) || [])[2] || {}, vals = { ...CK.BASE, ...p };
      for (const [k, fl] of Object.entries(F)) if (!fl.bar) setVal(k, has(fl, tool) && k in vals ? vals[k] : fl.v);   // the stock setting is kept
      tipFresh(); lastStart[tool] = id; applied[tool] = id; fillStart(); unclear(); draw();
    };
    // Library page hook: load a library design (URL query string) into the customiser as a preset
    window.ckLoad = query => {
      let bad = 0;
      const q = new URLSearchParams(query), tool = ["tension", "outline"].includes(q.get("tool")) ? q.get("tool") : "pick", p = {};
      { const old = { curve: ["swept"], gem: ["hook"], lever: ["hook", 5] }[q.get("tip")]; if (old) { q.set("tip", old[0]); if (old[1]) q.set("lean", old[1]); } }   // tip names from old links
      for (const [k, v] of q) {
        if (k === "tool" || k === "name" || !(k in F) || F[k].type === "draw" || F[k].type === "outline" || F[k].bar) continue;
        const fl = F[k];
        if (fl.type === "check") p[k] = v === "1" || v === "true";
        else if (fl.type === "select") { if ([...els[k].options].some(o => o.value === v)) p[k] = v; else bad++; }
        else if (fl.type === "text") p[k] = v;
        else { p[k] = clampNum(fl, v); if (Math.abs(p[k] - parseFloat(v)) > 1e-9 || isNaN(parseFloat(v))) bad++; }
      }
      if (tool === "outline" && "olSmooth" in p && !("olCap" in p)) p.olCap = false;   // a link from before the cap cuts as it did then
      linkNote = bad ? "Some values in this link were not valid and were changed." : ""; saved = null; edited = true;
      CK.PRESETS[tool] = CK.PRESETS[tool].filter(x => x[0] !== "lib");
      CK.PRESETS[tool].unshift(["lib", "From the library: " + (q.get("name") || "design"), p]);
      setVal("tool", tool); tipFresh();
      if (window.CKFreehand && window.CKFreehand.dropOpen) window.CKFreehand.dropOpen();
      if ([...els.stock.options].some(x => x.value === q.get("stock"))) setVal("stock", q.get("stock")); if (q.get("stockH")) setVal("stockH", clampNum(F.stockH, q.get("stockH")));   // links without a stock keep the one chosen here
      const vals = { ...CK.BASE, ...p };
      const used = (k, fl) => has(fl, tool) || mixShow(k, fl, { ...vals, tool });   // outline + Tip only / Handle only: the pick's handle / tip fields too
      for (const [k, fl] of Object.entries(F)) if (!fl.bar) setVal(k, used(k, fl) && k in vals ? vals[k] : fl.v);
      lastStart[tool] = "lib"; applied[tool] = "lib"; fillStart(); libBlank = tool === "outline" && q.get("blank") === "1"; unclear(); draw();
      if (window.ckStep) window.ckStep(q.get("step") || "shape");   // a library design opens on its Shape step (or &step=)
    };
    advBox.addEventListener("change", draw);

    // ---------- tip drawing canvas: a hook as one line (tipPath), or a rake as its top edge (tipEdge). Both are a few points:
    // Draw replaces a stretch of them, Move points drags, adds and deletes them. The canvas shows 4 mm of shaft and the end of the pick.
    const isLine = () => els.tipDraw.value === "line";
    const tipDrawn = o => o.tip === "custom" && (o.tool === "pick" || (o.tool === "outline" && o.olMix === "handle"));   // the tip canvas is in use
    const tipState = () => JSON.stringify([els.custom.value, els.tipPath.value, els.tipEdge.value, els.tipL.value, els.tipDraw.value, els.handleEdge.value]);
    const putTip = s => { let l; [els.custom.value, els.tipPath.value, els.tipEdge.value, l, els.tipDraw.value, els.handleEdge.value] = JSON.parse(s); setVal("tipL", l); };
    let mine = null;   // the last tip drawn here: a tap on a ready-made design does not lose it
    const tipUndo = [], tipRedo = [];   // every drawing change of this design: the tip and the handle's edges
    const undoBtns = () => { for (const [ids, L] of [[["ck-tip-undo", "ck-h-undo"], tipUndo], [["ck-tip-redo", "ck-h-redo"], tipRedo]]) for (const id of ids) { const b = document.getElementById(id); if (b) b.disabled = !L.length; } };
    const tipFresh = () => { tipUndo.length = tipRedo.length = 0; sel = -1; tipNote = sizeSay.textContent = ""; undoBtns(); };   // another design: Undo must not reach into the one before
    const tipMark = (s = tipState()) => { if (tipUndo[tipUndo.length - 1] !== s) tipUndo.push(s); if (tipUndo.length > 60) tipUndo.shift(); tipRedo.length = 0; undoBtns(); };
    const tipBack = (from, to) => { if (!from.length) return; sizeSay.textContent = tipNote = ""; to.push(tipState()); putTip(from.pop()); sel = -1; undoBtns(); touch("custom"); mine = tipState(); };
    const str = P => P.map(q => q.map(v => +v.toFixed(2)).join(",")).join(" ");
    // the points as the canvas shows them: mm from the end of the shaft, y up from the middle of the shaft
    const knots = o => o.tipDraw === "line" ? (K => Math.hypot(...K[0]) > 0.02 ? [[0, 0], ...K] : K)(CK.tipPts(o.tipPath)) : CK.edgePts(o).map(([x, y]) => [x, y + o.shaftH / 2]);
    // the highest and lowest the steel may go and still fit the stock (from the middle of the shaft); null when that depends on a tilt
    let limKey = "", limVal = null;
    function limits(o) {
      if (o.tool !== "pick" || o.tilt || o.stock === "none") return null;
      const key = JSON.stringify({ ...o, tipPath: 0, tipEdge: 0, custom: 0, tipL: 0 }); if (key === limKey) return limVal; limKey = key;
      const e = CK.pick({ ...o, tipDraw: "line", tipPath: "0,0 3,0" }).ext, L = CK.stockLimit(o); return limVal = isFinite(L) && L > e.up + e.down ? { up: L - e.down, down: o.flatEdge ? 99 : L - e.up } : null;
    }
    const hold = (q, o) => { const l = limits(o), w = isLine() ? Math.max(o.tipW, 0.6) / 2 + 0.02 : 0.02; return l ? [q[0], Math.min(l.up - w, Math.max(-l.down + w, q[1]))] : q; };   // drawing stops at the limit
    let raf = 0;
    function setKnots(P, live) {
      if (isLine()) els.tipPath.value = str(P); else { const r = read().shaftH / 2, x0 = P[0][0]; els.tipEdge.value = str(P.map(([x, y]) => [x - x0, y - r])); setVal("tipL", +(P[P.length - 1][0] - x0).toFixed(2)); }
      lastStart[curTool()] = ""; start.value = ""; linkNote = ""; mine = tipState();
      if (!live) { cancelAnimationFrame(raf); raf = 0; draw(); } else if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
    }
    let sel = -1, held2 = false, tipNote = "";      // the chosen dot; held2: picked up with the keyboard; tipNote: why a line was not used
    let pen = null, grab = null, win = null;       // the line being drawn; the point being dragged; the shown range, fixed during a gesture
    // the shown range: the tip and at least 4 mm of shaft; a wide canvas shows more shaft
    const range = o => { if (win) return win; const K = knots(o), line = o.tipDraw === "line", e = Math.max(...K.map(q => q[0])), room = canvas.parentNode.clientWidth || 0, x1 = Math.max(line ? 10 : room < 500 ? 12 : 20, Math.ceil(e + 3)), [y0, y1] = line ? [-3, 9] : [-2.5, 7];
      return { x0: -Math.max(4, Math.min(20, room * (y1 - y0) / 330 - x1)), x1, y0, y1 }; };
    const nearest = (P, q) => P.reduce((b, p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); return d < b.d ? { d, i } : b; }, { d: 1e9, i: 0 });
    const at = e => { const r = canvas.getBoundingClientRect(), v = range(read()); return [v.x0 + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (v.x1 - v.x0), v.y1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * (v.y1 - v.y0)]; };
    const mmPx = () => { const v = range(read()); return (v.x1 - v.x0) / Math.max(1, canvas.getBoundingClientRect().width); };
    function drawCanvas(o) {
      const c = canvas, x = c.getContext("2d"), room = c.parentNode.clientWidth; if (!room) return;
      const line = o.tipDraw === "line", v = range(o), K = knots(o), r = o.shaftH / 2; c.dataset.v = [v.x0, v.x1, v.y0, v.y1].join(); if (sel >= K.length) sel = -1;
      tipCap.textContent = line ? "Draw from the yellow dot, or drag a white dot" : "Draw over any part, or drag a dot"; tipWhy.textContent = tipNote;   // under the canvas: nothing above it may change height while you draw
      kindB.line.classList.toggle("on", line); kindB.top.classList.toggle("on", !line); kindB.line.setAttribute("aria-pressed", line); kindB.top.setAttribute("aria-pressed", !line);
      tipB.del.hidden = sel < 1 || sel > K.length - 1 || K.length < 3; tipB.smoothSync(); tipB.ends.hidden = line;
      const k = Math.min(room / (v.x1 - v.x0), 330 / (v.y1 - v.y0)), W = (v.x1 - v.x0) * k, H = (v.y1 - v.y0) * k, d = Math.min(3, window.devicePixelRatio || 1), X = q => (q - v.x0) * k, Y = q => (v.y1 - q) * k;
      c.style.width = W + "px"; c.style.height = H + "px"; c.width = Math.round(W * d); c.height = Math.round(H * d); x.setTransform(d, 0, 0, d, 0, 0);
      x.fillStyle = "#0f0f10"; x.fillRect(0, 0, W, H); x.lineWidth = 1;
      for (let i = Math.ceil(v.x0); i <= v.x1; i++) { x.strokeStyle = i % 5 ? "#1b1b1e" : "#3a3a40"; x.beginPath(); x.moveTo(Math.round(X(i)) + 0.5, 0); x.lineTo(Math.round(X(i)) + 0.5, H); x.stroke(); }
      for (let j = Math.ceil(v.y0); j <= v.y1; j++) { x.strokeStyle = j % 5 ? "#1b1b1e" : "#3a3a40"; x.beginPath(); x.moveTo(0, Math.round(Y(j)) + 0.5); x.lineTo(W, Math.round(Y(j)) + 0.5); x.stroke(); }
      const lm = limits(o); if (lm) for (const y of [lm.up, -lm.down]) if (y < v.y1 && y > v.y0) { x.strokeStyle = "#ffd479"; x.lineWidth = 1.5; x.setLineDash([6, 5]); x.beginPath(); x.moveTo(0, Y(y)); x.lineTo(W, Y(y)); x.stroke(); x.setLineDash([]); x.fillStyle = "#ffd479"; x.font = "12px system-ui"; x.fillText(o.stock === "sheet" ? "stock limit" : "blade limit", 6, Y(y) + (y > 0 ? 15 : -6)); x.lineWidth = 1; }
      // the steel: the shaft coming in, the tip, and its real end
      const t = line ? CK.lineTip(o) : null, ring = line ? t.ring : [[0, r], ...K, [K[K.length - 1][0], -r]], path = (P, f) => { x.beginPath(); P.forEach((q, i) => x[i ? "lineTo" : "moveTo"](X(q[0]), Y(q[1]))); if (f) x.closePath(); };
      const steel = [[v.x0 - 1, r], ...ring, [v.x0 - 1, -r]];
      x.globalAlpha = pen ? 0.45 : 1; path(!line && o.fillet && o.filletR > 0 ? CK.fillet(steel, o.filletR, o.filletA, q => q[0] < v.x0, q => q[0] > -0.3) : steel, true); x.fillStyle = "rgba(214,214,218,.16)"; x.fill(); x.strokeStyle = "#d6d6da"; x.lineWidth = 2.5; x.lineJoin = x.lineCap = "round"; x.stroke();
      if (line) { path(t.line); x.strokeStyle = "#a8a8ae"; x.lineWidth = 1; x.setLineDash([4, 4]); x.stroke(); x.setLineDash([]); }
      x.globalAlpha = 1;
      if (pen) { path(pen); x.strokeStyle = "#ededf0"; x.lineWidth = 3; x.stroke(); }
      const dot = (q, R, f, s) => { x.beginPath(); x.arc(X(q[0]), Y(q[1]), R, 0, 7); x.fillStyle = f; x.fill(); if (s) { x.strokeStyle = s; x.lineWidth = 2; x.stroke(); } };
      if (!pen) K.forEach((q, i) => dot(q, i === sel ? 8 : i && i < K.length - 1 ? 5 : 6.5, i === sel ? "#ffffff" : i ? "#0f0f10" : "#ffd479", i ? "#ededf0" : "#ffd479"));
      x.fillStyle = "#a8a8ae"; x.font = "12px system-ui"; x.textAlign = "right"; if (line || W - X(K[K.length - 1][0]) > 110) x.fillText("1 mm grid", W - 6, H - 7); x.textAlign = "left"; x.fillText("shaft", 6, Y(-r) + 16);
      if (!line) { x.textAlign = "center"; x.fillText("end", X(K[K.length - 1][0]), Y(-r) + 16); x.textAlign = "left"; }
    }
    // finished drawing. Hook: from a point on it, the rest is replaced; anywhere else it is a whole new hook joined to the shaft.
    // Rake: the stretch you drew over is replaced; past the end, the tip gets longer.
    function penDone() {
      const reach = Math.max(0.9, 20 * mmPx()); let P = pen; pen = null; win = null; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const o = read(), r = o.shaftH / 2; sel = -1;
      if (L < 0.8) {   // a tap on the line adds a dot there
        const K = knots(o), V = isLine() ? CK.spline(K) : CK.resampleLine(K, 0.1), s0 = tipState(); if (nearest(V, P[0]).d < 16 * mmPx() && addKnot(P[0])) tipMark(s0); else draw(); return; }
      const no = t => { tipNote = t; draw(); }, a0 = P[0], z0 = P[P.length - 1];
      if (isLine() && L > 5 && [a0, z0].every(q => q[0] < 0.8 && Math.abs(q[1]) < r + 1)) return no("Draw one line along the middle of the hook, not round it");
      if (!isLine() && P.filter(q => q[1] < -r - 0.3).length > 0.3 * P.length) return no("The bottom edge stays straight: draw the top edge");
      tipMark();
      if (isLine()) {
        const cur = CK.lineTip(o).line, n = nearest(cur, P[0]), z = P[P.length - 1]; let keep = [[0, 0]]; const home = n.i > 0.6 * cur.length && z[0] < 1 && Math.abs(z[1]) < r + 0.6;   // from the nose back to the shaft: the whole hook, drawn backwards
        if (n.d < reach && !home) keep = cur.slice(0, n.i + 1); else if (home || Math.hypot(...z) < Math.hypot(...P[0]) && Math.hypot(...z) < 3) P = P.slice().reverse();   // drawn from the nose back
        if (keep.length === 1) { let i = 0; while (i < P.length - 2 && (Math.hypot(...P[i]) < 0.6 || (P[i][0] < 0 && Math.abs(P[i][1]) < r + 0.8))) i++; P = P.slice(i); }   // started on the shaft, behind the dot: no kink there
        const j = CK.smoothLine(CK.resampleLine(P, 0.2), 8); setKnots(CK.fitLine(CK.smoothLine(CK.resampleLine(keep.concat(j.slice(keep.length > 1 ? 1 : 0)), 0.25), 3))); return;
      }
      if (P[P.length - 1][0] < P[0][0]) P.reverse();
      let S = []; for (const q of P) if (!S.length || q[0] - S[S.length - 1][0] > 0.04) S.push([Math.min(25, Math.max(0, q[0])), Math.max(-r, q[1])]);   // left to right only
      S = S.filter((q, i) => !i || q[0] > S[i - 1][0] + 0.02); if (S.length < 2) { draw(); return; }
      S = CK.rdp(CK.smoothLine(S, 1), 0.06);
      const K = knots(o), free = [S[0][0] < 0.6, S[S.length - 1][0] > K[K.length - 1][0] - 0.4 || S[S.length - 1][1] < -r + 0.25];   // drawn down to the bottom edge: the pick ends there
      if (free[0]) S[0] = [0, S[0][1] < r + 0.6 ? r : S[0][1]];   // starts on the shaft
      S = S.filter((q, i) => !i || q[0] > S[0][0] + 0.02); setKnots(CK.overdraw(K, S, 0.8, ...free));
    }
    // where a point may go: the hook starts on the shaft; a rake's points stay in order, and its ends catch on the shaft's edges
    function place2(i, q) {
      const o = read(), K = knots(o), r = o.shaftH / 2, n = K.length - 1; q = q.slice();
      if (isLine()) { if (!i) return false; q = [Math.min(25, Math.max(-5, q[0])), Math.min(10, Math.max(-6, q[1]))]; if ([K[i - 1], K[i + 1]].some(p => p && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.15)) return false; }
      else { q[0] = i ? Math.max(K[i - 1][0] + 0.05, Math.min(i < n ? K[i + 1][0] - 0.05 : 25, q[0])) : 0; q[1] = Math.min(8 + r, Math.max(-r, q[1]));
        if (!i || i === n) for (const y of [r, -r]) if (Math.abs(q[1] - y) < 0.2) q[1] = y; }
      K[i] = q; setKnots(K, true); return true;
    }
    // add a point: at q on the line, else half way after the chosen point (or in the longest gap)
    function addKnot(q) {
      const o = read(), K = knots(o), V = isLine() ? CK.spline(K) : K.slice(0, -1).flatMap((a, i) => Array.from({ length: CK.SPAN }, (_, j) => [0, 1].map(k => a[k] + (K[i + 1][k] - a[k]) * j / CK.SPAN))).concat([K[K.length - 1]]);
      let i; if (q) i = Math.min(V.length - 2, Math.max(1, nearest(V, q).i));
      else { let s = sel >= 0 && sel < K.length - 1 ? sel : 0; if (sel < 0) K.forEach((p, j) => { if (j < K.length - 1 && Math.hypot(K[j + 1][0] - p[0], K[j + 1][1] - p[1]) > Math.hypot(K[s + 1][0] - K[s][0], K[s + 1][1] - K[s][1])) s = j; }); i = s * CK.SPAN + CK.SPAN / 2; }
      if (i % CK.SPAN === 0) i++; const s = Math.floor(i / CK.SPAN); if (Math.min(Math.hypot(V[i][0] - K[s][0], V[i][1] - K[s][1]), Math.hypot(V[i][0] - K[s + 1][0], V[i][1] - K[s + 1][1])) < 0.12) return false;
      K.splice(s + 1, 0, V[i]); sel = s + 1; setKnots(K); return true;
    }
    function delKnot() { const K = knots(read()); if (sel < 1 || K.length < 3) return; tipMark(); K.splice(sel, 1); sel = Math.min(sel, K.length - 1); setKnots(K); }
    canvas.tabIndex = 0;
    canvas.addEventListener("pointerdown", e => {
      if (!e.isPrimary) { if (pen) { pen = null; win = null; draw(); } return; }   // a second finger: not a drawing
      canvas.setPointerCapture(e.pointerId); tipNote = sizeSay.textContent = ""; const q = at(e), o = read(); win = range(o);
      // on a dot: drag it. Anywhere else, and on the yellow dot: draw
      const K = knots(o), n = nearest(K, q), u = mmPx(), s0 = tipState(); held2 = false;
      const gap = Math.min(...[n.i - 1, n.i + 1].filter(i => K[i]).map(i => Math.hypot(K[i][0] - K[n.i][0], K[i][1] - K[n.i][1])));   // half way between two close dots is the line, not a dot
      if (n.i && n.d < Math.min((e.pointerType === "touch" ? 18 : 11) * u, Math.max(6 * u, 0.36 * gap))) { sel = n.i; grab = { s0, x: e.clientX, y: e.clientY, off: [K[sel][0] - q[0], K[sel][1] - q[1]], path: [hold(q, o)], lo: K[sel - 1][0], hi: K[sel + 1] ? K[sel + 1][0] : 99 }; drawCanvas(o); }
      else { sel = -1; pen = [hold(q, o)]; }
    });
    canvas.addEventListener("pointermove", e => {
      if (!e.isPrimary) return;
      if (pen) { const q = hold(at(e), read()), l = pen[pen.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.08) { pen.push(q); drawCanvas(read()); } return; }
      // a rake's dot cannot pass its neighbours: a drag that goes on past one was meant as a line drawn from there
      if (grab && !isLine()) { const q = hold(at(e), read()); grab.path.push(q); if (q[0] > grab.hi + 0.15 || q[0] < grab.lo - 0.15) { if (grab.on) { putTip(grab.s0); tipUndo.pop(); undoBtns(); } cancelAnimationFrame(raf); raf = 0; pen = grab.path; grab = null; sel = -1; drawCanvas(read()); return; } }
      if (grab) { if (!grab.on && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 4) return; if (!grab.on) { grab.on = true; tipMark(grab.s0); } const q = at(e); place2(sel, hold([q[0] + grab.off[0], q[1] + grab.off[1]], read())); }
    });
    canvas.addEventListener("pointerup", e => { if (!e.isPrimary) return; if (pen) penDone(); if (grab) { grab = null; win = null; cancelAnimationFrame(raf); raf = 0; draw(); } });
    canvas.addEventListener("pointercancel", () => { if (pen) pen = null; if (grab && grab.on) { putTip(grab.s0); } grab = null; win = null; draw(); });
    // keyboard, as in the outline editor: left / right choose a point, Enter picks it up, arrows move it by 0.1 mm (Shift: 1 mm)
    canvas.addEventListener("keydown", e => {
      const A = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!A && !["Enter", "Delete", "Escape"].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape" && !held2) return; e.preventDefault(); const K = knots(read());
      if (e.key === "Delete") delKnot(); else if (e.key === "Escape") held2 = false; else if (e.key === "Enter") held2 = sel >= 0 && !held2;
      else if (held2 && sel >= 0) { const s0 = tipState(), d = e.shiftKey ? 1 : 0.1; if (place2(sel, [K[sel][0] + A[0] * d, K[sel][1] + A[1] * d])) tipMark(s0); }
      else sel = sel < 0 ? 0 : Math.min(K.length - 1, Math.max(0, sel + (A[0] + A[1] > 0 ? 1 : -1)));
      const o = read(), q = knots(o)[sel]; drawCanvas(o); if (q) tipSay.textContent = `${held2 ? "Moving point" : "Point"} ${sel + 1} of ${knots(o).length}: ${q[0].toFixed(1)}, ${q[1].toFixed(1)} mm`;
    });

    // Ctrl+Z / Ctrl+Y for the drawing (the outline editor has its own)
    addEventListener("keydown", e => { if (!(e.ctrlKey || e.metaKey) || e.altKey || curTool() !== "pick" || document.querySelector("dialog[open]") || (canvas.offsetParent === null && hCv.offsetParent === null) || (e.target.matches && e.target.matches("input:not([type=range],[type=checkbox]),textarea"))) return;
      const k = e.key.toLowerCase(), redo = k === "y" || (k === "z" && e.shiftKey); if (k !== "z" && !redo) return; e.preventDefault(); redo ? tipBack(tipRedo, tipUndo) : tipBack(tipUndo, tipRedo); });

    // ---------- sizes of the drawn tip, typed: a hook's height and reach; a rake's height, peak spacing and each peak
    const sizeBox = mk("div", "f ck-sizes"), sizeI = {}, sizeSay = mk("p", "lim"); sizeSay.setAttribute("role", "status");
    const setEdge = P => { els.tipEdge.value = str(P); setVal("tipL", +(P[P.length - 1][0] - P[0][0]).toFixed(2)); };
    const sizeSet = (k, v) => { const o = read(), s0 = tipState(), lm = limits(o); sizeSay.textContent = ""; if (!isFinite(v)) { syncSizes(o); return; }
      const top = Math.min(8, lm ? lm.up - o.shaftH / 2 - 0.02 : 8), say = t => { sizeSay.textContent = t; };
      if (k !== "r" && k !== "s" && v > top) { v = Math.floor(top * 10) / 10; say(`${v} mm is the most that fits`); }
      if (o.tipDraw === "line") { const low = Math.ceil(10 * (Math.max(0.6, o.tipW) / 2 + 0.4)) / 10; if (v < low) { v = low; say(`${low} mm is the least for this nose width`); } v = Math.min(k === "r" ? 25 : 9, v); const K = CK.sizeLine(o, k === "h" ? { h: v } : { reach: v }); if (!K) { say(k === "h" ? "Draw the hook up from the shaft first" : "Draw the hook forward first"); syncSizes(o); return; } els.tipPath.value = str(K); }
      else { let P = CK.edgePts(o); const I = CK.peaksOf(P);
        if (k === "h") { const m = Math.max(...P.map(q => q[1])); if (v < 0.5) { v = 0.5; say("0.5 mm is the lowest"); } if (m > 0.05) P = P.map(([x, y]) => [x, y > 0 ? y * v / m : y]); }
        else if (k === "s") { v = Math.max(1.2, v); const Q = CK.respace(P, v); if (Q[Q.length - 1][0] > 25) { say("That makes the tip longer than 25 mm"); syncSizes(o); return; } P = Q; }
        else { const n = +k.slice(1); P = CK.setPeak(P, n, v); const got = I[n] === undefined ? v : P[I[n]][1]; if (got > v + 0.005) say(`${+got.toFixed(2)} mm is the lowest: the valley beside it is just below. To remove a peak, drag or delete its dot`); }
        if (I.length || k === "h") setEdge(P); }
      if (tipState() !== s0) { tipMark(s0); sel = -1; lastStart[curTool()] = ""; start.value = ""; mine = tipState(); } draw(); };
    const sizeRow = (k, t, tip) => { const f = mk("div", "ck-size"), l = mk("label", "t", t), i = document.createElement("input"); Object.assign(i, { type: "number", step: 0.1, min: 0, max: 25, id: "ck-own-" + k, title: tip }); l.htmlFor = i.id;
      i.addEventListener("change", () => sizeSet(k, parseFloat(i.value))); const w = mk("div", "row"); w.append(i, mk("span", "u", "mm")); f.append(l, w); sizeBox.append(f); sizeI[k] = { f, i, l }; };
    sizeRow("h", "Hook height", "The highest point of the tip above the shaft"); sizeRow("r", "Reach forward", "From the end of the shaft to the front of the hook"); sizeRow("s", "Peak spacing", "From peak to peak; sets them all evenly");
    for (let i = 0; i < 6; i++) sizeRow("p" + i, `Peak ${i + 1}`, `Height of peak ${i + 1} above the shaft, counted from the shaft`); sizeBox.append(sizeSay);
    function syncSizes(o) {
      sizeBox.hidden = !(o.tool === "pick" && o.tip === "custom"); if (sizeBox.hidden) return;
      const line = o.tipDraw === "line", P = line ? null : CK.edgePts(o), I = line ? [] : CK.peaksOf(P), V = {};
      if (line) { const z = CK.lineSize(o); V.h = z.h; V.r = z.reach; } else { V.h = Math.max(0, ...P.map(q => q[1])); if (I.length > 1) V.s = (P[I[I.length - 1]][0] - P[I[0]][0]) / (I.length - 1); if (I.length > 1) I.slice(0, 6).forEach((i, k) => { V["p" + k] = P[i][1]; }); }
      const uneven = V.s && I.some((i, k) => k && Math.abs(P[i][0] - P[I[k - 1]][0] - V.s) > 0.05);
      sizeI.s.l.textContent = uneven ? "Peak spacing (average)" : "Peak spacing"; sizeI.h.l.textContent = line ? "Hook height" : "Highest peak";
      for (const k in sizeI) { sizeI[k].f.hidden = !(k in V); if (k in V && document.activeElement !== sizeI[k].i) sizeI[k].i.value = k === "s" ? V[k].toFixed(2) : +V[k].toFixed(2); else if (k in V && +sizeI[k].i.value !== +V[k].toFixed(2)) sizeI[k].i.value = +V[k].toFixed(2); }
    }

    // ---------- handle canvas (handle type "drawn"): draw over the top or the bottom edge
    const hRow = mk("div", "f ck-hdraw"), hCap = mk("span", "t", ""), hCv = document.createElement("canvas"), hBtn = mk("div", "ck-draw-btns"), hSame = document.createElement("input"); hCv.id = "ck-hcanvas";
    hCv.setAttribute("role", "img"); hCv.setAttribute("aria-label", "Handle drawing: draw over the top or bottom edge. The edges can also be typed under Advanced.");
    { const add = (id, t, fn) => { const b = mk("button", "", t); b.type = "button"; b.id = id; b.disabled = true; b.onclick = fn; hBtn.append(b); return b; };
      add("ck-h-undo", "Undo", () => tipBack(tipUndo, tipRedo)); add("ck-h-redo", "Redo", () => tipBack(tipRedo, tipUndo));
      add("ck-h-flat", "Start from a flat handle", () => { tipMark(); els.handleEdge.value = CK.sampleHandle({ ...read(), handle: "full" }); draw(); }).disabled = false;
      const l = mk("label", "chk"); hSame.type = "checkbox"; hSame.id = "ck-h-same"; hSame.checked = true; l.append(hSame, document.createTextNode(" Same shape top and bottom")); hBtn.append(l); hRow.append(hCap, hCv, hBtn); sets.Handle._b.prepend(hRow); }
    let hPen = null;
    const hLim = o => { const L = CK.stockLimit(o); return o.stock === "none" || !isFinite(L) ? 12 : L / 2; };
    const hView = o => { const y = Math.min(13, Math.max(6.5, hLim(o) + 1)); return { x0: -2, x1: o.handleL + 8, y0: -y, y1: y }; };
    const hAt = e => { const b = hCv.getBoundingClientRect(), o = read(), v = hView(o), m = hLim(o) - 0.02; return [v.x0 + (e.clientX - b.left) / b.width * (v.x1 - v.x0), Math.max(-m, Math.min(m, v.y1 - (e.clientY - b.top) / b.height * (v.y1 - v.y0)))]; };
    function drawHandle(o) {
      hRow.hidden = o.handle !== "drawn" || o.tool !== "pick"; const room = hRow.clientWidth; if (hRow.hidden || !room) return;
      const v = hView(o), x = hCv.getContext("2d"), k = room / (v.x1 - v.x0), ky = room < 500 ? 2 * k : k, W = room, H = (v.y1 - v.y0) * ky, d = Math.min(3, window.devicePixelRatio || 1), X = q => (q - v.x0) * k, Y = q => (v.y1 - q) * ky;   // a phone shows the height at twice the scale: room for a finger
      hCap.textContent = o.flatEdge ? "Draw over the top edge (the bottom is one straight line)" : "Draw over the top or the bottom edge"; if (ky > k) hCap.textContent += ". Height is shown at 2×"; hSame.parentNode.hidden = o.flatEdge;
      hCv.style.width = W + "px"; hCv.style.height = H + "px"; hCv.width = Math.round(W * d); hCv.height = Math.round(H * d); hCv.dataset.v = [v.x0, v.x1, v.y0, v.y1].join(); x.setTransform(d, 0, 0, d, 0, 0); x.fillStyle = "#0f0f10"; x.fillRect(0, 0, W, H);
      for (let i = 0; i <= v.x1; i += 5) { x.strokeStyle = i % 10 ? "#1b1b1e" : "#3a3a40"; x.beginPath(); x.moveTo(X(i), 0); x.lineTo(X(i), H); x.stroke(); } for (let j = -10; j <= 10; j += 5) { x.strokeStyle = "#27272b"; x.beginPath(); x.moveTo(0, Y(j)); x.lineTo(W, Y(j)); x.stroke(); }
      const line = P => { x.beginPath(); P.forEach((q, i) => x[i ? "lineTo" : "moveTo"](X(q[0]), Y(q[1]))); }, [A, D] = CK.handleEdges(o), low = Math.min(...D.map(q => q[1])), Z = o.handleL - 4;
      const B = o.flatEdge ? [[0, low], [Z, low]] : D, end = P => P.filter(q => q[0] < Z).concat([[Z, CK.lineAt(P, Z)]]), rT = CK.lineAt(A, Z), rB = CK.lineAt(B, Z), c = o.flatEdge ? low + o.shaftH / 2 : (rT + rB) / 2, r = o.shaftH / 2;
      const neck = (y, s) => Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [Z + o.neckL * t, c + s * r + (y - c - s * r) * 0.5 * (1 + Math.cos(Math.PI * t))]; });
      if (o.stock !== "none") for (const y of [hLim(o), -hLim(o)]) { x.strokeStyle = "#ffd479"; x.setLineDash([6, 5]); line([[v.x0, y], [v.x1, y]]); x.stroke(); x.setLineDash([]); }
      x.globalAlpha = hPen ? 0.45 : 1; line([...end(A), ...neck(rT, 1), ...neck(rB, -1).reverse(), ...end(B).reverse()]); x.closePath(); x.fillStyle = "rgba(214,214,218,.16)"; x.fill(); x.strokeStyle = "#d6d6da"; x.lineWidth = 2.5; x.lineJoin = "round"; x.stroke(); x.globalAlpha = 1; x.lineWidth = 1;
      if (o.holes) for (const h of [o.hole1, o.hole2]) { x.beginPath(); x.ellipse(X(h), Y((CK.lineAt(A, h) + CK.lineAt(B, h)) / 2), o.holeD / 2 * k, o.holeD / 2 * ky, 0, 0, 7); x.fillStyle = "#0f0f10"; x.fill(); x.stroke(); }
      if (hPen) { line(hPen); x.strokeStyle = "#ededf0"; x.lineWidth = 3; x.stroke(); x.lineWidth = 1; }
    }
    hCv.addEventListener("pointerdown", e => { if (!e.isPrimary) { hPen = null; drawHandle(read()); return; } hCv.setPointerCapture(e.pointerId); hPen = [hAt(e)]; });
    hCv.addEventListener("pointermove", e => { if (hPen && e.isPrimary) { const q = hAt(e), l = hPen[hPen.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.15) { hPen.push(q); drawHandle(read()); } } });
    hCv.addEventListener("pointercancel", () => { hPen = null; drawHandle(read()); });
    hCv.addEventListener("pointerup", e => { if (!e.isPrimary || !hPen) return; const P = hPen, o = read(); hPen = null; if (P[0][0] > P[P.length - 1][0]) P.reverse();
      const E = CK.handleEdges(o), mid = x => (CK.lineAt(E[0], x) + CK.lineAt(E[1], x)) / 2, up = o.flatEdge || P.reduce((a, q) => a + q[1] - mid(q[0]), 0) > 0, s = up ? 1 : -1; let S = [];
      for (const q of P) if (!S.length || q[0] - S[S.length - 1][0] > 0.1) S.push([Math.max(0, Math.min(o.handleL, q[0])), s * Math.max(1, s * q[1])]);
      S = S.filter((q, i) => !i || q[0] > S[i - 1][0] + 0.02); if (S.length < 2 || S[S.length - 1][0] - S[0][0] < 1) { drawHandle(o); return; }
      const fa = S[0][0] < 1, fb = S[S.length - 1][0] > o.handleL - 5; if (fa) S[0][0] = 0; if (fb) S.push([o.handleL, S[S.length - 1][1]]); S = S.filter((q, i) => !i || q[0] > S[i - 1][0]);
      const T = CK.overdraw(E[up ? 0 : 1], CK.rdp(CK.smoothLine(CK.resampleLine(S, 0.4), 6), 0.03), 1, fa, fb); tipMark(); E[up ? 0 : 1] = T; if (hSame.checked && !o.flatEdge) E[up ? 1 : 0] = T.map(([x, y]) => [x, -y]);
      els.handleEdge.value = CK.edgeStr(E); lastStart[curTool()] = ""; start.value = ""; draw(); });

    let booted = false;
    let g = null, name = "", linkNote = "", held = false;   // held: an unfinished line or an untraced photo, so the outline is not what the person made
    const wholeView = () => { const pin = view.closest(".ck-pin"), z = document.getElementById("ck-pin-tip"); if (pin) pin.classList.remove("tipv"); if (z) z.textContent = "Zoom to tip"; };
    const pend = () => curTool() === "outline" && window.CKFreehand && window.CKFreehand.pending ? window.CKFreehand.pending() : {};
    // preview: the outline plus dimension lines (mm). Display only: downloads never include the dimensions.
    // Every label is the same size and sits in one of two rows: lengths in a row above the part, heights in a row below,
    // each pushed sideways so none overlap, with a dashed leader to its dimension. Nothing is drawn across the tip:
    // the tip height is dimensioned to the right of the part.
    const red = g => g.thin && g.thin.t < CK.THIN ? `<circle cx="${g.thin.x}" cy="${g.thin.y}" r="1.3" fill="none" stroke="#ff7b72" stroke-width="2" vector-effect="non-scaling-stroke"/>` : "";
    const svgBody = g => CK.toSVG(g, "").replace(/^.*?<\/title>/, "").replace(/<\/svg>$/, "")
      .replace(/fill="none" stroke="#ff0000" stroke-width="0.05"/g, 'fill="#d6d6da" fill-opacity=".16" stroke="#d6d6da" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"') + red(g);
    const ln = (x1, y1, x2, y2, c, dash) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="1" vector-effect="non-scaling-stroke"${dash ? ' stroke-dasharray="2 2" opacity="0.6"' : ""}/>`;
    const tx = (x, y, t, fs, c, a = "middle") => `<text x="${x}" y="${y}" font-size="${fs}" fill="${c}" text-anchor="${a}" font-family="system-ui">${t}</text>`;
    // spread labels (sorted by x) so neighbours keep a gap, inside [lo, hi]
    function spread(L, gap, lo, hi) {
      L.sort((p, q) => p.x - q.x); L.forEach(l => l.cx = l.x);
      for (let i = 0; i < L.length; i++) L[i].cx = Math.max(L[i].cx, i ? L[i - 1].cx + (L[i - 1].w + L[i].w) / 2 + gap : lo + L[i].w / 2);
      for (let i = L.length - 1; i >= 0; i--) L[i].cx = Math.min(L[i].cx, i < L.length - 1 ? L[i + 1].cx - (L[i + 1].w + L[i].w) / 2 - gap : hi - L[i].w / 2);
      return L;
    }
    // labels go in as many rows as they need: every row keeps its labels inside the picture
    function rowsOf(L, gap, lo, hi) {
      L.sort((p, q) => p.x - q.x);
      const fits = r => r.reduce((s, l) => s + l.w + gap, -gap) <= hi - lo;
      let n = 1, R; do { R = Array.from({ length: n }, (_, k) => L.filter((_, i) => i % n === k)); n++; } while (n <= L.length && !R.every(fits));
      R.forEach((r, k) => { spread(r, gap, lo, hi); r.forEach(l => { l.row = k; }); });
      return R.length;
    }
    function preview(g, dims) {
      const body = svgBody(g);
      if (!dims) return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${g.w} ${g.h}">${body}</svg>`;
      const fs = Math.max(1.6, Math.min(4.8, 13 * (g.w + 14) / (view.clientWidth || 800))), cw = 0.56, gap = fs * 0.8, t = fs * 0.32;
      const x0 = 1, x1 = g.w - 1, y0 = 1, y1 = g.h - 1;
      const vm = (g.vmarks || []).filter(([, , a, b]) => b - a >= 0.2), outs = vm.filter(v => v[4]);
      const outX = i => x1 + fs * (0.9 + 1.2 * i), ohX = x1 + fs * (0.9 + 1.2 * outs.length + 0.3);
      const padR = ohX - x1 + fs * 3.4, right = g.w + padR - 1;
      let d = "";
      // lengths: dimension lines in lanes just above the part, all labels in one row above the lanes
      const lanes = [], H = [];
      (g.marks || []).filter(([, a, b]) => b - a >= 0.5).sort((p, q) => p[1] - q[1]).forEach(([l, a, b]) => {
        let k = 0; while ((lanes[k] || []).some(([p, q]) => a < q - 0.05 && b > p + 0.05)) k++;
        (lanes[k] = lanes[k] || []).push([a, b]);
        const s = `${l} ${(b - a).toFixed(1)}`; H.push({ a, b, k, s, x: (a + b) / 2, w: s.length * fs * cw });
      });
      const hRows = rowsOf(H, gap, 0, right);
      const laneY = k => y0 - fs * (0.8 + 0.9 * k), topRow = laneY(Math.max(0, lanes.length - 1)) - fs * 1.2;
      const padT = lanes.length ? y0 - topRow + fs * (1.3 + 1.25 * (hRows - 1)) : 1;
      const ch = "#ededf0", cl = "#7c7c83";
      H.forEach(({ a, b, k, s, x, cx, row }) => {
        const y = laneY(k), ly = topRow - row * fs * 1.25;
        d += ln(a, y, b, y, cl) + ln(a, y - t, a, y + t, cl) + ln(b, y - t, b, y + t, cl) +
             `<path d="M${x} ${y - t} L${x} ${topRow + fs * 0.45} L${cx} ${ly + fs * 0.3}" fill="none" stroke="${cl}" stroke-width="1" stroke-dasharray="2 2" opacity="0.6" vector-effect="non-scaling-stroke"/>` +
             tx(cx, ly, s, fs, ch);
      });
      // heights: a dimension on the feature (or right of the tip), its label in one row under the part
      const cv = "#b4b4bb", rowY = y1 + fs * 2.2;
      const V = vm.map(v => { const out = v[4] ? outX(outs.indexOf(v)) : null, x = out ?? v[1], s = `${v[0]} ${(v[3] - v[2]).toFixed(1)}`;
        return { v, out, x, s, w: s.length * fs * cw }; });
      const vRows = rowsOf(V, gap, 0, right);
      V.forEach(({ v: [, fx, a, b], out, x, s, cx, row }) => {
        const ly = rowY + row * fs * 1.25;
        d += ln(x, a, x, b, cv) + ln(x - t, a, x + t, a, cv) + ln(x - t, b, x + t, b, cv);
        if (out !== null) d += ln(fx, a, x + t, a, cv, true) + ln(x1 + 0.2, b, x + t, b, cv, true);   // extension lines from the tip
        d += `<path d="M${x} ${b} L${x} ${Math.max(b, y1) + fs * 0.6} L${cx} ${ly - fs * 0.95}" fill="none" stroke="${cv}" stroke-width="1" stroke-dasharray="2 2" opacity="0.6" vector-effect="non-scaling-stroke"/>` +
             tx(cx, ly, s, fs, cv);
      });
      // overall length and height
      const cr = "#d6d6da", oy = rowY + fs * (1.8 + 1.25 * (vRows - 1));
      d += ln(x0, oy, x1, oy, cr) + ln(x0, oy - t * 1.5, x0, oy + t * 1.5, cr) + ln(x1, oy - t * 1.5, x1, oy + t * 1.5, cr) + tx((x0 + x1) / 2, oy - fs * 0.35, `${(x1 - x0).toFixed(1)} mm overall`, fs, cr);
      d += ln(ohX, y0, ohX, y1, cr) + ln(ohX - t * 1.5, y0, ohX + t * 1.5, y0, cr) + ln(ohX - t * 1.5, y1, ohX + t * 1.5, y1, cr) + tx(ohX + fs * 0.4, (y0 + y1) / 2 + fs * 0.35, (y1 - y0).toFixed(1), fs, cr, "start");
      const padB = oy - y1 + fs * 0.9;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 ${-padT} ${g.w + padR} ${g.h + padT + padB}">${body}${d}</svg>`;
    }
    // tip close-up: the tip and 5 mm of shaft, enlarged on a 1 mm grid, with its length and height
    function closeup(g, dims) {
      const f = g.focus; if (!f) return "";
      const x0 = f.x0 - 0.3, x1 = f.x1 + 0.6, y0 = f.y0 - 0.8, y1 = f.y1 + 0.8, w = x1 - x0, h = y1 - y0;
      const fs = Math.max(0.45, Math.min(1.1, Math.max(w, h * 3) / 26)), t = fs * 0.3;
      let grid = "";
      for (let x = Math.ceil(x0); x <= x1; x++) grid += ln(x, y0, x, y1, x % 5 ? "#1b1b1e" : "#3a3a40");
      for (let y = Math.ceil(y0); y <= y1; y++) grid += ln(x0, y, x1, y, y % 5 ? "#1b1b1e" : "#3a3a40");
      const clip = `<clipPath id="ck-cu"><rect x="${x0}" y="${y0}" width="${w}" height="${h}"/></clipPath>`;
      let d = "", padR = 0.6, padB = 0.4;
      if (dims) {
        const tm = (g.marks || []).find(m => m[0] === "tip"), vt = (g.vmarks || []).find(v => v[4]);
        if (tm) { const y = y1 + fs * 0.6, c = "#ededf0"; padB = fs * 2.2;
          d += ln(tm[1], y, tm[2], y, c) + ln(tm[1], y - t, tm[1], y + t, c) + ln(tm[2], y - t, tm[2], y + t, c) + ln(tm[1], f.y1, tm[1], y + t, c, true) + ln(tm[2], f.y1, tm[2], y + t, c, true) +
               tx((tm[1] + tm[2]) / 2, y + fs * 1.3, `tip ${(tm[2] - tm[1]).toFixed(1)}`, fs, c); }
        if (vt) { const [l, fx, a, b] = vt, x = x1 + fs * 0.5, c = "#b4b4bb"; padR = fs * 0.9 + (`${(b - a).toFixed(1)}`.length + 1) * fs * 0.6;
          d += ln(x, a, x, b, c) + ln(x - t, a, x + t, a, c) + ln(x - t, b, x + t, b, c) + ln(fx, a, x + t, a, c, true) + ln(f.x1, b, x + t, b, c, true) +
               tx(x + fs * 0.4, (a + b) / 2 + fs * 0.35, (b - a).toFixed(1), fs, c, "start") + tx(x - fs * 0.3, a - fs * 0.4, l, fs * 0.85, c, "end"); }
      }
      return `<svg class="cu" xmlns="http://www.w3.org/2000/svg" style="display:block" viewBox="${x0} ${y0 - fs * 1.4} ${w + padR} ${h + fs * 1.4 + padB}"><defs>${clip}</defs>` +
        `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#1c1c1f"/>${grid}<g clip-path="url(#ck-cu)">${svgBody(g)}</g>${d}</svg>`;
    }
    function draw() {
      let o = read(); const adv = advBox.checked;
      // the outline editor sits above the preview (wide column); it may seed or rescale the points first, so read again
      if (olHost) olHost.hidden = o.tool !== "outline";
      if (o.tool === "outline" && window.CKFreehand) { window.CKFreehand.render(o); o = read(); }
      const blankNow = o.tool === "outline" && !adv && window.CKFreehand && window.CKFreehand.isEmpty && window.CKFreehand.isEmpty();
      for (const [k, fl] of Object.entries(F)) {
        const show = !(fl.tool && !has(fl, o.tool) && !mixShow(k, fl, o)) && !(fl.only && !fl.only(o)) && !(blankNow && fl.grp === "Outline" && k !== "olPts" && k !== "olMix");   // step layout: non-simple fields sit under Advanced
        rows[k].hidden = !show;
        if (labs[k] && (typeof fl.label === "function" || typeof SHORT[k] === "function")) setLab(labs[k], labelOf(fl, o), shortOf(k, o));
      }
      if (!rows.handle.hidden) rows.flatEdge.hidden = true;   // part of the Handle type; on its own only when the handle is your own outline
      kindSel.value = kindOf(o);
      for (const fs of Object.values(sets)) fs.hidden = !fs.querySelector(".f:not([hidden])");
      barV.textContent = els.tool.selectedOptions[0].textContent;
      { const id = applied[o.tool], pr = id ? (CK.PRESETS[o.tool].find(x => x[0] === id) || [])[2] : null;
        for (const [k, b] of Object.entries(rss)) { const base = pr && k in pr ? pr[k] : F[k].v;
          b.classList.toggle("same", typeof base === "number" ? Math.abs(+o[k] - base) < 1e-9 : o[k] === base && (k !== "handle" || !rss.flatEdge || o.flatEdge === (pr && "flatEdge" in pr ? pr.flatEdge : F.flatEdge.v))); } }
      { const cu = view.closest(".custom"); if (cu) cu.classList.toggle("ol", o.tool === "outline"); }   // outline: preview pinned smaller, editor below
      if (tipDrawn(o)) drawCanvas(o); drawHandle(o); syncSizes(o);
      const empty = o.tool === "outline" && window.CKFreehand && window.CKFreehand.isEmpty && window.CKFreehand.isEmpty();
      const pe = pend(); held = !!(pe.open || pe.photo); const off = empty || held;
      { const b = document.getElementById("ck-get"); if (b) b.disabled = off; }
      if (empty) {
        g = null; name = "custom-outline";
        view.innerHTML = `<p class="cap">No outline yet: draw one or trace a photo.</p>`;
        warnEl.textContent = ""; info.textContent = "No outline yet: nothing to download."; wholeView(); { const z = document.getElementById("ck-pin-tip"); if (z) z.hidden = true; }
        if (draw.wiz) draw.wiz(o, null);
        keep(); return;
      }
      g = CK.build(o.tool, o); if (settleHoles(o)) g = CK.build(o.tool, o); hot = "";
      name = o.tool === "pick" ? `custom-pick__${o.tip === "custom" ? "drawn-tip" : o.tip + "-" + o.tipH}__${o.handle === "xacto" ? "tang-" + o.tangW + (o.tangHole ? (o.tangHole2 ? "-2holes-" : "-hole-") + o.tangHoleD : "") : (o.handle === "contour" ? "grip-" : "") + (o.holes ? "holes" : "no-holes")}${o.flatEdge ? "__flush" : ""}${o.tilt ? "__tilt-" + o.tilt : ""}${o.fillet ? "__fillet-" + o.filletR : ""}`
        : o.tool === "outline" ? `custom-outline__${g.length.toFixed(1)}mm${g.circles.length ? "__holes" : ""}` : `custom-tension__${o.dirA}-${o.dirB}__tip-${o.tipA}${o.tipStyle !== "square" ? "-" + o.tipStyle : ""}`;
      CK.thinnest(g); const dims = dimBox.checked, cu = o.tool === "pick" ? closeup(g, dims) : "";
      view.innerHTML = preview(g, dims) + (cu ? `<p class="cap">Tip close-up · 1 mm grid</p>${cu}` : "");
      { const z = document.getElementById("ck-pin-tip"); if (z) { z.hidden = !cu; if (!cu) wholeView(); } }
      const w = CK.validate(g);
      warnEl.textContent = (linkNote ? linkNote + " " : "") + (w.length ? "Warning: " + w.join(" / ") : "");
      if (booted) urlNote();
      const stockName = o.stock === "sheet" ? `your ${(+o.stockH).toFixed(1)} mm stock` : "a 12.7 mm hacksaw blade";
      info.innerHTML = `<b>${g.length.toFixed(1)} × ${g.height.toFixed(1)} mm</b>` + (o.stock === "none" ? "" : " · " +
        (g.fitsStock ? `<span class="ok">fits ${stockName}</span>` : `<span class="no">${(g.height - g.stockLimit).toFixed(1)} mm too tall for ${stockName}</span>` +
          (o.stock === "blade" && o.tool !== "pick" ? " (cutting from sheet? Set it in Start)" : "")));
      { const tall = o.tool === "pick" && !g.fitsStock, f = JSON.stringify(o); if (fitWas && fitWas.now !== f) fitWas = null; fitBtn.hidden = !tall && !fitWas; fitBtn.textContent = fitWas ? "Undo fit" : "Make it fit"; if (fitWas) info.append(mk("small", "", " · " + fitWas.say)); }
      if (o.tool === "outline" && window.CKFreehand) window.CKFreehand.render(o);   // again, so the editor shows the final points
      if (draw.wiz) draw.wiz(o, g);
      keep();
    }
    // the address follows the design, so a reload, Back or a copied link keeps it. Very long outlines do not fit in a link: warn before leaving instead
    let saved = null, urlT = 0, tooLong = false, edited = false;
    const query = () => { const q = new URLSearchParams(window.ckState().query); q.delete("name"); return q.toString(); };
    // "Make it fit": lower the tip (then the handle) until the pick fits the stock; one press takes it back
    let fitWas = null; const fitBtn = mk("button", "ck-fit", "Make it fit"); fitBtn.type = "button"; fitBtn.id = "ck-fit"; fitBtn.hidden = true; info.after(fitBtn);
    fitBtn.onclick = () => {
      const put = v => { for (const k in v) setVal(k, v[k]); };
      if (fitWas) { put(fitWas.old); fitWas = null; draw(); return; }
      const o = read(), v = CK.fitPick(o); if (!v) { warnEl.textContent = "It cannot be made to fit: choose a lower tip or handle, or taller stock in Start."; return; }
      const old = {}; for (const k in v) old[k] = els[k].value; if (o.tip === "custom") tipMark(); put(v);
      fitWas = { old, now: JSON.stringify(read()), say: [("tipH" in v || "tipPath" in v || "tipEdge" in v) && "tip made lower", v.handleH && `handle ${v.handleH} mm`, "tilt" in v && (+old.tilt || +old.sweep) && "tilt removed"].filter(Boolean).join(", ") }; draw();
    };
    const inTab = () => document.body.dataset.tab === "custom";
    const keep = () => { if (!booted) return; clearTimeout(urlT); if (saved === null) { saved = query(); tooLong = false; return; } urlT = setTimeout(() => {
      const q = query(); if (!inTab() || q === saved && (!edited || location.hash.includes("?"))) return;
      edited = true; tooLong = q.length > 12000; saved = q; history.replaceState(history.state, "", tooLong ? "#custom" : "#custom?" + q); urlNote(); }, 400); };
    const urlNote = () => { const t = "This drawing is too long to keep in the page address: download it before you leave."; if (!tooLong) warnEl.textContent = warnEl.textContent.replace(t, "").trim(); else if (!warnEl.textContent.includes(t)) warnEl.textContent = (t + " " + warnEl.textContent).trim(); };
    addEventListener("beforeunload", e => { const pe = window.CKFreehand && window.CKFreehand.pending ? window.CKFreehand.pending() : {}; if (tooLong || pe.open || pe.photo) e.preventDefault(); });
    const save = (text, ext, type) => { if (window.ckState().blocked) return; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name + "." + ext; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    // one Download button: site/download.js asks which file type
    const getBtn = document.getElementById("ck-get");
    if (getBtn) getBtn.onclick = () => { if (!g || window.ckState().blocked) return; const enc = new TextEncoder();
      const sm = document.getElementById("ck-submit");
      window.openDownload({ head: "Download or submit", more: sm ? [{ t: "Submit", d: "Share this design with the library", run: () => sm.click() }] : [], title: `${name}, ${g.length.toFixed(1)} × ${g.height.toFixed(1)} mm`, sets: [["", [{ t: "SVG", run: () => save(CK.toSVG(g, name), "svg", "image/svg+xml") }, { t: "DXF", run: () => save(CK.toDXF(g), "dxf", "application/dxf") },
        { t: "Print 1:1", d: "Opens a true-size page to print, or save as PDF", run: () => printOut() }]]], all: { d: "ZIP with the SVG and the DXF", name, files: async () => [[name + ".svg", enc.encode(CK.toSVG(g, name))], [name + ".dxf", enc.encode(CK.toDXF(g))]] } }); };
    // print at true size: a plain page with the outline in mm and a 50 mm check bar, then the browser's print dialog
    const printOut = () => {
      if (window.ckState().blocked) return;
      const svg = CK.toSVG(g, name).replace(/stroke="#ff0000"/g, 'stroke="#000"').replace(/stroke-width="0.05"/g, 'stroke-width="0.15"');
      const w = window.open("", "_blank");
      if (!w) { warnEl.textContent = "The print window was blocked: allow pop-ups for this page and try again."; return; }
      w.document.write(`<!doctype html><title>${name} (print at 100 %)</title><style>@page{size:A4 ${g.w > 186 ? "landscape" : "portrait"};margin:10mm}` +
        `body{margin:0;font:9pt system-ui;color:#000;background:#fff}.bar{width:50mm;border-bottom:0.3mm solid #000;margin:2mm 0 6mm}</style>` +
        `<p>${name} · print at 100 % / Actual size (no “fit to page”). The bar must measure 50 mm.</p><div class="bar"></div>${svg}` +
        `<script>onload=()=>setTimeout(()=>print(),200)<\/script>`);
      w.document.close();
    };
    // freehand / traced outline editor (site/freehand.js)
    if (olHost) { const slot = document.getElementById("ck-ol-slot"); if (slot) slot.append(olHost); else view.parentNode.insertBefore(olHost, view); rows.olEdit.remove(); }
    if (olHost && window.CKFreehand) window.CKFreehand.mount(olHost, {
      get: () => els.olPts.value,
      setQuiet: v => { els.olPts.value = v; },
      commit: v => { els.olPts.value = v; touch("olPts"); },
      getLen: () => clampNum(F.olLen, els.olLen.value),
      setLenQuiet: v => setVal("olLen", +(+v).toFixed(2)),
      lenRange: () => [F.olLen.min, F.olLen.max],
      setField: (k, v, commit) => { setVal(k, v); if (commit) touch(k); },
      read,
      changed: () => { if (booted && curTool() === "outline") draw(); },
      geom: tool => CK.build(tool, { ...read(), tool }),
    });
    // current design for the submit dialog (site/submit.js): query reloads it through #custom?<query>
    window.ckState = () => {
      const o = read(), tool = o.tool, values = {};
      for (const [k, fl] of Object.entries(F)) if (k in o && (k === "tool" || has(fl, tool) || mixShow(k, fl, o))) values[k] = o[k];
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(values)) q.set(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
      q.set("stock", o.stock); if (o.stock === "sheet") q.set("stockH", o.stockH);
      if (!g) q.set("blank", "1");   // an outline cleared on purpose stays empty after a reload
      const blocked = !g ? "No outline yet: draw one or trace a photo." : pend().open ? "Your line is not closed yet. Close it in the drawing editor first." : pend().photo ? "Your photo is not traced yet. Press Trace image first." : "";
      q.set("name", name);
      if (!g) return { tool, name, blocked, query: q.toString(), values, svg: "", dxf: "", warnings: ["No outline yet: draw one or trace a photo"] };
      return { tool, name, blocked, query: q.toString(), values, svg: CK.toSVG(g, name), dxf: CK.toDXF(g), warnings: CK.validate(g) };
    };
    // ---------- step layout: Start > Photo > Shape > Handle > Finish > Export (docs/research/customiser-ui.md).
    // The fields above stay the one source of truth. This block only moves their rows between the step panels and the
    // grouped "Show every setting" layout (#ck-adv ticked), and shows / hides them. draw() calls draw.wiz at its end.
    {
      const STEPS = [["start", "Start"], ["photo", "Photo"], ["shape", "Shape"], ["handle", "Handle"], ["finish", "Finish"], ["export", "Export"]];
      const ORDER = STEPS.map(s => s[0]), TITLE = Object.fromEntries(STEPS);
      const STEP_K = { tool: "start", stock: "start", stockH: "start", olMix: "handle", olSplit: "handle", olBlend: "handle", serr: "finish" };
      const STEP_G = { Outline: "shape", Shaft: "shape", Tip: "shape", Bar: "shape", "Tension ends": "shape", Handle: "handle", Finish: "finish", Corners: "finish" };
      const MAIN = new Set(["tip", "tipL", "tipW", "peaks", "n", "pitch", "dirB"]);   // key fields kept outside Advanced besides the simple ones
      const INTRO = {
        start: o => o.tool === "outline" ? "Draw a shape by hand, or trace one from a photo." : "Choose what to make, then a design to start from.",
        photo: () => "Crop close round the pick, then trace it.",
        shape: o => o.tool === "outline" ? "Draw on the grid, or change the outline that is there."
          : o.tool === "tension" ? "Length, bar height and the two working ends." : "The tip shape and the shaft.",
        handle: o => o.tool === "outline" ? "Use your outline on its own, or join it to one of our handles or tips." : "Choose the grip and where the pick sits on it.",
        finish: () => "Round off sharp corners.",
        export: () => "Check the list, then download the file.",
      };
      const wiz = () => !advBox.checked;
      const outer = root.closest(".custom") || root.parentNode;
      const wrap = document.getElementById("ck-ol-wrap");
      const phBox = document.getElementById("ck-photo"), side = phBox && phBox.parentNode, ctl = side && side.querySelector("details.imgctl");
      const imgLoaded = () => !!phBox && !phBox.hidden;
      const fileIn = () => olHost && olHost.querySelector("input[type=file]");
      let step = "start", src = "draw", lastO = null, lastG = null, more = null;

      // mode line ("Show every setting"), step strip, one panel per step (main + Advanced), Back / Next
      const modeRow = mk("div", "ck-mode"); modeRow.append(al);
      const strip = mk("div", "ck-steps"); strip.id = "ck-steps"; strip.setAttribute("role", "navigation"); strip.setAttribute("aria-label", "Steps");   // not <nav>: the page script owns "nav button"
      const pbox = mk("div", "ck-panels"), panels = {}, sbtn = {};
      for (const [id, t] of STEPS) {
        const b = mk("button", ""); b.type = "button"; b.id = "ck-step-" + id; b.append(mk("span", "n", ""), document.createTextNode(t)); b.onclick = () => go(id, true); strip.append(b); sbtn[id] = b;
        const sec = mk("div", "ck-step"); sec.id = "ck-panel-" + id; sec.dataset.step = id;   // not a <section>: the page script hides every "main section" but the open tab
        const intro = mk("p", "ck-intro"), main = mk("div", "ck-main"), ad = mk("details", "ck-advd"), ab = mk("div", "ck-advb");
        ad.append(mk("summary", "", "Advanced"), ab); sec.append(mk("h2", "", t), intro, main, ad); pbox.append(sec);
        panels[id] = { sec, intro, main, ad, ab };
      }
      // a section that folds; these start open and fold on their own (Tip and Shaft further down open one at a time)
      const foldBox = (id, t, ...kids) => { const d = mk("details", "ck-sec"), sm = mk("summary", ""), v = mk("span", "v"), m = mk("div", "ck-main"); d.dataset.sec = id; d.open = true; sm.append(mk("b", "", t), v); m.append(...kids); d.append(sm, m);
        d.addEventListener("toggle", () => { if (lastO) syncStage(lastO, lastG); }); return { d, v, main: m }; };
      const nav = mk("div", "ck-nav"), back = mk("button", "", "Back"), next = mk("button", "", "Next");
      back.type = next.type = "button"; back.id = "ck-back"; next.id = "ck-next"; nav.append(back, next);
      const navGet = mk("button", "ck-navget", "Download"); navGet.type = "button"; navGet.id = "ck-nav-get"; navGet.onclick = () => document.getElementById("ck-get").click(); nav.append(navGet);
      root.prepend(strip, pbox, nav, modeRow);
      const avail = o => ORDER.filter(id => id === "start" || id === "export" || (id === "photo" ? o.tool === "outline" && (src === "photo" || imgLoaded())
        : id === "shape" && o.tool === "outline" ? true : !!panels[id].sec.querySelector(".ck-main .f:not([hidden]), .ck-advb .f:not([hidden])")));
      back.onclick = () => { const a = avail(lastO), k = a.indexOf(step); if (k > 0) go(a[k - 1], true); };
      next.onclick = () => { if (step === "photo" && pend().photo) { document.getElementById("ck-photo-trace").click(); return; }
        const a = avail(lastO), k = a.indexOf(step); if (k < a.length - 1) go(a[k + 1], true); };

      // Start: what to make (cards), preset gallery with thumbnails, cut from
      const cards = mk("div", "ck-cards"), card = {};
      [["pick", "Pick", "Hooks, rakes, combs, balls, warded"], ["tension", "Tension bar", "U-bar, Z-bar, BOK, Reaper-style"],
       ["tip", "✎ Draw my own", "Draw the tip, set the shaft, choose or draw the handle"], ["photo", "From a photo", "Trace a photo of a pick"]].forEach(([id, t, d]) => {
        const b = mk("button", "ck-card"); b.type = "button"; b.id = "ck-card-" + id; b.append(mk("b", "", t), mk("span", "", d)); b.onclick = () => choose(id); cards.append(b); card[id] = b;
      });
      // draw your own tip: starts as the hook you have now, so there is something to change
      function drawTip() {
        const o = read(); if (o.tool !== "pick" && o.tool !== "outline") setVal("tool", "pick");
        if (o.tip !== "custom") { tipFresh(); let l = null; try { l = HOOKISH.concat("swept").includes(o.tip) ? CK.TIPS[o.tip]({ ...o }).line : null; } catch (e) { /* the standard hook */ }
          els.tipPath.value = l ? str(CK.fitLine(l)) : CK.BASE.tipPath; if (!l) setVal("tipW", CK.BASE.tipW); setVal("tip", "custom"); setVal("tipDraw", "line"); }
        fillStart(); touch("tip"); go("shape", true);
      }
      const tipBtn = mk("button", "ck-drawtip", "✎ Draw my own"); tipBtn.type = "button"; tipBtn.id = "ck-drawtip"; tipBtn.onclick = drawTip; rows.tip.append(tipBtn);
      const backBtn = mk("button", "ck-mine", "Bring back my drawing"); backBtn.type = "button"; backBtn.id = "ck-mine"; backBtn.hidden = true; panels.shape.main.prepend(backBtn);
      backBtn.onclick = () => { const s = mine; tipFresh(); setVal("tip", "custom"); putTip(s); touch("tipL"); };
      function choose(id) {
        if (id === "tip") { let q = ""; try { q = sessionStorage.getItem("ck-parts") || ""; } catch (e) { /* private window */ }
          if (q && els.tool.value === "outline" && els.tip.value !== "custom") { window.ckLoad(q); go("shape", true); return; }   // after a reload of the outline editor: the parts it was made from
          if (els.tool.value !== "pick") { setVal("tool", "pick"); touch("tool"); } drawTip(); return; }
        const tool = id === "photo" ? "outline" : id;
        if (tool === "outline" && els.tool.value !== tool && !els.olPts.value && window.CKFreehand) window.CKFreehand.blank();   // your own drawing starts on an empty grid
        if (tool === "outline") src = id;
        if (els.tool.value !== tool) { setVal("tool", tool); touch("tool"); }
        if (id === "photo") { go("photo", true); const f = fileIn(); if (f && !imgLoaded()) f.click(); }
        else sync();
      }
      const gal = mk("div", "ck-gal"); gal.id = "ck-gallery"; let galKey = "";
      const galAll = mk("button", "", "Show all"); galAll.type = "button"; galAll.id = "ck-gal-all"; galAll.onclick = () => { gal.classList.add("all"); galAll.hidden = true; };   // phone only: the list is long there
      function fillGal(tool) {
        const list = CK.PRESETS[tool] || [], key = tool + JSON.stringify(list);
        if (key === galKey) return; galKey = key; gal.innerHTML = "";
        if (tool === "outline") return;
        list.forEach(([id, label, p], i) => {
          const b = mk("button", "ck-pre"), th = mk("span", "th"); b.type = "button"; b.dataset.id = id; b.title = label;
          b.append(th, mk("span", "lb", label.replace(/\s*\([^)]*\)$/, ""))); gal.append(b);
          b.onclick = () => { start.value = id; start.dispatchEvent(new Event("change")); };
          setTimeout(() => { if (galKey !== key) return;   // thumbnails one by one so the page stays responsive
            try { const t = CK.build(tool, { ...CK.BASE, ...p, tool }); const f = t.focus, fw = f && Math.max(f.x1 - f.x0, 11);   // a pick shows its working end, a tension bar the whole part
              th.innerHTML = `<svg viewBox="${f ? `${f.x1 - fw - 0.5} ${f.y0 - 0.6} ${fw + 1} ${f.y1 - f.y0 + 1.2}` : `0 0 ${t.w} ${t.h}`}" preserveAspectRatio="xMidYMid meet">${svgBody(t)}</svg>`; } catch (e) { /* no thumbnail */ } }, 15 * i);
        });
      }

      // Photo: the editor's Photo block moves here and its Image & trace block (the separate trace settings) under the step's
      // Advanced; both go back into the editor for Large view or every setting
      const phHost = mk("div", ""); phHost.id = "ck-photo-host";
      const phAdv = mk("div", ""); phAdv.id = "ck-photo-adv"; panels.photo.ab.append(phAdv);
      const phPick = mk("button", "", "Choose a photo…"); phPick.type = "button"; phPick.id = "ck-photo-pick"; phPick.onclick = () => { const f = fileIn(); if (f) f.click(); };
      let phMsgHome = null;
      const phTip = mk("p", "ck-intro", "Best: the pick flat on plain paper, photographed from straight above, tip to the right.");
      { const m = document.getElementById("ck-photo-msg"); panels.photo.main.append(phPick, phTip, phHost); phMsgHome = m && m.parentNode; }
      { const fst = olHost && olHost.querySelector("style");   // freehand.js scopes its styles to #ck-ol-wrap: copy them for the host
        if (fst) { const s2 = document.createElement("style"); s2.textContent = ["#ck-photo-host", "#ck-photo-adv"].map(h => fst.textContent.split("#ck-ol-wrap").join(h)).join("\n"); document.head.append(s2); } }
      function placePhoto() {
        if (!phBox || !side) return;
        const inForm = wiz() && !(wrap && wrap.classList.contains("big"));
        if (inForm && phBox.parentNode !== phHost) { phHost.append(phBox); if (ctl) phAdv.append(ctl); }
        else if (!inForm && phBox.parentNode !== side) side.prepend(phBox, ...(ctl ? [ctl] : []));
      }
      if (wrap) new MutationObserver(placePhoto).observe(wrap, { attributes: true, attributeFilter: ["class"] });
      // tracing is only reliable after a tight crop: Crop and turn first, then What's in the photo, then Trace (with a hint until cropped)
      const crop = () => { const s = window.CKFreehand && window.CKFreehand._state && window.CKFreehand._state(); return !!(s && s.ph && s.ph.crop); };
      const cropHint = mk("p", "help", "Crop tight round the pick first (drag the yellow box): an uncropped photo traces as a blob."); cropHint.id = "ck-photo-crop-hint";
      { const secs = phBox ? [...phBox.children].filter(e => e.classList.contains("sec")) : [], tr = document.getElementById("ck-photo-trace");
        if (tr && tr.parentNode && tr.parentNode.parentNode === phBox) tr.parentNode.before(cropHint); }
      if (wrap) wrap.addEventListener("pointerup", () => setTimeout(() => { cropHint.hidden = crop(); }, 0));   // a crop dragged on the canvas
      if (phBox) phBox.addEventListener("click", () => setTimeout(() => { cropHint.hidden = crop(); }, 0));
      const cropFirst = () => { if (wiz() && step === "photo" && imgLoaded() && !crop()) { const b = document.getElementById("ck-photo-crop"); if (b && !b.classList.contains("on")) b.click(); } };
      if (phBox) new MutationObserver(() => { if (imgLoaded() && lastO && lastO.tool === "outline") src = "photo"; sync(); cropFirst(); }).observe(phBox, { attributes: true, attributeFilter: ["hidden"] });

      // editor toolbar: Draw / Select / Move and Undo up front, the rest under "More tools"
      if (wrap) {
        const tb = wrap.querySelector(".tb"), bs = tb ? [...tb.querySelectorAll("button")] : [], f = t => bs.find(b => b.textContent.trim() === t);
        const m = ["Draw", "Select", "Move"].map(f), u = f("Undo"), rd = f("Redo");
        if (tb && m.every(Boolean) && u) {
          const row = mk("div", "tb ck-tb-main"), g1 = mk("div", "grp"), seg = mk("div", "seg tools"), g2 = mk("div", "grp");
          seg.append(...m); g1.append(seg); { const ub = mk("div", "btns"); ub.append(u); if (rd) ub.append(rd); g2.append(ub); } row.append(g1, g2);
          more = mk("details", "ck-more"); more.append(mk("summary", "", "More tools"));
          wrap.insertBefore(row, tb); more.append(tb);
          // under the canvas; the Draw options go in there too, only Close outline stays (and shows while a line is open)
          const dop = wrap.querySelector(".dopts"), rest = mk("div", "dopts"); rest.append(...[...dop.children].slice(1)); more.append(rest); wrap.querySelector(".stage").append(more);
        }
      }

      // Shape step of an own outline: how to begin
      const begin = mk("div", "ck-begin"), bl = mk("button", "", "Start blank"), fp = mk("button", "", "Start from a pick"); bl.type = fp.type = "button"; bl.id = "ck-blank"; fp.id = "ck-frompick";
      bl.onclick = () => { const b = document.getElementById("ck-ol-clear"); if (b) b.click(); };
      fp.onclick = () => { const b = wrap && [...wrap.querySelectorAll("button")].find(x => x.textContent === "From pick settings"); if (b) b.click(); };
      begin.append(bl, fp); { const sl = document.getElementById("ck-ol-slot"); if (sl) sl.prepend(begin); else panels.shape.main.append(begin); }

      // Handle step: the Handle type as picture cards. Your own outline as the handle has no type: only where the pick sits.
      const pics = (cap, id, list, pickIt) => { const box = mk("div", "ck-pics"), g = mk("div", "ck-picg"); box.id = id; g.setAttribute("role", "group"); g.setAttribute("aria-label", cap); box.append(mk("p", "ck-cap", cap), g);
        const m = {}; for (const [v, t, d] of list) { const b = mk("button", "ck-pic"), th = mk("span", "th"); b.type = "button"; b.dataset.v = v; b.append(th, mk("b", "", t), mk("span", "", d)); b.onclick = () => pickIt(v); g.append(b); m[v] = { b, th }; }
        return { box, m, key: "" }; };
      const hPics = pics("Handle type", "ck-handle-cards", KINDS.map(([v, t]) => [v, t.split(",")[0], v.endsWith("-flush") ? "Flush with the bottom" : "Centred"]), setKind);
      const pPics = pics("Pick position", "ck-position-cards", [["0", "Centred", "In the middle of the handle"], ["1", "Flush with the bottom", "One straight edge underneath"]],
        v => { els.flatEdge.checked = v === "1"; touch("flatEdge"); });
      const typeBox = foldBox("type", "Handle type", hPics.box, pPics.box), holeBox = foldBox("holes", "Holes and sizes"), finBox = foldBox("finish", "Corners"), galBox = foldBox("designs", "Ready-made designs"), cutBox = foldBox("stock", "Cut from");
      { const h = panels.handle, f = panels.finish; h.main.before(typeBox.d, holeBox.d); holeBox.main.remove(); holeBox.d.append(h.main, h.ad); f.main.before(finBox.d); finBox.main.remove(); finBox.d.append(f.main, f.ad); }
 rows.handle.classList.add("carded"); rows.flatEdge.classList.add("carded");
      function syncPics(o) {
        const line = g => `<line x1="0" x2="${g.w}" y1="${g.h - 1}" y2="${g.h - 1}" stroke="#ffd479" stroke-width="1.2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`;
        for (const [S, k, on] of [[hPics, "handle", kindOf(o)], [pPics, "flatEdge", o.flatEdge ? "1" : "0"]]) {
          S.box.hidden = rows[k].hidden; if (S.box.hidden) continue;
          const key = JSON.stringify(o); for (const v in S.m) { S.m[v].b.classList.toggle("on", v === on); S.m[v].b.setAttribute("aria-pressed", v === on); }
          if (key === S.key) continue; S.key = key;
          for (const v in S.m) try { const g = CK.build(o.tool, { ...o, ...(k === "flatEdge" ? { flatEdge: v === "1" } : { handle: v.replace("-flush", ""), flatEdge: v.endsWith("-flush") }) }); S.m[v].th.innerHTML = `<svg viewBox="0 0 ${g.w} ${g.h}" preserveAspectRatio="xMidYMid meet">${svgBody(g)}${v === "1" || v.endsWith("-flush") ? line(g) : ""}</svg>`; } catch (e) { S.m[v].th.innerHTML = ""; }
        }
      }

      // Export: Download again, a pass / fail list, Show dimensions and Reset all
      const xb = mk("div", "ck-xbtns"), xbtn = {};
      [["get", "Download or submit"]].forEach(([id, t]) => {
        const a = document.getElementById("ck-" + id); if (!a) return;
        const b = mk("button", "", t); b.type = "button"; b.id = "ck-x-" + id; b.onclick = () => a.click(); xb.append(b); xbtn[id] = b;
      });
      const chk = mk("ul", "ck-check"); chk.id = "ck-check";

      // "?" after each label: the full explanation (tooltip, and shown under the field when pressed)
      for (const [k, l] of Object.entries(labs)) {
        const q = mk("button", "qm", "?"); q.type = "button"; q.title = l.title; q.setAttribute("aria-label", "Explain: " + l.title); l._q = q; l.after(q);
        q.onclick = () => { let x = rows[k].querySelector(".exp"); if (x && !x.hidden) { x.hidden = true; return; }
          if (!x) { x = mk("p", "exp"); rows[k].append(x); } x.textContent = l.title; x.hidden = false; };
      }

      // Shape step: one section open at a time; a closed one shows its sizes. Each has its own Advanced.
      const mm = (...v) => v.map(x => +(+x).toFixed(1)).join(" × ") + " mm", end = (d, t, l) => d === "none" ? "none" : `${d}, ${mm(t, l)}`, optOf = k => { const s = els[k].selectedOptions[0]; return s ? s.textContent.replace(/\s*\([^)]*\)$/, "") : ""; };
      const SECS = { outline: ["Outline", o => `${mm(o.olLen)} long`], tip: ["Tip", o => o.tip === "custom" ? "drawn" : optOf("tip")], shaft: ["Shaft", o => o.tip === "comb" ? `${mm(o.shaftH)} high` : mm(o.shaftL, o.shaftH) + (o.tilt ? `, ${o.tilt}°` : "")],
        bar: ["Bar", o => mm(o.length, o.shaftW)], left: ["Left end", o => end(o.dirA, o.tipA, o.linA)], right: ["Right end", o => end(o.dirB, o.tipB, o.linB)], ends: ["Tip style", () => optOf("tipStyle")] };
      const SEC_G = { Outline: "outline", Tip: "tip", Shaft: "shaft", Bar: "bar" }, SEC_K = { dirA: "left", tipA: "left", linA: "left", dirB: "right", tipB: "right", linB: "right", tipStyle: "ends", stepW: "ends" }, S = {};
      for (const id in SECS) { const d = mk("details", "ck-sec"), s = mk("summary", ""), v = mk("span", "v"), main = mk("div", "ck-main"), ad = mk("details", "ck-advd"), ab = mk("div", "ck-advb");
        d.dataset.sec = id; s.append(mk("b", "", SECS[id][0]), v); ad.append(mk("summary", "", "Advanced"), ab); d.append(s, main, ad); S[id] = { d, s, v, main, ad, ab };
        s.addEventListener("click", e => { e.preventDefault(); const was = d.open; for (const x of Object.values(S)) x.d.open = false; d.open = !was; const l = lastO; if (l) syncStage(l, lastG); if (l && d.open && tipDrawn(l)) drawCanvas(l); if (d.open && s.getBoundingClientRect().top < 60) d.scrollIntoView({ block: "center" }); }); }
      function syncSecs(o) {
        const vis = []; for (const id in S) { const x = S[id]; x.ad.hidden = !x.ab.querySelector(".f:not([hidden])"); x.d.hidden = x.ad.hidden && !x.main.querySelector(".f:not([hidden])"); if (!x.d.hidden) { vis.push(id); x.v.textContent = SECS[id][1](o); } }
        if (!vis.length) return;
        const key = vis.join(); if (key !== syncSecs.key && !vis.some(id => S[id].d.open)) S[vis[0]].d.open = true;
        if (key !== syncSecs.key && vis.filter(id => S[id].d.open).length > 1) vis.forEach((id, i) => { S[id].d.open = !i; });
        syncSecs.key = key;
      }
      // "Draw my own": the whole pick stays at the top (tap a part), the part you are on large below it. Tip and Shaft are sections of the
      // Shape step, Handle is its own step, so the parts and the steps are the same thing.
      const stage = mk("div", ""), strip2 = mk("div", "ck-whole"), partS = mk("div", "ck-seg ck-parts"), partB = {}, facts = mk("p", "ck-facts"), ownWarn = mk("p", "ck-ownwarn"), outB = mk("button", "ck-outbtn", "Edit the whole outline"); stage.id = "ck-own"; stage.hidden = true;
      const part = () => step === "handle" ? "handle" : step === "shape" ? (S.shaft.d.open ? "shaft" : S.tip.d.open ? "tip" : "") : "";   // folded: its drawing goes too
      const openPart = id => { if (id === "handle") { typeBox.d.open = true; go("handle", true); return; } for (const x of Object.values(S)) x.d.open = false; S[id].d.open = true; go("shape", true); };
      partS.setAttribute("role", "group"); partS.setAttribute("aria-label", "Part of the pick");
      for (const [id, t] of [["handle", "Handle"], ["shaft", "Shaft"], ["tip", "Tip"]]) { const b = mk("button", "", t); b.type = "button"; b.id = "ck-part-" + id; b.onclick = () => openPart(id); partS.append(b); partB[id] = b; }
      strip2.onclick = e => { const v = strip2.querySelector("svg"), z = zones(lastG); if (!v || !z) return; const b = v.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * lastG.w; openPart(x < z[0] ? "handle" : x < z[1] ? "shaft" : "tip"); };
      const zones = gg => { if (!gg || !gg.cuts) return null; const t = (gg.marks || []).find(m => m[0] === "tip"); return [gg.cuts[0], t ? t[1] : gg.cuts[1]]; };
      outB.type = "button"; outB.id = "ck-edit-outline"; outB.title = "For shapes the parts cannot make: change the finished outline freely";
      outB.onclick = () => { try { sessionStorage.setItem("ck-parts", query()); } catch (e) { /* private window */ } const holes = read().handle !== "xacto" && read().holes; src = "draw"; setVal("olHoles", holes); setVal("olMix", "whole"); setVal("olSmooth", 0); setVal("olCap", true); setVal("tool", "outline"); touch("tool"); fp.click(); go("shape", true); };
      stage.append(partS, facts, ownWarn, outB); view.closest(".ck-pin").after(stage); view.before(strip2);   // the whole pick is in the part of the page that stays at the top
      function syncStage(o, gg) {
        const p = part(), tipOn = o.tip === "custom" && p === "tip", hOn = o.handle === "drawn" && p === "handle" && typeBox.d.open, on = wiz() && o.tool === "pick" && !!gg && ((o.tip === "custom" && ["shape", "handle", "finish"].includes(step)) || hOn);
        const home = wiz() && o.tool === "pick" ? stage : wiz() ? S.tip.main : null;   // your own outline as the handle: the tip canvas stays with its fields
        if (home && rows.draw.parentNode !== home) home === stage ? facts.before(rows.draw) : home.prepend(rows.draw);
        if (wiz() && hRow.parentNode !== stage) facts.before(hRow);
        if (wiz()) rows.draw.hidden = home === stage ? !tipOn : !tipDrawn(o);
        if (wiz() && !hOn) hRow.hidden = true;
        const was = stage.hidden; stage.hidden = !on; outer.classList.toggle("own", on); outer.classList.toggle("owncanvas", on && (tipOn || hOn)); if (!on) return;
        const z = zones(gg), hi = p === "handle" ? [0, z[0]] : p === "shaft" ? z : p === "tip" ? [z[1], gg.w] : null;
        strip2.innerHTML = `<svg viewBox="0 0 ${gg.w} ${gg.h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${hi ? `<rect x="${hi[0]}" y="0" width="${hi[1] - hi[0]}" height="${gg.h}" fill="#8fd3ff" opacity=".22"/>` : ""}${svgBody(gg)}</svg>`;
        for (const id in partB) { partB[id].classList.toggle("on", id === p); partB[id].setAttribute("aria-pressed", id === p); }
        ownWarn.textContent = warnEl.textContent;   // on a phone it shows here, under the drawing: above it, a warning would push the canvas away from the finger
        const t = CK.thinnest(gg); facts.innerHTML = ""; if (t) facts.append(mk("span", t.t < CK.THIN ? "no" : "", `Thinnest part ${t.t.toFixed(2)} mm`));
        if (tipOn && (was || rows.draw._w !== rows.draw.clientWidth)) { rows.draw._w = rows.draw.clientWidth; drawCanvas(o); } if (hOn) { hRow.hidden = false; if (!hPen) drawHandle(o); }
      }
      S.tip.main.prepend(sizeBox);
      let wasW = null;
      function place() {
        const w = wiz();
        if (w) panels.shape.main.append(...Object.values(S).map(x => x.d)); else for (const x of Object.values(S)) x.d.remove();
        for (const [k, fl] of Object.entries(F)) {
          if (k === "olEdit") continue;
          if (w) { const st = STEP_K[k] || STEP_G[fl.grp] || "shape", P = st === "shape" ? S[SEC_K[k] || SEC_G[fl.grp]] || panels.shape : panels[st]; (k !== "tool" && (fl.simple || fl.bar || MAIN.has(k)) ? P.main : P.ab).append(rows[k]); }
          else if (!fl.bar) sets[fl.grp]._b.append(rows[k]);
        }
        if (w) S.tip.main.prepend(sizeBox, rows.tip, rows.tipDraw); else { rows.draw.hidden = false; sets.Handle._b.prepend(hRow); sets.Tip._b.append(sizeBox); }
        if (w) { panels.start.main.append(cards, sRow, galBox.d, cutBox.d); galBox.main.append(gal, galAll); cutBox.main.append(rows.stock, rows.stockH); sRow.classList.add("carded"); rows.tool.classList.add("carded"); rows.tipDraw.classList.add("carded"); panels.export.main.append(chk, xb, aRow); }
        else { bar.append(rows.tool, sRow, rows.stock, rows.stockH, aRow); root.append(xb); }   // phone: Download sits under the sections, the preview stays small at the top
        if (!w && wasW !== w) fold(barD); wasW = w;
        if (more) more.open = !w; { const a = document.getElementById("ck-photo-adjust"); if (a) a.open = !w; }
        root.classList.toggle("ck-wiz", w); outer.classList.toggle("ck-wiz", w);
        placePhoto();
      }
      function go(id, user) {
        if (!panels[id]) return; step = id; if (!["start", "shape"].includes(id)) wholeView(); sync(); if (lastO && tipDrawn(lastO)) drawCanvas(lastO); cropFirst();   // the canvas has no size while its step is hidden
        if (!user || !wiz()) return;
        panels[step].sec.querySelector("h2").focus({ preventScroll: true });
        const r = strip.getBoundingClientRect(), hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hdr")) || 0;
        const off = hdr + 8;
        if (r.top < off || r.top > innerHeight * 0.6) scrollBy({ top: r.top - off });
      }
      window.ckStep = id => go(id, false);
      function sync(o = lastO, gg = lastG) {
        if (!o) return; lastO = o; lastG = gg;
        const w = wiz(), a = avail(o);
        if (!a.includes(step)) { let i = ORDER.indexOf(step); while (i > 0 && !a.includes(ORDER[i])) i--; step = ORDER[i]; }
        outer.dataset.step = w ? step : "all"; outer.classList.toggle("noimg", !imgLoaded()); outer.classList.toggle("tipdraw", o.tool === "pick" && o.tip === "custom");
        let n = 0;
        for (const id of ORDER) {
          const on = a.includes(id), P = panels[id];
          sbtn[id].hidden = !on; sbtn[id].firstChild.textContent = on ? ++n : "";
          sbtn[id].classList.toggle("on", id === step); if (id === step) sbtn[id].setAttribute("aria-current", "step"); else sbtn[id].removeAttribute("aria-current");
          P.sec.hidden = id !== step; P.intro.textContent = INTRO[id](o); P.ad.hidden = !P.ab.querySelector(".f:not([hidden])") && !(id === "photo" && imgLoaded());
        }
        const k = a.indexOf(step); back.disabled = k <= 0; next.hidden = k >= a.length - 1; if (k < a.length - 1) next.textContent = step === "photo" && pend().photo ? "Trace image" : `Next: ${TITLE[a[k + 1]]}`;
        for (const id of a) { const h = panels[id].sec.querySelector("h2"); h.textContent = TITLE[id] + " "; h.append(mk("small", "", `step ${a.indexOf(id) + 1} of ${a.length}`)); h.tabIndex = -1; }
        begin.hidden = o.tool !== "outline" || (w && step !== "shape"); if (w && step === "handle") syncPics(o);
        tipBtn.hidden = o.tip === "custom"; backBtn.hidden = !w || o.tool !== "pick" || !mine || (o.tip === "custom" && (tipUndo.length > 0 || tipState() === mine));
        if (w) { const m = lineDrawn(o); if (m !== (rows.tipW.parentNode === S.tip.main)) m ? rows.tipDraw.before(rows.tipW) : S.tip.ab.prepend(rows.tipW); syncSecs(o); }
        syncStage(o, gg);
        // slider ranges
        for (const k in SOFT) { const r = rngs[k]; if (document.activeElement === r && w && r.matches(":focus")) continue; const fl = F[k], v = clampNum(fl, els[k].value), a = w ? Math.min(SOFT[k][0], v) : fl.min, b = w ? Math.max(SOFT[k][1], v) : fl.max; if (+r.min !== a || +r.max !== b) { r.min = a; r.max = b; r.value = v; } }
        // tools that need something to work on
        if (wrap && o.tool === "outline") { const e = window.CKFreehand.isEmpty() && !pend().open; bl.hidden = e; for (const b of wrap.querySelectorAll(".seg.tools button")) if (b.textContent !== "Draw") b.hidden = e; const m = wrap.querySelector(".ck-more"); if (m) m.hidden = w && e && !imgLoaded(); }
        for (const [id, b] of Object.entries(card)) { const mine = o.tool === "pick" && o.tip === "custom", on = id === "tip" ? mine || (o.tool === "outline" && src !== "photo") : id === "pick" ? o.tool === "pick" && !mine : id === o.tool || (o.tool === "outline" && id === src); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }
        fillGal(o.tool); gal.hidden = galBox.d.hidden = o.tool === "outline"; typeBox.d.hidden = hPics.box.hidden && pPics.box.hidden; { const on = hPics.m[kindOf(o)]; typeBox.v.textContent = !hPics.box.hidden && on ? on.b.querySelector("b").textContent : ""; const st = els.stock.selectedOptions[0]; cutBox.v.textContent = st ? st.textContent.split(",")[0] : ""; }
        for (const [b, q] of [[holeBox, panels.handle], [finBox, panels.finish]]) b.d.hidden = q.ad.hidden && !q.main.querySelector(".f:not([hidden])"); galAll.hidden = gal.hidden || gal.classList.contains("all") || gal.children.length <= 12; galAll.textContent = `Show all ${gal.children.length} designs`;
        for (const b of gal.children) { const on = b.dataset.id === start.value; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }
        const slot = document.getElementById("ck-ol-slot");
        if (slot) slot.hidden = o.tool !== "outline" || (w && !["photo", "shape", "handle"].includes(step));
        { const m = document.getElementById("ck-photo-msg"), home = imgLoaded() ? phMsgHome : panels.photo.main; if (m && home && m.parentNode !== home) { if (imgLoaded()) document.getElementById("ck-photo-adjust").before(m); else phTip.after(m); } }   // a photo that will not open is explained next to its button
        phPick.textContent = imgLoaded() ? "Choose another photo…" : "Choose a photo…"; phTip.hidden = imgLoaded(); cropHint.hidden = crop();
        for (const l of Object.values(labs)) if (l._q) l._q.hidden = !l.dataset.more;
        // the pass / fail list
        const items = [], pe = pend(), sheet = o.stock === "blade" ? " Cutting from sheet? Set it in Start." : "";
        if (pe.open) items.push([false, "Your line is not closed, so it is not in this file.", "Close outline", () => window.CKFreehand.closeOpen()]);
        if (pe.photo) items.push([false, "Your photo is not traced yet, so it is not in this file.", "Back to Photo", () => go("photo", true)]);
        if (pe.open || pe.photo) { /* the outline on file is not what was drawn: no other checks */ }
        else if (!gg) items.push([false, "No outline yet: draw one or trace a photo"]);
        else {
          const wv = CK.validate(gg), stockName = o.stock === "sheet" ? `your ${(+o.stockH).toFixed(1)} mm stock` : "a 12.7 mm hacksaw blade";
          items.push(o.stock === "none" ? [true, "No size limit set"] : gg.fitsStock ? [true, `Fits ${stockName}`] : [false, `${(gg.height - gg.stockLimit).toFixed(1)} mm too tall for ${stockName}.` + (pe.traced ? " Is the photo tilted? Use Straighten in Photo." : sheet), o.tool === "pick" ? "Make it fit" : "", () => fitBtn.click()]);
          if (pe.guess) items.push([null, `Size not set: ${gg.length.toFixed(1)} mm is a guess. Measure your part and type its length in Photo.`]);
          { const x = wv.some(x => /crosses itself/.test(x)); items.push([!x, x ? "The outline crosses itself or runs back over itself. Fix it in Shape." : "Outline closed, does not cross itself"]); }
          if (gg.circles.length || wv.some(x => /^Holes? /.test(x))) { const x = wv.filter(x => /^Holes? /.test(x)); items.push([!x.length, x.length ? x.join(". ") : "Holes inside, 1.2 mm of metal round them"]); }
          wv.filter(x => !/crosses itself|^Holes? /.test(x)).forEach(x => items.push([null, x]));
        }
        chk.innerHTML = "";
        items.sort((p, q) => (p[0] === true) - (q[0] === true));   // what needs attention first
        for (const [ok, t, act, fn] of items) { const li = mk("li", ok === true ? "ok" : ok === false ? "no" : "nb"); li.append(mk("b", "", ok === true ? "✓" : ok === false ? "✗" : "!"), mk("span", "", (ok === false ? "Needs attention: " : "") + t)); if (act) { const b = mk("button", "", act); b.type = "button"; b.onclick = fn; li.append(b); } chk.append(li); }
        for (const b of [...Object.values(xbtn), navGet]) b.disabled = !gg || held; navGet.hidden = !["shape", "handle", "finish"].includes(step);
      }
      let rz = 0, rw = view.clientWidth; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (view.clientWidth !== rw) { rw = view.clientWidth; draw(); } }, 150); });
      window.ckShown = () => { rw = view.clientWidth; draw(); };   // the page calls this when the tab opens (sizes are zero while hidden)
      draw.wiz = sync;
      try { advBox.checked = localStorage.getItem("ck-all") === "1"; } catch (e) { /* private window */ }
      advBox.addEventListener("change", () => { try { localStorage.setItem("ck-all", advBox.checked ? "1" : "0"); } catch (e) { /* ignore */ } place(); draw(); });
      place();
    }
    booted = true; draw();
    const fromHash = () => { if (!location.hash.startsWith("#custom?")) return; const q = location.hash.slice(location.hash.indexOf("?") + 1); if (q !== saved) window.ckLoad(q); };
    fromHash();
    addEventListener("hashchange", fromHash);
  }
}
