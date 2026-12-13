/* umum.js — alat bersama: format angka, kanvas grafik, dan animasi. */
(function () {
  const U = {};
  U.$ = (s, el = document) => el.querySelector(s);
  U.$$ = (s, el = document) => [...el.querySelectorAll(s)];
  U.fmt = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(+x) ? "–" : Number(x).toFixed(d).replace(".", ","));
  U.ribu = (x) => Math.round(x).toLocaleString("id-ID");
  U.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  U.mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  U.alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  U.extent = (arr, pad = 0.08) => { let a = Infinity, b = -Infinity; for (const v of arr) { if (v < a) a = v; if (v > b) b = v; } const p = (b - a) * pad || 1; return [a - p, b + p]; };
  U.toast = (m, ms = 3500) => { const t = U.$("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(U.toast.h); U.toast.h = setTimeout(() => t.classList.remove("on"), ms); };
  U.REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  U.C = { ec: "#6250d6", eo: "#2a78d6", vid: "#eb6834", task: "#1baf7a", g: "#00AA13", gd: "#008A10", red: "#e34948", yellow: "#eda100", violet: "#6250d6", aqua: "#1baf7a", blue: "#2a78d6",
    ink: "#1C1C1C", ink2: "#4A4A4A", mut: "#7A7F7C", line: "#E4E7E5", grid: "#EEF0EF", soft: "#F7F8F7", raw: "#9AA39E" };
  U.KW = { EC: U.C.ec, EO: U.C.eo, VID: U.C.vid, TASK: U.C.task };
  U.KNAMA = { EC: "Mata tertutup", EO: "Mata terbuka", VID: "Menonton video", TASK: "Tugas kognitif" };
  U.BCOL = { delta: "#9AA39E", theta: "#6250d6", alpha: "#1baf7a", beta: "#eda100" };
  U.BNAMA = { delta: "Delta", theta: "Theta", alpha: "Alfa", beta: "Beta" };
  U.BHZ = { delta: [1, 4], theta: [4, 8], alpha: [8, 13], beta: [13, 30] };

  // ---------- animasi: dibatalkan otomatis saat pindah langkah ----------
  let LIFE = 0;
  U.newLife = () => {
    const id = ++LIFE, alive = () => id === LIFE;
    return {
      alive,
      tween(dur, fn, ez = U.ease) {
        return new Promise((res) => {
          if (!alive()) return res(false);
          if (U.REDUCED || dur <= 0) { fn(1); return res(true); }
          const t0 = performance.now();
          const tick = (now) => { if (!alive()) return res(false); const t = Math.min(1, (now - t0) / dur); fn(ez(t)); t < 1 ? requestAnimationFrame(tick) : res(true); };
          requestAnimationFrame(tick);
        });
      },
      sleep(ms) { return new Promise((res) => setTimeout(() => res(alive()), U.REDUCED ? 0 : ms)); },
    };
  };
  U.killLife = () => { LIFE++; };

  // ---------- kanvas ----------
  U.FONT = (s = 11.5, w = 500) => `${w} ${s}px 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif`;
  U.setupCanvas = (cv, h) => {
    cv.style.height = h + "px";
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = r.width || cv.parentElement.clientWidth || 600;
    cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  };
  U.niceTicks = (a, b, n = 5) => {
    const span = b - a; if (!(span > 0)) return [a];
    const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || 10 * mag;
    const out = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  };

  class Chart {
    constructor(cv, o) {
      this.cv = cv; this.o = Object.assign({ height: 240, grid: true }, o);
      const s = U.setupCanvas(cv, this.o.height); this.ctx = s.ctx; this.w = s.w; this.h = s.h;
      this.m = Object.assign({ l: 52, r: 14, t: 16, b: 36 }, this.o.margin || {});
      this.x = this.o.x; this.y = this.o.y;
    }
    X(v) { const m = this.m; return m.l + ((v - this.x[0]) / (this.x[1] - this.x[0])) * (this.w - m.l - m.r); }
    Y(v) { const m = this.m; return this.h - m.b - ((v - this.y[0]) / (this.y[1] - this.y[0])) * (this.h - m.t - m.b); }
    frame() {
      const { ctx, m, w, h, o } = this; ctx.clearRect(0, 0, w, h); ctx.font = U.FONT(11.5);
      const yt = o.yticks || U.niceTicks(this.y[0], this.y[1], o.ny || 4), xt = o.xticks || U.niceTicks(this.x[0], this.x[1], o.nx || 7);
      yt.forEach((v) => { if (o.grid) { ctx.strokeStyle = U.C.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m.l, this.Y(v)); ctx.lineTo(w - m.r, this.Y(v)); ctx.stroke(); }
        ctx.fillStyle = U.C.mut; ctx.textAlign = "right"; ctx.fillText(o.yfmt ? o.yfmt(v) : U.fmt(v, o.ydec ?? 0), m.l - 7, this.Y(v) + 4); });
      if (!o.noxt) xt.forEach((v) => { ctx.fillStyle = U.C.mut; ctx.textAlign = "center"; ctx.fillText(o.xfmt ? o.xfmt(v) : U.fmt(v, o.xdec ?? 0), this.X(v), h - m.b + 16); });
      ctx.strokeStyle = "#C9CFCB"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m.l, h - m.b + 0.5); ctx.lineTo(w - m.r, h - m.b + 0.5); ctx.stroke();
      if (o.xlabel) { ctx.fillStyle = U.C.mut; ctx.textAlign = "center"; ctx.fillText(o.xlabel, (m.l + w - m.r) / 2, h - 4); }
      if (o.ylabel) { ctx.save(); ctx.translate(13, (m.t + h - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillStyle = U.C.mut; ctx.fillText(o.ylabel, 0, 0); ctx.restore(); }
      return this;
    }
    clip(fn) { const { ctx, m } = this; ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t - 2, this.w - m.l - m.r, this.h - m.t - m.b + 4); ctx.clip(); fn(ctx); ctx.restore(); return this; }
    line(xs, ys, s = {}) {
      const n = Math.max(2, Math.round((s.upto ?? 1) * xs.length));
      this.clip((ctx) => { ctx.strokeStyle = s.color || U.C.blue; ctx.lineWidth = s.width || 1.8; ctx.globalAlpha = s.alpha ?? 1; ctx.setLineDash(s.dash || []); ctx.lineJoin = "round";
        ctx.beginPath(); for (let i = 0; i < Math.min(n, xs.length); i++) { const px = this.X(xs[i]), py = this.Y(ys[i]); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; });
      return this;
    }
    area(xs, ys, base, color, upto = 1) {
      const n = Math.max(2, Math.round(upto * xs.length));
      this.clip((ctx) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(this.X(xs[0]), this.Y(base)); for (let i = 0; i < Math.min(n, xs.length); i++) ctx.lineTo(this.X(xs[i]), this.Y(ys[i])); ctx.lineTo(this.X(xs[Math.min(n, xs.length) - 1]), this.Y(base)); ctx.closePath(); ctx.fill(); });
      return this;
    }
    vband(x0, x1, color, label, lc) {
      this.clip((ctx) => { ctx.fillStyle = color; ctx.fillRect(this.X(x0), this.m.t, this.X(x1) - this.X(x0), this.h - this.m.t - this.m.b); });
      if (label) { const c = this.ctx; c.font = U.FONT(11, 700); c.fillStyle = lc || U.C.mut; c.textAlign = "center"; c.fillText(label, (this.X(x0) + this.X(x1)) / 2, this.m.t + 11); }
      return this;
    }
    hline(y, s = {}) {
      const { ctx, m, w } = this; ctx.strokeStyle = s.color || U.C.mut; ctx.lineWidth = s.width || 1.5; ctx.setLineDash(s.dash || [5, 4]);
      ctx.beginPath(); ctx.moveTo(m.l, this.Y(y)); ctx.lineTo(w - m.r, this.Y(y)); ctx.stroke(); ctx.setLineDash([]);
      if (s.label) { ctx.font = U.FONT(11.5, 700); ctx.fillStyle = s.lc || s.color || U.C.mut; ctx.textAlign = "right"; ctx.fillText(s.label, w - m.r - 4, this.Y(y) - 5); }
      return this;
    }
    vline(x, s = {}) {
      const { ctx, m, h } = this; ctx.strokeStyle = s.color || U.C.mut; ctx.lineWidth = s.width || 2; ctx.setLineDash(s.dash || []);
      ctx.beginPath(); ctx.moveTo(this.X(x), m.t); ctx.lineTo(this.X(x), h - m.b); ctx.stroke(); ctx.setLineDash([]);
      if (s.label) { ctx.font = U.FONT(11, 700); ctx.fillStyle = s.lc || s.color || U.C.mut; const right = this.X(x) > this.w * 0.75; ctx.textAlign = right ? "right" : "left"; ctx.fillText(s.label, this.X(x) + (right ? -5 : 5), m.t + (s.dy || 11)); }
      return this;
    }
    text(x, y, str, s = {}) { const c = this.ctx; c.font = U.FONT(s.size || 11.5, s.weight || 700); c.fillStyle = s.color || U.C.ink; c.textAlign = s.align || "center"; c.fillText(str, s.px ? x : this.X(x), s.px ? y : this.Y(y)); return this; }
  }
  U.Chart = Chart;

  // tumpukan beberapa sinyal (satu baris per kanal)
  U.stackPlot = (cv, series, labels, h, o = {}) => {
    const { ctx, w } = U.setupCanvas(cv, h), m = { l: 64, r: 12, t: 10, b: 26 }, n = series.length, rowH = (h - m.t - m.b) / n;
    const amp = o.amp || Math.max(...series.flatMap((s) => s.map(Math.abs))) || 1, dur = o.dur || 4;
    return {
      draw(u = 1) {
        ctx.clearRect(0, 0, w, h);
        series.forEach((s, k) => {
          const cy = m.t + rowH * (k + 0.5), N = Math.max(2, Math.round(u * s.length));
          ctx.fillStyle = (o.colors && o.colors[k]) || U.C.ink; ctx.font = U.FONT(12, 800); ctx.textAlign = "right"; ctx.fillText(labels[k], m.l - 10, cy + 4);
          ctx.strokeStyle = U.C.grid; ctx.beginPath(); ctx.moveTo(m.l, cy); ctx.lineTo(w - m.r, cy); ctx.stroke();
          ctx.strokeStyle = (o.colors && o.colors[k]) || U.C.blue; ctx.lineWidth = 1.4; ctx.beginPath();
          for (let i = 0; i < N; i++) { const x = m.l + (i / (s.length - 1)) * (w - m.l - m.r), y = cy - (s[i] / amp) * rowH * 0.45; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.stroke();
        });
        ctx.fillStyle = U.C.mut; ctx.font = U.FONT(11); ctx.textAlign = "center";
        for (let s = 0; s <= dur; s++) ctx.fillText(U.fmt(s, 0) + " s", m.l + (s / dur) * (w - m.l - m.r), h - 6);
      },
    };
  };

  window.U = U;
})();
