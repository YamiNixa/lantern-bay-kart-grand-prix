"use strict";
/* Lantern Bay Kart Grand Prix — items.js
   Item boxes and the four original items:
     Turbo Pepper  — a burst of boost (comeback staple)
     Bubble Shield — blocks exactly one hit, shown as a soap bubble
     Sticky Jam    — a glossy slick dropped behind you; drive through = spin
     Homing Firefly— a glowing bug that hunts the kart ahead and spins it
   What you draw is weighted by race position, so last place gets real
   comeback tools and the leader mostly gets defence. */
window.LBK = window.LBK || {};

LBK.Items = (function () {
  var U = LBK.util, T = LBK.Track;

  var DEFS = {
    pepper:  { label: "TURBO PEPPER",  color: "#ef476f", icon: "pepper" },
    shield:  { label: "BUBBLE SHIELD", color: "#4cc9f0", icon: "shield" },
    jam:     { label: "STICKY JAM",    color: "#9d4edd", icon: "jam" },
    firefly: { label: "HOMING FIREFLY",color: "#ffd166", icon: "firefly" }
  };

  // Box rows across the road at readable spots: after the start, before
  // the hairpin, on the south straight and on the west climb.
  var ROWS = [70, 205, 355, 470, 600];
  function reset(game) {
    game.boxes = [];
    ROWS.forEach(function (idx) {
      [-52, 0, 52].forEach(function (lat, c) {
        var p = T.pointAt(idx, lat);
        game.boxes.push({ x: p.x, y: p.y, idx: idx, lat: lat,
                          active: true, respawnT: 0, phase: (idx + c * 40) * 0.11 });
      });
    });
    game.slicks = [];
    game.fireflies = [];
  }

  function drawItem(k) {
    // place 1 = leader … place 8 = last; weights slide with position
    var p = k.place;
    var w = {
      pepper:  8 + p * 7,
      shield:  26 - p * 1.5,
      jam:     30 - p * 2.6,
      firefly: p <= 1 ? 0 : 4 + p * 5.5
    };
    var total = w.pepper + w.shield + w.jam + w.firefly;
    var roll = Math.random() * total;
    for (var key in w) { roll -= w[key]; if (roll <= 0) return key; }
    return "pepper";
  }

  function hitKart(game, k, source) {
    if (k.spinT > 0 || k.invulnT > 0 || k.finished) return false;
    if (k.shieldT > 0) {
      k.shieldT = 0; k.invulnT = 1.2;
      game.popupAt(k, "SHIELD BLOCK!", "#4cc9f0");
      game.sfx(k.isPlayer ? "shield" : null);
      game.burst(k.x, k.y, "#4cc9f0", 16);
      return true;
    }
    k.spinT = 1.15; k.invulnT = 2.4; k.boostT = 0;
    game.popupAt(k, source === "jam" ? "JAMMED!" : "SPUN OUT!", "#ff8fa3");
    game.sfx(k.isPlayer ? "hit" : null);
    game.burst(k.x, k.y, "#ffd166", 14);
    return true;
  }

  function useItem(game, k) {
    if (!k.item || k.spinT > 0) return;
    var item = k.item; k.item = null;
    var fx = Math.cos(k.angle), fy = Math.sin(k.angle);
    if (item === "pepper") {
      k.boostT = Math.max(k.boostT, 1.6);
      if (k.isPlayer) { game.popup("TURBO PEPPER!", "#ef476f"); game.sfx("boost"); }
    } else if (item === "shield") {
      k.shieldT = 9;
      if (k.isPlayer) { game.popup("BUBBLE SHIELD!", "#4cc9f0"); game.sfx("shield"); }
    } else if (item === "jam") {
      game.slicks.push({ x: k.x - fx * 46, y: k.y - fy * 46, owner: k, age: 0 });
      if (game.slicks.length > 26) game.slicks.shift();
      if (k.isPlayer) game.popup("STICKY JAM DROPPED", "#c77dff");
    } else if (item === "firefly") {
      // hunt the nearest kart ahead in the standings
      var target = null, best = Infinity;
      game.karts.forEach(function (o) {
        if (o === k || o.finished) return;
        var gap = o.progress - k.progress;
        if (gap > 4 && gap < best) { best = gap; target = o; }
      });
      game.fireflies.push({ x: k.x + fx * 40, y: k.y + fy * 40,
        vx: fx * 380, vy: fy * 380, target: target, owner: k, life: 7 });
      if (k.isPlayer) { game.popup("HOMING FIREFLY!", "#ffd166"); game.sfx("firefly"); }
    }
  }

  function update(game, dt) {
    // boxes: pickup + respawn
    game.boxes.forEach(function (b) {
      if (!b.active) {
        b.respawnT -= dt;
        if (b.respawnT <= 0) b.active = true;
        return;
      }
      for (var i = 0; i < game.karts.length; i++) {
        var k = game.karts[i];
        if (k.item || k.finished) continue;
        var dx = k.x - b.x, dy = k.y - b.y;
        if (dx * dx + dy * dy < 42 * 42) {
          b.active = false; b.respawnT = 6;
          k.item = drawItem(k);
          if (k.isPlayer) { game.popup(DEFS[k.item].label + "!", DEFS[k.item].color); game.sfx("pickup"); }
          game.burst(b.x, b.y, "#ffe66d", 10);
          break;
        }
      }
    });

    // jam slicks: owner is safe briefly, everyone else spins once
    game.slicks = game.slicks.filter(function (s) {
      s.age += dt;
      if (s.age > 22) return false;
      game.karts.forEach(function (k) {
        if (k.finished || k.spinT > 0) return;
        if (k === s.owner && s.age < 1.6) return;
        var dx = k.x - s.x, dy = k.y - s.y;
        if (dx * dx + dy * dy < 34 * 34) hitKart(game, k, "jam");
      });
      return true;
    });

    // fireflies: steer toward their target, glow trail, one hit then gone
    game.fireflies = game.fireflies.filter(function (f) {
      f.life -= dt;
      if (f.life <= 0) return false;
      var t = f.target;
      if (t && !t.finished) {
        var want = Math.atan2(t.y - f.y, t.x - f.x);
        var cur = Math.atan2(f.vy, f.vx);
        var turn = U.clamp(U.angDiff(want, cur), -3.4 * dt, 3.4 * dt);
        var sp = Math.min(620, Math.hypot(f.vx, f.vy) + 260 * dt);
        f.vx = Math.cos(cur + turn) * sp; f.vy = Math.sin(cur + turn) * sp;
        var dx = t.x - f.x, dy = t.y - f.y;
        if (dx * dx + dy * dy < 40 * 40) { hitKart(game, t, "firefly"); return false; }
      }
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (Math.random() < 0.8) game.trail(f.x, f.y);
      return true;
    });
  }

  return { DEFS: DEFS, reset: reset, update: update,
           useItem: useItem, hitKart: hitKart, drawItem: drawItem };
})();
