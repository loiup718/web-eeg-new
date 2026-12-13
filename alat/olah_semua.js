// olah_semua.js — menjalankan engine.js (mesin yang SAMA dengan web) untuk semua file EEG.
// Pakai: node olah_semua.js "<folder hasil ekstrak>" "<file csv keluaran>"
// Butuh Node 20+ (File, Blob, DecompressionStream bawaan).
const fs = require("fs"), path = require("path"), vm = require("vm");
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "js", "engine.js"), "utf8"), { filename: "engine.js" });
const E = globalThis.Engine;
const root = process.argv[2], out = process.argv[3] || path.join(__dirname, "hasil_semua_anak.csv");
const POLA = /_task-(RestingState|DespicableMe|contrastChangeDetection_run-1)_eeg\.set$/i;
function cari(d, acc = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) cari(p, acc); else if (POLA.test(e.name)) acc.push(p); } return acc; }
const asFile = (p) => new File([fs.readFileSync(p)], path.basename(p));
const KOLOM = ["subjek", "kondisi", "delta_abs", "delta_rel", "theta_abs", "theta_rel", "alpha_abs", "alpha_rel", "beta_abs", "beta_rel", "TBR", "file", "fs_asli", "durasi_detik", "n_kanal_buruk", "n_ica_dibuang", "ambang_uv", "n_jendela_total", "n_jendela_bersih", "n_jendela_dipakai", "status"];
const csv = (v) => { const s = v === undefined || v === null ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
(async () => {
  const sets = cari(root).sort();
  console.log(`${sets.length} file .set ditemukan`);
  const rows = [];
  for (const [n, p] of sets.entries()) {
    const dir = path.dirname(p), base = path.basename(p).replace(/_eeg\.set$/i, "");
    const files = [asFile(p)];
    for (const ext of ["_events.tsv"]) if (fs.existsSync(path.join(dir, base + ext))) files.push(asFile(path.join(dir, base + ext)));
    const fdt = p.replace(/\.set$/i, ".fdt"); if (fs.existsSync(fdt)) files.push(asFile(fdt));
    const t0 = Date.now();
    try {
      const rec = await E.load(files);
      if (rec.segErr) throw new Error(rec.segErr);
      const kondisi = [...new Set(rec.segs.map((s) => s.k))], kanal = rec.frontal;
      const bp = await E.stepBandpass(rec, () => {});
      const rf = E.stepReferensi(rec, bp, kanal);
      const ica = await E.stepICA(rec, bp, rf, () => {});
      const ep = E.stepEpoch(rec, bp, ica.sinyal, rf.frontal, kondisi);
      const ps = await E.stepPSD(bp, ica.sinyal, rf.frontal, ep, kondisi, () => {});
      const ft = E.stepFitur(ps, kondisi);
      for (const k of kondisi) rows.push({ subjek: rec.sub, kondisi: k, ...ft[k], file: path.basename(p), fs_asli: rec.fs, durasi_detik: rec.dur.toFixed(1), n_kanal_buruk: rf.nBuruk, n_ica_dibuang: ica.dilewati ? "ICA dilewati" : ica.buang.length, ambang_uv: ep.T.toFixed(2), n_jendela_total: ep.per[k].total, n_jendela_bersih: ep.per[k].bersih, n_jendela_dipakai: ep.per[k].dipakai, status: "ok" });
      console.log(`[${n + 1}/${sets.length}] ${path.basename(p)} OK (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    } catch (e) {
      rows.push({ subjek: (path.basename(p).match(/sub-[A-Za-z0-9]+/) || [""])[0], kondisi: "", file: path.basename(p), status: "GAGAL: " + e.message });
      console.log(`[${n + 1}/${sets.length}] ${path.basename(p)} GAGAL: ${e.message}`);
    }
    fs.writeFileSync(out, [KOLOM.join(","), ...rows.map((r) => KOLOM.map((c) => csv(r[c])).join(","))].join("\n"));
  }
  console.log(`Selesai. ${rows.filter((r) => r.status === "ok").length} baris hasil ditulis ke ${out}`);
})();
