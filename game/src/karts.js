"use strict";
/* Lantern Bay Kart Grand Prix — karts.js
   Kart physics and the rival drivers. A kart has a heading and a separate
   velocity vector: grip bleeds off sideways velocity, drifting deliberately
   keeps it, so a drift is a choice with a payoff (a mini-turbo on release)
   rather than a slide you fall into. */
window.LBK = window.LBK || {};

LBK.Karts = (function () {
  var U = LBK.util, T = LBK.Track;

  // Eight racers, each readable at a glance by body colour + helmet.
  var ROSTER = [
    { name: "YOU",    body: "#e63946", helmet: "#ffd166", skill: 1.0 },
    { name: "MIRA",   body: "#2a9d8f", helmet: "#ffffff", skill: 0.985 },
    { name: "TOBI",   body: "#4361ee", helmet: "#ffd166", skill: 0.972 },
    { name: "SABLE",  body: "#7209b7", helmet: "#f72585", skill: 0.965 },
    { name: "JUNO",   body: "#f77f00", helmet: "#003049", skill: 0.955 },
    { name: "PIP",    body: "#38b000", helmet: "#ffffff", skill: 0.945 },
    { name: "ROOK",   body: "#6c757d", helmet: "#212529", skill: 0.935 },
    { name: "WREN",   body: "#ef476f", helmet: "#118ab2", skill: 0.925 }
  ];

  function createGrid() {
    var rand = U.rng(777);
    return ROSTER.map(function (r, i) {
      // player starts 4th: three rivals to chase, four behind to defend from
      var slot = i === 0 ? 3 : (i <= 3 ? i - 1 : i);
      var g = T.gridSlot(slot);
      return {
        idx: i, name: r.name, body: r.body, helmet: r.helmet, skill: r.skill,
        isPlayer: i === 0,
        x: g.x, y: g.y, vx: 0, vy: 0, angle: g.angle,
        progress: g.progress, rawIdx: ((g.progress % T.N) + T.N) % T.N,
        lateral: 0, offTrack: false, onShortcut: false, shortcutT: 0,
        place: slot + 1, lap: 1, finished: false, finishTime: 0,
        item: null, shieldT: 0, boostT: 0, spinT: 0, invulnT: 0,
        drift: false, driftDir: 0, driftCharge: 0, steerVis: 0,
        aiOffset: (rand() - 0.5) * 90, aiWobble: rand() * Math.PI * 2,
        aiItemT: 2 + rand() * 5, aiShortcut: rand() < 0.35, speedF: 0
      };
    });
  }

  function speedOf(k) { return Math.hypot(k.vx, k.vy); }

  // Where is this kart relative to the circuit? Updates progress (the one
  // number that decides laps and places), off-track and shortcut state.
  function locate(k) {
    var near = T.nearest(k.x, k.y, k.rawIdx);
    var sc = T.shortcutNearest(k.x, k.y);
    var onRoad = near.dist <= T.width / 2;
    var onDirt = sc.dist <= T.shortcut.width / 2;
    // Hysteresis: once committed to the dirt, stay scored on it until the
    // kart is clearly back on asphalt, so progress never jumps backwards.
    if (onDirt && (k.onShortcut || !onRoad || sc.dist < near.dist)) {
      k.onShortcut = true; k.shortcutT = sc.t; k.offTrack = false;
      var span = T.shortcut.idxB - T.shortcut.idxA;
      if (span < 0) span += T.N;
      var mapped = T.shortcut.idxA + span * sc.t;
      advance(k, mapped);
      if (sc.t > 0.97) k.onShortcut = false;
    } else {
      k.onShortcut = false;
      k.offTrack = !onRoad;
      advance(k, near.idx);
    }
    k.lateral = near.lateral;
  }

  function advance(k, rawIdx) {
    var d = rawIdx - k.rawIdx;
    if (d > T.N / 2) d -= T.N;
    if (d < -T.N / 2) d += T.N;
    // ignore teleport-sized jumps (respawn safety); real driving is smooth
    if (Math.abs(d) < 120) k.progress += d;
    k.rawIdx = ((rawIdx % T.N) + T.N) % T.N;
  }

  function aiControl(game, k, dt) {
    var look = 26 + speedOf(k) * 0.055;
    var target;
    if (k.aiShortcut && k.rawIdx > T.shortcut.idxA - 60 && k.rawIdx < T.shortcut.idxA + 4 && !k.onShortcut) {
      target = T.shortcut.pts[6];
    } else if (k.onShortcut) {
      var ti = Math.min(T.shortcut.pts.length - 1, Math.floor(k.shortcutT * 60) + 9);
      target = T.shortcut.pts[ti];
    } else {
      k.aiWobble += dt * 0.35;
      var lat = k.aiOffset + Math.sin(k.aiWobble) * 26;
      // racing line: swing wide before a bend, clip the inside through it
      var bend = T.pointAt(k.rawIdx + 42, 0);
      lat += U.clamp(bend.curve * 160, 0, 46) * (k.aiOffset >= 0 ? 1 : -1) * 0.4;
      target = T.pointAt(k.progress + look, U.clamp(lat, -62, 62));
    }
    var want = Math.atan2(target.y - k.y, target.x - k.x);
    var diff = U.angDiff(want, k.angle);
    var curveAhead = T.pointAt(k.rawIdx + 34, 0).curve;
    var throttle = curveAhead > 0.85 ? 0.55 : (curveAhead > 0.5 ? 0.78 : 1);
    if (Math.abs(diff) > 1.1) throttle = 0.25;
    // gentle rubber-banding keeps the pack honest without feeling rigged
    var gap = game.player.progress - k.progress;
    var pace = k.skill * (gap > 260 ? 1.045 : (gap < -260 ? 0.965 : 1));
    k.aiItemT -= dt;
    var useItem = false;
    if (k.item && k.aiItemT <= 0) { useItem = true; k.aiItemT = 3 + Math.random() * 6; }
    return { throttle: throttle, steer: U.clamp(diff * 2.4, -1, 1),
             drift: Math.abs(diff) > 0.62 && speedOf(k) > 250,
             useItem: useItem, pace: pace };
  }

  function step(game, k, ctrl, dt) {
    if (k.shieldT > 0) k.shieldT -= dt;
    if (k.boostT > 0) k.boostT -= dt;
    if (k.invulnT > 0) k.invulnT -= dt;

    var fx = Math.cos(k.angle), fy = Math.sin(k.angle);
    var fwd = k.vx * fx + k.vy * fy;              // forward speed
    var lat = -k.vx * fy + k.vy * fx;             // sideways slide
    k.speedF = fwd;

    if (k.spinT > 0) {
      // one clean spin per hit: heading whirls, speed dies, then control
      // returns with brief invulnerability so hits never chain unfairly
      k.spinT -= dt;
      k.angle += dt * 11;
      k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
      k.drift = false; k.driftCharge = 0;
    } else {
      var pace = ctrl.pace || 1;
      var top = (k.offTrack ? 205 : 445) * pace;
      if (k.boostT > 0) top = 640 * pace;
      if (k.onShortcut) top = Math.max(top, 470 * pace);

      // steering: authority grows with speed, drifting turns much harder
      var authority = U.clamp(Math.abs(fwd) / 190, 0, 1) * (fwd < 0 ? -1 : 1);
      var turnRate = k.drift ? 3.1 : 2.05;
      if (k.drift) k.angle += k.driftDir * turnRate * authority * dt * 0.82
                             + ctrl.steer * 0.55 * authority * dt;
      else k.angle += ctrl.steer * turnRate * authority * dt;
      k.steerVis = ctrl.steer;

      // drift state: enter with intent (button + steer at speed), the
      // charge builds while held and pays out as a mini-turbo on release
      var wantDrift = ctrl.drift && Math.abs(ctrl.steer) > 0.25 && fwd > 215;
      if (wantDrift && !k.drift) { k.drift = true; k.driftDir = ctrl.steer > 0 ? 1 : -1; k.driftCharge = 0; }
      if (k.drift) {
        if (!ctrl.drift || fwd < 150) {
          if (k.driftCharge > 0.85) {
            k.boostT = Math.max(k.boostT, 0.85);
            if (k.isPlayer) game.popup("DRIFT BOOST!", "#ffd166");
            game.sfx(k.isPlayer ? "boost" : null);
          } else if (k.driftCharge > 0.4) k.boostT = Math.max(k.boostT, 0.4);
          k.drift = false; k.driftCharge = 0;
        } else {
          k.driftCharge += dt;
          if (Math.random() < 0.75) game.spawnSmoke(k);
        }
      }

      // engine / brake / reverse
      if (ctrl.throttle > 0) {
        var accel = (k.boostT > 0 ? 560 : 350) * ctrl.throttle;
        if (fwd < top) { k.vx += fx * accel * dt; k.vy += fy * accel * dt; }
      } else if (ctrl.throttle < 0) {
        if (fwd > 25) { k.vx -= fx * 520 * dt; k.vy -= fy * 520 * dt; }
        else if (fwd > -130) { k.vx -= fx * 240 * dt; k.vy -= fy * 240 * dt; }
      }
      // drag + soft top-speed cap (boosts bleed off instead of snapping)
      var drag = k.offTrack && k.boostT <= 0 ? 1.15 : 0.32;
      k.vx *= Math.pow(1 - drag * 0.28, dt * 4);
      k.vy *= Math.pow(1 - drag * 0.28, dt * 4);
      if (fwd > top) {
        var excess = (fwd - top) * Math.min(1, dt * 1.6);
        k.vx -= fx * excess; k.vy -= fy * excess;
      }
      // grip: kill sideways velocity fast on asphalt, slowly in a drift,
      // barely at all on grass so cutting corners feels like wading
      var grip = k.drift ? 2.1 : (k.offTrack ? 3.2 : 9.5);
      var kill = lat * Math.min(1, grip * dt);
      k.vx -= -fy * kill; k.vy -= fx * kill;
    }

    k.x += k.vx * dt;
    k.y += k.vy * dt;
    locate(k);

    // boost pads on the shortcut dirt
    if (k.onShortcut) {
      for (var i = 0; i < T.shortcut.pads.length; i++) {
        if (Math.abs(k.shortcutT - T.shortcut.pads[i]) < 0.035 && k.boostT < 0.35) {
          k.boostT = 0.7;
          if (k.isPlayer) { game.popup("RAMP BOOST!", "#7bf1a8"); game.sfx("boost"); }
        }
      }
    }
    if (k.boostT > 0 && Math.random() < 0.9) game.spawnFlame(k);
  }

  // Soft kart-to-kart bumps: push apart, trade a little speed, no spin.
  function collide(game) {
    var ks = game.karts;
    for (var i = 0; i < ks.length; i++) for (var j = i + 1; j < ks.length; j++) {
      var a = ks[i], b = ks[j];
      var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 52) {
        var push = (52 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        var rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.42; a.vy += uy * rel * 0.42;
          b.vx -= ux * rel * 0.42; b.vy -= uy * rel * 0.42;
          if (a.isPlayer || b.isPlayer) game.sfx("bump");
        }
      }
    }
  }

  return { createGrid: createGrid, aiControl: aiControl, step: step,
           collide: collide, locate: locate, speedOf: speedOf };
})();
