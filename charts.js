/* charts.js — grafik kanvas ringan, peta kepala, dan utilitas animasi. */
(function (G) {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fmt = (x, d = 2) => (x === null || x === undefined || !isFinite(x)) ? "–" : Number(x).toFixed(d).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, m => m);
  const fmtP = p => !isFinite(p) ? "–" : p < 0.001 ? (p < 1e-4 ? p.toExponential(1).replace(".", ",") : fmt(p, 4)) : fmt(p, 3);
  const thou = (x, d = 0) => Number(x).toLocaleString("id-ID", {minimumFractionDigits: d, maximumFractionDigits: d});
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  function extent(arr, pad = 0.06) { let a = Infinity, b = -Infinity; for (const v of arr) { if (!isFinite(v)) continue; if (v < a) a = v; if (v > b) b = v; } const p = (b - a) * pad || Math.abs(a) * 0.1 || 1; return [a - p, b + p]; }
  const C = {ink: "#1C1C1C", ink2: "#4A4A4A", mut: "#7A7F7C", line: "#E4E7E5", grid: "#EEF0EF", soft: "#F7F8F7", g: "#00AA13", gd: "#008A10",
    red: "#E34948", yellow: "#EDA100", violet: "#6250D6", aqua: "#1BAF7A", blue: "#2A78D6", orange: "#EB6834", gray: "#C9CFCB"};
  const KC = {EC: "#6E56CF", EO: "#2A78D6", VID: "#E8912D", TASK: "#1BAF7A"};
  const BC = {delta: "#8E9AAF", theta: "#6250D6", alpha: "#1BAF7A", beta: "#EB6834", gamma: "#C9CFCB"};

  /* ---------- siklus animasi: dibatalkan otomatis saat pindah halaman ---------- */
  let LIFE = 0;
  function newLife() {
    const id = ++LIFE, alive = () => id === LIFE;
    return {
      alive,
      tween(dur, fn, ez = ease) {
        return new Promise(res => {
          if (!alive()) return res(false);
          if (REDUCED || dur <= 0) { fn(1); return res(true); }
          const t0 = performance.now();
          const tick = now => { if (!alive()) return res(false); const t = Math.min(1, (now - t0) / dur); fn(ez(t)); t < 1 ? requestAnimationFrame(tick) : res(true); };
          requestAnimationFrame(tick);
        });
      },
      sleep(ms) { return new Promise(res => setTimeout(() => res(alive()), REDUCED ? 0 : ms)); }
    };
  }

  /* ---------- kanvas ---------- */
  function setupCanvas(cv, h) {
    cv.style.height = h + "px";
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = Math.max(200, r.width || cv.parentElement.clientWidth || 600);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return {ctx, w, h};
  }
  function niceTicks(a, b, n = 5) {
    const span = b - a; if (!(span > 0)) return [a];
    const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n) || 10 * mag;
    const out = []; for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  const SUP = {"-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹"};
  const logLab = v => { const e = Math.round(Math.log10(v)); if (e >= 4 || e <= -3) return "10" + String(e).split("").map(c => SUP[c]).join(""); return v >= 1 ? thou(v) : String(+v.toPrecision(1)).replace(".", ","); };
  const FONT = (s = 11.5, w = 500) => `${w} ${s}px "Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif`;

  class Chart {
    constructor(cv, o) {
      this.cv = cv; this.o = Object.assign({height: 240, grid: true}, o);
      const s = setupCanvas(cv, this.o.height); this.ctx = s.ctx; this.w = s.w; this.h = s.h;
      this.m = Object.assign({l: 54, r: 14, t: 14, b: 36}, this.o.margin || {});
      this.x = this.o.x; this.y = this.o.y; this.ylog = !!this.o.ylog;
    }
    X(v) { const m = this.m; return m.l + (v - this.x[0]) / (this.x[1] - this.x[0]) * (this.w - m.l - m.r); }
    Y(v) { const m = this.m; if (this.ylog) v = Math.log10(Math.max(v, 1e-12)); const y0 = this.ylog ? Math.log10(this.y[0]) : this.y[0], y1 = this.ylog ? Math.log10(this.y[1]) : this.y[1]; return this.h - m.b - (v - y0) / (y1 - y0) * (this.h - m.t - m.b); }
    invX(px) { const m = this.m; return this.x[0] + (px - m.l) / (this.w - m.l - m.r) * (this.x[1] - this.x[0]); }
    frame() {
      const {ctx, m, w, h, o} = this; ctx.clearRect(0, 0, w, h); ctx.font = FONT(11.5);
      let yt = o.yticks;
      if (!yt) { if (this.ylog) { yt = []; for (let e = Math.ceil(Math.log10(this.y[0])); e <= Math.floor(Math.log10(this.y[1])); e++) yt.push(10 ** e); } else yt = niceTicks(this.y[0], this.y[1], o.ny || 4); }
      const xt = o.xticks || niceTicks(this.x[0], this.x[1], o.nx || 7);
      yt.forEach(v => { if (o.grid) { ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m.l, this.Y(v)); ctx.lineTo(w - m.r, this.Y(v)); ctx.stroke(); }
        ctx.fillStyle = C.mut; ctx.textAlign = "right"; ctx.fillText(o.yfmt ? o.yfmt(v) : (this.ylog ? logLab(v) : fmt(v, o.ydec ?? 0)), m.l - 7, this.Y(v) + 4); });
      if (!o.noxt) xt.forEach(v => { ctx.fillStyle = C.mut; ctx.textAlign = "center"; ctx.fillText(o.xfmt ? o.xfmt(v) : fmt(v, o.xdec ?? 0), this.X(v), h - m.b + 16); });
      ctx.strokeStyle = "#C9CFCB"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m.l, h - m.b + .5); ctx.lineTo(w - m.r, h - m.b + .5); ctx.stroke();
      if (o.xlabel) { ctx.fillStyle = C.mut; ctx.textAlign = "center"; ctx.fillText(o.xlabel, (m.l + w - m.r) / 2, h - 4); }
      if (o.ylabel) { ctx.save(); ctx.translate(12, (m.t + h - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillStyle = C.mut; ctx.fillText(o.ylabel, 0, 0); ctx.restore(); }
      return this;
    }
    clip(fn) { const {ctx, m} = this; ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t - 2, this.w - m.l - m.r, this.h - m.t - m.b + 4); ctx.clip(); fn(ctx); ctx.restore(); return this; }
    line(xs, ys, s = {}) {
      const n = Math.max(2, Math.round((s.upto ?? 1) * xs.length));
      this.clip(ctx => { ctx.strokeStyle = s.color || C.blue; ctx.lineWidth = s.width || 2; ctx.globalAlpha = s.alpha ?? 1; ctx.setLineDash(s.dash || []); ctx.lineJoin = "round";
        ctx.beginPath(); let pen = false; for (let i = 0; i < Math.min(n, xs.length); i++) { const yv = ys[i]; if (yv === null || !isFinite(yv)) { pen = false; continue; } const px = this.X(xs[i]), py = this.Y(yv); pen ? ctx.lineTo(px, py) : ctx.moveTo(px, py); pen = true; } ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; });
      return this;
    }
    area(xs, ys, color, base) {
      this.clip(ctx => { ctx.fillStyle = color; ctx.beginPath(); const y0 = base ?? (this.ylog ? this.y[0] : 0); ctx.moveTo(this.X(xs[0]), this.Y(y0)); xs.forEach((x, i) => ctx.lineTo(this.X(x), this.Y(ys[i]))); ctx.lineTo(this.X(xs[xs.length - 1]), this.Y(y0)); ctx.closePath(); ctx.fill(); });
      return this;
    }
    vband(x0, x1, color, label, lc) {
      this.clip(ctx => { ctx.fillStyle = color; ctx.fillRect(this.X(x0), this.m.t, this.X(x1) - this.X(x0), this.h - this.m.t - this.m.b); });
      if (label) { const c = this.ctx; c.font = FONT(11, 700); c.fillStyle = lc || C.mut; c.textAlign = "center"; c.fillText(label, (this.X(x0) + this.X(x1)) / 2, this.m.t + 12); }
      return this;
    }
    hline(y, s = {}) {
      const {ctx, m, w} = this; ctx.strokeStyle = s.color || C.mut; ctx.lineWidth = s.width || 1.5; ctx.setLineDash(s.dash || [5, 4]);
      ctx.beginPath(); ctx.moveTo(m.l, this.Y(y)); ctx.lineTo(w - m.r, this.Y(y)); ctx.stroke(); ctx.setLineDash([]);
      if (s.label) { ctx.font = FONT(11.5, 700); ctx.fillStyle = s.lc || s.color || C.mut; ctx.textAlign = "right"; ctx.fillText(s.label, w - m.r - 4, this.Y(y) - 5); }
      return this;
    }
    vline(x, s = {}) {
      const {ctx, m, h} = this; ctx.strokeStyle = s.color || C.mut; ctx.lineWidth = s.width || 2; ctx.setLineDash(s.dash || []);
      ctx.beginPath(); ctx.moveTo(this.X(x), m.t); ctx.lineTo(this.X(x), h - m.b); ctx.stroke(); ctx.setLineDash([]);
      if (s.label) { ctx.font = FONT(11.5, 700); ctx.fillStyle = s.lc || s.color || C.mut; const right = this.X(x) > this.w * .7; ctx.textAlign = right ? "right" : "left"; ctx.fillText(s.label, this.X(x) + (right ? -6 : 6), m.t + 12 + (s.dy || 0)); }
      return this;
    }
    dots(xs, ys, s = {}) {
      const {ctx} = this;
      xs.forEach((x, i) => { ctx.fillStyle = Array.isArray(s.color) ? s.color[i] : (s.color || C.blue); ctx.globalAlpha = s.alpha ?? 1; ctx.beginPath(); ctx.arc(this.X(x), this.Y(ys[i]), Array.isArray(s.r) ? s.r[i] : (s.r || 4), 0, 7); ctx.fill();
        if (s.ring !== false) { ctx.globalAlpha = 1; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke(); } });
      ctx.globalAlpha = 1; return this;
    }
    bar(x, y, bw, color, base, r = 6) { const c = this.ctx, y0 = this.Y(base ?? 0), y1 = this.Y(y); c.fillStyle = color; c.beginPath(); c.roundRect(this.X(x) - bw / 2, Math.min(y0, y1), bw, Math.abs(y0 - y1), y1 < y0 ? [r, r, 0, 0] : [0, 0, r, r]); c.fill(); return this; }
    text(x, y, str, s = {}) { const c = this.ctx; c.font = FONT(s.size || 11.5, s.weight || 700); c.fillStyle = s.color || C.ink; c.textAlign = s.align || "center"; c.fillText(str, s.px ? x : this.X(x), s.px ? y : this.Y(y)); return this; }
    hover(fn) {
      const tip = $("#tip"); this.cv.style.cursor = "crosshair";
      const move = (cx, cy) => { const r = this.cv.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
        const html = px >= this.m.l && px <= this.w - this.m.r ? fn(this.invX(px), px, py) : null;
        if (!html) { tip.classList.remove("on"); return; }
        tip.innerHTML = html; tip.classList.add("on");
        tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, cx + 14) + "px"; tip.style.top = (cy + 14) + "px"; };
      this.cv.onmousemove = e => move(e.clientX, e.clientY);
      this.cv.onmouseleave = () => tip.classList.remove("on");
      return this;
    }
  }

  /* ---------- peta kepala ---------- */
  function divColor(v) { const a = [42, 120, 214], z = [240, 241, 240], b = [227, 73, 72], t = clamp(Math.abs(v), 0, 1), e = v < 0 ? a : b; return [0, 1, 2].map(i => Math.round(lerp(z[i], e[i], t))); }
  function seqColor(v) { const a = [244, 240, 255], m = [140, 120, 230], b = [55, 30, 140], t = clamp(v, 0, 1); return t < .5 ? [0, 1, 2].map(i => Math.round(lerp(a[i], m[i], t * 2))) : [0, 1, 2].map(i => Math.round(lerp(m[i], b[i], (t - .5) * 2))); }
  /* o: {cx, cy, R, xy:[[x,y]], names, vals (opsional, 0..1 atau -1..1), cmap, sel:Set(idx), mark:{idx:warna}, labels:{idx:teks}, dotR} */
  function drawHead(ctx, o) {
    const {cx, cy, R} = o, P = p => [cx + p[0] * R, cy - p[1] * R];
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#9AA39E"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - R * .12, cy - R * .99); ctx.lineTo(cx, cy - R * 1.12); ctx.lineTo(cx + R * .12, cy - R * .99); ctx.fill(); ctx.stroke();
    [-1, 1].forEach(s => { ctx.beginPath(); ctx.ellipse(cx + s * R * 1.02, cy, R * .07, R * .17, 0, 0, 7); ctx.fill(); ctx.stroke(); });
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    const pts = o.xy.map(P);
    if (o.vals) {
      const S = 64, img = ctx.createImageData(S, S), off = document.createElement("canvas"); off.width = S; off.height = S;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const x = cx - R + (i + .5) / S * 2 * R, y = cy - R + (j + .5) / S * 2 * R;
        if (Math.hypot(x - cx, y - cy) > R) continue;
        let sw = 0, sv = 0;
        for (let k = 0; k < pts.length; k++) { const v = o.vals[k]; if (v === null || !isFinite(v)) continue; const d2 = (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2 + 1e-3; const w = 1 / (d2 * d2); sw += w; sv += w * v; }
        const col = (o.cmap || seqColor)(sv / sw), q = (j * S + i) * 4;
        img.data[q] = col[0]; img.data[q + 1] = col[1]; img.data[q + 2] = col[2]; img.data[q + 3] = 255;
      }
      off.getContext("2d").putImageData(img, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip(); ctx.imageSmoothingEnabled = true; ctx.drawImage(off, cx - R, cy - R, 2 * R, 2 * R); ctx.restore();
    }
    ctx.strokeStyle = "#9AA39E"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    const dr = o.dotR ?? Math.max(2.2, R / 48);
    pts.forEach(([x, y], k) => {
      const sel = o.sel && o.sel.has(k), mk = o.mark && o.mark[k];
      ctx.fillStyle = mk || (sel ? C.g : (o.vals ? "rgba(28,28,28,.45)" : "#B7BFBA"));
      ctx.beginPath(); ctx.arc(x, y, sel || mk ? dr * 1.9 : dr, 0, 7); ctx.fill();
      if (sel || mk) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke(); }
      const lb = o.labels && o.labels[k];
      if (lb) { ctx.font = FONT(sel ? 11 : 9.5, sel ? 800 : 600); ctx.fillStyle = sel ? C.ink : C.mut; ctx.textAlign = "center"; ctx.fillText(lb, x, y - (sel ? dr * 1.9 + 4 : dr + 3)); }
    });
    return {P, pts};
  }

  function tipOn(el, html) {
    const tip = $("#tip");
    el.addEventListener("mousemove", e => { tip.innerHTML = typeof html === "function" ? html() : html; tip.classList.add("on"); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + "px"; tip.style.top = (e.clientY + 14) + "px"; });
    el.addEventListener("mouseleave", () => tip.classList.remove("on"));
  }

  G.UI = {$, $$, fmt, fmtP, thou, clamp, lerp, ease, alpha, extent, C, KC, BC, newLife, setupCanvas, niceTicks, FONT, Chart, drawHead, divColor, seqColor, tipOn, REDUCED};
})(window);
