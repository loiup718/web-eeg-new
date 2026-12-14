/* compare.js — perbandingan sinyal sebelum vs sesudah untuk setiap langkah preprocessing (Tahap 2).
   Data: data/anak/<sid>_sinyal.json berisi sinyal PENUH tiga rekaman (rest, VID, TASK), 12 kanal standar, 125 Hz.
   Tiap larik disimpan sebagai int16 -> selisih antarsampel -> byte dipisah -> zlib -> base64. */
(function (G) {
  "use strict";
  const {$, fmt, clamp, alpha, C, KC, setupCanvas, Chart, FONT} = UI;
  const A = App, S = A.S;
  const FS = 125;
  const REC = {rest: ["EO", "EC"], VID: ["VID"], TASK: ["TASK"]};
  const REC_LAB = {rest: "Istirahat (mata buka/tutup)", VID: "Video", TASK: "Tugas kognitif"};
  const REC_FILE = {rest: "RestingState", VID: "DespicableMe", TASK: "contrastChangeDetection_run-1"};
  const REC_SHORT = {rest: "istirahat", VID: "video", TASK: "tugas"};

  /* ---------- dekode ---------- */
  function bytes(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function b64(s, sc) { const a = new Int16Array(bytes(s).buffer), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / sc; return o; }
  async function inflate(s) {
    if (typeof DecompressionStream === "undefined") throw new Error("browser ini belum bisa membuka data sinyal (butuh Chrome, Edge, Firefox, atau Safari versi baru)");
    const buf = await new Response(new Blob([bytes(s)]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
    return new Uint8Array(buf);
  }
  async function dec(o) {
    const u = await inflate(o.z), N = u.length / 2, c = o.c, n = N / c, out = new Float32Array(N);
    for (let r = 0; r < c; r++) { let acc = 0; for (let t = 0; t < n; t++) { const i = r * n + t; const v = ((u[i] | (u[N + i] << 8)) << 16) >> 16; acc = ((acc + v) << 16) >> 16; out[i] = acc / o.s; } }
    return {c, n, a: out};
  }
  async function prep(sg, rec) {
    sg._p = sg._p || {};
    if (sg._p[rec]) return sg._p[rec];
    const r = sg.rec[rec], n = r.n;
    const [raw, filt, avg, clean, hf, bad, itp] = await Promise.all([dec(r.raw), dec(r.filt), dec(r.avg), dec(r.clean), dec(r.hf), dec(r.bad.sig), r.interp ? dec(r.interp) : null]);
    const interp = filt.a.slice();
    if (itp) r.bad12.forEach((k, j) => interp.set(itp.a.subarray(j * n, (j + 1) * n), k * n));
    const reref = new Float32Array(12 * n);
    for (let k = 0; k < 12; k++) for (let t = 0; t < n; t++) reref[k * n + t] = interp[k * n + t] - avg.a[t];
    return (sg._p[rec] = {rec, dur: r.dur, t0: r.t0, n, nraw: r.nraw, raw: raw.a, bad12: r.bad12,
      st: {filt: filt.a, interp, reref, clean: clean.a}, hf: hf.a, nhf: hf.n,
      spec: {n: r.spec.n, df: r.spec.df, raw: b64(r.spec.raw, 3000), filt: b64(r.spec.filt, 3000)},
      bad: {...r.bad, before: bad.a.subarray(0, n), after: bad.a.subarray(n, 2 * n), nbsig: bad.a.subarray(2 * n, 3 * n)}, rs: r.rs});
  }
  function roiOf(arr, n, idx) { const y = new Float32Array(n); for (const i of idx) for (let t = 0; t < n; t++) y[t] += arr[i * n + t] / idx.length; return y; }
  // rentang sumbu-y dari persentil 0,3–99,7 % (opsional hanya bagian [a, b) tiap larik)
  function robust(ys, win) {
    const all = []; ys.forEach((y, j) => { const [a, b] = win && win[j] ? win[j] : [0, y.length], st = Math.max(1, Math.floor((b - a) / 20000)); for (let i = Math.max(0, a); i < Math.min(y.length, b); i += st) all.push(y[i]); });
    all.sort((a, b) => a - b); const lo = all[Math.floor(.003 * all.length)], hi = all[Math.ceil(.997 * all.length) - 1];
    if (!(hi > lo)) return [-1, 1];
    if (lo < 0 && hi > 0 && Math.min(-lo, hi) > .3 * Math.max(-lo, hi)) { const m = Math.max(-lo, hi) * 1.15; return [-m, m]; }
    const pad = (hi - lo) * .12; return [lo - pad, hi + pad];
  }
  // min/maks per kelompok sampel supaya rekaman panjang tetap ringan digambar
  function envelope(xs, ys, maxPts) {
    if (ys.length <= maxPts) return [xs, ys];
    const st = Math.ceil(ys.length / (maxPts / 2)), X = [], Y = [];
    for (let i = 0; i < ys.length; i += st) { let lo = Infinity, hi = -Infinity, gap = false;
      for (let j = i; j < Math.min(ys.length, i + st); j++) { const v = ys[j]; if (v === null) { gap = true; continue; } if (v < lo) lo = v; if (v > hi) hi = v; }
      if (gap && lo === Infinity) { X.push(xs[i]); Y.push(null); continue; }
      X.push(xs[i], xs[i]); Y.push(lo, hi); if (gap) { X.push(xs[i]); Y.push(null); } }
    return [X, Y];
  }

  /* ---------- info waktu per rekaman ---------- */
  function recInfo(K, rec) {
    const f = K.d.files[rec], blocks = [];
    Object.entries(f.segs).forEach(([k, ss]) => ss.forEach(([a, b]) => blocks.push([a, b, k])));
    blocks.sort((x, y) => x[0] - y[0]);
    const instr = rec === "rest" ? f.events.filter(e => e[1].startsWith("instructed")).map(e => [e[0], e[1].includes("Open") ? "EO" : "EC"]) : [];
    const marks = rec === "rest" ? instr.map(x => x[0]) : blocks.flatMap(([a, b]) => [a, b]);
    const condAt = t => { for (const [a, b, k] of blocks) if (t >= a && t < b) return k; return null; };
    const transAt = t => instr.some(([ti]) => t >= ti && t < ti + 1);
    return {f, blocks, instr, marks, condAt, transAt};
  }
  const legendRow = items => `<div class="legend">${items.map(([c, l, ln]) => `<span><i class="${ln ? "ln" : ""}" style="background:${c}"></i>${l}</span>`).join("")}</div>`;

  /* ---------- komponen utama ---------- */
  // cfg: {title, dom:[T0,T1], zoom, focus, same, traces:[{label, small, color, titleColor, sig, st0, colorAt, faint:[{sig,color}], shade, over, h, y}], extraTop, extraBottom, onDraw, note}
  function view(V, L, D, RI, cfg) {
    const el = document.createElement("div"); el.className = "viz cmp"; V.appendChild(el);
    const [T0, T1] = cfg.dom || [D.t0, D.t0 + D.n / FS], dur = T1 - T0;
    const zooms = [[5, "5 s"], [10, "10 s"], [30, "30 s"], [60, "1 menit"], [dur, `semua (${fmt(dur, 0)} s)`]].filter(([z], i, arr) => z <= dur || i === arr.length - 1);
    let span = Math.min(cfg.zoom || 10, dur);
    el.innerHTML = `<div class="vh"><h4>${cfg.title}</h4></div>
      <div data-ov></div>
      <div class="bar"><button class="btn play sm" data-pp>⏸ Jeda</button><span class="lab" style="font-size:12.5px;color:${C.mut};font-weight:600">Lebar tampilan</span>
        <select class="sel" data-z>${zooms.map(([z, l]) => `<option value="${z}" ${Math.abs(z - span) < 1e-6 ? "selected" : ""}>${l}</option>`).join("")}</select>
        <span class="note" data-rng style="margin:0"></span></div>
      <div data-top></div>
      ${cfg.traces.map((tr, i) => `<div class="tr" style="color:${tr.titleColor || tr.color}">${tr.label}${tr.small ? `<small>${tr.small}</small>` : ""}</div><div class="frame"><canvas data-c="${i}"></canvas></div>`).join("")}
      <input type="range" data-s min="0" max="${Math.max(0, dur - span)}" step="0.1" value="0" style="margin-top:10px">
      <div class="note" data-hint style="margin-top:2px"></div>
      <div data-bot></div>${cfg.note ? `<div class="note">${cfg.note}</div>` : ""}`;
    let v0 = cfg.focus !== undefined ? clamp(cfg.focus - T0 - span / 2, 0, Math.max(0, dur - span)) : 0, p = v0, playing = true, last = performance.now();
    const spanWin = (st0, len) => { const a = Math.round((D.t0 - st0) * FS); return [a, a + len]; };
    const yr = cfg.same ? robust(cfg.traces.map(t => t.sig), cfg.traces.map(t => spanWin(t.st0 ?? D.t0, D.n))) : null;
    const charts = cfg.traces.map((tr, i) => new Chart($(`[data-c="${i}"]`, el), {height: tr.h || 160, x: [T0, T0 + span], y: tr.y || yr || robust([tr.sig, ...(tr.faint || []).map(f => f.sig)], [spanWin(tr.st0 ?? D.t0, D.n), ...(tr.faint || []).map(() => spanWin(tr.st0 ?? D.t0, D.n))]), ylabel: "µV", nx: 6, xfmt: v => fmt(v, span < 8 ? 1 : 0) + " s", margin: {l: 46, b: 26, t: 8}}));
    const api = {get v0() { return v0; }, get span() { return span; }, get p() { return p; }, T0, dur, redraw: () => draw(),
      setV0: v => { v0 = clamp(v, 0, Math.max(0, dur - span)); $("[data-s]", el).value = v0; p = v0; draw(); }};
    overview($("[data-ov]", el), D, RI, api);
    cfg.extraTop && cfg.extraTop($("[data-top]", el), api);
    cfg.extraBottom && cfg.extraBottom($("[data-bot]", el), api);
    const lineSeg = (ch, y, st0, col, colorAt, width, alp) => {
      const a = T0 + v0, b = a + span, i0 = Math.max(0, Math.floor((a - st0) * FS) - 1), i1 = Math.min(y.length - 1, Math.ceil((b - st0) * FS) + 1);
      if (i1 <= i0) return;
      const px = Math.max(50, ch.w - ch.m.l - ch.m.r), step = Math.max(1, Math.floor((i1 - i0) / (px * 1.2)));
      ch.clip(ctx => { ctx.lineWidth = width || 1.3; ctx.lineJoin = "round"; ctx.globalAlpha = alp ?? 1; let cur = null;
        for (let i = i0; i <= i1; i += step) { const t = st0 + i / FS, c = colorAt ? colorAt(t) : col, x = ch.X(t);
          let lo = y[i], hi = lo; if (step > 1) for (let j = i + 1; j < Math.min(i + step, i1 + 1); j++) { const v = y[j]; if (v < lo) lo = v; else if (v > hi) hi = v; }
          if (c !== cur) { if (cur) ctx.stroke(); cur = c; if (c) { ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(x, ch.Y(lo)); if (step > 1) ctx.lineTo(x, ch.Y(hi)); } continue; }
          if (c) { ctx.lineTo(x, ch.Y(lo)); if (step > 1) ctx.lineTo(x, ch.Y(hi)); } }
        if (cur) ctx.stroke(); ctx.globalAlpha = 1; });
    };
    function draw() {
      const a = T0 + v0, b = a + span;
      charts.forEach((ch, i) => { const tr = cfg.traces[i], st0 = tr.st0 ?? D.t0; ch.x = [a, b]; ch.frame();
        tr.shade && tr.shade(ch, a, b);
        ch.hline(0, {color: C.line, dash: [3, 3]});
        (tr.faint || []).forEach(f => lineSeg(ch, f.sig, st0, f.color, null, 1, .55));
        lineSeg(ch, tr.sig, st0, tr.color, tr.colorAt, tr.width || 1.4);
        tr.over && tr.over(ch, a, b);
        const tp = T0 + p, k = Math.round((tp - st0) * FS);
        if (p >= v0 && p <= v0 + span) { ch.vline(tp, {color: C.red, width: 1.6}); if (k >= 0 && k < tr.sig.length && (!tr.colorAt || tr.colorAt(tp))) ch.dots([tp], [clamp(tr.sig[k], ch.y[0], ch.y[1])], {color: C.red, r: 4}); } });
      $("[data-rng]", el).textContent = `tampil ${fmt(a, 1)}–${fmt(b, 1)} s dari ${fmt(T0, 0)}–${fmt(T1, 0)} s`;
      api._ov && api._ov();
      cfg.onDraw && cfg.onDraw(api);
    }
    const tick = now => { if (!L.alive()) return; const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (playing) { p += dt * Math.max(1, span / 10); if (p > v0 + span) { if (v0 + span >= dur - .01) { v0 = 0; p = 0; } else { v0 = Math.min(dur - span, v0 + span); p = v0; } $("[data-s]", el).value = v0; } draw(); }
      requestAnimationFrame(tick); };
    $("[data-pp]", el).onclick = () => { playing = !playing; $("[data-pp]", el).textContent = playing ? "⏸ Jeda" : "▶ Putar"; last = performance.now(); };
    const sync = () => { const s = $("[data-s]", el), mx = Math.max(0, dur - span), on = mx > 0.05;
      s.max = mx; s.value = v0; s.disabled = !on; s.style.opacity = on ? 1 : .45; s.style.cursor = on ? "pointer" : "not-allowed";
      $("[data-hint]", el).textContent = on ? "Geser: tarik penggeser ini, seret grafik ke kiri/kanan, Shift + roda mouse di atas grafik, atau klik bar rekaman di atas."
        : "Seluruh rekaman sedang tampil, jadi tidak ada yang bisa digeser. Pilih \"Lebar tampilan\" yang lebih kecil (misalnya 10 s atau 30 s) untuk menggeser."; };
    const geser = v => { v0 = clamp(v, 0, Math.max(0, dur - span)); p = v0; $("[data-s]", el).value = v0; draw(); };
    $("[data-z]", el).onchange = e => { span = Math.min(+e.target.value, dur); v0 = clamp(v0, 0, Math.max(0, dur - span)); p = clamp(p, v0, v0 + span); sync(); draw(); };
    $("[data-s]", el).oninput = e => geser(+e.target.value);
    // seret grafik untuk menggeser waktu; roda mouse horizontal (atau Shift + roda) juga menggeser
    el.querySelectorAll("[data-c]").forEach(cv => {
      cv.style.touchAction = "pan-y"; cv.style.cursor = "grab"; let drag = null;
      cv.addEventListener("pointerdown", e => { if (dur - span <= 0.05) return; drag = {x: e.clientX, v: v0, w: cv.getBoundingClientRect().width}; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; });
      cv.addEventListener("pointermove", e => { if (!drag) return; geser(drag.v - (e.clientX - drag.x) / Math.max(50, drag.w - 60) * span); });
      const lepas = () => { drag = null; cv.style.cursor = "grab"; };
      cv.addEventListener("pointerup", lepas); cv.addEventListener("pointercancel", lepas);
      cv.addEventListener("wheel", e => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
        if (!d || dur - span <= 0.05) return; e.preventDefault(); geser(v0 + Math.sign(d) * span * 0.1); }, {passive: false});
    });
    sync();
    if (UI.REDUCED) { playing = false; $("[data-pp]", el).textContent = "▶ Putar"; }
    draw(); requestAnimationFrame(tick);
    return {el, api};
  }

  // bar seluruh rekaman: blok kondisi, bagian yang diolah, dan kotak bagian yang sedang tampil (klik/geser untuk pindah)
  function overview(root, D, RI, api) {
    root.innerHTML = `<div class="tl" style="cursor:pointer;touch-action:none"><canvas></canvas></div>`;
    const cv = $("canvas", root), t1 = D.t0 + D.n / FS;
    api._ov = () => { const {ctx, w, h} = setupCanvas(cv, 46), X = t => 6 + t / D.dur * (w - 12);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#E7EAF0"; ctx.fillRect(X(0), 9, X(D.dur) - X(0), 16);
      ctx.fillStyle = "#C9D0DC"; ctx.fillRect(X(D.t0), 9, X(t1) - X(D.t0), 16);
      RI.blocks.forEach(([a, b, k]) => { ctx.fillStyle = KC[k]; ctx.fillRect(X(a), 9, Math.max(1, X(b) - X(a)), 16); });
      RI.marks.forEach(t => { ctx.fillStyle = C.red; ctx.fillRect(X(t) - 1, 7, 2, 20); });
      const a = api.T0 + api.v0; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2; ctx.strokeRect(X(a), 4, Math.max(3, X(a + api.span) - X(a)), 26);
      ctx.fillStyle = C.mut; ctx.font = FONT(10.5, 600); ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left"; ctx.fillText("0 s", 6, 43); ctx.textAlign = "right"; ctx.fillText(`${fmt(D.dur, 0)} s · seluruh rekaman`, w - 6, 43);
      ctx.textAlign = "center"; if (X(t1) - X(D.t0) > 120) ctx.fillText(`diolah ${fmt(D.t0, 0)}–${fmt(t1, 0)} s`, (X(D.t0) + X(t1)) / 2, 43); };
    let drag = false;
    const go = e => { const r = cv.getBoundingClientRect(), t = (e.clientX - r.left - 6) / (r.width - 12) * D.dur; api.setV0(t - api.T0 - api.span / 2); };
    cv.onpointerdown = e => { drag = true; cv.setPointerCapture(e.pointerId); go(e); };
    cv.onpointermove = e => { if (drag) go(e); };
    cv.onpointerup = () => { drag = false; };
  }

  /* ---------- pemilih rekaman ---------- */
  function recBar(V, D, K) {
    const el = document.createElement("div"); el.className = "viz";
    const t1 = D.t0 + D.n / FS;
    el.innerHTML = `<div class="vh"><h4>Rekaman yang dibandingkan</h4></div>
      <div class="ctrl">${Object.keys(REC).map(k => `<button class="btn sm ${k === D.rec ? "on" : ""}" data-rec="${k}">${REC_LAB[k]}</button>`).join("")}</div>
      <div class="note" style="margin-top:8px"><b>${REC_FILE[D.rec]}</b> · ${A.short(K.sid)} · panjang rekaman ${fmt(D.dur, 1)} s. Bagian yang diolah ${fmt(D.t0, 1)}–${fmt(t1, 1)} s (${fmt(D.n / FS, 0)} s, dari 3 detik sebelum blok pertama sampai 3 detik sesudah blok terakhir). Sinyal ditampilkan utuh, bukan cuplikan.</div>`;
    V.appendChild(el);
    el.querySelectorAll("[data-rec]").forEach(b => b.onclick = () => { if (b.dataset.rec === D.rec) return; S.rec = b.dataset.rec; A.save(); K.rerender && K.rerender(); });
  }

  /* ---------- konfigurasi per langkah ---------- */
  function step(id, V, L, K) {
    if (!K.sd) return;
    const D = K.sd, rec = D.rec, conds = REC[rec], {idx, names, fallback} = A.snipChannels(), n = D.n;
    recBar(V, D, K);
    const roi = key => roiOf(D.st[key], n, idx);
    const roiTxt = `rata-rata ${names.join(", ")}${fallback ? " (pengganti: kanal pilihan tidak termasuk 12 kanal standar)" : ""}`;
    const RI = recInfo(K, rec), f = RI.f;
    const shadeTrans = (ch, a, b) => ch.clip(ctx => { RI.instr.forEach(([ti]) => { if (ti + 1 < a || ti > b) return; ctx.fillStyle = alpha(C.red, .16); ctx.fillRect(ch.X(ti), ch.m.t, ch.X(ti + 1) - ch.X(ti), ch.h - ch.m.t - ch.m.b); ctx.fillStyle = C.red; ctx.fillRect(ch.X(ti) - 1, ch.m.t, 2.5, ch.h - ch.m.t - ch.m.b); }); });

    if (id === "2.1") {
      const rawM = roiOf(D.raw, D.nraw, idx);
      const cutTxt = rec === "rest" ? "blok mata terbuka (≤ 20 s) dan mata tertutup (≤ 40 s); 1 detik setelah instruksi dibuang" : rec === "VID" ? "satu blok dari video_start sampai video_stop" : "satu blok dari percobaan pertama blok 1 sampai kejadian terakhir sebelum jeda";
      const v = view(V, L, D, RI, {title: "Sebelum vs sesudah dipotong per kondisi", same: true, dom: [0, D.dur], zoom: Math.min(60, D.dur),
        traces: [
          {label: "Sebelum diberi sekat", titleColor: "#B42318", small: `seluruh rekaman ${REC_FILE[rec]} mentah, ${roiTxt}`, color: "#6B7486", sig: rawM, st0: 0},
          {label: "Hasil olahan · 2.1 Potong per kondisi", titleColor: C.g, small: cutTxt, sig: rawM, st0: 0, color: C.ink,
            colorAt: t => RI.transAt(t) ? null : (RI.condAt(t) ? KC[RI.condAt(t)] : null),
            shade: (ch, a, b) => { ch.clip(ctx => RI.blocks.forEach(([x0, x1, k]) => { if (x1 < a || x0 > b) return; ctx.fillStyle = alpha(KC[k], .08); ctx.fillRect(ch.X(x0), ch.m.t, ch.X(x1) - ch.X(x0), ch.h - ch.m.t - ch.m.b); })); shadeTrans(ch, a, b); },
            over: (ch, a, b) => { RI.blocks.forEach(([x0, x1, k]) => { if (x1 < a || x0 > b) return; const xa = Math.max(ch.X(x0), ch.m.l) + 4; if (Math.min(ch.X(x1), ch.w - ch.m.r) - xa < 150) return; ch.text(xa, ch.m.t + 12, `${A.CN[k]} · ${fmt(x0, 0)}–${fmt(x1, 0)} s`, {px: true, align: "left", size: 11, color: KC[k]}); }); }}],
        note: `Bar atas = seluruh rekaman: warna = blok yang dipakai, abu-abu tua = bagian yang diolah, abu-abu muda = tidak dipakai. Kotak tebal = bagian yang sedang tampil; klik atau geser bar untuk pindah, pilih "Lebar tampilan" untuk memperbesar.${rec === "rest" ? " Garis merah = instruksi buka/tutup mata, arsir merah = 1 detik transisi yang dibuang." : " Garis merah = batas blok."}`});
      // panel hasil potong: blok tiap kondisi disambung
      const parts = conds.map(k => { const bl = RI.blocks.filter(x => x[2] === k).map(([a, b]) => [a, b]); let acc = 0; const off = bl.map(([a, b]) => { const o = acc; acc += b - a; return o; }); return {k, bl, off, tot: acc}; }).filter(p => p.bl.length);
      const el2 = document.createElement("div"); el2.className = "viz"; V.appendChild(el2);
      el2.innerHTML = `<div class="vh"><h4>Sesudah dipotong: ${parts.map(p => A.CN[p.k].toLowerCase()).join(" vs ")}</h4></div>${parts.map((p, i) => `<div class="tr" style="color:${KC[p.k]}">${A.CN[p.k]} · ${A.short(K.sid)} <small>${p.bl.length} blok, total ${fmt(p.tot, 1)} s</small></div><div class="frame"><canvas data-p="${i}"></canvas></div>`).join("")}<div class="note">Seluruh bagian yang dipakai disambung berurutan, dengan skala amplitudo yang sama${parts.length > 1 ? " untuk kedua panel" : ""}. Kotak tipis = bagian yang sedang tampil di grafik atas; penunjuk merah ikut bergerak bila berada di dalam blok.${rec === "rest" ? " Saat mata tertutup biasanya terlihat gelombang alfa (±10 Hz) yang lebih teratur." : ""}</div>`;
      const yr = robust([rawM], [[Math.round(D.t0 * FS), Math.round(D.t0 * FS) + n]]);
      const pc = parts.map((p, i) => { const xs = [], ys = [], gaps = [];
        p.bl.forEach(([a, b], j) => { if (j) { gaps.push(p.off[j]); xs.push(p.off[j]); ys.push(null); } for (let t = a; t < b; t += 1 / FS) { xs.push(p.off[j] + t - a); ys.push(rawM[Math.round(t * FS)] ?? null); } });
        const ch = new Chart($(`[data-p="${i}"]`, el2), {height: 130, x: [0, p.tot], y: yr, ylabel: "µV", nx: 6, xfmt: v => fmt(v, 0) + " s", margin: {l: 46, b: 24, t: 6}});
        const [ex, ey] = envelope(xs, ys, 2400);
        const map = t => { for (let j = 0; j < p.bl.length; j++) if (t >= p.bl[j][0] && t < p.bl[j][1]) return p.off[j] + t - p.bl[j][0]; return null; };
        return {ch, ex, ey, gaps, k: p.k, map, p}; });
      const drawParts = api => pc.forEach(o => { const ch = o.ch; ch.frame(); ch.clip(ctx => { ctx.fillStyle = alpha(KC[o.k], .06); ctx.fillRect(ch.m.l, ch.m.t, ch.w, ch.h);
          // kotak bagian yang tampil di atas
          const a = api.T0 + api.v0, b = a + api.span; ctx.fillStyle = alpha(C.ink, .07);
          o.p.bl.forEach(([x0, x1], j) => { const s = Math.max(a, x0), e = Math.min(b, x1); if (e > s) ctx.fillRect(ch.X(o.p.off[j] + s - x0), ch.m.t, Math.max(1.5, ch.X(o.p.off[j] + e - x0) - ch.X(o.p.off[j] + s - x0)), ch.h - ch.m.t - ch.m.b); }); });
        ch.line(o.ex, o.ey, {color: KC[o.k], width: 1.2});
        o.gaps.forEach(g => ch.vline(g, {color: C.ink, dash: [3, 3], width: 1.2, label: g === o.gaps[0] ? "batas antarblok" : undefined}));
        const q = o.map(api.T0 + api.p); if (q !== null) { ch.vline(q, {color: C.red, width: 1.6}); const y = rawM[Math.round((api.T0 + api.p) * FS)]; if (y !== undefined) ch.dots([q], [clamp(y, ch.y[0], ch.y[1])], {color: C.red, r: 4}); } });
      const od = v.api;
      const loop = () => { if (!L.alive()) return; drawParts(od); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
      return v;
    }

    if (id === "2.2") {
      const raw = roiOf(D.raw, D.nraw, idx), fr = f.otot_frac, s0 = f.span[0];
      const pAt = t => fr[clamp(Math.round((t - s0) * 10), 0, fr.length - 1)];
      const muscle = t => t >= s0 && pAt(t) >= 10;
      const hf = roiOf(D.hf, D.nhf, idx), hfT = Array.from(hf, (_, i) => D.t0 + i / 10);
      const shadeM = (ch, a, b) => ch.clip(ctx => { ctx.fillStyle = alpha(C.red, .2); const st = Math.max(.1, Math.round((b - a) / 600 * 10) / 10); for (let t = Math.floor(a * 10) / 10; t < b; t += st) if (muscle(t)) ctx.fillRect(ch.X(t), ch.m.t, ch.X(t + st) - ch.X(t) + .5, ch.h - ch.m.t - ch.m.b); });
      const pct = fmt(f.otot_pct, 1);
      return view(V, L, D, RI, {title: "Sebelum vs sesudah ditandai otot", same: true,
        traces: [{label: "Sebelum: sinyal mentah", titleColor: "#B42318", small: roiTxt, color: "#6B7486", sig: raw, st0: 0},
          {label: "Sesudah 2.2: waktu otot ditandai", titleColor: C.g, small: `arsir merah = otot (${pct}% dari bagian yang diolah)`, sig: raw, st0: 0, colorAt: t => muscle(t) ? C.red : C.g, shade: shadeM}],
        extraBottom: (root, api) => { root.innerHTML = `<div class="tr" style="color:${C.orange}">Yang dilihat detektor: selubung 65–115 Hz <small>${roiTxt}</small></div><div class="frame"><canvas></canvas></div>`;
          const mx = robust([hf])[1] / 1.15 * 1.2;
          const ch = new Chart($("canvas", root), {height: 120, x: [D.t0, D.t0 + 10], y: [0, mx], ylabel: "µV", nx: 6, xfmt: v => fmt(v, 0) + " s", margin: {l: 46, b: 26, t: 8}});
          api._hf = () => { const a = api.T0 + api.v0, b = a + api.span; ch.x = [a, b]; ch.frame(); shadeM(ch, a, b); const i0 = Math.max(0, Math.floor((a - D.t0) * 10) - 1), i1 = Math.min(hf.length, Math.ceil((b - D.t0) * 10) + 2); ch.line(hfT.slice(i0, i1), Array.from(hf.slice(i0, i1), v => Math.min(v, mx)), {color: C.orange, width: 1.5}); ch.vline(api.T0 + api.p, {color: C.red, width: 1.6}); }; },
        onDraw: api => api._hf && api._hf(),
        note: "Sinyal tidak diubah di langkah ini; waktu otot hanya ditandai. Jendela 2 detik yang menyentuh arsir merah dibuang di langkah 2.7. Detektor membaca pita 65–115 Hz yang tidak terlihat di sinyal biasa."});
    }

    if (id === "2.3") {
      const raw = roiOf(D.raw, D.nraw, idx), filt = roi("filt");
      const v = view(V, L, D, RI, {title: "Sebelum vs sesudah filter 1–40 Hz",
        traces: [{label: "Sebelum: sinyal mentah", titleColor: "#B42318", small: `${roiTxt}, acuan Cz`, color: "#6B7486", sig: raw, st0: 0},
          {label: "Sesudah 2.3: band-pass 1–40 Hz", titleColor: C.g, small: "pergeseran lambat dan getaran cepat hilang", color: C.blue, sig: filt}],
        note: "Skala vertikal tiap panel berbeda: sinyal mentah masih membawa pergeseran garis dasar (di bawah 1 Hz) yang jauh lebih besar dari gelombang otak."});
      const el = document.createElement("div"); el.className = "viz"; V.appendChild(el);
      el.innerHTML = `<div class="vh"><h4>Spektrum sebelum vs sesudah filter (0–125 Hz)</h4></div><canvas></canvas>${legendRow([["#6B7486", "mentah", 1], [C.blue, "sesudah 1–40 Hz", 1], [alpha(C.g, .25), "pita yang diloloskan"]])}<div class="note">Dihitung dari seluruh bagian yang diolah (${fmt(n / FS, 0)} s, Welch 2 detik). Puncak tajam di 60 Hz (bila ada) = listrik jala-jala. Di atas 40 Hz daya turun drastis sesudah filter; 1–40 Hz hampir tidak berubah.</div>`;
      const sp = D.spec, m = sp.n, fq = Array.from({length: m}, (_, i) => i * sp.df);
      const mean = arr => { const y = new Float64Array(m); idx.forEach(i => { for (let k = 0; k < m; k++) y[k] += 10 ** arr[i * m + k] / idx.length; }); return y; };
      const pr = mean(sp.raw), pf = mean(sp.filt), all = [...pr, ...pf].filter((x, k) => k > 0);
      const ch = new Chart($("canvas", el), {height: 240, x: [0, 125], y: [Math.max(10 ** Math.floor(Math.log10(Math.min(...all))), 10 ** (Math.ceil(Math.log10(Math.max(...all))) - 6)), 10 ** Math.ceil(Math.log10(Math.max(...all)))], ylog: true, xlabel: "frekuensi (Hz)", ylabel: "µV²/Hz", xticks: [0, 1, 20, 40, 60, 80, 100, 125], margin: {l: 58}});
      L.tween(1200, u => { ch.frame(); ch.vband(1, 40, alpha(C.g, .1), "diloloskan 1–40 Hz", C.g); ch.vline(60, {color: C.red, dash: [4, 4], label: "60 Hz", dy: 16}); ch.line(fq.slice(1), Array.from(pr).slice(1), {color: "#6B7486", width: 1.6, upto: u}); ch.line(fq.slice(1), Array.from(pf).slice(1), {color: C.blue, width: 2, upto: u}); }, x => x);
      return v;
    }

    if (id === "2.4") {
      const b = D.bad, cl = b.ch, cn = b.nb;
      const std = A.S.meta.snip_ch.filter((_, k) => D.bad12.includes(k));
      return view(V, L, D, RI, {title: `Sebelum vs sesudah interpolasi · kanal ${cl}`, same: true,
        traces: [{label: `Sebelum: ${cl}${b.is_bad ? " (buruk)" : ""}`, titleColor: "#B42318", small: `r tetangga = ${fmt(b.r, 3)}, z = ${fmt(b.z, 2)}, SD = ${fmt(b.sd, 2)} µV · abu-abu tipis = tetangga ${cn}`, color: C.red, sig: b.before, faint: [{sig: b.nbsig, color: "#9AA3B5"}]},
          {label: `Sesudah 2.4: ${cl} ${b.is_bad ? "diisi ulang dari kanal sekitar" : "tidak diubah"}`, titleColor: C.g, small: "spherical spline dari kanal tetangga", color: C.g, sig: b.after, faint: [{sig: b.nbsig, color: "#9AA3B5"}]}],
        note: (b.is_bad ? `Kanal ${cl} ditandai buruk di rekaman ${REC_SHORT[rec]} anak ini (seluruh kanal buruk: ${f.kanal.bad.join(", ")}). Sesudah interpolasi bentuknya mengikuti kanal sekitar.` : `Tidak ada kanal buruk di rekaman ${REC_SHORT[rec]} anak ini. Yang ditampilkan adalah kanal dengan r tetangga terendah (${cl}) sebagai contoh; karena tidak buruk, sinyalnya tidak diubah.`) + (std.length ? ` Dari 12 kanal standar, ${std.join(", ")} ikut diinterpolasi.` : " Tidak ada dari 12 kanal standar yang diinterpolasi, jadi kanal ROI tidak berubah di langkah ini.")});
    }

    if (id === "2.5") {
      const a = roi("interp"), r = roi("reref");
      const v = view(V, L, D, RI, {title: "Sebelum vs sesudah referensi rata-rata", same: true,
        traces: [{label: "Sebelum: acuan Cz", titleColor: "#B42318", small: roiTxt + (names.includes("Cz") ? " · Cz selalu 0 sebelum re-referensi" : ""), color: "#6B7486", sig: a},
          {label: "Sesudah 2.5: acuan rata-rata semua kanal", titleColor: C.g, small: "setiap saat dikurangi rata-rata 91 kanal", color: C.g, sig: r}],
        note: "Bentuk sinyal sedikit berubah karena setiap titik waktu dikurangi rata-rata semua kanal pada saat itu. Untuk kanal yang dekat dengan Cz perubahannya paling terlihat."});
      const el = document.createElement("div"); el.className = "viz"; V.appendChild(el);
      el.innerHTML = `<div class="vh"><h4>Resample 500 → 250 Hz (Fz, 0,2 detik)</h4></div><canvas></canvas>${legendRow([["#9AA3B5", "500 Hz (100 titik)"], [C.g, "250 Hz (50 titik)"]])}<div class="note">Setiap titik hijau = satu sampel sesudah resample. Bentuk gelombang tetap sama karena isi sinyal di bawah 40 Hz, jauh di bawah batas Nyquist 125 Hz.</div>`;
      const y5 = D.rs.y500, y2 = D.rs.y250, ch = new Chart($("canvas", el), {height: 190, x: [0, 0.2], y: UI.extent(y5.concat(y2), .15), xlabel: `detik sejak ${fmt(D.rs.t0, 2)} s`, ylabel: "µV", xdec: 2, nx: 5, margin: {l: 46}});
      L.tween(1000, u => { ch.frame(); ch.line(y5.map((_, i) => i / 500), y5, {color: "#C5CCD8", width: 1.2}); ch.dots(y5.map((_, i) => i / 500), y5, {color: "#9AA3B5", r: 2.2, ring: false}); const m = Math.round(y2.length * u); ch.dots(y2.slice(0, m).map((_, i) => i / 250), y2.slice(0, m), {color: C.g, r: 3.6}); });
      return v;
    }

    if (id === "2.6") {
      const a = roi("reref"), c = roi("clean"), d = a.map((v, i) => v - c[i]);
      let im = 0; d.forEach((v, i) => { if (Math.abs(v) > Math.abs(d[im])) im = i; });
      const ex = f.ica.exclude;
      return view(V, L, D, RI, {title: "Sebelum vs sesudah ICA", same: true, focus: D.t0 + im / FS,
        traces: [{label: "Sebelum ICA", titleColor: "#B42318", small: roiTxt, color: "#6B7486", sig: a},
          {label: "Sesudah 2.6: komponen mata dibuang", titleColor: C.g, small: `${ex.length} komponen dibuang di rekaman ${REC_SHORT[rec]}${ex.length ? ` (IC ${ex.join(", ")})` : ""}`, color: C.g, sig: c},
          {label: "Yang dibuang ICA (sebelum − sesudah)", titleColor: C.violet, color: C.violet, sig: d, h: 110}],
        note: `Tampilan dibuka di bagian dengan perubahan terbesar (${fmt(D.t0 + im / FS, 1)} s). Panel ungu memperlihatkan bagian sinyal yang berasal dari mata; lonjakan besar biasanya kedipan.${rec === "rest" ? " Saat mata tertutup hampir tidak ada yang dibuang." : ""}${ex.length ? "" : " Di rekaman ini tidak ada komponen yang dibuang, jadi kedua sinyal sama."}`});
    }

    if (id === "2.7") {
      const c = roi("clean"), w = f.win, used = new Set(conds.flatMap(k => K.d.used[k] || []).map(t => t.toFixed(1)));
      const wins = w.list.map(([k, t, st], i) => ({k, t, st, ptp: w.ptp[i], used: used.has(t.toFixed(1))})).filter(x => conds.includes(x.k));
      // status per 0,1 s (4 = dipakai, 3 = bersih, 2 = otot, 1 = ptp > T)
      const T0 = D.t0, nS = Math.ceil(n / FS * 10) + 1, stA = new Uint8Array(nS);
      wins.forEach(x => { const r = x.used ? 4 : x.st === "ok" ? 3 : x.st === "otot" ? 2 : 1; for (let j = Math.max(0, Math.round((x.t - T0) * 10)); j < Math.min(nS, Math.round((x.t + 2 - T0) * 10)); j++) if (r > stA[j]) stA[j] = r; });
      const COL = {4: C.g, 3: "#7CC8BD", 2: C.orange, 1: C.red};
      const stOf = t => stA[clamp(Math.floor((t - T0) * 10), 0, nS - 1)] || null;
      const cur = t => wins.filter(x => t >= x.t && t < x.t + 2);
      const nUsed = wins.filter(x => x.used).length;
      return view(V, L, D, RI, {title: "Sebelum vs sesudah seleksi jendela 2 detik", same: true,
        traces: [{label: "Sebelum: sinyal bersih hasil ICA", titleColor: "#B42318", small: roiTxt, color: "#6B7486", sig: c},
          {label: "Sesudah 2.7: hanya jendela yang dipakai", titleColor: C.g, small: `ambang T = ${fmt(w.T, 1)} µV · ${nUsed} dari ${wins.length} jendela dipakai (N = ${K.d.N} per kondisi)`, sig: c, colorAt: t => { const s = stOf(t); return s ? COL[s] : null; },
            shade: (ch, a, b) => ch.clip(ctx => { const thin = (b - a) > 60; wins.forEach((x, i) => { if (x.t + 2 < a || x.t > b) return; const row = thin ? 0 : i % 2, y = ch.h - ch.m.b - 9 - row * 6; ctx.fillStyle = x.used ? C.g : x.st === "ok" ? "#7CC8BD" : x.st === "otot" ? C.orange : C.red; ctx.fillRect(ch.X(x.t) + (thin ? 0 : 1), y, Math.max(1, ch.X(x.t + (thin ? 1 : 2)) - ch.X(x.t) - (thin ? 0 : 2)), 4); }); })}],
        extraBottom: (root, api) => { root.innerHTML = `${legendRow([[C.g, "dipakai (N)"], ["#7CC8BD", "bersih, tidak terpilih"], [C.orange, "terkena otot"], [C.red, "ptp > T"]])}<div class="info" data-w style="margin-top:8px"></div>`;
          api._w = () => { const ws = cur(api.T0 + api.p); $("[data-w]", root).innerHTML = ws.length ? ws.map(x => `Jendela <b>${fmt(x.t, 0)}–${fmt(x.t + 2, 0)} s</b> (${A.CN[x.k].toLowerCase()}): ptp = ${fmt(x.ptp, 1)} µV ${x.ptp > w.T ? ">" : "≤"} T → <b style="color:${x.used ? C.g : x.st === "ok" ? "#2F8F83" : x.st === "otot" ? C.orange : C.red}">${x.used ? "dipakai" : x.st === "ok" ? "bersih, tidak terpilih" : x.st === "otot" ? "dibuang (otot)" : "dibuang (ptp > T)"}</b>`).join("<br>") : "Penunjuk berada di luar blok (transisi atau jeda), jadi tidak ada jendela."; }; },
        onDraw: api => api._w && api._w(),
        note: "Jendela digeser 1 detik sehingga saling tumpang tindih (dua baris bar di dasar panel; saat tampilan lebar digabung jadi satu baris). Bagian yang hilang dari panel bawah tidak ikut dihitung spektrumnya. N jendela dipilih merata sepanjang sesi dari jendela yang bersih."});
    }
  }

  G.Cmp = {step, prep, REC_LAB};
})(window);
