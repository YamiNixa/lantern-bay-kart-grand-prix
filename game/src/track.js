"use strict";
/* Lantern Bay Kart Grand Prix — track.js
   Owns the circuit geometry: a closed Catmull-Rom loop around the bay,
   the racing line, the start grid, the dirt shortcut across the hairpin,
   and where the lanterns / palms / cottages sit. No game state here. */
window.LBK = window.LBK || {};

LBK.util = {
  clamp: function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); },
  lerp: function (a, b, t) { return a + (b - a) * t; },
  // smallest signed difference between two angles, in (-PI, PI]
  angDiff: function (a, b) {
    var d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  },
  // deterministic RNG so scenery and demo scenes look the same every load
  rng: function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  },
  fmtTime: function (t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
  }
};

LBK.Track = (function () {
  var U = LBK.util;
  // Control points of the bay circuit, clockwise from the start straight.
  // The east side folds into a hairpin (points 4-5) that the shortcut cuts.
  var CTRL = [
    [-1050, -560], [-420, -760], [330, -740], [880, -560],
    [1260, -170], [850, 90], [1140, 520], [690, 900],
    [0, 1040], [-700, 900], [-1140, 460], [-920, -30], [-1260, -340]
  ];
  var N = 720;               // spline samples around the loop
  var WIDTH = 178;           // asphalt width in world px
  var samples = [];
  var scenery = [];
  var shortcut = null;

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  function buildSamples() {
    samples = [];
    var per = N / CTRL.length;
    for (var i = 0; i < N; i++) {
      var seg = Math.floor(i / per) % CTRL.length;
      var t = (i - seg * per) / per;
      var p = catmull(
        CTRL[(seg + CTRL.length - 1) % CTRL.length], CTRL[seg],
        CTRL[(seg + 1) % CTRL.length], CTRL[(seg + 2) % CTRL.length], t);
      samples.push({ x: p[0], y: p[1], tx: 1, ty: 0, nx: 0, ny: 1, curve: 0 });
    }
    for (var j = 0; j < N; j++) {
      var a = samples[(j + N - 4) % N], b = samples[(j + 4) % N], s = samples[j];
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      s.tx = dx / len; s.ty = dy / len;
      s.nx = -s.ty; s.ny = s.tx;
      var ahead = samples[(j + 26) % N];
      s.curve = Math.abs(U.angDiff(Math.atan2(ahead.ty, ahead.tx), Math.atan2(s.ty, s.tx)));
    }
  }

  function nearestIdx(x, y) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < N; i += 2) {
      var dx = samples[i].x - x, dy = samples[i].y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function buildShortcut() {
    // Dirt ramp cutting the east hairpin: leaves the asphalt on the way
    // out to the hairpin and rejoins on the climb south. Narrower than
    // the road and lined with boost pads, but a jam slick there hurts.
    var A = { x: 1065, y: -345 }, C = { x: 1145, y: -10 }, B = { x: 1010, y: 305 };
    var pts = [];
    for (var i = 0; i <= 60; i++) {
      var t = i / 60, u = 1 - t;
      pts.push({
        x: u * u * A.x + 2 * u * t * C.x + t * t * B.x,
        y: u * u * A.y + 2 * u * t * C.y + t * t * B.y, t: t
      });
    }
    shortcut = {
      pts: pts, width: 108,
      idxA: nearestIdx(A.x, A.y), idxB: nearestIdx(B.x, B.y),
      pads: [0.3, 0.55, 0.8]   // boost-pad positions along the dirt
    };
  }

  function buildScenery() {
    scenery = [];
    var rand = U.rng(20261222);
    var cx = 0, cy = 0, i, s;
    for (i = 0; i < N; i += 12) { cx += samples[i].x; cy += samples[i].y; }
    cx /= (N / 12); cy /= (N / 12);
    for (i = 0; i < N; i += 9) {
      s = samples[i];
      // lanterns hug both kerbs, alternating sides
      var side = (Math.floor(i / 9) % 2 === 0) ? 1 : -1;
      scenery.push({ type: "lantern", x: s.x + s.nx * side * (WIDTH / 2 + 34),
                     y: s.y + s.ny * side * (WIDTH / 2 + 34), hue: (i * 37) % 360 });
      // palms and cottages on the outside of the loop only
      if (i % 27 === 0) {
        var out = ((s.x - cx) * s.nx + (s.y - cy) * s.ny) >= 0 ? 1 : -1;
        var d = WIDTH / 2 + 150 + rand() * 130;
        scenery.push({ type: rand() < 0.62 ? "palm" : "cottage",
                       x: s.x + s.nx * out * d, y: s.y + s.ny * out * d,
                       scale: 0.85 + rand() * 0.5, hue: Math.floor(rand() * 360),
                       flip: rand() < 0.5 ? -1 : 1 });
      }
      if (i % 45 === 0) {
        var out2 = ((s.x - cx) * s.nx + (s.y - cy) * s.ny) >= 0 ? 1 : -1;
        scenery.push({ type: "rock", x: s.x - s.nx * out2 * (WIDTH / 2 + 120 + rand() * 90),
                       y: s.y - s.ny * out2 * (WIDTH / 2 + 120 + rand() * 90),
                       scale: 0.7 + rand() * 0.8, hue: 0, flip: 1 });
      }
    }
  }

  function pointAt(idx, lateral) {
    var i0 = ((Math.floor(idx) % N) + N) % N;
    var i1 = (i0 + 1) % N, f = idx - Math.floor(idx);
    var a = samples[i0], b = samples[i1];
    var x = U.lerp(a.x, b.x, f), y = U.lerp(a.y, b.y, f);
    var nx = U.lerp(a.nx, b.nx, f), ny = U.lerp(a.ny, b.ny, f);
    var tx = U.lerp(a.tx, b.tx, f), ty = U.lerp(a.ty, b.ty, f);
    return { x: x + nx * (lateral || 0), y: y + ny * (lateral || 0),
             tx: tx, ty: ty, nx: nx, ny: ny, angle: Math.atan2(ty, tx),
             curve: a.curve };
  }

  // Nearest centreline sample near a hint index (karts only move a few
  // samples per frame, so a local window is plenty and very fast).
  function nearest(x, y, hint) {
    var best = 0, bd = Infinity;
    if (hint == null || !isFinite(hint)) { best = nearestIdx(x, y); }
    else {
      var h = Math.round(hint);
      for (var k = -70; k <= 70; k++) {
        var i = ((h + k) % N + N) % N;
        var dx = samples[i].x - x, dy = samples[i].y - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      }
    }
    var s = samples[best];
    return { idx: best, dist: Math.sqrt((s.x - x) * (s.x - x) + (s.y - y) * (s.y - y)),
             lateral: (x - s.x) * s.nx + (y - s.y) * s.ny };
  }

  function shortcutNearest(x, y) {
    var best = shortcut.pts[0], bd = Infinity;
    for (var i = 0; i < shortcut.pts.length; i++) {
      var p = shortcut.pts[i], dx = p.x - x, dy = p.y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = p; }
    }
    return { t: best.t, dist: Math.sqrt(bd), x: best.x, y: best.y };
  }

  // Two staggered columns behind the start line; slot 0 is pole position.
  function gridSlot(slot) {
    var row = Math.floor(slot / 2), col = slot % 2;
    // generous row spacing: karts are big, and the grid must read as
    // eight separate racers, not one colourful pile-up
    var idx = -18 - row * 24 - col * 12;
    var p = pointAt(idx, col === 0 ? -48 : 48);
    return { x: p.x, y: p.y, angle: p.angle, progress: idx };
  }

  buildSamples();
  buildShortcut();
  buildScenery();

  return {
    N: N, width: WIDTH, samples: samples, scenery: scenery,
    shortcut: shortcut, pointAt: pointAt, nearest: nearest,
    shortcutNearest: shortcutNearest, gridSlot: gridSlot
  };
})();
