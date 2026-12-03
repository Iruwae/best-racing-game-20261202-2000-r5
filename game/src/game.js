/* Sunny Day GP — game.js
   Game loop, arcade physics, chase camera, HUD, minimap and touch
   controls. The player follows the spline with a lateral offset;
   speed, steering, laps, sectors and positions all come from lap
   fraction progress, so the race stays readable and fair. */
(function () {
  'use strict';
  var M = window.Math3D;
  var Track = window.Track;

  var TOTAL_LAPS = 3;
  var TOP_SPEED = 89; /* m/s, about 320 km/h */
  var GEAR_EDGES = [0, 60, 100, 140, 180, 220, 260, 300];

  var canvas, ctx, minimap, mctx;
  var W = 1280, H = 720;
  var state = null;
  var frozen = false;
  var rafId = 0;
  var lastT = 0;

  var keys = { up: false, down: false, left: false, right: false, boost: false };

  function gearFor(kmh) {
    var g = 1;
    var i;
    for (i = 0; i < GEAR_EDGES.length; i++) {
      if (kmh >= GEAR_EDGES[i]) g = i + 1;
    }
    return Math.min(8, g);
  }

  function fmtTime(sec) {
    if (sec == null || !isFinite(sec)) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    var ms = Math.floor((sec - Math.floor(sec)) * 1000);
    function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
    return pad(m, 2) + ':' + pad(s, 2) + '.' + pad(ms, 3);
  }

  function resetState() {
    var field = window.Rivals.makeField();
    state = {
      mode: 'countdown', /* countdown | racing | finished */
      countdownT: 3.6,
      countdownShown: '3',
      raceTime: 0,
      player: {
        s: Track.gridSlots[2].s, offset: Track.gridSlots[2].offset,
        speed: 0, lap: 1, total: Track.gridSlots[2].s - 1, yawVis: 0
      },
      rivals: field,
      fuel: 78, ers: 54, drs: false,
      pos: 3, sector: 1, speedKmh: 0, gear: 1,
      camEye: { x: 0, y: 8, z: -14 },
      camTarget: { x: 0, y: 1, z: 0 },
      finishShown: false
    };
    /* Rivals take the other three grid slots. */
    var slots = [Track.gridSlots[0], Track.gridSlots[1], Track.gridSlots[3]];
    for (var i = 0; i < 3; i++) {
      state.rivals[i].s = slots[i].s;
      state.rivals[i].offset = slots[i].offset;
      state.rivals[i].lap = 1;
      state.rivals[i].total = slots[i].s - 1;
      state.rivals[i].speed = 0;
    }
    placeGridCamera();
  }

  function playerWorld() {
    return Track.worldPos(state.player.s, state.player.offset);
  }

  function placeGridCamera() {
    var pw = playerWorld();
    var fx = Math.sin(pw.yaw), fz = Math.cos(pw.yaw);
    state.camEye = { x: pw.x - fx * 10.5, y: pw.y + 3.8, z: pw.z - fz * 10.5 };
    state.camTarget = { x: pw.x + fx * 9, y: pw.y + 1.0, z: pw.z + fz * 9 };
  }

  function carViews() {
    var pw = playerWorld();
    var cars = [{
      key: 'player', x: pw.x, y: pw.y, z: pw.z,
      yaw: pw.yaw + state.player.yawVis
    }];
    var i;
    for (i = 0; i < state.rivals.length; i++) {
      var r = state.rivals[i];
      var rw = Track.worldPos(r.s, r.offset);
      cars.push({ key: r.key, x: rw.x, y: rw.y, z: rw.z, yaw: rw.yaw });
    }
    return cars;
  }

  function updatePlayer(dt) {
    var p = state.player;
    var pw = Track.pointAt(p.s);
    var onGrass = Math.abs(p.offset) > Track.width / 2 + 0.3;
    var accel = 0;
    if (keys.up) accel += 26;
    if (keys.down) accel -= 46;
    if (state.drs && keys.boost && state.ers > 0) accel += 6;
    if (!keys.up && !keys.down) accel -= 7; /* engine braking / drag */
    var limit = TOP_SPEED;
    if (onGrass) limit = 24;
    var corner = window.Rivals.cornerLimit(pw.curve);
    if (p.speed > corner && !keys.down) limit = Math.min(limit, corner + 6);
    p.speed += accel * dt;
    p.speed -= p.speed * 0.12 * dt; /* aero drag */
    if (onGrass) p.speed -= 14 * dt;
    p.speed = M.clamp(p.speed, 0, limit);
    if (state.drs && keys.boost && state.ers > 0) state.ers = Math.max(0, state.ers - 9 * dt);
    else state.ers = Math.min(100, state.ers + 1.2 * dt);

    var steer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
    var latSpeed = steer * (3.5 + p.speed * 0.085);
    p.offset += latSpeed * dt;
    p.offset = M.clamp(p.offset, -8.5, 8.5);
    p.yawVis += ((steer * 0.22) - p.yawVis) * Math.min(1, dt * 6);

    p.s += (p.speed * dt) / Track.totalLength;
    if (p.s >= 1) {
      p.s -= 1;
      p.lap += 1;
      if (p.lap > TOTAL_LAPS) {
        p.lap = TOTAL_LAPS;
        p.s = 0.999;
        state.mode = 'finished';
        state.finishShown = true;
      }
    }
    p.total = (p.lap - 1) + p.s;

    /* Simple rival collision: push apart, scrub a little speed. */
    var i;
    for (i = 0; i < state.rivals.length; i++) {
      var r = state.rivals[i];
      var ds = r.s - p.s;
      if (ds > 0.5) ds -= 1;
      if (ds < -0.5) ds += 1;
      if (Math.abs(ds) < 0.0035 && Math.abs(r.offset - p.offset) < 2.3) {
        var away = (p.offset >= r.offset) ? 1 : -1;
        p.offset = M.clamp(p.offset + away * 6 * dt, -8.5, 8.5);
        p.speed = Math.max(0, p.speed - 6 * dt);
      }
    }

    /* DRS: within a second of the car ahead on a straight. */
    var aheadGap = 1e9;
    for (i = 0; i < state.rivals.length; i++) {
      var g = window.Rivals.gapSeconds(state.rivals[i].total, p.total);
      if (state.rivals[i].total > p.total && g < aheadGap) aheadGap = g;
    }
    state.drs = aheadGap < 1.0 && pw.curve < 0.02;
  }

  function update(dt) {
    if (state.mode === 'countdown') {
      state.countdownT -= dt;
      var n = Math.ceil(state.countdownT - 0.6);
      state.countdownShown = (state.countdownT <= 0.6) ? 'GO!' : String(Math.max(1, n));
      if (state.countdownT <= 0) {
        state.mode = 'racing';
        state.countdownShown = '';
      }
      return;
    }
    if (state.mode !== 'racing') return;
    state.raceTime += dt;
    state.fuel = Math.max(0, state.fuel - dt * 0.012);
    updatePlayer(dt);
    var totals = [];
    var i;
    for (i = 0; i < state.rivals.length; i++) {
      window.Rivals.updateRival(
        state.rivals[i], dt, state.player.total,
        state.player.s, state.player.offset, Track
      );
      totals.push(state.rivals[i].total);
    }
    state.pos = window.Rivals.positionOf(state.player.total, totals);
    state.sector = Math.floor(Track.wrapS(state.player.s) * 3) + 1;
    state.speedKmh = Math.round(state.player.speed * 3.6);
    state.gear = gearFor(state.speedKmh);
  }

  function updateCamera(dt) {
    var pw = playerWorld();
    var fx = Math.sin(pw.yaw), fz = Math.cos(pw.yaw);
    var tx = pw.x + fx * 10, ty = pw.y + 1.0, tz = pw.z + fz * 10;
    var ex = pw.x - fx * 9.8, ey = pw.y + 3.5, ez = pw.z - fz * 9.8;
    var k = 1 - Math.exp(-dt * 5);
    state.camEye.x += (ex - state.camEye.x) * k;
    state.camEye.y += (ey - state.camEye.y) * k;
    state.camEye.z += (ez - state.camEye.z) * k;
    state.camTarget.x += (tx - state.camTarget.x) * k;
    state.camTarget.y += (ty - state.camTarget.y) * k;
    state.camTarget.z += (tz - state.camTarget.z) * k;
  }

  function renderFrame() {
    var pw = playerWorld();
    window.Renderer.draw({
      ctx: ctx, W: W, H: H,
      eye: state.camEye, target: state.camTarget,
      cars: carViews(), speedKmh: state.speedKmh,
      yaw: pw.yaw
    });
  }

  /* ---------------- HUD ---------------- */
  function el(id) { return document.getElementById(id); }

  function setHud(o) {
    if (o.lap != null) el('hud-lap').textContent = 'LAP ' + o.lap + '/' + TOTAL_LAPS;
    if (o.time != null) el('hud-time').textContent = o.time;
    if (o.pos != null) {
      el('hud-pos').textContent = 'POS ' + o.pos + '/4';
      el('hud-pos').className = 'pos ' + (o.pos === 1 ? 'first' : (o.pos <= 2 ? 'podium' : ''));
    }
    if (o.sector != null) el('hud-sector').textContent = 'SECTOR ' + o.sector;
    if (o.speed != null) el('hud-speed').textContent = String(o.speed);
    if (o.gear != null) el('hud-gear').textContent = 'GEAR ' + o.gear;
    if (o.fuel != null) {
      el('hud-fuel-fill').style.width = o.fuel + '%';
      el('hud-fuel-text').textContent = 'FUEL ' + Math.round(o.fuel) + '%';
    }
    if (o.drs != null) {
      var d = el('hud-drs');
      d.textContent = o.drs ? 'DRS READY' : 'DRS';
      d.className = 'drs ' + (o.drs ? 'ready' : 'off');
    }
    if (o.ers != null) el('hud-ers').textContent = 'ERS: ' + Math.round(o.ers) + '%';
    if (o.countdown != null) {
      var c = el('hud-countdown');
      c.textContent = o.countdown;
      c.style.display = o.countdown ? 'block' : 'none';
    }
    if (o.finish != null) el('hud-finish').style.display = o.finish ? 'block' : 'none';
  }

  function syncHud() {
    setHud({
      lap: state.player.lap,
      time: fmtTime(state.raceTime),
      pos: state.pos,
      sector: state.sector,
      speed: state.speedKmh,
      gear: state.gear,
      fuel: state.fuel,
      drs: state.drs,
      ers: state.ers,
      countdown: (state.mode === 'countdown') ? state.countdownShown : '',
      finish: state.finishShown
    });
    if (state.finishShown) el('hud-finish-time').textContent = fmtTime(state.raceTime);
  }

  function drawMinimap() {
    if (!mctx) return;
    var mw = minimap.width, mh = minimap.height;
    mctx.clearRect(0, 0, mw, mh);
    mctx.fillStyle = 'rgba(10,14,20,0.55)';
    mctx.fillRect(0, 0, mw, mh);
    var pts = Track.points;
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    var i;
    for (i = 0; i < pts.length; i++) {
      minX = Math.min(minX, pts[i].x); maxX = Math.max(maxX, pts[i].x);
      minZ = Math.min(minZ, pts[i].z); maxZ = Math.max(maxZ, pts[i].z);
    }
    function map(x, z) {
      return [
        10 + (x - minX) / (maxX - minX) * (mw - 20),
        10 + (z - minZ) / (maxZ - minZ) * (mh - 20)
      ];
    }
    mctx.strokeStyle = '#FFFFFF';
    mctx.lineWidth = 2.5;
    mctx.beginPath();
    for (i = 0; i <= pts.length; i++) {
      var q = map(pts[i % pts.length].x, pts[i % pts.length].z);
      if (i === 0) mctx.moveTo(q[0], q[1]); else mctx.lineTo(q[0], q[1]);
    }
    mctx.stroke();
    function dot(x, z, color, r) {
      var d = map(x, z);
      mctx.fillStyle = color;
      mctx.beginPath();
      mctx.arc(d[0], d[1], r, 0, Math.PI * 2);
      mctx.fill();
      mctx.strokeStyle = '#FFFFFF';
      mctx.lineWidth = 1;
      mctx.stroke();
    }
    var pw = playerWorld();
    for (i = 0; i < state.rivals.length; i++) {
      var r = state.rivals[i];
      var rw = Track.worldPos(r.s, r.offset);
      dot(rw.x, rw.z, window.CarModel.LIVERIES[r.key].body, 3.5);
    }
    dot(pw.x, pw.z, '#E10600', 4.5);
    mctx.fillStyle = '#FFFFFF';
    mctx.font = 'bold 11px Arial, sans-serif';
    mctx.textAlign = 'left';
    mctx.fillText('N', 5, 13);
  }

  function loop(t) {
    if (frozen) return;
    rafId = requestAnimationFrame(loop);
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    update(dt);
    updateCamera(dt);
    renderFrame();
    syncHud();
    drawMinimap();
  }

  /* ---------------- frozen screenshot states ---------------- */
  function freezeShot(cfg) {
    frozen = true;
    if (rafId) cancelAnimationFrame(rafId);
    resetState();
    var p = state.player;
    p.s = cfg.s;
    p.offset = cfg.offset || 0;
    p.speed = (cfg.speedKmh || 0) / 3.6;
    p.lap = cfg.lap;
    p.total = (cfg.lap - 1) + cfg.s;
    state.raceTime = cfg.timeSec || 0;
    state.pos = cfg.pos;
    state.sector = cfg.sector;
    state.speedKmh = cfg.speedKmh || 0;
    state.gear = gearFor(state.speedKmh);
    state.fuel = (cfg.fuel != null) ? cfg.fuel : 78;
    state.ers = (cfg.ers != null) ? cfg.ers : 54;
    state.drs = !!cfg.drs;
    state.mode = cfg.mode || 'racing';
    if (cfg.countdown) {
      state.mode = 'countdown';
      state.countdownShown = cfg.countdown;
    }
    if (cfg.finish) state.finishShown = true;
    var i;
    for (i = 0; i < cfg.rivals.length; i++) {
      var rc = cfg.rivals[i];
      var r = state.rivals[i];
      r.s = rc.s;
      r.offset = rc.offset;
      r.speed = (rc.speedKmh || 0) / 3.6;
      r.lap = rc.lap || cfg.lap;
      r.total = (r.lap - 1) + r.s;
    }
    placeGridCamera();
    /* Nudge the camera a touch wider for the frozen frame. */
    var pw = playerWorld();
    var fx = Math.sin(pw.yaw), fz = Math.cos(pw.yaw);
    state.camEye = { x: pw.x - fx * 10.5, y: pw.y + 3.9, z: pw.z - fz * 10.5 };
    state.camTarget = { x: pw.x + fx * 11, y: pw.y + 0.9, z: pw.z + fz * 11 };
    renderFrame();
    setHud({
      lap: cfg.lap, time: cfg.timeText, pos: cfg.pos, sector: cfg.sector,
      speed: cfg.speedKmh, gear: state.gear, fuel: state.fuel,
      drs: state.drs, ers: state.ers,
      countdown: cfg.countdown || '', finish: !!cfg.finish
    });
    if (cfg.finish) el('hud-finish-time').textContent = cfg.timeText;
    drawMinimap();
  }

  /* ---------------- input ---------------- */
  function bindKeys() {
    var map = {
      ArrowUp: 'up', KeyW: 'up',
      ArrowDown: 'down', KeyS: 'down',
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      ShiftLeft: 'boost', ShiftRight: 'boost'
    };
    window.addEventListener('keydown', function (e) {
      if (map[e.code] != null) { keys[map[e.code]] = true; e.preventDefault(); }
      if (e.code === 'KeyR') { resetState(); }
      if (e.code === 'Enter' && state.mode === 'finished') { resetState(); }
    });
    window.addEventListener('keyup', function (e) {
      if (map[e.code] != null) keys[map[e.code]] = false;
    });
    /* Touch buttons: press-and-hold sets the same key flags. */
    document.querySelectorAll('[data-key]').forEach(function (btn) {
      var k = btn.getAttribute('data-key');
      function on(e) { e.preventDefault(); keys[k] = true; }
      function off(e) { e.preventDefault(); keys[k] = false; }
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('pointercancel', off);
    });
    var restart = el('hud-restart');
    if (restart) restart.addEventListener('click', function () { resetState(); });
  }

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(320, Math.round(r.width));
    H = Math.max(240, Math.round(r.height));
    canvas.width = W;
    canvas.height = H;
  }

  function start() {
    canvas = el('game-canvas');
    ctx = canvas.getContext('2d');
    minimap = el('minimap');
    mctx = minimap.getContext('2d');
    resize();
    window.addEventListener('resize', function () { resize(); if (frozen) renderFrame(); });
    bindKeys();
    resetState();
    if (window.SunnyShots && window.SunnyShots.applyIfShot()) return; /* frozen frame */
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  window.Game = {
    start: start, freezeShot: freezeShot, resetState: resetState,
    gearFor: gearFor, fmtTime: fmtTime, getState: function () { return state; },
    getKeys: function () { return keys; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
