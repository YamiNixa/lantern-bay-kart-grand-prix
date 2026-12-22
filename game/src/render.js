"use strict";
/* Lantern Bay Kart Grand Prix — render.js
   All canvas drawing: the bay, island, asphalt with kerbs, the dirt
   shortcut, scenery, big readable karts, item boxes, particles and the
   HUD (lap / position / time / speed / held item / minimap). Karts and
   HUD text are deliberately oversized so the race still reads when the
   frame is shrunk to a thumbnail. */
window.LBK = window.LBK || {};

LBK.Render = (function () {
  var U = LBK.util, T = LBK.Track;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function trackPath(ctx, pts, step) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i += step) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
  }

  function drawWorld(ctx, game) {
    var cam = game.camera;
    // sea
    var grad = ctx.createLinearGradient(cam.x - 900, cam.y - 600, cam.x + 900, cam.y + 600);
    grad.addColorStop(0, "#0b6e99"); grad.addColorStop(1, "#084c73");
    ctx.fillStyle = grad;
    ctx.fillRect(cam.x - 1000, cam.y - 650, 2000, 1300);
    // deterministic sparkle on the water
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    var gx = Math.floor((cam.x - 800) / 90), gy = Math.floor((cam.y - 500) / 90);
    for (var i = gx; i < gx + 20; i++) for (var j = gy; j < gy + 13; j++) {
      var h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
      var fx = (h - Math.floor(h)) * 70, fy = ((h * 7) - Math.floor(h * 7)) * 70;
      ctx.fillRect(i * 90 + fx, j * 90 + fy + Math.sin(game.time * 1.6 + i + j) * 2, 16, 3);
    }

    ctx.lineJoin = "round"; ctx.lineCap = "round";
    // island: sand apron, then grass, following the circuit
    trackPath(ctx, T.samples, 3);
    ctx.strokeStyle = "#eed9a4"; ctx.lineWidth = T.width + 330; ctx.stroke();
    trackPath(ctx, T.samples, 3);
    ctx.strokeStyle = "#57a773"; ctx.lineWidth = T.width + 215; ctx.stroke();
    trackPath(ctx, T.samples, 3);
    ctx.strokeStyle = "#4c956c"; ctx.lineWidth = T.width + 120; ctx.stroke();

    // shortcut dirt with ramp stripes + boost pads
    var sc = T.shortcut;
    ctx.beginPath();
    sc.pts.forEach(function (p, i) { i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); });
    ctx.strokeStyle = "#c98f4e"; ctx.lineWidth = sc.width + 26; ctx.stroke();
    ctx.strokeStyle = "#e0aa63"; ctx.lineWidth = sc.width; ctx.stroke();
    sc.pads.forEach(function (t) {
      var p = sc.pts[Math.floor(t * 60)], q = sc.pts[Math.floor(t * 60) + 2];
      var a = Math.atan2(q.y - p.y, q.x - p.x);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
      ctx.fillStyle = "#7bf1a8";
      for (var s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(-16, s * 30 - 13); ctx.lineTo(14, s * 30); ctx.lineTo(-16, s * 30 + 13);
        ctx.lineTo(-6, s * 30); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    });
    // "SHORTCUT" sign at the dirt entrance
    var sp = sc.pts[3];
    ctx.save(); ctx.translate(sp.x - 78, sp.y - 30); ctx.rotate(-0.5);
    ctx.fillStyle = "#7f4f24"; ctx.fillRect(-4, 0, 8, 34);
    ctx.fillStyle = "#ffb703"; rr(ctx, -58, -30, 116, 32, 6); ctx.fill();
    ctx.fillStyle = "#3d2b12"; ctx.font = "900 19px Trebuchet MS, sans-serif";
    ctx.textAlign = "center"; ctx.fillText("SHORTCUT →", 0, -8);
    ctx.restore();

    // kerbs: white base, red dashes, then asphalt, then centre dashes
    trackPath(ctx, T.samples, 3);
    ctx.strokeStyle = "#f8f9fa"; ctx.lineWidth = T.width + 30; ctx.stroke();
    trackPath(ctx, T.samples, 3);
    ctx.strokeStyle = "#d90429"; ctx.lineWidth = T.width + 30;
    ctx.setLineDash([52, 52]); ctx.stroke(); ctx.setLineDash([]);
    trackPath(ctx, T.samples, 3);
    ctx.strokeStyle = "#3a3f4b"; ctx.lineWidth = T.width; ctx.stroke();
    trackPath(ctx, T.samples, 3);
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 5;
    ctx.setLineDash([34, 42]); ctx.stroke(); ctx.setLineDash([]);

    drawStartLine(ctx);
    drawScenery(ctx, game, false);
    drawSlicks(ctx, game);
    drawBoxes(ctx, game);
  }

  function drawStartLine(ctx) {
    var p = T.pointAt(0, 0);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    var cell = 22, rows = 2, cols = Math.floor(T.width / cell);
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? "#111" : "#fff";
      ctx.fillRect(-cell + r * cell, -T.width / 2 + c * cell, cell, cell);
    }
    // gantry posts + slim banner, nudged past the line so the chequered
    // stripe itself stays visible as karts cross it
    ctx.fillStyle = "#5a189a";
    ctx.fillRect(24, -T.width / 2 - 52, 14, 52);
    ctx.fillRect(24, T.width / 2, 14, 52);
    ctx.fillStyle = "rgba(255,209,102,0.94)";
    rr(ctx, 14, -T.width / 2 - 60, 36, T.width + 120, 9); ctx.fill();
    ctx.strokeStyle = "#7f4f24"; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.translate(32, 0); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#3d2b12"; ctx.font = "900 25px Trebuchet MS, sans-serif";
    ctx.textAlign = "center"; ctx.fillText("★ LANTERN BAY ★", 0, 9);
    ctx.restore(); ctx.restore();
  }

  function drawScenery(ctx, game, foreground) {
    T.scenery.forEach(function (s) {
      var dx = s.x - game.camera.x, dy = s.y - game.camera.y;
      if (dx * dx + dy * dy > 950 * 950) return;
      if (s.type === "lantern") {
        if (foreground) return;
        ctx.fillStyle = "#4a3520"; ctx.fillRect(s.x - 3, s.y - 4, 6, 22);
        var glow = 0.75 + Math.sin(game.time * 3 + s.hue) * 0.25;
        ctx.beginPath(); ctx.arc(s.x, s.y - 14, 17, 0, 7);
        ctx.fillStyle = "hsla(" + s.hue + ",95%,65%," + (0.28 * glow) + ")"; ctx.fill();
        ctx.beginPath(); ctx.arc(s.x, s.y - 14, 9, 0, 7);
        ctx.fillStyle = "hsl(" + s.hue + ",95%,68%)"; ctx.fill();
        ctx.strokeStyle = "#7f4f24"; ctx.lineWidth = 2; ctx.stroke();
      } else if (s.type === "palm") {
        if (!foreground) { // trunk shadow/base under karts
          ctx.beginPath(); ctx.ellipse(s.x + 8, s.y + 14, 30 * s.scale, 12 * s.scale, 0, 0, 7);
          ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fill();
        } else {
          ctx.strokeStyle = "#8a5a33"; ctx.lineWidth = 9 * s.scale; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(s.x, s.y + 16);
          ctx.quadraticCurveTo(s.x + 8 * s.flip, s.y - 22 * s.scale, s.x + 20 * s.flip, s.y - 44 * s.scale);
          ctx.stroke();
          ctx.strokeStyle = "#2d9d5f"; ctx.lineWidth = 7 * s.scale;
          for (var f = 0; f < 6; f++) {
            var a = (f / 6) * Math.PI * 2 + 0.4;
            ctx.beginPath();
            ctx.moveTo(s.x + 20 * s.flip, s.y - 44 * s.scale);
            ctx.quadraticCurveTo(
              s.x + 20 * s.flip + Math.cos(a) * 34 * s.scale, s.y - 44 * s.scale + Math.sin(a) * 20 * s.scale - 12,
              s.x + 20 * s.flip + Math.cos(a) * 52 * s.scale, s.y - 44 * s.scale + Math.sin(a) * 30 * s.scale + 12);
            ctx.stroke();
          }
        }
      } else if (s.type === "cottage" && !foreground) {
        ctx.save(); ctx.translate(s.x, s.y); ctx.scale(s.scale, s.scale);
        ctx.fillStyle = "rgba(0,0,0,0.18)"; rr(ctx, -34, -24, 76, 58, 8); ctx.fill();
        ctx.fillStyle = "#fff3e0"; rr(ctx, -38, -30, 76, 58, 8); ctx.fill();
        ctx.fillStyle = "hsl(" + s.hue + ",70%,55%)";
        ctx.beginPath(); ctx.moveTo(-46, -26); ctx.lineTo(0, -58); ctx.lineTo(46, -26); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#6d4c2f"; ctx.fillRect(-9, 2, 18, 26);
        ctx.fillStyle = "#ffe66d"; ctx.fillRect(-28, -14, 14, 14); ctx.fillRect(15, -14, 14, 14);
        ctx.restore();
      } else if (s.type === "rock" && !foreground) {
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, 30 * s.scale, 21 * s.scale, 0.4, 0, 7);
        ctx.fillStyle = "#8d99ae"; ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s.x - 8 * s.scale, s.y - 7 * s.scale, 17 * s.scale, 11 * s.scale, 0.4, 0, 7);
        ctx.fillStyle = "#b8c2d4"; ctx.fill();
      }
    });
  }

  function drawSlicks(ctx, game) {
    game.slicks.forEach(function (s) {
      ctx.beginPath(); ctx.ellipse(s.x, s.y, 34, 26, 0.6, 0, 7);
      ctx.fillStyle = "rgba(120,40,180,0.85)"; ctx.fill();
      ctx.beginPath(); ctx.ellipse(s.x - 9, s.y - 7, 15, 9, 0.6, 0, 7);
      ctx.fillStyle = "rgba(220,160,255,0.8)"; ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "900 17px Trebuchet MS, sans-serif";
      ctx.textAlign = "center"; ctx.fillText("JAM", s.x, s.y + 6);
    });
  }

  function drawBoxes(ctx, game) {
    game.boxes.forEach(function (b) {
      if (!b.active) return;
      var bob = Math.sin(game.time * 3.2 + b.phase) * 5;
      ctx.save(); ctx.translate(b.x, b.y + bob); ctx.rotate(Math.sin(game.time * 2 + b.phase) * 0.22);
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, 7);
      ctx.fillStyle = "rgba(255,230,109,0.30)"; ctx.fill();
      var g = ctx.createLinearGradient(-22, -22, 22, 22);
      g.addColorStop(0, "#ffe66d"); g.addColorStop(0.5, "#ffb703"); g.addColorStop(1, "#fb8500");
      ctx.fillStyle = g; rr(ctx, -23, -23, 46, 46, 10); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = "#7f2d12"; ctx.font = "900 34px Trebuchet MS, sans-serif";
      ctx.textAlign = "center"; ctx.fillText("?", 0, 13);
      ctx.restore();
    });
  }

  function drawKart(ctx, game, k) {
    ctx.save(); ctx.translate(k.x, k.y);
    if (k.isPlayer) {
      // pulsing gold ring: your kart is never lost in the pack
      ctx.beginPath();
      ctx.ellipse(0, 6, 54 + Math.sin(game.time * 5) * 4, 38 + Math.sin(game.time * 5) * 3, 0, 0, 7);
      ctx.strokeStyle = "rgba(255,209,102,0.95)"; ctx.lineWidth = 5; ctx.stroke();
    }
    // shadow
    ctx.beginPath(); ctx.ellipse(4, 10, 36, 20, 0, 0, 7);
    ctx.fillStyle = "rgba(0,0,0,0.30)"; ctx.fill();
    ctx.rotate(k.angle);
    // wheels
    ctx.fillStyle = "#16161d";
    [[19, -25], [19, 15], [-21, -26], [-21, 16]].forEach(function (w) {
      rr(ctx, w[0], w[1], 17, 11, 4); ctx.fill();
    });
    ctx.fillStyle = "#e9ecef";
    [[25, -22], [25, 18], [-15, -23], [-15, 19]].forEach(function (w) {
      ctx.beginPath(); ctx.arc(w[0], w[1], 3.4, 0, 7); ctx.fill();
    });
    // body: chunky nose, wide rear, spoiler — readable from far away
    ctx.fillStyle = k.body;
    rr(ctx, -30, -21, 62, 42, 13); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(30, -13); ctx.lineTo(46, 0); ctx.lineTo(30, 13); ctx.closePath();
    ctx.fillStyle = k.body; ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    rr(ctx, -6, -21, 13, 42, 5); ctx.fill();           // racing stripe
    ctx.fillStyle = "#212529"; rr(ctx, -38, -24, 10, 48, 4); ctx.fill(); // spoiler
    ctx.fillStyle = k.helmet; rr(ctx, -38, -24, 10, 12, 4); ctx.fill();
    rr(ctx, -38, 12, 10, 12, 4); ctx.fill();
    // seat + driver
    ctx.fillStyle = "#343a40"; rr(ctx, -20, -13, 24, 26, 8); ctx.fill();
    ctx.fillStyle = k.body; ctx.beginPath(); ctx.arc(-6, 0, 12, 0, 7); ctx.fill(); // shoulders
    ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, 7);
    ctx.fillStyle = k.helmet; ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = "#14213d"; rr(ctx, 1, -8, 8, 16, 4); ctx.fill();   // visor
    ctx.fillStyle = "#fff"; ctx.font = "900 15px Trebuchet MS, sans-serif";
    ctx.textAlign = "center"; ctx.fillText(String(k.idx + 1), 17, 5);
    ctx.restore();

    if (k.shieldT > 0) {
      ctx.save(); ctx.translate(k.x, k.y);
      ctx.beginPath(); ctx.arc(0, 0, 50 + Math.sin(game.time * 6) * 3, 0, 7);
      ctx.fillStyle = "rgba(76,201,240,0.22)"; ctx.fill();
      ctx.strokeStyle = "rgba(160,230,255,0.95)"; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.arc(-18, -20, 11, 0, 7);
      ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fill();
      ctx.restore();
    }
    if (k.spinT > 0) { // dizzy stars, so a hit reads before it ends
      ctx.save(); ctx.translate(k.x, k.y - 44);
      ctx.fillStyle = "#ffd166"; ctx.font = "900 24px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      for (var s = 0; s < 3; s++) {
        var a = game.time * 9 + s * 2.1;
        ctx.fillText("★", Math.cos(a) * 26, Math.sin(a) * 8);
      }
      ctx.restore();
    }
    // name plate (player gets a bouncing arrow instead)
    ctx.save(); ctx.translate(k.x, k.y - 52);
    if (k.isPlayer) {
      var bob = Math.sin(game.time * 5) * 4;
      ctx.fillStyle = "#ffd166";
      ctx.beginPath(); ctx.moveTo(-13, -16 + bob); ctx.lineTo(13, -16 + bob);
      ctx.lineTo(0, 2 + bob); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#7f4f24"; ctx.lineWidth = 2.5; ctx.stroke();
    } else {
      ctx.font = "900 16px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
      var w = ctx.measureText(k.name).width + 16;
      ctx.fillStyle = "rgba(10,20,35,0.62)"; rr(ctx, -w / 2, -13, w, 22, 8); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(k.name, 0, 4);
    }
    ctx.restore();
  }

  function drawParticles(ctx, game) {
    game.particles.forEach(function (p) {
      var a = U.clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a * (p.alpha || 1);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (2 - a) * 0.7 + p.r * 0.3, 0, 7);
      ctx.fillStyle = p.color; ctx.fill();
    });
    ctx.globalAlpha = 1;
    game.fireflies.forEach(function (f) {
      ctx.beginPath(); ctx.arc(f.x, f.y, 26, 0, 7);
      ctx.fillStyle = "rgba(255,209,102,0.35)"; ctx.fill();
      ctx.beginPath(); ctx.arc(f.x, f.y, 13, 0, 7);
      ctx.fillStyle = "#ffd166"; ctx.fill();
      ctx.strokeStyle = "#b07d10"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "#5c4303"; ctx.font = "900 15px Trebuchet MS, sans-serif";
      ctx.textAlign = "center"; ctx.fillText("✦", f.x, f.y + 5);
      // warning ring on the victim so the hit is seen coming
      if (f.target) {
        ctx.beginPath(); ctx.arc(f.target.x, f.target.y, 56 + Math.sin(game.time * 10) * 5, 0, 7);
        ctx.strokeStyle = "rgba(255,90,90,0.9)"; ctx.lineWidth = 4;
        ctx.setLineDash([12, 9]); ctx.stroke(); ctx.setLineDash([]);
      }
    });
  }

  function itemIcon(ctx, item, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (item === "pepper") {
      ctx.rotate(0.7); ctx.fillStyle = "#d90429";
      ctx.beginPath(); ctx.ellipse(0, 4, 11, 20, 0.35, 0, 7); ctx.fill();
      ctx.fillStyle = "#38b000"; rr(ctx, -9, -20, 18, 9, 4); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath(); ctx.ellipse(-4, 0, 3.5, 11, 0.35, 0, 7); ctx.fill();
    } else if (item === "shield") {
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, 7);
      ctx.fillStyle = "rgba(76,201,240,0.35)"; ctx.fill();
      ctx.strokeStyle = "#4cc9f0"; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.arc(-7, -8, 5, 0, 7);
      ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fill();
    } else if (item === "jam") {
      ctx.fillStyle = "#9d4edd"; rr(ctx, -14, -8, 28, 26, 6); ctx.fill();
      ctx.fillStyle = "#5a189a"; rr(ctx, -16, -17, 32, 10, 4); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "900 13px Trebuchet MS, sans-serif";
      ctx.textAlign = "center"; ctx.fillText("JAM", 0, 10);
    } else if (item === "firefly") {
      ctx.beginPath(); ctx.arc(0, 2, 15, 0, 7);
      ctx.fillStyle = "#ffd166"; ctx.fill();
      ctx.strokeStyle = "#b07d10"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath(); ctx.ellipse(-15, -10, 11, 6, -0.6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(15, -10, 11, 6, 0.6, 0, 7); ctx.fill();
      ctx.fillStyle = "#5c4303"; ctx.font = "900 16px Trebuchet MS, sans-serif";
      ctx.textAlign = "center"; ctx.fillText("✦", 0, 8);
    }
    ctx.restore();
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = "rgba(8,25,43,0.96)"; rr(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.85)"; ctx.lineWidth = 3; ctx.stroke();
  }

  function drawHUD(ctx, game, W, H) {
    var p = game.player;
    ctx.textAlign = "left";
    // lap + position + time, top-left, huge
    panel(ctx, 18, 16, 330, 118);
    ctx.fillStyle = "#ffd166"; ctx.font = "900 30px Trebuchet MS, sans-serif";
    ctx.fillText("LAP " + Math.min(p.lap, 3) + "/3", 38, 58);
    ctx.fillStyle = "#fff"; ctx.font = "900 52px Trebuchet MS, sans-serif";
    ctx.fillText(ordinal(p.place), 36, 116);
    ctx.font = "700 24px Trebuchet MS, sans-serif"; ctx.fillStyle = "#bfe6f5";
    ctx.fillText("/ 8", 128, 116);
    ctx.font = "900 30px Trebuchet MS, sans-serif"; ctx.fillStyle = "#fff";
    ctx.textAlign = "right";
    ctx.fillText(U.fmtTime(game.raceTime), 330, 58);
    ctx.textAlign = "left";

    // held item, bottom-left (hidden once the podium takes over)
    if (game.state !== "finish") {
    panel(ctx, 18, H - 132, 300, 114);
    ctx.fillStyle = "#bfe6f5"; ctx.font = "900 19px Trebuchet MS, sans-serif";
    ctx.fillText("ITEM  [SPACE]", 38, H - 100);
    if (p.item) {
      itemIcon(ctx, p.item, 72, H - 52, 1.25);
      ctx.fillStyle = LBK.Items.DEFS[p.item].color;
      ctx.font = "900 27px Trebuchet MS, sans-serif";
      wrapLabel(ctx, LBK.Items.DEFS[p.item].label, 112, H - 62);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.font = "900 27px Trebuchet MS, sans-serif";
      ctx.fillText("— grab a ? box —", 38, H - 48);
    }
    }

    // speed, bottom-right
    if (game.state !== "finish") {
    panel(ctx, W - 248, H - 132, 230, 114);
    var kmh = Math.round(Math.abs(p.speedF) * 0.32);
    ctx.fillStyle = p.boostT > 0 ? "#7bf1a8" : "#fff";
    ctx.font = "900 58px Trebuchet MS, sans-serif"; ctx.textAlign = "right";
    ctx.fillText(String(kmh), W - 96, H - 52);
    ctx.font = "900 22px Trebuchet MS, sans-serif"; ctx.fillStyle = "#bfe6f5";
    ctx.fillText("km/h", W - 38, H - 52);
    if (p.drift) {
      ctx.fillStyle = p.driftCharge > 0.85 ? "#ffd166" : "#4cc9f0";
      ctx.font = "900 21px Trebuchet MS, sans-serif";
      ctx.fillText(p.driftCharge > 0.85 ? "RELEASE = BOOST!" : "DRIFTING…", W - 38, H - 92);
    } else if (p.offTrack) {
      ctx.fillStyle = "#ff8fa3"; ctx.font = "900 22px Trebuchet MS, sans-serif";
      ctx.fillText("OFF TRACK!", W - 38, H - 92);
    }
    }
    ctx.textAlign = "left";

    drawMinimap(ctx, game, W);
    if (game.state !== "finish") drawStandings(ctx, game, W);

    // popups (item names, boosts, hits) centre-screen
    game.popups.forEach(function (pop, i) {
      var a = U.clamp(pop.life, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = "900 44px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
      ctx.lineWidth = 8; ctx.strokeStyle = "rgba(8,25,43,0.9)";
      var y = 168 + i * 52 - (1 - a) * 26;
      ctx.strokeText(pop.text, W / 2, y);
      ctx.fillStyle = pop.color; ctx.fillText(pop.text, W / 2, y);
      ctx.globalAlpha = 1;
    });
    // floating labels over karts (SHIELD BLOCK! etc.)
    game.floaters.forEach(function (f) {
      ctx.globalAlpha = U.clamp(f.life, 0, 1);
      ctx.font = "900 24px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
      ctx.lineWidth = 6; ctx.strokeStyle = "rgba(8,25,43,0.9)";
      ctx.strokeText(f.text, f.sx, f.sy);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.sx, f.sy);
      ctx.globalAlpha = 1;
    });
  }

  function wrapLabel(ctx, label, x, y) {
    var words = label.split(" ");
    if (words.length > 1 && ctx.measureText(label).width > 185) {
      ctx.fillText(words[0], x, y);
      ctx.fillText(words.slice(1).join(" "), x, y + 30);
    } else ctx.fillText(label, x, y + 14);
  }

  function ordinal(n) { return n + (["th", "st", "nd", "rd"][n] || "th"); }

  function drawMinimap(ctx, game, W) {
    var mw = 252, mh = 196, x = W - mw - 18, y = 16;
    panel(ctx, x, y, mw, mh);
    ctx.fillStyle = "#bfe6f5"; ctx.font = "900 17px Trebuchet MS, sans-serif";
    ctx.textAlign = "left"; ctx.fillText("LANTERN BAY CIRCUIT", x + 16, y + 28);
    var sx = function (wx) { return x + 18 + (wx + 1500) / 3000 * (mw - 36); };
    var sy = function (wy) { return y + 42 + (wy + 950) / 2150 * (mh - 58); };
    ctx.beginPath();
    T.samples.forEach(function (s, i) {
      if (i % 6) return;
      i === 0 ? ctx.moveTo(sx(s.x), sy(s.y)) : ctx.lineTo(sx(s.x), sy(s.y));
    });
    ctx.closePath();
    ctx.strokeStyle = "#e9ecef"; ctx.lineWidth = 9; ctx.lineJoin = "round"; ctx.stroke();
    ctx.strokeStyle = "#3a3f4b"; ctx.lineWidth = 5; ctx.stroke();
    // shortcut hint on the map
    ctx.beginPath();
    T.shortcut.pts.forEach(function (p, i) {
      i === 0 ? ctx.moveTo(sx(p.x), sy(p.y)) : ctx.lineTo(sx(p.x), sy(p.y));
    });
    ctx.strokeStyle = "#ffb703"; ctx.lineWidth = 3.5; ctx.setLineDash([5, 4]); ctx.stroke();
    ctx.setLineDash([]);
    game.karts.slice().sort(function (a, b) { return a.place - b.place; }).forEach(function (k) {
      ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 8 : 6, 0, 7);
      ctx.fillStyle = k.body; ctx.fill();
      ctx.strokeStyle = k.isPlayer ? "#ffd166" : "#fff"; ctx.lineWidth = k.isPlayer ? 3.5 : 2; ctx.stroke();
    });
  }

  function drawStandings(ctx, game, W) {
    var sorted = game.karts.slice().sort(function (a, b) { return a.place - b.place; });
    var x = W - 248, y = 226;
    panel(ctx, x, y, 230, 8 * 27 + 16);
    ctx.font = "900 20px Trebuchet MS, sans-serif"; ctx.textAlign = "left";
    sorted.forEach(function (k, i) {
      var ry = y + 34 + i * 27;
      if (k.isPlayer) { ctx.fillStyle = "rgba(255,209,102,0.25)"; rr(ctx, x + 8, ry - 20, 214, 25, 7); ctx.fill(); }
      ctx.fillStyle = k.body; ctx.beginPath(); ctx.arc(x + 28, ry - 7, 9, 0, 7); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.fillText((i + 1) + ". " + k.name + (k.finished ? "  🏁" : ""), x + 46, ry);
    });
  }

  function drawOverlays(ctx, game, W, H) {
    ctx.textAlign = "center";
    if (game.state === "title") {
      ctx.fillStyle = "rgba(5,20,36,0.45)"; ctx.fillRect(0, 0, W, H);
      panel(ctx, W / 2 - 430, 92, 860, 470);
      ctx.fillStyle = "#ffd166"; ctx.font = "900 64px Trebuchet MS, sans-serif";
      ctx.fillText("LANTERN BAY", W / 2, 190);
      ctx.fillStyle = "#fff"; ctx.font = "900 54px Trebuchet MS, sans-serif";
      ctx.fillText("KART GRAND PRIX", W / 2, 252);
      ctx.font = "700 26px Trebuchet MS, sans-serif"; ctx.fillStyle = "#bfe6f5";
      ctx.fillText("8 racers · 3 laps · item boxes · one sneaky dirt shortcut", W / 2, 306);
      ctx.font = "700 25px Trebuchet MS, sans-serif"; ctx.fillStyle = "#fff";
      ctx.fillText("WASD / Arrows — drive        SHIFT — drift (release for boost)", W / 2, 372);
      ctx.fillText("SPACE / Click — use item      Grab ? boxes for peppers, shields,", W / 2, 412);
      ctx.fillText("sticky jam and homing fireflies. Finish first!", W / 2, 452);
      var pulse = 1 + Math.sin(game.time * 4) * 0.04;
      ctx.save(); ctx.translate(W / 2, 516); ctx.scale(pulse, pulse);
      ctx.fillStyle = "#e63946"; rr(ctx, -190, -34, 380, 68, 34); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "900 34px Trebuchet MS, sans-serif";
      ctx.fillText("▶  START RACE", 0, 12);
      ctx.restore();
    } else if (game.state === "countdown") {
      var n = Math.ceil(game.countT);
      var label = game.countT > 0.15 ? String(Math.min(3, n)) : "GO!";
      var frac = game.countT - Math.floor(game.countT);
      var scale = 1 + (1 - frac) * 0.25;
      // number sits off to the left so the whole grid stays visible;
      // GO! jumps to centre screen where it cannot be missed
      var cx = label === "GO!" ? W / 2 : 392;
      ctx.save(); ctx.translate(cx, 196); ctx.scale(scale, scale);
      ctx.font = "900 104px Trebuchet MS, sans-serif";
      ctx.lineWidth = 16; ctx.strokeStyle = "rgba(8,25,43,0.92)";
      ctx.strokeText(label, 0, 52);
      ctx.fillStyle = label === "GO!" ? "#7bf1a8" : "#ffd166";
      ctx.fillText(label, 0, 52);
      ctx.restore();
      if (label !== "GO!") {
        ctx.font = "900 27px Trebuchet MS, sans-serif";
        ctx.lineWidth = 7; ctx.strokeStyle = "rgba(8,25,43,0.9)";
        ctx.strokeText("3 LAPS — FIRST ACROSS", 392, 292);
        ctx.strokeText("THE LINE WINS", 392, 328);
        ctx.fillStyle = "#fff";
        ctx.fillText("3 LAPS — FIRST ACROSS", 392, 292);
        ctx.fillText("THE LINE WINS", 392, 328);
      }
    } else if (game.state === "finish") {
      drawPodium(ctx, game, W, H);
    }
    if (game.banner) {
      ctx.font = "900 58px Trebuchet MS, sans-serif";
      ctx.lineWidth = 11; ctx.strokeStyle = "rgba(8,25,43,0.92)";
      ctx.strokeText(game.banner, W / 2, 120);
      ctx.fillStyle = "#ffd166"; ctx.fillText(game.banner, W / 2, 120);
    }
  }

  function drawPodium(ctx, game, W, H) {
    var sorted = game.karts.slice().sort(function (a, b) { return a.place - b.place; });
    var x = W - 470, y = 288;
    panel(ctx, x, y, 440, 404);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166"; ctx.font = "900 40px Trebuchet MS, sans-serif";
    ctx.fillText(game.player.place === 1 ? "🏆 YOU WIN!" : "🏁 FINISH — " + ordinal(game.player.place), x + 220, y + 54);
    ctx.font = "700 23px Trebuchet MS, sans-serif"; ctx.fillStyle = "#bfe6f5";
    ctx.fillText("Your time " + U.fmtTime(game.player.finishTime || game.raceTime) + " · 3 laps complete", x + 220, y + 90);
    ctx.textAlign = "left"; ctx.font = "900 25px Trebuchet MS, sans-serif";
    sorted.forEach(function (k, i) {
      var ry = y + 134 + i * 29;
      if (k.isPlayer) { ctx.fillStyle = "rgba(255,209,102,0.28)"; rr(ctx, x + 18, ry - 24, 404, 30, 8); ctx.fill(); }
      ctx.fillStyle = k.body; ctx.beginPath(); ctx.arc(x + 48, ry - 8, 11, 0, 7); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.fillText((i + 1) + ".  " + k.name, x + 72, ry);
      ctx.textAlign = "right"; ctx.fillStyle = "#bfe6f5";
      ctx.fillText(k.finished ? U.fmtTime(k.finishTime) : "racing…", x + 408, ry);
      ctx.textAlign = "left";
    });
    ctx.textAlign = "center"; ctx.fillStyle = "#fff";
    ctx.font = "900 24px Trebuchet MS, sans-serif";
    ctx.fillText("Press ENTER or click to race again", x + 220, y + 382);
  }

  function draw(ctx, game, W, H) {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(game.camera.zoom, game.camera.zoom);
    ctx.translate(-game.camera.x, -game.camera.y);
    drawWorld(ctx, game);
    // karts sorted so lower ones overlap naturally
    game.karts.slice().sort(function (a, b) { return a.y - b.y; })
      .forEach(function (k) { drawKart(ctx, game, k); });
    drawParticles(ctx, game);
    drawScenery(ctx, game, true);
    ctx.restore();
    drawHUD(ctx, game, W, H);
    drawOverlays(ctx, game, W, H);
  }

  return { draw: draw, itemIcon: itemIcon };
})();
