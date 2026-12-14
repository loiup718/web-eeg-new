/* steps.js — isi 4 tahap alur (penjelasan + visual tiap langkah) dan halaman tahap. */
(function (G) {
  "use strict";
  const {$, $$, fmt, fmtP, thou, clamp, alpha, extent, C, KC, BC, newLife, setupCanvas, Chart, drawHead, seqColor, tipOn} = UI;
  const A = App, S = A.S, COND = A.COND, CN = A.CN, CS = A.CS;
  const val = (v, K) => typeof v === "function" ? v(K) : v;
  const kind = k => (k === "EC" || k === "EO") ? "rest" : k;
  const FILE_LAB = {rest: "RestingState", VID: "Video (DespicableMe)", TASK: "Tugas (contrastChangeDetection)"};

  /* ---------- komponen kecil ---------- */
  function vcard(V, title, extra = "") { const el = document.createElement("div"); el.className = "viz"; el.innerHTML = `<div class="vh"><h4>${title}</h4>${extra}</div><div class="vb"></div>`; V.appendChild(el); return el; }
  const vb = el => $(".vb", el);
  const seg = (key, opts, cur) => `<div class="ctrl" data-segk="${key}">${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<button class="btn sm ${v === cur ? "on" : ""}" data-v="${v}">${l}</button>`; }).join("")}</div>`;
  function onSeg(root, key, fn) { const box = $(`[data-segk="${key}"]`, root); $$("button", box).forEach(b => b.onclick = () => { $$("button", box).forEach(x => x.classList.toggle("on", x === b)); fn(b.dataset.v); }); }
  const condSeg = (cur, list = COND) => seg("k", list.map(k => [k, CS[k]]), cur);
  const fileSeg = cur => seg("f", [["rest", "RestingState"], ["VID", "Video"], ["TASK", "Tugas"]], cur);
  const replay = '<button class="btn play sm" data-replay>↻ Putar ulang</button>';
  const legend = items => `<div class="legend">${items.map(([c, l, ln]) => `<span><i class="${ln ? "ln" : ""}" style="background:${c}"></i>${l}</span>`).join("")}</div>`;
  const kp = (a, b) => [a, b];
  const P1 = x => fmt(x, 1) + "%";

  /* ---------- grafik khusus ---------- */
  function sigChart(cv, series, o = {}) { // series: [{y, fs, color, width, alpha}]
    const T = Math.max(...series.map(s => s.y.length / s.fs)), all = [];
    series.forEach(s => { for (let i = 0; i < s.y.length; i++) all.push(s.y[i]); });
    const ch = new Chart(cv, {height: o.height || 220, x: [0, T], y: o.y || extent(all), xlabel: o.xlabel || "waktu (detik)", ylabel: "µV", nx: 8, xdec: o.xdec ?? 1});
    const draw = (u = 1) => { ch.frame(); if (o.zero !== false) ch.hline(0, {color: C.line, dash: [3, 3]}); o.under && o.under(ch); series.forEach(s => ch.line(Array.from(s.y, (_, i) => i / s.fs), s.y, {color: s.color, width: s.width || 1.4, alpha: s.alpha ?? 1, upto: u})); o.over && o.over(ch); };
    return {ch, draw};
  }
  function psdChart(cv, lines, o = {}) { // lines: [{p, color, width, alpha, dash}]
    const vals = []; lines.forEach(l => l.p.forEach(v => vals.push(v)));
    let lo = Math.min(...vals), hi = Math.max(...vals); lo = 10 ** Math.floor(Math.log10(lo)); hi = 10 ** Math.ceil(Math.log10(hi));
    const ch = new Chart(cv, {height: o.height || 250, x: [1, 40], y: [lo, hi], ylog: true, xlabel: "frekuensi (Hz)", ylabel: "PSD (µV²/Hz)", xticks: [1, 4, 8, 13, 20, 30, 40], margin: {l: 58}});
    const draw = (u = 1) => { ch.frame(); if (o.bands !== false) Object.entries(A.BANDS).forEach(([b, [l, h]]) => ch.vband(l, h, alpha(BC[b], .08), A.SYM[b], BC[b])); o.under && o.under(ch); lines.forEach(l => ch.line(S.F, Array.from(l.p), {color: l.color, width: l.width || 2, alpha: l.alpha ?? 1, dash: l.dash, upto: u})); o.over && o.over(ch); };
    ch.hover(x => { const k = Math.round((x - 1) / .5); if (k < 0 || k >= S.F.length) return null; return `<b>${fmt(S.F[k], 1)} Hz</b><br>` + lines.filter(l => l.lab).map(l => `<span style="color:${l.color}">●</span> ${l.lab}: ${fmt(l.p[k], 3)} µV²/Hz`).join("<br>"); });
    return {ch, draw};
  }
  function headGrid(V, maps, o = {}) { // maps: [{title, vals(91)}], skala bersama
    const el = vcard(V, o.title || "Peta kepala", o.extra || "");
    vb(el).innerHTML = `<div class="four">${maps.map((m, i) => `<div><div style="font-weight:800;font-size:13px;color:${m.color || C.ink};text-align:center">${m.title}</div><canvas data-i="${i}"></canvas></div>`).join("")}</div><div data-cb></div>${o.note ? `<div class="note">${o.note}</div>` : ""}`;
    const all = maps.flatMap(m => m.vals).filter(isFinite).sort((a, b) => a - b), lo = all[Math.floor(.05 * (all.length - 1))], hi = all[Math.floor(.95 * (all.length - 1))];
    maps.forEach((m, i) => { const cv = $(`canvas[data-i="${i}"]`, el); const {ctx, w, h} = setupCanvas(cv, 190); const R = Math.min(w, h) / 2 - 16;
      const sel = new Set(S.roi.map(c => S.chIdx[c])), labels = {}; sel.forEach(k => labels[k] = A.chShort(S.meta.ch[k]));
      drawHead(ctx, {cx: w / 2, cy: h / 2 + 4, R, xy: S.meta.xy, vals: m.vals.map(v => (v - lo) / (hi - lo)), cmap: seqColor, sel, labels, dotR: 1.8});
      if (o.onClick) { cv.style.cursor = "pointer"; cv.onclick = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let bk = -1, bd = 1e9; S.meta.xy.forEach((p, k) => { const d = Math.hypot(w / 2 + p[0] * R - x, h / 2 + 4 - p[1] * R - y); if (d < bd) { bd = d; bk = k; } }); if (bd < 10) o.onClick(S.meta.ch[bk]); }; }
      cv.onmousemove = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let bk = -1, bd = 1e9; S.meta.xy.forEach((p, k) => { const d = Math.hypot(w / 2 + p[0] * R - x, h / 2 + 4 - p[1] * R - y); if (d < bd) { bd = d; bk = k; } }); const tip = $("#tip"); if (bd > 10) { tip.classList.remove("on"); return; } tip.innerHTML = `<b>${A.chLab(S.meta.ch[bk])}</b><br>${m.title}: ${fmt(m.vals[bk], o.dec ?? 2)}${o.onClick ? "<br>klik untuk memilih/melepas" : ""}`; tip.classList.add("on"); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + "px"; tip.style.top = e.clientY + 14 + "px"; };
      cv.onmouseleave = () => $("#tip").classList.remove("on"); });
    const cb = $("[data-cb]", el); cb.innerHTML = `<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:${C.mut};margin-top:6px"><span>${fmt(lo, o.dec ?? 2)}</span><div style="flex:1;height:10px;border-radius:6px;background:linear-gradient(90deg,${[0, .25, .5, .75, 1].map(t => `rgb(${seqColor(t)})`).join(",")})"></div><span>${fmt(hi, o.dec ?? 2)}</span></div>`;
    return el;
  }
  function boxPlot(cv, rows, o = {}) {
    const vals = rows.flatMap(r => r.v), ch = new Chart(cv, {height: o.height || 280, x: [-.6, 3.6], y: extent(vals, .08), noxt: true, ylabel: o.ylabel || "", ydec: o.dec ?? 1, margin: {b: 30}});
    const jit = rows.map((_, i) => ((i * 0.6180339887) % 1 - .5) * .28);
    const draw = (u = 1) => { ch.frame();
      rows.forEach((r, i) => { const xs = COND.map((_, c) => c + jit[i]); ch.line(xs, r.v, {color: r.low ? C.red : "#9AA39E", width: 1, alpha: .28 * u}); });
      COND.forEach((k, c) => { const v = rows.map(r => r.v[c]), q1 = Stat.quantile(v, .25), q3 = Stat.quantile(v, .75), md = Stat.median(v), iqr = q3 - q1;
        const lo = Math.min(...v.filter(x => x >= q1 - 1.5 * iqr)), hi = Math.max(...v.filter(x => x <= q3 + 1.5 * iqr)), x0 = ch.X(c) - 26, ctx = ch.ctx;
        ctx.strokeStyle = KC[k]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ch.X(c), ch.Y(lo)); ctx.lineTo(ch.X(c), ch.Y(q1)); ctx.moveTo(ch.X(c), ch.Y(q3)); ctx.lineTo(ch.X(c), ch.Y(hi)); ctx.stroke();
        ctx.fillStyle = alpha(KC[k], .16); ctx.fillRect(x0, ch.Y(q3), 52, ch.Y(q1) - ch.Y(q3)); ctx.strokeRect(x0, ch.Y(q3), 52, ch.Y(q1) - ch.Y(q3));
        ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, ch.Y(md)); ctx.lineTo(x0 + 52, ch.Y(md)); ctx.stroke();
        ch.dots(rows.map((_, i) => c + jit[i]), v.map(x => x), {color: rows.map(r => r.low ? C.red : KC[k]), r: 3.2, alpha: .85 * u});
        ch.text(ch.X(c), ch.h - ch.m.b + 17, CN[k], {px: true, size: 12, color: KC[k]}); });
    };
    ch.hover(x => { const c = Math.round(x); if (c < 0 || c > 3) return null; const v = rows.map(r => r.v[c]); return `<b style="color:${KC[COND[c]]}">${CN[COND[c]]}</b><br>median ${fmt(Stat.median(v), o.dec ?? 2)}<br>Q1 ${fmt(Stat.quantile(v, .25), o.dec ?? 2)} · Q3 ${fmt(Stat.quantile(v, .75), o.dec ?? 2)}<br>n = ${v.length}`; });
    return {ch, draw};
  }

  /* ---------- kontrol statistik bersama ---------- */
  function statCtrl(V, rerender) {
    const el = vcard(V, "Yang diuji", `<button class="btn sm" data-roi>Kanal: ${A.roiLab()}</button>`);
    const nLow = S.meta.sids.filter((_, i) => A.lowQ(i)).length;
    vb(el).innerHTML = `<div class="ctrl"><span class="lab">Ukuran:</span><select class="sel" data-meas>${Object.entries(A.MEAS).map(([k, m]) => `<option value="${k}" ${k === S.measure ? "selected" : ""}>${m.lab}</option>`).join("")}</select>
      <label class="btn sm ${S.inclLow ? "on" : ""}" style="cursor:pointer"><input type="checkbox" data-incl ${S.inclLow ? "checked" : ""} style="display:none">${S.inclLow ? "✓ " : ""}Sertakan ${nLow} anak kualitas rendah</label></div>
      <div class="note">n = ${A.matrix().length} anak. Kualitas rendah = jendela bersih &lt; ${A.MIN_N} (${S.meta.sids.filter((_, i) => A.lowQ(i)).map(A.short).join(", ")}).</div>`;
    $("[data-meas]", el).onchange = e => { S.measure = e.target.value; A.save(); rerender(); };
    $("[data-incl]", el).onchange = e => { S.inclLow = e.target.checked; A.save(); rerender(); };
    $("[data-roi]", el).onclick = () => A.openPicker(rerender);
    return el;
  }
  const mDec = () => A.MEAS[S.measure].dec;
  function allPairs(rows) {
    const P = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    return P.map(([a, b]) => { const w = Stat.wilcoxon(rows.map(r => r.v[a]), rows.map(r => r.v[b])); const r = Math.abs(w.z) / Math.sqrt(rows.length); return {a, b, ...w, r, pb: Math.min(1, 6 * w.p)}; });
  }

  /* ======================================================================= TAHAP 1 · DATA */
  const T1 = {no: 1, short: "Data", title: "Data: 27 anak, 4 kondisi", desc: "Dataset HBN, berkas, penanda waktu, pemilihan kanal", c: "#0F766E", d: "#0B4F4A", icon: A.ICON.data, child: true, steps: [
    {t: "EEG dan dataset HBN", lead: "EEG merekam perubahan tegangan listrik kecil (µV) di kulit kepala akibat kerja bersama jutaan sel saraf. Data proyek ini dari dataset terbuka <b>Healthy Brain Network (HBN-EEG)</b>, OpenNeuro ds005508.",
      apa: "Dipakai <b>27 anak</b> usia 12–17 tahun. Setiap anak direkam dalam <b>empat kondisi</b>: mata tertutup, mata terbuka, menonton video, dan mengerjakan tugas kognitif. Rekaman memakai 128 elektroda ditambah acuan Cz (129 kanal), 500 sampel per detik.",
      kenapa: "Datanya terbuka dan satu anak menjalani semua kondisi, jadi kondisi bisa dibandingkan pada anak yang sama (desain <i>within-subject</i>). Perbedaan bawaan antar-anak tidak tercampur dengan efek kondisi.",
      cara: "Seperti memasang banyak mikrofon kecil di kepala: setiap mikrofon mendengar \"keramaian\" listrik di sekitarnya.",
      kpis: [kp("27", "anak"), kp("129", "kanal, acuan Cz"), kp("500 Hz", "sampling rate"), kp("60 Hz", "listrik (rekam di AS)")],
      ref: "Healthy Brain Network EEG, Child Mind Institute · OpenNeuro ds005508.",
      viz(V) {
        const el = vcard(V, "Empat kondisi yang dibandingkan");
        const K = {EC: ["Tanpa layar", "Duduk tenang dengan mata tertutup. Menjadi kondisi acuan."], EO: ["Layar statis", "Mata terbuka menatap tanda silang yang diam di layar."], VID: ["Layar dinamis, pasif", "Menonton klip video Despicable Me tanpa berinteraksi."], TASK: ["Layar interaktif", "Mengerjakan tugas Contrast Change Detection dan harus merespons."]};
        vb(el).innerHTML = `<div class="four">${COND.map(k => `<div class="ccard" style="border-color:${KC[k]}"><div class="bh" style="color:${KC[k]}">${CN[k]}</div><div class="bp"><b>${K[k][0]}.</b> ${K[k][1]}</div></div>`).join("")}</div>
          <div class="note">Mata tertutup dan mata terbuka direkam di satu berkas (RestingState) dan dipisah memakai penanda waktu.</div>`;
        const elU = vcard(V, "Urutan rekaman dalam satu sesi HBN");
        const URUT = [["1", "<b>Resting State</b> — mata terbuka dan mata tertutup", "dipakai (mata tertutup + mata terbuka)"],
          ["2–3", "Sequence Learning, lalu Symbol Search", ""], ["4", "Surround Suppression run 1", ""],
          ["5", "Contrast Change Detection run 1", "dipakai (tugas kognitif)"], ["6", "Video 1", "*"],
          ["7", "Contrast Change Detection run 2", ""], ["8", "Video 2", "*"], ["9", "Contrast Change Detection run 3", ""],
          ["10", "Video 3", "*"], ["11", "Surround Suppression run 2", ""], ["12", "Video 4 — selalu menjadi video terakhir", ""]];
        vb(elU).innerHTML = `<div class="tw"><table class="tbl"><thead><tr><th>Urutan</th><th style="text-align:left">Rekaman / kegiatan</th><th style="text-align:left">Di proyek ini</th></tr></thead><tbody>${URUT.map(([n, r, u]) =>
          `<tr class="${u && u !== "*" ? "hl" : ""}"><td>${n}</td><td style="text-align:left;white-space:normal">${r}</td><td style="text-align:left;white-space:normal">${u === "*" ? "<span style='color:#6D28D9;font-weight:700'>bisa Despicable Me</span>" : u ? `<b style="color:#0B4F4A">${u}</b>` : "<span style='color:#A6AEBC'>tidak dipakai</span>"}</td></tr>`).join("")}</tbody></table></div>
          <div class="note">Baris hijau = rekaman yang dipakai. Video Despicable Me (kondisi menonton video) adalah salah satu dari video 1–3: menurut protokol HBN, tiga video pertama diputar dalam urutan acak (urutannya tercatat di berkas <span class="mono">block_perm</span> tiap anak), sedangkan video terakhir selalu The Present. Jadi posisi video di sesi bisa berbeda antar-anak. Karena semua kegiatan direkam berurutan dalam satu sesi, efek urutan atau kelelahan tidak bisa sepenuhnya disingkirkan (lihat keterbatasan).</div>`;
        const el2 = vcard(V, "Posisi elektroda yang dianalisis");
        vb(el2).innerHTML = `<div class="headbox"><canvas></canvas><div class="info">Ada <b>129 kanal</b> di topi EEG. <b>38 kanal cincin</b> paling bawah (dekat wajah, telinga, leher) tidak dianalisis karena paling banyak terganggu otot dan gerakan. Sisanya <b>91 kanal</b> yang tampil di peta ini.<br><br>Titik hijau = kanal yang sedang dipilih: <b>${A.roiLab()}</b>. Kanal bisa diganti di langkah 1.4 atau tombol <b>Kanal</b> di atas.</div></div>`;
        A.headPicker($("canvas", el2), new Set(S.roi), null, {height: 300});
      }},
    {t: "Tiga berkas per anak", lead: "Setiap anak punya 12 rekaman. Yang dipakai hanya <b>3 berkas</b>: RestingState (mata tertutup + mata terbuka), DespicableMe (video), dan contrastChangeDetection_run-1 (tugas).",
      apa: "Setiap rekaman terdiri dari <span class='mono'>.set</span> (sinyal dan header EEGLAB), <span class='mono'>_events.tsv</span> (daftar kejadian dan waktunya), <span class='mono'>_channels.tsv</span> (nama kanal), dan <span class='mono'>_eeg.json</span> (metadata: sampling rate, referensi, listrik).",
      kenapa: "Tanpa berkas penanda waktu kita tidak tahu kapan mata dibuka, ditutup, atau tugas dimulai. Berkas sinyal besar (±45–260 MB) sehingga web ini menyimpan hasil olahannya, bukan berkas mentahnya.",
      cara: ".set itu rekaman videonya, events.tsv itu daftar isi dengan menit ke berapa.",
      kpis: K => Object.entries(K.d.files).map(([k, f]) => kp(`${fmt(f.dur, 0)} s`, `durasi ${k === "rest" ? "RestingState" : k === "VID" ? "video" : "tugas"}`)),
      viz(V, L, ph, K) {
        const el = vcard(V, `Berkas yang dipakai · ${A.short(K.sid)}`);
        const ext = (e, c) => `<span class="ext" style="background:${c}">${e}</span>`;
        vb(el).innerHTML = `<div class="files">${Object.entries(K.d.files).map(([k, f]) => `<div class="file" style="animation:pop .4s both">${ext(".set", "#E34948")} ${ext("_events.tsv", "#EDA100")}<div class="nm">${K.sid}_task-${f.file}</div><div class="ds">${f.n_ch} kanal · ${f.fs} Hz · ${fmt(f.dur, 1)} s · ${fmt(f.bytes / 1e6, 1)} MB</div><div class="ds">dipakai untuk: <b>${k === "rest" ? "mata tertutup + mata terbuka" : k === "VID" ? "video" : "tugas kognitif"}</b></div></div>`).join("")}</div>`;
        const el2 = vcard(V, "Ukuran data mentah per berkas");
        vb(el2).innerHTML = `<div class="three">${Object.entries(K.d.files).map(([k, f]) => `<div class="info"><div class="big" data-n="${f.n_ch * f.fs * f.dur}">0</div>angka di ${k === "rest" ? "RestingState" : k === "VID" ? "video" : "tugas"}</div>`).join("")}</div><div class="note">Semua langkah berikutnya meringkas jutaan angka ini menjadi beberapa angka per kondisi.</div>`;
        $$("[data-n]", el2).forEach(x => L.tween(1100, t => x.textContent = thou(Math.round(t * x.dataset.n))));
      }},
    {t: "Penanda waktu (events)", lead: "Events adalah catatan \"detik ke sekian terjadi apa\", misalnya instruksi buka mata (kode 20) atau tutup mata (kode 30).",
      apa: "Di RestingState, instruksi buka dan tutup mata bergantian. Di video ada <span class='mono'>video_start</span> dan <span class='mono'>video_stop</span>. Di tugas ada awal blok dan awal tiap percobaan.",
      kenapa: "Penanda ini menjadi dasar memotong sinyal per kondisi. Onset = waktu mulainya kejadian, dalam detik sejak rekaman dimulai.",
      cara: "Seperti stempel waktu pada bab video.",
      kpis: K => { const ev = K.d.files.rest.events; return [kp(ev.filter(e => e[1] === "instructed_toCloseEyes").length, "instruksi tutup mata"), kp(ev.filter(e => e[1] === "instructed_toOpenEyes").length, "instruksi buka mata")]; },
      viz(V, L, ph, K) {
        const f = K.d.files.rest, el = vcard(V, `Garis waktu RestingState · ${A.short(K.sid)}`, replay);
        vb(el).innerHTML = `<canvas></canvas>${legend([[KC.EO, "instruksi buka mata (20)"], [KC.EC, "instruksi tutup mata (30)"]])}`;
        const ch = new Chart($("canvas", el), {height: 130, x: [0, f.dur], y: [0, 1], yticks: [], xlabel: "detik", margin: {l: 14}});
        const marks = f.events.filter(e => e[1].startsWith("instructed"));
        L.tween(1200, u => { ch.frame(); const ctx = ch.ctx; ctx.fillStyle = "#E4E7E5"; ctx.fillRect(ch.X(0), ch.Y(.7), ch.X(f.dur) - ch.X(0), 22);
          marks.forEach(([t, v]) => { if (t > u * f.dur) return; const k = v.includes("Open") ? "EO" : "EC"; ch.vline(t, {color: KC[k], width: 2}); });
          ch.text(ch.X(4), ch.Y(.7) + 15, "resting_start", {px: true, align: "left", size: 11, color: C.ink2}); });
        const el2 = vcard(V, "Isi _events.tsv");
        const arti = v => v === "instructed_toOpenEyes" ? "instruksi BUKA mata (kode 20)" : v === "instructed_toCloseEyes" ? "instruksi TUTUP mata (kode 30)" : v === "resting_start" ? "rekaman istirahat dimulai" : v === "boundary" ? "batas rekaman (diabaikan)" : v === "break cnt" ? "jeda" : v === "video_start" ? "video mulai" : v === "video_stop" ? "video selesai" : v.includes("_start") ? "awal blok/percobaan tugas" : v;
        const tb = (k, n) => K.d.files[k].events.slice(0, n).map(([t, v]) => `<tr><td class="mono">${fmt(t, 2)}</td><td class="mono">${v}</td><td>${arti(v)}</td></tr>`).join("");
        vb(el2).innerHTML = `${fileSeg("rest")}<div class="tw" style="max-height:300px;overflow:auto;margin-top:8px"><table class="tbl"><thead><tr><th>onset (s)</th><th>value</th><th>arti</th></tr></thead><tbody data-tb>${tb("rest", 20)}</tbody></table></div>`;
        onSeg(el2, "f", k => $("[data-tb]", el2).innerHTML = tb(k, 20));
      }},
    {t: "Memilih kanal (ROI)", lead: "Daerah utama untuk TBR adalah <b>frontal: Fz, F3, F4</b> (EGI E11, E24, E124). Pilihan ini ditetapkan sebelum melihat hasil. Di web ini kanal bisa diganti untuk pembanding.",
      apa: "Nilai daerah (ROI, <i>Region of Interest</i>) adalah rata-rata spektrum kanal yang dipilih. Spektrum dirata-rata dulu, baru dihitung daya pitanya. Semua langkah fitur dan statistik dihitung ulang setiap kali kanal diganti.",
      kenapa: "Theta frontal dikaitkan dengan kontrol kognitif dan memori kerja (Cavanagh & Frank, 2014). Kelemahannya: kanal frontal paling dekat dengan kedipan dan otot dahi, dan hanya 3 kanal sehingga lebih rentan noise. Karena itu hasil sentral dan rata-rata semua kanal dilaporkan sebagai pembanding.",
      cara: "Seperti memilih kursi penonton: duduk di depan panggung (frontal) atau di tengah (sentral) memberi suara yang sedikit berbeda.",
      kpis: () => [kp(S.roi.length, "kanal dipilih"), kp(A.roiName().split(" ")[0], "daerah")],
      ref: "Cavanagh & Frank (2014), dikutip dari Panduan. Pemetaan EGI → 10-20 perlu dicek ke tabel resmi EGI.",
      viz(V, L, ph, K, rerender) {
        const el = vcard(V, "Klik elektroda atau pilih daerah");
        const sel = new Set(S.roi);
        vb(el).innerHTML = A.pickerHTML() + `<div class="ctrl" style="margin-top:8px"><button class="bigbtn" data-apply style="padding:9px 20px">Terapkan kanal ini</button><span class="note" data-st style="margin:0"></span></div>`;
        const st = $("[data-st]", el);
        A.bindPicker(el, sel, () => { const same = sel.size === S.roi.length && S.roi.every(c => sel.has(c)); st.textContent = same ? "Sedang dipakai di semua langkah." : "Belum diterapkan."; $("[data-apply]", el).disabled = !sel.size || same; });
        $("[data-apply]", el).onclick = () => { S.roi = S.meta.ch.filter(c => sel.has(c)); A.save(); rerender(); };
        const el2 = vcard(V, "Daerah siap pakai");
        vb(el2).innerHTML = `<div class="tw"><table class="tbl"><tr><th>Daerah</th><th>Kanal EGI</th><th>Nama 10-20</th><th>Peran di proyek</th></tr>
          <tr class="hl"><td><b>Frontal</b></td><td>E11, E24, E124</td><td>Fz, F3, F4</td><td style="text-align:left">TBR utama</td></tr>
          <tr><td>Sentral</td><td>Cz, E36, E104</td><td>Cz, C3, C4</td><td style="text-align:left">Pembanding</td></tr>
          <tr><td>Parietal</td><td>E62, E52, E92</td><td>Pz, P3, P4</td><td style="text-align:left">Pembanding</td></tr>
          <tr><td>Oksipital</td><td>E70, E75, E83</td><td>O1, Oz, O2</td><td style="text-align:left">Alfa & efek Berger</td></tr>
          <tr><td>Semua kanal</td><td>91 kanal</td><td>–</td><td style="text-align:left">Pembanding</td></tr></table></div>`;
      }}],
    poin: [["Apakah EEG bisa membaca pikiran?", "Tidak. EEG hanya mengukur pola aktivitas listrik, bukan isi pikiran."],
      ["Kenapa cuma tiga berkas padahal ada empat kondisi?", "Mata terbuka dan mata tertutup ada di satu berkas RestingState, lalu dipisah memakai penanda waktu."],
      ["Apa itu onset?", "Waktu mulainya suatu kejadian, dalam detik sejak rekaman dimulai."],
      ["Kenapa frontal, dan kenapa harus ditetapkan di awal?", "Theta frontal terkait kontrol kognitif. Kalau daerah dipilih setelah melihat hasil, kita bisa memilih yang kebetulan signifikan."]]};

  /* ======================================================================= TAHAP 2 · PREPROCESSING */
  function timeline3(cv, d, u = 1) {
    const rows = ["rest", "VID", "TASK"], {ctx, w, h} = setupCanvas(cv, 170), l = 110, r = 14, rowH = 44;
    ctx.clearRect(0, 0, w, h);
    rows.forEach((k, i) => { const f = d.files[k], y = 16 + i * rowH, X = t => l + t / f.dur * (w - l - r);
      ctx.font = UI.FONT(12, 800); ctx.fillStyle = C.ink2; ctx.textAlign = "left"; ctx.fillText(k === "rest" ? "RestingState" : k === "VID" ? "Video" : "Tugas", 6, y + 15);
      ctx.fillStyle = "#E4E7E5"; ctx.beginPath(); ctx.roundRect(X(0), y, X(f.dur) - X(0), 22, 6); ctx.fill();
      Object.entries(f.segs).forEach(([kk, ss]) => ss.forEach(([a, b]) => { const bb = a + (b - a) * u; ctx.fillStyle = KC[kk]; ctx.fillRect(X(a), y, Math.max(1, X(bb) - X(a)), 22); }));
      ctx.font = UI.FONT(10.5, 600); ctx.fillStyle = C.mut; ctx.textAlign = "right"; ctx.fillText(`${fmt(f.dur, 0)} s`, w - r, y + 35); });
  }
  const T2 = {no: 2, short: "Preprocessing", title: "Preprocessing: membersihkan sinyal", desc: "Potong, otot, filter, kanal buruk, referensi, ICA, jendela", c: "#C2410C", d: "#8A2C08", icon: A.ICON.filter, child: true, steps: [
    {t: "Potong per kondisi", lead: "Rekaman panjang dipotong menjadi empat kondisi. <b>Satu detik setelah setiap instruksi dibuang</b>.",
      apa: "Blok mata tertutup: instruksi tutup + 1 s sampai penanda berikutnya (maks. 40 s). Blok mata terbuka: instruksi buka + 1 s (maks. 20 s). Video: <span class='mono'>video_start</span> sampai <span class='mono'>video_stop</span>. Tugas: percobaan pertama blok 1 sampai kejadian terakhir sebelum jeda.",
      kenapa: "Saat baru diberi instruksi anak masih bergerak membuka atau menutup mata, jadi sinyalnya belum mewakili kondisi. Jendela 2 detik nanti dibuat di dalam satu blok, tidak melintasi sambungan.",
      cara: "Seperti menggunting rekaman: bagian pembukaan dan transisi dibuang, isinya dikumpulkan per jenis.",
      kpis: K => COND.map(k => { const ss = K.d.files[kind(k)].segs[k]; return kp(`${fmt(ss.reduce((s, [a, b]) => s + b - a, 0), 0)} s`, `${CN[k].toLowerCase()} (${ss.length} blok)`); }),
      viz(V, L, ph, K) {
        Cmp.step("2.1", V, L, K);
        const el = vcard(V, `Bagian yang dipakai · ${A.short(K.sid)}`, replay);
        vb(el).innerHTML = `<canvas></canvas>${legend(COND.map(k => [KC[k], CN[k]]))}<div class="note">Abu-abu = bagian rekaman yang tidak dipakai (pembukaan, transisi 1 s, jeda, bagian tugas lain).</div>`;
        L.tween(1200, u => timeline3($("canvas", el), K.d, u));
        const el2 = vcard(V, "Daftar blok");
        const rows = COND.flatMap(k => K.d.files[kind(k)].segs[k].map(([a, b], i) => `<tr><td><b style="color:${KC[k]}">${CN[k]}</b></td><td>${i + 1}</td><td>${fmt(a, 2)}</td><td>${fmt(b, 2)}</td><td>${fmt(b - a, 2)}</td></tr>`)).join("");
        vb(el2).innerHTML = `<div class="tw" style="max-height:280px;overflow:auto"><table class="tbl"><tr><th>Kondisi</th><th>blok</th><th>mulai (s)</th><th>selesai (s)</th><th>durasi (s)</th></tr>${rows}</table></div>`;
      }},
    {t: "Deteksi otot (65–115 Hz)", lead: "Otot dahi, rahang, dan leher yang tegang menghasilkan listrik berfrekuensi tinggi yang ikut terekam. Waktu-waktu itu dicari dan ditandai.",
      apa: "Sinyal disaring 65–115 Hz, diambil amplitudo selubungnya, lalu di-log. Untuk setiap kanal dihitung skor z robust. Pada satu saat, jika ≥ 10% kanal punya z &gt; 4 (dirata-rata 0,25 s), saat itu ditandai <b>otot</b>. Jendela 2 detik yang menyentuh tanda otot dibuang di langkah 2.7.",
      kenapa: "Noise otot bisa membuat daya beta tampak besar padahal bukan dari otak, sehingga TBR jadi salah. Di 65–115 Hz hampir semua daya berasal dari otot, bukan gelombang otak yang diteliti.",
      cara: "Seperti ada orang batuk saat merekam suara: bagian itu ditandai agar tidak ikut dinilai.",
      kpis: K => Object.entries(K.d.files).map(([k, f]) => kp(P1(f.otot_pct), `waktu otot di ${k === "rest" ? "RestingState" : k === "VID" ? "video" : "tugas"}`)),
      viz(V, L, ph, K) {
        Cmp.step("2.2", V, L, K);
        const el = vcard(V, "Porsi kanal yang \"tegang\" sepanjang waktu", fileSeg("rest"));
        vb(el).innerHTML = `<canvas></canvas>${legend([[C.orange, "porsi kanal z > 4", 1], [C.red, "batas 10%", 1], [alpha(C.red, .3), "ditandai otot"]])}`;
        const draw = k => { const f = K.d.files[k], y = f.otot_frac, t = y.map((_, i) => f.span[0] + i / 10);
          const ch = new Chart($("canvas", el), {height: 230, x: [f.span[0], f.span[1]], y: [0, Math.max(30, Math.min(100, Math.max(...y) * 1.1))], xlabel: "detik", ylabel: "% kanal", nx: 8});
          L.tween(1200, u => { ch.frame(); Object.entries(f.segs).forEach(([kk, ss]) => ss.forEach(([a, b]) => ch.vband(a, b, alpha(KC[kk], .07))));
            ch.clip(ctx => { ctx.fillStyle = alpha(C.red, .25); y.forEach((v, i) => { if (v >= 10 && i / y.length <= u) ctx.fillRect(ch.X(t[i]), ch.m.t, Math.max(1, ch.X(t[i] + .1) - ch.X(t[i])), ch.h - ch.m.t - ch.m.b); }); });
            ch.line(t, y, {color: C.orange, width: 1.2, upto: u}); ch.hline(10, {color: C.red, label: "10%"}); }, x => x); };
        draw("rest"); onSeg(el, "f", draw);
        const el2 = vcard(V, "Urutan filter: kenapa deteksi otot dilakukan sebelum band-pass");
        vb(el2).innerHTML = `<div class="warn"><div class="h">Catatan untuk dosen</div>Filter 1–40 Hz akan meredam pita 65–115 Hz, sehingga deteksi otot setelah filter tidak bermakna. Karena itu deteksi otot dijalankan pada <b>salinan</b> data yang belum difilter 1–40 Hz, lalu filter 1–40 Hz dijalankan pada data utama. Waktu otot hanya ditandai, sinyal tidak diubah.</div>`;
      }},
    {t: "Filter band-pass 1–40 Hz", lead: "Filter band-pass hanya meloloskan frekuensi <b>1–40 Hz</b>.",
      apa: "Di bawah 1 Hz ada pergeseran garis dasar (keringat, gerak kabel). Di atas 40 Hz ada otot dan listrik jala-jala 60 Hz. Filter FIR <i>zero-phase</i> (maju lalu mundur) dipakai supaya sinyal tidak bergeser waktu.",
      kenapa: "Yang dianalisis ada di 1–40 Hz, jadi gelombang otak tetap dipertahankan. Notch 60 Hz tidak perlu karena 60 Hz sudah di luar pita lolos.",
      cara: "Seperti saringan: ampas yang terlalu kasar dan terlalu halus ditahan, bagian yang dibutuhkan lewat.",
      kpis: K => { const f = K.d.files.rest.filter; return [kp(`${fmt(100 * (1 - f.gt40_after / f.gt40_before), 0)}%`, "daya > 40 Hz dibuang"), kp(`${fmt(100 * f.band_after / f.band_before, 0)}%`, "daya 1–40 Hz tetap")]; },
      viz(V, L, ph, K) {
        Cmp.step("2.3", V, L, K);
        const el2 = vcard(V, "Daya sebelum vs sesudah filter (Fz, F3, F4; 10 s)");
        vb(el2).innerHTML = "<canvas></canvas>";
        const fl = K.d.files.rest.filter, it = [["< 1 Hz", fl.lt1_before, fl.lt1_after], ["1–40 Hz", fl.band_before, fl.band_after], ["> 40 Hz", fl.gt40_before, fl.gt40_after]];
        const vals = it.flatMap(x => [x[1], x[2]]), ch = new Chart($("canvas", el2), {height: 210, x: [-.6, 2.6], y: [10 ** Math.floor(Math.log10(Math.min(...vals))), 10 ** Math.ceil(Math.log10(Math.max(...vals)))], ylog: true, noxt: true, ylabel: "µV² (skala log)"});
        L.tween(900, u => { ch.frame(); it.forEach(([l, a, b], i) => { const y0 = ch.y[0]; ch.bar(i - .17, y0 * (a / y0) ** u, 30, "#9AA39E", y0); ch.bar(i + .17, y0 * (b / y0) ** u, 30, C.blue, y0); ch.text(ch.X(i), ch.h - ch.m.b + 17, l, {px: true, size: 12}); }); });
      }},
    {t: "Kanal buruk & interpolasi", lead: "Elektroda yang lepas atau rusak dikenali dari sinyal yang terlalu datar, terlalu berisik, atau tidak mirip tetangganya, lalu diperkirakan ulang dari kanal sekitarnya (interpolasi <i>spherical spline</i>).",
      apa: "Kanal buruk bila: SD &lt; 0,5 µV (datar), atau korelasi median dengan 6 tetangga terdekat r &lt; 0,4, atau z robust dari log SD &gt; 3 dengan r &lt; 0,7. Diperiksa 90 kanal (tanpa Cz, karena Cz masih acuan = 0).",
      kenapa: "Satu kanal rusak bisa mengotori semua kanal saat referensi rata-rata dihitung. Interpolasi tidak menambah informasi baru; itu hanya perkiraan agar susunan kanal tetap lengkap.",
      cara: "Seperti satu piksel mati di foto yang diisi dari warna piksel di sekelilingnya.",
      kpis: K => Object.entries(K.d.files).map(([k, f]) => kp(f.kanal.bad.length, `kanal buruk ${k === "rest" ? "RestingState" : k === "VID" ? "video" : "tugas"}`)),
      viz(V, L, ph, K) {
        Cmp.step("2.4", V, L, K);
        const el = vcard(V, "Setiap titik = satu kanal", fileSeg("rest"));
        vb(el).innerHTML = `<div class="two"><canvas data-sc></canvas><canvas data-hd></canvas></div>${legend([[C.g, "baik"], [C.red, "buruk → diinterpolasi"]])}<div class="note">Kiri: sumbu x = z log SD (terlalu berisik di kanan), sumbu y = kemiripan dengan tetangga. Kanal di bawah garis r = 0,4 atau di kanan z = 3 dengan r &lt; 0,7 ditandai buruk.</div>`;
        const draw = k => { const sc = K.d.files[k].kanal.scatter;
          const ch = new Chart($("[data-sc]", el), {height: 280, x: [Math.min(-4, ...sc.map(x => x[1])) - .2, Math.max(5, ...sc.map(x => x[1])) + .3], y: [Math.min(0, ...sc.map(x => x[2])) - .05, 1.02], xlabel: "z (log SD)", ylabel: "r tetangga", ydec: 1, nx: 6});
          L.tween(800, u => { ch.frame(); ch.hline(.4, {color: C.red, label: "r = 0,4"}); ch.vline(3, {color: C.yellow, dash: [4, 4], label: "z = 3"}); ch.dots(sc.map(x => x[1]), sc.map(x => x[2]), {color: sc.map(x => x[4] ? C.red : C.g), r: sc.map(x => x[4] ? 5.5 : 3.6), alpha: u}); });
          ch.hover(x => { let b = null, bd = 1e9; sc.forEach(s => { const d = Math.abs(s[1] - x); if (d < bd) { bd = d; b = s; } }); return b ? `<b>${A.chLab(b[0])}</b><br>SD ${fmt(b[3], 2)} µV · z ${fmt(b[1], 2)} · r ${fmt(b[2], 3)}<br>${b[4] ? "BURUK" : "baik"}` : null; });
          const cv = $("[data-hd]", el), {ctx, w, h} = setupCanvas(cv, 280), mark = {}, labels = {};
          K.d.files[k].kanal.bad.forEach(c => { const i = S.chIdx[c]; if (i !== undefined) { mark[i] = C.red; labels[i] = c; } });
          drawHead(ctx, {cx: w / 2, cy: h / 2 + 6, R: Math.min(w, h) / 2 - 22, xy: S.meta.xy, mark, labels}); };
        draw("rest"); onSeg(el, "f", draw);
      }},
    {t: "Referensi rata-rata & resample", lead: "Setiap kanal dikurangi rata-rata semua kanal (<b>referensi rata-rata</b>), lalu sampel diturunkan dari 500 ke <b>250 per detik</b>.",
      apa: "Data mentah memakai Cz sebagai acuan sehingga Cz selalu 0. Setelah referensi rata-rata, Cz punya nilai sendiri dan bisa dianalisis. Resample dilakukan setelah filter supaya tidak terjadi aliasing.",
      kenapa: "Tegangan selalu relatif terhadap acuan. Rata-rata semua kanal adalah acuan yang netral. 250 Hz sudah cukup karena yang dianalisis maksimal 40 Hz (Nyquist baru = 125 Hz).",
      cara: "Seperti mengukur tinggi semua orang dari rata-rata kelas, bukan dari satu orang tertentu.",
      kpis: K => [kp(`${K.d.files.rest.reref.C}`, "kanal dalam rata-rata"), kp("500 → 250", "sampel per detik")],
      viz(V, L, ph, K) {
        Cmp.step("2.5", V, L, K);
        const r = K.d.files.rest.reref, el = vcard(V, `Tegangan 12 kanal pada t = ${fmt(r.t, 2)} s`, replay);
        vb(el).innerHTML = `<canvas></canvas>${legend([["#C9CFCB", "terhadap Cz (Cz = 0)"], [C.blue, "sesudah referensi rata-rata"]])}<div class="note">Semua batang bergeser sejauh μ = ${fmt(r.mu, 2)} µV, sehingga Cz kini punya nilai sendiri.</div>`;
        const ch = new Chart($("canvas", el), {height: 250, x: [-.6, r.ch.length - .4], y: extent(r.before.concat(r.after, [0]), .12), noxt: true, ylabel: "µV", ydec: 0});
        L.tween(1000, u => { ch.frame(); ch.hline(0, {color: C.mut, dash: []}); r.ch.forEach((c, i) => { ch.bar(i - .18, r.before[i], 14, "#C9CFCB", 0, 4); ch.bar(i + .18, r.before[i] + (r.after[i] - r.before[i]) * u, 14, C.blue, 0, 4); ch.text(ch.X(i), ch.h - ch.m.b + 16, c, {px: true, size: 11.5}); }); ch.hline(r.mu, {color: C.orange, dash: [4, 4], label: `μ = ${fmt(r.mu, 2)}`}); });
      }},
    {t: "ICA: buang komponen mata", lead: "ICA (<i>Independent Component Analysis</i>) memisahkan sinyal campuran menjadi <b>20 komponen</b> sumber. Komponen yang mirip gerak mata dibuang.",
      apa: "Karena HBN tidak punya kanal EOG khusus, dibuat EOG buatan dari kanal di sekitar mata: VEOG = (E8 + E25)/2 − (E126 + E127)/2, HEOG = E125 − E128. Komponen dibuang bila |r| ≥ 0,5 atau z ≥ 3, paling banyak 3 komponen. Metode: Infomax (dihitung dengan solver Picard).",
      kenapa: "Kedipan jauh lebih besar daripada gelombang otak dan frekuensinya sama-sama rendah, jadi tidak bisa dibuang dengan filter. ICA bukan kecerdasan buatan; ICA adalah metode statistik untuk memisahkan sumber sinyal.",
      cara: "Seperti memisahkan suara beberapa orang yang bicara bersamaan, lalu mematikan suara yang mengganggu.",
      kpis: K => Object.entries(K.d.files).map(([k, f]) => kp(f.ica.exclude.length, `IC dibuang ${k === "rest" ? "RestingState" : k === "VID" ? "video" : "tugas"}`)),
      viz(V, L, ph, K) {
        Cmp.step("2.6", V, L, K);
        const el = vcard(V, "Kemiripan tiap komponen dengan EOG", fileSeg("rest"));
        vb(el).innerHTML = `<canvas data-b></canvas>${legend([[C.red, "dibuang"], ["#C9CFCB", "dipertahankan"]])}`;
        const el2 = vcard(V, "Komponen paling mirip mata vs EOG buatan");
        vb(el2).innerHTML = `<canvas></canvas><div class="note" data-n></div>`;
        const draw = k => { const ic = K.d.files[k].ica;
          const ch = new Chart($("[data-b]", el), {height: 210, x: [-.6, 19.6], y: [0, 1], noxt: true, ylabel: "|r| dengan EOG", ydec: 1});
          L.tween(900, u => { ch.frame(); ch.hline(.5, {color: C.red, label: "0,5"}); ic.r.forEach((v, i) => { ch.bar(i, v * u, 16, ic.exclude.includes(i) ? C.red : "#C9CFCB", 0, 4); ch.text(ch.X(i), ch.h - ch.m.b + 15, "" + i, {px: true, size: 10.5, color: C.mut}); }); });
          const n = ic.ic.length, t = Array.from({length: n}, (_, i) => i / 125), eog = ic.eog_sig, sdE = Stat.sd(eog) || 1, sdI = Stat.sd(ic.ic) || 1, mE = Stat.mean(eog), mI = Stat.mean(ic.ic);
          const sc = Math.max(...eog.map(v => Math.abs(v - mE) / sdE), ...ic.ic.map(v => Math.abs(v - mI) / sdI)) || 1;
          const g = new Chart($("canvas", el2), {height: 200, x: [0, n / 125], y: [-2.2, 2.2], yticks: [], xlabel: `detik sejak ${fmt(ic.t0, 1)} s`, xdec: 1, margin: {l: 20}});
          L.tween(1200, u => { g.frame(); g.line(t, eog.map(v => (v - mE) / sdE / sc + 1.05), {color: "#9AA39E", width: 1.3, upto: u}); g.line(t, ic.ic.map(v => (v - mI) / sdI / sc - 1.05), {color: C.red, width: 1.5, upto: u}); g.text(26, g.Y(2.0), `${ic.eog} buatan`, {px: true, align: "left", size: 11.5, color: C.ink2}); g.text(26, g.Y(-.1), `IC${ic.top} (|r| = ${fmt(ic.r[ic.top], 2)})`, {px: true, align: "left", size: 11.5, color: C.red}); }, x => x);
          $("[data-n]", el2).textContent = `Cuplikan 5 detik di sekitar kedipan terbesar. Jika polanya naik-turun bersama, komponen itu berasal dari mata. Skala tiap garis dinormalkan.`; };
        const corr = (a, b) => { const ma = Stat.mean(a), mb = Stat.mean(b); let sab = 0, saa = 0, sbb = 0; a.forEach((v, i) => { sab += (v - ma) * (b[i] - mb); saa += (v - ma) ** 2; sbb += (b[i] - mb) ** 2; }); return Math.abs(sab / Math.sqrt(saa * sbb || 1)); };
        const f0 = ["rest", "VID", "TASK"].map(k => [k, corr(K.d.files[k].ica.ic, K.d.files[k].ica.eog_sig)]).sort((a, b) => b[1] - a[1])[0][0];
        $$(`[data-segk="f"] button`, el).forEach(b => b.classList.toggle("on", b.dataset.v === f0));
        draw(f0); onSeg(el, "f", draw);
      }},
    {t: "Jendela 2 detik & ambang", lead: "Sinyal dibagi menjadi <b>jendela 2 detik</b> yang digeser 1 detik (tumpang tindih 50%). Jendela yang terkena otot atau ayunannya melebihi ambang dibuang.",
      apa: "Ayunan jendela = <i>peak-to-peak</i> (ptp) terbesar di antara 91 kanal. Ambang per berkas T = min(200 µV, median + 5 × 1,4826 × MAD). Jumlah jendela antar-kondisi lalu disamakan: <b>N = jumlah bersih terkecil</b>, dipilih merata sepanjang sesi (bukan N pertama, supaya tidak condong ke awal sesi).",
      kenapa: "Cukup membuang bagian yang kotor saja, tidak seluruh rekaman. Jumlah jendela disamakan agar setiap kondisi dinilai dengan jumlah data yang sama. Ambang dihitung dari semua kanal sehingga tidak bergantung pada kanal ROI yang dipilih.",
      cara: "Seperti memeriksa foto satu per satu dan membuang yang buram.",
      kpis: K => [kp(K.d.N, "jendela dipakai per kondisi"), kp(`${fmt(K.d.files.rest.win.T, 0)} µV`, "ambang T RestingState")],
      viz(V, L, ph, K) {
        Cmp.step("2.7", V, L, K);
        const el = vcard(V, "Sebaran ptp jendela dan ambang T", fileSeg("rest"));
        vb(el).innerHTML = `<canvas></canvas>`;
        const draw = k => { const w = K.d.files[k].win, mx = Math.max(w.T * 1.6, 250), bw = mx / 36, cnt = new Array(36).fill(0);
          w.ptp.forEach(v => cnt[Math.min(35, Math.floor(v / bw))]++);
          const ch = new Chart($("canvas", el), {height: 220, x: [0, mx], y: [0, Math.max(...cnt) * 1.15], xlabel: "ptp jendela (µV)", ylabel: "jumlah", nx: 6});
          L.tween(900, u => { ch.frame(); cnt.forEach((c, i) => { const x = (i + .5) * bw; ch.bar(x, c * u, Math.max(2, ch.X(bw) - ch.X(0) - 2), x > w.T ? C.red : alpha(C.g, .75), 0, 3); }); ch.vline(w.T, {color: C.red, label: `T = ${fmt(w.T, 1)} µV`}); }); };
        draw("rest"); onSeg(el, "f", draw);
        vb(el).insertAdjacentHTML("beforeend", '<div class="note">Merah = jendela dengan ptp di atas T (dibuang). Batang paling kanan menampung semua ptp yang lebih besar dari batas sumbu.</div>');
        const el2 = vcard(V, "Nasib setiap jendela", replay);
        vb(el2).innerHTML = `<canvas></canvas>${legend([[C.g, "dipakai (N)"], ["#99D5CC", "bersih, tidak dipakai"], [C.orange, "terkena otot"], [C.red, "ptp > T"]])}`;
        const used = {}; COND.forEach(k => used[k] = new Set(K.d.used[k].map(t => t.toFixed(1))));
        const lists = {}; Object.values(K.d.files).forEach(f => f.win.list.forEach(([k, t, st]) => (lists[k] = lists[k] || []).push([t, st])));
        const cv = $("canvas", el2), {ctx, w, h} = setupCanvas(cv, 190), l = 108;
        L.tween(1300, u => { ctx.clearRect(0, 0, w, h); COND.forEach((k, r) => { const ws = lists[k] || [], y = 12 + r * 44, cw = (w - l - 10) / Math.max(...COND.map(kk => (lists[kk] || []).length));
          ctx.font = UI.FONT(12, 800); ctx.fillStyle = KC[k]; ctx.textAlign = "left"; ctx.fillText(CN[k], 4, y + 13); ctx.font = UI.FONT(10.5, 600); ctx.fillStyle = C.mut; ctx.fillText(`${K.d.counts[k].ok} bersih / ${K.d.counts[k].total}`, 4, y + 27);
          ws.forEach(([t, st], i) => { if (i / ws.length > u) return; ctx.fillStyle = st === "otot" ? C.orange : st === "amp" ? C.red : used[k].has(t.toFixed(1)) ? C.g : "#99D5CC"; ctx.fillRect(l + i * cw, y, Math.max(1, cw - .6), 28); }); }); }, x => x);
        const el3 = vcard(V, "Ringkasan jendela");
        vb(el3).innerHTML = `<div class="tw"><table class="tbl"><tr><th>Kondisi</th><th>total</th><th>dibuang otot</th><th>dibuang ptp &gt; T</th><th>bersih</th><th>dipakai</th></tr>${COND.map(k => { const c = K.d.counts[k]; return `<tr><td><b style="color:${KC[k]}">${CN[k]}</b></td><td>${c.total}</td><td>${c.otot}</td><td>${c.amp}</td><td>${c.ok}</td><td class="best">${K.d.N}</td></tr>`; }).join("")}</table></div>${K.d.N < A.MIN_N ? `<div class="warn" style="margin-top:10px"><div class="h">Kualitas rendah</div>Anak ini hanya punya ${K.d.N} jendela bersih per kondisi (&lt; ${A.MIN_N}). Di statistik, anak ini bisa disertakan atau dikeluarkan (uji sensitivitas).</div>` : ""}`;
      }}],
    poin: [["Apakah menyambung blok tidak merusak sinyal?", "Jendela 2 detik dibuat di dalam satu blok, tidak melintasi sambungan."],
      ["Kenapa otot dicari di 65–115 Hz?", "Di rentang itu hampir semua daya berasal dari otot, bukan gelombang otak yang diteliti."],
      ["Apa itu batas Nyquist?", "Frekuensi tertinggi yang bisa dibaca adalah setengah sampling rate, yaitu 125 Hz untuk 250 Hz."],
      ["Apa itu ptp?", "Peak-to-peak: nilai tertinggi dikurangi nilai terendah dalam satu jendela."],
      ["Kenapa N dipilih merata, bukan N pertama?", "N pertama biasanya jatuh di awal sesi. Kondisi di awal sesi bisa berbeda dengan di akhir, jadi hasilnya bias."]]};

  /* ======================================================================= TAHAP 3 · FITUR */
  function periodogram(x, fs) { // Hann periodik, detrend konstanta, satu sisi, density
    const N = x.length, m = x.reduce((a, b) => a + b, 0) / N, w = Array.from({length: N}, (_, n) => .5 - .5 * Math.cos(2 * Math.PI * n / N)), sw = w.reduce((s, v) => s + v * v, 0);
    const xw = Array.from(x, (v, n) => (v - m) * w[n]), P = [], F = [], Xs = [];
    for (let k = 0; k <= N / 2; k++) { let re = 0, im = 0; for (let n = 0; n < N; n++) { const a = 2 * Math.PI * k * n / N; re += xw[n] * Math.cos(a); im -= xw[n] * Math.sin(a); } const p = (re * re + im * im) / (fs * sw) * (k > 0 && k < N / 2 ? 2 : 1); P.push(p); F.push(k * fs / N); Xs.push([re, im]); }
    return {P, F, w, xw, sw, Xs, m};
  }
  const T3 = {no: 3, short: "Fitur", title: "Ekstraksi fitur: spektrum, daya pita, TBR", desc: "Hann & FFT, Welch, daya pita, TBR, Berger, topografi", c: "#6D28D9", d: "#4C1D95", icon: A.ICON.wave, child: true, steps: [
    {t: "Jendela Hann & FFT", lead: "FFT mengubah sinyal dari bentuk waktu menjadi daftar frekuensi beserta dayanya. Sebelumnya, setiap potongan 2 detik dikali <b>jendela Hann</b>.",
      apa: "Jendela Hann membuat ujung potongan mengecil ke nol. Resolusi frekuensi = 1 / panjang jendela = 1 / 2 s = <b>0,5 Hz</b>. Geser penggeser untuk memindahkan jendela dan lihat spektrumnya berubah.",
      kenapa: "Kita ingin tahu seberapa kuat theta, alfa, dan beta; itu tidak bisa dibaca langsung dari grafik waktu. Tanpa Hann, ujung potongan yang terputus menimbulkan frekuensi palsu (kebocoran spektrum).",
      cara: "Seperti prisma memecah cahaya putih menjadi warna-warna.",
      kpis: [kp("0,5 Hz", "resolusi frekuensi"), kp("2 s", "panjang jendela")],
      viz(V, L, ph, K) {
        const el = vcard(V, "Pilih potongan 2 detik dari sinyal bersih ROI", condSeg("EC"));
        vb(el).innerHTML = `<canvas data-a></canvas><input type="range" min="0" max="250" step="5" value="0" data-s><canvas data-b></canvas>${legend([[C.g, "potongan 2 s", 1], [C.violet, "dikali Hann", 1], [C.orange, "jendela Hann", 1]])}`;
        const el2 = vcard(V, "Spektrum potongan ini");
        vb(el2).innerHTML = `<canvas></canvas><div class="fx" style="border:0;padding:0"><div class="ex" data-f></div></div>`;
        let k = "EC";
        const draw = () => { const sg = A.snipSig(K.d, k, "clean"); if (!sg) return; const s0 = +$("[data-s]", el).value, x = sg.y.slice(s0, s0 + 250), fs = 125, pg = periodogram(x, fs);
          const a = sigChart($("[data-a]", el), [{y: sg.y, fs, color: "#9AA39E", width: 1.1}], {height: 150, under: ch => ch.vband(s0 / fs, (s0 + 250) / fs, alpha(C.g, .14)), over: ch => ch.line(Array.from(x, (_, i) => (s0 + i) / fs), Array.from(x), {color: C.g, width: 1.8})}); a.draw();
          const mx = Math.max(...x.map(Math.abs)) || 1, tt = Array.from(x, (_, i) => i / fs);
          const b = new Chart($("[data-b]", el), {height: 150, x: [0, 2], y: [-mx * 1.05, mx * 1.05], xlabel: "detik dalam potongan", ylabel: "µV", xdec: 1});
          b.frame(); b.line(tt, Array.from(x, v => v - pg.m), {color: alpha(C.g, .5), width: 1}); b.line(tt, pg.w.map(v => v * mx), {color: C.orange, width: 1.4, dash: [5, 4]}); b.line(tt, pg.xw, {color: C.violet, width: 1.8});
          const m = pg.F.map((f, i) => f >= 1 && f < 40 ? i : -1).filter(i => i >= 0), FF = m.map(i => pg.F[i]), PP = m.map(i => pg.P[i]);
          const c = new Chart($("canvas", el2), {height: 220, x: [1, 40], y: [0, Math.max(...PP) * 1.12], xlabel: "frekuensi (Hz)", ylabel: "µV²/Hz", xticks: [1, 4, 8, 13, 20, 30, 40], ydec: 1});
          L.tween(600, u => { c.frame(); Object.entries(A.BANDS).forEach(([bb, [l, h]]) => c.vband(l, h, alpha(BC[bb], .08), A.SYM[bb], BC[bb])); FF.forEach((f, i) => c.bar(f, PP[i] * u, 5, C.violet, 0, 2)); });
          const k20 = 20, X = pg.Xs[k20], X2 = X[0] ** 2 + X[1] ** 2; $("[data-f]", el2).innerHTML = `<div class="lab2">Contoh hitung · potongan ini, k = 20</div>` + [String.raw`f_{20} = \dfrac{20 \times ${fs}}{250} = ${n(pg.F[k20], 1)}\ \text{Hz}\ (\text{alfa})`, String.raw`X[20] = ${n(X[0], 2)} ${X[1] < 0 ? "-" : "+"} j\,${n(Math.abs(X[1]), 2)},\quad |X[20]|^2 = ${n(X2, 1)}`, String.raw`P[20] = \dfrac{2 \times ${n(X2, 1)}}{${fs} \times ${n(pg.sw, 1)}} = ${n(pg.P[k20], 3)}\ \mu\text{V}^2/\text{Hz}`].map(l => TX(l)).join(""); };
        draw(); $("[data-s]", el).oninput = draw; onSeg(el, "k", v => { k = v; draw(); });
      }},
    {t: "Rata-rata spektrum (Welch)", lead: "Metode Welch merata-ratakan spektrum dari banyak jendela (N jendela bersih), lalu merata-ratakan kanal ROI.",
      apa: "Spektrum satu jendela sangat naik-turun; rata-ratanya jauh lebih stabil. Hasilnya satu spektrum (PSD) untuk setiap kondisi, satuan µV²/Hz.",
      kenapa: "PSD (<i>Power Spectral Density</i>) adalah daya sinyal pada tiap frekuensi. Dengan PSD yang stabil, daya pita bisa dibandingkan antar-kondisi.",
      cara: "Seperti menimbang berkali-kali lalu mengambil rata-ratanya.",
      kpis: K => [kp(K.d.N, "jendela dirata-rata"), kp(S.roi.length, "kanal ROI")],
      viz(V, L, ph, K) {
        const el = vcard(V, "Mata tertutup: spektrum tiap jendela vs rata-rata", replay);
        vb(el).innerHTML = `<canvas></canvas>${legend([["#B9A8F0", "8 jendela pertama (tipis)", 1], [C.violet, `rata-rata ${K.d.N} jendela`, 1]])}<div class="note" data-n></div>`;
        const we = K.d.welch_ex, raw = atob(we.psd), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
        const q = new Int16Array(u8.buffer), nW = we.n, nC = 12, nf = 78, {idx, names, fallback} = A.snipChannels();
        const wins = Array.from({length: nW}, (_, w) => { const p = new Float64Array(nf); idx.forEach(c => { for (let f = 0; f < nf; f++) p[f] += 10 ** (q[(w * nC + c) * nf + f] / 4000) / idx.length; }); return p; });
        const mean = A.psdOf(K.i, 0);
        const g = psdChart($("canvas", el), [...wins.map(p => ({p, color: "#B9A8F0", width: 1})), {p: mean, color: C.violet, width: 3, lab: "rata-rata"}], {height: 260});
        $("[data-n]", el).textContent = `Garis tipis dari kanal ${names.join(", ")}${fallback ? " (pengganti, karena kanal pilihan tidak punya contoh per jendela)" : ""}. Garis tebal dari ROI pilihan: ${A.roiLab()}.`;
        L.tween(1300, g.draw, x => x);
        const el2 = vcard(V, "PSD empat kondisi (ROI)", replay);
        vb(el2).innerHTML = `<canvas></canvas>${legend(COND.map(k => [KC[k], CN[k], 1]))}`;
        const g2 = psdChart($("canvas", el2), COND.map((k, c) => ({p: A.psdOf(K.i, c), color: KC[k], width: 2.2, lab: CN[k]})), {height: 260});
        L.tween(1300, g2.draw, x => x);
      }},
    {t: "Daya pita", lead: "Daya pita adalah jumlah daya dalam satu rentang frekuensi. Daya relatif adalah bagiannya terhadap daya total 1–40 Hz.",
      apa: "Delta 1–4, theta 4–8, alfa 8–13, beta 13–30, gamma rendah 30–40 Hz. Batas bawah ikut dihitung, batas atas tidak (8,0 Hz masuk alfa). Daya = jumlah PSD × lebar bin (0,5 Hz).",
      kenapa: "Daya absolut dipengaruhi tebal tengkorak dan kontak elektroda; persentase lebih adil untuk dibandingkan. Jumlah delta sampai beta tidak 100% karena gamma rendah ikut di total tetapi tidak dianalisis.",
      cara: "Seperti diagram kue: berapa porsi theta, alfa, dan beta dari seluruh kue.",
      viz(V, L, ph, K) {
        const el = vcard(V, "Luas di bawah kurva = daya pita", condSeg("EC"));
        vb(el).innerHTML = `<canvas></canvas>`;
        const draw = k => { const c = COND.indexOf(k), p = A.psdOf(K.i, c);
          const ch = new Chart($("canvas", el), {height: 240, x: [1, 40], y: [0, Math.max(...p) * 1.08], xlabel: "frekuensi (Hz)", ylabel: "µV²/Hz", xticks: [1, 4, 8, 13, 20, 30, 40], ydec: 1});
          L.tween(1000, u => { ch.frame(); Object.entries(A.BANDS).forEach(([b, [lo, hi]]) => { const xs = [], ys = []; S.F.forEach((f, i) => { if (f >= lo && f <= hi) { xs.push(f); ys.push(p[Math.min(i, p.length - 1)] * u); } }); if (xs.length > 1) ch.area(xs, ys, alpha(BC[b], .45)); ch.text((lo + hi) / 2, 0, "", {}); ch.text(ch.X((lo + hi) / 2), ch.m.t + 12, A.SYM[b], {px: true, color: BC[b]}); });
            ch.line(S.F, Array.from(p), {color: KC[k], width: 2.2}); }); };
        draw("EC"); onSeg(el, "k", draw);
        const el2 = vcard(V, "Porsi tiap pita di empat kondisi", replay);
        vb(el2).innerHTML = `<canvas></canvas>${legend(Object.keys(A.BANDS).map(b => [BC[b], A.BN[b]]))}`;
        const F = COND.map((_, c) => A.feat(K.i, c)), cv = $("canvas", el2), {ctx, w, h} = setupCanvas(cv, 190), l = 108;
        L.tween(1000, u => { ctx.clearRect(0, 0, w, h); F.forEach((x, r) => { let acc = 0; const y = 10 + r * 44; ctx.font = UI.FONT(12, 800); ctx.fillStyle = KC[COND[r]]; ctx.textAlign = "left"; ctx.fillText(CN[COND[r]], 4, y + 18);
          Object.keys(A.BANDS).forEach(b => { const ww = (w - l - 10) * x.rel[b] / 100 * u; ctx.fillStyle = BC[b]; ctx.fillRect(l + acc, y, ww, 28); if (ww > 34) { ctx.fillStyle = "#fff"; ctx.font = UI.FONT(11, 800); ctx.textAlign = "center"; ctx.fillText(fmt(x.rel[b], 0) + "%", l + acc + ww / 2, y + 18); } acc += ww; }); }); });
        const el3 = vcard(V, "Tabel daya pita (ROI)");
        vb(el3).innerHTML = `<div class="tw"><table class="tbl"><tr><th>Pita</th>${COND.map(k => `<th style="color:${KC[k]}">${CS[k]}</th>`).join("")}</tr>${Object.keys(A.BANDS).map(b => `<tr><td><b>${A.SYM[b]} ${A.BN[b]}</b> absolut (µV²)</td>${F.map(x => `<td>${fmt(x.abs[b], 3)}</td>`).join("")}</tr>`).join("")}${Object.keys(A.BANDS).slice(0, 4).map(b => `<tr><td>${A.SYM[b]} ${A.BN[b]} relatif (%)</td>${F.map(x => `<td>${fmt(x.rel[b], 1)}</td>`).join("")}</tr>`).join("")}<tr class="hl"><td><b>Total 1–40 Hz (µV²)</b></td>${F.map(x => `<td>${fmt(x.tot, 2)}</td>`).join("")}</tr></table></div>`;
      }},
    {t: "Rasio theta/beta (TBR)", lead: "<b>TBR = daya theta ÷ daya beta</b> di daerah yang dipilih. Satuannya sama (µV² ÷ µV²), jadi TBR tidak punya satuan.",
      apa: "TBR tinggi berarti theta (gelombang lambat) lebih dominan; TBR rendah berarti beta (gelombang cepat) lebih dominan. Batang theta dan beta menunjukkan apakah perubahan TBR terjadi karena theta, beta, atau keduanya.",
      kenapa: "Satu angka untuk melihat keseimbangan lambat-cepat. Tetapi TBR tidak bisa dipakai sebagai diagnosis (Arns dkk., 2013). Kemiringan spektrum 1/f juga ikut mengubah TBR walaupun osilasinya sama, jadi daya relatif tetap dilaporkan.",
      cara: "Seperti perbandingan santai terhadap siaga.",
      kpis: K => COND.map((k, c) => kp(fmt(A.feat(K.i, c).TBR, 2), `TBR ${CN[k].toLowerCase()}`)),
      ref: "Arns, Conners & Kraemer (2013): TBR tidak layak sebagai alat diagnosis ADHD. Donoghue dkk. (2020): pengaruh kemiringan 1/f.",
      viz(V, L, ph, K) {
        const el = vcard(V, `Theta, beta, dan TBR · ${A.short(K.sid)} · ${A.roiName()}`, replay);
        vb(el).innerHTML = `<div class="three"><canvas data-t></canvas><canvas data-b></canvas><canvas data-r></canvas></div>`;
        const F = COND.map((_, c) => A.feat(K.i, c));
        const mk = (sel, title, vals, col, dec) => { const ch = new Chart($(sel, el), {height: 220, x: [-.6, 3.6], y: [0, Math.max(...vals) * 1.25], noxt: true, ylabel: title, ydec: dec, margin: {l: 46}});
          return u => { ch.frame(); vals.forEach((v, c) => { ch.bar(c, v * u, 30, typeof col === "string" ? col : col[c], 0, 6); ch.text(ch.X(c), ch.Y(v * u) - 6, fmt(v, 2), {px: true, size: 11}); ch.text(ch.X(c), ch.h - ch.m.b + 16, CS[COND[c]], {px: true, size: 11, color: KC[COND[c]]}); }); }; };
        const d1 = mk("[data-t]", "theta (µV²)", F.map(x => x.abs.theta), BC.theta, 1), d2 = mk("[data-b]", "beta (µV²)", F.map(x => x.abs.beta), BC.beta, 1), d3 = mk("[data-r]", "TBR", F.map(x => x.TBR), COND.map(k => KC[k]), 1);
        L.tween(1000, u => { d1(u); d2(u); d3(u); });
        const el2 = vcard(V, "TBR seluruh 27 anak (ROI yang sama)");
        vb(el2).innerHTML = `<canvas></canvas><div class="note">Garis tipis = satu anak; titik merah = anak yang sedang dibuka. Uji perbedaannya ada di Tahap 4.</div>`;
        const rows = A.matrix("TBR", S.roi, true), ch = new Chart($("canvas", el2), {height: 240, x: [-.4, 3.4], y: [0, Math.max(...rows.flatMap(r => r.v)) * 1.08], noxt: true, ylabel: "TBR", ydec: 1});
        ch.frame(); rows.forEach(r => ch.line([0, 1, 2, 3], r.v, {color: r.sid === K.sid ? C.red : "#9AA39E", width: r.sid === K.sid ? 2.5 : 1, alpha: r.sid === K.sid ? 1 : .45}));
        const me = rows.find(r => r.sid === K.sid); if (me) ch.dots([0, 1, 2, 3], me.v, {color: C.red, r: 5});
        COND.forEach((k, c) => ch.text(ch.X(c), ch.h - ch.m.b + 16, CN[k], {px: true, size: 12, color: KC[k]}));
      }},
    {t: "Alfa & efek Berger", lead: "Efek Berger: alfa di belakang kepala (O1, Oz, O2) besar saat mata tertutup dan turun saat mata dibuka. Efek ini dipakai sebagai <b>uji kewajaran</b> data.",
      apa: "AR = (α tutup − α buka) / α tutup × 100%, di daerah oksipital (selalu, apa pun kanal ROI yang dipilih). Dianggap muncul bila AR &gt; 20% (ambang pilihan tim). Puncak alfa = frekuensi dengan sisa terbesar di 7–13 Hz setelah tren 1/f (regresi log–log) dikurangi.",
      kenapa: "Oksipital adalah daerah penglihatan, tempat ritme alfa paling kuat. Jika efek Berger muncul, rekaman dan pemotongan kondisi masuk akal.",
      cara: "Bagian penglihatan \"beristirahat berirama\" saat mata tertutup, lalu sibuk saat mata terbuka.",
      kpis: K => { const n = S.meta.sids.filter((_, i) => A.berger(i).ar > 20).length; return [kp(P1(A.berger(K.i).ar), "AR anak ini"), kp(`${n}/27`, "anak lolos AR > 20%")]; },
      viz(V, L, ph, K) {
        const el = vcard(V, `Spektrum oksipital · ${A.short(K.sid)}`, replay);
        vb(el).innerHTML = `<canvas></canvas>${legend([[KC.EC, "mata tertutup", 1], [KC.EO, "mata terbuka", 1]])}`;
        const pe = A.psdOf(K.i, 0, A.OCC), po = A.psdOf(K.i, 1, A.OCC), pk = A.alphaPeak(pe).f;
        const g = psdChart($("canvas", el), [{p: pe, color: KC.EC, width: 2.5, lab: "tutup"}, {p: po, color: KC.EO, width: 2.5, lab: "buka"}], {height: 250, bands: false, under: ch => ch.vband(8, 13, alpha(C.aqua, .12), "alfa 8–13 Hz", C.aqua), over: ch => ch.vline(pk, {color: C.ink, dash: [4, 4], label: `puncak ${fmt(pk, 1)} Hz`, dy: 16})});
        L.tween(1200, g.draw, x => x);
        const el2 = vcard(V, "Penurunan alfa oksipital (AR) di 27 anak");
        vb(el2).innerHTML = `<canvas></canvas>`;
        const it = S.meta.sids.map((sid, i) => ({sid, v: A.berger(i).ar})).sort((a, b) => b.v - a.v);
        const ch = new Chart($("canvas", el2), {height: 220, x: [-.6, it.length - .4], y: [Math.min(0, ...it.map(x => x.v)) - 5, 100], noxt: true, ylabel: "AR (%)"});
        L.tween(900, u => { ch.frame(); ch.hline(20, {color: C.red, label: "20%"}); it.forEach((x, i) => ch.bar(i, x.v * u, Math.max(4, (ch.X(1) - ch.X(0)) * .7), x.sid === K.sid ? C.ink : x.v > 20 ? C.aqua : C.red, 0, 3)); });
        ch.hover(x => { const i = Math.round(x); return it[i] ? `<b>${A.short(it[i].sid)}</b><br>AR = ${fmt(it[i].v, 1)}%` : null; });
      }},
    {t: "Peta topografi", lead: "Peta topografi menggambar nilai fitur sesuai posisi elektroda di kepala. <b>Klik elektroda</b> untuk menambah atau melepasnya dari ROI.",
      apa: "Setiap titik = satu kanal; warna di antaranya diisi dari kanal terdekat. Keempat peta memakai skala warna yang sama sehingga bisa dibandingkan.",
      kenapa: "Agar terlihat daerah mana yang nilainya tinggi atau rendah. Peta alfa relatif dipakai melihat bagian belakang kepala, peta TBR untuk bagian depan. Warna tidak berarti ada masalah; hanya besar-kecilnya nilai.",
      cara: "Seperti peta cuaca, tetapi untuk kepala.",
      viz(V, L, ph, K, rerender) {
        const box = document.createElement("div"); V.appendChild(box);
        let meas = "TBR", who = "anak";
        const draw = () => { box.innerHTML = ""; const f = A.MEAS[meas].f, vals = c => S.meta.ch.map(ch => who === "anak" ? f(A.feat(K.i, c, [ch])) : Stat.median(S.meta.sids.map((_, i) => f(A.feat(i, c, [ch])))));
          const el = headGrid(box, COND.map((k, c) => ({title: CN[k], color: KC[k], vals: vals(c)})), {title: "Peta kepala empat kondisi", extra: seg("m", [["TBR", "TBR"], ["alpha_rel", "Alfa %"], ["theta_rel", "Theta %"], ["beta_rel", "Beta %"]], meas) + seg("w", [["anak", A.short(K.sid)], ["median", "Median 27 anak"]], who), dec: A.MEAS[meas].dec,
            note: `Titik hijau besar = kanal ROI (${A.roiLab()}). Klik elektroda untuk mengubah ROI; semua langkah lain ikut berubah.`, onClick: c => { const s = new Set(S.roi); if (s.has(c)) { if (s.size > 1) s.delete(c); } else s.add(c); S.roi = S.meta.ch.filter(x => s.has(x)); A.save(); rerender(); }});
          onSeg(el, "m", v => { meas = v; draw(); }); onSeg(el, "w", v => { who = v; draw(); }); };
        draw();
      }}],
    poin: [["Kenapa resolusinya 0,5 Hz?", "Karena resolusi = 1 dibagi panjang jendela, 1 / 2 detik = 0,5 Hz."],
      ["Apa itu PSD?", "Power Spectral Density: daya sinyal pada tiap frekuensi, satuannya µV²/Hz."],
      ["Kenapa jumlah delta sampai beta tidak 100%?", "Karena 30–40 Hz (gamma rendah) ikut di daya total tetapi tidak dianalisis."],
      ["Apakah TBR tinggi berarti anak punya gangguan perhatian?", "Tidak. Proyek ini tidak mendiagnosis; TBR hanya dibandingkan antar-kondisi pada anak yang sama."],
      ["Kenapa efek Berger diukur di oksipital?", "Karena oksipital adalah daerah penglihatan, tempat ritme alfa paling kuat."]]};

  /* ======================================================================= TAHAP 4 · STATISTIK */
  const T4 = {no: 4, short: "Statistik", title: "Uji statistik 27 anak", desc: "Matriks, normalitas, Friedman, Wilcoxon, kesimpulan", c: "#1D4E89", d: "#0B2F4A", icon: A.ICON.chart, child: false, steps: [
    {t: "Matriks 27 × 4 & deskriptif", lead: "Uji statistik butuh tabel <b>satu baris per anak</b> dan <b>satu kolom per kondisi</b>. Setiap sel = satu nilai fitur (misalnya TBR frontal) untuk satu anak di satu kondisi.",
      apa: "Median adalah nilai tengah. IQR (Q3 − Q1) adalah lebar 50% data di tengah. Setiap kondisi diringkas dengan median sebagai pusat dan IQR sebagai sebaran.",
      kenapa: "Data EEG sering miring dan punya nilai ekstrem; median dan IQR tidak mudah terpengaruh. Rata-rata dan simpangan baku mudah tertarik oleh nilai ekstrem.",
      cara: "Gaji lima orang: satu orang sangat kaya menaikkan rata-rata, tetapi median hampir tidak berubah.",
      viz(V, L, ph, K, rerender) {
        statCtrl(V, rerender);
        const R = A.matrix().map(r => ({...r, low: A.lowQ(r.i)})), dec = mDec();
        const el = vcard(V, `Sebaran ${A.MEAS[S.measure].lab} · ${A.roiName()}`, replay);
        vb(el).innerHTML = `<canvas></canvas><div class="note">Kotak = Q1–Q3, garis tebal = median, garis tipis = satu anak di empat kondisi${S.inclLow ? ", merah = kualitas rendah" : ""}.</div>`;
        const b = boxPlot($("canvas", el), R, {dec, ylabel: A.MEAS[S.measure].lab}); L.tween(900, b.draw);
        const el2 = vcard(V, "Matriks data (siap untuk uji)", `<button class="btn sm" data-dl>⬇ CSV</button>`);
        const ft = (lab, fn) => `<tr class="hl"><td><b>${lab}</b></td>${COND.map((_, c) => `<td><b>${fn(R.map(r => r.v[c]))}</b></td>`).join("")}</tr>`;
        vb(el2).innerHTML = `<div class="tw" style="max-height:360px;overflow:auto"><table class="tbl"><tr><th>No</th><th>Anak</th>${COND.map(k => `<th style="color:${KC[k]}">${CN[k]}</th>`).join("")}</tr>${R.map((r, j) => `<tr class="${r.low ? "dim" : ""}"><td>${j + 1}</td><td><b>${A.short(r.sid)}</b>${r.low ? " ⚠" : ""}</td>${r.v.map(v => `<td>${fmt(v, dec)}</td>`).join("")}</tr>`).join("").replace(/<tr class="(dim)?"><td>(\d+)<\/td><td>/g, (m, d, n) => `<tr class="${d || ""}"><td style="text-align:left">${n}</td><td style="text-align:left">`)}
          ${ft("Median", v => fmt(Stat.median(v), dec))}${ft("Q1", v => fmt(Stat.quantile(v, .25), dec))}${ft("Q3", v => fmt(Stat.quantile(v, .75), dec))}${ft("IQR", v => fmt(Stat.quantile(v, .75) - Stat.quantile(v, .25), dec))}${ft("Min – maks", v => `${fmt(Math.min(...v), dec)} – ${fmt(Math.max(...v), dec)}`)}</table></div>`;
        $("[data-dl]", el2).onclick = () => A.download(`matriks_${S.measure}_${A.roiName().split(" ")[0]}.csv`, A.csvWide());
      }},
    {t: "Uji normalitas (Shapiro–Wilk)", lead: "Shapiro–Wilk menguji apakah sebaran data berbentuk normal. <b>p &lt; 0,05 berarti tidak normal.</b>",
      apa: "Diuji per kondisi (n anak per kolom). Jika ada satu kondisi saja yang tidak normal, dipakai uji non-parametrik (Friedman dan Wilcoxon) yang tidak butuh asumsi normal.",
      kenapa: "Hasilnya menentukan jenis uji berikutnya. Data EEG tidak dianggap pasti normal.",
      cara: "Seperti mengecek apakah histogram berbentuk lonceng. Di grafik Q-Q, titik yang lurus di garis berarti mendekati normal.",
      viz(V, L, ph, K, rerender) {
        statCtrl(V, rerender);
        const R = A.matrix(), res = COND.map((_, c) => Stat.shapiro(R.map(r => r.v[c]))), anyNon = res.some(r => r.p < .05);
        const el = vcard(V, "Hasil Shapiro–Wilk per kondisi");
        vb(el).innerHTML = `<div class="tw"><table class="tbl"><tr><th>Kondisi</th><th>n</th><th>W</th><th>p</th><th>Kesimpulan</th></tr>${COND.map((k, c) => `<tr><td><b style="color:${KC[k]}">${CN[k]}</b></td><td>${R.length}</td><td>${fmt(res[c].W, 3)}</td><td class="${res[c].p < .05 ? "bad" : "best"}">${fmtP(res[c].p)}</td><td>${res[c].p < .05 ? "tidak normal" : "normal"}</td></tr>`).join("")}</table></div>
          <div class="${anyNon ? "warn" : "ok"}" style="margin-top:10px"><div class="h">Keputusan</div>${anyNon ? "Minimal satu kondisi tidak normal, jadi dipakai uji non-parametrik: Friedman, lalu Wilcoxon berpasangan." : "Semua kondisi normal. Uji non-parametrik tetap boleh dan tetap dipakai agar konsisten dengan ukuran lain."}</div>`;
        const el2 = vcard(V, "Grafik Q-Q (kuantil normal vs data)");
        vb(el2).innerHTML = `<div class="four">${COND.map(k => `<canvas data-k="${k}"></canvas>`).join("")}</div>`;
        COND.forEach((k, c) => { const v = R.map(r => r.v[c]).sort((a, b) => a - b), n = v.length, m = Stat.mean(v), s = Stat.sd(v), th = v.map((_, i) => Stat.qnorm((i + 1 - .375) / (n + .25))), z = v.map(x => (x - m) / s);
          const ch = new Chart($(`[data-k="${k}"]`, el2), {height: 190, x: [-2.6, 2.6], y: extent(z.concat([-2.6, 2.6])), xlabel: CN[k], ydec: 0, nx: 4, margin: {l: 30, b: 34}});
          L.tween(700, u => { ch.frame(); ch.line([-3, 3], [-3, 3], {color: C.mut, width: 1, dash: [4, 4]}); ch.dots(th, z, {color: KC[k], r: 3.5, alpha: u}); }); });
      }},
    {t: "Uji Friedman & Kendall W", lead: "Friedman membandingkan <b>empat kondisi</b> pada anak yang sama memakai <b>peringkat</b>. Kendall's W menunjukkan besar kesepakatan peringkat (0–1).",
      apa: "Setiap anak memberi peringkat 1 sampai 4 pada keempat kondisinya, lalu jumlah peringkat tiap kondisi dihitung. Jika satu kondisi selalu mendapat peringkat tinggi, χ² membesar dan p mengecil.",
      kenapa: "Datanya berpasangan, ada empat kondisi, dan tidak harus normal. p &lt; 0,05 berarti minimal ada satu kondisi yang berbeda; kondisi mana yang berbeda dicari dengan Wilcoxon.",
      cara: "Tiap anak memberi juara 1 sampai 4 pada kondisinya; kalau urutannya selalu mirip, berarti kondisinya memang berbeda.",
      phases: ["Beri peringkat 1–4 per anak", "Jumlahkan peringkat per kondisi", "Hitung χ² dan p", "Hitung Kendall W"],
      viz(V, L, ph, K, rerender) {
        statCtrl(V, rerender);
        const R = A.matrix(), F = Stat.friedman(R.map(r => r.v)), sig = F.p < .05;
        const el = vcard(V, "Peringkat setiap anak (1 = terendah, 4 = tertinggi)", replay);
        const rc = r => ["#E8EDF9", "#BFD0F2", "#7FA2E4", "#2A5FC4"][Math.round(r) - 1] || "#ddd";
        vb(el).innerHTML = `<div class="tw" style="max-height:330px;overflow:auto"><table class="tbl"><tr><th>Anak</th>${COND.map(k => `<th style="color:${KC[k]}">${CS[k]}</th>`).join("")}</tr>${R.map((r, j) => `<tr data-r="${j}" style="opacity:.15"><td><b>${A.short(r.sid)}</b></td>${F.ranks[j].map(v => `<td><span class="pill" style="background:${rc(v)};color:${v > 2.5 ? "#fff" : C.ink}">${fmt(v, v % 1 ? 1 : 0)}</span></td>`).join("")}</tr>`).join("")}</table></div>`;
        const el2 = vcard(V, "Jumlah peringkat per kondisi");
        vb(el2).innerHTML = `<canvas></canvas><div class="${sig ? "ok" : "warn"}" style="margin-top:10px"><div class="h">χ²(3) = ${fmt(F.chi2, 2)}, p = ${fmtP(F.p)}, W = ${fmt(F.W, 3)}</div>${sig ? "Signifikan pada α = 0,05: minimal satu kondisi berbeda. Lanjut ke Wilcoxon berpasangan." : "Tidak signifikan pada α = 0,05. Belum cukup bukti bahwa kondisi berbeda. Wilcoxon tetap ditampilkan sebagai eksplorasi."} Kendall W ${F.W < .1 ? "sangat kecil" : F.W < .3 ? "kecil" : F.W < .5 ? "sedang" : "besar"}.</div>`;
        const ch = new Chart($("canvas", el2), {height: 220, x: [-.6, 3.6], y: [0, Math.max(...F.R) * 1.2], noxt: true, ylabel: "jumlah peringkat", ydec: 0});
        const exp = F.n * 2.5;
        (async () => { ph(0); const rows = $$("tr[data-r]", el); for (let j = 0; j < rows.length; j++) { rows[j].style.transition = "opacity .25s"; rows[j].style.opacity = 1; if (!await L.sleep(rows.length > 20 ? 45 : 90)) return; }
          ph(1); if (!await L.tween(900, u => { ch.frame(); ch.hline(exp, {color: C.mut}); ch.text(ch.m.l + 4, ch.Y(exp) - 5, `harapan bila semua sama = ${fmt(exp, 1)}`, {px: true, align: "left", size: 11, color: C.mut}); F.R.forEach((v, c) => { ch.bar(c, v * u, 44, KC[COND[c]], 0, 8); ch.text(ch.X(c), ch.Y(v * u) - 7, fmt(v * u, 1), {px: true, size: 12}); ch.text(ch.X(c), ch.h - ch.m.b + 17, CN[COND[c]], {px: true, size: 12, color: KC[COND[c]]}); }); })) return;
          ph(2); await L.sleep(500); ph(3); })();
      }},
    {t: "Wilcoxon berpasangan & Bonferroni", lead: "Wilcoxon <i>signed-rank</i> membandingkan <b>dua kondisi</b> pada anak yang sama memakai peringkat selisihnya. Dari empat kondisi ada <b>6 pasangan</b>.",
      apa: "Selisih d = kondisi kedua − kondisi pertama. T = min(T⁺, T⁻). Z positif berarti kondisi kedua lebih besar. p eksak dipakai bila n ≤ 50 tanpa nilai kembar (sama dengan SciPy). Koreksi Bonferroni: p_bonf = min(1; 6 × p), batas α = 0,05/6 = 0,0083. Ukuran efek r = |Z| / √N.",
      kenapa: "Makin banyak uji, makin besar peluang menemukan \"beda\" hanya karena kebetulan, jadi batasnya diketatkan. p menjawab apakah perbedaan mungkin kebetulan; r menjawab seberapa besar perbedaannya (0,1 kecil · 0,3 sedang · 0,5 besar).",
      cara: "Seperti membandingkan nilai sebelum dan sesudah tiap siswa, lalu melihat arah dan besar selisihnya.",
      viz(V, L, ph, K, rerender) {
        statCtrl(V, rerender);
        const R = A.matrix(), P = allPairs(R), F = Stat.friedman(R.map(r => r.v)), dec = mDec();
        const el = vcard(V, "Enam pasangan kondisi");
        vb(el).innerHTML = `${F.p >= .05 ? `<div class="warn" style="margin-bottom:10px"><div class="h">Hanya eksplorasi</div>Friedman tidak signifikan (p = ${fmtP(F.p)}), jadi menurut aturan Panduan langkah ini tidak wajib. Tabel tetap ditampilkan untuk melihat arah dan besar efek.</div>` : ""}
          <div class="tw"><table class="tbl"><tr><th>Pasangan (pertama → kedua)</th><th>median selisih</th><th>T</th><th>Z</th><th>p</th><th>p Bonferroni</th><th>r</th><th></th></tr>${P.map(p => `<tr><td><b style="color:${KC[COND[p.a]]}">${CS[COND[p.a]]}</b> → <b style="color:${KC[COND[p.b]]}">${CS[COND[p.b]]}</b></td><td>${p.medDiff >= 0 ? "+" : ""}${fmt(p.medDiff, dec)}</td><td>${fmt(p.T, 1)}</td><td>${p.z >= 0 ? "+" : ""}${fmt(p.z, 3)}</td><td>${fmtP(p.p)}</td><td class="${p.pb < .05 ? "best" : ""}">${fmtP(p.pb)}</td><td>${fmt(p.r, 3)}</td><td>${p.pb < .05 ? '<span class="pill" style="background:#E3F4F1;color:#134E4A">bermakna</span>' : '<span class="pill" style="background:#F2F4F3;color:#7A7F7C">tidak</span>'}</td></tr>`).join("")}</table></div>
          <div class="note">Metode p: ${[...new Set(P.map(p => p.method))].join(" / ")}. N untuk r = ${R.length} anak. Tanda Z mengikuti d = kedua − pertama.</div>`;
        const el2 = vcard(V, "Besar efek r tiap pasangan", replay);
        vb(el2).innerHTML = `<canvas></canvas>${legend([[C.g, "lolos Bonferroni"], ["#9DB8E8", "tidak lolos"]])}`;
        const ch = new Chart($("canvas", el2), {height: 230, x: [-.6, 5.6], y: [0, Math.max(.6, ...P.map(p => p.r)) * 1.1], noxt: true, ylabel: "r = |Z|/√N", ydec: 1, margin: {b: 40}});
        L.tween(900, u => { ch.frame(); [[.1, "kecil"], [.3, "sedang"], [.5, "besar"]].forEach(([v, l]) => ch.hline(v, {color: "#C9CFCB", label: l, lc: C.mut})); P.forEach((p, i) => { ch.bar(i, p.r * u, 40, p.pb < .05 ? C.g : "#9DB8E8", 0, 6); ch.text(ch.X(i), ch.Y(p.r * u) - 6, fmt(p.r, 2), {px: true, size: 11.5}); ch.text(ch.X(i), ch.h - ch.m.b + 15, CS[COND[p.a]], {px: true, size: 11, color: KC[COND[p.a]]}); ch.text(ch.X(i), ch.h - ch.m.b + 28, "vs " + CS[COND[p.b]], {px: true, size: 11, color: KC[COND[p.b]]}); }); });
      }},
    {t: "Kesimpulan & sensitivitas", lead: "Hasil statistik diterjemahkan menjadi jawaban rumusan masalah, lalu dicek apakah kesimpulannya berubah bila daerah, ukuran, atau anak yang disertakan diganti.",
      apa: "Kalimat yang aman: \"tidak ditemukan perbedaan yang signifikan\". Kalimat yang tidak aman: \"tidak berbeda\", karena itu klaim bahwa tidak ada efek. Dengan 27 anak, uji hanya bisa mendeteksi efek yang cukup besar.",
      kenapa: "Angka saja belum menjawab pertanyaan penelitian. Uji sensitivitas menunjukkan apakah satu anak atau satu pilihan kanal yang menentukan kesimpulan.",
      cara: "Seperti dokter menjelaskan arti hasil laboratorium dengan bahasa biasa.",
      viz(V, L, ph, K, rerender) {
        statCtrl(V, rerender);
        const R = A.matrix(), F = Stat.friedman(R.map(r => r.v)), P = allPairs(R), dec = mDec(), meas = A.MEAS[S.measure];
        const med = COND.map((_, c) => Stat.median(R.map(r => r.v[c]))), hi = med.indexOf(Math.max(...med)), lo = med.indexOf(Math.min(...med));
        const sigP = P.filter(p => p.pb < .05), best = [...P].sort((a, b) => b.r - a.r)[0];
        const nB = S.meta.sids.filter((_, i) => A.berger(i).ar > 20).length;
        const el = vcard(V, `Kesimpulan · ${meas.lab} · ${A.roiName()}`);
        vb(el).innerHTML = `<div class="${F.p < .05 ? "ok" : "warn"}"><div class="h">${F.p < .05 ? "Ada perbedaan antar-kondisi" : "Tidak ditemukan perbedaan yang signifikan"}</div>Friedman χ²(3) = ${fmt(F.chi2, 2)}, p = ${fmtP(F.p)}, Kendall W = ${fmt(F.W, 3)}, n = ${R.length} anak.</div>
          <ul style="margin:12px 0 0;padding-left:18px;font-size:14px;color:${C.ink2};line-height:1.6">
            <li>Median tertinggi saat <b style="color:${KC[COND[hi]]}">${CN[COND[hi]].toLowerCase()}</b> (${fmt(med[hi], dec)}), terendah saat <b style="color:${KC[COND[lo]]}">${CN[COND[lo]].toLowerCase()}</b> (${fmt(med[lo], dec)}).</li>
            <li>${sigP.length ? `Pasangan yang lolos Bonferroni: ${sigP.map(p => `${CS[COND[p.a]]}–${CS[COND[p.b]]} (p_bonf = ${fmtP(p.pb)}, r = ${fmt(p.r, 2)})`).join("; ")}.` : "Tidak ada pasangan Wilcoxon yang lolos Bonferroni (α = 0,0083)."}</li>
            <li>Efek terbesar: ${CS[COND[best.a]]}–${CS[COND[best.b]]}, r = ${fmt(best.r, 2)} (${best.r < .1 ? "sangat kecil" : best.r < .3 ? "kecil" : best.r < .5 ? "sedang" : "besar"})${best.pb >= .05 ? ", tetapi belum bisa dianggap temuan karena p belum signifikan" : ""}.</li>
            <li>Uji kewajaran: efek Berger muncul pada ${nB} dari 27 anak.</li></ul>`;
        const rois = Object.keys(A.PRESET), meases = ["TBR", "theta_rel", "beta_rel", "alpha_rel"];
        if (!rois.some(n => n === A.roiName())) rois.push("__cur");
        const el2 = vcard(V, "Sensitivitas: p Friedman untuk daerah × ukuran");
        vb(el2).innerHTML = `<div class="tw"><table class="tbl"><tr><th>Daerah</th>${meases.map(m => `<th>${A.MEAS[m].lab}</th>`).join("")}</tr>${rois.map(rn => { const roi = rn === "__cur" ? S.roi : (A.PRESET[rn] || S.meta.ch); return `<tr class="${rn === A.roiName() || rn === "__cur" ? "hl" : ""}"><td><b>${rn === "__cur" ? "ROI pilihan" : rn}</b></td>${meases.map(m => { const f = Stat.friedman(A.matrix(m, roi).map(r => r.v)); return `<td class="${f.p < .05 / 15 ? "best" : ""}" style="${f.p < .05 ? "font-weight:800" : ""}">${fmtP(f.p)}${f.p < .05 / 15 ? " **" : f.p < .05 ? " *" : ""}</td>`; }).join("")}</tr>`; }).join("")}</table></div>
          <div class="note">* p &lt; 0,05 · ** lolos Bonferroni untuk 15 uji (5 daerah × 3 ukuran selain TBR utama, α = 0,05/15 = 0,0033). Sertakan/keluarkan anak kualitas rendah memakai tombol di atas.</div>`;
        const el3 = vcard(V, "Dengan vs tanpa anak kualitas rendah");
        const fa = Stat.friedman(A.matrix(S.measure, S.roi, true).map(r => r.v)), fb = Stat.friedman(A.matrix(S.measure, S.roi, false).map(r => r.v));
        vb(el3).innerHTML = `<div class="two"><div class="info"><b>Semua anak (n = ${fa.n})</b><br>χ²(3) = ${fmt(fa.chi2, 2)}, p = ${fmtP(fa.p)}, W = ${fmt(fa.W, 3)}</div><div class="info"><b>Tanpa kualitas rendah (n = ${fb.n})</b><br>χ²(3) = ${fmt(fb.chi2, 2)}, p = ${fmtP(fb.p)}, W = ${fmt(fb.W, 3)}</div></div><div class="note">${(fa.p < .05) === (fb.p < .05) ? "Kesimpulan tidak berubah karena anak kualitas rendah." : "Kesimpulan BERUBAH bila anak kualitas rendah dikeluarkan; laporkan keduanya."}</div>`;
        const el4 = vcard(V, "Keterbatasan yang perlu ditulis");
        vb(el4).innerHTML = `<ul style="margin:0;padding-left:18px;font-size:14px;color:${C.ink2};line-height:1.6"><li>27 anak hanya cukup untuk mendeteksi efek yang cukup besar.</li><li>Kanal frontal dekat dengan kedipan dan otot dahi; ICA hanya membuang komponen mata.</li><li>TBR ikut dipengaruhi kemiringan spektrum 1/f, jadi daya relatif tetap dilaporkan.</li><li>Ambang Berger 20% adalah pilihan tim, bukan angka dari sumber.</li><li>Pemetaan EGI → 10-20 (E11 = Fz, E24 = F3, E124 = F4) perlu dicek ke tabel resmi EGI.</li></ul>`;
      }}],
    poin: [["Kenapa tidak rata-rata dan simpangan baku?", "Keduanya mudah tertarik oleh nilai ekstrem, apalagi bila data tidak normal."],
      ["Apakah Friedman memberi tahu kondisi mana yang berbeda?", "Tidak. Itu dicari dengan uji Wilcoxon berpasangan."],
      ["Kenapa enam pasangan?", "Dari empat kondisi bisa dibuat 4 × 3 / 2 = 6 pasangan."],
      ["Apa beda p dan r?", "p menjawab apakah perbedaannya mungkin kebetulan; r menjawab seberapa besar perbedaannya."],
      ["Apa arti p = 0,08?", "Kalau sebenarnya tidak ada perbedaan, peluang mendapat data seekstrem ini sekitar 8%. Itu belum cukup kuat untuk menyatakan ada perbedaan."]]};

  /* ======================================================================= RUMUS (KaTeX) */
  const TX = (s, disp = true) => { try { return katex.renderToString(s, {displayMode: disp, throwOnError: false, strict: false}); } catch (e) { return `<code>${s}</code>`; } };
  const n = (x, d = 2) => fmt(x, d).replace(/,/g, "{,}");
  const pn = p => fmtP(p).replace(/,/g, "{,}").replace(/e([-+]\d+)/, "\\times 10^{$1}");
  const R = String.raw;
  function fxHTML(F, K) {
    if (!F) return "";
    const f = typeof F === "function" ? F(K) : F, ex = typeof f.ex === "function" ? f.ex(K) : f.ex;
    return `<div class="fx"><h5>Rumus dan alasan memakainya</h5>${f.eq.map(e => `<div class="eq">${TX(e)}</div>`).join("")}
      ${f.vars ? `<table>${f.vars.map(v => `<tr><td>${TX(v[0], false)}</td><td>${v[1]}</td><td>${v[2] || ""}</td></tr>`).join("")}</table>` : ""}
      ${f.why ? `<div class="why">${f.why}</div>` : ""}
      ${ex ? `<div class="ex"><div class="lab2">${ex.title || "Contoh hitung"}</div>${ex.lines.map(l => TX(l)).join("")}${ex.note ? `<div class="exn">${ex.note}</div>` : ""}</div>` : ""}</div>`;
  }
  const fileName = k => k === "rest" ? "RestingState" : k === "VID" ? "video" : "tugas";
  const FX = {
    "1.1": {eq: [R`f_N = \dfrac{f_s}{2}`], vars: [[R`f_s`, "laju sampel (sampling rate)", "Hz"], [R`f_N`, "frekuensi tertinggi yang masih bisa dibaca (batas Nyquist)", "Hz"]],
      why: "Frekuensi di atas f<sub>N</sub> tidak bisa dibedakan dengan benar. Karena yang dianalisis hanya 1–40 Hz, turun ke 250 Hz tetap aman.",
      ex: {lines: [R`f_N = \dfrac{500}{2} = 250\ \text{Hz}`, R`\text{sesudah resample: } \dfrac{250}{2} = 125\ \text{Hz} > 40\ \text{Hz}`]}},
    "1.2": {eq: [R`\text{ukuran} \approx C \times f_s \times T \times 4\ \text{byte}`], vars: [[R`C`, "jumlah kanal", "kanal"], [R`f_s`, "laju sampel", "Hz"], [R`T`, "durasi rekaman", "detik"], [R`4\ \text{byte}`, "ukuran satu angka float32", "byte"]],
      why: "Setiap kanal menyimpan satu angka per sampel. Rumus ini menunjukkan kenapa berkas mentah sangat besar.",
      ex: K => { const f = K.d.files.rest; return {title: `Contoh hitung · ${A.short(K.sid)} RestingState`, lines: [R`\text{ukuran} \approx ${f.n_ch} \times ${f.fs} \times ${n(f.dur, 1)} \times 4 = ${thou(f.n_ch * f.fs * f.dur * 4)}\ \text{byte} \approx ${n(f.n_ch * f.fs * f.dur * 4 / 1e6, 1)}\ \text{MB}`], note: `Ukuran berkas sebenarnya ${fmt(f.bytes / 1e6, 1)} MB; selisihnya adalah header dan info kanal.`}; }},
    "1.4": {eq: [R`\mathrm{PSD}_{\mathrm{ROI}}(f) = \dfrac{1}{M}\sum_{m=1}^{M} \mathrm{PSD}_m(f)`], vars: [[R`M`, "jumlah kanal yang dipilih", "kanal"], [R`\mathrm{PSD}_m(f)`, "spektrum daya kanal ke-m pada frekuensi f", "µV²/Hz"], [R`\mathrm{PSD}_{\mathrm{ROI}}`, "spektrum daerah (rata-rata kanal)", "µV²/Hz"]],
      why: "Spektrum dirata-rata dulu, baru dihitung daya pitanya. Cara ini sama dengan menghitung daya pita tiap kanal lalu merata-ratakannya.",
      ex: K => { const k = S.F.indexOf(10), ps = S.roi.slice(0, 5).map(c => A.psdOf(K.i, 0, [c])[k]), all = A.psdOf(K.i, 0)[k];
        return {title: `Contoh hitung · mata tertutup, 10 Hz, ${A.short(K.sid)}`, lines: [R`\mathrm{PSD}_{\mathrm{ROI}}(10) = \dfrac{${ps.map(v => n(v, 2)).join(" + ")}${S.roi.length > 5 ? R` + \cdots` : ""}}{${S.roi.length}} = ${n(all, 2)}\ \mu\text{V}^2/\text{Hz}`], note: `Kanal: ${S.roi.slice(0, 5).map(A.chShort).join(", ")}${S.roi.length > 5 ? ", …" : ""}.`}; }},
    "2.1": {eq: [R`t_0 = t_{\text{instruksi}} + 1\ \text{s}`, R`t_1 = \min\!\big(t_{\text{berikut}},\ t_{\text{instruksi}} + D_{\text{maks}},\ t_{\text{akhir}}\big)`],
      vars: [[R`t_0`, "awal potongan yang dipakai", "detik"], [R`t_1`, "akhir potongan", "detik"], [R`t_{\text{berikut}}`, "waktu penanda (instruksi) berikutnya", "detik"], [R`D_{\text{maks}}`, "durasi paling panjang satu potongan (mata tertutup 40 s, mata terbuka 20 s)", "detik"], [R`t_{\text{akhir}}`, "akhir rekaman", "detik"]],
      why: "1 detik setelah instruksi dibuang karena anak masih membuka atau menutup mata. Batas D<sub>maks</sub> menjaga potongan tidak melewati blok berikutnya.",
      ex: K => { const f = K.d.files.rest, ev = f.events.filter(e => e[1].startsWith("instructed")), i = ev.findIndex(e => e[1] === "instructed_toCloseEyes"), a = ev[i][0], nx = ev[i + 1] ? ev[i + 1][0] : f.dur, t1 = Math.min(nx, a + 40, f.dur);
        return {title: `Contoh hitung · blok mata tertutup pertama, ${A.short(K.sid)}`, lines: [R`t_0 = ${n(a)} + 1 = ${n(a + 1)}\ \text{s}`, R`t_1 = \min(${n(nx)},\ ${n(a)} + 40,\ ${n(f.dur, 1)}) = ${n(t1)}\ \text{s}`, R`\text{durasi} = ${n(t1)} - ${n(a + 1)} = ${n(t1 - a - 1)}\ \text{s} \ge 2\ \text{s} \Rightarrow \text{dipakai}`]}; }},
    "2.2": {eq: [R`z_c(t) = \dfrac{L_c(t) - \operatorname{median}(L_c)}{1{,}4826 \times \operatorname{MAD}(L_c)},\quad L_c = \log_{10} A_c`, R`p(t) = \dfrac{\text{jumlah kanal dengan } z_c(t) > 4}{90}`, R`\text{otot} \iff \bar{p}_{\,0{,}25\,\text{s}}(t) \ge 10\%`],
      vars: [[R`A_c(t)`, "selubung amplitudo 65–115 Hz kanal c", "µV"], [R`\operatorname{MAD}`, "median simpangan mutlak dari median", ""], [R`p(t)`, "porsi kanal yang tegang pada saat t", "%"], [R`\bar p_{0{,}25\,\text{s}}`, "p(t) dirata-rata 0,25 detik", "%"]],
      why: "Median dan MAD tidak mudah terpengaruh lonjakan, jadi skor z tetap stabil. Faktor 1,4826 membuat MAD setara simpangan baku bila data normal.",
      ex: K => ({title: `Hasil · ${A.short(K.sid)}`, lines: Object.entries(K.d.files).map(([k, f]) => R`\text{waktu otot (${fileName(k)})} = ${n(f.otot_pct, 1)}\%`)})},
    "2.3": {eq: [R`y[n] = \sum_{k=0}^{K-1} h[k]\; x[n-k]`, R`|H(f)| \approx \begin{cases} 1, & 1 \le f \le 40\ \text{Hz} \\ 0, & \text{lainnya} \end{cases}`],
      vars: [[R`x[n]`, "sinyal masuk (mentah)", "µV"], [R`y[n]`, "sinyal keluar (tersaring)", "µV"], [R`h[k]`, "koefisien filter FIR (jendela Hamming)", ""], [R`|H(f)|`, "seberapa banyak frekuensi f diloloskan", ""]],
      why: "FIR dijalankan maju lalu mundur (zero-phase) sehingga sinyal tidak bergeser waktu.",
      ex: K => { const f = K.d.files.rest.filter; return {title: "Contoh hitung · rata-rata Fz, F3, F4, 10 s pertama", lines: [R`\text{offset DC: } ${n(f.dc_before, 1)} \to ${n(f.dc_after, 2)}\ \mu\text{V}`, R`P_{>40} : ${n(f.gt40_before, 3)} \to ${n(f.gt40_after, 4)}\ \mu\text{V}^2 \;(\text{turun } ${n(100 * (1 - f.gt40_after / f.gt40_before), 1)}\%)`, R`P_{1-40} : ${n(f.band_before, 2)} \to ${n(f.band_after, 2)}\ \mu\text{V}^2 \;(\text{tetap } ${n(100 * f.band_after / f.band_before, 0)}\%)`]}; }},
    "2.4": {eq: [R`r_c = \operatorname{median}_{\,j \in N_6(c)} \operatorname{corr}(x_c, x_j)`, R`z_c = \dfrac{\log_{10}\mathrm{SD}_c - \operatorname{median}}{1{,}4826 \times \operatorname{MAD}}`, R`\text{buruk} \iff \mathrm{SD}_c < 0{,}5 \;\lor\; r_c < 0{,}4 \;\lor\; (z_c > 3 \land r_c < 0{,}7)`],
      vars: [[R`N_6(c)`, "6 kanal terdekat dari kanal c", ""], [R`r_c`, "kemiripan kanal c dengan tetangganya", ""], [R`\mathrm{SD}_c`, "simpangan baku sinyal kanal c", "µV"], [R`z_c`, "seberapa berisik dibanding kanal lain", ""]],
      why: "Elektroda yang lepas biasanya datar (SD kecil) atau tidak mirip tetangganya (r kecil). Kanal buruk lalu diisi ulang dari kanal sekitarnya (spherical spline).",
      ex: K => { const kk = K.d.files.rest.kanal, b = [...kk.scatter].sort((x, y) => x[2] - y[2])[0];
        return {title: `Contoh hitung · ${A.short(K.sid)} RestingState`, lines: [R`\operatorname{median}(\log_{10}\mathrm{SD}) = ${n(kk.med_log_sd, 3)},\quad 1{,}4826 \times \operatorname{MAD} = ${n(kk.mad * 1.4826, 3)}`, R`\text{${b[0]}}: \mathrm{SD} = ${n(b[3], 2)},\ z = ${n(b[1], 2)},\ r = ${n(b[2], 3)} \Rightarrow \text{${b[4] ? "buruk" : "baik"}}`], note: `Kanal buruk: ${kk.bad.join(", ") || "tidak ada"} (${kk.bad.length}).`}; }},
    "2.5": {eq: [R`x_c^{\text{avg}}(t) = x_c(t) - \mu(t),\qquad \mu(t) = \dfrac{1}{C}\sum_{j=1}^{C} x_j(t)`, R`N_{250} = N_{500} \times \dfrac{250}{500}`],
      vars: [[R`x_c(t)`, "tegangan kanal c terhadap Cz", "µV"], [R`\mu(t)`, "rata-rata semua kanal pada saat t", "µV"], [R`C`, "jumlah kanal", "kanal"], [R`N`, "jumlah sampel", "sampel"]],
      why: "Acuan rata-rata lebih netral daripada satu titik (Cz). Resample dilakukan setelah filter supaya tidak terjadi aliasing.",
      ex: K => { const r = K.d.files.rest.reref; return {title: `Contoh hitung · t = ${fmt(r.t, 2)} s`, lines: [R`\mu = ${n(r.mu, 2)}\ \mu\text{V}\quad (C = ${r.C})`, ...r.ch.slice(0, 3).map((c, i) => R`x_{\text{${c}}}^{\text{avg}} = ${n(r.before[i], 2)} - (${n(r.mu, 2)}) = ${n(r.after[i], 2)}\ \mu\text{V}`), R`N_{250} = ${thou(r.n500)} \times \tfrac{250}{500} = ${thou(r.n250)}`]}; }},
    "2.6": {eq: [R`\mathbf{x}(t) = \mathbf{A}\,\mathbf{s}(t)`, R`\hat{\mathbf{x}}(t) = \mathbf{A}\,\mathbf{s}_{\text{tanpa mata}}(t)`, R`\text{buang } s_i \iff |r_i| \ge 0{,}5 \;\lor\; z_i \ge 3,\qquad r_i = \operatorname{corr}(s_i, \text{EOG})`],
      vars: [[R`\mathbf{x}`, "sinyal 91 kanal", "µV"], [R`\mathbf{A}`, "matriks pencampur (cara sumber menyebar ke kanal)", ""], [R`\mathbf{s}`, "20 komponen sumber", ""], [R`r_i`, "korelasi komponen i dengan EOG buatan", ""]],
      why: "Komponen mata dinolkan lalu sinyal disusun ulang. Gelombang otak lain tetap utuh karena ada di komponen lain.",
      ex: K => { const ic = K.d.files.rest.ica, o = ic.r.map((v, i) => i).sort((a, b) => ic.r[b] - ic.r[a]).slice(0, 3);
        return {title: `Contoh hitung · ${A.short(K.sid)} RestingState`, lines: o.map(i => R`\text{IC}${i}: |r| = ${n(ic.r[i], 3)},\ z = ${n(ic.z[i], 2)} \Rightarrow \text{${ic.exclude.includes(i) ? "dibuang" : "dipertahankan"}}`)}; }},
    "2.7": {eq: [R`\mathrm{ptp} = \max_t x(t) - \min_t x(t)`, R`T = \min\!\big(200,\ \operatorname{median} + 5 \times 1{,}4826 \times \operatorname{MAD}\big)`, R`N = \min(N_{\text{EC}}, N_{\text{EO}}, N_{\text{VID}}, N_{\text{TASK}})`],
      vars: [[R`\mathrm{ptp}`, "ayunan puncak ke puncak dalam satu jendela 2 s", "µV"], [R`T`, "ambang per berkas", "µV"], [R`N`, "jumlah jendela yang dipakai di setiap kondisi", "jendela"]],
      why: "Ambang dari median dan MAD menyesuaikan diri dengan tiap rekaman, dibatasi 200 µV. N disamakan supaya setiap kondisi dinilai dengan jumlah data yang sama.",
      ex: K => { const c = K.d.counts, w = K.d.files.rest.win; return {title: `Contoh hitung · ${A.short(K.sid)}`, lines: [R`T = \min(200,\ ${n(w.med, 1)} + 5 \times 1{,}4826 \times ${n(w.mad, 1)}) = ${n(w.T, 1)}\ \mu\text{V}`, R`N = \min(${COND.map(k => c[k].ok).join(",\\ ")}) = ${K.d.N}`]}; }},
    "3.1": {eq: [R`w[n] = 0{,}5 - 0{,}5\cos\!\left(\dfrac{2\pi n}{N}\right)`, R`X[k] = \sum_{n=0}^{N-1} \big(x[n] - \bar{x}\big)\, w[n]\, e^{-j 2\pi k n / N}`, R`P[k] = \dfrac{2\,|X[k]|^2}{f_s \sum_n w[n]^2},\qquad f_k = \dfrac{k\, f_s}{N}`],
      vars: [[R`N`, "jumlah sampel dalam jendela", "sampel"], [R`w[n]`, "jendela Hann", ""], [R`X[k]`, "koefisien FFT ke-k", ""], [R`P[k]`, "daya pada frekuensi f<sub>k</sub>", "µV²/Hz"], [R`f_s`, "laju sampel", "Hz"]],
      why: "Hann membuat ujung potongan mengecil ke nol sehingga tidak muncul frekuensi palsu. Contoh angka untuk potongan yang dipilih ada di panel kanan.",
      ex: {lines: [R`\Delta f = \dfrac{f_s}{N} = \dfrac{125}{250} = 0{,}5\ \text{Hz}`]}},
    "3.2": {eq: [R`\bar{P}(f) = \dfrac{1}{N}\sum_{i=1}^{N} P_i(f)`], vars: [[R`P_i(f)`, "spektrum jendela ke-i", "µV²/Hz"], [R`N`, "jumlah jendela bersih yang dipakai", "jendela"]],
      why: "Spektrum satu jendela sangat naik-turun; rata-rata banyak jendela jauh lebih stabil (metode Welch).",
      ex: K => ({lines: [R`N = ${K.d.N}\ \text{jendela} \times 2\ \text{s} = ${K.d.N * 2}\ \text{s data per kondisi}`]})},
    "3.3": {eq: [R`P_{\text{pita}} = \sum_{f \in [f_a,\, f_b)} \mathrm{PSD}(f)\,\Delta f`, R`P_{\text{rel}} = \dfrac{P_{\text{pita}}}{P_{1-40}} \times 100\%`],
      vars: [[R`[f_a, f_b)`, "batas pita (batas bawah ikut, batas atas tidak)", "Hz"], [R`\Delta f`, "lebar bin frekuensi = 0,5", "Hz"], [R`P_{1-40}`, "daya total 1–40 Hz", "µV²"]],
      why: "Daya relatif lebih adil dibandingkan antar-anak karena tidak dipengaruhi tebal tengkorak dan kontak elektroda.",
      ex: K => { const x = A.feat(K.i, 0), th = S.F.map((f, i) => f >= 4 && f < 8 ? i : -1).filter(i => i >= 0), sm = th.reduce((s, i) => s + x.p[i], 0);
        return {title: `Contoh hitung · mata tertutup, ${A.roiName()}`, lines: [R`P_\theta = ${n(sm, 3)} \times 0{,}5 = ${n(x.abs.theta, 3)}\ \mu\text{V}^2`, R`P_{\theta,\text{rel}} = \dfrac{${n(x.abs.theta, 3)}}{${n(x.tot, 3)}} \times 100\% = ${n(x.rel.theta, 1)}\%`], note: `Σ PSD diambil dari ${th.length} bin: 4,0; 4,5; … ; 7,5 Hz.`}; }},
    "3.4": {eq: [R`\mathrm{TBR} = \dfrac{P_\theta}{P_\beta}`, R`\Delta\% = \dfrac{\mathrm{TBR}_k - \mathrm{TBR}_{\text{EC}}}{\mathrm{TBR}_{\text{EC}}} \times 100\%`],
      vars: [[R`P_\theta`, "daya theta 4–8 Hz", "µV²"], [R`P_\beta`, "daya beta 13–30 Hz", "µV²"], [R`\mathrm{TBR}_k`, "TBR pada kondisi k", ""]],
      why: "Satuan atas dan bawah sama, jadi TBR tidak bersatuan. Perubahan dibandingkan terhadap mata tertutup sebagai acuan.",
      ex: K => { const F = COND.map((_, c) => A.feat(K.i, c)), b = F[0].TBR; return {title: `Contoh hitung · ${A.short(K.sid)}, ${A.roiName()}`, lines: COND.map((k, c) => R`\mathrm{TBR}_{\text{${k}}} = \dfrac{${n(F[c].abs.theta, 3)}}{${n(F[c].abs.beta, 3)}} = ${n(F[c].TBR, 3)}${c ? R`\quad (${F[c].TBR >= b ? "+" : ""}${n(100 * (F[c].TBR - b) / b, 1)}\%)` : ""}`)}; }},
    "3.5": {eq: [R`\mathrm{AR} = \dfrac{P_\alpha^{\text{tutup}} - P_\alpha^{\text{buka}}}{P_\alpha^{\text{tutup}}} \times 100\%`, R`f_{\text{puncak}} = \arg\max_{7 \le f \le 13}\Big[\log_{10}\mathrm{PSD}(f) - \big(a\log_{10} f + b\big)\Big]`],
      vars: [[R`P_\alpha`, "daya alfa 8–13 Hz di O1, Oz, O2", "µV²"], [R`a, b`, "kemiringan dan titik potong tren 1/f", ""], [R`\mathrm{AR}`, "penurunan alfa saat mata dibuka", "%"]],
      why: "Jika alfa oksipital turun lebih dari 20% saat mata dibuka, rekaman dan pemotongan kondisi masuk akal.",
      ex: K => { const b = A.berger(K.i), pk = A.alphaPeak(A.psdOf(K.i, 0, A.OCC)); return {title: `Contoh hitung · ${A.short(K.sid)}`, lines: [R`\mathrm{AR} = \dfrac{${n(b.ec, 3)} - ${n(b.eo, 3)}}{${n(b.ec, 3)}} \times 100\% = ${n(b.ar, 1)}\% ${b.ar > 20 ? R`> 20\%` : R`\le 20\%`}`, R`a = ${n(pk.slope, 2)} \Rightarrow f_{\text{puncak}} = ${n(pk.f, 1)}\ \text{Hz}`]}; }},
    "3.6": {eq: [R`v(\mathbf{p}) = \dfrac{\sum_c w_c\, v_c}{\sum_c w_c},\qquad w_c = \dfrac{1}{d_c^{\,4}}`], vars: [[R`v_c`, "nilai fitur di elektroda c", ""], [R`d_c`, "jarak titik p ke elektroda c", ""], [R`w_c`, "bobot: makin dekat makin besar", ""]],
      why: "Warna di antara elektroda diisi dari elektroda terdekat, sehingga peta terlihat halus."},
    "4.1": {eq: [R`\tilde{x} = \operatorname{median}(x_1, \ldots, x_n)`, R`\mathrm{IQR} = Q_3 - Q_1`], vars: [[R`Q_1, Q_3`, "kuartil bawah dan atas (25% dan 75%)", ""], [R`\mathrm{IQR}`, "lebar 50% data di tengah", ""]],
      why: "Median dan IQR tidak mudah tertarik oleh nilai ekstrem, cocok untuk data EEG yang miring.",
      ex: () => { const RR = A.matrix(); return {title: `${A.MEAS[S.measure].lab} · ${A.roiName()} · n = ${RR.length}`, lines: COND.map((k, c) => { const v = RR.map(r => r.v[c]), q1 = Stat.quantile(v, .25), q3 = Stat.quantile(v, .75); return R`\text{${CS[k]}}: \tilde{x} = ${n(Stat.median(v), mDec())},\ \mathrm{IQR} = ${n(q3, mDec())} - ${n(q1, mDec())} = ${n(q3 - q1, mDec())}`; })}; }},
    "4.2": {eq: [R`W = \dfrac{\Big(\sum_{i=1}^{\lfloor n/2 \rfloor} a_i\,\big(x_{(n+1-i)} - x_{(i)}\big)\Big)^2}{\sum_{i=1}^{n}\big(x_i - \bar{x}\big)^2}`], vars: [[R`x_{(i)}`, "data ke-i setelah diurutkan", ""], [R`a_i`, "koefisien dari sebaran normal (tabel Shapiro–Wilk)", ""], [R`W`, "statistik uji; dekat 1 berarti mendekati normal", ""]],
      why: "p < 0,05 berarti tidak normal, sehingga dipakai uji non-parametrik.",
      ex: () => { const RR = A.matrix(); return {title: `${A.MEAS[S.measure].lab} · ${A.roiName()}`, lines: COND.map((k, c) => { const r = Stat.shapiro(RR.map(x => x.v[c])); return R`\text{${CS[k]}}: W = ${n(r.W, 3)},\ p = ${pn(r.p)} \Rightarrow \text{${r.p < .05 ? "tidak normal" : "normal"}}`; })}; }},
    "4.3": {eq: [R`\chi^2_F = \dfrac{12}{N k (k+1)}\sum_{j=1}^{k} R_j^2 - 3N(k+1)`, R`W = \dfrac{\chi^2_F}{N(k-1)}`], vars: [[R`N`, "jumlah anak", "anak"], [R`k`, "jumlah kondisi = 4", ""], [R`R_j`, "jumlah peringkat kondisi j", ""], [R`W`, "Kendall W, besar kesepakatan (0–1)", ""]],
      why: "Memakai peringkat sehingga tidak butuh asumsi normal, dan setiap anak dibandingkan dengan dirinya sendiri.",
      ex: () => { const F = Stat.friedman(A.matrix().map(r => r.v)); return {title: `${A.MEAS[S.measure].lab} · ${A.roiName()}`, lines: [R`R = (${F.R.map(v => n(v, 1)).join(",\\ ")}),\quad \textstyle\sum R_j^2 = ${n(F.R.reduce((s, v) => s + v * v, 0), 1)}`, R`\chi^2_F = \dfrac{12}{${F.n} \cdot 4 \cdot 5} \times ${n(F.R.reduce((s, v) => s + v * v, 0), 1)} - 3 \cdot ${F.n} \cdot 5 = ${n(F.chi2, 3)}`, R`p = ${pn(F.p)},\qquad W = \dfrac{${n(F.chi2, 3)}}{${F.n} \cdot 3} = ${n(F.W, 3)}`], note: "Bila ada nilai kembar dalam satu anak, χ² dibagi faktor koreksi ties (sama seperti SciPy)."}; }},
    "4.4": {eq: [R`Z = \dfrac{T^{+} - \frac{n(n+1)}{4}}{\sqrt{\frac{n(n+1)(2n+1)}{24}}}`, R`r = \dfrac{|Z|}{\sqrt{N}},\qquad p_{\text{bonf}} = \min(1,\ 6p)`], vars: [[R`T^{+}`, "jumlah peringkat selisih positif", ""], [R`n`, "jumlah pasangan dengan selisih ≠ 0", ""], [R`r`, "ukuran efek (0,1 kecil · 0,3 sedang · 0,5 besar)", ""], [R`p_{\text{bonf}}`, "p setelah koreksi 6 pasangan", ""]],
      why: "Makin banyak uji, makin besar peluang menemukan beda karena kebetulan, jadi p dikalikan jumlah pasangan.",
      ex: () => { const RR = A.matrix(), p = allPairs(RR)[0]; return {title: `Contoh: ${CS[COND[p.a]]} → ${CS[COND[p.b]]}`, lines: [R`T^{+} = ${n(p.Tplus, 1)},\quad T^{-} = ${n(p.Tminus, 1)},\quad n = ${p.n}`, R`Z = \dfrac{${n(p.Tplus, 1)} - ${n(p.n * (p.n + 1) / 4, 1)}}{\sqrt{${n(p.n * (p.n + 1) * (2 * p.n + 1) / 24, 1)}}} = ${n(p.z, 3)}`, R`p = ${pn(p.p)},\quad p_{\text{bonf}} = ${pn(p.pb)},\quad r = \dfrac{${n(Math.abs(p.z), 3)}}{\sqrt{${RR.length}}} = ${n(p.r, 3)}`]}; }},
    "4.5": {eq: [R`\alpha_{\text{bonf}} = \dfrac{0{,}05}{m}`], vars: [[R`m`, "jumlah uji yang dilakukan", "uji"]],
      why: "Untuk 6 pasangan Wilcoxon m = 6; untuk tabel sensitivitas (5 daerah × 3 ukuran tambahan) m = 15.",
      ex: {lines: [R`\dfrac{0{,}05}{6} = 0{,}0083,\qquad \dfrac{0{,}05}{15} = 0{,}0033`]}}
  };

  const STAGES = [T1, T2, T3, T4];

  /* ======================================================================= HALAMAN TAHAP */
  const ALL = STAGES.flatMap((T, ti) => T.steps.map((s, si) => ({ti, si, T, s})));
  async function renderStage(ti, sk) {
    const T = STAGES[ti], St = T.steps[sk], L = newLife(); document.body.classList.add("instage"); A.bottomNav("");
    const idx = ALL.findIndex(a => a.ti === ti && a.si === sk), prev = ALL[idx - 1], next = ALL[idx + 1];
    const rerender = () => renderStage(ti, sk);
    G.stepKey = dir => { const n = ALL[idx + dir]; if (n) A.go(`#/t/${n.T.no}/${n.si + 1}`); };
    const opts = S.meta.sids.map((s, i) => `<option value="${s}" ${s === S.sid ? "selected" : ""}>Anak: ${A.short(s)}${A.lowQ(i) ? " ⚠" : ""}</option>`).join("");
    $("#app").style.setProperty("--tc", T.c);
    $("#app").innerHTML = `
    <div class="appbar" style="background:linear-gradient(135deg,${T.c},${T.d})"><div class="row">
        <button class="back" data-h="#/" title="Beranda">←</button><div class="ic">${T.icon}</div>
        <div><div class="kk">Tahap ${T.no} dari ${STAGES.length} · langkah ${sk + 1} dari ${T.steps.length}</div><div class="ttl">${T.title}</div></div>
        <div class="ctx">${T.child ? `<select data-sid title="Pilih anak">${opts}</select>` : ""}<button data-roi title="Pilih kanal">Kanal: ${A.roiLab()}</button></div></div>
      <div class="prog"><i style="width:${100 * (idx + 1) / ALL.length}%"></i></div>
      <div class="chips">${T.steps.map((x, j) => `<button class="chip ${j === sk ? "on" : j < sk ? "done" : ""}" data-h="#/t/${T.no}/${j + 1}"><span class="n">${j < sk ? "✓" : T.no + "." + (j + 1)}</span>${x.t}</button>`).join("")}</div></div>
    <div class="stage"><div class="card explain" id="EX"><div class="loading">Memuat…</div></div><div class="vizcol" id="V"></div></div>
    <div class="sect"><h2>Poin penting</h2><span class="s">Tahap ${T.no} · ${T.short}</span></div>
    <div class="exam"><div class="card">${T.poin.map((q, i) => `<details ${i === 0 ? "open" : ""}><summary>${q[0]}</summary><p>${q[1]}</p></details>`).join("")}</div></div>
    <div class="footbar"><button class="bigbtn ghost" ${prev ? `data-h="#/t/${prev.T.no}/${prev.si + 1}"` : "disabled"}>←</button>
      <div class="info">${next ? `Berikutnya: <b>${next.T.no}.${next.si + 1} ${next.s.t}</b>` : "Ini langkah terakhir."}</div>
      <button class="bigbtn" data-h="${next ? `#/t/${next.T.no}/${next.si + 1}` : "#/"}">${next ? (next.ti !== ti ? `Lanjut ke Tahap ${next.T.no} →` : "Lanjut →") : "Selesai · ke Beranda"}</button></div>`;
    $$("[data-h]", $("#app")).forEach(b => b.onclick = () => A.go(b.dataset.h));
    $$(".chip.on").forEach(c => c.scrollIntoView({inline: "center", block: "nearest"}));
    const sSel = $("[data-sid]"); if (sSel) sSel.onchange = e => { S.sid = e.target.value; A.save(); rerender(); };
    $("[data-roi]").onclick = () => A.openPicker(rerender);
    let K = {sid: S.sid, i: A.si(S.sid), rerender};
    if (T.child) { try { K.d = await A.anak(S.sid); if (T.no === 2) { K.sg = await A.sinyal(S.sid); K.sd = await Cmp.prep(K.sg, S.rec); } } catch (e) { $("#EX").innerHTML = `<b>Data anak gagal dimuat.</b> ${e.message}`; return; } if (!L.alive()) return; }
    const blk = (lab, html) => html ? `<div class="blk"><div class="lab">${lab}</div><p>${html}</p></div>` : "";
    const kpis = val(St.kpis, K);
    $("#EX").innerHTML = `<span class="badge" style="background:${T.c}">Langkah ${T.no}.${sk + 1}</span><h2>${St.t}</h2><div class="lead">${val(St.lead, K)}</div>
      ${blk("Apa yang terjadi", val(St.apa, K))}${blk("Kenapa begitu", val(St.kenapa, K))}${blk("Perumpamaan", val(St.cara, K))}
      ${fxHTML(FX[`${T.no}.${sk + 1}`], K)}
      ${St.phases ? `<div class="blk"><div class="lab">Urutan animasi</div><ol class="steplist" id="phl">${St.phases.map(p => `<li>${p}</li>`).join("")}</ol></div>` : ""}
      ${kpis ? `<div class="kpis">${kpis.map(k => `<div class="kpi"><div class="v">${k[0]}</div><div class="l">${k[1]}</div></div>`).join("")}</div>` : ""}
      ${St.ref ? `<div class="ref">📚 ${St.ref}</div>` : ""}`;
    const ph = i => $$("#phl li").forEach((li, j) => { li.classList.toggle("on", j === i); li.classList.toggle("done", j < i); });
    try { St.viz($("#V"), L, ph, K, rerender); } catch (err) { console.error(err); $("#V").insertAdjacentHTML("beforeend", `<div class="viz"><b>Visualisasi gagal dimuat:</b> ${err.message}</div>`); }
    $$("[data-replay]").forEach(b => b.onclick = rerender);
  }

  G.STAGES = STAGES; G.renderStage = renderStage;
})(window);
