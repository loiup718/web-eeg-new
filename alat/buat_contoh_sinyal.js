// Membuat data animasi halaman Langkah-langkah dari sinyal asli satu anak (mesin = engine.js web).
const fs = require("fs"), path = require("path"), vm = require("vm");
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(process.argv[2], "utf8"));
const E = globalThis.Engine, DIR = process.argv[3], OUT = process.argv[4];
const r = (a, d = 2) => Array.from(a, (v) => +(+v).toFixed(d));
const asFile = (p) => new File([fs.readFileSync(p)], path.basename(p));
const sd = (a) => { let m = 0; for (const v of a) m += v; m /= a.length; let s = 0; for (const v of a) s += (v - m) ** 2; return Math.sqrt(s / a.length); };
async function satu(task) {
  const base = path.join(DIR, `sub-NDARRW680PHD_task-${task}`);
  const rec = await E.load([asFile(base + "_eeg.set"), asFile(base + "_events.tsv")]);
  const out = { file: path.basename(base + "_eeg.set"), fs: rec.fs, nch: rec.nch, n: rec.n, dur: +rec.dur.toFixed(2), labels: rec.labels.length, size: fs.statSync(base + "_eeg.set").size,
    events: rec.events.map((e) => [+e.t.toFixed(2), e.v]), segs: rec.segs.map((s) => ({ k: s.k, a: +s.a.toFixed(2), b: +s.b.toFixed(2) })) };
  const kondisi = [...new Set(rec.segs.map((s) => s.k))];
  const iFz = rec.frontal[0].i;
  // contoh 4 detik mentah Fz (500 Hz), dari detik t0
  const t0 = (rec.segs.find((s) => s.k === "EO") || rec.segs[0]).a + 2;
  const raw = []; for (let i = Math.round(t0 * rec.fs); i < Math.round((t0 + 4) * rec.fs); i++) raw.push(rec.data[i * rec.nch + iFz]);
  out.t0 = +t0.toFixed(2); out.rawFz = r(raw, 1); out.rawMean = +(raw.reduce((a, b) => a + b, 0) / raw.length).toFixed(1);
  const bp = await E.stepBandpass(rec, () => {});
  const fs2 = bp.fs2, a2 = Math.round(t0 * fs2), L4 = Math.round(4 * fs2);
  out.fs2 = fs2; out.bpFz = r(bp.filt[iFz].slice(a2, a2 + L4), 2);
  out.specRaw = { f: bp.spec.fRaw, p: r(bp.spec.raw.map((v) => Math.log10(Math.max(v, 1e-6))), 3) };
  out.specBp = { f: bp.spec.fFilt, p: r(bp.spec.filt.map((v) => Math.log10(Math.max(v, 1e-6))), 3) };
  const rf = E.stepReferensi(rec, bp, rec.frontal);
  out.kanal = rf.status.map((s) => [s.nama, +s.sd.toFixed(2), +s.z.toFixed(2), s.buruk ? 1 : 0]);
  out.nBuruk = rf.nBuruk; out.nBaik = rf.nBaik;
  out.refBefore = r(bp.filt[iFz].slice(a2, a2 + L4), 2);
  out.refAfter = r(rf.sinyal[iFz].slice(a2, a2 + L4), 2);
  out.refSig = r(rf.ref.slice(a2, a2 + L4), 2);
  const ica = await E.stepICA(rec, bp, rf, () => {});
  out.ica = { dilewati: ica.dilewati, nKanal: ica.nKanal, nKomp: ica.nKomp, iter: ica.iter,
    komp: ica.komp ? ica.komp.map((k) => [k.j, +k.absR.toFixed(3), +k.z.toFixed(2), k.dibuang ? 1 : 0]) : [] };
  if (!ica.dilewati) {
    // jendela 10 detik dengan kedipan terbesar (VEOG) di dalam segmen terpakai
    const L10 = Math.round(10 * fs2); let best = 0, bi = 0;
    for (const s of rec.segs) for (let i = Math.round(s.a * fs2); i + L10 <= Math.round(s.b * fs2); i += Math.round(fs2)) {
      let lo = Infinity, hi = -Infinity; for (let k = i; k < i + L10; k++) { lo = Math.min(lo, ica.veog[k]); hi = Math.max(hi, ica.veog[k]); }
      if (hi - lo > best) { best = hi - lo; bi = i; } }
    const sl = (a) => r(Array.from(a.slice(bi, bi + L10)).filter((_, i) => i % 2 === 0), 2);
    const buang = ica.buang[0];
    out.ica.t0 = +(bi / fs2).toFixed(2); out.ica.veog = sl(ica.veog); out.ica.pre = sl(rf.sinyal[iFz]); out.ica.post = sl(ica.sinyal[iFz]);
    out.ica.comp = buang ? sl(ica.S[buang.j]) : null; out.ica.r = buang ? +buang.absR.toFixed(3) : null;
  }
  const ep = E.stepEpoch(rec, bp, ica.sinyal, rf.frontal, kondisi);
  out.ep = { T: +ep.T.toFixed(2), med: +ep.mp.toFixed(2), mad: +ep.mad.toFixed(2), N: ep.N, per: ep.per,
    wins: ep.wins.map((w) => [w.k, +w.t.toFixed(1), +w.ptp.toFixed(1), w.ok ? 1 : 0, w.dipakai ? 1 : 0]) };
  // contoh satu jendela 2 detik (rata-rata Fz,F3,F4) + PSD satu jendela
  const w1 = ep.wins.find((w) => w.dipakai), Lw = ep.L;
  const avg = new Float32Array(Lw); rf.frontal.forEach((c) => { for (let i = 0; i < Lw; i++) avg[i] += ica.sinyal[c.i][w1.i + i] / rf.frontal.length; });
  out.win1 = { k: w1.k, t: +w1.t.toFixed(1), x: r(avg, 2) };
  const fr = E.range(0.5, 45, 0.5);
  out.win1.psd = r(E.welch(avg, fs2, fr, 1), 4);
  const ps = await E.stepPSD(bp, ica.sinyal, rf.frontal, ep, kondisi, () => {});
  out.psd = { f: ps.freqs, p: Object.fromEntries(kondisi.map((k) => [k, r(ps.psd[k], 4)])) };
  const ft = E.stepFitur(ps, kondisi);
  out.fitur = Object.fromEntries(kondisi.map((k) => [k, Object.fromEntries(Object.entries(ft[k]).map(([a, b]) => [a, +b.toFixed(4)]))]));
  // contoh 3 kanal frontal 4 detik setelah ICA (untuk "pilih kanal")
  out.frontal = rf.frontal.map((c) => ({ nama: c.nama, egi: c.egi, x: r(ica.sinyal[c.i].slice(a2, a2 + L4), 2) }));
  return out;
}
(async () => {
  const res = {};
  for (const t of ["RestingState", "DespicableMe", "contrastChangeDetection_run-1"]) { const t0 = Date.now(); res[t] = await satu(t); console.log(t, ((Date.now() - t0) / 1000).toFixed(0) + " s"); }
  const s = "/* Data animasi halaman Langkah-langkah: sinyal ASLI sub-NDARRW680PHD, dihitung dengan engine.js yang sama. Dibuat oleh alat/buat_contoh_sinyal.js */\nwindow.SINYAL = " + JSON.stringify({ sub: "sub-NDARRW680PHD", umur: 12.39, jk: "L", ...res }) + ";\n";
  fs.writeFileSync(OUT, s); console.log("ukuran", (s.length / 1024).toFixed(0), "KB");
})();
