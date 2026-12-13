/* app.js — tampilan web. Lima halaman: Beranda, Proses 1 file, Matriks, Statistik, Kesimpulan. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fmt = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? "–" : Number(x).toFixed(d).replace(".", ","));
  const fmtP = (p) => (!Number.isFinite(p) ? "–" : p < 0.001 ? "< 0,001" : fmt(p, 3));
  const pTxt = (p) => (p < 0.001 ? "p < 0,001" : "p = " + fmtP(p));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms = 3200) => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), ms); };
  const tunggu = () => new Promise((r) => setTimeout(r, 30));

  const KOND = ["EC", "EO", "VID", "TASK"];
  const KNAMA = { EC: "Mata tertutup", EO: "Mata terbuka", VID: "Menonton video", TASK: "Tugas kognitif" };
  const KFILE = { EC: "RestingState", EO: "RestingState", VID: "DespicableMe", TASK: "contrastChangeDetection_run-1" };
  const KW = { EC: "#6250d6", EO: "#2a78d6", VID: "#eb6834", TASK: "#1baf7a" };
  const UKURAN = [
    { id: "TBR", nama: "TBR (theta ÷ beta)", k: "TBR", d: 3 },
    { id: "theta_abs", nama: "Theta absolut (µV²)", k: "daya theta absolut", d: 2 },
    { id: "theta_rel", nama: "Theta relatif (%)", k: "daya theta relatif", d: 1 },
    { id: "alpha_abs", nama: "Alfa absolut (µV²)", k: "daya alfa absolut", d: 2 },
    { id: "alpha_rel", nama: "Alfa relatif (%)", k: "daya alfa relatif", d: 1 },
    { id: "beta_abs", nama: "Beta absolut (µV²)", k: "daya beta absolut", d: 2 },
    { id: "beta_rel", nama: "Beta relatif (%)", k: "daya beta relatif", d: 1 },
  ];
  const UK = Object.fromEntries(UKURAN.map((u) => [u.id, u]));
  const SUBBAND = [["theta", "Theta 4–8 Hz"], ["alpha", "Alfa 8–13 Hz"], ["beta", "Beta 13–30 Hz"]];
  const JENIS = [["abs", "Absolut"], ["rel", "Relatif"]];
  const PASANGAN = [["EC", "EO"], ["EC", "VID"], ["EC", "TASK"], ["EO", "VID"], ["EO", "TASK"], ["VID", "TASK"]];
  const ALPHA = 0.05;

  // ================================================================ GRAFIK
  function niceTicks(a, b, n = 5) {
    const span = b - a; if (!(span > 0)) return [a];
    const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || 10 * mag;
    const out = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function canvas(cv, h) {
    cv.style.height = h + "px";
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: r.width, h };
  }
  const FONT = (s = 11.5, w = 500) => `${w} ${s}px 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif`;
  // o: {h, series:[{x,y,c,w,dash}], xr, yr, log, xlab, ylab, bands:[{a,b,c,t}]}
  function plot(cv, o) {
    const { ctx, w, h } = canvas(cv, o.h || 220), m = { l: 54, r: 12, t: 12, b: 34 };
    const tf = o.log ? (v) => Math.log10(Math.max(v, 1e-6)) : (v) => v;
    const xs = o.series.flatMap((s) => s.x), ys = o.series.flatMap((s) => s.y.map(tf)).filter(Number.isFinite);
    const xr = o.xr || [Math.min(...xs), Math.max(...xs)];
    let yr = o.yr || [Math.min(...ys), Math.max(...ys)];
    if (!o.yr) { const p = (yr[1] - yr[0]) * 0.06 || 1; yr = [yr[0] - p, yr[1] + p]; }
    const X = (v) => m.l + ((v - xr[0]) / (xr[1] - xr[0])) * (w - m.l - m.r);
    const Y = (v) => h - m.b - ((v - yr[0]) / (yr[1] - yr[0])) * (h - m.t - m.b);
    ctx.clearRect(0, 0, w, h); ctx.font = FONT();
    (o.bands || []).forEach((b) => { ctx.fillStyle = b.c; ctx.fillRect(X(b.a), m.t, X(b.b) - X(b.a), h - m.t - m.b); if (b.t) { ctx.fillStyle = "#4A4A4A"; ctx.font = FONT(11, 700); ctx.textAlign = "center"; ctx.fillText(b.t, (X(b.a) + X(b.b)) / 2, m.t + 12); ctx.font = FONT(); } });
    const yt = o.log ? niceTicks(Math.ceil(yr[0]), Math.floor(yr[1]), 4).filter((v) => Number.isInteger(v)) : niceTicks(yr[0], yr[1], 4);
    yt.forEach((v) => { ctx.strokeStyle = "#EEF0EF"; ctx.beginPath(); ctx.moveTo(m.l, Y(v)); ctx.lineTo(w - m.r, Y(v)); ctx.stroke(); ctx.fillStyle = "#7A7F7C"; ctx.textAlign = "right"; ctx.fillText(o.log ? (v >= -2 && v <= 3 ? fmt(10 ** v, v < 0 ? -v : 0) : "1e" + v) : fmt(v, Math.abs(yr[1] - yr[0]) < 5 ? 1 : 0), m.l - 6, Y(v) + 4); });
    niceTicks(xr[0], xr[1], 7).forEach((v) => { ctx.fillStyle = "#7A7F7C"; ctx.textAlign = "center"; ctx.fillText(fmt(v, 0), X(v), h - m.b + 15); });
    ctx.strokeStyle = "#C9CFCB"; ctx.beginPath(); ctx.moveTo(m.l, h - m.b + 0.5); ctx.lineTo(w - m.r, h - m.b + 0.5); ctx.stroke();
    if (o.xlab) { ctx.fillStyle = "#7A7F7C"; ctx.textAlign = "center"; ctx.fillText(o.xlab, (m.l + w - m.r) / 2, h - 3); }
    if (o.ylab) { ctx.save(); ctx.translate(12, (m.t + h - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillStyle = "#7A7F7C"; ctx.fillText(o.ylab, 0, 0); ctx.restore(); }
    ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t, w - m.l - m.r, h - m.t - m.b); ctx.clip();
    o.series.forEach((s) => {
      ctx.strokeStyle = s.c; ctx.lineWidth = s.w || 1.6; ctx.setLineDash(s.dash || []); ctx.globalAlpha = s.a ?? 1; ctx.lineJoin = "round"; ctx.beginPath();
      const step = Math.max(1, Math.floor(s.x.length / (w * 2)));
      for (let i = 0; i < s.x.length; i += step) { const px = X(s.x[i]), py = Y(tf(s.y[i])); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    });
    ctx.restore();
  }
  function boxplot(cv, groups, o = {}) { // groups: [{lab, c, v:[]}]
    const { ctx, w, h } = canvas(cv, o.h || 260), m = { l: 54, r: 12, t: 14, b: 34 };
    const all = groups.flatMap((g) => g.v).filter(Number.isFinite);
    let yr = [Math.min(...all), Math.max(...all)]; const p = (yr[1] - yr[0]) * 0.08 || 1; yr = [Math.max(0, yr[0] - p), yr[1] + p];
    const Y = (v) => h - m.b - ((v - yr[0]) / (yr[1] - yr[0])) * (h - m.t - m.b), bw = (w - m.l - m.r) / groups.length;
    ctx.clearRect(0, 0, w, h); ctx.font = FONT();
    niceTicks(yr[0], yr[1], 5).forEach((v) => { ctx.strokeStyle = "#EEF0EF"; ctx.beginPath(); ctx.moveTo(m.l, Y(v)); ctx.lineTo(w - m.r, Y(v)); ctx.stroke(); ctx.fillStyle = "#7A7F7C"; ctx.textAlign = "right"; ctx.fillText(fmt(v, yr[1] < 10 ? 1 : 0), m.l - 6, Y(v) + 4); });
    if (o.ylab) { ctx.save(); ctx.translate(12, (m.t + h - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillStyle = "#7A7F7C"; ctx.fillText(o.ylab, 0, 0); ctx.restore(); }
    // garis penghubung tiap anak (tipis)
    const n = groups[0].v.length;
    for (let i = 0; i < n; i++) { ctx.strokeStyle = "rgba(0,0,0,.06)"; ctx.beginPath(); groups.forEach((g, j) => { const x = m.l + bw * (j + 0.5), y = Y(g.v[i]); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
    groups.forEach((g, j) => {
      const v = g.v.filter(Number.isFinite), q1 = Stat.quantile(v, 0.25), q3 = Stat.quantile(v, 0.75), md = Stat.median(v), iqr = q3 - q1;
      const lo = Math.min(...v.filter((x) => x >= q1 - 1.5 * iqr)), hi = Math.max(...v.filter((x) => x <= q3 + 1.5 * iqr));
      const cx = m.l + bw * (j + 0.5), bx = Math.min(56, bw * 0.45);
      ctx.strokeStyle = g.c; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx, Y(lo)); ctx.lineTo(cx, Y(q1)); ctx.moveTo(cx, Y(q3)); ctx.lineTo(cx, Y(hi)); ctx.stroke();
      ctx.fillStyle = g.c + "22"; ctx.fillRect(cx - bx / 2, Y(q3), bx, Y(q1) - Y(q3)); ctx.strokeRect(cx - bx / 2, Y(q3), bx, Y(q1) - Y(q3));
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - bx / 2, Y(md)); ctx.lineTo(cx + bx / 2, Y(md)); ctx.stroke(); ctx.lineWidth = 1;
      v.forEach((x, i) => { ctx.fillStyle = g.c; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(cx + bx * 0.62 + ((i * 7) % 13) - 6, Y(x), 2.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1; });
      ctx.fillStyle = "#1C1C1C"; ctx.font = FONT(12, 700); ctx.textAlign = "center"; ctx.fillText(g.lab, cx, h - m.b + 18); ctx.font = FONT();
    });
  }
  const legend = (items) => `<div class="legend">${items.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join("")}</div>`;
  const tabel = (head, rows, cls = "") => `<div class="tbl ${cls}"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr${r.hl ? ' class="hl"' : ""}>${(r.c || r).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

  // ================================================================ DATA KELOMPOK
  const DATA = { sumber: "contoh", nama: "Contoh simulasi", rows: [], catatan: [] };
  const SIMPAN = "eeg4k_hasil_proses";
  const anakTersimpan = () => { try { return JSON.parse(localStorage.getItem(SIMPAN) || "[]"); } catch { return []; } };

  function normKondisi(v) {
    const s = String(v || "").toUpperCase();
    if (/^EC\b|TERTUTUP|CLOSED/.test(s)) return "EC";
    if (/^EO\b|TERBUKA|OPEN/.test(s)) return "EO";
    if (/^VID|VIDEO|DESPICABLE/.test(s)) return "VID";
    if (/^TASK|TUGAS|CONTRAST/.test(s)) return "TASK";
    return null;
  }
  const ALIAS = { subject: "subjek", sub: "subjek", id: "subjek", participant_id: "subjek", anak: "subjek", condition: "kondisi", region: "daerah", roi: "daerah", tbr: "TBR", tbr_frontal: "TBR", alfa_abs: "alpha_abs", alfa_rel: "alpha_rel" };
  const angka = (v) => { if (typeof v === "number") return v; const s = String(v ?? "").trim().replace(/\s/g, ""); if (!s) return NaN; return Number(/,\d+$/.test(s) && !/\.\d+,/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "")); };

  const isHeader = (r) => Array.isArray(r) && r.some((c) => /^\s*(kondisi|condition)\s*$/i.test(String(c))) && r.some((c) => /^\s*(theta_abs|tbr)\s*$/i.test(String(c)));
  function dariTabel(aoa, nama) { // aoa: array baris (baris pertama = header)
    let hi = aoa.findIndex(isHeader);
    if (hi < 0) throw new Error(`Tidak menemukan kolom "kondisi" dan "theta"/"TBR" di ${nama}.`);
    const head = aoa[hi].map((h) => { const k = String(h).trim().toLowerCase().replace(/[\s-]+/g, "_"); return ALIAS[k] || (k === "tbr" ? "TBR" : k); });
    const col = (k) => head.indexOf(k);
    const rows = [], catatan = []; let dilewati = 0, beda = 0;
    aoa.slice(hi + 1).forEach((r) => {
      if (!r || !r.length) return;
      if (col("daerah") >= 0 && !/frontal/i.test(String(r[col("daerah")]))) { dilewati++; return; }
      const k = normKondisi(r[col("kondisi")]), sub = String(r[col("subjek")] ?? "").trim();
      if (!k || !sub) return;
      const o = { subjek: sub, kondisi: k };
      ["delta_abs", "delta_rel", "theta_abs", "theta_rel", "alpha_abs", "alpha_rel", "beta_abs", "beta_rel", "TBR"].forEach((c) => (o[c] = col(c) >= 0 ? angka(r[col(c)]) : NaN));
      if (Number.isFinite(o.theta_abs) && Number.isFinite(o.beta_abs) && o.beta_abs > 0) {
        const t = o.theta_abs / o.beta_abs;
        if (Number.isFinite(o.TBR) && Math.abs(t - o.TBR) > 1e-3 * Math.max(1, t)) beda++;
        o.TBR = t;
      }
      rows.push(o);
    });
    if (dilewati) catatan.push(`${dilewati} baris daerah selain frontal tidak dipakai.`);
    if (beda) catatan.push(`${beda} baris punya kolom TBR yang tidak sama dengan theta_abs ÷ beta_abs. TBR dihitung ulang dari theta_abs ÷ beta_abs.`);
    if (col("alpha_abs") < 0 || rows.every((r) => !Number.isFinite(r.alpha_abs))) catatan.push("Kolom alfa kosong, jadi kolom alfa di matriks berisi tanda –.");
    return { rows, catatan };
  }
  function bacaCSV(teks) {
    const baris = teks.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
    const d = [";", "\t", ","].find((c) => baris[0].includes(c)) || ",";
    return baris.map((l) => l.split(d).map((c) => c.replace(/^"|"$/g, "")));
  }
  async function muatFile(file) {
    let aoa;
    if (/\.csv$|\.tsv$|\.txt$/i.test(file.name)) aoa = bacaCSV(await file.text());
    else {
      if (!window.XLSX) throw new Error("Pembaca Excel belum termuat (butuh internet). Simpan file sebagai .csv lalu coba lagi.");
      const wb = XLSX.read(await file.arrayBuffer());
      const cocok = wb.SheetNames.map((n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" })).find((a) => a.some((r) => isHeader(r)));
      if (!cocok) throw new Error("Tidak ada sheet dengan kolom kondisi dan theta/TBR.");
      aoa = cocok;
    }
    const { rows, catatan } = dariTabel(aoa, file.name);
    pakaiData("file", file.name, rows, catatan);
  }
  function pakaiData(sumber, nama, rows, catatan = []) {
    Object.assign(DATA, { sumber, nama, rows, catatan });
    HASIL.stat = {}; HASIL.semua = null;
    renderBeranda(); renderMatriks(); renderStatistik(); renderKesimpulan();
  }
  function pakaiContoh() {
    const { rows } = dariTabel([CONTOH.kolom, ...CONTOH.baris], "contoh");
    pakaiData("contoh", "Contoh simulasi", rows, ["Ini data SIMULASI untuk mencoba alur. Muat file hasil kelompok sebelum dipakai di laporan."]);
  }

  // data siap uji: hanya anak yang punya 4 kondisi lengkap
  function siap() {
    const by = new Map();
    DATA.rows.forEach((r) => { if (!by.has(r.subjek)) by.set(r.subjek, {}); by.get(r.subjek)[r.kondisi] = r; });
    const lengkap = [], kurang = [];
    by.forEach((v, s) => (KOND.every((k) => v[k] && Number.isFinite(v[k].TBR)) ? lengkap : kurang).push(s));
    lengkap.sort();
    const M = (uk) => lengkap.map((s) => KOND.map((k) => by.get(s)[k][uk]));
    return { by, subs: lengkap, kurang, M };
  }

  // ================================================================ BERANDA
  function kepala(judul, sub) {
    return `<div class="hero small"><div class="brand"><span class="logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M2 12h4l3-8 4 16 3-8h6"/></svg></span>EEG 4 Kondisi<span class="tag">Kelompok 3 · HBN-EEG</span></div><h1>${judul}</h1><div class="sub">${sub}</div></div>`;
  }
  function headSVG() {
    const pos = { Fz: [0, -0.42], F3: [-0.36, -0.38], F4: [0.36, -0.38], Cz: [0, 0], C3: [-0.48, 0], C4: [0.48, 0], Pz: [0, 0.42], P3: [-0.36, 0.38], P4: [0.36, 0.38], O1: [-0.2, 0.78], Oz: [0, 0.82], O2: [0.2, 0.78] };
    const dots = Object.entries(pos).map(([n, [x, y]]) => { const f = ["Fz", "F3", "F4"].includes(n); return `<circle cx="${100 + x * 80}" cy="${100 + y * 80}" r="${f ? 11 : 8}" fill="${f ? "#00AA13" : "#E4E7E5"}"/><text x="${100 + x * 80}" y="${100 + y * 80 + 3.5}" font-size="${f ? 9 : 8}" font-weight="700" text-anchor="middle" fill="${f ? "#fff" : "#7A7F7C"}">${n}</text>`; }).join("");
    return `<svg viewBox="0 0 200 200" width="190" height="190" aria-label="Posisi kanal frontal"><path d="M88 22 L100 6 L112 22" fill="none" stroke="#C9CFCB" stroke-width="2"/><circle cx="100" cy="100" r="80" fill="#fff" stroke="#C9CFCB" stroke-width="2"/>${dots}</svg>`;
  }
  function renderBeranda() {
    const s = siap(), simu = DATA.sumber === "contoh";
    $("#beranda").innerHTML = `
      <div class="hero"><div class="brand"><span class="logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M2 12h4l3-8 4 16 3-8h6"/></svg></span>EEG 4 Kondisi<span class="tag">Kelompok 3 · OpenNeuro ds005508</span></div>
        <h1>Rasio Theta/Beta (TBR) Frontal Remaja pada Empat Kondisi</h1>
        <div class="sub">Analisis spektral sinyal EEG remaja 12–17 tahun saat mata tertutup, mata terbuka, menonton video, dan mengerjakan tugas kognitif di layar. Data Healthy Brain Network, daerah frontal (Fz, F3, F4).</div></div>
      <div class="quick">
        <div class="stats">
          <div class="stat"><div class="v g">${s.subs.length || "–"}</div><div class="l">anak lengkap 4 kondisi ${simu ? '<span class="pill sim">simulasi</span>' : ""}</div></div>
          <div class="stat"><div class="v">4 · 3</div><div class="l">kondisi dari 3 file rekaman</div></div>
          <div class="stat"><div class="v">Frontal</div><div class="l">Fz, F3, F4</div></div>
        </div>
        <div class="qa">
          <button data-go="proses"><span class="ic" style="background:#00AA13"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16"/></svg></span>Proses 1 file</button>
          <button data-go="matriks"><span class="ic" style="background:#2a78d6"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg></span>Matriks</button>
          <button data-go="statistik"><span class="ic" style="background:#6250d6"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span>Statistik</button>
          <button data-go="kesimpulan"><span class="ic" style="background:#eb6834"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg></span>Kesimpulan</button>
        </div>
      </div>

      <div class="sect"><h2>Alur kerja</h2><span class="s">setiap langkah punya tombol sendiri</span></div>
      <div class="wrap"><div class="card">
        <h3>Satu file EEG</h3><p class="cap">Halaman Proses 1 file</p>
        <div class="flow"><span class="f">1. Unggah</span><span class="a">→</span><span class="f">2. Bandpass 1–40 Hz</span><span class="a">→</span><span class="f">3. Pilih kondisi & kanal</span><span class="a">→</span><span class="f">4. Referensi rata-rata</span><span class="a">→</span><span class="f">5. ICA</span><span class="a">→</span><span class="f">6. Jendela 2 detik</span><span class="a">→</span><span class="f">7. PSD Welch</span><span class="a">→</span><span class="f">8. Daya pita & TBR</span></div>
        <h3 style="margin-top:16px">Semua anak</h3><p class="cap">Halaman Matriks, Statistik, dan Kesimpulan</p>
        <div class="flow"><span class="f s">Matriks 27 × 3 × 2 = 162 kolom</span><span class="a">→</span><span class="f s">A. Shapiro-Wilk</span><span class="a">→</span><span class="f s">B. Friedman</span><span class="a">→</span><span class="f s">C. Wilcoxon + Bonferroni</span><span class="a">→</span><span class="f s">Kesimpulan</span></div>
      </div></div>

      <div class="sect"><h2>Data dan kanal yang dipakai</h2></div>
      <div class="grid2">
        <div class="card"><h3>Tiga file, empat kondisi</h3><p class="cap">Dari 12 file per anak, kelompok kami memakai 3</p>
          ${tabel(["Kondisi", "File", "Cara diambil"], [
            [`<span class="dot" style="background:${KW.EC}"></span> Mata tertutup (EC)`, "RestingState", "penanda tutup mata (30)"],
            [`<span class="dot" style="background:${KW.EO}"></span> Mata terbuka (EO)`, "RestingState", "penanda buka mata (20)"],
            [`<span class="dot" style="background:${KW.VID}"></span> Menonton video (VID)`, "DespicableMe", "video_start sampai video_stop"],
            [`<span class="dot" style="background:${KW.TASK}"></span> Tugas kognitif (TASK)`, "contrastChangeDetection_run-1", "trial pertama sampai terakhir"],
          ])}
          <p class="note" style="margin-top:8px">Keempat kondisi direkam pada anak yang sama, jadi datanya berpasangan.</p>
        </div>
        <div class="card"><h3>Kenapa daerah frontal</h3><p class="cap">Pilihan kelompok, ditetapkan sebelum melihat hasil</p>
          <div class="row" style="align-items:flex-start;flex-wrap:nowrap;gap:14px">
            <div>${headSVG()}</div>
            <div>
              <p><b>Kanal:</b> Fz, F3, F4 (pada alat EGI: E11, E24, E124). Nilai ketiganya dirata-rata.</p>
              <ul><li>Theta di dahi berkaitan dengan kontrol perhatian dan memori kerja.</li><li>Banyak penelitian TBR memakai Fz atau daerah depan.</li><li>Dipilih sebelum analisis, jadi bukan dipilih karena hasilnya bagus.</li></ul>
              <p class="note">Kelemahan: dekat mata dan otot dahi, jadi rawan gangguan kedipan. Karena itu ICA dijalankan sebelum PSD.</p>
            </div>
          </div>
        </div>
      </div>`;
    hubungkanGo($("#beranda"));
  }

  // ================================================================ PROSES 1 FILE
  const P = {};
  const LANGKAH = [
    { tt: "Unggah file EEG", ds: "Pilih .set dan _events.tsv satu rekaman" },
    { tt: "Bandpass 1–40 Hz", ds: "Buang geseran lambat, listrik 60 Hz, dan derau otot" },
    { tt: "Pilih kondisi dan kanal", ds: "Klik bagian yang dipakai" },
    { tt: "Kanal buruk dan referensi rata-rata", ds: "Tandai kanal rusak, lalu samakan titik acuan" },
    { tt: "ICA", ds: "Pisahkan dan buang komponen kedipan mata" },
    { tt: "Potong jendela 2 detik", ds: "Buang potongan yang amplitudonya terlalu besar" },
    { tt: "PSD metode Welch", ds: "Ubah sinyal menjadi kekuatan tiap frekuensi" },
    { tt: "Daya pita dan TBR", ds: "Hitung theta, alfa, beta, dan TBR" },
  ];
  function renderProses() {
    $("#proses").innerHTML = kepala("Proses 1 file EEG", "Unggah satu rekaman, lalu jalankan tiap langkah dengan tombolnya. Semua dihitung di browser, file tidak dikirim ke mana pun.") +
      `<div class="wrap" style="margin-top:18px">${LANGKAH.map((l, i) => `<div class="step kunci" id="s${i + 1}"><div class="hd"><span class="no">${i + 1}</span><div><div class="tt">${l.tt}</div><div class="ds">${l.ds}</div></div><span class="st">Terkunci</span></div><div class="bd"></div></div>`).join("")}</div>`;
    bukaLangkah(1);
  }
  function statusLangkah(n, st) {
    const el = $("#s" + n); el.classList.remove("kunci", "aktif", "selesai"); el.classList.add(st);
    $(".st", el).textContent = { kunci: "Terkunci", aktif: "Belum dijalankan", selesai: "Selesai" }[st];
  }
  function bukaLangkah(n) {
    for (let i = n + 1; i <= 8; i++) { statusLangkah(i, "kunci"); $("#s" + i + " .bd").innerHTML = ""; }
    statusLangkah(n, "aktif");
    const bd = $("#s" + n + " .bd"); bd.innerHTML = ""; BODY[n](bd);
    if (n > 1) $("#s" + n).scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function selesai(n, bd) {
    statusLangkah(n, "selesai");
    if (n < 8) { const b = document.createElement("div"); b.className = "row"; b.innerHTML = `<button class="btn next">Lanjut ke langkah ${n + 1} →</button>`; $(".out", bd).appendChild(b); $("button", b).onclick = () => bukaLangkah(n + 1); }
  }
  async function jalankan(btn, n, bd, fn) {
    const out = $(".out", bd), teks = btn.innerHTML; btn.disabled = true; out.innerHTML = `<div class="box">Sedang menghitung …</div>`;
    const say = (m) => { out.firstChild && (out.firstChild.textContent = m); };
    try { await tunggu(); await fn(out, say); selesai(n, bd); } catch (e) { console.error(e); out.innerHTML = `<div class="box bad">${esc(e.message || e)}</div>`; }
    btn.disabled = false; btn.innerHTML = teks;
  }
  const potong = (x, fs, t0, dur) => { const a = Math.max(0, Math.round(t0 * fs)), b = Math.min(x.length, a + Math.round(dur * fs)); const y = Array.from(x.subarray(a, b)); const m = y.reduce((s, v) => s + v, 0) / y.length; return { x: y.map((_, i) => t0 + i / fs), y: y.map((v) => v - m) }; };
  const awalTampil = () => { const s = P.rec.segs.find((x) => x.k === "EO") || P.rec.segs[0]; return s ? s.a + 2 : 30; };

  const BODY = {
    1(bd) {
      bd.innerHTML = `<p class="why">Pilih file <b>.set</b> beserta <b>_events.tsv</b> dari satu rekaman (RestingState, DespicableMe, atau contrastChangeDetection_run-1). Keterangan file langsung muncul setelah dipilih.</p>
        <div class="row"><label class="btn go file">Pilih file<input type="file" multiple accept=".set,.fdt,.tsv" id="inpFile"></label><span class="note">Boleh pilih beberapa file sekaligus (Ctrl/Cmd + klik).</span></div><div class="out"></div>`;
      $("#inpFile").onchange = async (e) => {
        const out = $(".out", bd); out.innerHTML = `<div class="box">Membaca file …</div>`;
        Object.keys(P).forEach((k) => delete P[k]);
        try {
          await tunggu();
          const rec = (P.rec = await Engine.load(e.target.files));
          const jumlah = {}; rec.segs.forEach((s) => (jumlah[s.k] = (jumlah[s.k] || 0) + 1));
          const fset = new Set(rec.frontal.map((c) => c.i));
          out.innerHTML = `
            <div class="kpis">
              <div class="kpi" style="grid-column:1/-1"><div class="v" style="font-size:14px">${esc(rec.file)}</div><div class="l">nama file</div></div>
              <div class="kpi"><div class="v">${esc(rec.sub)}</div><div class="l">anak</div></div>
              <div class="kpi"><div class="v">${esc(rec.roleNama)}</div><div class="l">jenis rekaman</div></div>
              <div class="kpi"><div class="v">${rec.nch}</div><div class="l">jumlah kanal</div></div>
              <div class="kpi"><div class="v">${fmt(rec.fs, 0)} Hz</div><div class="l">sampling rate</div></div>
              <div class="kpi"><div class="v">${fmt(rec.dur, 1)} s</div><div class="l">durasi (${fmt(rec.dur / 60, 1)} menit)</div></div>
              <div class="kpi"><div class="v">${fmt(rec.size / 1048576, 1)} MB</div><div class="l">ukuran file</div></div>
              <div class="kpi"><div class="v">${rec.events.length}</div><div class="l">penanda di ${esc(rec.evFile || "(belum ada _events.tsv)")}</div></div>
            </div>
            ${rec.segErr ? `<div class="box warn">${esc(rec.segErr)}</div>` : `<div class="box ok">Kondisi ditemukan: ${Object.entries(jumlah).map(([k, n]) => `<b>${KNAMA[k]}</b> (${n} blok)`).join(", ")}.</div>`}
            <div><b style="font-size:13.5px">Daftar kanal</b> <span class="note">(hijau = kanal frontal Fz, F3, F4)</span><div class="chips" style="margin-top:6px">${rec.labels.map((l, i) => `<span class="${fset.has(i) ? "f" : ""}">${esc(l)}${fset.has(i) ? " · " + rec.frontal.find((c) => c.i === i).nama : ""}</span>`).join("")}</div></div>
            ${rec.frontal.length ? "" : `<div class="box bad">Kanal frontal (E11/E24/E124 atau Fz/F3/F4) tidak ditemukan.</div>`}`;
          if (!rec.segErr && rec.frontal.length) selesai(1, bd);
        } catch (err) { console.error(err); out.innerHTML = `<div class="box bad">${esc(err.message || err)}</div>`; }
      };
    },
    2(bd) {
      bd.innerHTML = `<p class="why">Filter ini meloloskan frekuensi 1–40 Hz saja. Di bawah 1 Hz ada geseran lambat (keringat, gerak kabel). Di atas 40 Hz ada listrik 60 Hz dan derau otot. Filter dijalankan maju lalu mundur supaya gelombang tidak bergeser waktunya. Setelah difilter, sinyal disimpan pada 250 Hz.</p>
        <div class="row"><button class="btn go">Jalankan bandpass</button></div><div class="out"></div>`;
      $("button", bd).onclick = (e) => jalankan(e.currentTarget, 2, bd, async (out, say) => {
        P.bp = await Engine.stepBandpass(P.rec, say);
        const t0 = awalTampil(), a = potong(P.bp.rawMean, P.rec.fs, t0, 8), b = potong(P.bp.filtMean, P.bp.fs2, t0, 8);
        out.innerHTML = `<div class="box ok">Bandpass selesai pada ${P.rec.nch} kanal. Contoh di bawah adalah rata-rata kanal frontal.</div>
          <div><b style="font-size:13.5px">Sinyal 8 detik</b>${legend([["#9aa19d", "sebelum"], ["#00AA13", "sesudah bandpass"]])}<canvas id="c2a"></canvas></div>
          <div><b style="font-size:13.5px">Spektrum</b>${legend([["#9aa19d", "sebelum"], ["#00AA13", "sesudah"]])}<canvas id="c2b"></canvas><p class="note">Puncak di 60 Hz (listrik AS) dan bagian di atas 40 Hz turun tajam setelah filter.</p></div>`;
        plot($("#c2a"), { h: 200, series: [{ ...a, c: "#9aa19d", w: 1.2 }, { ...b, c: "#00AA13", w: 1.4 }], xlab: "waktu (detik)", ylab: "µV" });
        plot($("#c2b"), { h: 220, log: true, series: [{ x: P.bp.spec.fRaw, y: P.bp.spec.raw, c: "#9aa19d" }, { x: P.bp.spec.fFilt, y: P.bp.spec.filt, c: "#00AA13", w: 2 }], bands: [{ a: 1, b: 40, c: "rgba(0,170,19,.06)", t: "1–40 Hz" }], xlab: "frekuensi (Hz)", ylab: "daya (µV²/Hz)" });
      });
    },
    3(bd) {
      const ada = [...new Set(P.rec.segs.map((s) => s.k))];
      bd.innerHTML = `<p class="why">Klik kondisi dan kanal yang dipakai. Daerah analisis kelompok kami adalah <b>frontal</b>, jadi pilihan kanal dibatasi pada Fz, F3, F4. Daerah lain ditampilkan supaya jelas tidak dipakai.</p>
        <div><b style="font-size:13.5px">Kondisi di file ini</b><div class="pick" style="margin-top:6px">${KOND.map((k) => `<label class="${ada.includes(k) ? "" : "off"}"><input type="checkbox" name="kd" value="${k}" ${ada.includes(k) ? "checked" : "disabled"}><span class="dot" style="background:${KW[k]}"></span>${KNAMA[k]}</label>`).join("")}</div></div>
        <div style="margin-top:12px"><b style="font-size:13.5px">Kanal frontal</b><div class="pick" style="margin-top:6px">${P.rec.frontal.map((c) => `<label><input type="checkbox" name="kn" value="${c.i}" checked>${c.nama} <span class="note">(${c.egi})</span></label>`).join("")}
          <label class="off"><input type="checkbox" disabled>Sentral (Cz, C3, C4)</label><label class="off"><input type="checkbox" disabled>Parietal (Pz, P3, P4)</label><label class="off"><input type="checkbox" disabled>Oksipital (O1, Oz, O2)</label></div></div>
        <div class="row" style="margin-top:12px"><button class="btn go">Simpan pilihan</button></div><div class="out"></div>`;
      $("button.go", bd).onclick = (e) => jalankan(e.currentTarget, 3, bd, async (out) => {
        const kd = $$("input[name=kd]:checked", bd).map((x) => x.value), kn = $$("input[name=kn]:checked", bd).map((x) => +x.value);
        if (!kd.length) throw new Error("Pilih minimal satu kondisi.");
        if (!kn.length) throw new Error("Pilih minimal satu kanal frontal.");
        P.pilih = { kondisi: kd, kanal: P.rec.frontal.filter((c) => kn.includes(c.i)) };
        out.innerHTML = `<div class="box ok">Dipakai: ${kd.map((k) => KNAMA[k]).join(", ")} · kanal ${P.pilih.kanal.map((c) => c.nama).join(", ")} (dirata-rata).</div>`;
      });
    },
    4(bd) {
      bd.innerHTML = `<p class="why">Kanal yang hampir datar (SD &lt; 0,5 µV) atau jauh lebih berisik dari kanal lain ditandai buruk. Setelah itu tegangan tiap kanal dihitung ulang terhadap rata-rata semua kanal yang baik, supaya kanal Cz (acuan saat rekam) tidak lagi bernilai nol.</p>
        <div class="row"><button class="btn go">Cek kanal & ganti referensi</button></div><div class="out"></div>`;
      $("button", bd).onclick = (e) => jalankan(e.currentTarget, 4, bd, async (out) => {
        P.rf = Engine.stepReferensi(P.rec, P.bp, P.pilih.kanal);
        const buruk = P.rf.status.filter((s) => s.buruk), fb = P.rf.frontal.filter((c) => c.buruk);
        const t0 = awalTampil(), a = potong(P.rf.contohSebelum, P.bp.fs2, t0, 8), b = potong(P.rf.contohSesudah, P.bp.fs2, t0, 8);
        out.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${P.rf.nBaik}</div><div class="l">kanal baik (dipakai untuk rata-rata acuan)</div></div><div class="kpi"><div class="v">${P.rf.nBuruk}</div><div class="l">kanal buruk</div></div><div class="kpi"><div class="v">${fb.length ? fb.map((c) => c.nama).join(", ") : "tidak ada"}</div><div class="l">kanal frontal yang buruk</div></div></div>
          ${buruk.length ? `<div class="note">Kanal buruk: ${buruk.map((s) => `${esc(s.nama)} (SD ${fmt(s.sd, 1)} µV)`).join(", ")}</div>` : ""}
          ${fb.length ? `<div class="box warn">Kanal frontal yang buruk diganti rata-rata kanal frontal lain yang baik.</div>` : ""}
          <div><b style="font-size:13.5px">Frontal, 8 detik</b>${legend([["#9aa19d", "acuan Cz"], ["#00AA13", "acuan rata-rata"]])}<canvas id="c4"></canvas></div>`;
        plot($("#c4"), { h: 190, series: [{ ...a, c: "#9aa19d", w: 1.2 }, { ...b, c: "#00AA13", w: 1.4 }], xlab: "waktu (detik)", ylab: "µV" });
      });
    },
    5(bd) {
      bd.innerHTML = `<p class="why">ICA memisahkan sinyal dari kanal sekitar dahi menjadi beberapa komponen. Komponen yang bentuknya sangat mirip gerak mata (korelasi |r| ≥ 0,5 dengan kanal mata) dibuang, paling banyak 3. Langkah ini dilakukan <b>sebelum PSD</b> supaya kedipan tidak terhitung sebagai gelombang theta.</p>
        <div class="row"><button class="btn go">Jalankan ICA</button></div><div class="out"></div>`;
      $("button", bd).onclick = (e) => jalankan(e.currentTarget, 5, bd, async (out, say) => {
        P.ica = await Engine.stepICA(P.rec, P.bp, P.rf, say);
        if (P.ica.dilewati) { out.innerHTML = `<div class="box warn">${esc(P.ica.alasan)}</div>`; return; }
        const fs = P.bp.fs2, v = P.ica.veog;
        const seg = P.rec.segs.find((s) => P.pilih.kondisi.includes(s.k)) || { a: 2, b: v.length / fs - 2 };
        let iMax = Math.round(seg.a * fs);
        for (let i = Math.round(seg.a * fs); i < Math.min(v.length, Math.round(seg.b * fs)); i++) if (Math.abs(v[i]) > Math.abs(v[iMax])) iMax = i;
        const t0 = Math.max(0, iMax / fs - 4), a = potong(P.ica.sebelum, fs, t0, 8), b = potong(P.ica.sesudah, fs, t0, 8);
        out.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${P.ica.nKanal}</div><div class="l">kanal masuk ICA</div></div><div class="kpi"><div class="v">${P.ica.nKomp}</div><div class="l">komponen</div></div><div class="kpi"><div class="v">${P.ica.buang.length}</div><div class="l">komponen mata dibuang</div></div></div>
          ${tabel(["Komponen", "r dengan gerak mata naik-turun", "r dengan gerak mata kiri-kanan", "Keputusan"], P.ica.komp.slice().sort((x, y) => y.absR - x.absR).slice(0, 6).map((k) => ({ hl: k.dibuang, c: [`#${k.j + 1}`, fmt(k.rV, 2), fmt(k.rH, 2), k.dibuang ? "dibuang" : "disimpan"] })))}
          <p class="note">Tabel menampilkan 6 komponen yang paling mirip gerak mata.</p>
          <div><b style="font-size:13.5px">Frontal di sekitar kedipan terbesar</b>${legend([["#9aa19d", "sebelum ICA"], ["#00AA13", "sesudah ICA"]])}<canvas id="c5"></canvas></div>`;
        plot($("#c5"), { h: 210, series: [{ ...a, c: "#9aa19d", w: 1.3 }, { ...b, c: "#00AA13", w: 1.6 }], xlab: "waktu (detik)", ylab: "µV" });
      });
    },
    6(bd) {
      bd.innerHTML = `<p class="why">Sinyal tiap kondisi dipotong menjadi jendela 2 detik yang bergeser 1 detik. Jendela dibuang kalau rentang tegangannya melebihi batas T = min(200 µV, median + 5 × 1,4826 × MAD). Jumlah jendela tiap kondisi disamakan (N) dan diambil merata sepanjang rekaman.</p>
        <div class="row"><span class="note">N per kondisi</span><input type="number" id="inpN" min="5" placeholder="otomatis"><button class="btn go">Potong & saring jendela</button></div>
        <p class="note">Kosongkan N untuk memakai jumlah terkecil di file ini. Supaya 4 kondisi setara, isi N yang sama untuk ketiga file satu anak.</p><div class="out"></div>`;
      $("button", bd).onclick = (e) => jalankan(e.currentTarget, 6, bd, async (out) => {
        P.ep = Engine.stepEpoch(P.rec, P.bp, P.ica.sinyal, P.rf.frontal, P.pilih.kondisi);
        const Nm = +$("#inpN", bd).value;
        if (Nm > 0) {
          const kurang = P.pilih.kondisi.filter((k) => P.ep.per[k].bersih < Nm);
          if (kurang.length) throw new Error(`N = ${Nm} terlalu besar. Jendela bersih ${kurang.map((k) => `${KNAMA[k]} hanya ${P.ep.per[k].bersih}`).join(", ")}.`);
          P.pilih.kondisi.forEach((k) => { const ok = P.ep.wins.filter((w) => w.k === k && w.ok), pick = new Set(Array.from({ length: Nm }, (_, j) => ok[Math.floor(((j + 0.5) * ok.length) / Nm)])); ok.forEach((w) => (w.dipakai = pick.has(w))); P.ep.per[k].dipakai = Nm; });
          P.ep.N = Nm;
        }
        out.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${fmt(P.ep.T, 1)} µV</div><div class="l">batas amplitudo T</div></div><div class="kpi"><div class="v">${P.ep.N}</div><div class="l">jendela dipakai per kondisi</div></div></div>
          ${tabel(["Kondisi", "Jendela total", "Lolos batas", "Dibuang", "Dipakai"], P.pilih.kondisi.map((k) => { const p = P.ep.per[k]; return [`<span class="dot" style="background:${KW[k]}"></span> ${KNAMA[k]}`, p.total, p.bersih, p.total - p.bersih, p.dipakai]; }))}
          <div><b style="font-size:13.5px">Letak jendela sepanjang rekaman</b>${legend([["#00AA13", "dipakai"], ["#C9CFCB", "lolos, tidak dipakai"], ["#d63b3a", "dibuang"]])}<canvas id="c6"></canvas></div>`;
        const cv = $("#c6"), kd = P.pilih.kondisi, { ctx, w } = canvas(cv, 26 * kd.length + 26), dur = P.rec.dur;
        ctx.font = FONT(11.5, 700);
        kd.forEach((k, r) => { ctx.fillStyle = "#4A4A4A"; ctx.fillText(k, 0, 18 + r * 26); P.ep.wins.filter((x) => x.k === k).forEach((x) => { ctx.fillStyle = !x.ok ? "#d63b3a" : x.dipakai ? "#00AA13" : "#C9CFCB"; ctx.fillRect(44 + (x.t / dur) * (w - 50), 6 + r * 26, Math.max(1.5, (1 / dur) * (w - 50)), 16); }); });
        ctx.fillStyle = "#7A7F7C"; ctx.font = FONT(11); ctx.fillText("0 s", 44, 26 * kd.length + 20); ctx.textAlign = "right"; ctx.fillText(fmt(dur, 0) + " s", w - 4, 26 * kd.length + 20);
      });
    },
    7(bd) {
      bd.innerHTML = `<p class="why">Setiap jendela 2 detik dikalikan jendela Hann, diubah ke frekuensi, lalu hasil semua jendela dirata-rata (metode Welch). Hasilnya kurva kekuatan tiap frekuensi dengan jarak titik 0,5 Hz.</p>
        <div class="row"><button class="btn go">Hitung PSD</button></div><div class="out"></div>`;
      $("button", bd).onclick = (e) => jalankan(e.currentTarget, 7, bd, async (out, say) => {
        P.ps = await Engine.stepPSD(P.bp, P.ica.sinyal, P.rf.frontal, P.ep, P.pilih.kondisi, say);
        out.innerHTML = `<div>${legend(P.pilih.kondisi.map((k) => [KW[k], KNAMA[k]]))}<canvas id="c7"></canvas><p class="note">Area ungu = theta (4–8 Hz), area kuning = beta (13–30 Hz). Sumbu tegak memakai skala log.</p></div>`;
        plot($("#c7"), { h: 260, log: true, xr: [1, 40], series: P.pilih.kondisi.map((k) => ({ x: P.ps.freqs, y: P.ps.psd[k], c: KW[k], w: 2 })), bands: [{ a: 4, b: 8, c: "rgba(98,80,214,.10)", t: "theta" }, { a: 13, b: 30, c: "rgba(237,161,0,.10)", t: "beta" }], xlab: "frekuensi (Hz)", ylab: "daya (µV²/Hz)" });
      });
    },
    8(bd) {
      bd.innerHTML = `<p class="why">Daya satu pita = jumlah nilai PSD di rentang pita × 0,5 Hz. Daya relatif = daya pita ÷ daya total 1–40 Hz × 100%. TBR = daya theta ÷ daya beta.</p>
        <div class="formula">TBR = P(theta 4–8 Hz) ÷ P(beta 13–30 Hz)</div>
        <div class="row" style="margin-top:12px"><button class="btn go">Hitung daya pita & TBR</button></div><div class="out"></div>`;
      $("button", bd).onclick = (e) => jalankan(e.currentTarget, 8, bd, async (out) => {
        P.ft = Engine.stepFitur(P.ps, P.pilih.kondisi);
        const kd = P.pilih.kondisi;
        out.innerHTML = tabel(["Ukuran", ...kd.map((k) => KNAMA[k])], [
          ...["delta", "theta", "alpha", "beta"].flatMap((b) => [[`${b === "alpha" ? "Alfa" : b[0].toUpperCase() + b.slice(1)} absolut (µV²)`, ...kd.map((k) => fmt(P.ft[k][b + "_abs"], 2))], [`${b === "alpha" ? "Alfa" : b[0].toUpperCase() + b.slice(1)} relatif (%)`, ...kd.map((k) => fmt(P.ft[k][b + "_rel"], 1))]]),
          { hl: true, c: ["<b>TBR</b>", ...kd.map((k) => `<b>${fmt(P.ft[k].TBR, 3)}</b>`)] },
        ]) + `<div class="row"><button class="btn go" id="btnSimpan">Tambahkan ke data kelompok</button><button class="btn" id="btnCSV">Unduh CSV anak ini</button></div><div class="note" id="infoSimpan"></div>`;
        const baris = kd.map((k) => ({ subjek: P.rec.sub, kondisi: k, ...Object.fromEntries(Object.entries(P.ft[k]).filter(([c]) => c !== "total")) }));
        $("#btnSimpan").onclick = () => {
          const ada = anakTersimpan().filter((r) => !(r.subjek === P.rec.sub && kd.includes(r.kondisi)));
          const semua = [...ada, ...baris]; localStorage.setItem(SIMPAN, JSON.stringify(semua));
          const nAnak = new Set(semua.map((r) => r.subjek)).size;
          $("#infoSimpan").textContent = `Tersimpan di browser ini. Sekarang ada ${nAnak} anak (${semua.length} baris). Buka halaman Matriks, lalu klik "Pakai hasil Proses 1 file".`;
          renderMatriks();
        };
        $("#btnCSV").onclick = () => unduh(`${P.rec.sub}_${P.rec.role}_frontal.csv`, keCSV(baris));
      });
    },
  };

  // ================================================================ MATRIKS
  function keCSV(rows) {
    const k = ["subjek", "kondisi", "delta_abs", "delta_rel", "theta_abs", "theta_rel", "alpha_abs", "alpha_rel", "beta_abs", "beta_rel", "TBR"];
    return [k.join(","), ...rows.map((r) => k.map((c) => (typeof r[c] === "number" ? (Number.isFinite(r[c]) ? r[c].toFixed(6) : "") : r[c])).join(","))].join("\n");
  }
  function unduh(nama, isi, tipe = "text/csv") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([isi], { type: tipe })); a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function sumberHTML() {
    const nProses = new Set(anakTersimpan().map((r) => r.subjek)).size;
    const pill = DATA.sumber === "contoh" ? `<span class="pill sim">Contoh simulasi</span>` : DATA.sumber === "file" ? `<span class="pill ok">File: ${esc(DATA.nama)}</span>` : `<span class="pill ok">Hasil Proses 1 file</span>`;
    return `<div class="card"><h3>Sumber data ${pill}</h3><p class="cap">Format: satu baris per anak per kondisi, kolom subjek, kondisi, theta_abs, theta_rel, alpha_abs, alpha_rel, beta_abs, beta_rel (TBR dihitung ulang). <a href="./data/contoh_format_hasil.csv" download>Contoh format</a></p>
      <div class="row"><label class="btn go file">Muat file hasil (.xlsx / .csv)<input type="file" accept=".xlsx,.xls,.csv" class="inpGrup"></label>
      <button class="btn btnProses" ${nProses ? "" : "disabled"}>Pakai hasil Proses 1 file (${nProses} anak)</button>
      <button class="btn btnContoh">Pakai contoh simulasi</button></div></div>`;
  }
  function hubungkanSumber(el) {
    $$(".inpGrup", el).forEach((inp) => (inp.onchange = async (e) => { try { await muatFile(e.target.files[0]); toast("Data dimuat."); } catch (err) { toast(err.message, 6000); } }));
    $$(".btnProses", el).forEach((b) => (b.onclick = () => pakaiData("proses", "Hasil Proses 1 file", anakTersimpan())));
    $$(".btnContoh", el).forEach((b) => (b.onclick = pakaiContoh));
  }
  function cekSiapHTML(s) {
    const simu = DATA.sumber === "contoh";
    return `${simu ? `<div class="box warn"><b>Data contoh simulasi.</b> Angka di bawah bukan hasil penelitian. Muat file hasil kelompok untuk angka yang sebenarnya.</div>` : ""}
      <div class="box ${s.subs.length >= 3 ? "ok" : "bad"}">${s.subs.length >= 3 ? "✓ Siap diuji statistik:" : "Belum siap diuji:"} <b>${s.subs.length} anak</b> punya data lengkap 4 kondisi (EC, EO, VID, TASK) di daerah frontal.${s.kurang.length ? ` ${s.kurang.length} anak belum lengkap: ${s.kurang.slice(0, 8).map(esc).join(", ")}${s.kurang.length > 8 ? " …" : ""}.` : ""}</div>
      ${DATA.catatan.filter((c) => !/SIMULASI/.test(c)).map((c) => `<div class="box warn">${esc(c)}</div>`).join("")}`;
  }
  function renderMatriks() {
    const s = siap(), N = s.subs.length, nKol = N * 3 * 2;
    const nilai = (sub, k, b, j) => s.by.get(sub)[k][`${b}_${j}`];
    const head1 = s.subs.map((sub, i) => `<th colspan="6" style="text-align:center;border-left:2px solid #E4E7E5">${esc(sub)} <span class="note">(anak ${i + 1})</span></th>`).join("");
    const head2 = s.subs.map(() => SUBBAND.map(([, n]) => `<th colspan="2" style="text-align:center">${n.split(" ")[0]}</th>`).join("")).join("");
    const head3 = s.subs.map(() => SUBBAND.map(() => JENIS.map(([, n]) => `<th>${n.slice(0, 3)}</th>`).join("")).join("")).join("");
    const body = KOND.map((k) => `<tr><td><span class="dot" style="background:${KW[k]}"></span> ${KNAMA[k]}</td>${s.subs.map((sub) => SUBBAND.map(([b]) => JENIS.map(([j]) => `<td>${fmt(nilai(sub, k, b, j), j === "abs" ? 2 : 1)}</td>`).join("")).join("")).join("")}</tr>`).join("");
    $("#matriks").innerHTML = kepala("Matriks data", "Semua anak disusun menjadi satu matriks. Inilah data yang masuk ke uji statistik.") + `
      <div class="wrap" style="margin-top:18px">${sumberHTML()}${cekSiapHTML(s)}
        <div class="card"><h3>Arti ${N} × 3 × 2 = ${nKol} kolom</h3>
          <div class="formula">${N} anak × 3 subband (theta, alfa, beta) × 2 jenis daya (absolut, relatif) = ${nKol} kolom
4 baris = 4 kondisi (mata tertutup, mata terbuka, video, tugas kognitif)
Total sel = 4 × ${nKol} = ${4 * nKol} nilai</div>
          <ul><li><b>3 subband</b>: pita theta (4–8 Hz), alfa (8–13 Hz), dan beta (13–30 Hz).</li><li><b>2</b>: daya absolut (µV²) dan daya relatif (% dari total 1–40 Hz).</li><li>TBR tidak masuk 162 kolom karena dihitung dari dua kolom yang sudah ada: theta absolut ÷ beta absolut.</li><li>Untuk uji statistik, matriks ini dibaca ulang menjadi tabel ${N} baris (anak) × 4 kolom (kondisi) untuk tiap ukuran.</li></ul>
          <p class="note">Ini tafsiran kelompok atas contoh dosen "27 × 3 subband × 2 = 162". Kalau maksud dosen berbeda, cukup ubah susunan kolomnya.</p>
        </div>
        <div class="card"><div class="row" style="justify-content:space-between"><div><h3>Matriks ${KOND.length} × ${nKol}</h3><p class="cap">Geser ke kanan untuk melihat semua kolom. Kolom kosong (–) berarti nilainya tidak ada di data.</p></div><button class="btn go" id="btnXLSX">Unduh Excel (matriks + statistik)</button></div>
          ${N ? `<div class="tbl matrix"><table><thead><tr><th rowspan="3">Kondisi</th>${head1}</tr><tr>${head2}</tr><tr>${head3}</tr></thead><tbody>${body}</tbody></table></div>` : `<div class="box">Belum ada anak dengan data lengkap.</div>`}
        </div>
        <div class="card"><div class="row" style="justify-content:space-between"><div><h3>Tabel siap uji</h3><p class="cap">${N} baris anak × 4 kondisi, untuk satu ukuran</p></div><select id="selSiap">${UKURAN.map((u) => `<option value="${u.id}">${u.nama}</option>`).join("")}</select></div><div id="tblSiap"></div></div>
      </div>`;
    hubungkanSumber($("#matriks"));
    const isiSiap = () => { const u = UK[$("#selSiap").value], M = s.M(u.id); $("#tblSiap").innerHTML = tabel(["Anak", ...KOND.map((k) => KNAMA[k])], M.map((r, i) => [esc(s.subs[i]), ...r.map((v) => fmt(v, u.d))])); };
    $("#selSiap").onchange = isiSiap; isiSiap();
    $("#btnXLSX").onclick = unduhExcel;
  }

  function unduhExcel() {
    const s = siap(), N = s.subs.length;
    if (!N) return toast("Belum ada data lengkap.");
    if (!window.XLSX) { unduh("matriks_162.csv", matriksAOA(s).map((r) => r.join(",")).join("\n")); return toast("Pembaca Excel belum termuat (butuh internet). Matriks diunduh sebagai CSV."); }
    const wb = XLSX.utils.book_new(), add = (nama, aoa) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), nama);
    add("Keterangan", [
      ["Matriks data EEG 4 kondisi, daerah frontal (Fz, F3, F4)"], [`Sumber data: ${DATA.nama}${DATA.sumber === "contoh" ? " (SIMULASI, bukan hasil penelitian)" : ""}`], [],
      [`Matriks_162: ${N} anak × 3 subband (theta, alfa, beta) × 2 jenis daya (absolut µV², relatif %) = ${N * 6} kolom; 4 baris = 4 kondisi.`],
      ["Sheet TBR, theta_abs, dst.: tabel siap uji, satu baris per anak, kolom EC, EO, VID, TASK."],
      ["TBR = theta_abs ÷ beta_abs (dihitung ulang dari kolom theta dan beta)."],
      ["Statistik: Shapiro-Wilk, Friedman, Wilcoxon berpasangan (d = kondisi kedua − kondisi pertama), koreksi Bonferroni ×6, r = |Z| ÷ √N."],
      ["EC = mata tertutup, EO = mata terbuka (RestingState); VID = DespicableMe; TASK = contrastChangeDetection_run-1."],
      ...DATA.catatan.map((c) => [c]),
    ]);
    add("Matriks_162", matriksAOA(s));
    UKURAN.forEach((u) => add(u.id, [["subjek", ...KOND], ...s.M(u.id).map((r, i) => [s.subs[i], ...r.map((v) => (Number.isFinite(v) ? v : ""))])]));
    add("Statistik", statistikAOA(s));
    add("Data_asal", [["subjek", "kondisi", "delta_abs", "delta_rel", "theta_abs", "theta_rel", "alpha_abs", "alpha_rel", "beta_abs", "beta_rel", "TBR"], ...DATA.rows.map((r) => [r.subjek, r.kondisi, ...["delta_abs", "delta_rel", "theta_abs", "theta_rel", "alpha_abs", "alpha_rel", "beta_abs", "beta_rel", "TBR"].map((c) => (Number.isFinite(r[c]) ? r[c] : ""))])]);
    XLSX.writeFile(wb, `matriks_${N * 6}_kolom_dan_statistik.xlsx`);
  }
  function matriksAOA(s) {
    const h1 = ["Kondisi"], h2 = [""], h3 = [""];
    s.subs.forEach((sub) => SUBBAND.forEach(([b]) => JENIS.forEach(([j]) => { h1.push(sub); h2.push(b); h3.push(j); })));
    const nama = ["kolom", ...s.subs.flatMap((sub) => SUBBAND.flatMap(([b]) => JENIS.map(([j]) => `${sub}_${b}_${j}`)))];
    return [nama, h1, h2, h3, ...KOND.map((k) => [k, ...s.subs.flatMap((sub) => SUBBAND.flatMap(([b]) => JENIS.map(([j]) => { const v = s.by.get(sub)[k][`${b}_${j}`]; return Number.isFinite(v) ? v : ""; })))])];
  }
  function statistikAOA(s) {
    const aoa = [["Ukuran", "Uji", "Kondisi / pasangan", "Statistik", "Nilai", "p", "p Bonferroni", "Ukuran efek", "Keterangan"]];
    UKURAN.forEach((u) => {
      const h = hitungSemua(s, u.id); if (!h) { aoa.push([u.nama, "–", "", "", "", "", "", "", "data kosong"]); return; }
      KOND.forEach((k, j) => aoa.push([u.nama, "Shapiro-Wilk", k, "W", h.sw[j].W, h.sw[j].p, "", "", h.sw[j].p < ALPHA ? "tidak normal" : "normal"]));
      aoa.push([u.nama, "Friedman", "EC, EO, VID, TASK", `chi2(${h.fr.df})`, h.fr.chi2, h.fr.p, "", `W = ${h.fr.W.toFixed(3)}`, h.fr.p < ALPHA ? "signifikan" : "tidak signifikan"]);
      h.wx.forEach((w) => aoa.push([u.nama, "Wilcoxon", `${w.a}-${w.b}`, `Z (T+ = ${w.Tp}, T- = ${w.Tm})`, w.Z, w.p, w.pB, `r = ${w.r.toFixed(3)}`, w.pB < ALPHA ? "signifikan" : "tidak signifikan"]));
    });
    return aoa;
  }

  // ================================================================ STATISTIK
  const HASIL = { stat: {}, semua: null };
  function hitungSemua(s, uk) {
    const M = s.M(uk).filter((r) => r.every(Number.isFinite)); if (M.length < 3) return null;
    const col = (j) => M.map((r) => r[j]), N = M.length;
    const sw = KOND.map((_, j) => Stat.shapiro(col(j)));
    const fr = Stat.friedman(M);
    const wx = PASANGAN.map(([a, b]) => { const w = Stat.wilcoxon(col(KOND.indexOf(a)), col(KOND.indexOf(b))); return { a, b, ...w, pB: Math.min(1, 6 * w.p), r: Math.abs(w.Z) / Math.sqrt(N) }; });
    const desk = KOND.map((_, j) => { const v = col(j); return { md: Stat.median(v), q1: Stat.quantile(v, 0.25), q3: Stat.quantile(v, 0.75), mn: Math.min(...v), mx: Math.max(...v), mean: Stat.mean(v), sd: Stat.sd(v) }; });
    return { N, M, sw, fr, wx, desk };
  }
  const efek = (v) => (v < 0.1 ? "sangat kecil" : v < 0.3 ? "kecil" : v < 0.5 ? "sedang" : "besar");
  function renderStatistik() {
    const s = siap();
    $("#statistik").innerHTML = kepala("Uji statistik", "Empat kondisi dibandingkan pada anak yang sama. Jalankan tiap uji dengan tombolnya untuk melihat prosesnya.") + `
      <div class="wrap" style="margin-top:18px">${sumberHTML()}${cekSiapHTML(s)}
        <div class="card"><div class="row"><b>Ukuran yang diuji</b><select id="selUk">${UKURAN.map((u) => `<option value="${u.id}">${u.nama}</option>`).join("")}</select><span class="note">Ukuran utama: TBR frontal.</span></div></div>
        ${[["A", "Uji normalitas (Shapiro-Wilk)", "Mengecek apakah data tiap kondisi berdistribusi normal. Kalau ada yang tidak normal, dipakai uji non-parametrik."],
           ["B", "Uji Friedman", "Membandingkan 4 kondisi sekaligus. Tiap anak memberi peringkat 1–4 pada keempat kondisinya, lalu peringkat dijumlahkan."],
           ["C", "Uji Wilcoxon berpasangan + Bonferroni", "Membandingkan dua kondisi sekaligus untuk 6 pasangan. Batas p dikoreksi karena ada 6 uji."]].map(([id, t, d], i) =>
          `<div class="step ${i ? "kunci" : "aktif"}" id="u${id}"><div class="hd"><span class="no">${id}</span><div><div class="tt">${t}</div><div class="ds">${d}</div></div><span class="st">${i ? "Terkunci" : "Belum dijalankan"}</span></div><div class="bd" style="${i ? "" : "display:block"}"><div class="row"><button class="btn go" ${i ? "disabled" : ""}>Jalankan uji ${id}</button></div><div class="out"></div></div></div>`).join("")}
        <div class="card" id="hasilStat" style="display:none"></div>
      </div>`;
    hubungkanSumber($("#statistik"));
    const reset = () => renderStatistikUlang();
    $("#selUk").onchange = reset;
    const tandai = (id, st) => { const el = $("#u" + id); el.classList.remove("kunci", "aktif", "selesai"); el.classList.add(st); $(".st", el).textContent = { kunci: "Terkunci", aktif: "Belum dijalankan", selesai: "Selesai" }[st]; $(".bd", el).style.display = st === "kunci" ? "none" : "block"; $("button", el).disabled = st === "kunci"; };
    const ukur = () => UK[$("#selUk").value];
    const H = () => hitungSemua(siap(), ukur().id);
    $("#uA button").onclick = () => {
      const h = H(); if (!h) return toast("Data belum cukup untuk diuji.");
      $("#uA .out").innerHTML = `<div class="formula">H0: data berdistribusi normal. Kalau p &lt; 0,05 → tidak normal.</div>` +
        tabel(["Kondisi", "N", "W", "p", "Kesimpulan"], KOND.map((k, j) => [`<span class="dot" style="background:${KW[k]}"></span> ${KNAMA[k]}`, h.N, fmt(h.sw[j].W, 3), fmtP(h.sw[j].p), h.sw[j].p < ALPHA ? "tidak normal" : "normal"])) +
        `<div class="box ${h.sw.some((x) => x.p < ALPHA) ? "warn" : "ok"}">${h.sw.some((x) => x.p < ALPHA) ? "Ada kondisi yang tidak normal, jadi dipakai uji non-parametrik: Friedman, lalu Wilcoxon." : "Semua kondisi normal. Uji non-parametrik tetap dipakai supaya sama dengan rencana, dan karena N kecil."}</div>`;
      tandai("A", "selesai"); tandai("B", "aktif");
    };
    $("#uB button").onclick = () => {
      const h = H(); if (!h) return toast("Data ukuran ini kosong atau kurang dari 3 anak.");
      const u = ukur(), f = h.fr, R = f.R;
      $("#uB .out").innerHTML = `<div><b style="font-size:13.5px">Langkah 1. Peringkat per anak</b> <span class="note">(1 = nilai terkecil di antara 4 kondisi anak itu)</span></div>` +
        tabel(["Anak", ...KOND.map((k) => `${k} nilai`), ...KOND.map((k) => `${k} peringkat`)], h.M.map((r, i) => [esc(s.subs[i] || i + 1), ...r.map((v) => fmt(v, u.d)), ...f.ranks[i].map((v) => fmt(v, v % 1 ? 1 : 0))])) +
        `<div><b style="font-size:13.5px">Langkah 2. Jumlah peringkat tiap kondisi</b></div>
        <div class="kpis">${KOND.map((k, j) => `<div class="kpi"><div class="v" style="color:${KW[k]}">${fmt(R[j], R[j] % 1 ? 1 : 0)}</div><div class="l">R ${k} (${KNAMA[k]})</div></div>`).join("")}</div>
        <div><b style="font-size:13.5px">Langkah 3. Masukkan ke rumus</b></div>
        <div class="formula">χ²F = 12 ÷ (N × k × (k+1)) × ΣR² − 3 × N × (k+1)
    = 12 ÷ (${f.N} × ${f.k} × ${f.k + 1}) × (${R.map((v) => fmt(v, v % 1 ? 1 : 0) + "²").join(" + ")}) − 3 × ${f.N} × ${f.k + 1}
    = ${fmt(12 / (f.N * f.k * (f.k + 1)), 5)} × ${fmt(f.sumR2, 1)} − ${3 * f.N * (f.k + 1)}
    = ${fmt(f.chi2raw, 3)}${Math.abs(f.tieCorr - 1) > 1e-9 ? `\nkoreksi nilai kembar: ${fmt(f.chi2raw, 3)} ÷ ${fmt(f.tieCorr, 4)} = ${fmt(f.chi2, 3)}` : ""}
derajat bebas = k − 1 = ${f.df}  →  ${pTxt(f.p)}
Kendall W = χ² ÷ (N × (k−1)) = ${fmt(f.chi2, 3)} ÷ ${f.N * (f.k - 1)} = ${fmt(f.W, 3)}</div>
        <div class="box ${f.p < ALPHA ? "ok" : "warn"}">χ²(${f.df}) = ${fmt(f.chi2, 2)}, ${pTxt(f.p)}, W = ${fmt(f.W, 3)} (${efek(f.W)}). ${f.p < ALPHA ? "Ada perbedaan antar-kondisi. Lanjut ke Wilcoxon untuk mencari pasangan yang berbeda." : "Tidak ada perbedaan yang signifikan antar-kondisi. Wilcoxon tetap ditampilkan sebagai eksplorasi."}</div>`;
      tandai("B", "selesai"); tandai("C", "aktif");
    };
    $("#uC button").onclick = () => {
      const h = H(); if (!h) return toast("Data ukuran ini kosong atau kurang dari 3 anak.");
      const u = ukur();
      $("#uC .out").innerHTML = `<div class="formula">d = kondisi kedua − kondisi pertama   (Z positif = kondisi kedua lebih besar)
T+ = jumlah peringkat |d| yang positif, T− = yang negatif
Z = (T+ − n(n+1)/4) ÷ √(n(n+1)(2n+1)/24)
p Bonferroni = 6 × p (maks. 1), batas α = 0,05 ÷ 6 = 0,0083
r = |Z| ÷ √N, N = ${h.N}</div>` +
        tabel(["Pasangan", "Median selisih", "T+", "T−", "Z", "p", "p Bonferroni", "r", "Hasil"], h.wx.map((w) => ({ hl: w.pB < ALPHA, c: [`${w.a} → ${w.b}`, (w.medDiff > 0 ? "+" : "") + fmt(w.medDiff, u.d), fmt(w.Tp, 0), fmt(w.Tm, 0), (w.Z > 0 ? "+" : "") + fmt(w.Z, 3), fmtP(w.p), fmtP(w.pB), `${fmt(w.r, 3)} (${efek(w.r)})`, w.pB < ALPHA ? "berbeda" : "tidak berbeda"] }))) +
        `<p class="note">p dihitung ${h.wx[0].metode === "exact" ? "dengan distribusi eksak (sama dengan SciPy)" : "dengan aproksimasi normal karena ada nilai kembar atau selisih nol"}. ${h.fr.p >= ALPHA ? "Karena Friedman tidak signifikan, tabel ini hanya eksplorasi." : ""}</p>`;
      tandai("C", "selesai"); tampilHasil(h, u);
    };
  }
  function renderStatistikUlang() { const v = $("#selUk").value; renderStatistik(); $("#selUk").value = v; }
  function kalimat(h, u) {
    const f = h.fr, sig = h.wx.filter((w) => w.pB < ALPHA);
    if (f.p < ALPHA) return `Ada perbedaan ${u.k} antar-kondisi, χ²(${f.df}) = ${fmt(f.chi2, 2)}, ${pTxt(f.p)}, W = ${fmt(f.W, 3)}. ${sig.length ? "Pasangan yang berbeda setelah Bonferroni: " + sig.map((w) => `${KNAMA[w.b]} ${w.Z > 0 ? "lebih tinggi" : "lebih rendah"} dari ${KNAMA[w.a]} (p Bonferroni ${pTxt(w.pB).slice(2)}, r = ${fmt(w.r, 2)})`).join("; ") + "." : "Tidak ada pasangan yang lolos koreksi Bonferroni."}`;
    return `Tidak ditemukan perbedaan ${u.k} yang signifikan antar-kondisi, χ²(${f.df}) = ${fmt(f.chi2, 2)}, ${pTxt(f.p)}, W = ${fmt(f.W, 3)}. Artinya belum cukup bukti adanya perbedaan, bukan bukti bahwa keempat kondisi sama.`;
  }
  function tampilHasil(h, u) {
    const el = $("#hasilStat"); el.style.display = "block";
    el.innerHTML = `<h3>Hasil uji: ${u.nama}</h3><p class="cap">${h.N} anak, daerah frontal ${DATA.sumber === "contoh" ? '<span class="pill sim">simulasi</span>' : ""}</p>
      <canvas id="cBox"></canvas>
      ${tabel(["Kondisi", "Median", "Q1", "Q3", "Min – maks", "Rata-rata ± SD"], KOND.map((k, j) => { const d = h.desk[j]; return [`<span class="dot" style="background:${KW[k]}"></span> ${KNAMA[k]}`, `<b>${fmt(d.md, u.d)}</b>`, fmt(d.q1, u.d), fmt(d.q3, u.d), `${fmt(d.mn, u.d)} – ${fmt(d.mx, u.d)}`, `${fmt(d.mean, u.d)} ± ${fmt(d.sd, u.d)}`]; }))}
      <div class="box ${h.fr.p < ALPHA ? "ok" : "warn"}" style="margin-top:12px"><b>Kesimpulan:</b> ${kalimat(h, u)}</div>
      <p class="note">Median dilaporkan karena data tidak normal dan ada nilai ekstrem. Garis tipis menghubungkan nilai anak yang sama.</p>`;
    boxplot($("#cBox"), KOND.map((k, j) => ({ lab: KNAMA[k], c: KW[k], v: h.M.map((r) => r[j]) })), { ylab: u.nama });
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ================================================================ KESIMPULAN
  function renderKesimpulan() {
    const s = siap();
    $("#kesimpulan").innerHTML = kepala("Analisis semua data dan kesimpulan", "Semua ukuran diuji dengan alur yang sama, lalu kesimpulannya disusun otomatis dari angka.") + `
      <div class="wrap" style="margin-top:18px">${cekSiapHTML(s)}
        <div class="card"><div class="row" style="justify-content:space-between"><div><h3>Analisis semua ukuran</h3><p class="cap">TBR, theta, alfa, dan beta (absolut dan relatif) untuk ${s.subs.length} anak</p></div><button class="btn go" id="btnSemua">Jalankan analisis semua</button></div><div class="out" id="outSemua"></div></div>
      </div>`;
    $("#btnSemua").onclick = () => {
      const s2 = siap(), hasil = UKURAN.map((u) => ({ u, h: hitungSemua(s2, u.id) }));
      const ada = hasil.filter((x) => x.h), utama = hasil[0];
      $("#outSemua").innerHTML = tabel(["Ukuran", ...KOND.map((k) => `Median ${k}`), "χ²(3)", "p", "W", "Pasangan berbeda"], hasil.map(({ u, h }) => (h ? { hl: u.id === "TBR", c: [u.nama, ...h.desk.map((d) => fmt(d.md, u.d)), fmt(h.fr.chi2, 2), fmtP(h.fr.p), fmt(h.fr.W, 3), h.wx.filter((w) => w.pB < ALPHA).map((w) => `${w.a}–${w.b}`).join(", ") || "–"] } : [u.nama, "–", "–", "–", "–", "–", "–", "–", "data kosong"]))) +
        (utama.h ? `<div class="box ${utama.h.fr.p < ALPHA ? "ok" : "warn"}"><b>Kesimpulan utama (TBR frontal):</b> ${kalimat(utama.h, utama.u)}</div>` : "") +
        `<div><b>Kesimpulan tiap ukuran</b><ul>${ada.slice(1).map(({ u, h }) => `<li>${kalimat(h, u)}</li>`).join("")}</ul></div>
        <div><b>Catatan penting</b><ul>
          <li>Ukuran utama ditetapkan sejak awal: TBR frontal. Ukuran lain bersifat pendukung. Kalau ketujuh uji Friedman dikoreksi Bonferroni, batasnya 0,05 ÷ 7 = 0,0071.</li>
          <li>TBR tinggi berarti theta lebih dominan dibanding beta. TBR tidak dipakai untuk diagnosis.</li>
          <li>Dengan ${s2.subs.length} anak, uji hanya peka terhadap perbedaan yang cukup besar.</li>
          <li>Kanal frontal dekat mata, jadi sisa kedipan bisa menaikkan theta walau ICA sudah dijalankan.</li>
          <li>Desain ini membandingkan kondisi pada anak yang sama, bukan sebab-akibat.</li></ul></div>`;
      HASIL.semua = hasil;
    };
  }

  // ================================================================ NAVIGASI
  function hubungkanGo(el) { $$("[data-go]", el).forEach((b) => (b.onclick = () => (location.hash = b.dataset.go))); }
  function route() {
    const id = (location.hash || "#beranda").slice(1), ok = ["beranda", "proses", "matriks", "statistik", "kesimpulan"].includes(id) ? id : "beranda";
    $$(".page").forEach((p) => p.classList.toggle("on", p.id === ok));
    $$("#nav button").forEach((b) => b.classList.toggle("on", b.dataset.go === ok));
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  hubungkanGo($("#nav"));
  pakaiContoh();
  renderProses();
  route();
})();
