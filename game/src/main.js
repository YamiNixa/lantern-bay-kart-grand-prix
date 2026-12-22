"use strict";
/* Lantern Bay Kart Grand Prix — main.js
   Game state machine (title -> countdown -> 3-lap race -> finish/podium),
   keyboard + mouse input, camera, particles/popups, tiny WebAudio bleeps
   (no audio files), and deterministic ?scene= demo states used for
   screenshots. Demo scenes preset the real game state and hold physics
   still so the frame stays readable; everything drawn is the live game. */
(function () {
  var U = LBK.util, T = LBK.Track;
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var W = canvas.width, H = canvas.height;
  var LAPS = 3;

  var game = {
    state: "title", time: 0, raceTime: 0, countT: 0, banner: null,
    karts: [], player: null, boxes: [], slicks: [], fireflies: [],
    particles: [], popups: [], floaters: [],
    camera: { x: 0, y: 0, zoom: 1 },
    input: { up: false, down: false, left: false, right: false, drift: false },
    demo: null, lastLapShown: 1
  };

  /* ---------- audio: oscillator bleeps, created on first user gesture --- */
  var audio = null, engine = null;
  function ensureAudio() {
    if (audio || game.demo) return;
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      engine = { osc: audio.createOscillator(), gain: audio.createGain() };
      engine.osc.type = "sawtooth"; engine.osc.frequency.value = 70;
      engine.gain.gain.value = 0;
      var filter = audio.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = 520;
      engine.osc.connect(filter); filter.connect(engine.gain);
      engine.gain.connect(audio.destination); engine.osc.start();
    } catch (e) { audio = null; }
  }
  function beep(freq, dur, type, vol, slideTo) {
    if (!audio) return;
    var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = type || "square"; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(audio.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  game.sfx = function (name) {
    if (!name || !audio) return;
    if (name === "count") beep(440, 0.16, "square", 0.07);
    else if (name === "go") beep(880, 0.42, "square", 0.09);
    else if (name === "pickup") { beep(660, 0.1, "triangle", 0.08); setTimeout(function () { beep(990, 0.14, "triangle", 0.08); }, 70); }
    else if (name === "boost") beep(300, 0.4, "sawtooth", 0.07, 980);
    else if (name === "shield") beep(520, 0.3, "sine", 0.09, 1040);
    else if (name === "hit") beep(220, 0.4, "square", 0.09, 70);
    else if (name === "firefly") beep(1200, 0.35, "sine", 0.06, 1900);
    else if (name === "bump") beep(140, 0.09, "triangle", 0.05);
    else if (name === "lap") { beep(784, 0.14, "triangle", 0.08); setTimeout(function () { beep(1046, 0.2, "triangle", 0.08); }, 110); }
    else if (name === "finish") [523, 659, 784, 1046].forEach(function (f, i) {
      setTimeout(function () { beep(f, 0.3, "triangle", 0.09); }, i * 150);
    });
  };

  /* ---------- particles & popups ---------- */
  function addParticle(p) {
    if (game.particles.length > 420) game.particles.shift();
    game.particles.push(p);
  }
  game.spawnSmoke = function (k) {
    var bx = k.x - Math.cos(k.angle) * 30, by = k.y - Math.sin(k.angle) * 30;
    addParticle({ x: bx + (Math.random() - 0.5) * 22, y: by + (Math.random() - 0.5) * 22,
      vx: -k.vx * 0.12, vy: -k.vy * 0.12 - 14, r: 11 + Math.random() * 9,
      life: 0.65, maxLife: 0.65, color: "#e9ecef", alpha: 0.55 });
  };
  game.spawnFlame = function (k) {
    var bx = k.x - Math.cos(k.angle) * 40, by = k.y - Math.sin(k.angle) * 40;
    addParticle({ x: bx, y: by, vx: -Math.cos(k.angle) * 130, vy: -Math.sin(k.angle) * 130,
      r: 10 + Math.random() * 8, life: 0.3, maxLife: 0.3,
      color: Math.random() < 0.5 ? "#ff8500" : "#ffd166", alpha: 0.9 });
  };
  game.burst = function (x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 190;
      addParticle({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: 4 + Math.random() * 6, life: 0.55, maxLife: 0.55, color: color, alpha: 1 });
    }
  };
  game.trail = function (x, y) {
    addParticle({ x: x, y: y, vx: 0, vy: -12, r: 6, life: 0.45, maxLife: 0.45,
      color: "#ffd166", alpha: 0.8 });
  };
  game.popup = function (text, color) {
    game.popups = game.popups.filter(function (p) { return p.text !== text; });
    game.popups.push({ text: text, color: color || "#fff", life: 1.7 });
    if (game.popups.length > 2) game.popups.shift();
  };
  game.popupAt = function (k, text, color) {
    game.floaters.push({ text: text, color: color, life: 1.4, x: k.x, y: k.y - 74, sx: 0, sy: 0 });
  };

  /* ---------- race setup ---------- */
  function resetRace() {
    game.karts = LBK.Karts.createGrid();
    game.player = game.karts[0];
    LBK.Items.reset(game);
    game.particles = []; game.popups = []; game.floaters = [];
    game.raceTime = 0; game.banner = null; game.lastLapShown = 1;
    snapCamera();
  }
  function snapCamera() {
    var p = game.player;
    game.camera.x = p.x + Math.cos(p.angle) * 70;
    game.camera.y = p.y + Math.sin(p.angle) * 70;
  }
  function startCountdown() {
    resetRace();
    game.state = "countdown";
    game.countT = 3.4;
    game.lastCount = 4;
  }

  function updatePlaces() {
    var sorted = game.karts.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach(function (k, i) { k.place = i + 1; });
  }

  function playerControl() {
    var i = game.input;
    return {
      throttle: i.up ? 1 : (i.down ? -1 : 0),
      steer: (i.right ? 1 : 0) - (i.left ? 1 : 0),
      drift: i.drift, useItem: false, pace: 1
    };
  }

  function stepRace(dt) {
    if (game.state === "race" || game.state === "finish") game.raceTime += dt;
    game.karts.forEach(function (k) {
      var ctrl;
      if (k.isPlayer && game.state === "race") ctrl = playerControl();
      else if (game.state === "countdown" || game.state === "title")
        ctrl = { throttle: 0, steer: 0, drift: false, useItem: false, pace: 1 };
      else ctrl = LBK.Karts.aiControl(game, k, dt); // rivals, and victory cruise
      if (ctrl.useItem) LBK.Items.useItem(game, k);
      LBK.Karts.step(game, k, ctrl, dt);
    });
    LBK.Karts.collide(game);
    if (game.state === "race" || game.state === "finish") LBK.Items.update(game, dt);
    updatePlaces();

    game.karts.forEach(function (k) {
      k.lap = U.clamp(Math.floor(k.progress / T.N) + 1, 1, LAPS);
      if (!k.finished && k.progress >= LAPS * T.N && game.state !== "countdown") {
        k.finished = true; k.finishTime = game.raceTime;
        if (k.isPlayer) {
          game.state = "finish";
          game.banner = "🏁 FINISH!";
          game.sfx("finish");
          confetti(k.x, k.y);
        }
      }
    });
    var lap = game.player.lap;
    if (game.state === "race" && lap > game.lastLapShown) {
      game.lastLapShown = lap;
      game.popup(lap >= LAPS ? "FINAL LAP!" : "LAP " + lap + "!", "#ffd166");
      game.sfx("lap");
    }
  }

  function confetti(x, y) {
    var colors = ["#e63946", "#ffd166", "#2a9d8f", "#4361ee", "#f72585", "#7bf1a8"];
    for (var i = 0; i < 130; i++) {
      addParticle({ x: x + (Math.random() - 0.5) * 520, y: y - 160 - Math.random() * 220,
        vx: (Math.random() - 0.5) * 70, vy: 55 + Math.random() * 95,
        r: 4.5 + Math.random() * 5, life: 2.6, maxLife: 2.6,
        color: colors[i % colors.length], alpha: 1 });
    }
  }

  /* ---------- demo scenes (screenshot states, real game code) ---------- */
  function placeKart(k, progress, lateral, speed, angleOff) {
    var p = T.pointAt(progress, lateral);
    k.x = p.x; k.y = p.y;
    k.angle = p.angle + (angleOff || 0);
    k.vx = Math.cos(p.angle) * (speed || 0);
    k.vy = Math.sin(p.angle) * (speed || 0);
    k.speedF = speed || 0;
    k.progress = progress;
    k.rawIdx = ((progress % T.N) + T.N) % T.N;
    k.lap = U.clamp(Math.floor(progress / T.N) + 1, 1, LAPS);
    LBK.Karts.locate(k);
    k.progress = progress; // locate() may nudge; the preset is exact
  }
  function presetOthers(offsets) {
    // offsets: [progressDelta, lateral, speed] for rivals in roster order
    game.karts.slice(1).forEach(function (k, i) {
      var o = offsets[i];
      placeKart(k, game.player.progress + o[0], o[1], o[2]);
    });
    updatePlaces();
  }
  function setupScene(name) {
    game.demo = name;
    resetRace();
    var p = game.player;
    if (name === "grid") {
      game.state = "countdown"; game.countT = 2.6; game.raceTime = 0;
      game.camera.zoom = 0.78; // pull back so all eight grid slots show
    } else if (name === "race") {
      game.state = "race"; game.raceTime = 84.6;
      placeKart(p, T.N + 562, -8, 432);
      p.item = "pepper";
      presetOthers([[34, -46, 428], [16, 44, 421], [-20, -40, 415],
                    [-38, 38, 408], [-56, -30, 402], [-74, 30, 396], [-94, -18, 390]]);
      game.popup("LAP 2 — CHASE THEM DOWN!", "#ffd166");
    } else if (name === "drift") {
      game.state = "race"; game.raceTime = 121.3;
      placeKart(p, T.N + 238, 6, 468, 0.52);
      p.drift = true; p.driftDir = 1; p.driftCharge = 1.05; p.boostT = 0.8;
      p.item = "shield";
      presetOthers([[30, -34, 300], [-36, 46, 420], [-60, -40, 410],
                    [-84, 32, 400], [-108, -28, 392], [-132, 24, 385], [-158, -16, 378]]);
      var victim = game.karts[1];
      victim.spinT = 0.85; victim.vx *= 0.35; victim.vy *= 0.35; victim.speedF = 105;
      var fp = T.pointAt(p.progress + 19, -18);
      game.fireflies.push({ x: fp.x, y: fp.y, vx: 420, vy: 120,
                            target: victim, owner: p, life: 5 });
      var jamP = T.pointAt(p.progress + 9, 54);
      game.slicks.push({ x: jamP.x, y: jamP.y, owner: game.karts[2], age: 3 });
      for (var i = 0; i < 13; i++) { game.spawnSmoke(p); game.spawnFlame(p); }
      game.particles.forEach(function (pt, i2) {
        pt.x -= Math.cos(p.angle) * i2 * 3.1;
        pt.y -= Math.sin(p.angle) * i2 * 3.1 + (i2 % 5) * 2.4;
        pt.life = pt.maxLife;
      });
      game.popup("DRIFT BOOST!", "#ffd166");
      game.popupAt(victim, "SPUN OUT!", "#ff8fa3");
    } else if (name === "finish") {
      game.state = "finish"; game.raceTime = 172.4;
      placeKart(p, LAPS * T.N + 16, -10, 462);
      p.finished = true; p.finishTime = 172.4; p.lap = 3; p.boostT = 0.6;
      presetOthers([[-34, 40, 438], [-72, -42, 425], [-110, 34, 414],
                    [-148, -30, 405], [-186, 26, 397], [-226, -20, 389], [-268, 14, 380]]);
      game.banner = "🏁 FINISH!";
      confetti(p.x, p.y);
      game.particles.forEach(function (pt) { pt.life = pt.maxLife; });
    }
    snapCamera();
    updatePlaces();
  }

  /* ---------- input ---------- */
  var KEYMAP = {
    ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
    ShiftLeft: "drift", ShiftRight: "drift"
  };
  window.addEventListener("keydown", function (e) {
    ensureAudio();
    if (KEYMAP[e.code]) { game.input[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      primaryAction();
    }
    if (e.code === "KeyR" && game.state !== "title") startCountdown();
  });
  window.addEventListener("keyup", function (e) {
    if (KEYMAP[e.code]) game.input[KEYMAP[e.code]] = false;
  });
  canvas.addEventListener("pointerdown", function () {
    ensureAudio();
    primaryAction();
  });
  function primaryAction() {
    if (game.demo) return;
    if (game.state === "title" || game.state === "finish") startCountdown();
    else if (game.state === "race") LBK.Items.useItem(game, game.player);
  }

  /* ---------- main loop ---------- */
  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    game.time += dt;

    if (game.demo) {
      // hold the preset moment; only ambient motion (bobbing boxes,
      // drifting smoke/confetti) keeps the frame alive
      game.particles.forEach(function (pt) {
        pt.x += pt.vx * dt * 0.35; pt.y += pt.vy * dt * 0.35;
      });
    } else if (game.state === "countdown") {
      game.countT -= dt;
      var n = Math.ceil(game.countT);
      if (n !== game.lastCount && n >= 1 && n <= 3) { game.lastCount = n; game.sfx("count"); }
      stepRace(dt);
      if (game.countT <= 0) {
        game.state = "race";
        game.popup("GO!", "#7bf1a8");
        game.sfx("go");
      }
    } else if (game.state === "race" || game.state === "finish") {
      stepRace(dt / 2); stepRace(dt / 2);
    } else {
      stepRace(dt); // title: karts idle on the grid behind the panel
    }

    if (!game.demo) {
      game.particles = game.particles.filter(function (pt) {
        pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        return pt.life > 0;
      });
      game.popups = game.popups.filter(function (pop) {
        pop.life -= dt; return pop.life > 0;
      });
      game.floaters = game.floaters.filter(function (f) {
        f.life -= dt; f.y -= 34 * dt; return f.life > 0;
      });
      // camera chases the player with a little look-ahead
      var p = game.player;
      var tx = p.x + p.vx * 0.34, ty = p.y + p.vy * 0.34;
      var ease = 1 - Math.pow(0.0018, dt);
      game.camera.x += (tx - game.camera.x) * ease;
      game.camera.y += (ty - game.camera.y) * ease;
      if (engine && audio) {
        var racing = game.state === "race" || game.state === "finish";
        engine.osc.frequency.value = 62 + Math.abs(p.speedF) * 0.34 + (p.boostT > 0 ? 46 : 0);
        engine.gain.gain.value = racing ? 0.016 : 0;
      }
    }
    // world -> screen for floating labels
    game.floaters.forEach(function (f) {
      f.sx = W / 2 + (f.x - game.camera.x) * game.camera.zoom;
      f.sy = H / 2 + (f.y - game.camera.y) * game.camera.zoom;
    });

    LBK.Render.draw(ctx, game, W, H);
  }

  var scene = new URLSearchParams(window.location.search).get("scene");
  if (scene && ["grid", "race", "drift", "finish"].indexOf(scene) >= 0) setupScene(scene);
  else { resetRace(); game.state = "title"; }
  requestAnimationFrame(frame);
})();
