/* Riemann zeta: Euler–Maclaurin continuation, functional equation, Hardy Z. */
(function (root) {
  "use strict";

  function C(re, im) {
    return { re: re, im: im || 0 };
  }

  function cadd(a, b) { return C(a.re + b.re, a.im + b.im); }
  function csub(a, b) { return C(a.re - b.re, a.im - b.im); }
  function cmul(a, b) {
    return C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  }
  function cdiv(a, b) {
    const d = b.re * b.re + b.im * b.im;
    return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  function cscale(a, k) { return C(a.re * k, a.im * k); }
  function cabs(a) { return Math.hypot(a.re, a.im); }
  function carg(a) { return Math.atan2(a.im, a.re); }
  function cexp(z) {
    const e = Math.exp(z.re);
    return C(e * Math.cos(z.im), e * Math.sin(z.im));
  }
  function clog(z) { return C(Math.log(cabs(z)), carg(z)); }
  function csin(z) {
    return C(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im));
  }

  function sinPi(x) {
    // sin(πx) with integer reduction so sin(πn) is exactly 0.
    const n = Math.round(x);
    const r = x - n;
    const sign = Math.abs(n) % 2 === 0 ? 1 : -1;
    return sign * Math.sin(Math.PI * r);
  }

  function isTrivialZero(s) {
    if (Math.abs(s.im) > 1e-14 || s.re >= 0) return false;
    const n = Math.round(s.re);
    return Math.abs(s.re - n) < 1e-12 && n % 2 === 0;
  }
  function nPow(n, w) {
    return cexp(cscale(w, Math.log(n)));
  }

  // B_{2m} / (2m)! for m = 1..14
  const BERNOULLI_OVER_FACT = [
    0,
    8.333333333333333e-2,
    -1.388888888888889e-3,
    3.306878306878307e-5,
    -8.267195767195768e-7,
    2.08767569878681e-8,
    -5.284190138687493e-10,
    1.338253653068468e-11,
    -3.389680296322583e-13,
    8.586062056277845e-15,
    -2.174868698558062e-16,
    5.509002828360229e-18,
    -1.395446468581252e-19,
    3.534707039629467e-21,
    -8.953517427037547e-23,
  ];

  const LANCZOS = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.984369654078e-6,
    1.5056327351493116e-7,
  ];

  function zetaEM(s, N, M) {
    let sum = C(0, 0);
    for (let k = 1; k < N; k++) sum = cadd(sum, nPow(k, C(-s.re, -s.im)));
    const nNegS = nPow(N, C(-s.re, -s.im));
    sum = cadd(sum, cscale(nNegS, 0.5));
    sum = cadd(sum, cdiv(nPow(N, C(1 - s.re, -s.im)), C(s.re - 1, s.im)));

    let poch = C(1, 0);
    const mMax = Math.min(M, BERNOULLI_OVER_FACT.length - 1);
    for (let m = 1; m <= mMax; m++) {
      if (m === 1) {
        poch = C(s.re, s.im);
      } else {
        poch = cmul(poch, C(s.re + 2 * m - 3, s.im));
        poch = cmul(poch, C(s.re + 2 * m - 2, s.im));
      }
      const nTerm = nPow(N, C(-s.re - 2 * m + 1, -s.im));
      sum = cadd(sum, cscale(cmul(poch, nTerm), BERNOULLI_OVER_FACT[m]));
    }
    return sum;
  }

  function chooseNM(s) {
    const t = Math.abs(s.im);
    // N ~ |t|/2 is enough for Euler–Maclaurin well past the old |t| ≈ 80 cutoff.
    const N = Math.max(16, Math.floor(t / 2) + 16);
    const M = t > 70 ? 12 : 10;
    return { N: N, M: M };
  }

  function rsC0(p) {
    // Ψ(p) = cos(2π(p² − p − 1/16)) / cos(2πp), rewritten near the 0/0 points.
    if (Math.abs(p - 0.25) < 0.08) {
      const u = p - 0.25;
      if (Math.abs(u) < 1e-12) return 0.5;
      return Math.sin(Math.PI * u * (2 * u - 1)) / (-Math.sin(2 * Math.PI * u));
    }
    if (Math.abs(p - 0.75) < 0.08) {
      const v = p - 0.75;
      if (Math.abs(v) < 1e-12) return 0.5;
      return Math.sin(Math.PI * v * (2 * v + 1)) / Math.sin(2 * Math.PI * v);
    }
    return Math.cos(2 * Math.PI * (p * p - p - 1 / 16)) / Math.cos(2 * Math.PI * p);
  }

  function hardyTheta(t) {
    const lg = clogGamma(C(0.25, t / 2));
    return lg.im - (t / 2) * Math.log(Math.PI);
  }

  function hardyZPositive(t) {
    // Riemann–Siegel main sum plus the first remainder term.
    const tau = t / (2 * Math.PI);
    const sqrtTau = Math.sqrt(tau);
    const m = Math.floor(sqrtTau);
    const p = sqrtTau - m;
    const theta = hardyTheta(t);
    let z = 0;
    for (let k = 1; k <= m; k++) {
      z += Math.cos(theta - t * Math.log(k)) / Math.sqrt(k);
    }
    z *= 2;
    const sign = m % 2 === 0 ? -1 : 1; // (−1)^{m−1}
    z += sign * Math.pow(tau, -0.25) * rsC0(p);
    return z;
  }

  function zetaCriticalRS(t) {
    const theta = hardyTheta(t);
    const z = hardyZPositive(t);
    return C(z * Math.cos(theta), -z * Math.sin(theta));
  }

  function clogGamma(z) {
    if (z.re < 0.5) {
      // log Γ(z) = log π − log sin(πz) − log Γ(1−z)
      const lg = clogGamma(C(1 - z.re, -z.im));
      const s = csin(C(Math.PI * z.re, Math.PI * z.im));
      return csub(csub(C(Math.log(Math.PI), 0), clog(s)), lg);
    }
    const zm1 = C(z.re - 1, z.im);
    let x = C(LANCZOS[0], 0);
    for (let i = 1; i < LANCZOS.length; i++) {
      x = cadd(x, cdiv(C(LANCZOS[i], 0), C(zm1.re + i, zm1.im)));
    }
    const t = C(zm1.re + 7.5, zm1.im);
    const half = C(zm1.re + 0.5, zm1.im);
    return cadd(
      cadd(C(0.5 * Math.log(2 * Math.PI), 0), cmul(half, clog(t))),
      cadd(C(-t.re, -t.im), clog(x))
    );
  }

  function cgamma(z) {
    return cexp(clogGamma(z));
  }

  function zetaFunctional(s) {
    // ζ(s) = 2^s π^{s−1} sin(πs/2) Γ(1−s) ζ(1−s)
    const twoS = nPow(2, s);
    const piSm1 = nPow(Math.PI, C(s.re - 1, s.im));
    const sinTerm = Math.abs(s.im) < 1e-15
      ? C(sinPi(s.re / 2), 0)
      : csin(C((Math.PI * s.re) / 2, (Math.PI * s.im) / 2));
    const g = cgamma(C(1 - s.re, -s.im));
    const nm = chooseNM(C(1 - s.re, -s.im));
    const z = zetaEM(C(1 - s.re, -s.im), nm.N, nm.M);
    return cmul(cmul(cmul(twoS, piSm1), cmul(sinTerm, g)), z);
  }

  function zeta(s) {
    if (!s || !isFinite(s.re) || !isFinite(s.im)) return C(NaN, NaN);
    if (Math.hypot(s.re - 1, s.im) < 1e-14) return C(Infinity, 0);
    if (Math.hypot(s.re, s.im) < 1e-14) return C(-0.5, 0);
    if (isTrivialZero(s)) return C(0, 0);

    // ζ(σ − it) = conjugate ζ(σ + it) for real σ.
    if (s.im < 0) {
      const z = zeta(C(s.re, -s.im));
      return C(z.re, -z.im);
    }

    // Euler–Maclaurin is accurate through a wide strip; use the
    // functional equation only farther left, where EM terms grow.
    if (s.re < -3) return zetaFunctional(s);

    if (Math.abs(s.re - 0.5) < 1e-12 && s.im > 2500) return zetaCriticalRS(s.im);

    const nm = chooseNM(s);
    return zetaEM(s, nm.N, nm.M);
  }

  function hardyZ(t) {
    if (!isFinite(t)) return NaN;
    if (t < 0) return hardyZ(-t);
    if (t > 2500) return hardyZPositive(t);
    const z = zeta(C(0.5, t));
    const th = hardyTheta(t);
    const rot = cexp(C(0, th));
    return cmul(rot, z).re;
  }

  const KNOWN_ZEROS = [
    14.134725141734694,
    21.022039638771555,
    25.010857580145688,
    30.424876125859513,
    32.93506158773919,
    37.58617815882567,
    40.918719012147495,
    43.327073280914999,
    48.00515088116716,
    49.7738324776723,
    52.97032147771446,
    56.44624769706339,
    59.34704400260235,
    60.83177852460981,
    65.1125440480816,
    67.07981052949417,
    69.54640171117398,
    72.0671576744819,
    75.70469069908393,
    77.1448400688748,
    79.33737502024937,
    82.91038085408603,
    84.73549298051705,
    87.42527461312523,
    88.80911120763446,
    92.49189927055849,
    94.65134404051989,
    95.87063422824531,
    98.83119421819369,
    101.31785100573139,
  ];

  const api = {
    C: C,
    zeta: zeta,
    hardyZ: hardyZ,
    hardyTheta: hardyTheta,
    cabs: cabs,
    carg: carg,
    KNOWN_ZEROS: KNOWN_ZEROS,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.RiemannZeta = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
