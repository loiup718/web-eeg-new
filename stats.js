/* stats.js — uji statistik untuk data berpasangan (dicocokkan dengan SciPy 1.18).
   Shapiro–Wilk (algoritma Royston/AS R94), Friedman (+ koreksi ties, Kendall W),
   Wilcoxon signed-rank (eksak bila n ≤ 50 tanpa ties/nol, selain itu aproksimasi normal). */
(function (G) {
  "use strict";

  /* ---------- distribusi dasar ---------- */
  function erfc(x) { // Numerical Recipes erfcc, galat relatif < 1.2e-7; diperhalus dengan pendekatan kontinu
    const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
    const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 +
      t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }
  // pnorm presisi tinggi (Cody / W. J. Cody 1969 via Hart) untuk ekor atas
  function normSf(x) {
    if (x < 0) return 1 - normSf(-x);
    if (x > 38) return 0;
    // algoritma Hart 5666 (presisi ~1e-15)
    const P0 = 220.2068679123761, P1 = 221.2135961699311, P2 = 112.0792914978709, P3 = 33.91286607838300,
      P4 = 6.373962203531650, P5 = 0.7003830644436881, P6 = 0.03526249659989109;
    const Q0 = 440.4137358247522, Q1 = 793.8265125199484, Q2 = 637.3336333788311, Q3 = 296.5642487796737,
      Q4 = 86.78073220294608, Q5 = 16.06417757920695, Q6 = 1.755667163182642, Q7 = 0.08838834764831844;
    const ROOT2PI = 2.506628274631001, CUT = 7.071067811865475;
    const e = Math.exp(-x * x / 2);
    if (x < CUT) {
      const n = (((((P6 * x + P5) * x + P4) * x + P3) * x + P2) * x + P1) * x + P0;
      const d = ((((((Q7 * x + Q6) * x + Q5) * x + Q4) * x + Q3) * x + Q2) * x + Q1) * x + Q0;
      return e * n / d;
    }
    const d = x + 1 / (x + 2 / (x + 3 / (x + 4 / (x + 0.65))));
    return e / d / ROOT2PI;
  }
  const normCdf = x => 1 - normSf(x);
  // invers normal baku (Wichura AS241, presisi ~1e-16)
  function qnorm(p) {
    const q = p - 0.5;
    let r, val;
    if (Math.abs(q) <= 0.425) {
      r = 0.180625 - q * q;
      val = q * (((((((r * 2509.0809287301226727 + 33430.575583588128105) * r + 67265.770927008700853) * r + 45921.953931549871457) * r +
        13731.693765509461125) * r + 1971.5909503065514427) * r + 133.14166789178437745) * r + 3.387132872796366608) /
        (((((((r * 5226.495278852545925 + 28729.085735721942674) * r + 39307.89580009271061) * r + 21213.794301586595867) * r +
          5394.1960214247511077) * r + 687.1870074920579083) * r + 42.313330701600911252) * r + 1);
      return val;
    }
    r = q < 0 ? p : 1 - p;
    r = Math.sqrt(-Math.log(r));
    if (r <= 5) {
      r -= 1.6;
      val = (((((((r * 7.7454501427834140764e-4 + 0.0227238449892691845833) * r + 0.24178072517745061177) * r + 1.27045825245236838258) * r +
        3.64784832476320460504) * r + 5.7694972214606914055) * r + 4.6303378461565452959) * r + 1.42343711074968357734) /
        (((((((r * 1.05075007164441684324e-9 + 5.475938084995344946e-4) * r + 0.0151986665636164571966) * r + 0.14810397642748007459) * r +
          0.68976733498510000455) * r + 1.6763848301838038494) * r + 2.05319162663775882187) * r + 1);
    } else {
      r -= 5;
      val = (((((((r * 2.01033439929228813265e-7 + 2.71155556874348757815e-5) * r + 0.0012426609473880784386) * r + 0.026532189526576123093) * r +
        0.29656057182850489123) * r + 1.7848265399172913358) * r + 5.4637849111641143699) * r + 6.6579046435011037772) /
        (((((((r * 2.04426310338993978564e-15 + 1.4215117583164458887e-7) * r + 1.8463183175100546818e-5) * r + 7.868691311456132591e-4) * r +
          0.0148753612908506148525) * r + 0.13692988092273580531) * r + 0.59983220655588793769) * r + 1);
    }
    return q < 0 ? -val : val;
  }
  function lgamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015; for (let j = 0; j < 6; j++) ser += c[j] / ++y;
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function gammaQ(a, x) { // fungsi gamma tak lengkap atas teregulasi
    if (x <= 0) return 1;
    if (x < a + 1) { let ap = a, sum = 1 / a, del = sum; for (let n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; } return 1 - sum * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
    let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  const chi2Sf = (x, df) => gammaQ(df / 2, x / 2);

  /* ---------- deskriptif ---------- */
  const sum = a => a.reduce((s, v) => s + v, 0);
  const mean = a => sum(a) / a.length;
  const sd = a => { const m = mean(a); return Math.sqrt(sum(a.map(v => (v - m) ** 2)) / (a.length - 1)); };
  function quantile(a, q) { // metode linear (sama dengan numpy default)
    const s = [...a].sort((x, y) => x - y), h = (s.length - 1) * q, lo = Math.floor(h);
    return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (h - lo);
  }
  const median = a => quantile(a, 0.5);
  function rankAvg(a) { // peringkat rata-rata untuk ties, mulai 1
    const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length);
    let i = 0, ties = [];
    while (i < idx.length) {
      let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const rk = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = rk;
      if (j > i) ties.push(j - i + 1); i = j + 1;
    }
    return {r, ties};
  }

  /* ---------- Shapiro–Wilk ---------- */
  function poly(cc, x) { let r = cc[cc.length - 1]; for (let i = cc.length - 2; i >= 0; i--) r = r * x + cc[i]; return r; }
  function shapiro(x0) {
    const x = [...x0].sort((a, b) => a - b), n = x.length;
    if (n < 3) return {W: NaN, p: NaN};
    const nn2 = Math.floor(n / 2), a = new Array(nn2 + 1);
    if (n === 3) a[1] = Math.SQRT1_2;
    else {
      const an25 = n + 0.25; let summ2 = 0;
      for (let i = 1; i <= nn2; i++) { a[i] = qnorm((i - 0.375) / an25); summ2 += a[i] * a[i]; }
      summ2 *= 2; const ssumm2 = Math.sqrt(summ2), rsn = 1 / Math.sqrt(n);
      const c1 = [0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056], c2 = [0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633];
      const a1 = poly(c1, rsn) - a[1] / ssumm2;
      let i1, fac;
      if (n > 5) { i1 = 3; const a2 = -a[2] / ssumm2 + poly(c2, rsn); fac = Math.sqrt((summ2 - 2 * a[1] * a[1] - 2 * a[2] * a[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2)); a[2] = a2; }
      else { i1 = 2; fac = Math.sqrt((summ2 - 2 * a[1] * a[1]) / (1 - 2 * a1 * a1)); }
      a[1] = a1; for (let i = i1; i <= nn2; i++) a[i] /= -fac;
    }
    const m = mean(x); let ssq = 0; for (const v of x) ssq += (v - m) ** 2;
    let b = 0; for (let i = 1; i <= nn2; i++) b += a[i] * (x[n - i] - x[i - 1]);
    let W = Math.min(1, b * b / ssq);
    let p;
    if (n === 3) { p = Math.max(0, 1.90985931710274 * (Math.asin(Math.sqrt(W)) - 1.0471975511966)); }
    else {
      let y = Math.log(1 - W); const xx = Math.log(n); let mu, s;
      if (n <= 11) { const gma = poly([-2.273, 0.459], n); if (y >= gma) return {W, p: 1e-99, a}; y = -Math.log(gma - y); mu = poly([0.544, -0.39978, 0.025054, -6.714e-4], n); s = Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n)); }
      else { mu = poly([-1.5861, -0.31082, -0.083751, 0.0038915], xx); s = Math.exp(poly([-0.4803, -0.082676, 0.0030302], xx)); }
      p = normSf((y - mu) / s);
    }
    return {W, p, a};
  }

  /* ---------- Friedman ---------- */
  // X: array baris (anak) berisi k nilai
  function friedman(X) {
    const n = X.length, k = X[0].length, R = new Array(k).fill(0), ranks = [];
    let tieSum = 0;
    for (const row of X) { const {r, ties} = rankAvg(row); ranks.push(r); r.forEach((v, j) => R[j] += v); for (const t of ties) tieSum += t ** 3 - t; }
    const ssbn = sum(R.map(v => v * v));
    const c = 1 - tieSum / (n * k * (k * k - 1));
    const chi2 = (12 / (k * n * (k + 1)) * ssbn - 3 * n * (k + 1)) / c;
    const df = k - 1;
    return {chi2, df, p: chi2Sf(chi2, df), W: chi2 / (n * (k - 1)), R, meanR: R.map(v => v / n), ranks, n, k};
  }

  /* ---------- Wilcoxon signed-rank ---------- */
  const exactCache = {};
  function exactCounts(n) { // banyaknya himpunan bagian {1..n} dengan jumlah s
    if (exactCache[n]) return exactCache[n];
    const M = n * (n + 1) / 2; let c = new Float64Array(M + 1); c[0] = 1;
    for (let i = 1; i <= n; i++) for (let s = M; s >= i; s--) c[s] += c[s - i];
    return (exactCache[n] = c);
  }
  // x = kondisi pertama, y = kondisi kedua, d = y − x
  function wilcoxon(x, y) {
    const d0 = x.map((v, i) => y[i] - v), d = d0.filter(v => v !== 0), n = d.length;
    const {r, ties} = rankAvg(d.map(Math.abs));
    let rp = 0, rm = 0; d.forEach((v, i) => { if (v > 0) rp += r[i]; else rm += r[i]; });
    const T = Math.min(rp, rm), mn = n * (n + 1) / 4;
    let se2 = n * (n + 1) * (2 * n + 1) / 24; for (const t of ties) se2 -= (t ** 3 - t) / 48;
    const z = (rp - mn) / Math.sqrt(se2);
    let p, method;
    if (n <= 50 && ties.length === 0 && n === d0.length) {
      const c = exactCounts(n), tot = 2 ** n; let lo = 0, hi = 0;
      for (let s = 0; s < c.length; s++) { if (s <= rp) lo += c[s]; if (s >= rp) hi += c[s]; }
      p = Math.min(1, 2 * Math.min(lo, hi) / tot); method = "eksak";
    } else { p = Math.min(1, 2 * normSf(Math.abs(z))); method = "aproksimasi normal"; }
    return {T, Tplus: rp, Tminus: rm, n, z, p, method, medDiff: median(d0)};
  }

  G.Stat = {erfc, normSf, normCdf, qnorm, chi2Sf, mean, sd, median, quantile, rankAvg, shapiro, friedman, wilcoxon};
})(typeof window !== "undefined" ? window : globalThis);
