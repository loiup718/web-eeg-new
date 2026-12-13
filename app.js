/* app.js — data, status global, router, beranda, halaman data, pemilih kanal. */
(function (G) {
  "use strict";
  const {$, $$, fmt, fmtP, thou, C, KC, alpha, newLife, setupCanvas, drawHead, seqColor} = UI;

  const COND = ["EC", "EO", "VID", "TASK"];
  const CN = {EC: "Mata tertutup", EO: "Mata terbuka", VID: "Video", TASK: "Tugas kognitif"};
  const CS = {EC: "Tutup", EO: "Buka", VID: "Video", TASK: "Tugas"};
  const BANDS = {delta: [1, 4], theta: [4, 8], alpha: [8, 13], beta: [13, 30], gamma: [30, 40]};
  const BN = {delta: "Delta", theta: "Theta", alpha: "Alfa", beta: "Beta", gamma: "Gamma rendah"};
  const SYM = {delta: "δ", theta: "θ", alpha: "α", beta: "β", gamma: "γ"};
  const PRESET = {
    "Frontal": ["E11", "E24", "E124"], "Sentral": ["Cz", "E36", "E104"], "Parietal": ["E62", "E52", "E92"],
    "Oksipital": ["E70", "E75", "E83"], "Semua kanal": null
  };
  const PRESET_LAB = {"Frontal": "Fz, F3, F4", "Sentral": "Cz, C3, C4", "Parietal": "Pz, P3, P4", "Oksipital": "O1, Oz, O2", "Semua kanal": "91 kanal"};
  const OCC = ["E70", "E75", "E83"];
  const MEAS = {
    TBR: {lab: "TBR (θ/β)", dec: 3, f: x => x.TBR, unit: ""},
    theta_rel: {lab: "Theta relatif (%)", dec: 1, f: x => x.rel.theta, unit: "%"},
    beta_rel: {lab: "Beta relatif (%)", dec: 1, f: x => x.rel.beta, unit: "%"},
    alpha_rel: {lab: "Alfa relatif (%)", dec: 1, f: x => x.rel.alpha, unit: "%"},
    delta_rel: {lab: "Delta relatif (%)", dec: 1, f: x => x.rel.delta, unit: "%"},
    theta_abs: {lab: "Theta absolut (µV²)", dec: 2, f: x => x.abs.theta, unit: " µV²"},
    beta_abs: {lab: "Beta absolut (µV²)", dec: 2, f: x => x.abs.beta, unit: " µV²"},
    alpha_abs: {lab: "Alfa absolut (µV²)", dec: 2, f: x => x.abs.alpha, unit: " µV²"}
  };
  const MIN_N = 20; // di bawah ini anak ditandai kualitas rendah

  const S = {meta: null, psd: null, sid: "sub-NDARZT957CWG", roi: null, measure: "TBR", inclLow: true, anak: {}, F: []};
  const short = sid => sid.replace("sub-NDAR", "");

  /* ---------- data ---------- */
  async function load() {
    const [meta, buf] = await Promise.all([fetch("./data/meta.json").then(r => r.json()), fetch("./data/psd.json").then(r => r.json())]);
    const bin = atob(buf.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const q = new Int16Array(u8.buffer), p = new Float32Array(q.length), sc = meta.psd_scale;
    for (let i = 0; i < q.length; i++) p[i] = Math.pow(10, q[i] / sc);
    S.meta = meta; S.psd = p; S.F = Array.from({length: meta.nf}, (_, i) => meta.f0 + i * meta.df);
    S.chIdx = Object.fromEntries(meta.ch.map((c, i) => [c, i]));
    try { const st = JSON.parse(localStorage.getItem("eeg4k") || "{}"); if (st.sid && meta.sids.includes(st.sid)) S.sid = st.sid; if (Array.isArray(st.roi) && st.roi.every(c => c in S.chIdx) && st.roi.length) S.roi = st.roi; if (st.measure && MEAS[st.measure]) S.measure = st.measure; if (typeof st.inclLow === "boolean") S.inclLow = st.inclLow; } catch (e) { /* abaikan */ }
    if (!S.roi) S.roi = PRESET.Frontal.slice();
  }
  function save() { try { localStorage.setItem("eeg4k", JSON.stringify({sid: S.sid, roi: S.roi, measure: S.measure, inclLow: S.inclLow})); } catch (e) { /* abaikan */ } }
  async function anak(sid = S.sid) {
    if (!S.anak[sid]) S.anak[sid] = await fetch(`./data/anak/${sid}.json`).then(r => r.json());
    return S.anak[sid];
  }
  const si = sid => S.meta.sids.indexOf(sid);
  const roiList = roi => roi || S.meta.ch;
  function roiName(roi = S.roi) {
    for (const [k, v] of Object.entries(PRESET)) { const vv = v || S.meta.ch; if (vv.length === roi.length && vv.every(c => roi.includes(c))) return k; }
    return `Pilihan sendiri (${roi.length} kanal)`;
  }
  const chLab = c => { const n = S.meta.nm[S.chIdx[c]]; return n ? `${n} (${c})` : c; };
  const chShort = c => S.meta.nm[S.chIdx[c]] || c;
  function roiLab(roi = S.roi) { const n = roiName(roi); return PRESET_LAB[n] ? `${n} (${PRESET_LAB[n]})` : n; }

  function psdOf(sIdx, c, roi = S.roi) {
    const nf = S.meta.nf, nch = S.meta.ch.length, out = new Float64Array(nf), list = roiList(roi);
    for (const ch of list) { const base = ((sIdx * 4 + c) * nch + S.chIdx[ch]) * nf; for (let k = 0; k < nf; k++) out[k] += S.psd[base + k]; }
    for (let k = 0; k < nf; k++) out[k] /= list.length;
    return out;
  }
  function bandPow(p, lo, hi) { let s = 0; for (let k = 0; k < S.F.length; k++) if (S.F[k] >= lo && S.F[k] < hi) s += p[k]; return s * S.meta.df; }
  function feat(sIdx, c, roi = S.roi) {
    const p = psdOf(sIdx, c, roi), abs = {}, rel = {};
    for (const [b, [lo, hi]] of Object.entries(BANDS)) abs[b] = bandPow(p, lo, hi);
    const tot = bandPow(p, 1, 40);
    for (const b in abs) rel[b] = 100 * abs[b] / tot;
    return {p, abs, rel, tot, TBR: abs.theta / abs.beta};
  }
  function alphaPeak(p) { // puncak alfa setelah mengurangi tren 1/f (regresi log–log di luar 7–14 Hz)
    const xs = [], ys = [];
    S.F.forEach((f, k) => { if (f >= 2 && (f < 7 || f > 14)) { xs.push(Math.log10(f)); ys.push(Math.log10(p[k])); } });
    const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
    const a = sxy / sxx, b = my - a * mx;
    let best = null, bv = -Infinity; const res = [];
    S.F.forEach((f, k) => { const r = Math.log10(p[k]) - (a * Math.log10(f) + b); res.push(r); if (f >= 7 && f <= 13 && r > bv) { bv = r; best = f; } });
    return {f: best, slope: a, icpt: b, res};
  }
  function berger(sIdx) {
    const ec = bandPow(psdOf(sIdx, 0, OCC), 8, 13), eo = bandPow(psdOf(sIdx, 1, OCC), 8, 13);
    return {ec, eo, ar: 100 * (ec - eo) / ec};
  }
  const lowQ = sIdx => S.meta.subs[sIdx].N < MIN_N;
  function matrix(measure = S.measure, roi = S.roi, incl = S.inclLow) {
    const f = MEAS[measure].f, rows = [];
    S.meta.sids.forEach((sid, i) => { if (!incl && lowQ(i)) return; rows.push({sid, i, v: COND.map((_, c) => f(feat(i, c, roi)))}); });
    return rows;
  }

  /* ---------- sinyal cuplikan (12 kanal standar) ---------- */
  function decode(b64, scale) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const a = new Int16Array(u.buffer), out = new Float32Array(a.length); for (let i = 0; i < a.length; i++) out[i] = a[i] / scale; return out; }
  const STD_EGI = {Fz: "E11", F3: "E24", F4: "E124", Cz: "Cz", C3: "E36", C4: "E104", Pz: "E62", P3: "E52", P4: "E92", O1: "E70", Oz: "E75", O2: "E83"};
  function snipChannels(roi = S.roi) {
    const names = S.meta.snip_ch, idx = names.map((n, i) => roi.includes(STD_EGI[n]) ? i : -1).filter(i => i >= 0);
    if (idx.length) return {idx, names: idx.map(i => names[i]), fallback: false};
    const fr = ["Fz", "F3", "F4"].map(n => names.indexOf(n));
    return {idx: fr, names: ["Fz", "F3", "F4"], fallback: true};
  }
  // sinyal rata-rata ROI dari cuplikan: kind = rest/VID/TASK, k = kondisi, stage = raw/filt/pre_ica/clean
  function snipSig(d, k, stage, roi = S.roi) {
    const kind = k === "EC" || k === "EO" ? "rest" : k, sn = d.files[kind].snip[k];
    if (!sn) return null;
    const key = `_${stage}`;
    if (!sn[key]) sn[key] = decode(sn[stage], stage === "raw" ? 1 : 10);
    const all = sn[key], nch = S.meta.snip_ch.length, len = all.length / nch, {idx, names, fallback} = snipChannels(roi);
    const y = new Float32Array(len); for (const i of idx) for (let t = 0; t < len; t++) y[t] += all[i * len + t] / idx.length;
    if (stage === "raw") { let m = 0; for (let t = 0; t < len; t++) m += y[t]; m /= len; for (let t = 0; t < len; t++) y[t] -= m; }
    return {y, fs: stage === "raw" ? 250 : 125, t0: sn.t0, names, fallback, per: idx.map(i => all.subarray(i * len, (i + 1) * len))};
  }

  /* ---------- router ---------- */
  const go = h => { if (location.hash === h) route(); else location.hash = h; };
  let curRoute = "";
  function route() {
    const h = location.hash || "#/", m = h.match(/^#\/t\/(\d+)\/(\d+)/), same = h === curRoute; curRoute = h;
    $("#tip").classList.remove("on");
    if (m) { const ti = Math.max(0, Math.min(G.STAGES.length - 1, +m[1] - 1)); const sk = Math.max(0, Math.min(G.STAGES[ti].steps.length - 1, +m[2] - 1)); G.renderStage(ti, sk); }
    else if (h.startsWith("#/data")) renderData();
    else renderHome();
    if (!same) scrollTo({top: 0});
  }
  const SV = p => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const ICON = {
    data: SV('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
    filter: SV('<path d="M3 4h18l-7 8.5V19l-4 2v-8.5z"/>'),
    wave: SV('<path d="M2 12h4l2-6 4 12 3-9 2 3h5"/>'),
    chart: SV('<path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6" rx="1"/><rect x="12" y="7" width="3" height="10" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>'),
    home: SV('<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
    list: SV('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
    head: SV('<circle cx="12" cy="12" r="8"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="12" cy="14" r="1"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/>'),
    trophy: SV('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>')
  };
  function bottomNav(active) {
    const it = [["#/", "Beranda", ICON.home], ["#/t/1/1", "Alur", ICON.list], ["#/t/4/1", "Statistik", ICON.trophy], ["#/data", "Data 27 anak", ICON.data]];
    $("#bottomnav").innerHTML = it.map(([h, l, ic]) => `<button class="${active === h ? "on" : ""}" data-h="${h}">${ic}<span>${l}</span></button>`).join("");
    $$("#bottomnav button").forEach(b => b.onclick = () => go(b.dataset.h));
  }

  /* ---------- beranda ---------- */
  function renderHome() {
    newLife(); document.body.classList.remove("instage"); bottomNav("#/");
    const fr = matrix("TBR", PRESET.Frontal, true), X = fr.map(r => r.v), F = Stat.friedman(X);
    const med = COND.map((_, c) => Stat.median(X.map(r => r[c])));
    const nB = S.meta.sids.filter((_, i) => berger(i).ar > 20).length;
    const nLow = S.meta.sids.filter((_, i) => lowQ(i)).length;
    const banners = [
      ["#4B3BB0", "Uji kewajaran", `Efek Berger muncul pada ${nB} dari 27 anak`, "Alfa oksipital (O1, Oz, O2) turun lebih dari 20% saat mata dibuka. Ini tanda rekamannya masuk akal.", "#/t/3/5"],
      ["#1E5FAF", "Uji Friedman · TBR frontal", `χ²(3) = ${fmt(F.chi2, 2)}, p = ${fmtP(F.p)}`, F.p < 0.05 ? "Ada minimal satu kondisi yang berbeda." : "Belum cukup bukti bahwa TBR frontal berbeda antar-kondisi pada 27 anak.", "#/t/4/3"],
      ["#7A2577", "Median TBR frontal", COND.map((k, c) => `${CS[k]} ${fmt(med[c], 2)}`).join(" · "), "Nilai tengah 27 anak. Ganti kanal di halaman mana pun untuk melihat daerah lain.", "#/t/4/1"],
      ["#008A10", "Data lengkap di web", "27 anak · 81 rekaman · 91 kanal", `Semua sudah diolah. ${nLow} anak ditandai kualitas rendah (jendela bersih < ${MIN_N}).`, "#/data"]];
    const tiles = G.STAGES.map((T, i) => `<button class="tile" data-h="#/t/${T.no}/1" style="animation-delay:${i * .06}s"><span class="ic" style="background:${T.c}">${T.icon}<span class="no">${T.no}</span></span><span class="t">${T.short}</span><span class="d">${T.desc}</span><span class="st">${T.steps.length} langkah</span></button>`).join("");
    $("#app").innerHTML = `
    <div class="hero"><div class="brand"><div class="logo">${SV('<path d="M2 12h4l2-6 4 12 3-9 2 3h5"/>').replace('stroke="currentColor"', 'stroke="#00AA13"')}</div>EEG 4 Kondisi<span class="tag">OpenNeuro ds005508 · HBN-EEG</span></div>
      <h1>Rasio Theta/Beta EEG Remaja 12–17 Tahun pada Empat Kondisi</h1>
      <div class="sub">Analisis spektral sinyal EEG saat mata tertutup, mata terbuka, menonton video, dan mengerjakan tugas kognitif. Semua 27 anak sudah diolah, jadi web ini bisa dipakai tanpa file dataset.</div></div>
    <div class="wallet"><div class="stats">
        <div class="stat g"><div class="v">27</div><div class="l">anak, data sudah ada di web</div></div>
        <div class="stat"><div class="v">4</div><div class="l">kondisi per anak (within-subject)</div></div>
        <div class="stat"><div class="v">91</div><div class="l">kanal bisa dipilih</div></div></div>
      <div class="qa">${[["#/t/1/1", "Mulai", "#00AA13", ICON.data], ["#/t/1/4", "Pilih kanal", "#0F8F7A", ICON.head], ["#/t/4/1", "Statistik", "#2A78D6", ICON.trophy], ["#/data", "Data anak", "#6250D6", ICON.list]].map(([h, l, c, ic]) => `<button data-h="${h}"><span class="ic" style="background:${c}">${ic}</span>${l}</button>`).join("")}</div></div>
    <div class="sect"><h2>4 tahap alur</h2><span class="s">ketuk untuk mulai · ${G.STAGES.reduce((s, T) => s + T.steps.length, 0)} langkah beranimasi</span></div>
    <div class="tiles">${tiles}</div>
    <div class="sect"><h2>Sorotan hasil</h2><span class="s">dihitung langsung dari data</span></div>
    <div class="banners" id="bn">${banners.map((b, i) => `<div class="banner" data-h="${b[4]}" style="background:linear-gradient(135deg,${b[0]},${alpha(b[0], .82)});animation-delay:${i * .1}s"><span class="go">Lihat →</span><div class="k">${b[1]}</div><div class="h">${b[2]}</div><div class="p">${b[3]}</div></div>`).join("")}</div>
    <div class="sect"><h2>Ringkasan</h2></div>
    <div class="homegrid">
      <div class="card"><h3>Dari sinyal ke kesimpulan</h3><div class="cap">Klik salah satu tahap</div>
        <div class="flow">${G.STAGES.map((T, i) => `${i ? '<span class="a">→</span>' : ""}<span class="f" data-h="#/t/${T.no}/1" style="background:${T.c};cursor:pointer">${T.no}. ${T.short}</span>`).join("")}</div>
        <div class="note" style="margin-top:12px">Mentah → potong per kondisi → deteksi otot → filter 1–40 Hz → kanal buruk → referensi rata-rata → ICA → jendela 2 detik → PSD (Hann) → daya pita → TBR → Friedman & Wilcoxon.</div></div>
      <div class="card"><h3>Tentang dataset</h3><div class="cap">Healthy Brain Network EEG, Child Mind Institute (OpenNeuro ds005508)</div>
        <div class="kpis" style="margin-top:4px">${[["27", "anak 12–17 tahun"], ["129", "kanal EGI, 500 Hz"], ["Cz", "referensi saat rekam"], ["60 Hz", "listrik (rekam di AS)"]].map(k => `<div class="kpi"><div class="v">${k[0]}</div><div class="l">${k[1]}</div></div>`).join("")}</div>
        <div class="note">Tiga berkas per anak: RestingState (mata tertutup + terbuka), DespicableMe (video), contrastChangeDetection_run-1 (tugas). Angka dihitung dengan Python (MNE, SciPy) lalu diringkas; uji statistik dihitung ulang di browser.</div></div></div>`;
    $$("[data-h]", $("#app")).forEach(b => b.onclick = () => go(b.dataset.h));
  }

  /* ---------- halaman data 27 anak ---------- */
  function renderData() {
    newLife(); document.body.classList.remove("instage"); bottomNav("#/data");
    const rows = S.meta.sids.map((sid, i) => { const s = S.meta.subs[i], tb = COND.map((_, c) => feat(i, c).TBR), b = berger(i);
      return `<tr class="click ${lowQ(i) ? "dim" : ""}" data-sid="${sid}"><td><b>${short(sid)}</b></td><td>${s.N}</td><td>${s.bad.rest}/${s.bad.VID}/${s.bad.TASK}</td><td>${s.ica.rest}/${s.ica.VID}/${s.ica.TASK}</td>${tb.map(v => `<td>${fmt(v, 2)}</td>`).join("")}<td class="${b.ar > 20 ? "best" : "bad"}">${fmt(b.ar, 0)}%</td><td>${lowQ(i) ? '<span class="pill" style="background:#FFF1D6;color:#9A6A00">rendah</span>' : '<span class="pill" style="background:#E6F7E8;color:#006B0C">baik</span>'}</td></tr>`; }).join("");
    $("#app").innerHTML = `<div class="hero" style="padding-bottom:28px"><div class="brand"><button class="back" data-h="#/" style="width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.2);color:#fff;font-size:18px;cursor:pointer">←</button>Data 27 anak</div>
      <div class="sub" style="margin-top:8px">Semua rekaman sudah diolah dan tersimpan di web. Klik satu baris untuk melihat proses anak itu langkah demi langkah.</div></div>
      <div style="padding:16px 22px;display:flex;flex-direction:column;gap:16px">
      <div class="card"><div class="vh" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h3 style="flex:1">Ringkasan per anak</h3><button class="btn" id="chbtn">Kanal: ${roiLab()}</button></div>
        <div class="tw"><table class="tbl"><tr><th>Anak</th><th>N jendela</th><th>kanal buruk (R/V/T)</th><th>IC dibuang (R/V/T)</th>${COND.map(k => `<th style="color:${KC[k]}">TBR ${CS[k]}</th>`).join("")}<th>Berger</th><th>Kualitas</th></tr>${rows}</table></div>
        <div class="note">N jendela = jumlah jendela 2 detik bersih yang dipakai di setiap kondisi (N = min dari empat kondisi). R/V/T = RestingState / Video / Tugas. Berger = penurunan alfa oksipital saat mata dibuka (lolos bila &gt; 20%). Kualitas rendah = N &lt; ${MIN_N}.</div></div>
      <div class="card"><h3>Unduh untuk SPSS / Excel / Python</h3><div class="cap">Semua fitur untuk kanal yang sedang dipilih, satu baris per anak per kondisi (long format), atau matriks lebar 27 × 4.</div>
        <div class="ctrl"><button class="btn on" id="dl-long">⬇ CSV long (semua ukuran)</button><button class="btn" id="dl-wide">⬇ CSV matriks 27 × 4 (${MEAS[S.measure].lab})</button><button class="btn" id="dl-psd">⬇ CSV spektrum (PSD) ROI</button></div>
        <div class="ctrl" style="margin-top:8px"><span class="lab">Jika unduhan diblokir:</span><button class="btn sm" data-cp="long">📋 Salin CSV long</button><button class="btn sm" data-cp="wide">📋 Salin matriks</button><span class="note" id="cpst" style="margin:0"></span></div></div></div>`;
    $$("[data-h]", $("#app")).forEach(b => b.onclick = () => go(b.dataset.h));
    $$("tr[data-sid]").forEach(tr => tr.onclick = () => { S.sid = tr.dataset.sid; save(); go("#/t/2/1"); });
    $("#chbtn").onclick = () => openPicker(() => renderData());
    $("#dl-long").onclick = () => download(`fitur_long_${roiName().split(" ")[0]}.csv`, csvLong());
    $("#dl-wide").onclick = () => download(`matriks_${S.measure}_${roiName().split(" ")[0]}.csv`, csvWide());
    $("#dl-psd").onclick = () => download(`psd_${roiName().split(" ")[0]}.csv`, csvPsd());
    $$("[data-cp]").forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.cp === "long" ? csvLong() : csvWide()); $("#cpst").textContent = "Tersalin. Tempel di Excel atau Notepad."; } catch (e) { $("#cpst").textContent = "Gagal menyalin di tampilan ini."; } });
  }
  function csvLong() {
    const head = ["subjek", "kondisi", "kanal", "n_jendela", "delta_abs", "theta_abs", "alpha_abs", "beta_abs", "gamma_abs", "total_1_40", "delta_rel", "theta_rel", "alpha_rel", "beta_rel", "TBR", "puncak_alfa_hz", "kualitas"];
    const L = [head.join(",")];
    S.meta.sids.forEach((sid, i) => COND.forEach((k, c) => { const x = feat(i, c), pk = alphaPeak(x.p).f;
      L.push([sid, k, `"${S.roi.map(chShort).join(" ")}"`, S.meta.subs[i].N, x.abs.delta, x.abs.theta, x.abs.alpha, x.abs.beta, x.abs.gamma, x.tot, x.rel.delta, x.rel.theta, x.rel.alpha, x.rel.beta, x.TBR, pk, lowQ(i) ? "rendah" : "baik"].map(v => typeof v === "number" ? +v.toFixed(5) : v).join(",")); }));
    return L.join("\n");
  }
  function csvWide() { return ["subjek," + COND.join(","), ...matrix(S.measure, S.roi, true).map(r => [r.sid, ...r.v.map(v => +v.toFixed(5))].join(","))].join("\n"); }
  function csvPsd() { const L = ["subjek,kondisi," + S.F.map(f => `f${f}`).join(",")]; S.meta.sids.forEach((sid, i) => COND.forEach((k, c) => L.push([sid, k, ...Array.from(psdOf(i, c)).map(v => +v.toPrecision(5))].join(",")))); return L.join("\n"); }
  function download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + text], {type: "text/csv"})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

  /* ---------- pemilih kanal ---------- */
  function headPicker(cv, sel, onToggle, o = {}) {
    const H = o.height || 340, {ctx, w, h} = setupCanvas(cv, H), R = Math.min(w, h) / 2 - 26, cx = w / 2, cy = h / 2 + 6;
    const labels = {}; S.meta.ch.forEach((c, k) => { if (S.meta.nm[k]) labels[k] = S.meta.nm[k]; });
    const draw = () => { ctx.clearRect(0, 0, w, h); const s = new Set([...sel].map(c => S.chIdx[c])); s.forEach(k => labels[k] = labels[k] || S.meta.ch[k]);
      drawHead(ctx, {cx, cy, R, xy: S.meta.xy, sel: s, labels, vals: o.vals, cmap: o.cmap}); };
    draw();
    if (onToggle) {
      cv.style.cursor = "pointer";
      const near = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let bk = -1, bd = 1e9; S.meta.xy.forEach((p, k) => { const d = Math.hypot(cx + p[0] * R - x, cy - p[1] * R - y); if (d < bd) { bd = d; bk = k; } }); return bd < 12 ? bk : -1; };
      cv.onclick = e => { const k = near(e); if (k < 0) return; const c = S.meta.ch[k]; if (sel.has(c)) sel.delete(c); else sel.add(c); draw(); onToggle(); };
      cv.onmousemove = e => { const k = near(e), tip = $("#tip"); if (k < 0) { tip.classList.remove("on"); return; } tip.innerHTML = `<b>${chLab(S.meta.ch[k])}</b>${o.tipVal ? "<br>" + o.tipVal(k) : ""}<br>${sel.has(S.meta.ch[k]) ? "klik untuk melepas" : "klik untuk memilih"}`; tip.classList.add("on"); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + "px"; tip.style.top = e.clientY + 14 + "px"; };
      cv.onmouseleave = () => $("#tip").classList.remove("on");
    }
    return {redraw: draw};
  }
  function pickerHTML() {
    return `<div class="ctrl" data-preset>${Object.keys(PRESET).map(k => `<button class="btn sm" data-p="${k}">${k}<span style="opacity:.7;font-weight:600">&nbsp;${PRESET_LAB[k]}</span></button>`).join("")}<button class="btn sm" data-p="__clear">Kosongkan</button></div>
      <canvas style="margin-top:8px"></canvas><div class="note" data-sumtxt></div>`;
  }
  function bindPicker(root, sel, onChange) {
    const cv = $("canvas", root), sum = $("[data-sumtxt]", root);
    const upd = () => { sum.innerHTML = sel.size ? `<b>${sel.size} kanal dipilih:</b> ${[...sel].map(chShort).join(", ")}` : '<b style="color:#C62828">Pilih minimal satu kanal.</b>'; $$("[data-p]", root).forEach(b => { const v = PRESET[b.dataset.p]; const vv = b.dataset.p === "__clear" ? null : (v || S.meta.ch); b.classList.toggle("on", !!vv && vv.length === sel.size && vv.every(c => sel.has(c))); }); onChange && onChange(); };
    const hp = headPicker(cv, sel, upd);
    $$("[data-p]", root).forEach(b => b.onclick = () => { sel.clear(); if (b.dataset.p !== "__clear") (PRESET[b.dataset.p] || S.meta.ch).forEach(c => sel.add(c)); hp.redraw(); upd(); });
    upd();
    return hp;
  }
  function openPicker(after) {
    const M = $("#modal"), sel = new Set(S.roi);
    M.innerHTML = `<div class="box"><h3>Pilih kanal (ROI)</h3><div class="note" style="margin-top:0">Klik elektroda di peta kepala atau pilih daerah siap pakai. Nilai daerah = rata-rata spektrum kanal yang dipilih. 38 kanal cincin di pinggir kepala (dekat wajah dan leher) tidak dianalisis.</div><div style="margin-top:10px">${pickerHTML()}</div>
      <div class="ctrl" style="margin-top:12px;justify-content:flex-end"><button class="btn" data-x>Batal</button><button class="bigbtn" data-ok style="padding:10px 22px">Terapkan</button></div></div>`;
    M.classList.add("on");
    bindPicker(M, sel, () => { $("[data-ok]", M).disabled = sel.size === 0; });
    $("[data-x]", M).onclick = () => M.classList.remove("on");
    M.onclick = e => { if (e.target === M) M.classList.remove("on"); };
    $("[data-ok]", M).onclick = () => { if (!sel.size) return; S.roi = S.meta.ch.filter(c => sel.has(c)); save(); M.classList.remove("on"); after ? after() : route(); };
  }

  async function boot() {
    try { await load(); }
    catch (e) { $("#app").innerHTML = `<div class="loading"><b>Data gagal dimuat.</b><br>Buka lewat GitHub Pages atau server lokal (misalnya <span class="mono">python -m http.server</span>), bukan dengan klik dua kali file index.html.<br><span class="mono">${e.message}</span></div>`; return; }
    window.addEventListener("hashchange", route);
    document.addEventListener("keydown", e => { if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName) || $("#modal").classList.contains("on")) return; if (e.key === "ArrowRight" || e.key === "ArrowLeft") G.stepKey && G.stepKey(e.key === "ArrowRight" ? 1 : -1); });
    let rsz, lastW = innerWidth; addEventListener("resize", () => { clearTimeout(rsz); rsz = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40) { lastW = innerWidth; curRoute = ""; route(); } }, 250); });
    route();
  }

  G.App = {S, COND, CN, CS, BANDS, BN, SYM, PRESET, PRESET_LAB, OCC, MEAS, MIN_N, STD_EGI, short, si, roiName, roiLab, chLab, chShort, psdOf, bandPow, feat, alphaPeak, berger, lowQ, matrix, anak, snipSig, snipChannels, go, route, bottomNav, save, openPicker, headPicker, pickerHTML, bindPicker, download, csvWide, ICON, SV, boot};
})(window);
