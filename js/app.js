/* app.js — Beranda (olah folder dataset), Statistik (matriks + uji), Kesimpulan, navigasi. */
(function () {
  const { $, $$, fmt, esc, toast, KW, KNAMA } = U;
  const fmtP = (p) => (!Number.isFinite(p) ? "–" : p < 0.001 ? "< 0,001" : fmt(p, 3));
  const pTxt = (p) => (p < 0.001 ? "p < 0,001" : "p = " + fmtP(p));
  const tunggu = (ms = 20) => new Promise((r) => setTimeout(r, ms));

  const KOND = ["EC", "EO", "VID", "TASK"];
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
  const NILAI = ["delta_abs", "delta_rel", "theta_abs", "theta_rel", "alpha_abs", "alpha_rel", "beta_abs", "beta_rel", "TBR"];
  const QC = ["file", "n_kanal_buruk", "n_ica_dibuang", "ambang_uv", "n_jendela_total", "n_jendela_bersih", "n_jendela_dipakai"];

  // ================================================================ GRAFIK STATISTIK
  function boxplot(cv, groups, o = {}) {
    const { ctx, w, h } = U.setupCanvas(cv, o.h || 260), m = { l: 54, r: 12, t: 14, b: 34 };
    const all = groups.flatMap((g) => g.v).filter(Number.isFinite);
    let yr = [Math.min(...all), Math.max(...all)]; const p = (yr[1] - yr[0]) * 0.08 || 1; yr = [Math.max(0, yr[0] - p), yr[1] + p];
    const Y = (v) => h - m.b - ((v - yr[0]) / (yr[1] - yr[0])) * (h - m.t - m.b), bw = (w - m.l - m.r) / groups.length;
    ctx.clearRect(0, 0, w, h); ctx.font = U.FONT();
    U.niceTicks(yr[0], yr[1], 5).forEach((v) => { ctx.strokeStyle = "#EEF0EF"; ctx.beginPath(); ctx.moveTo(m.l, Y(v)); ctx.lineTo(w - m.r, Y(v)); ctx.stroke(); ctx.fillStyle = "#7A7F7C"; ctx.textAlign = "right"; ctx.fillText(fmt(v, yr[1] < 10 ? 1 : 0), m.l - 6, Y(v) + 4); });
    if (o.ylab) { ctx.save(); ctx.translate(12, (m.t + h - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillStyle = "#7A7F7C"; ctx.fillText(o.ylab, 0, 0); ctx.restore(); }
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
      ctx.fillStyle = "#1C1C1C"; ctx.font = U.FONT(12, 700); ctx.textAlign = "center"; ctx.fillText(g.lab, cx, h - m.b + 18); ctx.font = U.FONT();
    });
  }
  const tabel = (head, rows, cls = "") => `<div class="tbl ${cls}"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr${r.hl ? ' class="hl"' : ""}>${(r.c || r).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  function kepala(judul, sub) {
    return `<div class="hero small"><div class="brand"><span class="logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M2 12h4l3-8 4 16 3-8h6"/></svg></span>EEG 4 Kondisi<span class="tag">Kelompok 3 · HBN-EEG</span></div><h1>${judul}</h1><div class="sub">${sub}</div></div>`;
  }
  function unduh(nama, isi, tipe = "text/csv") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([isi], { type: tipe })); a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

  // ================================================================ DATA
  const DATA = { sumber: "", nama: "", rows: [], catatan: [], peserta: {} };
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
  function dariTabel(aoa, nama) {
    const hi = aoa.findIndex(isHeader);
    if (hi < 0) throw new Error(`Tidak menemukan kolom "kondisi" dan "theta_abs"/"TBR" di ${nama}.`);
    const head = aoa[hi].map((h) => { const k = String(h).trim().toLowerCase().replace(/[\s-]+/g, "_"); return ALIAS[k] || (k === "tbr" ? "TBR" : k); });
    const col = (k) => head.indexOf(k);
    const rows = [], catatan = []; let dilewati = 0, beda = 0;
    aoa.slice(hi + 1).forEach((r) => {
      if (!r || !r.length) return;
      if (col("daerah") >= 0 && !/frontal/i.test(String(r[col("daerah")]))) { if (String(r[col("daerah")]).trim()) dilewati++; return; }
      const k = normKondisi(r[col("kondisi")]), sub = String(r[col("subjek")] ?? "").trim();
      if (!k || !sub) return;
      const o = { subjek: sub, kondisi: k };
      NILAI.forEach((c) => (o[c] = col(c) >= 0 ? angka(r[col(c)]) : NaN));
      QC.forEach((c) => { if (col(c) >= 0) o[c] = r[col(c)]; });
      if (Number.isFinite(o.theta_abs) && Number.isFinite(o.beta_abs) && o.beta_abs > 0) {
        const t = o.theta_abs / o.beta_abs;
        if (Number.isFinite(o.TBR) && Math.abs(t - o.TBR) > 1e-3 * Math.max(1, t)) beda++;
        o.TBR = t;
      }
      rows.push(o);
    });
    if (dilewati) catatan.push(`${dilewati} baris daerah selain frontal tidak dipakai.`);
    if (beda) catatan.push(`${beda} baris punya kolom TBR yang tidak sama dengan theta_abs ÷ beta_abs. TBR dihitung ulang.`);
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
      if (!cocok) throw new Error("Tidak ada sheet dengan kolom kondisi dan theta_abs/TBR.");
      aoa = cocok;
    }
    const { rows, catatan } = dariTabel(aoa, file.name);
    pakaiData("file", file.name, rows, catatan);
  }
  function pakaiBawaan() {
    const H = window.HASIL_KELOMPOK, rows = H.baris.map((b) => Object.fromEntries(H.kolom.map((k, i) => [k, b[i]])));
    pakaiData("bawaan", H.nama, rows, [], H.peserta);
  }
  function pakaiData(sumber, nama, rows, catatan = [], peserta) {
    Object.assign(DATA, { sumber, nama, rows, catatan, peserta: peserta || DATA.peserta || {} });
    renderSemua();
  }
  function siap() {
    const by = new Map();
    DATA.rows.forEach((r) => { if (!by.has(r.subjek)) by.set(r.subjek, {}); by.get(r.subjek)[r.kondisi] = r; });
    const lengkap = [], kurang = [];
    by.forEach((v, s) => (KOND.every((k) => v[k] && Number.isFinite(v[k].TBR)) ? lengkap : kurang).push(s));
    lengkap.sort();
    const M = (uk) => lengkap.map((s) => KOND.map((k) => by.get(s)[k][uk]));
    return { by, subs: lengkap, kurang, M };
  }
  const pillSumber = () => ({ bawaan: `<span class="pill ok">Data kelompok: hasil olahan 81 file</span>`, folder: `<span class="pill ok">Diolah di web: ${esc(DATA.nama)}</span>`, file: `<span class="pill ok">File: ${esc(DATA.nama)}</span>` }[DATA.sumber] || "");
  function cekSiapHTML(s) {
    const aneh = (window.HASIL_KELOMPOK.aneh || []).filter((a) => s.subs.includes(a));
    return `<div class="box ${s.subs.length >= 3 ? "ok" : "bad"}">${s.subs.length >= 3 ? "✓ Siap diuji statistik:" : "Belum siap diuji:"} <b>${s.subs.length} anak</b> punya data lengkap 4 kondisi (EC, EO, VID, TASK) di daerah frontal.${s.kurang.length ? ` ${s.kurang.length} anak belum lengkap: ${s.kurang.slice(0, 8).map(esc).join(", ")}${s.kurang.length > 8 ? " …" : ""}.` : ""}</div>
      ${aneh.length ? `<div class="box warn"><b>Perlu dicek:</b> ${aneh.join(", ")} punya sinyal antar-kanal yang hampir sama, sehingga daya absolutnya sekitar 1000× lebih kecil dari anak lain. TBR dan daya relatif tetap terhitung. <label style="cursor:pointer;margin-left:6px"><input type="checkbox" class="cbAneh"> keluarkan dari analisis</label></div>` : ""}
      ${DATA.catatan.map((c) => `<div class="box warn">${esc(c)}</div>`).join("")}`;
  }
  let KELUAR = false;
  function hubungkanAneh(el) { $$(".cbAneh", el).forEach((cb) => { cb.checked = KELUAR; cb.onchange = () => { KELUAR = cb.checked; terapkanKeluar(); }; }); }
  let ROWS_ASLI = null;
  function terapkanKeluar() {
    if (KELUAR) { ROWS_ASLI = ROWS_ASLI || DATA.rows; DATA.rows = ROWS_ASLI.filter((r) => !(window.HASIL_KELOMPOK.aneh || []).includes(r.subjek)); }
    else if (ROWS_ASLI) { DATA.rows = ROWS_ASLI; ROWS_ASLI = null; }
    renderSemua(); toast(KELUAR ? "Anak yang perlu dicek dikeluarkan dari analisis." : "Semua anak dipakai lagi.");
  }

  // ================================================================ OLAH FOLDER
  const POLA = /_task-(RestingState|DespicableMe|contrastChangeDetection_run-1)_eeg\.set$/i;
  const KF = { RestingState: "EC + EO", DespicableMe: "VID", "contrastChangeDetection_run-1": "TASK" };
  const OLAH = { daftar: [], jalan: false, stop: false, hasil: [], mulai: 0 };
  const CACHE = "eeg4k_v2_cache";
  const bacaCache = () => { try { return JSON.parse(localStorage.getItem(CACHE) || "{}"); } catch { return {}; } };
  const tulisCache = (c) => { try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch {} };
  async function kumpulkanDariDrop(items) {
    const files = [];
    const baca = (entry, jalur) => new Promise((res) => {
      if (entry.isFile) entry.file((f) => { try { Object.defineProperty(f, "webkitRelativePath", { value: jalur + f.name }); } catch {} files.push(f); res(); }, () => res());
      else if (entry.isDirectory) { const r = entry.createReader(), semua = []; const next = () => r.readEntries(async (es) => { if (!es.length) { for (const e of semua) await baca(e, jalur + entry.name + "/"); res(); } else { semua.push(...es); next(); } }, () => res()); next(); }
      else res();
    });
    for (const it of items) { const e = it.webkitGetAsEntry && it.webkitGetAsEntry(); if (e) await baca(e, ""); }
    return files;
  }
  async function siapkanDaftar(fileList) {
    const files = [...fileList], byName = new Map(files.map((f) => [f.name, f]));
    const sets = files.filter((f) => POLA.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
    const cache = bacaCache();
    OLAH.daftar = sets.map((f) => {
      const base = f.name.replace(/_eeg\.set$/i, ""), task = f.name.match(POLA)[1];
      const ev = byName.get(base + "_events.tsv"), fdt = byName.get(f.name.replace(/\.set$/i, ".fdt"));
      const key = f.name + "|" + f.size, c = cache[key];
      return { set: f, ev, fdt, task, sub: (f.name.match(/sub-[A-Za-z0-9]+/) || [""])[0], key, status: c ? "ok" : ev ? "tunggu" : "bad", pesan: c ? "dari simpanan" : ev ? "" : "_events.tsv tidak ada", rows: c || null };
    });
    const pt = files.find((f) => /participants\.tsv$/i.test(f.name));
    if (pt) { const L = (await pt.text()).trim().split(/\r?\n/).map((l) => l.split("\t")), h = L[0]; const ia = h.indexOf("age"), is = h.indexOf("sex"); OLAH.peserta = Object.fromEntries(L.slice(1).map((r) => [r[0], [Number(r[ia]), r[is] === "F" ? "P" : "L"]])); }
    OLAH.namaFolder = (files[0] && files[0].webkitRelativePath ? files[0].webkitRelativePath.split("/")[0] : "folder") || "folder";
    renderOlah();
    if (!sets.length) toast("Tidak ada file RestingState, DespicableMe, atau contrastChangeDetection_run-1 (.set) di folder itu.", 6000);
  }
  async function olahSatu(it) {
    const E = window.Engine, files = [it.set, it.ev]; if (it.fdt) files.push(it.fdt);
    const rec = await E.load(files);
    if (rec.segErr) throw new Error(rec.segErr);
    if (!rec.frontal.length) throw new Error("Kanal Fz/F3/F4 (E11, E24, E124) tidak ditemukan.");
    const kondisi = [...new Set(rec.segs.map((s) => s.k))], say = () => {};
    const bp = await E.stepBandpass(rec, say);
    const rf = E.stepReferensi(rec, bp, rec.frontal); await tunggu();
    const ica = await E.stepICA(rec, bp, rf, say); await tunggu();
    const ep = E.stepEpoch(rec, bp, ica.sinyal, rf.frontal, kondisi);
    const ps = await E.stepPSD(bp, ica.sinyal, rf.frontal, ep, kondisi, say);
    const ft = E.stepFitur(ps, kondisi);
    return kondisi.map((k) => { const r = { subjek: rec.sub, kondisi: k }; NILAI.forEach((c) => (r[c] = ft[k][c])); Object.assign(r, { file: it.set.name, n_kanal_buruk: rf.nBuruk, n_ica_dibuang: ica.dilewati ? "ICA dilewati" : ica.buang.length, ambang_uv: +ep.T.toFixed(2), n_jendela_total: ep.per[k].total, n_jendela_bersih: ep.per[k].bersih, n_jendela_dipakai: ep.per[k].dipakai }); return r; });
  }
  async function mulaiOlah(ulangSemua) {
    if (OLAH.jalan) return;
    OLAH.jalan = true; OLAH.stop = false; OLAH.mulai = performance.now(); let selesaiSesi = 0;
    if (ulangSemua) OLAH.daftar.forEach((it) => { if (it.ev) { it.status = "tunggu"; it.rows = null; it.pesan = ""; } });
    renderOlah();
    const cache = bacaCache();
    for (const it of OLAH.daftar) {
      if (OLAH.stop) break;
      if (it.status !== "tunggu") continue;
      it.status = "jalan"; it.pesan = "sedang diolah …"; it.t0 = performance.now(); updateBaris(it); updateProgres(selesaiSesi);
      await tunggu(40);
      try { it.rows = await olahSatu(it); it.status = "ok"; it.pesan = `${((performance.now() - it.t0) / 1000).toFixed(0)} detik`; cache[it.key] = it.rows; tulisCache(cache); }
      catch (e) { console.error(e); it.status = "bad"; it.pesan = e.message || String(e); }
      selesaiSesi++; updateBaris(it); updateProgres(selesaiSesi);
    }
    OLAH.jalan = false;
    const rows = OLAH.daftar.filter((it) => it.rows).flatMap((it) => it.rows);
    if (rows.length) { pakaiData("folder", OLAH.namaFolder, rows, [], OLAH.peserta); toast(`Selesai: ${rows.length} baris dari ${OLAH.daftar.filter((i) => i.rows).length} file dipakai di Statistik.`, 5000); }
    else renderOlah();
  }
  const ST = { tunggu: ["st-wait", "menunggu"], jalan: ["st-run", "diolah"], ok: ["st-ok", "selesai"], bad: ["st-bad", "gagal"] };
  function updateBaris(it) { const tr = document.getElementById("ol-" + it.key.replace(/[^a-z0-9]/gi, "")); if (!tr) return; tr.cells[3].innerHTML = `<span class="${ST[it.status][0]}">${ST[it.status][1]}</span>`; tr.cells[4].textContent = it.pesan || ""; if (it.status === "jalan") tr.scrollIntoView({ block: "nearest" }); }
  function updateProgres(sesi) {
    const d = OLAH.daftar, n = d.length, ok = d.filter((i) => i.status === "ok").length, bad = d.filter((i) => i.status === "bad").length, sisa = d.filter((i) => i.status === "tunggu" || i.status === "jalan").length;
    const bar = $("#olBar"), tx = $("#olTx"); if (!bar) return;
    bar.style.width = ((ok + bad) / Math.max(1, n)) * 100 + "%";
    const dt = (performance.now() - OLAH.mulai) / 1000, per = sesi ? dt / sesi : 25, eta = Math.round((sisa * per) / 60);
    tx.innerHTML = `<b>${ok}</b> selesai · <b>${bad}</b> gagal · <b>${sisa}</b> tersisa${OLAH.jalan && sisa ? ` · perkiraan ±${eta} menit lagi` : ""}`;
  }
  function renderOlah() {
    const el = $("#olah"); if (!el) return;
    const d = OLAH.daftar;
    if (!d.length) { el.innerHTML = ""; return; }
    const subs = new Set(d.map((i) => i.sub)).size, tunggu = d.filter((i) => i.status === "tunggu").length;
    el.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><div><h3>Folder: ${esc(OLAH.namaFolder)}</h3><p class="cap">${d.length} file .set dari ${subs} anak ditemukan${OLAH.peserta ? " · participants.tsv terbaca" : ""}. File lain di folder diabaikan.</p></div>
        <div class="row"><button class="btn go" id="olMulai" ${OLAH.jalan || !tunggu ? "disabled" : ""}>${d.some((i) => i.status === "ok") ? `Lanjutkan (${tunggu} file)` : `Mulai olah semua (${tunggu} file)`}</button><button class="btn" id="olStop" ${OLAH.jalan ? "" : "disabled"}>Hentikan</button><button class="btn" id="olUlang" ${OLAH.jalan ? "disabled" : ""}>Olah ulang semua</button></div></div>
      <div class="progress" style="margin:6px 0 6px"><i id="olBar"></i></div><div class="note" id="olTx"></div>
      <div class="flist" style="margin-top:10px"><table><thead><tr><th>Anak</th><th style="text-align:left">File</th><th style="text-align:left">Kondisi</th><th style="text-align:left">Status</th><th style="text-align:left">Keterangan</th></tr></thead><tbody>
      ${d.map((it) => `<tr id="ol-${it.key.replace(/[^a-z0-9]/gi, "")}"><td>${esc(it.sub)}</td><td style="text-align:left" class="mono">${esc(it.task)}</td><td style="text-align:left">${KF[it.task]}</td><td style="text-align:left"><span class="${ST[it.status][0]}">${ST[it.status][1]}</span></td><td style="text-align:left">${esc(it.pesan || "")}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Satu file butuh sekitar 15–30 detik, jadi 81 file ±30 menit. Biarkan tab ini tetap terbuka. Hasil tiap file disimpan di browser, jadi kalau dihentikan bisa dilanjutkan tanpa mengulang.</p></div>`;
    $("#olMulai").onclick = () => mulaiOlah(false);
    $("#olStop").onclick = () => { OLAH.stop = true; toast("Berhenti setelah file yang sedang diolah selesai."); };
    $("#olUlang").onclick = () => mulaiOlah(true);
    updateProgres(0);
  }

  // ================================================================ BERANDA
  function renderBeranda() {
    const s = siap();
    $("#beranda").innerHTML = `
      <div class="hero"><div class="brand"><span class="logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M2 12h4l3-8 4 16 3-8h6"/></svg></span>EEG 4 Kondisi<span class="tag">Kelompok 3 · OpenNeuro ds005508</span></div>
        <h1>Rasio Theta/Beta (TBR) Frontal Remaja pada Empat Kondisi</h1>
        <div class="sub">Analisis spektral sinyal EEG remaja 12–17 tahun saat mata tertutup, mata terbuka, menonton video, dan mengerjakan tugas kognitif di layar. Data Healthy Brain Network, daerah frontal (Fz, F3, F4).</div></div>
      <div class="quick">
        <div class="stats">
          <div class="stat"><div class="v g">${s.subs.length || "–"}</div><div class="l">anak lengkap 4 kondisi</div></div>
          <div class="stat"><div class="v">4 · 3</div><div class="l">kondisi dari 3 file rekaman</div></div>
          <div class="stat"><div class="v">Frontal</div><div class="l">Fz, F3, F4</div></div>
        </div>
        <div class="note" style="text-align:left">Data aktif: ${pillSumber()}<br>${DATA.rows.length} baris · ${s.subs.length} anak siap uji</div>
      </div>

      <div class="sect"><h2>Masukkan semua dataset anak</h2><span class="s">pilih satu folder, web mengolah semua file sendiri</span></div>
      <div class="wrap">
        <div class="card">
          <div class="drop" id="drop">
            <div class="ic"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v5M9.5 13.5 12 11l2.5 2.5"/></svg></div>
            <div class="tx"><b>Pilih folder dataset</b> (misalnya <span class="mono">Data eeg(PSB)</span> yang berisi folder <span class="mono">sub-…/eeg/</span>)<p>Web mencari file <span class="mono">RestingState</span>, <span class="mono">DespicableMe</span>, dan <span class="mono">contrastChangeDetection_run-1</span> (.set + _events.tsv) milik semua anak, lalu menjalankan langkah pengolahan yang sama untuk setiap file. File tidak dikirim ke mana pun. Bisa juga seret folder ke kotak ini.</p></div>
            <label class="btn go file">Pilih folder<input type="file" id="inpFolder" webkitdirectory directory multiple></label>
          </div>
        </div>
        <div id="olah"></div>
        <div class="card"><h3>Atau pakai hasil yang sudah ada</h3><p class="cap">Format: satu baris per anak per kondisi, kolom subjek, kondisi, theta_abs, theta_rel, alpha_abs, alpha_rel, beta_abs, beta_rel.</p>
          <div class="sumber-bar"><label class="btn file">Muat Excel / CSV hasil<input type="file" accept=".xlsx,.xls,.csv" class="inpGrup"></label>
          <button class="btn" id="btnBawaan">Pakai data kelompok (81 file, sudah diolah)</button>
          <a class="btn" href="./data/Data_EEG_27_Anak_Frontal_4_Kondisi.xlsx" download>Unduh Excel data kelompok</a></div></div>
      </div>

      <div class="sect"><h2>Menu</h2></div>
      <div class="wrap"><div class="card"><div class="tiles">
        <button class="tile" data-go="langkah"><span class="ic" style="background:#E03B3B">1</span><span class="t">Langkah-langkah</span><span class="d">${window.Langkah ? window.Langkah.jumlah : 15} langkah beranimasi, dari file mentah sampai TBR</span></button>
        <button class="tile" data-go="statistik" style="animation-delay:.08s"><span class="ic" style="background:#2a78d6">2</span><span class="t">Statistik</span><span class="d">Matriks 4 × 162, tabel siap uji, Shapiro-Wilk, Friedman, Wilcoxon</span></button>
        <button class="tile" data-go="kesimpulan" style="animation-delay:.16s"><span class="ic" style="background:#eb6834">3</span><span class="t">Kesimpulan</span><span class="d">Semua ukuran diuji, kesimpulan disusun dari angka</span></button>
        <a class="tile" href="./data/hasil_27_anak.csv" download style="animation-delay:.24s;text-decoration:none"><span class="ic" style="background:#6250d6">4</span><span class="t">Unduh CSV</span><span class="d">Hasil olahan 27 anak + info proses tiap file</span></a>
      </div></div></div>

      <div class="sect"><h2>Data dan kanal yang dipakai</h2></div>
      <div class="grid2">
        <div class="card"><h3>Tiga file, empat kondisi</h3><p class="cap">Dari 12 file per anak, kelompok kami memakai 3</p>
          ${tabel(["Kondisi", "File", "Cara diambil"], [
            [`<span class="dot" style="background:${KW.EC}"></span> Mata tertutup (EC)`, "RestingState", "penanda tutup mata (30)"],
            [`<span class="dot" style="background:${KW.EO}"></span> Mata terbuka (EO)`, "RestingState", "penanda buka mata (20)"],
            [`<span class="dot" style="background:${KW.VID}"></span> Menonton video (VID)`, "DespicableMe", "video_start sampai video_stop"],
            [`<span class="dot" style="background:${KW.TASK}"></span> Tugas kognitif (TASK)`, "contrastChangeDetection_run-1", "trial pertama sampai terakhir"],
          ])}
          <p class="note" style="margin-top:8px">Keempat kondisi direkam pada anak yang sama, jadi datanya berpasangan.</p></div>
        <div class="card"><h3>Alur singkat</h3><p class="cap">Detailnya di halaman Langkah-langkah</p>
          <div class="flow"><span class="f">Baca .set</span><span class="a">→</span><span class="f">Bandpass 1–40 Hz</span><span class="a">→</span><span class="f">Kondisi & kanal</span><span class="a">→</span><span class="f">Kanal buruk</span><span class="a">→</span><span class="f">Referensi rata-rata</span><span class="a">→</span><span class="f">ICA</span><span class="a">→</span><span class="f">Jendela 2 detik</span><span class="a">→</span><span class="f">PSD Welch</span><span class="a">→</span><span class="f">Daya pita & TBR</span></div>
          <div class="flow" style="margin-top:10px"><span class="f s">Matriks 4 × 162</span><span class="a">→</span><span class="f s">Shapiro-Wilk</span><span class="a">→</span><span class="f s">Friedman</span><span class="a">→</span><span class="f s">Wilcoxon + Bonferroni</span><span class="a">→</span><span class="f s">Kesimpulan</span></div></div>
      </div>`;
    hubungkanGo($("#beranda"));
    $("#inpFolder").onchange = (e) => e.target.files.length && siapkanDaftar(e.target.files);
    $$(".inpGrup", $("#beranda")).forEach((inp) => (inp.onchange = async (e) => { try { await muatFile(e.target.files[0]); toast("Data dimuat."); } catch (err) { toast(err.message, 6000); } }));
    $("#btnBawaan").onclick = () => { pakaiBawaan(); toast("Data kelompok dipakai."); };
    const dp = $("#drop");
    dp.ondragover = (e) => { e.preventDefault(); dp.classList.add("on"); };
    dp.ondragleave = () => dp.classList.remove("on");
    dp.ondrop = async (e) => { e.preventDefault(); dp.classList.remove("on"); const f = await kumpulkanDariDrop([...e.dataTransfer.items]); if (f.length) siapkanDaftar(f); };
    renderOlah();
  }

  // ================================================================ STATISTIK (dengan matriks)
  const HASIL = { semua: null };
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
  function matriksHTML(s) {
    const N = s.subs.length, nKol = N * 6;
    const nilai = (sub, k, b, j) => s.by.get(sub)[k][`${b}_${j}`];
    const head1 = s.subs.map((sub, i) => `<th colspan="6" style="text-align:center;border-left:2px solid #E4E7E5">${esc(sub)} <span class="note">(anak ${i + 1})</span></th>`).join("");
    const head2 = s.subs.map(() => SUBBAND.map(([, n]) => `<th colspan="2" style="text-align:center">${n.split(" ")[0]}</th>`).join("")).join("");
    const head3 = s.subs.map(() => SUBBAND.map(() => JENIS.map(([, n]) => `<th>${n.slice(0, 3)}</th>`).join("")).join("")).join("");
    const body = KOND.map((k) => `<tr><td><span class="dot" style="background:${KW[k]}"></span> ${KNAMA[k]}</td>${s.subs.map((sub) => SUBBAND.map(([b]) => JENIS.map(([j]) => `<td>${fmt(nilai(sub, k, b, j), j === "abs" ? 2 : 1)}</td>`).join("")).join("")).join("")}</tr>`).join("");
    return `<div class="step aktif" id="uM"><div class="hd"><span class="no">M</span><div><div class="tt">Matriks ${KOND.length} × ${nKol}</div><div class="ds">${N} anak × 3 subband × 2 jenis daya = ${nKol} kolom; 4 baris = 4 kondisi</div></div><button class="btn go" id="btnXLSX" style="margin-left:auto">Unduh Excel (matriks + statistik)</button></div>
      <div class="bd" style="display:block">
        <div class="formula">${N} anak × 3 subband (theta, alfa, beta) × 2 jenis daya (absolut µV², relatif %) = ${nKol} kolom
4 baris = 4 kondisi (mata tertutup, mata terbuka, video, tugas kognitif)
Total sel = 4 × ${nKol} = ${4 * nKol} nilai. TBR tidak masuk kolom karena = theta absolut ÷ beta absolut.</div>
        ${N ? `<div class="tbl matrix" style="margin-top:12px"><table><thead><tr><th rowspan="3">Kondisi</th>${head1}</tr><tr>${head2}</tr><tr>${head3}</tr></thead><tbody>${body}</tbody></table></div><p class="note">Geser ke kanan untuk melihat semua kolom.</p>` : `<div class="box">Belum ada anak dengan data lengkap.</div>`}
        <div class="row" style="justify-content:space-between;margin-top:12px"><div><b>Tabel siap uji</b> <span class="note">${N} baris anak × 4 kondisi, untuk satu ukuran</span></div><select id="selSiap">${UKURAN.map((u) => `<option value="${u.id}">${u.nama}</option>`).join("")}</select></div><div id="tblSiap" style="margin-top:8px"></div>
      </div></div>`;
  }
  function renderStatistik() {
    const s = siap();
    $("#statistik").innerHTML = kepala("Matriks dan uji statistik", "Semua anak disusun menjadi matriks, lalu empat kondisi dibandingkan pada anak yang sama. Jalankan tiap uji dengan tombolnya untuk melihat prosesnya.") + `
      <div class="wrap" style="margin-top:18px">
        <div class="card"><div class="row" style="justify-content:space-between"><div><h3>Sumber data ${pillSumber()}</h3><p class="cap">${DATA.rows.length} baris. Ganti data di Beranda (olah folder) atau muat file hasil di sini.</p></div>
          <div class="row"><label class="btn file">Muat Excel / CSV<input type="file" accept=".xlsx,.xls,.csv" class="inpGrup"></label><button class="btn" data-go="beranda">Olah folder di Beranda</button></div></div></div>
        ${cekSiapHTML(s)}
        ${matriksHTML(s)}
        <div class="card"><div class="row"><b>Ukuran yang diuji</b><select id="selUk">${UKURAN.map((u) => `<option value="${u.id}">${u.nama}</option>`).join("")}</select><span class="note">Ukuran utama: TBR frontal.</span></div></div>
        ${[["A", "Uji normalitas (Shapiro-Wilk)", "Mengecek apakah data tiap kondisi berdistribusi normal. Kalau ada yang tidak normal, dipakai uji non-parametrik."],
           ["B", "Uji Friedman", "Membandingkan 4 kondisi sekaligus. Tiap anak memberi peringkat 1–4 pada keempat kondisinya, lalu peringkat dijumlahkan."],
           ["C", "Uji Wilcoxon berpasangan + Bonferroni", "Membandingkan dua kondisi sekaligus untuk 6 pasangan. Batas p dikoreksi karena ada 6 uji."]].map(([id, t, d], i) =>
          `<div class="step ${i ? "kunci" : "aktif"}" id="u${id}"><div class="hd"><span class="no">${id}</span><div><div class="tt">${t}</div><div class="ds">${d}</div></div><span class="st">${i ? "Terkunci" : "Belum dijalankan"}</span></div><div class="bd" style="${i ? "" : "display:block"}"><div class="row"><button class="btn go" ${i ? "disabled" : ""}>Jalankan uji ${id}</button></div><div class="out"></div></div></div>`).join("")}
        <div class="card" id="hasilStat" style="display:none"></div>
      </div>`;
    const el = $("#statistik");
    hubungkanGo(el); hubungkanAneh(el);
    $$(".inpGrup", el).forEach((inp) => (inp.onchange = async (e) => { try { await muatFile(e.target.files[0]); toast("Data dimuat."); } catch (err) { toast(err.message, 6000); } }));
    const isiSiap = () => { const u = UK[$("#selSiap").value], M = s.M(u.id); $("#tblSiap").innerHTML = tabel(["Anak", ...KOND.map((k) => KNAMA[k])], M.map((r, i) => [esc(s.subs[i]), ...r.map((v) => fmt(v, u.d))])); };
    $("#selSiap").onchange = isiSiap; isiSiap();
    $("#btnXLSX").onclick = unduhExcel;
    $("#selUk").onchange = () => { const v = $("#selUk").value; renderStatistik(); $("#selUk").value = v; };
    const tandai = (id, st) => { const e = $("#u" + id); e.classList.remove("kunci", "aktif", "selesai"); e.classList.add(st); $(".st", e).textContent = { kunci: "Terkunci", aktif: "Belum dijalankan", selesai: "Selesai" }[st]; $(".bd", e).style.display = st === "kunci" ? "none" : "block"; $("button", e).disabled = st === "kunci"; };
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
      const u = ukur(), f = h.fr, R = f.R, ss = siap();
      $("#uB .out").innerHTML = `<div><b style="font-size:13.5px">Langkah 1. Peringkat per anak</b> <span class="note">(1 = nilai terkecil di antara 4 kondisi anak itu)</span></div>` +
        tabel(["Anak", ...KOND.map((k) => `${k} nilai`), ...KOND.map((k) => `${k} peringkat`)], h.M.map((r, i) => [esc(ss.subs[i] || i + 1), ...r.map((v) => fmt(v, u.d)), ...f.ranks[i].map((v) => fmt(v, v % 1 ? 1 : 0))])) +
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
  function kalimat(h, u) {
    const f = h.fr, sig = h.wx.filter((w) => w.pB < ALPHA);
    if (f.p < ALPHA) return `Ada perbedaan ${u.k} antar-kondisi, χ²(${f.df}) = ${fmt(f.chi2, 2)}, ${pTxt(f.p)}, W = ${fmt(f.W, 3)}. ${sig.length ? "Pasangan yang berbeda setelah Bonferroni: " + sig.map((w) => `${KNAMA[w.b]} ${w.Z > 0 ? "lebih tinggi" : "lebih rendah"} dari ${KNAMA[w.a]} (p Bonferroni ${pTxt(w.pB).slice(2)}, r = ${fmt(w.r, 2)})`).join("; ") + "." : "Tidak ada pasangan yang lolos koreksi Bonferroni."}`;
    return `Tidak ditemukan perbedaan ${u.k} yang signifikan antar-kondisi, χ²(${f.df}) = ${fmt(f.chi2, 2)}, ${pTxt(f.p)}, W = ${fmt(f.W, 3)}. Artinya belum cukup bukti adanya perbedaan, bukan bukti bahwa keempat kondisi sama.`;
  }
  function tampilHasil(h, u) {
    const el = $("#hasilStat"); el.style.display = "block";
    el.innerHTML = `<h3>Hasil uji: ${u.nama}</h3><p class="cap">${h.N} anak, daerah frontal</p>
      <canvas id="cBox"></canvas>
      ${tabel(["Kondisi", "Median", "Q1", "Q3", "Min – maks", "Rata-rata ± SD"], KOND.map((k, j) => { const d = h.desk[j]; return [`<span class="dot" style="background:${KW[k]}"></span> ${KNAMA[k]}`, `<b>${fmt(d.md, u.d)}</b>`, fmt(d.q1, u.d), fmt(d.q3, u.d), `${fmt(d.mn, u.d)} – ${fmt(d.mx, u.d)}`, `${fmt(d.mean, u.d)} ± ${fmt(d.sd, u.d)}`]; }))}
      <div class="box ${h.fr.p < ALPHA ? "ok" : "warn"}" style="margin-top:12px"><b>Kesimpulan:</b> ${kalimat(h, u)}</div>
      <p class="note">Median dilaporkan karena data tidak normal dan ada nilai ekstrem. Garis tipis menghubungkan nilai anak yang sama.</p>`;
    boxplot($("#cBox"), KOND.map((k, j) => ({ lab: KNAMA[k], c: KW[k], v: h.M.map((r) => r[j]) })), { ylab: u.nama });
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function unduhExcel() {
    const s = siap(), N = s.subs.length;
    if (!N) return toast("Belum ada data lengkap.");
    if (!window.XLSX) { unduh("matriks.csv", matriksAOA(s).map((r) => r.join(",")).join("\n")); return toast("Pembaca Excel belum termuat (butuh internet). Matriks diunduh sebagai CSV."); }
    const wb = XLSX.utils.book_new(), add = (nama, aoa) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), nama);
    const dataAsal = [["subjek", "kondisi", "daerah", ...NILAI, "umur", "jk", ...QC], ...DATA.rows.map((r) => [r.subjek, r.kondisi, "Frontal (Fz, F3, F4)", ...NILAI.map((c) => (Number.isFinite(r[c]) ? r[c] : "")), ...(DATA.peserta[r.subjek] || ["", ""]), ...QC.map((c) => r[c] ?? "")])];
    add("Data_hasil", dataAsal);
    add("Keterangan", [
      ["Data EEG 4 kondisi, daerah frontal (Fz, F3, F4)"], [`Sumber data: ${DATA.nama}`], [],
      ["Sheet Data_hasil bisa dimuat ulang ke web (Beranda → Muat Excel / CSV hasil)."],
      [`Matriks: ${N} anak × 3 subband (theta, alfa, beta) × 2 jenis daya (absolut µV², relatif %) = ${N * 6} kolom; 4 baris = 4 kondisi.`],
      ["Sheet TBR, theta_abs, dst.: tabel siap uji, satu baris per anak, kolom EC, EO, VID, TASK."],
      ["TBR = theta_abs ÷ beta_abs."],
      ["Statistik: Shapiro-Wilk, Friedman, Wilcoxon berpasangan (d = kondisi kedua − kondisi pertama), koreksi Bonferroni ×6, r = |Z| ÷ √N."],
      ["EC = mata tertutup, EO = mata terbuka (RestingState); VID = DespicableMe; TASK = contrastChangeDetection_run-1."],
      ...DATA.catatan.map((c) => [c]),
    ]);
    add(`Matriks_${N * 6}`, matriksAOA(s));
    UKURAN.forEach((u) => add(u.id, [["subjek", ...KOND], ...s.M(u.id).map((r, i) => [s.subs[i], ...r.map((v) => (Number.isFinite(v) ? v : ""))])]));
    add("Statistik", statistikAOA(s));
    XLSX.writeFile(wb, `EEG_${N}_anak_matriks_dan_statistik.xlsx`);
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

  // ================================================================ KESIMPULAN
  function renderKesimpulan() {
    const s = siap();
    $("#kesimpulan").innerHTML = kepala("Analisis semua data dan kesimpulan", "Semua ukuran diuji dengan alur yang sama, lalu kesimpulannya disusun otomatis dari angka.") + `
      <div class="wrap" style="margin-top:18px">${cekSiapHTML(s)}
        <div class="card"><div class="row" style="justify-content:space-between"><div><h3>Analisis semua ukuran</h3><p class="cap">TBR, theta, alfa, dan beta (absolut dan relatif) untuk ${s.subs.length} anak · ${pillSumber()}</p></div><button class="btn go" id="btnSemua">Jalankan analisis semua</button></div><div class="out" id="outSemua"></div></div>
      </div>`;
    hubungkanAneh($("#kesimpulan"));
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
  let HAL = "";
  function renderSemua() { renderBeranda(); renderStatistik(); renderKesimpulan(); if (HAL === "langkah") window.Langkah.tampil(); }
  function route() {
    const id = (location.hash || "#beranda").slice(1), ok = ["beranda", "langkah", "statistik", "kesimpulan"].includes(id) ? id : "beranda";
    $$(".page").forEach((p) => p.classList.toggle("on", p.id === ok));
    $$("#nav button").forEach((b) => b.classList.toggle("on", b.dataset.go === ok));
    if (ok === "langkah" && HAL !== "langkah") window.Langkah.tampil();
    if (ok !== "langkah") window.Langkah.berhenti();
    HAL = ok;
    window.scrollTo(0, 0);
  }
  window.APP = { siap, hitung: (uk) => hitungSemua(siap(), uk), namaData: () => DATA.nama };
  window.addEventListener("hashchange", route);
  hubungkanGo($("#nav"));
  pakaiBawaan();
  route();
})();
