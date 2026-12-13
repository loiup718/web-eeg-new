/* engine.js — pengolahan satu berkas EEG (EEGLAB .set + _events.tsv) di browser.
   Urutan: baca → bandpass 1–40 Hz → pilih kondisi & kanal → kanal buruk & referensi rata-rata
   → ICA (buang komponen mata) → potong jendela 2 detik → PSD Welch → daya pita & TBR.
   Tidak ada data yang dikirim ke server. */
(function () {
  const jeda = () => new Promise((r) => setTimeout(r, 15));
  // ---------- pembaca MAT v5 ----------
  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function element(u8, pos) {
    const dv = new DataView(u8.buffer, u8.byteOffset);
    let type = dv.getUint32(pos, true);
    if (type >>> 16) return { type: type & 0xffff, data: u8.subarray(pos + 4, pos + 4 + (type >>> 16)), next: pos + 8 };
    const len = dv.getUint32(pos + 4, true);
    return { type, data: u8.subarray(pos + 8, pos + 8 + len), next: pos + 8 + (type === 15 ? len : Math.ceil(len / 8) * 8) };
  }

  const TYPES = { 1: Int8Array, 2: Uint8Array, 3: Int16Array, 4: Uint16Array, 5: Int32Array, 6: Uint32Array, 7: Float32Array, 9: Float64Array, 16: Uint8Array, 17: Uint16Array };
  function numbers(el) {
    const T = TYPES[el.type];
    if (!T) return [];
    const d = el.data.byteOffset % T.BYTES_PER_ELEMENT ? el.data.slice() : el.data;
    return new T(d.buffer, d.byteOffset, d.byteLength / T.BYTES_PER_ELEMENT);
  }
  const text = (a) => { let s = ""; for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return s; };

  function matrix(u8) {
    if (!u8.length) return { name: "", value: [] };
    const flags = element(u8, 0), dimEl = element(u8, flags.next), nameEl = element(u8, dimEl.next);
    const cls = numbers(flags)[0] & 0xff;
    const dims = Array.from(numbers(dimEl));
    const count = dims.reduce((a, b) => a * b, 1);
    const name = text(nameEl.data);
    let pos = nameEl.next;
    if (cls === 2) { // struct
      const lenEl = element(u8, pos), namesEl = element(u8, lenEl.next);
      const L = numbers(lenEl)[0], fields = [];
      for (let i = 0; i < namesEl.data.length; i += L) fields.push(text(namesEl.data.subarray(i, i + L)).replace(/\0.*$/, ""));
      pos = namesEl.next;
      const list = [];
      for (let k = 0; k < count; k++) {
        const obj = {};
        for (const f of fields) { const e = element(u8, pos); obj[f] = matrix(e.data).value; pos = e.next; }
        list.push(obj);
      }
      return { name, value: list };
    }
    if (cls === 1) { // cell
      const list = [];
      for (let k = 0; k < count; k++) { const e = element(u8, pos); list.push(matrix(e.data).value); pos = e.next; }
      return { name, value: list };
    }
    if (cls === 3 || cls === 5 || cls > 15) return { name, value: [] };
    const real = element(u8, pos);
    const arr = numbers(real);
    return { name, value: cls === 4 ? text(arr) : arr, dims };
  }

  async function readSet(file, allFiles) {
    const u8 = new Uint8Array(await file.arrayBuffer());
    const header = text(u8.subarray(0, 20));
    if (header.startsWith("MATLAB 7.3")) throw new Error(`${file.name} berformat MATLAB v7.3 (HDF5) yang belum bisa dibaca di browser. Simpan ulang dari EEGLAB sebagai v7.`);
    if (!header.startsWith("MATLAB 5.0")) throw new Error(`${file.name} bukan berkas EEGLAB .set yang dikenali.`);
    let vars = {}, pos = 128;
    while (pos + 8 <= u8.length) {
      let e = element(u8, pos);
      pos = e.next;
      if (e.type === 15) e = element(await inflate(e.data), 0);
      if (e.type !== 14) continue;
      const m = matrix(e.data);
      vars[m.name] = m.value;
    }
    if (vars.EEG) vars = vars.EEG[0];
    const one = (v) => (v && v.length !== undefined ? v[0] : v);
    const fs = Number(one(vars.srate)), nch = Number(one(vars.nbchan)), n = Number(one(vars.pnts));
    let data = vars.data;
    if (typeof data === "string") {
      const fdt = allFiles.find((f) => f.name === data.split(/[\\/]/).pop()) || allFiles.find((f) => f.name === file.name.replace(/\.set$/i, ".fdt"));
      if (!fdt) throw new Error(`${file.name} memerlukan berkas ${data}; pilih juga berkas .fdt itu.`);
      data = new Float32Array(await fdt.arrayBuffer());
    }
    if (!fs || !nch || !n || !data || data.length < nch * n) throw new Error(`${file.name}: data sinyal tidak lengkap.`);
    const labels = (vars.chanlocs || []).map((c, i) => String(c.labels || `E${i + 1}`));
    return { fs, nch, n, data, labels };
  }

  // ---------- event & peran berkas ----------
  function parseEvents(textTsv) {
    const lines = textTsv.trim().split(/\r?\n/);
    const head = lines[0].split("\t");
    const io = head.indexOf("onset"), iv = head.indexOf("value") >= 0 ? head.indexOf("value") : head.indexOf("trial_type");
    return lines.slice(1).map((l) => l.split("\t")).map((c) => ({ t: Number(c[io]), v: String(c[iv] || "").trim() })).filter((e) => Number.isFinite(e.t)).sort((a, b) => a.t - b.t);
  }
  function roleOf(name) {
    if (/RestingState/i.test(name)) return "rest";
    if (/DespicableMe|video|movie|Diary|FunwithFractals|ThePresent/i.test(name)) return "video";
    if (/contrastChange|seqLearning|symbolSearch|surroundSupp/i.test(name)) return "task";
    return null;
  }
  const ROLE_NAMA = { rest: "Istirahat (RestingState)", video: "Menonton video (DespicableMe)", task: "Tugas kognitif (contrastChangeDetection)" };
  function segments(role, events, dur) {
    const out = [];
    if (role === "rest") {
      const marks = events.filter((e) => /instructed_to(Open|Close)Eyes/i.test(e.v));
      marks.forEach((e, i) => {
        const k = /Open/i.test(e.v) ? "EO" : "EC";
        const a = e.t + 1, b = Math.min(marks[i + 1]?.t ?? dur, e.t + (k === "EO" ? 20 : 40), dur);
        if (b - a >= 2) out.push({ k, a, b });
      });
      if (!out.some((s) => s.k === "EO") || !out.some((s) => s.k === "EC")) throw new Error("Penanda buka/tutup mata (instructed_toOpenEyes / instructed_toCloseEyes) tidak ditemukan di _events.tsv.");
      return out;
    }
    const start = events.find((e) => /video_start/i.test(e.v)), stop = events.find((e) => /video_stop/i.test(e.v));
    const trials = events.filter((e) => /trial_start|Target/i.test(e.v));
    let a = 1, b = dur;
    if (role === "video" && start) { a = start.t + 1; b = stop ? stop.t : dur; }
    if (role === "task" && trials.length > 1) { a = trials[0].t + 1; b = Math.min(dur, trials[trials.length - 1].t + 3); }
    return [{ k: role === "video" ? "VID" : "TASK", a, b: Math.min(b, dur) }];
  }

  // ---------- filter ----------
  function biquad(type, fc, fs, q) {
    const w = (2 * Math.PI * fc) / fs, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    const b = type === "hp" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [(1 - c) / 2, 1 - c, (1 - c) / 2];
    return [b[0] / a0, b[1] / a0, b[2] / a0, (-2 * c) / a0, (1 - al) / a0];
  }
  function pass(x, [b0, b1, b2, a1, a2]) {
    let z1 = 0, z2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[i] = y; }
  }
  // Butterworth orde 4 (high-pass lo + low-pass hi), maju-mundur → zero-phase
  function bandpass(x, fs, lo, hi) {
    let m = 0; for (const v of x) m += v; m /= x.length;
    const y = Float32Array.from(x, (v) => v - m);
    const sos = [0.5412, 1.3066].flatMap((q) => [biquad("hp", lo, fs, q), biquad("lp", hi, fs, q)]);
    for (let d = 0; d < 2; d++) { sos.forEach((s) => pass(y, s)); y.reverse(); }
    return y;
  }
  const down = (x, k) => { if (k === 1) return x; const y = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < y.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; y[i] = s / k; } return y; };
  const meanOf = (list) => { const y = new Float32Array(list[0].length); list.forEach((x) => x.forEach((v, i) => (y[i] += v / list.length))); return y; };
  const median = (a) => { const s = [...a].sort((x, y) => x - y); const h = (s.length - 1) / 2; return (s[Math.floor(h)] + s[Math.ceil(h)]) / 2; };

  // ---------- PSD (jendela Hann, satu sisi, satuan µV²/Hz) ----------
  const TAB = new Map();
  function psdWin(x, start, L, fs, freqs) {
    const key = L + "|" + fs + "|" + freqs.length + "|" + freqs[0];
    let t = TAB.get(key);
    if (!t) {
      const w = new Float64Array(L); let sw = 0;
      for (let n = 0; n < L; n++) { w[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / L); sw += w[n] * w[n]; }
      t = { w, sw, c: freqs.map((f) => Float64Array.from({ length: L }, (_, n) => Math.cos((2 * Math.PI * f * n) / fs))), s: freqs.map((f) => Float64Array.from({ length: L }, (_, n) => Math.sin((2 * Math.PI * f * n) / fs))) };
      TAB.set(key, t);
    }
    let m = 0; for (let n = 0; n < L; n++) m += x[start + n]; m /= L;
    const y = new Float64Array(L); for (let n = 0; n < L; n++) y[n] = t.w[n] * (x[start + n] - m);
    return freqs.map((f, k) => { const c = t.c[k], s = t.s[k]; let re = 0, im = 0; for (let n = 0; n < L; n++) { re += y[n] * c[n]; im += y[n] * s[n]; } return (2 * (re * re + im * im)) / (fs * t.sw); });
  }
  function welch(x, fs, freqs, maxWin = 60) {
    const L = Math.round(2 * fs), hop = Math.round(fs), starts = [];
    for (let i = 0; i + L <= x.length; i += hop) starts.push(i);
    const step = Math.max(1, Math.ceil(starts.length / maxWin)), use = starts.filter((_, i) => i % step === 0);
    const out = new Array(freqs.length).fill(0);
    use.forEach((s) => psdWin(x, s, L, fs, freqs).forEach((v, k) => (out[k] += v / use.length)));
    return out;
  }
  const range = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => +(a + i * d).toFixed(3));

  // ---------- aljabar kecil untuk ICA ----------
  function jacobi(A) { // nilai & vektor eigen matriks simetris (array of arrays)
    const n = A.length, a = A.map((r) => [...r]), V = a.map((_, i) => a.map((_, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 100; sweep++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2;
      if (off < 1e-20) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
        for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
        for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
      }
    }
    return { d: a.map((r, i) => r[i]), V };
  }
  const matMul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const T_ = (A) => A[0].map((_, j) => A.map((r) => r[j]));
  function symDecorr(W) { // W ← (W Wᵀ)^(-1/2) W
    const { d, V } = jacobi(matMul(W, T_(W)));
    const S = V.map((r) => r.map((v, j) => v / Math.sqrt(Math.max(d[j], 1e-12))));
    return matMul(matMul(S, T_(V)), W);
  }
  function corr(a, b) {
    const n = Math.min(a.length, b.length); let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
    let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
    return sab / Math.sqrt(saa * sbb || 1);
  }
  // FastICA simetris (fungsi logcosh). X: array m kanal × T sampel
  function fastICA(X, nComp) {
    const m = X.length, T = X[0].length, mu = X.map((r) => { let s = 0; for (const v of r) s += v; return s / T; });
    const stepS = Math.max(1, Math.floor(T / 15000)), idx = []; for (let i = 0; i < T; i += stepS) idx.push(i);
    const n = idx.length;
    const Xs = X.map((r, c) => Float64Array.from(idx, (i) => r[i] - mu[c]));
    const C = Xs.map((a) => Xs.map((b) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s / n; }));
    const { d, V } = jacobi(C);
    const order = d.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, nComp).filter((x) => x[0] > 1e-9 * Math.abs(d[0] || 1) && x[0] > 0);
    const p = order.length;
    const K = order.map(([v, i]) => V.map((row) => row[i] / Math.sqrt(v)));   // p × m
    const Kinv = V.map((row) => order.map(([v, i]) => row[i] * Math.sqrt(v))); // m × p
    const Z = K.map((k) => { const z = new Float64Array(n); for (let c = 0; c < m; c++) { const kc = k[c], x = Xs[c]; for (let i = 0; i < n; i++) z[i] += kc * x[i]; } return z; });
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
    let W = symDecorr(Array.from({ length: p }, () => Array.from({ length: p }, rnd)));
    let iter = 0;
    for (; iter < 300; iter++) {
      const Wn = W.map((w) => {
        const g = new Float64Array(n); let gp = 0;
        for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < p; j++) s += w[j] * Z[j][i]; const t = Math.tanh(s); g[i] = t; gp += 1 - t * t; }
        return w.map((wj, j) => { let s = 0; const z = Z[j]; for (let i = 0; i < n; i++) s += z[i] * g[i]; return s / n - (gp / n) * wj; });
      });
      const W2 = symDecorr(Wn);
      let lim = 0; W2.forEach((w, i) => { lim = Math.max(lim, Math.abs(Math.abs(w.reduce((s, v, j) => s + v * W[i][j], 0)) - 1)); });
      W = W2; if (lim < 1e-4) break;
    }
    const U = matMul(W, K);            // unmixing p × m
    const A = matMul(Kinv, T_(W));     // mixing   m × p
    const S = U.map((u) => { const s = new Float32Array(T); for (let c = 0; c < m; c++) { const uc = u[c], x = X[c], mc = mu[c]; for (let i = 0; i < T; i++) s[i] += uc * (x[i] - mc); } return s; });
    return { S, A, U, mu, iter: iter + 1, p };
  }

  // ---------- langkah-langkah ----------
  const FRONTAL = [["E11", "Fz"], ["E24", "F3"], ["E124", "F4"]];
  const MATA = { atas: ["E8", "E25"], bawah: ["E126", "E127"], kiri: ["E128"], kanan: ["E125"] };
  const ICA_KANAL = ["E11", "E24", "E124", "E8", "E25", "E126", "E127", "E125", "E128", "E4", "E5", "E6", "E10", "E12", "E15", "E16", "E18", "E19", "E20", "E118"];
  const PITA = { delta: [1, 4], theta: [4, 8], alpha: [8, 13], beta: [13, 30] };

  async function load(fileList) {
    const files = [...fileList];
    const set = files.find((f) => /\.set$/i.test(f.name));
    if (!set) throw new Error("Pilih satu berkas .set (boleh bersama _events.tsv dan .fdt-nya).");
    const base = set.name.replace(/_eeg\.set$/i, "").replace(/\.set$/i, "");
    const ev = files.find((f) => /_events\.tsv$/i.test(f.name) && f.name.startsWith(base)) || files.find((f) => /_events\.tsv$/i.test(f.name));
    const eeg = await readSet(set, files);
    const role = roleOf(set.name);
    const events = ev ? parseEvents(await ev.text()) : [];
    const dur = eeg.n / eeg.fs;
    let segs = [], segErr = null;
    if (!role) segErr = "Nama berkas bukan RestingState, DespicableMe, atau contrastChangeDetection.";
    else if (!ev) segErr = "Berkas _events.tsv belum dipilih, jadi kondisi belum bisa dipotong.";
    else { try { segs = segments(role, events, dur); } catch (e) { segErr = e.message; } }
    const sub = (set.name.match(/sub-[A-Za-z0-9]+/) || [base])[0];
    const find = (nm) => eeg.labels.findIndex((l) => l.toLowerCase() === nm.toLowerCase());
    let frontal = FRONTAL.map(([e, n]) => ({ egi: e, nama: n, i: find(e) >= 0 ? find(e) : find(n) })).filter((c) => c.i >= 0);
    return { file: set.name, evFile: ev?.name || null, size: set.size, sub, role, roleNama: ROLE_NAMA[role] || "Tidak dikenali", ...eeg, dur, events, segs, segErr, frontal };
  }

  function rawChannel(rec, c) { const y = new Float32Array(rec.n); for (let i = 0; i < rec.n; i++) y[i] = rec.data[i * rec.nch + c]; return y; }

  async function stepBandpass(rec, say) {
    const k = Math.max(1, Math.round(rec.fs / 250)), fs2 = rec.fs / k;
    const raw = rec.frontal.map((c) => rawChannel(rec, c.i));
    const rawMean = meanOf(raw);
    const filt = new Array(rec.nch), sd = new Array(rec.nch);
    for (let c = 0; c < rec.nch; c++) {
      const f = down(bandpass(rawChannel(rec, c), rec.fs, 1, 40), k);
      filt[c] = f;
      let s = 0, ss = 0; for (let i = 0; i < f.length; i += 5) { s += f[i]; ss += f[i] * f[i]; } const m = Math.ceil(f.length / 5);
      sd[c] = Math.sqrt(Math.max(0, ss / m - (s / m) ** 2));
      if (c % 8 === 7) { say(`Bandpass kanal ${c + 1} dari ${rec.nch} …`); await jeda(); }
    }
    const filtMean = meanOf(rec.frontal.map((c) => filt[c.i]));
    const fShow = range(0.5, 80, 0.5), fShow2 = range(0.5, Math.min(80, fs2 / 2 - 1), 0.5);
    const out = { fs2, k, filt, sd, rawMean, filtMean, spec: { fRaw: fShow, raw: welch(rawMean, rec.fs, fShow, 40), fFilt: fShow2, filt: welch(filtMean, fs2, fShow2, 40) } };
    rec.data = null; // hemat memori: sinyal mentah tidak dipakai lagi
    return out;
  }

  function stepReferensi(rec, bp, pilihKanal) {
    const logs = bp.sd.map((v) => Math.log10(Math.max(v, 1e-3)));
    const med = median(logs), mad = median(logs.map((v) => Math.abs(v - med))) * 1.4826 || 1;
    const status = bp.sd.map((v, c) => { const z = (logs[c] - med) / mad; return { c, nama: rec.labels[c], sd: v, z, buruk: v < 0.5 || Math.abs(z) > 3 }; });
    const good = status.filter((s) => !s.buruk).map((s) => s.c);
    const T = bp.filt[0].length, ref = new Float32Array(T);
    good.forEach((c) => { const f = bp.filt[c]; for (let i = 0; i < T; i++) ref[i] += f[i] / good.length; });
    const reref = (c) => Float32Array.from(bp.filt[c], (v, i) => v - ref[i]);
    // kanal frontal terpilih yang buruk diganti rata-rata kanal frontal lain yang baik
    const frontal = pilihKanal.map((c) => ({ ...c, buruk: status[c.i].buruk }));
    const baik = frontal.filter((c) => !c.buruk);
    const sinyal = {};
    frontal.forEach((c) => { sinyal[c.i] = c.buruk && baik.length ? meanOf(baik.map((b) => reref(b.i))) : reref(c.i); });
    return { status, nBuruk: status.length - good.length, nBaik: good.length, ref, reref, frontal, sinyal, contohSebelum: meanOf(frontal.map((c) => bp.filt[c.i])), contohSesudah: meanOf(frontal.map((c) => sinyal[c.i])) };
  }

  async function stepICA(rec, bp, rf, say) {
    const find = (nm) => rec.labels.findIndex((l) => l.toLowerCase() === nm.toLowerCase());
    const sel = [...new Set([...rf.frontal.map((c) => c.i), ...ICA_KANAL.map(find).filter((i) => i >= 0)])].filter((c) => !rf.status[c].buruk || rf.frontal.some((f) => f.i === c));
    const avg = (names) => { const ix = names.map(find).filter((i) => i >= 0); return ix.length ? meanOf(ix.map((i) => rf.reref(i))) : null; };
    const atas = avg(MATA.atas), bawah = avg(MATA.bawah), kiri = avg(MATA.kiri), kanan = avg(MATA.kanan);
    if (!atas || !bawah || sel.length < 6) return { dilewati: true, alasan: "Kanal sekitar mata (E8, E25, E126, E127) tidak ditemukan, jadi ICA dilewati.", sinyal: rf.sinyal };
    const veog = Float32Array.from(atas, (v, i) => v - bawah[i]);
    const heog = kiri && kanan ? Float32Array.from(kiri, (v, i) => v - kanan[i]) : null;
    say(`ICA pada ${sel.length} kanal sekitar dahi …`); await jeda();
    const X = sel.map((c) => (rf.sinyal[c] ? rf.sinyal[c] : rf.reref(c)));
    const ica = fastICA(X, Math.min(20, sel.length));
    const komp = ica.S.map((s, j) => ({ j, rV: corr(s, veog), rH: heog ? corr(s, heog) : 0 }));
    const absR = komp.map((k) => Math.max(Math.abs(k.rV), Math.abs(k.rH))), mR = absR.reduce((a, b) => a + b, 0) / absR.length;
    const sR = Math.sqrt(absR.reduce((a, b) => a + (b - mR) ** 2, 0) / (absR.length - 1)) || 1;
    komp.forEach((k, j) => { k.absR = absR[j]; k.z = (absR[j] - mR) / sR; k.mata = absR[j] >= 0.5 || k.z >= 3; });
    const buang = komp.filter((k) => k.mata).sort((a, b) => b.absR - a.absR).slice(0, 3);
    buang.forEach((k) => (k.dibuang = true));
    const sinyal = {};
    rf.frontal.forEach((c) => {
      const row = sel.indexOf(c.i), y = Float32Array.from(X[row]);
      buang.forEach((k) => { const a = ica.A[row][k.j], s = ica.S[k.j]; for (let i = 0; i < y.length; i++) y[i] -= a * s[i]; });
      sinyal[c.i] = y;
    });
    const sebelum = meanOf(rf.frontal.map((c) => rf.sinyal[c.i])), sesudah = meanOf(rf.frontal.map((c) => sinyal[c.i]));
    return { dilewati: false, nKanal: sel.length, nKomp: ica.p, iter: ica.iter, komp, buang, veog, sinyal, sebelum, sesudah, S: ica.S };
  }

  function stepEpoch(rec, bp, sinyal, kanal, kondisi) {
    const fs = bp.fs2, L = Math.round(2 * fs), hop = Math.round(fs), ch = kanal.map((c) => sinyal[c.i]);
    const wins = [];
    rec.segs.filter((s) => kondisi.includes(s.k)).forEach((s) => {
      for (let i = Math.round(s.a * fs); i + L <= Math.min(ch[0].length, Math.round(s.b * fs)); i += hop) {
        let ptp = 0;
        ch.forEach((x) => { let lo = Infinity, hi = -Infinity; for (let k = i; k < i + L; k++) { if (x[k] < lo) lo = x[k]; if (x[k] > hi) hi = x[k]; } ptp = Math.max(ptp, hi - lo); });
        wins.push({ i, k: s.k, ptp, t: i / fs });
      }
    });
    if (!wins.length) throw new Error("Tidak ada jendela 2 detik pada kondisi yang dipilih.");
    const p = wins.map((w) => w.ptp), mp = median(p), mad = median(p.map((v) => Math.abs(v - mp)));
    const T = Math.min(200, mp + 5 * 1.4826 * mad);
    wins.forEach((w) => (w.ok = w.ptp <= T));
    const per = {};
    kondisi.forEach((k) => { const w = wins.filter((x) => x.k === k); per[k] = { total: w.length, bersih: w.filter((x) => x.ok).length }; });
    const N = Math.min(...kondisi.map((k) => per[k].bersih));
    // pilih N jendela bersih tersebar merata sepanjang rekaman (bukan N pertama)
    kondisi.forEach((k) => {
      const ok = wins.filter((x) => x.k === k && x.ok);
      const pick = new Set(Array.from({ length: N }, (_, j) => ok[Math.floor(((j + 0.5) * ok.length) / N)]));
      ok.forEach((w) => (w.dipakai = pick.has(w)));
      per[k].dipakai = N;
    });
    return { L, T, mp, mad: 1.4826 * mad, wins, per, N };
  }

  async function stepPSD(bp, sinyal, kanal, ep, kondisi, say) {
    const freqs = range(0.5, 45, 0.5), out = {};
    for (const k of kondisi) {
      const list = ep.wins.filter((w) => w.k === k && w.dipakai), acc = new Array(freqs.length).fill(0);
      for (const c of kanal) { list.forEach((w) => psdWin(sinyal[c.i], w.i, ep.L, bp.fs2, freqs).forEach((v, f) => (acc[f] += v / list.length / kanal.length))); }
      out[k] = acc; say(`PSD kondisi ${k} selesai`); await jeda();
    }
    return { freqs, psd: out, df: 0.5 };
  }

  function stepFitur(ps, kondisi) {
    const band = (p, lo, hi) => ps.freqs.reduce((s, f, i) => (f >= lo && f < hi ? s + p[i] * ps.df : s), 0);
    const rows = {};
    kondisi.forEach((k) => {
      const p = ps.psd[k], total = band(p, 1, 40), r = { total };
      Object.entries(PITA).forEach(([b, [lo, hi]]) => { r[b + "_abs"] = band(p, lo, hi); r[b + "_rel"] = (100 * r[b + "_abs"]) / total; });
      r.TBR = r.theta_abs / r.beta_abs;
      rows[k] = r;
    });
    return rows;
  }

  window.Engine = { load, stepBandpass, stepReferensi, stepICA, stepEpoch, stepPSD, stepFitur, PITA, FRONTAL, roleOf, ROLE_NAMA, welch, range, bandpass, fastICA, corr };
})();
