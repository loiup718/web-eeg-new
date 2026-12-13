/* langkah.js — halaman Langkah-langkah: penjelasan bertahap + animasi sinyal ASLI satu anak.
   Data animasi ada di js/sinyal.js (sub-NDARRW680PHD, dihitung dengan engine.js yang sama). */
(function () {
  const { $, $$, fmt, ribu, esc, clamp, lerp, alpha, extent, C, KW, KNAMA, BCOL, BNAMA, BHZ, Chart } = U;
  const S = window.SINYAL, R = S.RestingState, V = S.DespicableMe, T = S["contrastChangeDetection_run-1"];
  const KS = ["EC", "EO", "VID", "TASK"];
  const FIT = { EC: R.fitur.EC, EO: R.fitur.EO, VID: V.fitur.VID, TASK: T.fitur.TASK };
  const tv = (n, fs, t0 = 0) => Array.from({ length: n }, (_, i) => t0 + i / fs);
  const BAND4 = ["delta", "theta", "alpha", "beta"];

  // ---------- kartu visual ----------
  let ULANG = null;
  function vcard(host, judul, replay = true) {
    const el = document.createElement("div"); el.className = "viz";
    el.innerHTML = `<div class="vh"><h4>${judul}</h4>${replay ? '<button class="btn play">↻ Putar ulang</button>' : ""}</div><div class="vb"></div>`;
    host.appendChild(el);
    if (replay) $(".play", el).onclick = () => ULANG && ULANG();
    return el;
  }
  const leg = (items) => `<div class="legend">${items.map(([c, t, sq]) => `<span><i class="${sq ? "sq" : ""}" style="background:${c}"></i>${t}</span>`).join("")}</div>`;
  function headSVG(size = 180) {
    const pos = { Fp1: [-0.2, -0.78], Fp2: [0.2, -0.78], Fz: [0, -0.42], F3: [-0.36, -0.38], F4: [0.36, -0.38], F7: [-0.66, -0.42], F8: [0.66, -0.42], Cz: [0, 0], C3: [-0.48, 0], C4: [0.48, 0], T7: [-0.86, 0], T8: [0.86, 0], Pz: [0, 0.42], P3: [-0.36, 0.38], P4: [0.36, 0.38], O1: [-0.2, 0.78], O2: [0.2, 0.78] };
    const egi = { Fz: "E11", F3: "E24", F4: "E124" };
    const dots = Object.entries(pos).map(([n, [x, y]]) => { const f = egi[n]; return `<circle cx="${100 + x * 80}" cy="${100 + y * 80}" r="${f ? 12 : 7.5}" fill="${f ? C.g : "#E4E7E5"}" style="${f ? "animation:pop .5s both" : ""}"/><text x="${100 + x * 80}" y="${100 + y * 80 + 3.5}" font-size="${f ? 9 : 7}" font-weight="700" text-anchor="middle" fill="${f ? "#fff" : "#7A7F7C"}">${n}</text>`; }).join("");
    return `<svg viewBox="0 0 200 200" width="${size}" height="${size}" aria-label="Posisi kanal frontal"><path d="M88 22 L100 6 L112 22" fill="#fff" stroke="#C9CFCB" stroke-width="2"/><ellipse cx="18" cy="100" rx="6" ry="14" fill="#fff" stroke="#C9CFCB" stroke-width="2"/><ellipse cx="182" cy="100" rx="6" ry="14" fill="#fff" stroke="#C9CFCB" stroke-width="2"/><circle cx="100" cy="100" r="80" fill="#fff" stroke="#C9CFCB" stroke-width="2"/>${dots}</svg>`;
  }
  const rawT = tv(R.rawFz.length, R.fs, R.t0), bpT = tv(R.bpFz.length, R.fs2, R.t0);
  const icaT = tv(R.ica.pre.length, R.fs2 / 2, R.ica.t0);
  const bandSum = (f, p, lo, hi, df = 0.5) => f.reduce((s, x, i) => (x >= lo && x < hi ? s + p[i] * df : s), 0);
  const nRawAngka = R.nch * R.n;
  const epEO = R.ep.wins.filter((w) => w[0] === "EO"), epEC = R.ep.wins.filter((w) => w[0] === "EC");
  const buruk = R.kanal.filter((k) => k[3]);
  const kompBuang = R.ica.komp.filter((k) => k[3]);

  // ================================================================ TAHAP
  const TAHAP = [];

  // ---------------- TAHAP 1: DATA ----------------
  TAHAP.push({ key: "data", title: "Data: 27 anak, 3 file, 4 kondisi", short: "Data", c: "#00AA13", subs: [
    { t: "27 anak, masing-masing 3 file rekaman",
      lead: "Data berasal dari <b>Healthy Brain Network</b> (HBN, OpenNeuro ds005508): EEG anak dan remaja yang direkam dengan topi <b>129 elektroda</b> (EGI) pada 500 sampel per detik.",
      apa: "Kelompok kami memakai <b>27 anak berumur 12–17 tahun</b> yang lengkap datanya. Dari 12 file per anak, dipakai <b>3 file</b>: <span class='mono'>RestingState</span>, <span class='mono'>DespicableMe</span>, dan <span class='mono'>contrastChangeDetection_run-1</span>. Jadi ada 27 × 3 = <b>81 file</b>.",
      kenapa: "File RestingState berisi dua keadaan sekaligus (mata terbuka dan mata tertutup), jadi 3 file menghasilkan <b>4 kondisi</b>. Keempat kondisi direkam pada anak yang sama, sehingga setiap anak menjadi pembanding dirinya sendiri (data berpasangan).",
      urutan: ["27 anak muncul", "Tiap anak punya 3 file → 81 file", "RestingState dipecah: EC dan EO", "Hasil akhir: 27 anak × 4 kondisi = 108 baris"],
      kpis: [["27", "anak (12–17 th)"], ["81", "file .set"], ["4", "kondisi"], ["108", "baris hasil"]],
      viz(host, L, ph) {
        const el = vcard(host, "Dari 27 anak menjadi 108 baris data");
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([["#9AA39E", "anak", 1], [KW.EC, "EC · mata tertutup", 1], [KW.EO, "EO · mata terbuka", 1], [KW.VID, "VID · menonton video", 1], [KW.TASK, "TASK · tugas kognitif", 1]])}`;
        const cv = $("canvas", el), { ctx, w, h } = U.setupCanvas(cv, 320), n = 27, cols = 9, cell = Math.min(30, (w * 0.28) / cols), r = cell * 0.34;
        const home = (i) => [20 + (i % cols) * cell + cell / 2, 70 + Math.floor(i / cols) * cell];
        const fx = [w * 0.38, w * 0.38, w * 0.38], fy = [80, 160, 240], fname = ["RestingState", "DespicableMe", "contrastChange…run-1"], fcol = [C.blue, C.vid, C.task];
        const kx = w * 0.72, ky = { EC: 60, EO: 125, VID: 190, TASK: 255 };
        const draw = (tA, tF, tK, tN) => {
          ctx.clearRect(0, 0, w, h);
          ctx.font = U.FONT(13, 800); ctx.textAlign = "left"; ctx.fillStyle = C.ink; ctx.fillText("Anak", 20, 36);
          for (let i = 0; i < n; i++) { const a = clamp(tA * n - i, 0, 1); if (!a) continue; const [x, y] = home(i); ctx.fillStyle = "#9AA39E"; ctx.beginPath(); ctx.arc(x, y, r * a, 0, 7); ctx.fill(); }
          if (tF > 0) {
            ctx.globalAlpha = tF; ctx.fillStyle = C.ink; ctx.fillText("3 file per anak", fx[0], 36);
            fy.forEach((y, k) => { ctx.fillStyle = alpha(fcol[k], 0.14); ctx.beginPath(); ctx.roundRect(fx[k], y - 20, w * 0.25, 40, 12); ctx.fill(); ctx.fillStyle = fcol[k]; ctx.font = U.FONT(12, 800); ctx.fillText(fname[k], fx[k] + 12, y - 2); ctx.font = U.FONT(11.5, 600); ctx.fillStyle = C.ink2; ctx.fillText(`27 file .set`, fx[k] + 12, y + 13); });
            ctx.globalAlpha = 1;
            for (let i = 0; i < n; i++) { const [x0, y0] = home(i); fy.forEach((y, k) => { const t = clamp(tF * 1.4 - i / 60, 0, 1); if (t <= 0 || t >= 1) return; ctx.fillStyle = fcol[k]; ctx.beginPath(); ctx.arc(lerp(x0, fx[k] + 6, t), lerp(y0, y, t), 3, 0, 7); ctx.fill(); }); }
          }
          if (tK > 0) {
            ctx.globalAlpha = tK; ctx.font = U.FONT(13, 800); ctx.fillStyle = C.ink; ctx.fillText("4 kondisi", kx, 36);
            const src = { EC: 0, EO: 0, VID: 1, TASK: 2 };
            KS.forEach((k) => { const y = ky[k], ys = fy[src[k]]; ctx.strokeStyle = alpha(KW[k], 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx[0] + w * 0.25, ys); ctx.bezierCurveTo(kx - 30, ys, kx - 40, y, kx, y); ctx.stroke();
              ctx.fillStyle = KW[k]; ctx.beginPath(); ctx.roundRect(kx, y - 18, w * 0.25, 36, 12); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = U.FONT(12.5, 800); ctx.fillText(`${k} · ${KNAMA[k]}`, kx + 10, y + 4); });
            ctx.globalAlpha = 1;
          }
          ctx.font = U.FONT(24, 800); ctx.fillStyle = C.ink; ctx.textAlign = "left";
          ctx.fillText(`${Math.round(tA * 27)} anak`, 20, h - 18);
          if (tF > 0) { ctx.fillStyle = C.blue; ctx.fillText(`${Math.round(tF * 81)} file`, fx[0], h - 18); }
          if (tN > 0) { ctx.fillStyle = C.gd; ctx.fillText(`${Math.round(tN * 108)} baris`, kx, h - 18); }
        };
        (async () => { ph(0); if (!(await L.tween(1400, (t) => draw(t, 0, 0, 0), (t) => t))) return; ph(1); if (!(await L.tween(1500, (t) => draw(1, t, 0, 0)))) return; ph(2); if (!(await L.tween(1000, (t) => draw(1, 1, t, 0)))) return; ph(3); await L.tween(900, (t) => draw(1, 1, 1, t)); })();
        const el2 = vcard(host, "Empat kondisi yang dibandingkan", false);
        el2.querySelector(".vb").innerHTML = `<div class="two">${KS.map((k, i) => `<div class="bcard" style="background:${KW[k]};animation-delay:${i * 0.1}s"><div class="bh">${k} · ${KNAMA[k]}</div><div class="bp">${{ EC: "File RestingState, bagian setelah aba-aba tutup mata (5 blok × 40 detik).", EO: "File RestingState, bagian setelah aba-aba buka mata (5 blok × 20 detik), menatap tanda silang di layar.", VID: "File DespicableMe: menonton cuplikan film ±170 detik.", TASK: "File contrastChangeDetection run-1: menekan tombol saat kontras gambar berubah." }[k]}</div></div>`).join("")}</div>`;
      } },
    { t: "Isi satu rekaman: file .set dan _events.tsv",
      lead: "Setiap rekaman disimpan dalam format EEGLAB. Contoh nyata di seluruh halaman ini adalah anak <b>" + S.sub + "</b> (" + fmt(S.umur, 1) + " tahun).",
      apa: "File <span class='mono'>.set</span> berisi angka sinyal semua kanal dan keterangannya (sampling rate, nama kanal). File <span class='mono'>_events.tsv</span> berisi daftar penanda waktu: kapan aba-aba buka/tutup mata, kapan video mulai, kapan trial tugas dimulai.",
      kenapa: "Tanpa file penanda, kita tidak tahu bagian sinyal mana yang mata terbuka dan mana yang mata tertutup. Jadi kedua file selalu diunggah berpasangan.",
      formula: `ukuran data = kanal × sampel\n            = ${R.nch} × ${ribu(R.n)}\n            = ${ribu(nRawAngka)} angka\n(${fmt(R.dur, 1)} detik × ${R.fs} sampel per detik = ${ribu(R.n)} sampel)`,
      kpis: [[String(R.nch), "kanal (128 + Cz)"], [R.fs + " Hz", "sampel per detik"], [fmt(R.dur, 0) + " s", "durasi RestingState"]],
      viz(host, L) {
        const F = [[".set", C.red, R.file, `${fmt(R.size / 1e6, 1)} MB · ${R.nch} kanal × ${ribu(R.n)} sampel, nilai dalam µV`],
          ["_events.tsv", C.yellow, R.file.replace("_eeg.set", "_events.tsv"), `${R.events.length} penanda waktu (onset, nama penanda)`],
          [".set", C.vid, V.file, `${fmt(V.size / 1e6, 1)} MB · ${fmt(V.dur, 0)} detik menonton video`],
          [".set", C.task, T.file, `${fmt(T.size / 1e6, 1)} MB · ${fmt(T.dur, 0)} detik tugas kognitif`]];
        const el = vcard(host, "File milik " + S.sub, false);
        el.querySelector(".vb").innerHTML = `<div class="fcards">${F.map((f, i) => `<div class="fcard" style="animation-delay:${i * 0.12}s"><span class="ext" style="background:${f[1]}">${f[0]}</span><div class="nm">${esc(f[2])}</div><div class="ds">${f[3]}</div></div>`).join("")}</div>`;
        const el2 = vcard(host, "Besarnya data mentah satu file RestingState");
        el2.querySelector(".vb").innerHTML = `<div class="two"><div class="box"><div class="big" id="cnt">0</div>angka dalam satu file (${R.nch} kanal × ${ribu(R.n)} sampel)</div><div class="box" style="display:flex;gap:12px;align-items:center">${headSVG(130)}<div><b>Yang dipakai: 3 kanal frontal</b><br>Fz, F3, F4 (pada topi EGI: E11, E24, E124). Kanal lain tetap dipakai untuk referensi dan ICA.</div></div></div>
          <div class="note">Analogi: satu file EEG seperti rekaman suara dari 129 mikrofon yang ditempel di kepala selama ±6 menit.</div>`;
        L.tween(1400, (t) => ($("#cnt", el2).textContent = ribu(nRawAngka * t)));
      } },
  ], poin: [
    ["Kenapa hanya 27 anak?", "Hanya 27 anak berumur 12–17 tahun yang punya ketiga file lengkap di unduhan kelompok. Anak yang tidak lengkap tidak bisa dibandingkan di keempat kondisi."],
    ["Kenapa EC dan EO berasal dari satu file?", "Pada tugas RestingState anak diminta bergantian membuka dan menutup mata. Penanda di _events.tsv menunjukkan kapan setiap bagian dimulai."],
    ["Apa arti data berpasangan?", "Setiap anak diukur di keempat kondisi. Yang dibandingkan adalah perubahan di dalam anak yang sama, bukan antar-anak."]] });

  // ---------------- TAHAP 2: SATU FILE ----------------
  const eoA = R.segs.filter((s) => s.k === "EO"), ecA = R.segs.filter((s) => s.k === "EC");
  const thEO = FIT.EO.theta_abs, beEO = FIT.EO.beta_abs;
  TAHAP.push({ key: "file", title: "Satu file: dari sinyal mentah ke angka TBR", short: "Satu file", c: "#E03B3B", subs: [
    { t: "Membaca sinyal dan penanda waktu",
      lead: "Langkah pertama: file dibaca. Web membuka <span class='mono'>.set</span> (format MATLAB) dan mengambil sinyal, sampling rate, dan nama kanal, lalu membaca <span class='mono'>_events.tsv</span>.",
      apa: `Pada RestingState ${S.sub} ada <b>${R.events.length} penanda</b>. Yang penting adalah <b>instructed_toOpenEyes</b> (kode 20) dan <b>instructed_toCloseEyes</b> (kode 30). Penanda pertama muncul di detik ${fmt(R.events.find((e) => /Open/.test(e[1]))[0], 1)}.`,
      kenapa: "Penanda inilah yang nanti dipakai untuk memotong sinyal menjadi bagian mata terbuka dan mata tertutup. Sebelum penanda pertama, anak masih menerima instruksi, jadi bagian itu tidak dipakai.",
      urutan: ["Baca header .set: 500 Hz, 129 kanal", "Baca angka sinyal", "Baca penanda dari _events.tsv", "Tandai blok buka dan tutup mata"],
      kpis: [[String(R.nch), "kanal"], [ribu(R.n), "sampel"], [String(R.events.length), "penanda"]],
      viz(host, L, ph) {
        const el = vcard(host, "Penanda waktu di file RestingState (" + fmt(R.dur, 0) + " detik)");
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[KW.EO, "instructed_toOpenEyes (20)"], [KW.EC, "instructed_toCloseEyes (30)"], ["#9AA39E", "penanda lain"]])}`;
        const ch = new Chart($("canvas", el), { height: 170, x: [0, R.dur], y: [0, 3], yticks: [], xlabel: "waktu (detik)", nx: 8, margin: { l: 16 } });
        const ev = R.events;
        (async () => { ph(0); await L.sleep(250); ph(1); await L.sleep(250); ph(2);
          if (!(await L.tween(2000, (u) => { ch.frame(); ev.forEach(([t, v], i) => { if (i / ev.length > u) return; const c = /Open/.test(v) ? KW.EO : /Close/.test(v) ? KW.EC : "#9AA39E"; const hh = /Open|Close/.test(v) ? 2.3 : 1.2; ch.ctx.strokeStyle = c; ch.ctx.lineWidth = 2.5; ch.ctx.beginPath(); ch.ctx.moveTo(ch.X(t), ch.Y(0)); ch.ctx.lineTo(ch.X(t), ch.Y(hh)); ch.ctx.stroke(); ch.ctx.fillStyle = c; ch.ctx.beginPath(); ch.ctx.arc(ch.X(t), ch.Y(hh), 4.5, 0, 7); ch.ctx.fill(); }); }, (x) => x))) return;
          ph(3); await L.tween(1200, (u) => { ch.frame(); R.segs.forEach((s) => { ch.ctx.fillStyle = alpha(KW[s.k], 0.25); ch.ctx.fillRect(ch.X(s.a), ch.Y(2.8), (ch.X(s.b) - ch.X(s.a)) * u, ch.Y(0) - ch.Y(2.8)); });
            ev.forEach(([t, v]) => { const c = /Open/.test(v) ? KW.EO : /Close/.test(v) ? KW.EC : "#9AA39E"; const hh = /Open|Close/.test(v) ? 2.3 : 1.2; ch.ctx.strokeStyle = c; ch.ctx.lineWidth = 2.5; ch.ctx.beginPath(); ch.ctx.moveTo(ch.X(t), ch.Y(0)); ch.ctx.lineTo(ch.X(t), ch.Y(hh)); ch.ctx.stroke(); }); }); })();
        const el2 = vcard(host, "Isi _events.tsv (sebagian)", false);
        el2.querySelector(".vb").innerHTML = `<div class="tbl" style="max-height:260px"><table><thead><tr><th>onset (detik)</th><th style="text-align:left">penanda</th><th style="text-align:left">artinya</th></tr></thead><tbody>${ev.map(([t, v]) => `<tr><td>${fmt(t, 2)}</td><td style="text-align:left" class="mono">${esc(v)}</td><td style="text-align:left">${/Open/.test(v) ? "aba-aba buka mata" : /Close/.test(v) ? "aba-aba tutup mata" : /resting_start/.test(v) ? "tugas istirahat dimulai" : /boundary/.test(v) ? "akhir rekaman" : "awal rekaman"}</td></tr>`).join("")}</tbody></table></div>`;
      } },
    { t: "Bandpass 1–40 Hz",
      lead: "Sinyal mentah masih bercampur dengan hal yang bukan aktivitas otak. Filter <b>bandpass 1–40 Hz</b> hanya meloloskan frekuensi 1 sampai 40 Hz.",
      apa: `Dibuang: pergeseran sangat lambat di bawah 1 Hz (keringat, gerak kabel, offset alat) dan frekuensi di atas 40 Hz (dengung listrik 60 Hz dan otot). Rata-rata Fz mentah ${fmt(R.rawMean, 0)} µV karena offset; setelah filter berpusat di 0 µV. Setelah itu sinyal disimpan pada 250 Hz (rata-rata tiap 2 sampel).`,
      kenapa: "Theta (4–8 Hz), alfa (8–13 Hz), dan beta (13–30 Hz) ada di dalam 1–40 Hz, jadi tidak ada yang hilang. Filter dijalankan maju lalu mundur supaya sinyal tidak bergeser waktunya (zero-phase).",
      formula: "Butterworth orde 4: high-pass 1 Hz + low-pass 40 Hz\ndijalankan maju → mundur (zero-phase)\n500 Hz → 250 Hz: y[i] = (x[2i] + x[2i+1]) ÷ 2",
      kpis: [[fmt(R.rawMean, 0) + " → 0", "rata-rata Fz (µV)"], ["500 → 250", "sampel per detik"], ["129", "kanal difilter"]],
      viz(host, L) {
        const el = vcard(host, `Kanal Fz, 4 detik (detik ${fmt(R.t0, 0)}–${fmt(R.t0 + 4, 0)}): sinyal mentah`);
        el.querySelector(".vb").innerHTML = `<canvas></canvas><div class="note">Garis mentah "melayang" di sekitar ${fmt(R.rawMean, 0)} µV karena offset alat, dan masih membawa getaran cepat.</div>`;
        const c1 = new Chart($("canvas", el), { height: 190, x: [R.t0, R.t0 + 4], y: extent(R.rawFz), xlabel: "waktu (detik)", ylabel: "µV", nx: 5 });
        const el2 = vcard(host, "Kanal Fz yang sama setelah bandpass 1–40 Hz");
        el2.querySelector(".vb").innerHTML = `<canvas></canvas><div class="note">Sinyal sekarang berpusat di 0 µV. Gelombang yang tersisa adalah aktivitas 1–40 Hz.</div>`;
        const c2 = new Chart($("canvas", el2), { height: 190, x: [R.t0, R.t0 + 4], y: extent(R.bpFz), xlabel: "waktu (detik)", ylabel: "µV", nx: 5 });
        L.tween(1600, (u) => { c1.frame().line(rawT, R.rawFz, { color: C.raw, width: 1.2, upto: u }); c2.frame().hline(0, { color: C.line, dash: [3, 3] }).line(bpT, R.bpFz, { color: C.g, width: 1.5, upto: u }); }, (x) => x);
        const el3 = vcard(host, "Spektrum rata-rata Fz, F3, F4: sebelum dan sesudah filter");
        el3.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[C.raw, "sebelum (mentah)"], [C.g, "sesudah bandpass"]])}<div class="note">Sumbu tegak memakai log10. Di atas 40 Hz daya turun tajam setelah filter, termasuk puncak listrik 60 Hz.</div>`;
        const all = R.specRaw.p.concat(R.specBp.p.filter((_, i) => R.specBp.f[i] <= 80));
        const c3 = new Chart($("canvas", el3), { height: 220, x: [0.5, 80], y: extent(all), xlabel: "frekuensi (Hz)", ylabel: "log10 daya", ydec: 0, xticks: [1, 10, 20, 30, 40, 50, 60, 70, 80] });
        L.tween(1600, (u) => { c3.frame().vband(1, 40, alpha(C.g, 0.07), "lolos 1–40 Hz", C.gd).line(R.specRaw.f, R.specRaw.p, { color: C.raw, width: 1.6, upto: u }).line(R.specBp.f, R.specBp.p, { color: C.g, width: 2, upto: u }); }, (x) => x);
      } },
    { t: "Memilih kondisi dan kanal frontal",
      lead: "Sinyal dipotong menurut penanda waktu, lalu dipilih kanal daerah frontal: <b>Fz, F3, F4</b>.",
      apa: `<b>EO</b>: dari 1 detik setelah aba-aba buka mata, paling lama 20 detik (${eoA.length} blok). <b>EC</b>: dari 1 detik setelah aba-aba tutup mata, paling lama 40 detik (${ecA.length} blok). <b>VID</b>: dari 1 detik setelah video_start sampai video_stop. <b>TASK</b>: dari 1 detik setelah trial pertama sampai 3 detik setelah trial terakhir.`,
      kenapa: "Detik pertama setelah aba-aba dibuang karena anak baru bereaksi (mata baru bergerak). Daerah frontal dipilih sebelum melihat hasil karena theta di dahi terkait perhatian dan kontrol diri, dan banyak penelitian TBR memakai Fz.",
      urutan: ["RestingState → blok EO dan EC", "DespicableMe → VID", "contrastChangeDetection → TASK", "Ambil kanal Fz, F3, F4"],
      kpis: [[fmt(eoA.reduce((s, x) => s + x.b - x.a, 0), 0) + " s", "total EO"], [fmt(ecA.reduce((s, x) => s + x.b - x.a, 0), 0) + " s", "total EC"], [fmt(V.segs[0].b - V.segs[0].a, 0) + " s", "VID"], [fmt(T.segs[0].b - T.segs[0].a, 0) + " s", "TASK"]],
      viz(host, L, ph) {
        const el = vcard(host, "Bagian sinyal yang dipakai dari tiap file");
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg(KS.map((k) => [KW[k], `${k} · ${KNAMA[k]}`, 1]))}<div class="note">Bagian abu-abu = tidak dipakai (instruksi, jeda, atau setelah tugas selesai).</div>`;
        const files = [["RestingState", R], ["DespicableMe", V], ["contrastChange run-1", T]], mx = Math.max(R.dur, V.dur, T.dur);
        const ch = new Chart($("canvas", el), { height: 210, x: [0, mx], y: [0, 3.2], yticks: [], xlabel: "waktu (detik)", nx: 8, margin: { l: 150 } });
        const draw = (u, k) => { ch.frame(); files.forEach(([nm, F], i) => { const y = 2.75 - i; if (i > k) return; ch.text(8, ch.Y(y) + 4, nm, { px: true, align: "left", size: 12 }); ch.ctx.fillStyle = "#E4E7E5"; ch.ctx.beginPath(); ch.ctx.roundRect(ch.X(0), ch.Y(y + 0.3), ch.X(F.dur) - ch.X(0), ch.Y(y - 0.3) - ch.Y(y + 0.3), 6); ch.ctx.fill();
          const uu = i < k ? 1 : u; F.segs.forEach((s) => { ch.ctx.fillStyle = KW[s.k]; const b = Math.min(s.b, s.a + (s.b - s.a) * clamp(uu * 1.2 - (s.a / F.dur) * 0.2, 0, 1)); if (b > s.a) ch.ctx.fillRect(ch.X(s.a), ch.Y(y + 0.3), ch.X(b) - ch.X(s.a), ch.Y(y - 0.3) - ch.Y(y + 0.3)); }); }); };
        (async () => { for (let k = 0; k < 3; k++) { ph(k); if (!(await L.tween(1100, (u) => draw(u, k)))) return; } ph(3); })();
        const el2 = vcard(host, "Tiga kanal frontal setelah semua pembersihan (contoh 4 detik EO)");
        el2.querySelector(".vb").innerHTML = `<div class="row" style="align-items:center;flex-wrap:nowrap;gap:12px"><div style="flex:0 0 auto">${headSVG(150)}</div><div style="flex:1;min-width:0"><canvas></canvas></div></div><div class="note">Ketiga kanal mirip karena letaknya berdekatan. Nilai PSD ketiganya nanti dirata-rata.</div>`;
        const sp = U.stackPlot($("canvas", el2), R.frontal.map((f) => f.x), R.frontal.map((f) => `${f.nama} (${f.egi})`), 200, { colors: [C.g, C.blue, C.violet] });
        L.tween(1500, (u) => sp.draw(u), (x) => x);
      } },
    { t: "Mencari kanal buruk",
      lead: "Sebelum dipakai sebagai acuan, setiap kanal dicek: apakah sinyalnya wajar? Kanal yang <b>datar</b> (elektroda lepas) atau <b>terlalu besar</b> (elektroda goyang) ditandai buruk.",
      apa: `Untuk tiap kanal dihitung simpangan baku (SD) setelah filter, lalu log10-nya dibandingkan dengan kanal lain memakai skor z robust. Pada file ini <b>${R.nBuruk} kanal buruk</b>${buruk.length ? ": " + buruk.map((k) => k[0]).join(", ") : ""}.`,
      kenapa: "Median dan MAD dipakai (bukan rata-rata dan SD biasa) supaya satu kanal yang sangat rusak tidak ikut menggeser batas. Kanal buruk tidak ikut dihitung dalam rata-rata referensi.",
      formula: "SD kanal → log10(SD)\nz = (log10 SD − median) ÷ (1,4826 × MAD)\nburuk bila SD < 0,5 µV atau |z| > 3",
      kpis: [[String(R.nBuruk), "kanal buruk"], [String(R.nBaik), "kanal baik"], ["|z| > 3", "batas"]],
      viz(host, L) {
        const el = vcard(host, `Skor z log-SD ${R.nch} kanal (${S.sub}, RestingState)`);
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[alpha(C.g, 0.8), "kanal baik", 1], [C.red, "kanal buruk", 1], [C.g, "kanal frontal (Fz, F3, F4)", 1]])}<div class="note">Kanal 129 adalah Cz, titik acuan alat. Nilainya nol (datar), jadi selalu ditandai buruk dan tidak dipakai.</div>`;
        const z = R.kanal.map((k) => clamp(k[2], -8, 8)), ch = new Chart($("canvas", el), { height: 240, x: [0, R.kanal.length + 1], y: [Math.min(-4, ...z) - 0.5, Math.max(4, ...z) + 0.5], xlabel: "nomor kanal", ylabel: "skor z", xticks: [1, 20, 40, 60, 80, 100, 120, 129] });
        const fr = new Set(["E11", "E24", "E124"]);
        L.tween(1700, (u) => { ch.frame(); R.kanal.forEach((k, i) => { const a = clamp(u * R.kanal.length - i, 0, 1); if (!a) return; const v = z[i] * a; ch.ctx.fillStyle = k[3] ? C.red : fr.has(k[0]) ? C.g : alpha(C.g, 0.45); const bw = Math.max(1.5, (ch.X(2) - ch.X(1)) * 0.7); ch.ctx.fillRect(ch.X(i + 1) - bw / 2, Math.min(ch.Y(0), ch.Y(v)), bw, Math.abs(ch.Y(v) - ch.Y(0))); });
          ch.hline(3, { color: C.red, label: "+3" }).hline(-3, { color: C.red, label: "−3" }); }, (x) => x);
      } },
    { t: "Referensi rata-rata",
      lead: "Tegangan EEG selalu diukur relatif terhadap satu titik acuan. Di alat HBN titik acuannya <b>Cz</b> (puncak kepala). Titik acuan diganti menjadi <b>rata-rata semua kanal baik</b>.",
      apa: `Di setiap saat, rata-rata ${R.nBaik} kanal baik dihitung, lalu dikurangkan dari setiap kanal. Kanal frontal yang buruk (kalau ada) diganti rata-rata kanal frontal lain yang baik.`,
      kenapa: "Cz dekat dengan daerah frontal, jadi memakai Cz sebagai acuan membuat sinyal Fz tampak kecil dan bercampur dengan aktivitas Cz. Rata-rata seluruh kepala lebih netral dan biasa dipakai pada EEG 128 kanal.",
      formula: `ref(t) = (1/K) × Σ x_k(t),  K = ${R.nBaik} kanal baik\nx'_Fz(t) = x_Fz(t) − ref(t)`,
      kpis: [[String(R.nBaik), "kanal untuk rata-rata"], ["Cz → rata-rata", "titik acuan"]],
      viz(host, L, ph) {
        const el = vcard(host, "Kanal Fz, 4 detik: sebelum dan sesudah referensi rata-rata");
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[C.raw, "sebelum (acuan Cz)"], [C.yellow, "rata-rata semua kanal = ref(t)"], [C.g, "sesudah (Fz − ref)"]])}`;
        const ch = new Chart($("canvas", el), { height: 240, x: [R.t0, R.t0 + 4], y: extent(R.refBefore.concat(R.refAfter, R.refSig)), xlabel: "waktu (detik)", ylabel: "µV", nx: 5 });
        (async () => { if (!(await L.tween(1100, (u) => ch.frame().line(bpT, R.refBefore, { color: C.raw, width: 1.3, upto: u }), (x) => x))) return;
          if (!(await L.tween(1100, (u) => ch.frame().line(bpT, R.refBefore, { color: C.raw, width: 1.3 }).line(bpT, R.refSig, { color: C.yellow, width: 1.4, upto: u }), (x) => x))) return;
          await L.tween(1100, (u) => ch.frame().line(bpT, R.refBefore, { color: C.raw, width: 1.1, alpha: 0.5 }).line(bpT, R.refSig, { color: C.yellow, width: 1.1, alpha: 0.5 }).line(bpT, R.refAfter, { color: C.g, width: 1.7, upto: u }), (x) => x); })();
      } },
    { t: "ICA: membuang kedipan mata",
      lead: "Kanal frontal paling dekat dengan mata. Setiap kedipan menghasilkan lonjakan tegangan besar yang <b>bukan aktivitas otak</b>. ICA dipakai untuk memisahkan dan membuang sinyal mata itu.",
      apa: `ICA (Independent Component Analysis, FastICA) dijalankan pada ${R.ica.nKanal} kanal di sekitar dahi dan mata, menghasilkan ${R.ica.nKomp} komponen. Setiap komponen dikorelasikan dengan sinyal mata (VEOG = kanal atas mata − kanal bawah mata). Komponen dengan |r| ≥ 0,5 dibuang, maksimal 3. Di file ini dibuang <b>${kompBuang.length} komponen</b> (|r| = ${kompBuang.map((k) => fmt(k[1], 2)).join(", ")}).`,
      kenapa: "Kedipan merembes ke Fz, F3, F4 dan menaikkan daya di frekuensi rendah (delta dan theta). Kalau tidak dibuang, TBR bisa naik karena kedipan, bukan karena otak. Karena itu ICA dijalankan <b>sebelum</b> PSD. Analogi: banyak mikrofon merekam pesta; ICA memisahkan suara tiap orang, lalu suara \"kedipan\" dimatikan.",
      urutan: [`Ambil ${R.ica.nKanal} kanal sekitar dahi + mata`, "Pisahkan menjadi komponen (FastICA)", "Bandingkan tiap komponen dengan VEOG", "Buang komponen mata, susun ulang sinyal"],
      formula: "X (kanal × waktu) = A × S (komponen × waktu)\nr = korelasi(komponen, VEOG)\nbuang bila |r| ≥ 0,5 (maks. 3)\nFz bersih = Fz − Σ A[Fz, j] × S_j  (j = komponen mata)",
      kpis: [[String(R.ica.nKanal), "kanal ICA"], [String(R.ica.nKomp), "komponen"], [String(kompBuang.length), "komponen mata dibuang"]],
      viz(host, L, ph) {
        const el = vcard(host, `Sinyal mata (VEOG), 10 detik mulai detik ${fmt(R.ica.t0, 0)}`);
        el.querySelector(".vb").innerHTML = `<canvas></canvas><div class="note">Setiap lonjakan besar adalah satu kedipan.</div>`;
        const c1 = new Chart($("canvas", el), { height: 150, x: [icaT[0], icaT[icaT.length - 1]], y: extent(R.ica.veog), xlabel: "waktu (detik)", ylabel: "µV", nx: 6 });
        const el2 = vcard(host, `Komponen ICA yang dibuang (|r| = ${fmt(R.ica.r, 2)} terhadap VEOG)`);
        el2.querySelector(".vb").innerHTML = `<canvas></canvas><div class="note">Bentuknya hampir sama dengan VEOG, jadi komponen ini dianggap sinyal mata.</div>`;
        const c2 = new Chart($("canvas", el2), { height: 130, x: [icaT[0], icaT[icaT.length - 1]], y: extent(R.ica.comp || [0, 1]), xlabel: "waktu (detik)", yticks: [], nx: 6, margin: { l: 20 } });
        const el3 = vcard(host, "Kanal Fz: sebelum dan sesudah ICA");
        el3.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[C.raw, "sebelum ICA"], [C.g, "sesudah ICA"], [C.red, "bagian yang dibuang (sebelum − sesudah)"]])}<div class="note">Lonjakan kedipan mengecil, sedangkan gelombang otak lainnya tetap.</div>`;
        const c3 = new Chart($("canvas", el3), { height: 200, x: [icaT[0], icaT[icaT.length - 1]], y: extent(R.ica.pre.concat(R.ica.post)), xlabel: "waktu (detik)", ylabel: "µV", nx: 6 });
        (async () => { ph(0); await L.sleep(200); ph(1);
          if (!(await L.tween(1300, (u) => { c1.frame().line(icaT, R.ica.veog, { color: C.violet, width: 1.4, upto: u }); c3.frame().line(icaT, R.ica.pre, { color: C.raw, width: 1.3, upto: u }); }, (x) => x))) return;
          ph(2); if (!(await L.tween(1200, (u) => c2.frame().line(icaT, R.ica.comp || [], { color: C.red, width: 1.4, upto: u }), (x) => x))) return;
          ph(3); const dif = R.ica.pre.map((v, i) => v - R.ica.post[i]); await L.tween(1300, (u) => c3.frame().line(icaT, R.ica.pre, { color: C.raw, width: 1.2, alpha: 0.6 }).line(icaT, R.ica.post, { color: C.g, width: 1.6, upto: u }).line(icaT, dif, { color: C.red, width: 1.4, upto: u }), (x) => x); })();
        const el4 = vcard(host, `Korelasi |r| ${R.ica.nKomp} komponen dengan sinyal mata`);
        el4.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[C.red, "dibuang (|r| ≥ 0,5)", 1], ["#C9CFCB", "dipertahankan", 1]])}`;
        const ks = [...R.ica.komp].sort((a, b) => b[1] - a[1]);
        const c4 = new Chart($("canvas", el4), { height: 180, x: [0, ks.length + 1], y: [0, 1], xlabel: "komponen (diurutkan dari |r| terbesar)", ylabel: "|r|", ydec: 1, xticks: ks.map((_, i) => i + 1).filter((i) => i === 1 || i % 5 === 0) });
        L.tween(1200, (u) => { c4.frame(); ks.forEach((k, i) => { const bw = (c4.X(2) - c4.X(1)) * 0.65; c4.ctx.fillStyle = k[3] ? C.red : "#C9CFCB"; c4.ctx.fillRect(c4.X(i + 1) - bw / 2, c4.Y(k[1] * u), bw, c4.Y(0) - c4.Y(k[1] * u)); }); c4.hline(0.5, { color: C.red, label: "batas 0,5" }); });
      } },
    { t: "Jendela 2 detik dan membuang jendela kotor",
      lead: "Sinyal tiap kondisi dipotong menjadi <b>jendela 2 detik</b> yang bergeser 1 detik (tumpang tindih separuh). Jendela yang rentang tegangannya terlalu besar dibuang.",
      apa: `Untuk tiap jendela dihitung puncak-ke-puncak (nilai tertinggi − terendah) pada Fz, F3, F4. Batas T dihitung dari data file itu sendiri: median ${fmt(R.ep.med, 1)} µV, MAD ${fmt(R.ep.mad, 1)} µV, sehingga <b>T = ${fmt(R.ep.T, 1)} µV</b>. EO: ${R.ep.per.EO.bersih} dari ${R.ep.per.EO.total} jendela lolos; EC: ${R.ep.per.EC.bersih} dari ${R.ep.per.EC.total}. Lalu jumlah jendela disamakan: <b>N = ${R.ep.N}</b> per kondisi, diambil merata sepanjang rekaman.`,
      kenapa: "Lonjakan besar biasanya gerak kepala atau elektroda tersentuh. Batas dihitung per file karena besar sinyal tiap anak berbeda. N disamakan supaya EC (lebih panjang) tidak lebih \"halus\" hasilnya dibanding EO hanya karena jendelanya lebih banyak.",
      formula: `puncak-ke-puncak = maks − min dalam 2 detik\nT = min(200 µV, median + 5 × MAD)\n  = min(200, ${fmt(R.ep.med, 1)} + 5 × ${fmt(R.ep.mad, 1)}) = ${fmt(R.ep.T, 1)} µV\nN = jumlah jendela bersih terkecil = ${R.ep.N}`,
      kpis: [[fmt(R.ep.T, 1) + " µV", "batas T"], [`${R.ep.per.EO.bersih}/${R.ep.per.EO.total}`, "EO lolos"], [`${R.ep.per.EC.bersih}/${R.ep.per.EC.total}`, "EC lolos"], [String(R.ep.N), "N dipakai per kondisi"]],
      viz(host, L, ph) {
        const el = vcard(host, "Puncak-ke-puncak tiap jendela 2 detik (EO lalu EC)");
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[KW.EO, "jendela EO", 1], [KW.EC, "jendela EC", 1], [C.red, "dibuang (> T)", 1]])}`;
        const W = epEO.concat(epEC), mx = Math.max(...W.map((w) => w[2]));
        const ch = new Chart($("canvas", el), { height: 240, x: [0, W.length + 1], y: [0, mx * 1.1], xlabel: "nomor jendela", ylabel: "µV", xticks: [1, epEO.length, W.length] });
        const el2 = vcard(host, `Menyamakan jumlah: ${R.ep.N} jendela per kondisi, diambil merata`);
        el2.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[KW.EO, "EO dipakai", 1], [KW.EC, "EC dipakai", 1], ["#E4E7E5", "lolos tapi tidak dipakai", 1], [C.red, "dibuang", 1]])}<div class="note">EC punya jendela lebih banyak (blok 40 detik), jadi hanya ${R.ep.N} jendela yang diambil, tersebar merata dari awal sampai akhir.</div>`;
        const c2 = U.setupCanvas($("canvas", el2), 120);
        const drawPick = (u) => { const { ctx, w } = c2; ctx.clearRect(0, 0, w, 120); [["EO", epEO, 22], ["EC", epEC, 72]].forEach(([k, arr, y]) => { ctx.font = U.FONT(12, 800); ctx.fillStyle = KW[k]; ctx.textAlign = "left"; ctx.fillText(k, 0, y + 14); const bw = (w - 40) / Math.max(epEO.length, epEC.length);
          arr.forEach((wn, i) => { const show = clamp(u * arr.length - i, 0, 1); ctx.fillStyle = !wn[3] ? C.red : wn[4] ? KW[k] : "#E4E7E5"; ctx.globalAlpha = wn[4] ? 1 : show > 0 ? 1 : 0.3; ctx.fillRect(36 + i * bw, y, Math.max(1, bw - 1), 22); ctx.globalAlpha = 1; }); }); };
        (async () => { ph && 0;
          if (!(await L.tween(1800, (u) => { ch.frame(); W.forEach((wn, i) => { const a = clamp(u * W.length - i, 0, 1); if (!a) return; const v = wn[2] * a, bw = Math.max(1.5, (ch.X(2) - ch.X(1)) * 0.75); ch.ctx.fillStyle = !wn[3] ? C.red : alpha(KW[wn[0]], 0.8); ch.ctx.fillRect(ch.X(i + 1) - bw / 2, ch.Y(v), bw, ch.Y(0) - ch.Y(v)); }); ch.hline(R.ep.T, { color: C.red, label: `batas T = ${fmt(R.ep.T, 1)} µV` }); }, (x) => x))) return;
          await L.tween(1500, drawPick, (x) => x); })();
      } },
    { t: "PSD metode Welch",
      lead: "Sinyal waktu diubah menjadi <b>spektrum daya</b> (PSD, Power Spectral Density): seberapa kuat setiap frekuensi.",
      apa: `Setiap jendela 2 detik (500 sampel pada 250 Hz) dikalikan jendela Hann, lalu dihitung transformasi Fourier-nya. Resolusinya 0,5 Hz. Spektrum ${R.ep.N} jendela dirata-rata (metode Welch), lalu dirata-rata lagi untuk Fz, F3, F4.`,
      kenapa: "Satu jendela saja hasilnya \"bergerigi\" karena acak. Merata-ratakan banyak jendela membuat spektrum stabil. Jendela Hann meredam tepi potongan supaya tidak muncul frekuensi palsu. Analogi: equalizer di pemutar musik yang menunjukkan kuatnya bass sampai treble.",
      urutan: ["Ambil satu jendela 2 detik", "Kalikan jendela Hann", "Hitung daya tiap frekuensi (Fourier)", "Rata-rata semua jendela dan 3 kanal"],
      formula: "w[n] = 0,5 − 0,5 cos(2πn/L),  L = 500\nX(f) = Σ w[n] x[n] e^(−j2πfn/fs)\nP(f) = 2 |X(f)|² ÷ (fs × Σ w²)   [µV²/Hz]\nPSD = rata-rata P(f) semua jendela",
      kpis: [["0,5 Hz", "resolusi"], ["Hann", "jendela"], [String(R.ep.N), "jendela dirata-rata"]],
      viz(host, L, ph) {
        const el = vcard(host, `Satu jendela 2 detik (${S.win1Label || R.win1.k}, detik ${fmt(R.win1.t, 0)}) dan jendela Hann`);
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[C.raw, "sinyal (rata-rata Fz, F3, F4)"], [C.yellow, "jendela Hann"], [C.blue, "sinyal × Hann"]])}`;
        const x = R.win1.x, n = x.length, t = tv(n, R.fs2), mx = Math.max(...x.map(Math.abs)), hann = t.map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
        const ch = new Chart($("canvas", el), { height: 190, x: [0, 2], y: [-mx * 1.1, mx * 1.1], xlabel: "waktu dalam jendela (detik)", ylabel: "µV", xdec: 1, nx: 4 });
        const el2 = vcard(host, "Spektrum satu jendela vs rata-rata semua jendela");
        el2.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[C.raw, "satu jendela (bergerigi)"], [KW.EO, `rata-rata ${R.ep.N} jendela EO`]])}`;
        const f = R.psd.f, lg = (a) => a.map((v) => Math.log10(Math.max(v, 1e-4))), p1 = lg(R.win1.psd), pEO = lg(R.psd.p.EO), pEC = lg(R.psd.p.EC);
        const sel = (a) => a.filter((_, i) => f[i] >= 1 && f[i] <= 40), ff = sel(f);
        const c2 = new Chart($("canvas", el2), { height: 220, x: [1, 40], y: extent(sel(p1).concat(sel(pEO))), xlabel: "frekuensi (Hz)", ylabel: "log10 µV²/Hz", ydec: 0, xticks: [1, 4, 8, 13, 20, 30, 40] });
        const el3 = vcard(host, "PSD rata-rata: mata tertutup (EC) vs mata terbuka (EO)");
        el3.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[KW.EC, "EC · mata tertutup"], [KW.EO, "EO · mata terbuka"]])}<div class="note">Saat mata tertutup, puncak alfa (8–13 Hz) jauh lebih tinggi. Ini tanda klasik EEG yang menunjukkan pengolahan sudah benar.</div>`;
        const c3 = new Chart($("canvas", el3), { height: 230, x: [1, 40], y: extent(sel(pEC).concat(sel(pEO))), xlabel: "frekuensi (Hz)", ylabel: "log10 µV²/Hz", ydec: 0, xticks: [1, 4, 8, 13, 20, 30, 40] });
        const bands = (c) => { ["theta", "alpha", "beta"].forEach((b) => c.vband(BHZ[b][0], BHZ[b][1], alpha(BCOL[b], 0.08), BNAMA[b], BCOL[b])); return c; };
        (async () => { ph(0); if (!(await L.tween(1000, (u) => ch.frame().hline(0, { color: C.line, dash: [3, 3] }).line(t, x, { color: C.raw, width: 1.3, upto: u }), (q) => q))) return;
          ph(1); if (!(await L.tween(1000, (u) => ch.frame().line(t, x, { color: C.raw, width: 1.1, alpha: 0.6 }).line(t, hann.map((h) => h * mx), { color: C.yellow, width: 2, upto: u }).line(t, x.map((v, i) => v * U.lerp(1, hann[i], u)), { color: C.blue, width: 1.5 }), (q) => q))) return;
          ph(2); if (!(await L.tween(1100, (u) => bands(c2.frame()).line(ff, sel(p1), { color: C.raw, width: 1.6, upto: u }), (q) => q))) return;
          ph(3); if (!(await L.tween(1100, (u) => bands(c2.frame()).line(ff, sel(p1), { color: C.raw, width: 1.3, alpha: 0.7 }).line(ff, sel(pEO), { color: KW.EO, width: 2.4, upto: u }), (q) => q))) return;
          await L.tween(1400, (u) => bands(c3.frame()).line(ff, sel(pEC), { color: KW.EC, width: 2.2, upto: u }).line(ff, sel(pEO), { color: KW.EO, width: 2.2, upto: u }), (q) => q); })();
      } },
    { t: "Daya pita, daya relatif, dan TBR",
      lead: "Dari PSD dihitung <b>daya tiap pita</b>: luas di bawah kurva PSD di rentang pita itu. Lalu dihitung daya relatif dan <b>TBR = theta ÷ beta</b>.",
      apa: `Contoh EO ${S.sub}: theta absolut = <b>${fmt(thEO, 2)} µV²</b>, beta absolut = <b>${fmt(beEO, 2)} µV²</b>, jadi TBR = ${fmt(thEO, 2)} ÷ ${fmt(beEO, 2)} = <b>${fmt(FIT.EO.TBR, 2)}</b>. Daya relatif = daya pita ÷ daya total 1–40 Hz × 100%.`,
      kenapa: "Daya absolut dipengaruhi tebal tengkorak dan kontak elektroda, jadi berbeda antar-anak. Daya relatif dan TBR adalah perbandingan di dalam sinyal yang sama, sehingga lebih adil dibandingkan antar-anak. TBR tinggi berarti gelombang lambat (theta) lebih dominan dibanding gelombang cepat (beta).",
      formula: `daya pita = Σ PSD(f) × 0,5 Hz  untuk f di dalam pita\ntheta 4–8 Hz:  ${fmt(thEO, 3)} µV²\nbeta 13–30 Hz: ${fmt(beEO, 3)} µV²\nTBR = ${fmt(thEO, 3)} ÷ ${fmt(beEO, 3)} = ${fmt(FIT.EO.TBR, 3)}\ntheta relatif = ${fmt(thEO, 2)} ÷ ${fmt(FIT.EO.total, 2)} × 100% = ${fmt(FIT.EO.theta_rel, 1)}%`,
      kpis: [[fmt(FIT.EO.TBR, 2), "TBR EO"], [fmt(FIT.EC.TBR, 2), "TBR EC"], [fmt(FIT.EO.theta_rel, 1) + "%", "theta relatif EO"]],
      viz(host, L, ph) {
        const el = vcard(host, "Luas di bawah PSD = daya pita (EO, skala biasa)");
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg(["theta", "alpha", "beta"].map((b) => [BCOL[b], `${BNAMA[b]} ${BHZ[b][0]}–${BHZ[b][1]} Hz`, 1]))}`;
        const f = R.psd.f, p = R.psd.p.EO, sel = (a) => a.filter((_, i) => f[i] >= 1 && f[i] <= 40), ff = sel(f), pp = sel(p);
        const ch = new Chart($("canvas", el), { height: 230, x: [1, 40], y: [0, Math.max(...pp) * 1.1], xlabel: "frekuensi (Hz)", ylabel: "µV²/Hz", ydec: 1, xticks: [1, 4, 8, 13, 20, 30, 40] });
        const sub = (b) => { const ix = ff.map((x, i) => (x >= BHZ[b][0] && x <= BHZ[b][1] ? i : -1)).filter((i) => i >= 0); return [ix.map((i) => ff[i]), ix.map((i) => pp[i])]; };
        const el2 = vcard(host, "Daya absolut dan TBR keempat kondisi anak ini");
        el2.querySelector(".vb").innerHTML = `<canvas></canvas>${leg([[BCOL.theta, "theta", 1], [BCOL.beta, "beta", 1]])}`;
        const c2 = new Chart($("canvas", el2), { height: 220, x: [0, 4], y: [0, Math.max(...KS.map((k) => Math.max(FIT[k].theta_abs, FIT[k].beta_abs))) * 1.25], ylabel: "µV²", noxt: true, ydec: 0 });
        (async () => { ph && 0;
          for (const b of ["theta", "alpha", "beta"]) { if (!(await L.tween(800, (u) => { ch.frame().line(ff, pp, { color: C.ink2, width: 2 }); ["theta", "alpha", "beta"].forEach((bb) => { const [x, y] = sub(bb); const done = ["theta", "alpha", "beta"].indexOf(bb) < ["theta", "alpha", "beta"].indexOf(b); if (bb === b) ch.area(x, y, 0, alpha(BCOL[bb], 0.45), u); else if (done) ch.area(x, y, 0, alpha(BCOL[bb], 0.45)); }); }))) return; }
          await L.tween(1300, (u) => { c2.frame(); KS.forEach((k, i) => { const cx = c2.X(i + 0.5), bw = (c2.X(1) - c2.X(0)) * 0.22; [["theta_abs", BCOL.theta, -1], ["beta_abs", BCOL.beta, 1]].forEach(([key, col, s]) => { const v = FIT[k][key] * u; c2.ctx.fillStyle = col; c2.ctx.fillRect(cx + (s < 0 ? -bw - 2 : 2), c2.Y(v), bw, c2.Y(0) - c2.Y(v)); });
            c2.text(cx, c2.h - 20, k, { px: true, color: KW[k], size: 12.5, weight: 800 }); c2.text(cx, c2.Y(Math.max(FIT[k].theta_abs, FIT[k].beta_abs) * u) - 8, "TBR " + fmt(FIT[k].TBR * u, 2), { px: true, size: 11.5 }); }); }); })();
      } },
    { t: "Hasil satu anak: 4 baris angka",
      lead: "Langkah yang sama diulang untuk file DespicableMe dan contrastChangeDetection. Hasilnya: satu anak menjadi <b>4 baris</b> (EC, EO, VID, TASK).",
      apa: "Setiap baris berisi daya absolut (µV²) dan relatif (%) untuk delta, theta, alfa, beta, serta TBR. Tabel di samping adalah angka resmi " + S.sub + " yang juga ada di Excel hasil kelompok.",
      kenapa: "Dari puluhan juta angka sinyal, yang tersisa hanya beberapa angka yang bermakna. Inilah bentuk data yang bisa dibandingkan antar-kondisi dan antar-anak.",
      kpis: [[ribu(nRawAngka), "angka awal (RestingState)"], ["4 × 9", "angka akhir per anak"]],
      viz(host, L) {
        const steps = [["Mentah", `${R.nch} × ${ribu(R.n)}`, nRawAngka], ["Bandpass + 250 Hz", `${R.nch} × ${ribu(R.n / 2)}`, (R.nch * R.n) / 2], ["Ref + ICA, 3 kanal", `3 × ${ribu(R.n / 2)}`, (3 * R.n) / 2], ["Kondisi EO + EC", `3 × ${ribu(((R.ep.per.EO.total + R.ep.per.EC.total) * 250))}`, 3 * (R.ep.per.EO.total + R.ep.per.EC.total) * 250], ["Jendela bersih", `2 × ${R.ep.N} × 500`, 2 * R.ep.N * 500], ["PSD", `2 × 80 frekuensi`, 160], ["Daya pita + TBR", "2 × 9", 18]];
        const el = vcard(host, "Ukuran data menyusut di setiap langkah (RestingState)");
        el.querySelector(".vb").innerHTML = `<div class="funnel">${steps.map((s, i) => `<div class="fr"><div class="bar" style="width:0;background:${alpha("#E03B3B", 0.5 + 0.07 * i)}">${s[1]}</div><div class="why"><b>${s[0]}</b><br>${ribu(s[2])} angka</div></div>`).join("")}</div><div class="note">Lebar batang memakai skala log supaya angka kecil tetap terlihat.</div>`;
        setTimeout(() => $$(".funnel .bar", el).forEach((b, i) => (b.style.width = 18 + (56 * Math.log10(steps[i][2])) / Math.log10(nRawAngka) + "%")), 120);
        const el2 = vcard(host, "4 baris hasil " + S.sub, false);
        const kol = ["delta_abs", "theta_abs", "alpha_abs", "beta_abs", "theta_rel", "alpha_rel", "beta_rel", "TBR"];
        el2.querySelector(".vb").innerHTML = `<div class="tbl"><table><thead><tr><th>Kondisi</th>${kol.map((k) => `<th>${k}</th>`).join("")}</tr></thead><tbody>${KS.map((k) => `<tr><td><span class="dot" style="background:${KW[k]}"></span> ${k}</td>${kol.map((c) => `<td>${fmt(FIT[k][c], c === "TBR" ? 3 : c.endsWith("rel") ? 1 : 2)}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="note">_abs = µV², _rel = % dari total 1–40 Hz. EC dan EO dari RestingState, VID dari DespicableMe, TASK dari contrastChangeDetection run-1.</div>`;
      } },
  ], poin: [
    ["Urutan lengkap satu file", "Baca file → bandpass 1–40 Hz (lalu 250 Hz) → pilih kondisi dan kanal Fz, F3, F4 → cari kanal buruk → referensi rata-rata → ICA buang mata → jendela 2 detik dan buang yang kotor → PSD Welch → daya pita dan TBR."],
    ["Kenapa ICA sebelum PSD?", "Kedipan menaikkan daya frekuensi rendah di kanal depan. Kalau PSD dihitung dulu, kedipan ikut terhitung sebagai theta."],
    ["Kenapa batas T dihitung per file?", "Besar sinyal tiap anak berbeda. Batas tetap (misalnya 100 µV) bisa membuang terlalu banyak pada satu anak dan terlalu sedikit pada anak lain."],
    ["Kenapa jumlah jendela disamakan?", "Supaya rata-rata tiap kondisi dihitung dari jumlah data yang sama, sehingga perbandingannya adil."],
    ["Apakah TBR untuk diagnosis?", "Tidak. Di sini TBR hanya dipakai untuk membandingkan keadaan otak di empat kondisi."]] });

  // ---------------- TAHAP 3: SEMUA ANAK ----------------
  TAHAP.push({ key: "semua", title: "Semua anak: dari 81 file ke matriks", short: "Semua anak", c: "#F08A00", subs: [
    { t: "81 file diolah dengan cara yang sama",
      lead: "Langkah satu file diulang untuk semua 81 file. Di Beranda, cukup pilih folder dataset, dan web mengolah semuanya otomatis.",
      apa: "Setiap file menghasilkan 1 baris (VID, TASK) atau 2 baris (RestingState: EC dan EO). Semua baris digabung menjadi satu tabel: <b>27 anak × 4 kondisi = 108 baris</b>.",
      kenapa: "Pengaturan dibuat sama untuk semua anak (filter, batas, N otomatis) supaya perbedaan hasil berasal dari kondisinya, bukan dari cara mengolah yang berbeda.",
      urutan: ["Ambil file satu per satu", "Jalankan 9 langkah yang sama", "Tulis hasilnya sebagai baris", "Gabung menjadi 108 baris"],
      kpis: [["81", "file"], ["108", "baris"], ["0", "file gagal"]],
      viz(host, L, ph) {
        const D = window.APP && window.APP.siap ? window.APP.siap() : null;
        const el = vcard(host, "TBR frontal tiap anak di empat kondisi" + (D ? ` (${window.APP.namaData()})` : ""));
        el.querySelector(".vb").innerHTML = `<canvas></canvas>${leg(KS.map((k) => [KW[k], k, 1]))}<div class="note">Setiap titik = satu anak di satu kondisi. Garis tipis menghubungkan anak yang sama.</div>`;
        if (!D || !D.subs.length) { el.querySelector(".vb").insertAdjacentHTML("beforeend", `<div class="box warn">Belum ada data. Muat data di Beranda.</div>`); return; }
        const M = D.M("TBR"), all = M.flat().filter(Number.isFinite);
        const ch = new Chart($("canvas", el), { height: 280, x: [-0.4, 3.4], y: [0, Math.max(...all) * 1.08], ylabel: "TBR", ydec: 1, noxt: true });
        (async () => { ph(0); ph(1);
          if (!(await L.tween(2200, (u) => { ch.frame(); KS.forEach((k, j) => ch.text(ch.X(j), ch.Y(0) + 18, `${k} · ${KNAMA[k]}`, { px: true, color: KW[k], size: 12 }));
            M.forEach((r, i) => { const a = clamp(u * M.length - i, 0, 1); if (!a) return; ch.ctx.globalAlpha = 0.18 * a; ch.ctx.strokeStyle = C.ink; ch.ctx.beginPath(); r.forEach((v, j) => { const x = ch.X(j), y = ch.Y(v); j ? ch.ctx.lineTo(x, y) : ch.ctx.moveTo(x, y); }); ch.ctx.stroke(); ch.ctx.globalAlpha = a;
              r.forEach((v, j) => { ch.ctx.fillStyle = KW[KS[j]]; ch.ctx.beginPath(); ch.ctx.arc(ch.X(j) + ((i * 7) % 13) - 6, ch.Y(v), 3.6, 0, 7); ch.ctx.fill(); }); ch.ctx.globalAlpha = 1; }); }, (x) => x))) return;
          ph(2); await L.sleep(300); ph(3); })();
      } },
    { t: "Matriks 4 × 162 dan tabel siap uji",
      lead: "Supaya bisa dibaca dosen seperti contoh \"27 × 3 subband × 2 = 162\", data disusun menjadi <b>matriks 4 baris × 162 kolom</b>.",
      apa: "<b>4 baris</b> = 4 kondisi. <b>162 kolom</b> = 27 anak × 3 subband (theta, alfa, beta) × 2 jenis daya (absolut, relatif). TBR tidak masuk kolom karena dihitung dari theta dan beta. Untuk uji statistik, matriks dibaca ulang menjadi <b>tabel 27 baris × 4 kolom</b> untuk satu ukuran (misalnya TBR).",
      kenapa: "Uji Friedman dan Wilcoxon membutuhkan data berpasangan: satu baris per anak, satu kolom per kondisi.",
      formula: "kolom = anak × subband × jenis daya\n      = 27 × 3 × 2 = 162\nsel   = 4 × 162 = 648 nilai\ntabel uji (per ukuran) = 27 anak × 4 kondisi",
      kpis: [["4 × 162", "matriks"], ["27 × 4", "tabel uji per ukuran"], ["7", "ukuran diuji"]],
      viz(host, L) {
        const el = vcard(host, "Menyusun kolom matriks: anak → subband → jenis daya");
        el.querySelector(".vb").innerHTML = `<canvas></canvas><div class="note">Satu kotak kecil = satu kolom. Warna = subband, kotak gelap = absolut, terang = relatif.</div>`;
        const cv = $("canvas", el), { ctx, w, h } = U.setupCanvas(cv, 230), cols = 162, cw = (w - 70) / cols;
        const bnd = ["theta", "alpha", "beta"];
        L.tween(2400, (u) => { ctx.clearRect(0, 0, w, h); KS.forEach((k, r) => { ctx.font = U.FONT(12, 800); ctx.fillStyle = KW[k]; ctx.textAlign = "left"; ctx.fillText(k, 4, 46 + r * 40);
            for (let c = 0; c < cols; c++) { if (c / cols > u) break; const b = bnd[Math.floor(c / 2) % 3], abs = c % 2 === 0; ctx.fillStyle = alpha(BCOL[b], abs ? 0.85 : 0.4); ctx.fillRect(60 + c * cw, 30 + r * 40, Math.max(1, cw - 0.6), 28); } });
          ctx.fillStyle = C.mut; ctx.font = U.FONT(11, 600); ctx.textAlign = "left"; for (let a = 0; a < 27; a += 4) ctx.fillText("anak " + (a + 1), 60 + a * 6 * cw, 20);
          ctx.textAlign = "right"; ctx.font = U.FONT(13, 800); ctx.fillStyle = C.ink; ctx.fillText(`${Math.round(u * 162)} kolom`, w - 6, h - 8); }, (x) => x);
        const D = window.APP && window.APP.siap ? window.APP.siap() : null;
        if (D && D.subs.length) {
          const el2 = vcard(host, "Tabel siap uji untuk TBR (" + D.subs.length + " anak × 4 kondisi)", false), M = D.M("TBR");
          el2.querySelector(".vb").innerHTML = `<div class="tbl" style="max-height:300px"><table><thead><tr><th>Anak</th>${KS.map((k) => `<th>${k}</th>`).join("")}</tr></thead><tbody>${M.map((r, i) => `<tr><td>${esc(D.subs[i])}</td>${r.map((v) => `<td>${fmt(v, 3)}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="row" style="margin-top:10px"><button class="btn go" data-go="statistik">Buka halaman Statistik →</button></div>`;
          $$("[data-go]", el2).forEach((b) => (b.onclick = () => (location.hash = b.dataset.go)));
        }
      } },
  ], poin: [
    ["Apakah semua anak memakai N jendela yang sama?", "Tidak. N disamakan antar-kondisi di dalam satu file (EO dan EC). Antar-anak boleh berbeda karena panjang rekaman dan jumlah jendela kotor berbeda."],
    ["Kenapa TBR tidak masuk 162 kolom?", "TBR adalah hasil bagi theta absolut dan beta absolut, jadi tidak menambah informasi baru di matriks."]] });

  // ---------------- TAHAP 4: UJI ----------------
  TAHAP.push({ key: "uji", title: "Alur uji statistik", short: "Uji statistik", c: "#6250D6", subs: [
    { t: "Shapiro-Wilk → Friedman → Wilcoxon",
      lead: "Empat kondisi dibandingkan pada anak yang sama. Ujinya dijalankan berurutan dan setiap uji menentukan langkah berikutnya.",
      apa: "<b>A. Shapiro-Wilk</b>: apakah data tiap kondisi normal? <b>B. Friedman</b>: apakah ada perbedaan di antara 4 kondisi sekaligus? <b>C. Wilcoxon berpasangan</b>: pasangan kondisi mana yang berbeda (6 pasangan), dengan koreksi <b>Bonferroni</b> (p × 6).",
      kenapa: "Data EEG jarang berdistribusi normal dan jumlah anak kecil (27), jadi dipakai uji non-parametrik yang memakai peringkat. Koreksi Bonferroni mencegah \"kebetulan signifikan\" karena melakukan 6 uji sekaligus.",
      urutan: ["Uji normalitas tiap kondisi", "Friedman: 4 kondisi sekaligus", "Wilcoxon: 6 pasangan", "Bonferroni: batas p = 0,05 ÷ 6"],
      formula: "Friedman: χ²F = 12/(N k (k+1)) × ΣR² − 3N(k+1)\nWilcoxon: Z = (T+ − n(n+1)/4) ÷ √(n(n+1)(2n+1)/24)\np Bonferroni = 6 × p, r = |Z| ÷ √N",
      kpis: [["3", "uji berurutan"], ["6", "pasangan"], ["0,0083", "batas p per pasangan"]],
      viz(host, L, ph) {
        const el = vcard(host, "Alur keputusan uji");
        el.querySelector(".vb").innerHTML = `<div class="three">${[["A", "Shapiro-Wilk", "Normal atau tidak? Kalau ada yang tidak normal → non-parametrik.", "#2a78d6"], ["B", "Friedman", "Ada perbedaan di 4 kondisi? p < 0,05 → lanjut cari pasangannya.", "#6250d6"], ["C", "Wilcoxon + Bonferroni", "Pasangan mana yang berbeda? p × 6 < 0,05 → berbeda.", "#1baf7a"]].map((x, i) => `<div class="bcard" style="background:${x[3]};animation-delay:${i * 0.25}s"><div class="bh">${x[0]}. ${x[1]}</div><div class="bp">${x[2]}</div></div>`).join("")}</div>`;
        (async () => { for (let i = 0; i < 4; i++) { ph(i); if (!(await L.sleep(500))) return; } })();
        const D = window.APP && window.APP.hitung ? window.APP.hitung("TBR") : null;
        if (D) {
          const el2 = vcard(host, "Hasil Friedman untuk TBR dengan data yang sedang dimuat", false);
          el2.querySelector(".vb").innerHTML = `<div class="kpis">${KS.map((k, j) => `<div class="kpi"><div class="v" style="color:${KW[k]}">${fmt(D.desk[j].md, 2)}</div><div class="l">median TBR ${k}</div></div>`).join("")}</div>
            <div class="box ${D.fr.p < 0.05 ? "ok" : "warn"}" style="margin-top:10px">χ²(3) = ${fmt(D.fr.chi2, 2)}, p ${D.fr.p < 0.001 ? "< 0,001" : "= " + fmt(D.fr.p, 3)}, Kendall W = ${fmt(D.fr.W, 3)}. Pasangan berbeda setelah Bonferroni: ${D.wx.filter((w) => w.pB < 0.05).map((w) => `${w.a}–${w.b}`).join(", ") || "tidak ada"}.</div>
            <div class="row" style="margin-top:10px"><button class="btn go" data-go="statistik">Lihat proses lengkapnya di Statistik →</button></div>`;
          $$("[data-go]", el2).forEach((b) => (b.onclick = () => (location.hash = b.dataset.go)));
        }
      } },
  ], poin: [
    ["Kenapa tidak memakai ANOVA?", "ANOVA pengukuran berulang mengandaikan data normal. Data daya EEG biasanya miring ke kanan, jadi Friedman lebih aman."],
    ["Apa arti Kendall W dan r?", "Keduanya ukuran efek (0 sampai 1). Makin besar, makin kuat perbedaannya. W untuk Friedman, r untuk tiap pasangan Wilcoxon."]] });

  // ================================================================ PENAMPIL
  const FLAT = []; TAHAP.forEach((tp, ti) => tp.subs.forEach((s, si) => FLAT.push({ ti, si })));
  let POS = 0;
  const done = new Set();
  function render() {
    const host = $("#langkah"), { ti, si } = FLAT[POS], tp = TAHAP[ti], sb = tp.subs[si];
    U.killLife(); done.add(POS);
    host.innerHTML = `
      <div class="lbar" style="background:linear-gradient(135deg, ${tp.c}, ${alpha(tp.c, 0.82)})">
        <div class="top"><div><div class="kk">Tahap ${ti + 1} dari ${TAHAP.length} · contoh nyata ${S.sub}</div><div class="ttl">${tp.title}</div></div>
          <div class="tahap">${TAHAP.map((t, i) => `<button data-t="${i}" class="${i === ti ? "on" : ""}">${i + 1}. ${t.short}</button>`).join("")}</div></div>
        <div class="prog"><i style="width:${((POS + 1) / FLAT.length) * 100}%"></i></div>
        <div class="lchips">${tp.subs.map((s, i) => { const gi = FLAT.findIndex((f) => f.ti === ti && f.si === i); return `<button class="lchip ${i === si ? "on" : ""} ${done.has(gi) ? "done" : ""}" data-g="${gi}"><span class="n">${ti + 1}.${i + 1}</span>${s.t}</button>`; }).join("")}</div>
      </div>
      <div class="stage">
        <div class="card explain">
          <span class="badge" style="background:${tp.c}">Langkah ${ti + 1}.${si + 1}</span>
          <h2>${sb.t}</h2>
          <p class="lead">${sb.lead}</p>
          <div class="blk"><div class="lab">Apa yang dilakukan</div><p>${sb.apa}</p></div>
          <div class="blk"><div class="lab">Kenapa</div><p>${sb.kenapa}</p></div>
          ${sb.urutan ? `<div class="blk"><div class="lab">Urutan di animasi</div><ol class="urut">${sb.urutan.map((u) => `<li>${u}</li>`).join("")}</ol></div>` : ""}
          ${sb.formula ? `<div class="formula">${sb.formula}</div>` : ""}
          ${sb.kpis ? `<div class="kpis">${sb.kpis.map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("")}</div>` : ""}
        </div>
        <div class="vizcol"></div>
      </div>
      ${si === tp.subs.length - 1 && tp.poin ? `<div class="poin"><div class="card"><h3>Poin penting tahap ${ti + 1}</h3>${tp.poin.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></div>` : ""}
      <div class="footbar"><button class="bigbtn ghost" id="lPrev" ${POS === 0 ? "disabled" : ""}>← Sebelumnya</button><div class="info">Langkah ${POS + 1} dari ${FLAT.length}${POS < FLAT.length - 1 ? ` · berikutnya: <b>${TAHAP[FLAT[POS + 1].ti].subs[FLAT[POS + 1].si].t}</b>` : " · selesai"}</div><button class="bigbtn" id="lNext">${POS === FLAT.length - 1 ? "Ke Statistik →" : "Berikutnya →"}</button></div>`;
    $$("[data-t]", host).forEach((b) => (b.onclick = () => go(FLAT.findIndex((f) => f.ti === +b.dataset.t))));
    $$("[data-g]", host).forEach((b) => (b.onclick = () => go(+b.dataset.g)));
    $("#lPrev").onclick = () => go(POS - 1);
    $("#lNext").onclick = () => (POS === FLAT.length - 1 ? (location.hash = "statistik") : go(POS + 1));
    const lis = $$(".urut li", host), ph = (i) => lis.forEach((li, k) => li.classList.toggle("on", k <= i));
    const vc = $(".vizcol", host);
    const jalan = () => { vc.innerHTML = ""; ph(-1); const L = U.newLife(); try { sb.viz(vc, L, ph); } catch (e) { console.error(e); vc.innerHTML = `<div class="box bad">Animasi gagal: ${esc(e.message)}</div>`; } };
    ULANG = jalan;
    const on = $(".lchip.on", host); if (on) on.scrollIntoView({ block: "nearest", inline: "center" });
    requestAnimationFrame(jalan);
  }
  function go(i) { POS = clamp(i, 0, FLAT.length - 1); render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  let siapRender = false;
  window.Langkah = { tampil() { if (!siapRender) { siapRender = true; } render(); }, berhenti() { U.killLife(); }, jumlah: FLAT.length, TAHAP };
})();
