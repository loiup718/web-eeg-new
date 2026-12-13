/* stats.js — uji statistik untuk data berpasangan (k kondisi pada anak yang sama).
   Semua fungsi murni, tanpa DOM. Diuji dengan SciPy (lihat README). */
(function (root) {
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  const mean = (a) => sum(a) / a.length;
  const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y), h = (s.length - 1) * q, lo = Math.floor(h); return s[lo] + (h - lo) * ((s[lo + 1] ?? s[lo]) - s[lo]); };
  const sd = (a) => { const m = mean(a); return Math.sqrt(sum(a.map((v) => (v - m) ** 2)) / (a.length - 1)); };

  // ---------- distribusi ----------
  function erfc(x) { // Numerical Recipes erfcc, galat < 1.2e-7
    const z = Math.abs(x), t = 1 / (1 + z / 2);
    const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }
  const normSf = (z) => 0.5 * erfc(z / Math.SQRT2);
  const normCdf = (z) => 1 - normSf(z);
  function lgamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
    for (const v of c) s += v / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function gammaQ(a, x) { // fungsi gamma tak lengkap atas teregularisasi
    if (x <= 0) return 1;
    if (x < a + 1) { let s = 1 / a, t = s, ap = a; for (let i = 0; i < 500; i++) { t *= x / ++ap; s += t; if (Math.abs(t) < Math.abs(s) * 1e-15) break; } return 1 - s * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
    let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  const chi2Sf = (x, df) => gammaQ(df / 2, x / 2);

  // ---------- peringkat ----------
  function rank(a) { // peringkat 1..n, nilai kembar diberi rata-rata
    const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length), ties = [];
    for (let i = 0; i < idx.length;) {
      let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const rr = (i + j + 2) / 2; for (let k = i; k <= j; k++) r[idx[k][1]] = rr;
      if (j > i) ties.push(j - i + 1); i = j + 1;
    }
    return { r, ties };
  }

  // ---------- Shapiro-Wilk (algoritma Royston 1995, sama dengan SciPy) ----------
  function poly(c, x) { let r = 0; for (let i = c.length - 1; i >= 0; i--) r = r * x + c[i]; return r; }
  function normPpf(p) { // Acklam
    const a = [-39.69683028665376, 220.9460984245205, -275.928510446969, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const pl = 0.02425; let q, r;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  function shapiro(x) {
    const n = x.length, s = [...x].sort((p, q) => p - q);
    if (n < 3) return { W: NaN, p: NaN };
    const nn2 = Math.floor(n / 2), m = [];
    for (let i = 1; i <= nn2; i++) m.push(normPpf((i - 0.375) / (n + 0.25)));
    const summ2 = 2 * sum(m.map((v) => v * v)), ssumm2 = Math.sqrt(summ2), rsn = 1 / Math.sqrt(n);
    const a = new Array(nn2);
    const c1 = [0, 0.221157, -0.147981, -2.071190, 4.434685, -2.706056], c2 = [0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633];
    if (n === 3) a[0] = Math.SQRT1_2;
    else {
      const a1 = poly(c1, rsn) - m[0] / ssumm2; let i1, fac;
      if (n > 5) { i1 = 2; const a2 = -m[1] / ssumm2 + poly(c2, rsn); fac = Math.sqrt((summ2 - 2 * m[0] ** 2 - 2 * m[1] ** 2) / (1 - 2 * a1 ** 2 - 2 * a2 ** 2)); a[1] = a2; }
      else { i1 = 1; fac = Math.sqrt((summ2 - 2 * m[0] ** 2) / (1 - 2 * a1 ** 2)); }
      a[0] = a1; for (let i = i1; i < nn2; i++) a[i] = -m[i] / fac;
    }
    const xm = mean(s); let ssq = 0; for (const v of s) ssq += (v - xm) ** 2;
    let num = 0; for (let i = 0; i < nn2; i++) num += a[i] * (s[n - 1 - i] - s[i]);
    let W = Math.min(1, (num * num) / ssq);
    if (n === 3) { const p = Math.max(0, (6 / Math.PI) * (Math.asin(Math.sqrt(W)) - Math.asin(Math.sqrt(0.75)))); return { W, p }; }
    const w1 = Math.log(1 - W), xx = Math.log(n);
    let mm, ss, z;
    if (n <= 11) { const gamma = poly([-2.273, 0.459], n); if (w1 >= gamma) return { W, p: 1e-99 }; const y = -Math.log(gamma - w1); mm = poly([0.544, -0.39978, 0.025054, -6.714e-4], n); ss = Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n)); z = (y - mm) / ss; }
    else { mm = poly([-1.5861, -0.31082, -0.083751, 0.0038915], xx); ss = Math.exp(poly([-0.4803, -0.082676, 0.0030302], xx)); z = (w1 - mm) / ss; }
    return { W, p: normSf(z) };
  }

  // ---------- Friedman ----------
  function friedman(rows) { // rows: N x k
    const N = rows.length, k = rows[0].length, R = new Array(k).fill(0), ranks = [];
    let tieSum = 0;
    rows.forEach((row) => { const { r, ties } = rank(row); ranks.push(r); r.forEach((v, j) => (R[j] += v)); ties.forEach((t) => (tieSum += t ** 3 - t)); });
    const sumR2 = sum(R.map((v) => v * v));
    const chi2raw = (12 / (N * k * (k + 1))) * sumR2 - 3 * N * (k + 1);
    const corr = 1 - tieSum / (N * k * (k * k - 1));
    const chi2 = chi2raw / corr, df = k - 1;
    return { N, k, ranks, R, sumR2, chi2, chi2raw, tieCorr: corr, df, p: chi2Sf(chi2, df), W: chi2 / (N * (k - 1)) };
  }

  // ---------- Wilcoxon signed-rank ----------
  function exactSignedRank(n) { // jumlah cara mendapatkan T+ = 0..n(n+1)/2
    const max = (n * (n + 1)) / 2, c = new Float64Array(max + 1); c[0] = 1;
    for (let i = 1; i <= n; i++) for (let s = max; s >= i; s--) c[s] += c[s - i];
    const tot = 2 ** n; return Array.from(c, (v) => v / tot);
  }
  function wilcoxon(a, b) { // selisih d = b - a (kondisi kedua dikurangi kondisi pertama)
    const dAll = a.map((v, i) => b[i] - v), d = dAll.filter((v) => v !== 0), n = d.length;
    const { r, ties } = rank(d.map(Math.abs));
    let Tp = 0, Tm = 0; d.forEach((v, i) => (v > 0 ? (Tp += r[i]) : (Tm += r[i])));
    const mu = (n * (n + 1)) / 4;
    let varT = (n * (n + 1) * (2 * n + 1)) / 24; ties.forEach((t) => (varT -= (t ** 3 - t) / 48));
    const Z = (Tp - mu) / Math.sqrt(varT), T = Math.min(Tp, Tm);
    let p, metode;
    if (n <= 50 && !ties.length && n === dAll.length) {
      const pr = exactSignedRank(n); let lo = 0, hi = 0;
      for (let s = 0; s < pr.length; s++) { if (s <= Tp) lo += pr[s]; if (s >= Tp) hi += pr[s]; }
      p = Math.min(1, 2 * Math.min(lo, hi)); metode = "exact";
    } else { p = 2 * normSf(Math.abs(Z)); metode = "aproksimasi normal"; }
    return { n, Tp, Tm, T, mu, sdT: Math.sqrt(varT), Z, p, metode, medDiff: median(dAll) };
  }

  root.Stat = { sum, mean, median, quantile, sd, rank, shapiro, friedman, wilcoxon, chi2Sf, normSf, normCdf };
})(typeof window !== "undefined" ? window : globalThis);
