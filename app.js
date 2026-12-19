(function () {
  "use strict";

  const Z = window.RiemannZeta;
  const canvas = document.getElementById("plot");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const formulaBox = document.getElementById("formulaBox");
  const modeNote = document.getElementById("modeNote");

  const sigmaEl = document.getElementById("sigma");
  const sigMinEl = document.getElementById("sigMin");
  const sigMaxEl = document.getElementById("sigMax");
  const imMinEl = document.getElementById("imMin");
  const imMaxEl = document.getElementById("imMax");
  const fragmentEl = document.getElementById("fragment3d");
  const controls2dEl = document.getElementById("controls2d");
  const controlsTEl = document.getElementById("controlsT");
  const animControlsEl = document.getElementById("animControls");
  const stepsNoteEl = document.getElementById("stepsNote");
  const tMinEl = document.getElementById("tMin");
  const hintEl = document.getElementById("hint");
  const tMaxEl = document.getElementById("tMax");
  const tSliderEl = document.getElementById("tSlider");
  const stepsEl = document.getElementById("steps");
  const speedEl = document.getElementById("speed");
  const playBtn = document.getElementById("playBtn");
  const showZerosEl = document.getElementById("showZeros");
  const equalAspectEl = document.getElementById("equalAspect");
  const logRadiusEl = document.getElementById("logRadius");
  const logRadiusCheckEl = document.getElementById("logRadiusCheck");

  const state = {
    mode: "complex",
    sigma: 0.5,
    sigMin: -3,
    sigMax: 3,
    imMin: -25,
    imMax: 25,
    tMin: 0,
    tMax: 40,
    tNow: 40,
    steps: 2000,
    playing: false,
    speed: 1,
    showZeros: true,
    equalAspect: true,
    logRadius: false,
    samples: [],
    view: null,
    symlog: false,
    logMag: false,
    domainImage: null,
    domainKey: "",
    surface: null,
    surfaceKey: "",
    cam3d: { yaw: -0.7, pitch: 0.68, zoom: 1 },
    dragging: false,
    lastX: 0,
    lastY: 0,
    hover: null,
  };

  const NOTES = {
    complex:
      "Each point is ζ(σ + it) in the complex plane. Turn on Log-radius scale when |ζ| spans many orders of magnitude, so values such as ζ(−19) ≈ 26.46 stay visible away from the origin. The blue marker is the t-minimum value. On the critical line σ = ½ the curve passes through the origin at the nontrivial zeros.",
    magnitude:
      "|ζ(σ + it)| against height t. A log scale is used when the magnitude spans many orders. Zeros appear as dips to zero when σ = ½.",
    reim:
      "Real and imaginary parts of ζ(σ + it). A symmetric log scale is used when the values span many orders. A zero occurs only when both curves cross zero together.",
    hardy:
      "Hardy’s function Z(t) is real-valued and has the same zeros as ζ(½ + it). Sign changes mark the critical zeros.",
    domain:
      "Domain coloring of ζ(s): hue is arg ζ(s), brightness follows |ζ(s)|. Zeros are dark; the pole at s = 1 is bright. The vertical line is Re(s) = σ.",
    re3d:
      "3D graph of Re ζ(s) over the chosen complex-plane fragment. Set the Re(s) and Im(s) limits, then drag to rotate or scroll to zoom.",
    im3d:
      "3D graph of Im ζ(s) over the chosen complex-plane fragment. Set the Re(s) and Im(s) limits, then drag to rotate or scroll to zoom.",
  };

  function is3d() {
    return state.mode === "re3d" || state.mode === "im3d";
  }

  function fmt(x, digits) {
    if (!isFinite(x)) return "∞";
    const d = digits == null ? 4 : digits;
    const ax = Math.abs(x);
    if (ax !== 0 && (ax < 1e-3 || ax >= 1e4)) return x.toExponential(3);
    return x.toFixed(d);
  }

  function fmtComplex(z) {
    const sign = z.im < 0 ? "−" : "+";
    return fmt(z.re) + " " + sign + " " + fmt(Math.abs(z.im)) + "i";
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.domainImage = null;
    draw();
  }

  function plotSize() {
    const rect = canvas.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }

  function sampleCount() {
    return Math.max(50, Math.min(250000, Math.round(state.steps)));
  }

  function samplePath() {
    const t0 = state.tMin;
    const t1 = state.tMax;
    const span = Math.max(1e-9, t1 - t0);
    const n = sampleCount();
    const samples = [];
    for (let i = 0; i <= n; i++) {
      const t = t0 + (span * i) / n;
      const s = Z.C(state.sigma, t);
      let z = Z.zeta(s);
      if (!isFinite(z.re) || !isFinite(z.im)) z = Z.C(NaN, NaN);
      samples.push({ t: t, s: s, z: z, abs: Z.cabs(z) });
    }
    state.samples = samples;
  }

  function finiteSamples(samples) {
    return samples.filter(function (p) { return isFinite(p.abs); });
  }

  function zerosInRange(tLo, tHi) {
    const zeros = [];
    Z.KNOWN_ZEROS.forEach(function (t) {
      if (t >= tLo && t <= tHi) zeros.push(t);
      if (-t >= tLo && -t <= tHi) zeros.push(-t);
    });
    if (Math.abs(state.sigma - 0.5) < 1e-9) {
      const samples = state.samples;
      for (let i = 1; i < samples.length - 1; i++) {
        const a = samples[i - 1], b = samples[i], c = samples[i + 1];
        if (!isFinite(b.abs)) continue;
        if (b.t < tLo || b.t > tHi) continue;
        if (b.abs <= a.abs && b.abs <= c.abs && b.abs < 0.08) {
          const already = zeros.some(function (z) { return Math.abs(z - b.t) < 0.4; });
          if (!already) zeros.push(b.t);
        }
      }
    }
    return zeros;
  }

  function visibleSamples() {
    if (!state.playing && state.tNow >= state.tMax) return state.samples;
    return state.samples.filter(function (p) { return p.t <= state.tNow + 1e-9; });
  }

  function boundsOf(samples, accessors) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    samples.forEach(function (p) {
      accessors.forEach(function (acc) {
        const v = acc(p);
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      });
    });
    if (!isFinite(minX)) {
      minX = -1; maxX = 1; minY = -1; maxY = 1;
    }
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function fitView(bounds, pad, equal) {
    const size = plotSize();
    const dx = Math.max(1e-6, bounds.maxX - bounds.minX);
    const dy = Math.max(1e-6, bounds.maxY - bounds.minY);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    let sx = (size.w * (1 - 2 * pad)) / dx;
    let sy = (size.h * (1 - 2 * pad)) / dy;
    if (equal) {
      const s = Math.min(sx, sy);
      sx = s;
      sy = s;
    }
    return { cx: cx, cy: cy, sx: sx, sy: sy };
  }

  function maxSampleAbs() {
    let maxAbs = 0;
    finiteSamples(state.samples).forEach(function (p) {
      if (p.abs > maxAbs) maxAbs = p.abs;
    });
    return maxAbs;
  }

  function updateScaleMode() {
    const wide = maxSampleAbs() > 80;
    state.symlog = state.mode === "complex" ? state.logRadius : state.mode === "reim" && wide;
    state.logMag = state.mode === "magnitude" && wide;
  }

  function symlog(v) {
    if (!isFinite(v)) return v;
    return Math.sign(v) * Math.log10(1 + Math.abs(v));
  }

  function symexp(u) {
    if (!isFinite(u)) return u;
    return Math.sign(u) * (Math.pow(10, Math.abs(u)) - 1);
  }

  function logRadius(x, y) {
    const r = Math.hypot(x, y);
    if (r < 1e-18) return { x: 0, y: 0 };
    const rp = Math.log10(1 + r);
    return { x: (x / r) * rp, y: (y / r) * rp };
  }

  function expRadius(x, y) {
    const rp = Math.hypot(x, y);
    if (rp < 1e-18) return { x: 0, y: 0 };
    const r = Math.pow(10, rp) - 1;
    return { x: (x / rp) * r, y: (y / rp) * r };
  }

  function toPlotCoords(x, y) {
    if (state.mode === "complex" && state.symlog) return logRadius(x, y);
    if (state.mode === "magnitude" && state.logMag) return { x: x, y: Math.log10(Math.max(y, 1e-18)) };
    if (state.mode === "reim" && state.symlog) return { x: x, y: symlog(y) };
    return { x: x, y: y };
  }

  function fromPlotCoords(x, y) {
    if (state.mode === "complex" && state.symlog) return expRadius(x, y);
    if (state.mode === "magnitude" && state.logMag) return { x: x, y: Math.pow(10, y) };
    if (state.mode === "reim" && state.symlog) return { x: x, y: symexp(y) };
    return { x: x, y: y };
  }

  function defaultView() {
    updateScaleMode();
    if (state.mode === "complex") {
      const b = boundsOf(finiteSamples(state.samples), [function (p) {
        return toPlotCoords(p.z.re, p.z.im);
      }]);
      const originPad = state.symlog ? 0.15 : 0.4;
      b.minX = Math.min(b.minX, -originPad);
      b.maxX = Math.max(b.maxX, originPad);
      b.minY = Math.min(b.minY, -originPad);
      b.maxY = Math.max(b.maxY, originPad);
      return fitView(b, 0.12, state.equalAspect);
    }
    if (state.mode === "domain") {
      return fitView({ minX: -4.2, maxX: 4.2, minY: -32, maxY: 32 }, 0.08, false);
    }
    if (state.mode === "hardy") {
      const vals = [];
      const t0 = state.tMin, t1 = state.tMax;
      const n = 400;
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i <= n; i++) {
        const t = t0 + ((t1 - t0) * i) / n;
        const y = Z.hardyZ(t);
        vals.push(y);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const m = Math.max(1.2, Math.abs(minY), Math.abs(maxY)) * 1.15;
      return fitView({ minX: t0, maxX: t1, minY: -m, maxY: m }, 0.1, false);
    }
    if (state.mode === "magnitude") {
      if (state.logMag) {
        let minY = Infinity, maxY = -Infinity;
        finiteSamples(state.samples).forEach(function (p) {
          const y = Math.log10(Math.max(p.abs, 1e-18));
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        });
        if (!isFinite(minY)) { minY = -1; maxY = 1; }
        const pad = Math.max(0.15, (maxY - minY) * 0.12);
        return fitView({ minX: state.tMin, maxX: state.tMax, minY: minY - pad, maxY: maxY + pad }, 0.1, false);
      }
      let maxY = 0.5;
      finiteSamples(state.samples).forEach(function (p) { if (p.abs > maxY) maxY = p.abs; });
      return fitView({ minX: state.tMin, maxX: state.tMax, minY: 0, maxY: maxY * 1.12 }, 0.1, false);
    }
    let minY = Infinity, maxY = -Infinity;
    finiteSamples(state.samples).forEach(function (p) {
      const a = toPlotCoords(0, p.z.re);
      const b = toPlotCoords(0, p.z.im);
      minY = Math.min(minY, a.y, b.y);
      maxY = Math.max(maxY, a.y, b.y);
    });
    const padY = Math.max(state.symlog ? 0.15 : 0.3, (maxY - minY) * 0.12);
    return fitView({ minX: state.tMin, maxX: state.tMax, minY: minY - padY, maxY: maxY + padY }, 0.1, false);
  }

  function screenToPlot(x, y) {
    const size = plotSize();
    const v = state.view;
    return {
      x: v.cx + (x - size.w / 2) / v.sx,
      y: v.cy - (y - size.h / 2) / v.sy,
    };
  }

  function worldToScreen(x, y) {
    const size = plotSize();
    const v = state.view;
    const p = toPlotCoords(x, y);
    return {
      x: size.w / 2 + (p.x - v.cx) * v.sx,
      y: size.h / 2 - (p.y - v.cy) * v.sy,
    };
  }

  function screenToWorld(x, y) {
    const p = screenToPlot(x, y);
    return fromPlotCoords(p.x, p.y);
  }

  function clear() {
    const size = plotSize();
    ctx.clearRect(0, 0, size.w, size.h);
  }

  function decadeTicks(minV, maxV, axisScale) {
    const ticks = [0];
    const maxAbs = Math.max(Math.abs(minV), Math.abs(maxV), 1);
    const kMax = Math.ceil(Math.log10(maxAbs));
    const step = Math.max(1, Math.ceil(56 / Math.max(axisScale || 1, 1)));
    for (let k = 0; k <= kMax; k += step) {
      const v = Math.pow(10, k);
      if (v <= maxV && v >= minV) ticks.push(v);
      if (-v <= maxV && -v >= minV) ticks.push(-v);
    }
    return ticks;
  }

  function drawSymlogGrid(xLabel, yLabel, xIsLinear) {
    const size = plotSize();
    const p0 = screenToPlot(0, size.h);
    const p1 = screenToPlot(size.w, 0);
    const w0 = fromPlotCoords(p0.x, p0.y);
    const w1 = fromPlotCoords(p1.x, p1.y);
    const xTicks = xIsLinear ? null : decadeTicks(Math.min(w0.x, w1.x), Math.max(w0.x, w1.x), state.view.sx);
    const yTicks = decadeTicks(Math.min(w0.y, w1.y), Math.max(w0.y, w1.y), state.view.sy).filter(function (y) {
      return !(state.logMag && y <= 0);
    });

    ctx.save();
    ctx.strokeStyle = "rgba(244,233,255,0.08)";
    ctx.fillStyle = "rgba(244,233,255,0.55)";
    ctx.lineWidth = 1;
    ctx.font = "11px sans-serif";

    if (xIsLinear) {
      const sx = niceStep(w1.x - w0.x);
      for (let x = Math.ceil(w0.x / sx) * sx; x <= w1.x; x += sx) {
        const p = worldToScreen(x, 0);
        ctx.beginPath();
        ctx.moveTo(p.x, 0);
        ctx.lineTo(p.x, size.h);
        ctx.stroke();
        ctx.fillText(fmt(x, 2), p.x + 4, size.h - 8);
      }
    } else {
      xTicks.forEach(function (x) {
        const p = worldToScreen(x, 0);
        ctx.beginPath();
        ctx.moveTo(p.x, 0);
        ctx.lineTo(p.x, size.h);
        ctx.stroke();
        ctx.fillText(fmt(x, 2), p.x + 4, size.h - 8);
      });
    }
    yTicks.forEach(function (y) {
      const p = worldToScreen(xIsLinear ? w0.x : 0, y);
      ctx.beginPath();
      ctx.moveTo(0, p.y);
      ctx.lineTo(size.w, p.y);
      ctx.stroke();
      ctx.fillText(fmt(y, 2), 8, p.y - 4);
    });

    const origin = worldToScreen(0, 0);
    ctx.strokeStyle = "rgba(244,233,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(size.w, origin.y);
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, size.h);
    ctx.stroke();

    ctx.fillStyle = "rgba(244,233,255,0.75)";
    ctx.fillText(xLabel, size.w - 78, origin.y - 8);
    ctx.fillText(yLabel, origin.x + 8, 16);
    ctx.restore();
  }

  function drawLogRadiusGrid() {
    const size = plotSize();
    const o = worldToScreen(0, 0);
    const corners = [
      screenToWorld(0, 0),
      screenToWorld(size.w, 0),
      screenToWorld(0, size.h),
      screenToWorld(size.w, size.h),
    ];
    let maxR = 1;
    corners.forEach(function (p) {
      maxR = Math.max(maxR, Math.hypot(p.x, p.y));
    });
    const kMax = Math.ceil(Math.log10(maxR));

    ctx.save();
    ctx.strokeStyle = "rgba(244,233,255,0.12)";
    ctx.fillStyle = "rgba(244,233,255,0.55)";
    ctx.lineWidth = 1;
    ctx.font = "11px sans-serif";
    let lastLabelR = -Infinity;
    for (let k = 0; k <= kMax; k++) {
      const r = Math.pow(10, k);
      const edge = worldToScreen(r, 0);
      const radius = Math.hypot(edge.x - o.x, edge.y - o.y);
      if (radius < 10) continue;
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const ang = (i / 72) * Math.PI * 2;
        const p = worldToScreen(r * Math.cos(ang), r * Math.sin(ang));
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      if (radius - lastLabelR >= 48) {
        const top = worldToScreen(0, r);
        ctx.fillText("|ζ|=" + fmt(r, 0), top.x + 6, top.y + 12);
        lastLabelR = radius;
      }
    }

    ctx.strokeStyle = "rgba(244,233,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(0, o.y);
    ctx.lineTo(size.w, o.y);
    ctx.moveTo(o.x, 0);
    ctx.lineTo(o.x, size.h);
    ctx.stroke();

    ctx.fillStyle = "rgba(244,233,255,0.75)";
    ctx.fillText("Re ζ, log |ζ|", size.w - 92, o.y - 8);
    ctx.fillText("Im ζ, log |ζ|", o.x + 8, 16);
    ctx.restore();
  }

  function drawAxesComplex() {
    if (state.symlog) drawLogRadiusGrid();
    else drawGridCartesian("Re ζ", "Im ζ");
    const o = worldToScreen(0, 0);
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(o.x, o.y, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function markPathStart(samples, pointOf) {
    if (!samples.length) return;
    const first = samples[0];
    const pt = pointOf(first);
    if (!isFinite(pt.x) || !isFinite(pt.y)) return;
    const p = worldToScreen(pt.x, pt.y);
    ctx.save();
    ctx.fillStyle = "#9ad7ff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(244,233,255,0.92)";
    ctx.font = "12px sans-serif";
    const label = "t = " + fmt(first.t, 2) + "   ζ = " + fmtComplex(first.z);
    ctx.fillText(label, Math.min(p.x + 8, plotSize().w - 210), Math.max(18, p.y - 14));
    ctx.restore();
  }

  function niceStep(span) {
    const raw = span / 6;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / pow;
    if (n < 1.5) return pow;
    if (n < 3.5) return 2 * pow;
    if (n < 7.5) return 5 * pow;
    return 10 * pow;
  }

  function drawGridCartesian(xLabel, yLabel) {
    const size = plotSize();
    const v = state.view;
    const x0 = v.cx - size.w / (2 * v.sx);
    const x1 = v.cx + size.w / (2 * v.sx);
    const y0 = v.cy - size.h / (2 * v.sy);
    const y1 = v.cy + size.h / (2 * v.sy);
    const sx = niceStep(x1 - x0);
    const sy = niceStep(y1 - y0);

    ctx.save();
    ctx.strokeStyle = "rgba(244,233,255,0.08)";
    ctx.fillStyle = "rgba(244,233,255,0.55)";
    ctx.lineWidth = 1;
    ctx.font = "11px sans-serif";

    for (let x = Math.ceil(x0 / sx) * sx; x <= x1; x += sx) {
      const p = worldToScreen(x, 0);
      ctx.beginPath();
      ctx.moveTo(p.x, 0);
      ctx.lineTo(p.x, size.h);
      ctx.stroke();
      ctx.fillText(fmt(x, 2), p.x + 4, size.h - 8);
    }
    for (let y = Math.ceil(y0 / sy) * sy; y <= y1; y += sy) {
      const p = worldToScreen(0, y);
      ctx.beginPath();
      ctx.moveTo(0, p.y);
      ctx.lineTo(size.w, p.y);
      ctx.stroke();
      ctx.fillText(fmt(y, 2), 8, p.y - 4);
    }

    const origin = worldToScreen(0, 0);
    ctx.strokeStyle = "rgba(244,233,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(size.w, origin.y);
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, size.h);
    ctx.stroke();

    ctx.fillStyle = "rgba(244,233,255,0.75)";
    ctx.fillText(xLabel, size.w - 28, origin.y - 8);
    ctx.fillText(yLabel, origin.x + 8, 16);
    ctx.restore();
  }

  function curveColor(u) {
    const a = [255, 125, 154];
    const b = [255, 179, 138];
    const c = [255, 227, 176];
    let p, q, t;
    if (u < 0.5) {
      t = u / 0.5; p = a; q = b;
    } else {
      t = (u - 0.5) / 0.5; p = b; q = c;
    }
    const r = Math.round(p[0] + (q[0] - p[0]) * t);
    const g = Math.round(p[1] + (q[1] - p[1]) * t);
    const bl = Math.round(p[2] + (q[2] - p[2]) * t);
    return "rgb(" + r + "," + g + "," + bl + ")";
  }

  function drawComplex() {
    drawAxesComplex();
    const samples = visibleSamples();
    if (samples.length < 2) return;
    const t0 = samples[0].t;
    const t1 = samples[samples.length - 1].t;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = 2.4;
    for (let i = 1; i < samples.length; i++) {
      if (!isFinite(samples[i - 1].abs) || !isFinite(samples[i].abs)) continue;
      const a = worldToScreen(samples[i - 1].z.re, samples[i - 1].z.im);
      const b = worldToScreen(samples[i].z.re, samples[i].z.im);
      const u = (samples[i].t - t0) / Math.max(1e-9, t1 - t0);
      ctx.strokeStyle = curveColor(u);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    if (state.showZeros && Math.abs(state.sigma - 0.5) < 1e-9) {
      if (zerosInRange(state.tMin, state.tNow).length) {
        const o = worldToScreen(0, 0);
        ctx.fillStyle = "#fff6d8";
        ctx.beginPath();
        ctx.arc(o.x, o.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const last = samples[samples.length - 1];
    const p = worldToScreen(last.z.re, last.z.im);
    ctx.fillStyle = "#fff8ea";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    markPathStart(samples, function (s) { return { x: s.z.re, y: s.z.im }; });
  }

  function drawPolyline(points, color, width) {
    if (points.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let started = false;
    points.forEach(function (pt) {
      if (!isFinite(pt.x) || !isFinite(pt.y)) {
        started = false;
        return;
      }
      const p = worldToScreen(pt.x, pt.y);
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  function markZeroLines() {
    if (!state.showZeros) return;
    ctx.save();
    ctx.strokeStyle = "rgba(255, 227, 176, 0.28)";
    ctx.setLineDash([4, 5]);
    zerosInRange(state.tMin, state.tMax).forEach(function (t) {
      const a = worldToScreen(t, 0);
      ctx.beginPath();
      ctx.moveTo(a.x, 0);
      ctx.lineTo(a.x, plotSize().h);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawMagnitude() {
    if (state.logMag) drawSymlogGrid("t", "|ζ|, log", true);
    else drawGridCartesian("t", "|ζ|");
    markZeroLines();
    const samples = visibleSamples();
    drawPolyline(samples.map(function (p) { return { x: p.t, y: p.abs }; }), "#ffb38a", 2.2);
    markPathStart(samples, function (s) { return { x: s.t, y: s.abs }; });
  }

  function drawReIm() {
    if (state.symlog) drawSymlogGrid("t", "symlog", true);
    else drawGridCartesian("t", "value");
    markZeroLines();
    const samples = visibleSamples();
    drawPolyline(samples.map(function (p) { return { x: p.t, y: p.z.re }; }), "#ff7d9a", 2.1);
    drawPolyline(samples.map(function (p) { return { x: p.t, y: p.z.im }; }), "#9ad7ff", 2.1);
    ctx.save();
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#ff7d9a";
    ctx.fillText("Re ζ", 16, 36);
    ctx.fillStyle = "#9ad7ff";
    ctx.fillText("Im ζ", 64, 36);
    ctx.restore();
    markPathStart(samples, function (s) { return { x: s.t, y: s.z.re }; });
  }

  function drawHardy() {
    drawGridCartesian("t", "Z(t)");
    markZeroLines();
    const tEnd = Math.min(state.tNow, state.tMax);
    const pts = [];
    const nFull = sampleCount();
    const span = Math.max(1e-9, state.tMax - state.tMin);
    const n = Math.max(1, Math.round(nFull * (tEnd - state.tMin) / span));
    for (let i = 0; i <= n; i++) {
      const t = state.tMin + ((tEnd - state.tMin) * i) / n;
      pts.push({ x: t, y: Z.hardyZ(t) });
    }
    drawPolyline(pts, "#ffe3b0", 2.2);
  }

  function domainColor(z) {
    const mag = Z.cabs(z);
    if (!isFinite(mag)) return [255, 255, 255];
    const arg = Z.carg(z);
    const h = (arg + Math.PI) / (2 * Math.PI);
    const rings = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(Math.PI * 2 * Math.log2(mag + 1e-12)));
    let v = 0.18 + 0.82 * rings;
    v *= 1 - Math.exp(-mag * 7);
    v = Math.min(1, v + 0.25 * (1 - Math.exp(-mag / 8)));
    return hsv(h, 0.72, v);
  }

  function hsv(h, s, v) {
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    let r, g, b;
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      default: r = v; g = p; b = q; break;
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function renderDomain() {
    const size = plotSize();
    const key = [size.w, size.h, state.view.cx, state.view.cy, state.view.sx, state.view.sy].join(":");
    if (state.domainImage && state.domainKey === key) return state.domainImage;

    const w = Math.max(1, Math.round(size.w));
    const h = Math.max(1, Math.round(size.h));
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const octx = off.getContext("2d");
    const img = octx.createImageData(w, h);
    const data = img.data;
    const step = w > 900 ? 2 : 1;

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const world = screenToWorld(x + 0.5, y + 0.5);
        const z = Z.zeta(Z.C(world.x, world.y));
        const rgb = domainColor(z);
        for (let dy = 0; dy < step && y + dy < h; dy++) {
          for (let dx = 0; dx < step && x + dx < w; dx++) {
            const i = 4 * ((y + dy) * w + (x + dx));
            data[i] = rgb[0];
            data[i + 1] = rgb[1];
            data[i + 2] = rgb[2];
            data[i + 3] = 255;
          }
        }
      }
    }
    octx.putImageData(img, 0, 0);
    state.domainImage = off;
    state.domainKey = key;
    return off;
  }

  function drawDomain() {
    const size = plotSize();
    const img = renderDomain();
    ctx.drawImage(img, 0, 0, size.w, size.h);

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.2;
    const origin = worldToScreen(0, 0);
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(size.w, origin.y);
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, size.h);
    ctx.stroke();

    const lineA = worldToScreen(state.sigma, -1e6);
    ctx.strokeStyle = "rgba(255, 227, 176, 0.95)";
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(lineA.x, 0);
    ctx.lineTo(lineA.x, size.h);
    ctx.stroke();
    ctx.setLineDash([]);

    const pole = worldToScreen(1, 0);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(pole.x, pole.y, 3.5, 0, Math.PI * 2);
    ctx.fill();

    if (state.showZeros) {
      ctx.fillStyle = "#140824";
      Z.KNOWN_ZEROS.forEach(function (t) {
        [t, -t].forEach(function (yy) {
          const p = worldToScreen(0.5, yy);
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
          ctx.fill();
        });
      });
    }

    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = "12px sans-serif";
    ctx.fillText("Re s", size.w - 40, origin.y - 8);
    ctx.fillText("Im s", origin.x + 8, 16);
    ctx.restore();
  }

  function surfaceGrid() {
    return Math.max(28, Math.min(120, Math.round(Math.sqrt(state.steps) * 1.8)));
  }

  function buildSurface() {
    const n = surfaceGrid();
    const key = [state.mode, state.sigMin, state.sigMax, state.imMin, state.imMax, n].join(":");
    if (state.surface && state.surfaceKey === key) return state.surface;

    const nx = n;
    const ny = n;
    const pts = [];
    const heights = [];
    for (let j = 0; j <= ny; j++) {
      const im = state.imMin + ((state.imMax - state.imMin) * j) / ny;
      for (let i = 0; i <= nx; i++) {
        const re = state.sigMin + ((state.sigMax - state.sigMin) * i) / nx;
        const z = Z.zeta(Z.C(re, im));
        let h = state.mode === "re3d" ? z.re : z.im;
        if (!isFinite(h)) h = NaN;
        pts.push({ re: re, im: im, h: h, z: z });
        if (isFinite(h)) heights.push(Math.abs(h));
      }
    }
    heights.sort(function (a, b) { return a - b; });
    const clip = Math.max(1.5, heights[Math.floor(heights.length * 0.96)] || 2);
    state.surface = { nx: nx, ny: ny, pts: pts, clip: clip };
    state.surfaceKey = key;
    return state.surface;
  }

  function project3d(x, y, z) {
    const cam = state.cam3d;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const x1 = x * cy - y * sy;
    const y1 = x * sy + y * cy;
    const y2 = y1 * cp - z * sp;
    const z2 = y1 * sp + z * cp;
    const size = plotSize();
    const scale = Math.min(size.w, size.h) * 0.36 * cam.zoom;
    return {
      x: size.w / 2 + x1 * scale,
      y: size.h / 2 - z2 * scale,
      depth: y2,
    };
  }

  function normCoord(v, a, b) {
    return ((v - a) / Math.max(1e-9, b - a)) * 2 - 1;
  }

  function heightColor(h, clip, light) {
    const u = Math.max(-1, Math.min(1, h / clip));
    let r, g, b;
    if (u >= 0) {
      r = 255;
      g = Math.round(227 - 90 * u);
      b = Math.round(176 - 80 * u);
    } else {
      r = Math.round(154 + 70 * u);
      g = Math.round(196 + 40 * u);
      b = 255;
    }
    const k = 0.38 + 0.62 * light;
    return "rgb(" + Math.round(r * k) + "," + Math.round(g * k) + "," + Math.round(b * k) + ")";
  }

  function drawSurface3d() {
    const surf = buildSurface();
    const faces = [];
    const stride = surf.nx + 1;

    function vertex(i, j) {
      const p = surf.pts[j * stride + i];
      const h = isFinite(p.h) ? Math.max(-surf.clip, Math.min(surf.clip, p.h)) : 0;
      return {
        x: normCoord(p.re, state.sigMin, state.sigMax),
        y: normCoord(p.im, state.imMin, state.imMax),
        z: (h / surf.clip) * 0.72,
        h: h,
        raw: p,
      };
    }

    for (let j = 0; j < surf.ny; j++) {
      for (let i = 0; i < surf.nx; i++) {
        const a = vertex(i, j);
        const b = vertex(i + 1, j);
        const c = vertex(i + 1, j + 1);
        const d = vertex(i, j + 1);
        if (![a, b, c, d].every(function (v) { return isFinite(v.raw.h); })) continue;
        const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
        const vx = d.x - a.x, vy = d.y - a.y, vz = d.z - a.z;
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        const light = Math.max(0.18, nx * 0.35 + ny * -0.25 + nz * 0.9);
        const pa = project3d(a.x, a.y, a.z);
        const pb = project3d(b.x, b.y, b.z);
        const pc = project3d(c.x, c.y, c.z);
        const pd = project3d(d.x, d.y, d.z);
        faces.push({
          pts: [pa, pb, pc, pd],
          depth: (pa.depth + pb.depth + pc.depth + pd.depth) / 4,
          color: heightColor((a.h + b.h + c.h + d.h) / 4, surf.clip, light),
        });
      }
    }

    faces.sort(function (f, g) { return f.depth - g.depth; });
    ctx.save();
    faces.forEach(function (f) {
      ctx.beginPath();
      ctx.moveTo(f.pts[0].x, f.pts[0].y);
      ctx.lineTo(f.pts[1].x, f.pts[1].y);
      ctx.lineTo(f.pts[2].x, f.pts[2].y);
      ctx.lineTo(f.pts[3].x, f.pts[3].y);
      ctx.closePath();
      ctx.fillStyle = f.color;
      ctx.fill();
      ctx.strokeStyle = "rgba(20,8,36,0.18)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
    });

    const axis = [
      [{ x: -1, y: -1, z: -0.78 }, { x: 1.15, y: -1, z: -0.78 }, "Re s"],
      [{ x: -1, y: -1, z: -0.78 }, { x: -1, y: 1.15, z: -0.78 }, "Im s"],
      [{ x: -1, y: -1, z: -0.78 }, { x: -1, y: -1, z: 0.95 }, state.mode === "re3d" ? "Re ζ" : "Im ζ"],
    ];
    ctx.strokeStyle = "rgba(244,233,255,0.7)";
    ctx.fillStyle = "rgba(244,233,255,0.85)";
    ctx.font = "12px sans-serif";
    ctx.lineWidth = 1.2;
    axis.forEach(function (ax) {
      const p0 = project3d(ax[0].x, ax[0].y, ax[0].z);
      const p1 = project3d(ax[1].x, ax[1].y, ax[1].z);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.fillText(ax[2], p1.x + 4, p1.y - 4);
    });
    ctx.restore();
  }

  function updateFormula() {
    if (state.mode === "hardy") {
      formulaBox.textContent = "Z(t) = 0";
    } else if (state.mode === "domain" || is3d()) {
      formulaBox.textContent = state.mode === "re3d" ? "Re ζ(s)" : state.mode === "im3d" ? "Im ζ(s)" : "ζ(s) = 0";
    } else if (Math.abs(state.sigma - 0.5) < 1e-12) {
      formulaBox.textContent = "ζ(½ + it)";
    } else {
      formulaBox.textContent = "ζ(" + fmt(state.sigma, 4) + " + it)";
    }
  }

  function updateReadout(s, z) {
    document.getElementById("sVal").textContent = fmtComplex(s);
    document.getElementById("zVal").textContent = fmtComplex(z);
    document.getElementById("absVal").textContent = fmt(Z.cabs(z), 5);
  }

  function draw() {
    if (!state.view) state.view = defaultView();
    clear();
    if (state.mode === "complex") drawComplex();
    else if (state.mode === "magnitude") drawMagnitude();
    else if (state.mode === "reim") drawReIm();
    else if (state.mode === "hardy") drawHardy();
    else if (is3d()) drawSurface3d();
    else drawDomain();
    updateFormula();
    modeNote.textContent = NOTES[state.mode];
    hintEl.textContent = is3d()
      ? "Drag to rotate · scroll to zoom · double-click to reset"
      : "Drag to pan · scroll to zoom · double-click to reset";
  }

  function recompute(resetView) {
    samplePath();
    updateScaleMode();
    if (resetView || !state.view) state.view = defaultView();
    if (state.mode === "domain") state.domainImage = null;
    if (is3d()) state.surface = null;
    const last = state.samples[state.samples.length - 1];
    if (last) updateReadout(last.s, last.z);
    draw();
  }

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll("#modeNav button").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    const domain = mode === "domain";
    const surface = mode === "re3d" || mode === "im3d";
    tMinEl.disabled = domain;
    tMaxEl.disabled = domain;
    tSliderEl.disabled = domain;
    stepsEl.disabled = domain;
    sigmaEl.disabled = mode === "hardy";
    fragmentEl.hidden = !surface;
    logRadiusCheckEl.hidden = mode !== "complex";
    controls2dEl.hidden = surface;
    controlsTEl.hidden = surface;
    animControlsEl.hidden = surface;
    stepsNoteEl.textContent = surface
      ? "Minimum and maximum Re(s) and Im(s) may be negative. Increase Steps for a finer 3D surface."
      : "Type any real σ. Minimum t may be negative. Increase Steps for a smoother curve at large t.";
    playBtn.disabled = domain;
    document.getElementById("resetAnimBtn").disabled = domain;
    state.tNow = state.tMax;
    state.playing = false;
    playBtn.textContent = "Play";
    playBtn.classList.remove("playing");
    hud.textContent = "Move over the plot to inspect values.";
    syncSlider();
    recompute(true);
  }

  function formatT(t) {
    const ax = Math.abs(t);
    if (ax >= 1000) return t.toFixed(1);
    if (ax >= 100) return t.toFixed(2);
    return t.toFixed(3);
  }

  function syncSlider() {
    const span = Math.max(1e-9, state.tMax - state.tMin);
    tSliderEl.min = String(state.tMin);
    tSliderEl.max = String(state.tMax);
    tSliderEl.step = String(Math.max(span / Math.max(state.steps, 1), 1e-6));
    tSliderEl.value = String(state.tNow);
    document.getElementById("tSliderOut").textContent = formatT(state.tNow);
  }

  function writeIdleValue(el, value) {
    if (document.activeElement === el) return;
    el.value = String(value);
  }

  function syncOutputs() {
    writeIdleValue(sigmaEl, state.sigma);
    writeIdleValue(sigMinEl, state.sigMin);
    writeIdleValue(sigMaxEl, state.sigMax);
    writeIdleValue(imMinEl, state.imMin);
    writeIdleValue(imMaxEl, state.imMax);
    writeIdleValue(tMinEl, state.tMin);
    writeIdleValue(tMaxEl, state.tMax);
    writeIdleValue(stepsEl, state.steps);
    syncSlider();
  }

  function readoutAt(t) {
    if (state.mode === "hardy") {
      updateReadout(Z.C(0.5, t), Z.zeta(Z.C(0.5, t)));
      return;
    }
    const s = Z.C(state.sigma, t);
    updateReadout(s, Z.zeta(s));
  }

  function readNumber(el) {
    const raw = String(el.value).trim();
    if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }

  let fieldTimer = 0;
  function applyFields() {
    const sigma = readNumber(sigmaEl);
    let sigMin = readNumber(sigMinEl);
    let sigMax = readNumber(sigMaxEl);
    let imMin = readNumber(imMinEl);
    let imMax = readNumber(imMaxEl);
    const tMin = readNumber(tMinEl);
    let tMax = readNumber(tMaxEl);
    const steps = readNumber(stepsEl);
    if (sigma == null || sigMin == null || sigMax == null || imMin == null || imMax == null || tMin == null || tMax == null || steps == null) return;
    if (tMax <= tMin) tMax = tMin + 1;
    if (sigMax <= sigMin) sigMax = sigMin + 0.5;
    if (imMax <= imMin) imMax = imMin + 0.5;
    state.sigma = sigma;
    state.sigMin = sigMin;
    state.sigMax = sigMax;
    state.imMin = imMin;
    state.imMax = imMax;
    state.tMin = tMin;
    state.tMax = tMax;
    state.steps = Math.max(50, Math.min(250000, Math.round(steps)));
    state.tNow = state.tMax;
    state.playing = false;
    playBtn.textContent = "Play";
    playBtn.classList.remove("playing");
    syncOutputs();
    recompute(true);
  }

  function scheduleApply() {
    clearTimeout(fieldTimer);
    fieldTimer = setTimeout(applyFields, 180);
  }

  let lastTs = 0;
  function tick(ts) {
    if (!state.playing) return;
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    const span = Math.max(1e-6, state.tMax - state.tMin);
    state.tNow += dt * (span / 6) * state.speed;
    if (state.tNow >= state.tMax) {
      state.tNow = state.tMax;
      state.playing = false;
      playBtn.textContent = "Play";
      playBtn.classList.remove("playing");
    }
    syncSlider();
    const vis = visibleSamples();
    const last = vis[vis.length - 1];
    if (last) updateReadout(last.s, last.z);
    draw();
    if (state.playing) requestAnimationFrame(tick);
  }

  document.getElementById("modeNav").addEventListener("click", function (e) {
    const btn = e.target.closest("button");
    if (btn) setMode(btn.dataset.mode);
  });

  document.querySelector(".presets").addEventListener("click", function (e) {
    const btn = e.target.closest("button");
    if (!btn) return;
    state.sigma = Number(btn.dataset.sigma);
    sigmaEl.value = String(state.sigma);
    applyFields();
  });

  [sigmaEl, sigMinEl, sigMaxEl, imMinEl, imMaxEl, tMinEl, tMaxEl, stepsEl].forEach(function (el) {
    el.addEventListener("input", scheduleApply);
    el.addEventListener("change", applyFields);
  });
  tSliderEl.addEventListener("input", function () {
    state.playing = false;
    playBtn.textContent = "Play";
    playBtn.classList.remove("playing");
    state.tNow = Number(tSliderEl.value);
    syncSlider();
    readoutAt(state.tNow);
    draw();
  });
  speedEl.addEventListener("input", function () {
    state.speed = Number(speedEl.value);
  });
  showZerosEl.addEventListener("change", function () {
    state.showZeros = showZerosEl.checked;
    draw();
  });
  equalAspectEl.addEventListener("change", function () {
    state.equalAspect = equalAspectEl.checked;
    if (state.mode === "complex") {
      state.view = defaultView();
      draw();
    }
  });
  logRadiusEl.addEventListener("change", function () {
    state.logRadius = logRadiusEl.checked;
    if (state.mode === "complex") {
      state.view = defaultView();
      draw();
    }
  });

  playBtn.addEventListener("click", function () {
    if (state.mode === "domain") return;
    if (state.playing) {
      state.playing = false;
      playBtn.textContent = "Play";
      playBtn.classList.remove("playing");
      return;
    }
    if (state.tNow >= state.tMax) state.tNow = state.tMin;
    syncSlider();
    state.playing = true;
    lastTs = 0;
    playBtn.textContent = "Pause";
    playBtn.classList.add("playing");
    requestAnimationFrame(tick);
  });

  document.getElementById("resetAnimBtn").addEventListener("click", function () {
    state.playing = false;
    state.tNow = state.tMin;
    playBtn.textContent = "Play";
    playBtn.classList.remove("playing");
    syncSlider();
    readoutAt(state.tNow);
    draw();
  });

  canvas.addEventListener("pointerdown", function (e) {
    state.dragging = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointerup", function () { state.dragging = false; });
  canvas.addEventListener("pointermove", function (e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (state.dragging) {
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      if (is3d()) {
        state.cam3d.yaw += dx * 0.01;
        state.cam3d.pitch = Math.max(-1.2, Math.min(1.2, state.cam3d.pitch + dy * 0.01));
        draw();
        return;
      }
      state.view.cx -= dx / state.view.sx;
      state.view.cy += dy / state.view.sy;
      if (state.mode === "domain") state.domainImage = null;
      draw();
      return;
    }
    inspect(x, y);
  });
  canvas.addEventListener("pointerleave", function () {
    hud.textContent = "Move over the plot to inspect values.";
  });
  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    if (is3d()) {
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      state.cam3d.zoom = Math.max(0.25, Math.min(8, state.cam3d.zoom * factor));
      draw();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const before = screenToPlot(x, y);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    state.view.sx *= factor;
    state.view.sy *= factor;
    const after = screenToPlot(x, y);
    state.view.cx += before.x - after.x;
    state.view.cy += before.y - after.y;
    if (state.mode === "domain") state.domainImage = null;
    draw();
  }, { passive: false });
  canvas.addEventListener("dblclick", function () {
    if (is3d()) {
      state.cam3d = { yaw: -0.7, pitch: 0.68, zoom: 1 };
      draw();
      return;
    }
    state.view = defaultView();
    if (state.mode === "domain") state.domainImage = null;
    draw();
  });

  function inspect(x, y) {
    if (is3d()) {
      hud.textContent = "Drag to rotate the surface · scroll to zoom";
      return;
    }
    const w = screenToWorld(x, y);
    if (state.mode === "domain") {
      const s = Z.C(w.x, w.y);
      const z = Z.zeta(s);
      hud.textContent = "s = " + fmtComplex(s) + "    ζ(s) = " + fmtComplex(z) + "    |ζ| = " + fmt(Z.cabs(z), 4);
      updateReadout(s, z);
      return;
    }
    if (state.mode === "complex") {
      let best = null;
      let bestD = Infinity;
      visibleSamples().forEach(function (p) {
        const scr = worldToScreen(p.z.re, p.z.im);
        const d = Math.hypot(scr.x - x, scr.y - y);
        if (d < bestD) { bestD = d; best = p; }
      });
      if (best && bestD < 28) {
        hud.textContent = "t = " + fmt(best.t, 3) + "    ζ = " + fmtComplex(best.z) + "    |ζ| = " + fmt(best.abs, 4);
        updateReadout(best.s, best.z);
      } else {
        hud.textContent = "ζ-plane point " + fmt(w.x, 3) + " + " + fmt(w.y, 3) + "i";
      }
      return;
    }
    const t = w.x;
    if (t < state.tMin || t > state.tMax) {
      hud.textContent = "Move over the plot to inspect values.";
      return;
    }
    if (state.mode === "hardy") {
      const zval = Z.hardyZ(t);
      const z = Z.zeta(Z.C(0.5, t));
      hud.textContent = "t = " + fmt(t, 3) + "    Z(t) = " + fmt(zval, 5) + "    |ζ| = " + fmt(Z.cabs(z), 4);
      updateReadout(Z.C(0.5, t), z);
      return;
    }
    const s = Z.C(state.sigma, t);
    const z = Z.zeta(s);
    hud.textContent = "t = " + fmt(t, 3) + "    ζ = " + fmtComplex(z) + "    |ζ| = " + fmt(Z.cabs(z), 4);
    updateReadout(s, z);
  }

  window.addEventListener("resize", resize);
  syncOutputs();
  resize();
  recompute(true);
})();
