/* One Download button per design: a pop-up picks the version (with / without holes ...) and the file type, or all of them as a ZIP.
   openDownload({ title, sets: [[label, [{ t, d, href | run }]]], all: { d, name, files() }, head, more: [{ t, d, run }] }) - used by the library cards and the customiser. */
(() => {
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const about = { SVG: "Laser cutting and drawing programs", DXF: "CAD, CAM and laser software", PDF: "Print at 100 % and cut out by hand", STL: "3D printing" };
  const slug = s => s.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "lockpick-template";

  // a plain ZIP (stored, not compressed): files = [[name, Uint8Array]]
  let table = null;
  function crc(b) {
    if (!table) table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    const enc = new TextEncoder(), out = [], dir = [], now = new Date(), used = new Set(); let at = 0, dirLen = 0;
    const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
    for (const [n0, data] of files) {
      let n = n0; for (let i = 2; used.has(n); i++) n = n0.replace(/(\.[^.]*)?$/, `-${i}$1`); used.add(n);
      const name = enc.encode(n), head = (sig, size) => { const v = new DataView(new ArrayBuffer(size)); v.setUint32(0, sig, true); return v; };
      const put = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true); v.setUint32(o + 10, crc(data), true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, name.length, true); };
      const l = head(0x04034b50, 30); put(l, 4); const d = head(0x02014b50, 46); d.setUint16(4, 20, true); put(d, 6); d.setUint32(42, at, true);
      out.push(l.buffer, name, data); at += 30 + name.length + data.length; dir.push(d.buffer, name); dirLen += 46 + name.length;
    }
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, used.size, true); e.setUint16(10, used.size, true); e.setUint32(12, dirLen, true); e.setUint32(16, at, true);
    return new Blob([...out, ...dir, e.buffer], { type: "application/zip" });
  }
  const click = (href, name) => { const a = mk("a"); a.href = href; a.download = name || ""; document.body.append(a); a.click(); a.remove(); };
  const save = (blob, name) => { const u = URL.createObjectURL(blob); click(u, name); setTimeout(() => URL.revokeObjectURL(u), 10000); };

  const dlg = mk("dialog", ""), bar = mk("div", "bar"), h = mk("h3", ""), x = mk("button", "x", "Close"), sub = mk("p", "get-n"), vers = mk("div", "get-v"), list = mk("div", "get-l"), say = mk("p", "get-s");
  dlg.id = "get"; h.id = "get-t"; h.textContent = "Download"; dlg.setAttribute("aria-labelledby", "get-t"); x.type = "button"; x.onclick = () => dlg.close(); say.setAttribute("role", "status");
  vers.setAttribute("role", "group"); vers.setAttribute("aria-label", "Version"); bar.append(h, x); dlg.append(bar, sub, vers, list, say); document.body.append(dlg);
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };

  window.openDownload = o => {
    h.textContent = o.head || "Download"; sub.textContent = o.title; say.textContent = ""; vers.hidden = o.sets.length < 2; vers.replaceChildren();
    const row = (t, d, a) => { a.className = "get-f"; a.append(mk("b", "", t), mk("span", "", d || about[t] || "")); return a; };
    const show = i => {
      [...vers.children].forEach((b, j) => { b.classList.toggle("on", i === j); b.setAttribute("aria-pressed", i === j); });
      const [lab, files] = o.sets[i];
      list.replaceChildren(...files.map(f => {
        const a = row(f.t, f.d, mk(f.href ? "a" : "button")); a.dataset.f = f.t; a.setAttribute("aria-label", `${f.t}: ${o.title}${lab ? ", " + lab.toLowerCase() : ""}`);
        if (f.href) { a.href = f.href; a.download = ""; a.addEventListener("click", () => setTimeout(() => dlg.close(), 0)); } else { a.type = "button"; a.onclick = () => { dlg.close(); f.run(); }; }
        return a; }));
      const extra = (o.more || []).map(f => { const a = row(f.t, f.d, mk("button")); a.type = "button"; a.dataset.f = f.t; a.classList.add("more"); a.onclick = () => { dlg.close(); f.run(); }; return a; });
      if (o.all) {
        const a = row("All files", o.all.d, mk("button")); a.type = "button"; a.dataset.f = "all"; list.append(a);
        a.onclick = async () => { a.disabled = true; say.textContent = "Preparing the ZIP…";
          try { save(zip(await o.all.files()), slug(o.all.name) + ".zip"); say.textContent = ""; dlg.close(); }
          catch (e) {   // opened from a folder on disk, or offline: the page may not read the files, so save them one by one
            const hs = o.sets.flatMap(s => s[1]).filter(f => f.href);
            if (location.protocol !== "file:" || !hs.length) { say.textContent = "The files could not be loaded. Check your connection and try again."; a.disabled = false; return; }
            say.textContent = "Saving the files one by one. Allow multiple downloads if the browser asks."; for (const f of hs) { click(f.href); await new Promise(r => setTimeout(r, 350)); } a.disabled = false; } };
      }
      list.append(...extra);
    };
    o.sets.forEach(([lab], i) => { const b = mk("button", "", lab); b.type = "button"; b.onclick = () => show(i); vers.append(b); });
    show(0); if (!dlg.open) dlg.showModal(); list.firstChild.focus({ preventScroll: true });
  };

  // library cards: the files are listed, hidden, in the card (also in the enlarged picture's dialog)
  document.addEventListener("click", e => {
    const b = e.target.closest("button.get"); if (!b) return;
    const sets = [...b.parentNode.querySelectorAll(".files .dl")].map(d => [(d.querySelector(".rl") || { textContent: "" }).textContent, [...d.querySelectorAll("a")].map(a => ({ t: a.textContent, href: a.getAttribute("href") }))]);
    const hs = sets.flatMap(s => s[1].map(f => f.href));
    window.openDownload({ title: b.dataset.name, sets, all: { d: `ZIP with ${hs.length} files${sets.length > 1 ? ", every version" : ""}`, name: b.dataset.name,
      files: () => Promise.all(hs.map(async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return [decodeURIComponent(u.split("/").pop()), new Uint8Array(await r.arrayBuffer())]; })) } });
  });
})();
