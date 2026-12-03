/* Sunny Day GP — shots.js
   Deterministic frozen frames for the four screenshots, selected by
   the URL query ?shot=<name>. Each state pins the lap, time, position,
   sector, speed, gear and the exact rival layout, then renders one
   frame and stops — no loop, no randomness between captures. */
(function () {
  'use strict';

  var HAIRPIN_S = 0;
  try { HAIRPIN_S = window.Track.HAIRPIN_S; } catch (e) { HAIRPIN_S = 0.42; }

  var SHOTS = {
    /* Mid-race on a bright straight: blue ahead-left, yellow
       ahead-right, green chasing behind the player. */
    play: {
      s: 0.35, offset: 0.4, lap: 2, timeSec: 83.456, timeText: '01:23.456',
      pos: 2, sector: 2, speedKmh: 287, fuel: 78, ers: 54, drs: true,
      rivals: [
        { s: 0.362, offset: -2.6, speedKmh: 289, lap: 2 },
        { s: 0.358, offset: 2.6, speedKmh: 286, lap: 2 },
        { s: 0.335, offset: -1.2, speedKmh: 284, lap: 2 }
      ]
    },
    /* The start: lights about to go, grid slots, gantry ahead,
       grandstands on both sides of the straight. */
    start: {
      s: 0.9935, offset: -2.4, lap: 1, timeSec: 0, timeText: '00:00.000',
      pos: 3, sector: 1, speedKmh: 0, fuel: 78, ers: 54, drs: false,
      countdown: '3', mode: 'countdown',
      rivals: [
        { s: 0.9975, offset: -2.4, speedKmh: 0, lap: 1 },
        { s: 0.9975, offset: 2.4, speedKmh: 0, lap: 1 },
        { s: 0.9935, offset: 2.4, speedKmh: 0, lap: 1 }
      ]
    },
    /* The hairpin: slow third-gear corner, red-white curbs,
       green runoff, trees and hills behind. */
    hairpin: {
      s: HAIRPIN_S, offset: 1.5, lap: 2, timeSec: 61.2, timeText: '01:01.200',
      pos: 2, sector: 3, speedKmh: 118, fuel: 78, ers: 54, drs: false,
      rivals: [
        { s: HAIRPIN_S + 0.006, offset: -2.2, speedKmh: 121, lap: 2 },
        { s: HAIRPIN_S + 0.004, offset: 2.8, speedKmh: 115, lap: 2 },
        { s: HAIRPIN_S - 0.018, offset: -2.5, speedKmh: 112, lap: 2 }
      ]
    },
    /* The finish: flat out in top gear, checkered line under the
       car, gantry ahead, crowd grandstands, leading the race.
       No finish banner here — it would hide the cars in the shot. */
    finish: {
      s: 0.9998, offset: 0.2, lap: 3, timeSec: 161.9, timeText: '02:41.900',
      pos: 1, sector: 3, speedKmh: 312, fuel: 78, ers: 54, drs: true,
      mode: 'racing',
      rivals: [
        { s: 0.9840, offset: -3.5, speedKmh: 308, lap: 3 },
        { s: 0.9800, offset: 3.2, speedKmh: 306, lap: 3 },
        { s: 0.9760, offset: 0.0, speedKmh: 304, lap: 3 }
      ]
    }
  };

  function shotName() {
    var q = window.location.search || '';
    var m = q.match(/[?&]shot=([a-z]+)/);
    return m ? m[1] : null;
  }

  /* Called by game.js at startup. Returns true when a frozen shot
     was applied (so the live loop never starts). */
  function applyIfShot() {
    var name = shotName();
    if (!name || !SHOTS[name]) return false;
    var cfg = SHOTS[name];
    /* Hairpin rival offsets must wrap if the hairpin sits near s=0/1. */
    var rivals = cfg.rivals.map(function (r) {
      var s = r.s;
      if (s >= 1) s -= 1;
      if (s < 0) s += 1;
      return { s: s, offset: r.offset, speedKmh: r.speedKmh, lap: r.lap };
    });
    var full = {
      s: cfg.s, offset: cfg.offset, lap: cfg.lap,
      timeSec: cfg.timeSec, timeText: cfg.timeText,
      pos: cfg.pos, sector: cfg.sector, speedKmh: cfg.speedKmh,
      fuel: cfg.fuel, ers: cfg.ers, drs: cfg.drs,
      countdown: cfg.countdown, mode: cfg.mode, finish: cfg.finish,
      rivals: rivals
    };
    window.Game.freezeShot(full);
    document.title = 'Sunny Day GP — ' + name;
    return true;
  }

  window.SunnyShots = { applyIfShot: applyIfShot, SHOTS: SHOTS };
})();
