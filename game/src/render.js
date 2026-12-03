/* Sunny Day GP — render.js
   Hand-written software 3D renderer: bright blue sky, sun, clouds and
   distant hills in 2D, then every world face (grass, asphalt, curbs,
   grandstands, trees, buildings, gantry, cars) projected with a
   perspective camera and painted far-to-near. Daylight shading on
   every face, soft shadows under the cars, speed lines when fast. */
(function () {
  'use strict';
  var M = window.Math3D;
  var Track = window.Track;

  var SKY_TOP = '#2E7DE8';
  var SKY_HORIZON = '#BFE3FF';
  var SUN_COLOR = '#FFF6C9';
  var HILL_COLOR = '#7BC47F';
  var GRASS_A = '#4CAF50';
  var GRASS_B = '#52B457';
  var ASPHALT = '#6B7280';
  var ASPHALT_B = '#757E8C';
  var CURB_RED = '#E5484D';
  var CURB_WHITE = '#F5F5F0';

  function octaFaces(faces, cx, cy, cz, r, color) {
    var top = [cx, cy + r, cz], bot = [cx, cy - r, cz];
    var eq = [
      [cx + r, cy, cz], [cx, cy, cz + r],
      [cx - r, cy, cz], [cx, cy, cz - r]
    ];
    var i;
    for (i = 0; i < 4; i++) {
      faces.push({ v: [top, eq[i], eq[(i + 1) % 4]], color: color, cull: true });
      faces.push({ v: [bot, eq[(i + 1) % 4], eq[i]], color: color, cull: true });
    }
  }

  function boxFaces(faces, cx, cy, cz, sx, sy, sz, color) {
    var hx = sx / 2, hy = sy / 2, hz = sz / 2;
    var x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
    faces.push({ v: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], color: color, cull: true });
    faces.push({ v: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], color: color, cull: true });
    faces.push({ v: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], color: color, cull: true });
    faces.push({ v: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], color: color, cull: true });
    faces.push({ v: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], color: color, cull: true });
    faces.push({ v: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], color: color, cull: true });
  }

  /* A box oriented along the track: p = pointAt(s), along in metres
     (tangent), lat in metres (left normal), up in metres. */
  function orientedBox(faces, p, alongC, latC, upC, sAlong, sLat, sUp, color) {
    function corner(a, l, u) {
      return [
        p.x + p.tx * a + p.nx * l,
        p.y + u,
        p.z + p.tz * a + p.nz * l
      ];
    }
    var ha = sAlong / 2, hl = sLat / 2, hu = sUp / 2;
    var c = [];
    var ai, li, ui;
    for (ai = 0; ai < 2; ai++) for (li = 0; li < 2; li++) for (ui = 0; ui < 2; ui++) {
      c.push(corner(alongC + (ai ? ha : -ha), latC + (li ? hl : -hl), upC + (ui ? hu : -hu)));
    }
    /* c order: a0l0u0, a0l0u1, a0l1u0, a0l1u1, a1l0u0, a1l0u1, a1l1u0, a1l1u1 */
    faces.push({ v: [c[1], c[5], c[7], c[3]], color: color, cull: true });
    faces.push({ v: [c[0], c[2], c[6], c[4]], color: color, cull: true });
    faces.push({ v: [c[0], c[4], c[5], c[1]], color: color, cull: true });
    faces.push({ v: [c[2], c[3], c[7], c[6]], color: color, cull: true });
    faces.push({ v: [c[4], c[6], c[7], c[5]], color: color, cull: true });
    faces.push({ v: [c[0], c[1], c[3], c[2]], color: color, cull: true });
  }

  function localPoint(p, along, lat, up) {
    return {
      x: p.x + p.tx * along + p.nx * lat,
      y: p.y + up,
      z: p.z + p.tz * along + p.nz * lat
    };
  }

  function quadWorld(faces, p, corners, color) {
    /* corners: [[along, lat, up], ...] in track-local space */
    var v = corners.map(function (c) {
      var w = localPoint(p, c[0], c[1], c[2]);
      return [w.x, w.y, w.z];
    });
    faces.push({ v: v, color: color, cull: false });
  }

  function buildTrackFaces(faces) {
    var pts = Track.points;
    var i;
    for (i = 0; i < Track.count; i++) {
      var p = pts[i], q = pts[(i + 1) % Track.count];
      var hw = Track.width / 2;
      /* Grass strip following the hills, track ribbon on top of it. */
      faces.push({
        v: [
          [p.x - p.nx * 42, p.y - 0.10, p.z - p.nz * 42],
          [p.x + p.nx * 42, p.y - 0.10, p.z + p.nz * 42],
          [q.x + q.nx * 42, q.y - 0.10, q.z + q.nz * 42],
          [q.x - q.nx * 42, q.y - 0.10, q.z - q.nz * 42]
        ],
        color: (Math.floor(i / 6) % 2 === 0) ? GRASS_A : GRASS_B, cull: false
      });
      /* Asphalt ribbon. */
      faces.push({
        v: [
          [p.x - p.nx * hw, p.y + 0.02, p.z - p.nz * hw],
          [p.x + p.nx * hw, p.y + 0.02, p.z + p.nz * hw],
          [q.x + q.nx * hw, q.y + 0.02, q.z + q.nz * hw],
          [q.x - q.nx * hw, q.y + 0.02, q.z - q.nz * hw]
        ],
        color: (i % 2 === 0) ? ASPHALT : ASPHALT_B, cull: false
      });
      /* White edge lines. */
      var e = 0.35;
      faces.push({
        v: [
          [p.x - p.nx * (hw - e), p.y + 0.05, p.z - p.nz * (hw - e)],
          [p.x - p.nx * hw, p.y + 0.05, p.z - p.nz * hw],
          [q.x - q.nx * hw, q.y + 0.05, q.z - q.nz * hw],
          [q.x - q.nx * (hw - e), q.y + 0.05, q.z - q.nz * (hw - e)]
        ], color: '#FFFFFF', cull: false
      });
      faces.push({
        v: [
          [p.x + p.nx * (hw - e), p.y + 0.05, p.z + p.nz * (hw - e)],
          [p.x + p.nx * hw, p.y + 0.05, p.z + p.nz * hw],
          [q.x + q.nx * hw, q.y + 0.05, q.z + q.nz * hw],
          [q.x + q.nx * (hw - e), q.y + 0.05, q.z + q.nz * (hw - e)]
        ], color: '#FFFFFF', cull: false
      });
      /* Centre dashes. */
      if (i % 4 === 0) {
        faces.push({
          v: [
            [p.x - p.nx * 0.25, p.y + 0.05, p.z - p.nz * 0.25],
            [p.x + p.nx * 0.25, p.y + 0.05, p.z + p.nz * 0.25],
            [q.x + q.nx * 0.25, q.y + 0.05, q.z + q.nz * 0.25],
            [q.x - q.nx * 0.25, q.y + 0.05, q.z - q.nz * 0.25]
          ], color: '#FFFFFF', cull: false
        });
      }
      /* Red-white curbs on the outside of sharp corners. */
      if (Track.curbIdx[i]) {
        var turn = pts[(i + 2) % Track.count];
        var cross = p.tx * turn.tz - p.tz * turn.tx;
        var outSide = (cross > 0) ? -1 : 1; /* outside of the turn */
        var curbColor = (Math.floor(i / 2) % 2 === 0) ? CURB_RED : CURB_WHITE;
        var c0 = hw, c1 = hw + 1.1;
        faces.push({
          v: [
            [p.x + p.nx * c0 * outSide, p.y + 0.05, p.z + p.nz * c0 * outSide],
            [p.x + p.nx * c1 * outSide, p.y + 0.05, p.z + p.nz * c1 * outSide],
            [q.x + q.nx * c1 * outSide, q.y + 0.05, q.z + q.nz * c1 * outSide],
            [q.x + q.nx * c0 * outSide, q.y + 0.05, q.z + q.nz * c0 * outSide]
          ], color: curbColor, cull: false
        });
      }
    }
    /* Checkered start/finish line at s = 0. */
    var p0 = Track.pointAt(0.0004);
    var row, col;
    for (row = 0; row < 2; row++) {
      for (col = 0; col < 8; col++) {
        var latA = -6 + col * 1.5, latB = latA + 1.5;
        var aA = -1.6 + row * 1.6, aB = aA + 1.6;
        var w0 = localPoint(p0, aA, latA, 0.06);
        var w1 = localPoint(p0, aA, latB, 0.06);
        var w2 = localPoint(p0, aB, latB, 0.06);
        var w3 = localPoint(p0, aB, latA, 0.06);
        faces.push({
          v: [[w0.x, w0.y, w0.z], [w1.x, w1.y, w1.z], [w2.x, w2.y, w2.z], [w3.x, w3.y, w3.z]],
          color: ((row + col) % 2 === 0) ? '#111111' : '#FFFFFF', cull: false
        });
      }
    }
  }

  function buildSceneryFaces(faces) {
    var i, j;
    /* Far ground plane so the horizon never shows void. */
    var G = 420;
    faces.push({
      v: [[-G, -0.15, -G], [G, -0.15, -G], [G, -0.15, G], [-G, -0.15, G]],
      color: '#55AE57', cull: false
    });
    /* Grandstands: platform, three rising seat rows in team colours,
       crowd dots, roof and posts. */
    Track.grandstands.forEach(function (g) {
      var p = Track.pointAt(g.s);
      var lat = g.side * g.dist;
      var L = g.length;
      orientedBox(faces, p, 0, lat, 0.6, L, 9, 1.2, '#3A3F47');
      var rows = [
        { lat: g.side * 2.2, up: 1.6, c: '#E10600' },
        { lat: g.side * 4.4, up: 3.0, c: '#FFC800' },
        { lat: g.side * 6.6, up: 4.4, c: '#1E5BFF' }
      ];
      rows.forEach(function (r) {
        var rowLat = lat + r.lat;
        quadWorld(faces, p, [
          [-L / 2, rowLat, r.up],
          [L / 2, rowLat, r.up],
          [L / 2, rowLat + g.side * 1.8, r.up + 0.9],
          [-L / 2, rowLat + g.side * 1.8, r.up + 0.9]
        ], r.c);
      });
      /* Crowd: bright dots scattered across the seat rows. */
      var rnd = M.rng(1000 + Math.round(g.s * 10000));
      var crowd = ['#FFFFFF', '#FFD166', '#FF6B6B', '#4ECDC4', '#F7FFF7', '#FF9F1C'];
      for (i = 0; i < 42; i++) {
        var a = (rnd() - 0.5) * (L - 2);
        var rr = rows[Math.floor(rnd() * 3)];
        var cl = lat + rr.lat + g.side * (0.3 + rnd() * 1.2);
        var cu = rr.up + 0.15 + rnd() * 0.5;
        var cc = crowd[Math.floor(rnd() * crowd.length)];
        quadWorld(faces, p, [
          [a - 0.35, cl, cu], [a + 0.35, cl, cu],
          [a + 0.35, cl + g.side * 0.5, cu + 0.45], [a - 0.35, cl + g.side * 0.5, cu + 0.45]
        ], cc);
      }
      /* Roof + posts. */
      quadWorld(faces, p, [
        [-L / 2, lat + g.side * 1.5, 6.4], [L / 2, lat + g.side * 1.5, 6.4],
        [L / 2, lat + g.side * 9.5, 7.2], [-L / 2, lat + g.side * 9.5, 7.2]
      ], g.hue);
      orientedBox(faces, p, -L / 2 + 1, lat + g.side * 2, 3.2, 0.4, 0.4, 6.4, '#2B2F36');
      orientedBox(faces, p, L / 2 - 1, lat + g.side * 2, 3.2, 0.4, 0.4, 6.4, '#2B2F36');
    });
    /* Trees: brown trunk + two green foliage blobs. */
    Track.trees.forEach(function (t) {
      var p = Track.pointAt(t.s);
      var lat = t.side * t.dist;
      var base = localPoint(p, 0, lat, 0);
      boxFaces(faces, base.x, base.y + t.h * 0.22, base.z, 0.5, t.h * 0.45, 0.5, '#7A4A21');
      octaFaces(faces, base.x, base.y + t.h * 0.62, base.z, t.w * 0.72, t.green);
      octaFaces(faces, base.x, base.y + t.h * 0.98, base.z, t.w * 0.50, M.mixHex(t.green, '#FFFFFF', 0.18));
    });
    /* Buildings: pastel box, flat roof, window grid on the track side. */
    Track.buildings.forEach(function (b) {
      var p = Track.pointAt(b.s);
      var lat = b.side * b.dist;
      orientedBox(faces, p, 0, lat, b.h / 2, b.w, b.d, b.h, b.color);
      orientedBox(faces, p, 0, lat, b.h + 0.15, b.w + 0.6, b.d + 0.6, 0.3, '#E8E2D6');
      var wallLat = lat - b.side * (b.d / 2 + 0.07);
      var winRnd = M.rng(500 + Math.round(b.s * 10000) + b.w);
      for (i = 0; i < b.floors; i++) {
        for (j = 0; j < 4; j++) {
          var wa = -b.w / 2 + 1.6 + j * (b.w - 3.2) / 3;
          var wu = 2.2 + i * (b.h - 3.5) / Math.max(1, b.floors - 1);
          var lit = winRnd() < 0.35;
          quadWorld(faces, p, [
            [wa - 0.7, wallLat, wu - 0.8], [wa + 0.7, wallLat, wu - 0.8],
            [wa + 0.7, wallLat, wu + 0.8], [wa - 0.7, wallLat, wu + 0.8]
          ], lit ? '#FFE9A8' : '#2B3A4A');
        }
      }
    });
    /* Flag poles with coloured banners. */
    Track.flags.forEach(function (f) {
      var p = Track.pointAt(f.s);
      var lat = f.side * f.dist;
      orientedBox(faces, p, 0, lat, 2.5, 0.14, 0.14, 5.0, '#D8DDE3');
      quadWorld(faces, p, [
        [0, lat, 4.9], [1.9, lat, 4.9], [1.9, lat, 3.9], [0, lat, 3.9]
      ], f.color);
    });
    /* Start gantry: two posts + beam across the track. */
    var g0 = Track.pointAt(0);
    orientedBox(faces, g0, 0, -7.2, 3.4, 0.7, 0.7, 6.8, '#22252B');
    orientedBox(faces, g0, 0, 7.2, 3.4, 0.7, 0.7, 6.8, '#22252B');
    orientedBox(faces, g0, 0, 0, 6.9, 1.4, 15.2, 1.1, '#FFFFFF');
    quadWorld(faces, g0, [
      [-0.75, -7.0, 6.4], [0.75, -7.0, 6.4], [0.75, 7.0, 6.4], [-0.75, 7.0, 6.4]
    ], '#E10600');
  }

  function buildCarFaces(faces, car) {
    var model = window.CarModel.getModel(car.key);
    var cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
    var i, f, v;
    for (i = 0; i < model.faces.length; i++) {
      f = model.faces[i];
      var world = [];
      for (var k = 0; k < f.v.length; k++) {
        v = f.v[k];
        var lx = v[0], ly = v[1], lz = v[2];
        /* rotY(yaw): x' = x*cos + z*sin, z' = -x*sin + z*cos */
        world.push([
          car.x + lx * cos + lz * sin,
          car.y + ly,
          car.z - lx * sin + lz * cos
        ]);
      }
      faces.push({ v: world, color: f.color, cull: true, car: car });
    }
    /* Store number anchors in world space for the 2D text pass. */
    car._anchors = {};
    var names = Object.keys(model.numberAnchors);
    for (i = 0; i < names.length; i++) {
      var a = model.numberAnchors[names[i]];
      car._anchors[names[i]] = {
        x: car.x + a[0] * cos + a[2] * sin,
        y: car.y + a[1],
        z: car.z - a[0] * sin + a[2] * cos
      };
    }
    car._number = model.number;
  }

  function drawSky(ctx, W, H, horizonY, yaw) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, SKY_TOP);
    grad.addColorStop(0.55, '#7FB8F5');
    grad.addColorStop(0.75, SKY_HORIZON);
    grad.addColorStop(1, SKY_HORIZON);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    /* Sun with glow, upper right of the frame. */
    var sunX = W * 0.78, sunY = H * 0.13;
    var glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
    glow.addColorStop(0, 'rgba(255,246,201,0.95)');
    glow.addColorStop(0.4, 'rgba(255,246,201,0.45)');
    glow.addColorStop(1, 'rgba(255,246,201,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 95, sunY - 95, 190, 190);
    ctx.fillStyle = SUN_COLOR;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
    /* Puffy procedural clouds, drifting with camera yaw. */
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    var shift = ((yaw * 180 / Math.PI) % 360 + 360) % 360;
    for (var i = 0; i < 7; i++) {
      var cx = (((i * 197 + 80 + shift * 2.2) % (W + 260)) - 130);
      var cy = 36 + (i * 53) % 130;
      var s = 1 + (i % 3) * 0.35;
      ctx.beginPath();
      ctx.arc(cx, cy, 22 * s, 0, Math.PI * 2);
      ctx.arc(cx + 24 * s, cy + 4 * s, 17 * s, 0, Math.PI * 2);
      ctx.arc(cx - 24 * s, cy + 6 * s, 15 * s, 0, Math.PI * 2);
      ctx.arc(cx + 6 * s, cy - 12 * s, 15 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    /* Distant green hills along the horizon. */
    var hy = Math.max(0, Math.min(H, horizonY));
    ctx.fillStyle = HILL_COLOR;
    ctx.beginPath();
    ctx.moveTo(0, hy + 46);
    for (var x = 0; x <= W; x += 16) {
      var bump = Math.sin(x * 0.011 + 1.3) * 22 + Math.sin(x * 0.027 + 4.0) * 10;
      ctx.lineTo(x, hy + 18 + bump);
    }
    ctx.lineTo(W, hy + 46);
    ctx.closePath();
    ctx.fill();
    /* Second, paler hill ridge behind the first. */
    ctx.fillStyle = '#8ED08A';
    ctx.beginPath();
    ctx.moveTo(0, hy + 30);
    for (var x2 = 0; x2 <= W; x2 += 16) {
      var b2 = Math.sin(x2 * 0.008 + 3.1) * 16 + Math.sin(x2 * 0.02 + 0.7) * 8;
      ctx.lineTo(x2, hy + 8 + b2);
    }
    ctx.lineTo(W, hy + 30);
    ctx.closePath();
    ctx.fill();
  }

  /* Main entry: draw one frame. view = {ctx,W,H,eye,target,cars,speedKmh,yaw} */
  function draw(view) {
    var ctx = view.ctx, W = view.W, H = view.H;
    var viewMat = M.lookAt(view.eye, view.target, M.v3(0, 1, 0));
    var projMat = M.perspective(70, W / H, 0.5, 900);

    /* Horizon screen height from a far point straight ahead. */
    var fwd = M.vNorm(M.vSub(view.target, view.eye));
    var farPt = M.vAdd(view.eye, M.vScale(fwd, 600));
    farPt.y = view.eye.y - 2;
    var farScr = M.projectPoint(farPt, viewMat, projMat, W, H);
    var horizonY = farScr ? farScr.y : H * 0.42;

    drawSky(ctx, W, H, horizonY, view.yaw || 0);

    var faces = [];
    buildTrackFaces(faces);
    buildSceneryFaces(faces);
    var ci;
    for (ci = 0; ci < view.cars.length; ci++) buildCarFaces(faces, view.cars[ci]);

    /* Project, shade, cull, sort far-to-near. */
    var drawList = [];
    var i, j;
    for (i = 0; i < faces.length; i++) {
      var f = faces[i];
      var pts = [];
      var ok = true;
      var depthSum = 0;
      for (j = 0; j < f.v.length; j++) {
        var wp = { x: f.v[j][0], y: f.v[j][1], z: f.v[j][2] };
        var sp = M.projectPoint(wp, viewMat, projMat, W, H);
        if (!sp) { ok = false; break; }
        pts.push(sp);
        depthSum += sp.depth;
      }
      if (!ok) continue;
      var verts = f.v.map(function (a) { return { x: a[0], y: a[1], z: a[2] }; });
      var nrm = M.faceNormal(verts);
      if (f.cull) {
        var centre = { x: 0, y: 0, z: 0 };
        for (j = 0; j < verts.length; j++) {
          centre.x += verts[j].x; centre.y += verts[j].y; centre.z += verts[j].z;
        }
        centre.x /= verts.length; centre.y /= verts.length; centre.z /= verts.length;
        var toCam = M.vSub(view.eye, centre);
        if (M.vDot(nrm, toCam) <= 0.001) continue;
      }
      var bright = M.shadeFactor(nrm);
      drawList.push({ pts: pts, depth: depthSum / f.v.length, fill: M.shadeHex(f.color, bright) });
    }
    drawList.sort(function (a, b) { return b.depth - a.depth; });
    for (i = 0; i < drawList.length; i++) {
      var d = drawList[i];
      ctx.fillStyle = d.fill;
      ctx.beginPath();
      ctx.moveTo(d.pts[0].x, d.pts[0].y);
      for (j = 1; j < d.pts.length; j++) ctx.lineTo(d.pts[j].x, d.pts[j].y);
      ctx.closePath();
      ctx.fill();
    }

    /* Soft shadows: dark ellipses under each car. */
    for (ci = 0; ci < view.cars.length; ci++) {
      var car = view.cars[ci];
      var gp = M.projectPoint({ x: car.x, y: car.y + 0.05, z: car.z }, viewMat, projMat, W, H);
      if (!gp) continue;
      var scale = M.clamp(900 / gp.depth, 0.4, 3.2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(gp.x, gp.y + 6 * scale, 34 * scale, 12 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* Car numbers: on the nose when the front faces the camera, on the
       rear-wing endplate when seen from behind (chase view), so the
       number never floats over the wrong end of the car. */
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (ci = 0; ci < view.cars.length; ci++) {
      var c2 = view.cars[ci];
      if (!c2._anchors) continue;
      var np = M.projectPoint(c2._anchors.nose, viewMat, projMat, W, H);
      var wp = M.projectPoint(c2._anchors.wingLeft, viewMat, projMat, W, H);
      var wp2 = M.projectPoint(c2._anchors.wingRight, viewMat, projMat, W, H);
      var useNose = np && wp && np.depth < wp.depth + 0.5;
      var anchor = null;
      if (useNose) anchor = np;
      else if (wp && wp2) anchor = { x: (wp.x + wp2.x) / 2, y: (wp.y + wp2.y) / 2, depth: (wp.depth + wp2.depth) / 2 };
      else anchor = wp || np;
      if (anchor && anchor.depth < 120) {
        ctx.font = 'bold ' + Math.max(13, Math.round(560 / anchor.depth)) + 'px Arial, sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.strokeText(c2._number, anchor.x, anchor.y);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(c2._number, anchor.x, anchor.y);
      }
    }

    /* Gantry banner text. */
    var g0 = Track.pointAt(0);
    var beam = { x: g0.x, y: g0.y + 6.9, z: g0.z };
    var bp = M.projectPoint(beam, viewMat, projMat, W, H);
    if (bp && bp.depth < 260) {
      var fs = M.clamp(Math.round(1500 / bp.depth), 14, 44);
      ctx.font = 'bold ' + fs + 'px Arial, sans-serif';
      ctx.lineWidth = Math.max(2, fs / 7);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText('SUNNY DAY GP', bp.x, bp.y);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('SUNNY DAY GP', bp.x, bp.y);
    }

    /* Speed lines past 250 km/h. */
    if (view.speedKmh && view.speedKmh > 250) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      var rnd = M.rng(7 + Math.floor(performance.now() / 90));
      for (i = 0; i < 10; i++) {
        var sx = rnd() < 0.5 ? rnd() * W * 0.12 : W - rnd() * W * 0.12;
        var sy = rnd() * H;
        var len = 40 + rnd() * 70;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (sx < W / 2 ? -len : len), sy + len * 0.12);
        ctx.stroke();
      }
    }
  }

  window.Renderer = { draw: draw };
})();
