/* Sunny Day GP — rivals.js
   Rival AI: each rival holds a lap fraction (s) and a lateral offset,
   runs at its own base pace, slows for corners, rubber-bands toward
   the player when the gap grows, and steers clear of the player car
   so the field never overlaps. Lap and position come from total
   progress (laps completed + current s). */
(function () {
  'use strict';
  var M = window.Math3D;

  var TOP_SPEED = 89; /* m/s, about 320 km/h */

  /* Corner speed limit from local curvature: sharper corner, slower. */
  function cornerLimit(curve) {
    if (curve <= 0.02) return TOP_SPEED;
    if (curve <= 0.05) return 62;
    if (curve <= 0.09) return 44;
    return 30; /* hairpin */
  }

  function makeRival(key, pace, offset, startS) {
    return {
      key: key,
      pace: pace,
      s: startS || 0,
      offset: offset || 0,
      targetOffset: offset || 0,
      speed: 0, /* m/s */
      lap: 1,
      total: 0, /* laps * 1 + s, for position ranking */
      finished: false,
      gapToPlayer: 0
    };
  }

  function makeField() {
    return [
      makeRival('blue', 1.00, -2.2, 0.001),
      makeRival('yellow', 0.97, 2.2, 0.0),
      makeRival('green', 1.02, -2.2, -0.002)
    ];
  }

  /* One simulation step for a rival. playerTotal is the player's total
     progress; playerS / playerOffset locate the player for avoidance. */
  function updateRival(rival, dt, playerTotal, playerS, playerOffset, track) {
    if (rival.finished) return;
    var ahead = track.pointAt(rival.s + 0.012);
    var limit = cornerLimit(ahead.curve) * rival.pace;

    /* Rubber-banding: chase when far behind, ease off when far ahead. */
    var gap = playerTotal - rival.total; /* >0 means the player is ahead */
    var band = 1;
    if (gap > 0.045) band = 1.04;       /* more than ~3 s behind: push */
    else if (gap < -0.045) band = 0.96; /* more than ~3 s ahead: lift */
    limit *= band;

    var target = Math.min(limit, TOP_SPEED * rival.pace);
    var accel = (target > rival.speed) ? 24 : 42;
    if (target > rival.speed) rival.speed += accel * dt;
    else rival.speed -= accel * dt;
    rival.speed = M.clamp(rival.speed, 0, TOP_SPEED);

    /* Gentle wandering of the racing line, never onto the grass. */
    rival.targetOffset += (Math.sin(rival.total * 40 + rival.pace * 90) * 0.4) * dt;
    rival.targetOffset = M.clamp(rival.targetOffset, -4.2, 4.2);
    rival.offset += (rival.targetOffset - rival.offset) * Math.min(1, dt * 1.5);

    /* Avoidance: if the player is right beside us, drift to the other side. */
    var ds = rival.s - playerS;
    if (ds > 0.5) ds -= 1;
    if (ds < -0.5) ds += 1;
    if (Math.abs(ds) < 0.004 && Math.abs(rival.offset - playerOffset) < 2.4) {
      var away = (playerOffset >= rival.offset) ? -1 : 1;
      rival.offset = M.clamp(rival.offset + away * 14 * dt, -4.6, 4.6);
      rival.targetOffset = rival.offset;
    }

    rival.s += (rival.speed * dt) / track.totalLength;
    if (rival.s >= 1) {
      rival.s -= 1;
      rival.lap += 1;
      if (rival.lap > 3) { rival.finished = true; rival.lap = 3; rival.s = 0.999; }
    }
    rival.total = (rival.lap - 1) + rival.s;
    rival.gapToPlayer = gap;
  }

  /* Position of a car among the four (1 = leading) by total progress. */
  function positionOf(myTotal, others) {
    var pos = 1;
    var i;
    for (i = 0; i < others.length; i++) {
      if (others[i] > myTotal) pos++;
    }
    return pos;
  }

  /* Gap in seconds between two totals at roughly race speed. */
  function gapSeconds(aTotal, bTotal) {
    var lapM = 1150; /* nominal lap length in metres */
    var speed = 62;  /* nominal race speed in m/s */
    return Math.abs(aTotal - bTotal) * lapM / speed;
  }

  window.Rivals = {
    makeField: makeField,
    makeRival: makeRival,
    updateRival: updateRival,
    positionOf: positionOf,
    gapSeconds: gapSeconds,
    cornerLimit: cornerLimit,
    TOP_SPEED: TOP_SPEED
  };
})();
