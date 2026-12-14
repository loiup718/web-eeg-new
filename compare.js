/* compare.js — perbandingan sinyal sebelum vs sesudah untuk setiap langkah preprocessing (Tahap 2). */
(function (G) {
  "use strict";
  const {$, $$, fmt, clamp, alpha, C, KC, setupCanvas, Chart, FONT} = UI;
  const A = App, S = A.S;
  const FS = 125;

  function b64(s, sc) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const a = new Int16Array(u.buffer), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / sc; return o; }
  function decode(sg) {
    if (sg._d) return sg._d;
    const st = {}; for (const [k, v] of Object.entries(sg.st)) st[k] = b64(v, k === "raw" ? 1 : 10);
    const n = st.clean.length / 12;
    return (sg._d = {t0: sg.t0, n, st, hf: b64(sg.hf, 10), nhf: b64(sg.hf, 10).length / 12, spec: {n: sg.spec.n, df: sg.spec.df, raw: b64(sg.spec.raw, 3000), filt: b64(sg.spec.filt, 3000)},
      bad: {...sg.bad, before: b64(sg.bad.before, 10), after: b64(sg.bad.after, 10), nbsig: b64(sg.bad.nbsig, 10)}, rs: sg.rs});
  }
  function roiOf(arr, n, idx) { const y = new Float32Array(n); for (const i of idx) for (let t = 0; t < n; t++) y[t] += arr[i * n + t] / idx.length; return y; }
  function robust(ys) { const all = []; ys.forEach(y => { for (let i = 0; i < y.length; i += 3) all.push(y[i]); }); all.sort((a, b) => a - b); const lo = all[Math.floor(.003 * all.length)], hi = all[Math.ceil(.997 * all.length) - 1], m = Math.max(Math.abs(lo), Math.abs(hi)) * 1.15 || 1; return [-m, m]; }

  /* ---------- komponen utama ---------- */
  // cfg: {title, sub, traces:[{key, label, color, sig, colorAt, faint:[{sig,color}], shade(ch,v0,v1)}], same, extraTop(root,api), extraBottom(root,api), note}
  function view(V, L, D, cfg) {
    const el = document.createElement("div"); el.className = "viz cmp"; V.appendChild(el);
    const dur = D.n / FS, t0 = D.t0;
    el.innerHTML = `<div class="vh"><h4>${cfg.title}</h4></div>
      <div class="bar"><button class="btn play sm" data-pp>⏸ Jeda</button><span class="lab" style="font-size:12.5px;color:${C.mut};font-weight:600">Perbesar</span>
        <select class="sel" data-z><option value="30">1× (30 s)</option><option value="10" selected>3× (10 s)</option><option value="5">6× (5 s)</option></select>
        <span class="note" data-rng style="margin:0"></span></div>
      <div data-top></div>
      ${cfg.traces.map((tr, i) => `<div class="tr" style="color:${tr.titleColor || tr.color}">${tr.label}${tr.small ? `<small>${tr.small}</small>` : ""}</div><div class="frame"><canvas data-c="${i}"></canvas></div>`).join("")}
      <input type="range" data-s min="0" max="${Math.max(0, dur - 10)}" step="0.1" value="${cfg.focus !== undefined ? clamp(cfg.focus - 5, 0, Math.max(0, dur - 10)) : 0}" style="margin-top:10px">
      <div data-bot></div>${cfg.note ? `<div class="note">${cfg.note}</div>` : ""}`;
    let span = 10, v0 = cfg.focus !== undefined ? clamp(cfg.focus - 5, 0, Math.max(0, dur - 10)) : 0, p = v0, playing = true, last = performance.now();
    const yr = cfg.same ? robust(cfg.traces.map(t => t.sig)) : null;
    const charts = cfg.traces.map((tr, i) => new Chart($(`[data-c="${i}"]`, el), {height: tr.h || 160, x: [t0, t0 + span], y: tr.y || yr || robust([tr.sig, ...(tr.faint || []).map(f => f.sig)]), ylabel: "µV", nx: 6, xfmt: v => fmt(v, span < 8 ? 1 : 0) + " s", margin: {l: 46, b: 26, t: 8}}));
    const api = {get v0() { return v0; }, get span() { return span; }, get p() { return p; }, t0, dur, redraw: () => draw(), setV0: v => { v0 = clamp(v, 0, dur - span); $("[data-s]", el).value = v0; p = Math.max(p, v0); draw(); }};
    cfg.extraTop && cfg.extraTop($("[data-top]", el), api);
    cfg.extraBottom && cfg.extraBottom($("[data-bot]", el), api);
    const lineSeg = (ch, y, col, colorAt, width, alp) => {
      const i0 = Math.max(0, Math.floor(v0 * FS) - 1), i1 = Math.min(y.length - 1, Math.ceil((v0 + span) * FS) + 1);
      ch.clip(ctx => { ctx.lineWidth = width || 1.3; ctx.lineJoin = "round"; ctx.globalAlpha = alp ?? 1; let cur = null; ctx.beginPath();
        for (let i = i0; i <= i1; i++) { const t = t0 + i / FS, c = colorAt ? colorAt(t) : col; const x = ch.X(t), yy = ch.Y(y[i]);
          if (c !== cur) { if (cur) ctx.stroke(); ctx.beginPath(); cur = c; if (c) { ctx.strokeStyle = c; ctx.moveTo(x, yy); } continue; }
          if (c) ctx.lineTo(x, yy); }
        if (cur) ctx.stroke(); ctx.globalAlpha = 1; });
    };
    function draw() {
      charts.forEach((ch, i) => { const tr = cfg.traces[i]; ch.x = [t0 + v0, t0 + v0 + span]; ch.frame();
        if (tr.bg) ch.clip(ctx => { ctx.fillStyle = tr.bg; ctx.fillRect(ch.m.l, ch.m.t, ch.w - ch.m.l - ch.m.r, ch.h - ch.m.t - ch.m.b); });
        tr.shade && tr.shade(ch, t0 + v0, t0 + v0 + span);
        ch.hline(0, {color: C.line, dash: [3, 3]});
        (tr.faint || []).forEach(f => lineSeg(ch, f.sig, f.color, null, 1, .55));
        lineSeg(ch, tr.sig, tr.color, tr.colorAt, tr.width || 1.4);
        tr.over && tr.over(ch, t0 + v0, t0 + v0 + span);
        const tp = t0 + p, k = Math.round(p * FS);
        if (p >= v0 && p <= v0 + span) { ch.vline(tp, {color: C.red, width: 1.6}); const yv = tr.sig[clamp(k, 0, tr.sig.length - 1)]; const vis = !tr.colorAt || tr.colorAt(tp); if (vis) ch.dots([tp], [clamp(yv, ch.y[0], ch.y[1])], {color: C.red, r: 4}); } });
      $("[data-rng]", el).textContent = `tampil ${fmt(t0 + v0, 1)}–${fmt(t0 + v0 + span, 1)} s dari potongan ${fmt(t0, 1)}–${fmt(t0 + dur, 1)} s`;
      cfg.onDraw && cfg.onDraw(api);
    }
    const tick = now => { if (!L.alive()) return; const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (playing) { p += dt * (span >= 30 ? 3 : 1); if (p > v0 + span) { if (v0 + span >= dur - .01) { v0 = 0; p = 0; } else { v0 = Math.min(dur - span, v0 + span); p = v0; } $("[data-s]", el).value = v0; } draw(); }
      requestAnimationFrame(tick); };
    $("[data-pp]", el).onclick = () => { playing = !playing; $("[data-pp]", el).textContent = playing ? "⏸ Jeda" : "▶ Putar"; last = performance.now(); };
    $("[data-z]", el).onchange = e => { span = +e.target.value; v0 = clamp(v0, 0, dur - span); p = clamp(p, v0, v0 + span); const s = $("[data-s]", el); s.max = Math.max(0, dur - span); s.value = v0; draw(); };
    $("[data-s]", el).oninput = e => { v0 = +e.target.value; p = v0; draw(); };
    if (UI.REDUCED) { playing = false; $("[data-pp]", el).textContent = "▶ Putar"; }
    draw(); requestAnimationFrame(tick);
    return {el, api};
  }

  /* ---------- pembantu waktu ---------- */
  function restInfo(K) {
    const f = K.d.files.rest, blocks = [];
    Object.entries(f.segs).forEach(([k, ss]) => ss.forEach(([a, b]) => blocks.push([a, b, k])));
    blocks.sort((x, y) => x[0] - y[0]);
    const instr = f.events.filter(e => e[1].startsWith("instructed")).map(e => [e[0], e[1].includes("Open") ? "EO" : "EC"]);
    const condAt = t => { for (const [a, b, k] of blocks) if (t >= a && t < b) return k; return null; };
    const transAt = t => instr.some(([ti]) => t >= ti && t < ti + 1);
    return {f, blocks, instr, condAt, transAt};
  }
  const legendRow = items => `<div class="legend">${items.map(([c, l, ln]) => `<span><i class="${ln ? "ln" : ""}" style="background:${c}"></i>${l}</span>`).join("")}</div>`;

  /* ---------- konfigurasi per langkah ---------- */
  function step(id, V, L, K) {
    if (!K.sg) return;
    const D = decode(K.sg), {idx, names, fallback} = A.snipChannels(), n = D.n;
    const roi = key => roiOf(D.st[key], n, idx);
    const roiTxt = `rata-rata ${names.join(", ")}${fallback ? " (pengganti: kanal pilihan tidak punya cuplikan sinyal)" : ""}`;
    const RI = restInfo(K);
    const shadeTrans = (ch, a, b) => ch.clip(ctx => { RI.instr.forEach(([ti]) => { if (ti + 1 < a || ti > b) return; ctx.fillStyle = alpha(C.red, .16); ctx.fillRect(ch.X(ti), ch.m.t, ch.X(ti + 1) - ch.X(ti), ch.h - ch.m.t - ch.m.b); ctx.fillStyle = C.red; ctx.fillRect(ch.X(ti) - 1, ch.m.t, 2.5, ch.h - ch.m.t - ch.m.b); }); });

    if (id === "2.1") {
      const raw = roi("raw");
      const top = (root, api) => {
        root.innerHTML = `<div class="tl"><canvas></canvas></div>`;
        const cv = $("canvas", root);
        const drawBar = () => { const {ctx, w, h} = setupCanvas(cv, 34), dur = RI.f.dur, X = t => 6 + t / dur * (w - 12);
          ctx.clearRect(0, 0, w, h); ctx.fillStyle = "#E2E6EE"; ctx.fillRect(X(0), 8, X(dur) - X(0), 18);
          RI.blocks.forEach(([a, b, k]) => { ctx.fillStyle = KC[k]; ctx.fillRect(X(a), 8, Math.max(1, X(b) - X(a)), 18); });
          RI.instr.forEach(([t]) => { ctx.fillStyle = C.red; ctx.fillRect(X(t) - 1, 6, 2.5, 22); });
          ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.setLineDash([3, 2]); ctx.strokeRect(X(api.t0), 4, X(api.t0 + api.dur) - X(api.t0), 26); ctx.setLineDash([]);
          ctx.lineWidth = 2.2; ctx.strokeRect(X(api.t0 + api.v0), 3, Math.max(3, X(api.t0 + api.v0 + api.span) - X(api.t0 + api.v0)), 28); };
        api._bar = drawBar; drawBar();
        cv.style.cursor = "pointer"; cv.onclick = e => { const r = cv.getBoundingClientRect(), t = (e.clientX - r.left - 6) / (r.width - 12) * RI.f.dur; if (t >= api.t0 && t <= api.t0 + api.dur) api.setV0(t - api.t0 - api.span / 2); };
      };
      const v = view(V, L, D, {title: "Sebelum vs sesudah dipotong per kondisi", same: true,
        traces: [
          {label: "Sebelum diberi sekat", titleColor: "#B42318", small: `sinyal mentah RestingState, ${roiTxt}`, color: "#6B7486", sig: raw},
          {label: "Hasil olahan · 2.1 Potong per kondisi", titleColor: C.g, small: "hanya bagian yang dipakai; 1 detik setelah instruksi dibuang", sig: raw, color: C.ink,
            colorAt: t => RI.transAt(t) ? null : (RI.condAt(t) ? KC[RI.condAt(t)] : null),
            shade: (ch, a, b) => { ch.clip(ctx => RI.blocks.forEach(([x0, x1, k]) => { if (x1 < a || x0 > b) return; ctx.fillStyle = alpha(KC[k], .08); ctx.fillRect(ch.X(x0), ch.m.t, ch.X(x1) - ch.X(x0), ch.h - ch.m.t - ch.m.b); })); shadeTrans(ch, a, b); },
            over: (ch, a, b) => { RI.blocks.forEach(([x0, x1, k]) => { if (x1 < a || x0 > b) return; const xa = Math.max(ch.X(x0), ch.m.l) + 4; if (Math.min(ch.X(x1), ch.w - ch.m.r) - xa < 150) return; ch.text(xa, ch.m.t + 12, `${A.CN[k]} · ${fmt(x0, 0)}–${fmt(x1, 0)} s`, {px: true, align: "left", size: 11, color: KC[k]}); }); }}],
        extraTop: top, onDraw: api => api._bar && api._bar(),
        note: "Kotak putus-putus di bar atas = potongan 30 detik yang disimpan; kotak tebal = bagian yang sedang tampil (klik bar untuk pindah). Garis merah = instruksi buka/tutup mata, arsir merah = 1 detik transisi yang dibuang. Garis berwarna = bagian yang dipakai."});
      // panel mata terbuka vs mata tertutup
      const el2 = document.createElement("div"); el2.className = "viz"; V.appendChild(el2);
      const parts = ["EO", "EC"].map(k => { const bl = RI.blocks.filter(([a, b, kk]) => kk === k && b > D.t0 && a < D.t0 + n / FS).map(([a, b]) => [Math.max(a, D.t0), Math.min(b, D.t0 + n / FS - .01)]); return {k, bl}; }).filter(p => p.bl.length);
      el2.innerHTML = `<div class="vh"><h4>Sesudah dipotong: mata terbuka vs mata tertutup</h4></div>${parts.map((p, i) => `<div class="tr" style="color:${KC[p.k]}">${A.CN[p.k]} · ${A.short(K.sid)} <small>${p.bl.map(([a, b]) => `${fmt(a, 1)}–${fmt(b, 1)} s`).join(", ")}</small></div><div class="frame"><canvas data-p="${i}"></canvas></div>`).join("")}<div class="note">Skala amplitudo sama untuk kedua panel. Penunjuk merah bergerak menelusuri potongan yang sudah diolah. Saat mata tertutup biasanya terlihat gelombang alfa (±10 Hz) yang lebih teratur.</div>`;
      const yr = robust([raw]);
      const pc = parts.map((p, i) => { const segs = p.bl, tot = segs.reduce((s, [a, b]) => s + b - a, 0), ys = [], xs = [], gaps = [];
        let acc = 0; segs.forEach(([a, b], j) => { if (j) { gaps.push(acc); xs.push(acc); ys.push(null); } for (let t = a; t < b; t += 1 / FS) { xs.push(acc + t - a); ys.push(raw[Math.round((t - D.t0) * FS)]); } acc += b - a; });
        const ch = new Chart($(`[data-p="${i}"]`, el2), {height: 130, x: [0, tot], y: yr, ylabel: "µV", nx: 6, xfmt: v => fmt(v, 0) + " s", margin: {l: 46, b: 24, t: 6}});
        return {ch, xs, ys, tot, gaps, k: p.k}; });
      let q = 0, lt = performance.now();
      const tk = now => { if (!L.alive()) return; q += Math.min(.1, (now - lt) / 1000) * 2; lt = now;
        pc.forEach(o => { const qq = q % o.tot; o.ch.frame(); o.ch.clip(ctx => { ctx.fillStyle = alpha(KC[o.k], .06); ctx.fillRect(o.ch.m.l, o.ch.m.t, o.ch.w, o.ch.h); }); o.ch.line(o.xs, o.ys, {color: KC[o.k], width: 1.3});
          o.gaps.forEach(g => o.ch.vline(g, {color: C.ink, dash: [3, 3], width: 1.5, label: "batas antarblok"}));
          o.ch.vline(qq, {color: C.red, width: 1.6}); const j = Math.min(o.ys.length - 1, Math.round(qq * FS)); if (o.ys[j] !== null) o.ch.dots([qq], [o.ys[j]], {color: C.red, r: 4}); });
        requestAnimationFrame(tk); };
      requestAnimationFrame(tk);
      return v;
    }

    if (id === "2.2") {
      const raw = roi("raw"), fr = RI.f.otot_frac, s0 = RI.f.span[0];
      const pAt = t => fr[clamp(Math.round((t - s0) * 10), 0, fr.length - 1)];
      const muscle = t => pAt(t) >= 10;
      const hf = roiOf(D.hf, D.hf.length / 12, idx), hfT = Array.from(hf, (_, i) => D.t0 + i / 25);
      const shadeM = (ch, a, b) => ch.clip(ctx => { ctx.fillStyle = alpha(C.red, .18); for (let t = Math.floor(a * 10) / 10; t < b; t += .1) if (muscle(t)) ctx.fillRect(ch.X(t), ch.m.t, ch.X(t + .1) - ch.X(t) + .5, ch.h - ch.m.t - ch.m.b); });
      const nM = (() => { let c = 0, tot = 0; for (let t = D.t0; t < D.t0 + n / FS; t += .1) { tot++; if (muscle(t)) c++; } return [c, tot]; })();
      return view(V, L, D, {title: "Sebelum vs sesudah ditandai otot", same: true,
        traces: [{label: "Sebelum: sinyal mentah", titleColor: "#B42318", small: roiTxt, color: "#6B7486", sig: raw},
          {label: "Sesudah 2.2: waktu otot ditandai", titleColor: C.g, small: `arsir merah = otot (${fmt(100 * nM[0] / nM[1], 1)}% dari potongan ini)`, sig: raw, colorAt: t => muscle(t) ? C.red : C.g, shade: shadeM}],
        extraBottom: (root, api) => { root.innerHTML = `<div class="tr" style="color:${C.orange}">Yang dilihat detektor: selubung 65–115 Hz <small>${roiTxt}</small></div><div class="frame"><canvas></canvas></div>`;
          const ch = new Chart($("canvas", root), {height: 120, x: [D.t0, D.t0 + 10], y: [0, Math.max(...hf) * 1.1], ylabel: "µV", nx: 6, xfmt: v => fmt(v, 0) + " s", margin: {l: 46, b: 26, t: 8}});
          api._hf = () => { ch.x = [D.t0 + api.v0, D.t0 + api.v0 + api.span]; ch.frame(); shadeM(ch, ch.x[0], ch.x[1]); ch.line(hfT, Array.from(hf), {color: C.orange, width: 1.5}); ch.vline(D.t0 + api.p, {color: C.red, width: 1.6}); }; },
        onDraw: api => api._hf && api._hf(),
        note: "Sinyal tidak diubah di langkah ini; waktu otot hanya ditandai. Jendela 2 detik yang menyentuh arsir merah dibuang di langkah 2.7. Detektor membaca pita 65–115 Hz yang tidak terlihat di sinyal biasa."});
    }

    if (id === "2.3") {
      const raw = roi("raw"), filt = roi("filt");
      const v = view(V, L, D, {title: "Sebelum vs sesudah filter 1–40 Hz",
        traces: [{label: "Sebelum: sinyal mentah", titleColor: "#B42318", small: `${roiTxt}, acuan Cz`, color: "#6B7486", sig: raw},
          {label: "Sesudah 2.3: band-pass 1–40 Hz", titleColor: C.g, small: "pergeseran lambat dan getaran cepat hilang", color: C.blue, sig: filt}],
        note: "Skala vertikal tiap panel berbeda: sinyal mentah masih membawa pergeseran garis dasar (di bawah 1 Hz) yang jauh lebih besar dari gelombang otak."});
      const el = document.createElement("div"); el.className = "viz"; V.appendChild(el);
      el.innerHTML = `<div class="vh"><h4>Spektrum sebelum vs sesudah filter (0–125 Hz)</h4></div><canvas></canvas>${legendRow([["#6B7486", "mentah", 1], [C.blue, "sesudah 1–40 Hz", 1], [alpha(C.g, .25), "pita yang diloloskan"]])}<div class="note">Puncak tajam di 60 Hz (bila ada) = listrik jala-jala. Di atas 40 Hz daya turun drastis sesudah filter; 1–40 Hz hampir tidak berubah.</div>`;
      const sp = D.spec, m = sp.n, f = Array.from({length: m}, (_, i) => i * sp.df);
      const mean = arr => { const y = new Float64Array(m); idx.forEach(i => { for (let k = 0; k < m; k++) y[k] += 10 ** arr[i * m + k] / idx.length; }); return y; };
      const pr = mean(sp.raw), pf = mean(sp.filt), all = [...pr, ...pf].filter((x, k) => k > 0);
      const ch = new Chart($("canvas", el), {height: 240, x: [0, 125], y: [Math.max(10 ** Math.floor(Math.log10(Math.min(...all))), 10 ** (Math.ceil(Math.log10(Math.max(...all))) - 6)), 10 ** Math.ceil(Math.log10(Math.max(...all)))], ylog: true, xlabel: "frekuensi (Hz)", ylabel: "µV²/Hz", xticks: [0, 1, 20, 40, 60, 80, 100, 125], margin: {l: 58}});
      L.tween(1200, u => { ch.frame(); ch.vband(1, 40, alpha(C.g, .1), "diloloskan 1–40 Hz", C.g); ch.vline(60, {color: C.red, dash: [4, 4], label: "60 Hz", dy: 16}); ch.line(f.slice(1), Array.from(pr).slice(1), {color: "#6B7486", width: 1.6, upto: u}); ch.line(f.slice(1), Array.from(pf).slice(1), {color: C.blue, width: 2, upto: u}); }, x => x);
      return v;
    }

    if (id === "2.4") {
      const b = D.bad, cl = b.ch, cn = b.nb;
      return view(V, L, D, {title: `Sebelum vs sesudah interpolasi · kanal ${cl}`, same: true,
        traces: [{label: `Sebelum: ${cl}${b.is_bad ? " (buruk)" : ""}`, titleColor: "#B42318", small: `r tetangga = ${fmt(b.r, 3)}, z = ${fmt(b.z, 2)}, SD = ${fmt(b.sd, 2)} µV · abu-abu tipis = tetangga ${cn}`, color: C.red, sig: b.before, faint: [{sig: b.nbsig, color: "#9AA3B5"}]},
          {label: `Sesudah 2.4: ${cl} ${b.is_bad ? "diisi ulang dari kanal sekitar" : "tidak diubah"}`, titleColor: C.g, small: "spherical spline dari kanal tetangga", color: C.g, sig: b.after, faint: [{sig: b.nbsig, color: "#9AA3B5"}]}],
        note: b.is_bad ? `Kanal ${cl} ditandai buruk di RestingState anak ini. Sesudah interpolasi bentuknya mengikuti kanal sekitar. Kanal ini bukan bagian dari 12 kanal standar, jadi tidak tergantung kanal ROI yang dipilih.` : `Tidak ada kanal buruk di RestingState anak ini. Yang ditampilkan adalah kanal dengan r tetangga terendah (${cl}) sebagai contoh; karena tidak buruk, sinyalnya tidak diubah.`});
    }

    if (id === "2.5") {
      const a = roi("interp"), r = roi("reref");
      const v = view(V, L, D, {title: "Sebelum vs sesudah referensi rata-rata", same: true,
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
      return view(V, L, D, {title: "Sebelum vs sesudah ICA", same: true, focus: im / FS,
        traces: [{label: "Sebelum ICA", titleColor: "#B42318", small: roiTxt, color: "#6B7486", sig: a},
          {label: "Sesudah 2.6: komponen mata dibuang", titleColor: C.g, small: `${K.d.files.rest.ica.exclude.length} komponen dibuang di RestingState`, color: C.g, sig: c},
          {label: "Yang dibuang ICA (sebelum − sesudah)", titleColor: C.violet, color: C.violet, sig: d, h: 110}],
        note: "Panel ungu memperlihatkan bagian sinyal yang berasal dari mata. Lonjakan besar di bagian mata terbuka biasanya kedipan; saat mata tertutup hampir tidak ada yang dibuang."});
    }

    if (id === "2.7") {
      const c = roi("clean"), w = RI.f.win, used = new Set(K.d.used.EO.concat(K.d.used.EC).map(t => t.toFixed(1)));
      const wins = w.list.map(([k, t, st], i) => ({k, t, st, ptp: w.ptp[i], used: used.has(t.toFixed(1))})).filter(x => x.k === "EO" || x.k === "EC");
      const stOf = t => { let best = null; for (const x of wins) if (t >= x.t && t < x.t + 2) { const r = x.used ? 4 : x.st === "ok" ? 3 : x.st === "otot" ? 2 : 1; if (!best || r > best) best = r; } return best; };
      const COL = {4: C.g, 3: "#7CC8BD", 2: C.orange, 1: C.red};
      const cur = t => wins.filter(x => t >= x.t && t < x.t + 2);
      return view(V, L, D, {title: "Sebelum vs sesudah seleksi jendela 2 detik", same: true,
        traces: [{label: "Sebelum: sinyal bersih hasil ICA", titleColor: "#B42318", small: roiTxt, color: "#6B7486", sig: c},
          {label: "Sesudah 2.7: hanya jendela yang dipakai", titleColor: C.g, small: `ambang T = ${fmt(w.T, 1)} µV · N = ${K.d.N} jendela per kondisi`, sig: c, colorAt: t => { const s = stOf(t); return s ? COL[s] : null; },
            shade: (ch, a, b) => ch.clip(ctx => wins.forEach((x, i) => { if (x.t + 2 < a || x.t > b) return; const row = i % 2, y = ch.h - ch.m.b - 9 - row * 6; ctx.fillStyle = x.used ? C.g : x.st === "ok" ? "#7CC8BD" : x.st === "otot" ? C.orange : C.red; ctx.fillRect(ch.X(x.t) + 1, y, ch.X(x.t + 2) - ch.X(x.t) - 2, 4); }))}],
        extraBottom: (root, api) => { root.innerHTML = `${legendRow([[C.g, "dipakai (N)"], ["#7CC8BD", "bersih, tidak terpilih"], [C.orange, "terkena otot"], [C.red, "ptp > T"]])}<div class="info" data-w style="margin-top:8px"></div>`;
          api._w = () => { const ws = cur(D.t0 + api.p); $("[data-w]", root).innerHTML = ws.length ? ws.map(x => `Jendela <b>${fmt(x.t, 0)}–${fmt(x.t + 2, 0)} s</b> (${A.CN[x.k].toLowerCase()}): ptp = ${fmt(x.ptp, 1)} µV ${x.ptp > w.T ? ">" : "≤"} T → <b style="color:${x.used ? C.g : x.st === "ok" ? "#2F8F83" : x.st === "otot" ? C.orange : C.red}">${x.used ? "dipakai" : x.st === "ok" ? "bersih, tidak terpilih" : x.st === "otot" ? "dibuang (otot)" : "dibuang (ptp > T)"}</b>`).join("<br>") : "Penunjuk berada di luar blok (transisi atau jeda), jadi tidak ada jendela."; }; },
        onDraw: api => api._w && api._w(),
        note: "Jendela digeser 1 detik sehingga saling tumpang tindih (dua baris bar di dasar panel). Bagian yang hilang dari panel bawah tidak ikut dihitung spektrumnya."});
    }
  }

  G.Cmp = {step, decode};
})(window);
