/* Sunny Day GP — track.js
   Closed-loop street circuit built from a Catmull-Rom spline through
   ten control points: a long start/finish straight, a fast sweeper,
   a tight hairpin, an S-curve and gentle hills. Also owns every
   trackside object: grandstands, trees, buildings, flags and gantry. */
(function () {
  'use strict';
  var M = window.Math3D;

  var CONTROL = [
    [0, 0], [120, 4], [210, 10], [250, 80], [220, 160],
    [150, 190], [60, 170], [-20, 200], [-90, 140], [-110, 60], [-60, -10]
  ];
  var SAMPLES = 360;
  var WIDTH = 12;

  /* Gentle hills: two low sine waves over the lap, never steep. */
  function elevationAt(s) {
    var a = Math.sin(s * Math.PI * 4 + 0.6);
    var b = Math.sin(s * Math.PI * 6 + 2.1);
    return 2.6 * a + 1.4 * b;
  }

  function catmullRom(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  var points = [];
  var n = CONTROL.length;
  var i, j;
  for (i = 0; i < SAMPLES; i++) {
    var u = (i / SAMPLES) * n;
    var seg = Math.floor(u) % n;
    var t = u - Math.floor(u);
    var p0 = CONTROL[(seg - 1 + n) % n];
    var p1 = CONTROL[seg % n];
    var p2 = CONTROL[(seg + 1) % n];
    var p3 = CONTROL[(seg + 2) % n];
    var x = catmullRom(p0[0], p1[0], p2[0], p3[0], t);
    var z = catmullRom(p0[1], p1[1], p2[1], p3[1], t);
    var s = i / SAMPLES;
    points.push({ x: x, y: elevationAt(s), z: z, s: s, tx: 0, tz: 0, nx: 0, nz: 0, curve: 0 });
  }
  /* Tangents, normals and curvature per sample. */
  var totalLength = 0;
  for (i = 0; i < SAMPLES; i++) {
    var a = points[i];
    var b = points[(i + 1) % SAMPLES];
    var dx = b.x - a.x, dz = b.z - a.z;
    var len = Math.sqrt(dx * dx + dz * dz);
    totalLength += len;
    a.tx = dx / len; a.tz = dz / len;
    a.nx = -a.tz; a.nz = a.tx; /* left normal in the XZ plane */
  }
  for (i = 0; i < SAMPLES; i++) {
    var p = points[i];
    var q = points[(i + 2) % SAMPLES];
    var dot = M.clamp(p.tx * q.tx + p.tz * q.tz, -1, 1);
    p.curve = Math.acos(dot);
  }
  /* Hairpin = sharpest corner on the lap. */
  var hairpinIdx = 0, bestCurve = -1;
  for (i = 0; i < SAMPLES; i++) {
    if (points[i].curve > bestCurve) { bestCurve = points[i].curve; hairpinIdx = i; }
  }
  var HAIRPIN_S = hairpinIdx / SAMPLES;

  /* Curb segments: anywhere the corner is sharp enough to deserve paint. */
  var curbIdx = {};
  for (i = 0; i < SAMPLES; i++) {
    if (points[i].curve > 0.045) curbIdx[i] = true;
  }

  function wrapS(s) {
    s = s % 1;
    if (s < 0) s += 1;
    return s;
  }

  function pointAt(s) {
    s = wrapS(s);
    var f = s * SAMPLES;
    var i0 = Math.floor(f) % SAMPLES;
    var i1 = (i0 + 1) % SAMPLES;
    var t = f - Math.floor(f);
    var A = points[i0], B = points[i1];
    return {
      x: M.lerp(A.x, B.x, t),
      y: M.lerp(A.y, B.y, t),
      z: M.lerp(A.z, B.z, t),
      tx: M.lerp(A.tx, B.tx, t),
      tz: M.lerp(A.tz, B.tz, t),
      nx: M.lerp(A.nx, B.nx, t),
      nz: M.lerp(A.nz, B.nz, t),
      curve: M.lerp(A.curve, B.curve, t),
      s: s
    };
  }

  /* World position of a car at lap fraction s and lateral offset (metres,
     positive = left of the racing line). Also returns heading yaw. */
  function worldPos(s, offset) {
    var p = pointAt(s);
    var tl = Math.sqrt(p.tx * p.tx + p.tz * p.tz) || 1;
    var tx = p.tx / tl, tz = p.tz / tl;
    return {
      x: p.x + p.nx * offset,
      y: p.y,
      z: p.z + p.nz * offset,
      yaw: Math.atan2(tx, tz),
      tx: tx, tz: tz,
      nx: p.nx, nz: p.nz,
      s: p.s
    };
  }

  /* ---------------- trackside objects (deterministic) ---------------- */
  var rand = M.rng(20261203);

  var GRANDSTAND_S = [0.015, 0.055, 0.30, 0.55, 0.78, 0.965];
  var grandstands = [];
  for (i = 0; i < GRANDSTAND_S.length; i++) {
    var side = (i % 2 === 0) ? 1 : -1;
    if (i === 5) side = 1;
    grandstands.push({
      s: GRANDSTAND_S[i], side: side, dist: 17 + rand() * 3,
      length: 26 + rand() * 8, hue: ['#E10600', '#1E5BFF', '#FFC800', '#00A651'][i % 4]
    });
  }
  /* One extra grandstand opposite the start line so both sides are full. */
  grandstands.push({ s: 0.985, side: -1, dist: 18, length: 30, hue: '#7C3AED' });

  var trees = [];
  for (i = 0; i < 90; i++) {
    var ts = rand();
    var tside = rand() < 0.5 ? 1 : -1;
    var tdist = 14 + rand() * 46;
    /* Keep the start straight sightlines and grandstands clear. */
    if (ts < 0.03 || ts > 0.97) continue;
    trees.push({
      s: ts, side: tside, dist: tdist,
      h: 3.2 + rand() * 2.4, w: 2.0 + rand() * 1.6,
      green: ['#2E9E44', '#3CB54A', '#57B368', '#1F8A3A'][Math.floor(rand() * 4)]
    });
  }

  var BUILDING_CLUSTERS = [0.12, 0.45, 0.68, 0.88];
  var PASTELS = ['#FFD166', '#FF9F9F', '#9FD8FF', '#C3F0A8', '#FFC4E1', '#FFE29A', '#B8E6FF'];
  var buildings = [];
  for (i = 0; i < BUILDING_CLUSTERS.length; i++) {
    var count = 3 + Math.floor(rand() * 3);
    for (j = 0; j < count; j++) {
      var bs = BUILDING_CLUSTERS[i] + (rand() - 0.5) * 0.05;
      buildings.push({
        s: wrapS(bs), side: (j % 2 === 0) ? 1 : -1,
        dist: 26 + rand() * 16,
        w: 9 + rand() * 8, h: 7 + rand() * 9, d: 8 + rand() * 6,
        color: PASTELS[Math.floor(rand() * PASTELS.length)],
        floors: 2 + Math.floor(rand() * 3)
      });
    }
  }

  var flags = [];
  for (i = 0; i < 20; i++) {
    flags.push({
      s: i / 20 + 0.025, side: (i % 2 === 0) ? 1 : -1, dist: 9.5,
      color: ['#E10600', '#FFC800', '#1E5BFF', '#00A651'][i % 4]
    });
  }

  /* Starting grid: 4 slots, two rows of two, just behind the line. */
  var gridSlots = [
    { s: 0.9975, offset: -2.4 }, { s: 0.9975, offset: 2.4 },
    { s: 0.9935, offset: -2.4 }, { s: 0.9935, offset: 2.4 }
  ];

  window.Track = {
    points: points, count: SAMPLES, width: WIDTH,
    totalLength: totalLength, HAIRPIN_S: HAIRPIN_S,
    curbIdx: curbIdx, pointAt: pointAt, worldPos: worldPos, wrapS: wrapS,
    grandstands: grandstands, trees: trees, buildings: buildings,
    flags: flags, gridSlots: gridSlots, elevationAt: elevationAt
  };
})();
