/* Sunny Day GP — car.js
   One detailed open-wheel Formula car model, built from boxes, tapered
   prisms and cylinders and emitted as flat faces with colours.
   Local space: forward is +Z, up is +Y, ground is y = 0.
   Every car shares the shape; liveries change body / wing / number. */
(function () {
  'use strict';

  var TYRE = '#151517';
  var RIM = '#C8CCD2';
  var DARK = '#17181C';
  var CARBON = '#232428';

  function quad(faces, a, b, c, d, color) {
    faces.push({ v: [a, b, c, d], color: color });
  }

  /* Axis-aligned box centred at (cx,cy,cz) with size (sx,sy,sz). */
  function addBox(faces, cx, cy, cz, sx, sy, sz, color) {
    var hx = sx / 2, hy = sy / 2, hz = sz / 2;
    var x0 = cx - hx, x1 = cx + hx;
    var y0 = cy - hy, y1 = cy + hy;
    var z0 = cz - hz, z1 = cz + hz;
    quad(faces, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color); /* top */
    quad(faces, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color); /* bottom */
    quad(faces, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color); /* front */
    quad(faces, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color); /* back */
    quad(faces, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color); /* right */
    quad(faces, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color); /* left */
  }

  /* Tapered box: rear rectangle (z0) is wide/tall, front (z1) is narrow.
     Used for the nose cone and the engine cover. */
  function addTaper(faces, z0, z1, w0, w1, y0, y1, cy, color) {
    var hw0 = w0 / 2, hw1 = w1 / 2;
    var yb = cy - y0 / 2, yt0 = cy + y0 / 2, yt1 = cy + y1 / 2;
    /* top slopes down toward the nose */
    quad(faces, [-hw1, yt1, z1], [hw1, yt1, z1], [hw0, yt0, z0], [-hw0, yt0, z0], color);
    quad(faces, [-hw0, yb, z0], [hw0, yb, z0], [hw1, yb, z1], [-hw1, yb, z1], color);
    quad(faces, [-hw1, yb, z1], [hw1, yb, z1], [hw1, yt1, z1], [-hw1, yt1, z1], color);
    quad(faces, [hw0, yb, z0], [-hw0, yb, z0], [-hw0, yt0, z0], [hw0, yt0, z0], color);
    quad(faces, [hw0, yb, z0], [hw0, yt0, z0], [hw1, yt1, z1], [hw1, yb, z1], color);
    quad(faces, [-hw1, yb, z1], [-hw1, yt1, z1], [-hw0, yt0, z0], [-hw0, yb, z0], color);
  }

  /* Wheel: cylinder with its axis along X. Sides are dark slick tyre,
     the outer cap carries a lighter rim disc. */
  function addWheel(faces, cx, cy, cz, radius, width, side) {
    var SEG = 10;
    var hw = width / 2;
    var i;
    for (i = 0; i < SEG; i++) {
      var a0 = (i / SEG) * Math.PI * 2;
      var a1 = ((i + 1) / SEG) * Math.PI * 2;
      var y0 = cy + Math.sin(a0) * radius, z0 = cz + Math.cos(a0) * radius;
      var y1 = cy + Math.sin(a1) * radius, z1 = cz + Math.cos(a1) * radius;
      quad(faces,
        [cx - hw, y0, z0], [cx + hw, y0, z0],
        [cx + hw, y1, z1], [cx - hw, y1, z1], TYRE);
    }
    /* Outer cap: tyre ring + rim disc, slightly proud of the sidewall. */
    var ox = cx + side * (hw + 0.005);
    var cap = [];
    var rim = [];
    for (i = 0; i < SEG; i++) {
      var a = (i / SEG) * Math.PI * 2;
      cap.push([ox, cy + Math.sin(a) * radius, cz + Math.cos(a) * radius]);
      rim.push([ox + side * 0.004, cy + Math.sin(a) * radius * 0.55, cz + Math.cos(a) * radius * 0.55]);
    }
    if (side < 0) { cap.reverse(); rim.reverse(); }
    faces.push({ v: cap, color: TYRE });
    faces.push({ v: rim, color: RIM });
    /* Hub: small bright disc at the centre. */
    var hub = [];
    for (i = 0; i < 6; i++) {
      var ha = (i / 6) * Math.PI * 2;
      hub.push([ox + side * 0.008, cy + Math.sin(ha) * 0.09, cz + Math.cos(ha) * 0.09]);
    }
    if (side < 0) hub.reverse();
    faces.push({ v: hub, color: '#E8EAED' });
  }

  /* Small octahedron used for the driver helmet. */
  function addOcta(faces, cx, cy, cz, r, color) {
    var top = [cx, cy + r, cz], bot = [cx, cy - r, cz];
    var eq = [
      [cx + r, cy, cz], [cx, cy, cz + r],
      [cx - r, cy, cz], [cx, cy, cz - r]
    ];
    var i;
    for (i = 0; i < 4; i++) {
      faces.push({ v: [top, eq[i], eq[(i + 1) % 4]], color: color });
      faces.push({ v: [bot, eq[(i + 1) % 4], eq[i]], color: color });
    }
  }

  function buildCarModel(livery) {
    var faces = [];
    var body = livery.body, wing = livery.wing, accent = livery.accent;

    /* Floor and diffuser */
    addBox(faces, 0, 0.09, 0, 1.9, 0.08, 4.9, CARBON);
    addBox(faces, 0, 0.14, -2.5, 1.5, 0.12, 0.5, DARK);

    /* Nose cone: wide at the cockpit, needle at the front wing. */
    addTaper(faces, 0.9, 2.62, 0.52, 0.18, 0.30, 0.18, 0.38, body);
    /* Nose tip stripe in the accent colour. */
    addBox(faces, 0, 0.36, 2.5, 0.20, 0.10, 0.3, accent);

    /* Front wing: main plane, second flap, tall endplates. */
    addBox(faces, 0, 0.14, 2.58, 2.0, 0.05, 0.55, wing);
    addBox(faces, 0, 0.23, 2.48, 1.9, 0.04, 0.28, wing);
    addBox(faces, -0.99, 0.30, 2.52, 0.04, 0.34, 0.62, wing);
    addBox(faces, 0.99, 0.30, 2.52, 0.04, 0.34, 0.62, wing);

    /* Front wheels + suspension arms. */
    addWheel(faces, -0.92, 0.36, 1.55, 0.36, 0.42, -1);
    addWheel(faces, 0.92, 0.36, 1.55, 0.36, 0.42, 1);
    addBox(faces, -0.68, 0.42, 1.55, 0.55, 0.05, 0.07, DARK);
    addBox(faces, 0.68, 0.42, 1.55, 0.55, 0.05, 0.07, DARK);

    /* Sidepods with accent top stripe. */
    addBox(faces, -0.62, 0.42, 0.30, 0.58, 0.44, 1.95, body);
    addBox(faces, 0.62, 0.42, 0.30, 0.58, 0.44, 1.95, body);
    addBox(faces, -0.62, 0.66, 0.30, 0.60, 0.05, 1.95, accent);
    addBox(faces, 0.62, 0.66, 0.30, 0.60, 0.05, 1.95, accent);
    /* Sidepod air intakes (dark mouths). */
    addBox(faces, -0.62, 0.45, 1.28, 0.40, 0.22, 0.06, DARK);
    addBox(faces, 0.62, 0.45, 1.28, 0.40, 0.22, 0.06, DARK);

    /* Cockpit tub, dark opening, driver helmet. */
    addBox(faces, 0, 0.52, 0.55, 0.64, 0.30, 1.15, body);
    addBox(faces, 0, 0.64, 0.55, 0.46, 0.10, 0.85, '#0B0B0E');
    addOcta(faces, 0, 0.80, 0.62, 0.17, livery.helmet);
    /* Visor strip across the helmet. */
    addBox(faces, 0, 0.82, 0.78, 0.24, 0.06, 0.04, '#101418');

    /* Halo: beaded arch over the cockpit + front strut. */
    var hi;
    for (hi = 0; hi <= 4; hi++) {
      var ang = Math.PI * (hi / 4); /* 0..PI across the top */
      var hx = Math.cos(ang) * 0.30;
      var hy = 0.66 + Math.sin(ang) * 0.26;
      addBox(faces, hx, hy, 0.72, 0.13, 0.13, 0.12, DARK);
    }
    addBox(faces, 0, 0.78, 1.02, 0.09, 0.28, 0.09, DARK);

    /* Mirrors and T-cam. */
    addBox(faces, -0.44, 0.74, 0.88, 0.10, 0.06, 0.14, DARK);
    addBox(faces, 0.44, 0.74, 0.88, 0.10, 0.06, 0.14, DARK);
    addBox(faces, 0, 1.02, -0.55, 0.10, 0.06, 0.10, accent);

    /* Engine cover tapering to the back + airbox on top. */
    addTaper(faces, -0.35, -2.1, 0.55, 0.30, 0.38, 0.22, 0.62, body);
    addBox(faces, 0, 0.90, -0.55, 0.24, 0.20, 0.55, DARK);
    addBox(faces, 0, 0.86, -0.30, 0.26, 0.06, 0.10, accent);

    /* Rear wing: two planes, DRS flap, tall endplates. */
    addBox(faces, 0, 0.96, -2.38, 1.18, 0.05, 0.36, wing);
    addBox(faces, 0, 1.10, -2.38, 1.12, 0.04, 0.30, wing);
    addBox(faces, -0.60, 0.98, -2.38, 0.04, 0.52, 0.46, wing);
    addBox(faces, 0.60, 0.98, -2.38, 0.04, 0.52, 0.46, wing);
    /* Rear wing centre pillar. */
    addBox(faces, 0, 0.80, -2.38, 0.08, 0.35, 0.08, DARK);

    /* Rear wheels + suspension arms. */
    addWheel(faces, -0.92, 0.36, -1.55, 0.36, 0.42, -1);
    addWheel(faces, 0.92, 0.36, -1.55, 0.36, 0.42, 1);
    addBox(faces, -0.68, 0.42, -1.55, 0.55, 0.05, 0.07, DARK);
    addBox(faces, 0.68, 0.42, -1.55, 0.55, 0.05, 0.07, DARK);

    /* Rain light on the back of the diffuser. */
    addBox(faces, 0, 0.30, -2.62, 0.10, 0.08, 0.04, '#FF2A2A');

    return {
      faces: faces,
      number: livery.number,
      numberAnchors: {
        nose: [0, 0.56, 1.95],
        wingLeft: [-0.63, 0.98, -2.38],
        wingRight: [0.63, 0.98, -2.38]
      }
    };
  }

  var LIVERIES = {
    player: { body: '#E10600', wing: '#B30500', accent: '#FFFFFF', number: '16', helmet: '#FFD800' },
    blue:   { body: '#1E5BFF', wing: '#1748CC', accent: '#FFFFFF', number: '23', helmet: '#FFFFFF' },
    yellow: { body: '#FFC800', wing: '#D9A800', accent: '#1A1A1A', number: '4',  helmet: '#E10600' },
    green:  { body: '#00A651', wing: '#007A3B', accent: '#FFFFFF', number: '7',  helmet: '#FFC800' }
  };

  var MODELS = {};
  function getModel(key) {
    if (!MODELS[key]) MODELS[key] = buildCarModel(LIVERIES[key]);
    return MODELS[key];
  }

  window.CarModel = {
    buildCarModel: buildCarModel,
    getModel: getModel,
    LIVERIES: LIVERIES
  };
})();
