/* Sunny Day GP — math3d.js
   Tiny 3D math kit: vectors, view/projection matrices, projection and
   face shading helpers. No dependencies, plain classic script. */
(function () {
  'use strict';

  function v3(x, y, z) { return { x: x || 0, y: y || 0, z: z || 0 }; }

  function vAdd(a, b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
  function vSub(a, b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
  function vScale(a, s) { return v3(a.x * s, a.y * s, a.z * s); }
  function vDot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function vCross(a, b) {
    return v3(
      a.y * b.z - a.z * b.y,
      a.z * b.x - a.x * b.z,
      a.x * b.y - a.y * b.x
    );
  }
  function vLen(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
  function vNorm(a) {
    var l = vLen(a);
    if (l < 1e-9) return v3(0, 1, 0);
    return v3(a.x / l, a.y / l, a.z / l);
  }
  function vLerp(a, b, t) {
    return v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  }

  /* 4x4 matrices stored row-major as flat arrays of 16 numbers. */
  function matIdentity() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  function matMul(a, b) {
    var out = new Array(16);
    var r, c, k;
    for (r = 0; r < 4; r++) {
      for (c = 0; c < 4; c++) {
        var sum = 0;
        for (k = 0; k < 4; k++) sum += a[r * 4 + k] * b[k * 4 + c];
        out[r * 4 + c] = sum;
      }
    }
    return out;
  }
  function matApply(m, p) {
    var x = p.x, y = p.y, z = p.z;
    return {
      x: m[0] * x + m[1] * y + m[2] * z + m[3],
      y: m[4] * x + m[5] * y + m[6] * z + m[7],
      z: m[8] * x + m[9] * y + m[10] * z + m[11],
      w: m[12] * x + m[13] * y + m[14] * z + m[15]
    };
  }
  function matRotY(angle) {
    var c = Math.cos(angle), s = Math.sin(angle);
    return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
  }
  function matTranslate(tx, ty, tz) {
    return [1, 0, 0, tx, 0, 1, 0, ty, 0, 0, 1, tz, 0, 0, 0, 1];
  }

  /* Camera looking from eye toward target, up is +Y. */
  function lookAt(eye, target, up) {
    var f = vNorm(vSub(target, eye));
    var upVec = up || v3(0, 1, 0);
    var r = vCross(f, upVec);
    if (vLen(r) < 1e-6) r = vCross(f, v3(0, 0, 1)); /* looking straight up/down */
    r = vNorm(r);
    var u = vCross(r, f);
    return [
      r.x, r.y, r.z, -vDot(r, eye),
      u.x, u.y, u.z, -vDot(u, eye),
      -f.x, -f.y, -f.z, vDot(f, eye),
      0, 0, 0, 1
    ];
  }

  /* Perspective matrix, fov in degrees, right-handed, camera looks -Z. */
  function perspective(fovDeg, aspect, near, far) {
    var f = 1 / Math.tan((fovDeg * Math.PI / 180) / 2);
    var nf = 1 / (near - far);
    return [
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, 2 * far * near * nf,
      0, 0, -1, 0
    ];
  }

  /* Project a world point to screen pixels. Returns null when behind camera. */
  function projectPoint(p, view, proj, width, height) {
    var v = matApply(view, p);
    if (v.z > -0.25) return null; /* behind or too close to the camera */
    var c = matApply(proj, v);
    if (c.w === 0) return null;
    var nx = c.x / c.w, ny = c.y / c.w;
    return {
      x: (nx + 1) * 0.5 * width,
      y: (1 - ny) * 0.5 * height,
      depth: -v.z,
      ndcX: nx,
      ndcY: ny
    };
  }

  /* Normal of a polygon (first three vertices), unit length. */
  function faceNormal(verts) {
    if (verts.length < 3) return v3(0, 1, 0);
    var a = vSub(verts[1], verts[0]);
    var b = vSub(verts[2], verts[0]);
    return vNorm(vCross(a, b));
  }

  /* Daylight shading: brightness from the angle to the sun. */
  var SUN_DIR = vNorm(v3(-0.45, 0.85, 0.28));
  function shadeFactor(normal) {
    var d = vDot(normal, SUN_DIR);
    if (d < 0) d = 0;
    return 0.55 + 0.45 * d;
  }

  /* Scale a #RRGGBB colour by a brightness factor, clamp to 0..255. */
  function shadeHex(hex, factor) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    r = Math.max(0, Math.min(255, Math.round(r * factor)));
    g = Math.max(0, Math.min(255, Math.round(g * factor)));
    b = Math.max(0, Math.min(255, Math.round(b * factor)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function mixHex(a, b, t) {
    var ra = parseInt(a.slice(1, 3), 16), ga = parseInt(a.slice(3, 5), 16), ba = parseInt(a.slice(5, 7), 16);
    var rb = parseInt(b.slice(1, 3), 16), gb = parseInt(b.slice(3, 5), 16), bb = parseInt(b.slice(5, 7), 16);
    var r = Math.round(ra + (rb - ra) * t);
    var g = Math.round(ga + (gb - ga) * t);
    var bl = Math.round(ba + (bb - ba) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  /* Deterministic pseudo-random generator (mulberry32) for scenery. */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  window.Math3D = {
    v3: v3, vAdd: vAdd, vSub: vSub, vScale: vScale, vDot: vDot,
    vCross: vCross, vLen: vLen, vNorm: vNorm, vLerp: vLerp,
    matIdentity: matIdentity, matMul: matMul, matApply: matApply,
    matRotY: matRotY, matTranslate: matTranslate,
    lookAt: lookAt, perspective: perspective,
    projectPoint: projectPoint, faceNormal: faceNormal,
    shadeFactor: shadeFactor, shadeHex: shadeHex, mixHex: mixHex,
    SUN_DIR: SUN_DIR, rng: rng, clamp: clamp, lerp: lerp
  };
})();
