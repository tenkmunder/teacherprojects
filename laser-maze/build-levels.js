const fs = require("fs");
const path = require("path");
const Physics = require("./physics.js");

function round(value) {
  return Math.round(value * 10) / 10;
}

function wrapAngle(deg) {
  let value = deg % 360;
  if (value < 0) value += 360;
  return round(value);
}

function laser(x, y, angle, options) {
  return Object.assign(
    { x: round(x), y: round(y), angle: wrapAngle(angle), movable: false, aimable: true },
    options || {}
  );
}

function target(x, y, r) {
  return { x: round(x), y: round(y), r: r || 18 };
}

function mirror(x, y, angle, options) {
  return Object.assign(
    { x: round(x), y: round(y), angle: wrapAngle(angle), length: 84, movable: true, rotatable: true },
    options || {}
  );
}

function wall(x, y, w, h) {
  return { x: round(x), y: round(y), w: round(w), h: round(h) };
}

function portal(x, y, link, pair) {
  return { x: round(x), y: round(y), r: 20, link, pair };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function aimAngle(from, to) {
  return wrapAngle((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI);
}

function bounceAngle(prev, at, next) {
  return Physics.mirrorAngleFor(at.x - prev.x, at.y - prev.y, next.x - at.x, next.y - at.y);
}

function startState(level) {
  return { laser: clone(level.laser), mirrors: clone(level.mirrors) };
}

function applySolution(level, solution) {
  const state = startState(level);
  if (solution.laser) Object.assign(state.laser, solution.laser);
  if (solution.mirrors) {
    solution.mirrors.forEach((item, index) => Object.assign(state.mirrors[index], item));
  }
  if (solution.place) {
    solution.place.forEach((item) => state.mirrors.push(mirror(item.x, item.y, item.angle, item)));
  }
  return state;
}

function hits(level, state) {
  return Physics.traceBeam(level, state).hitTarget;
}

function bandTitle(id) {
  if (id <= 2) return "Aim";
  if (id <= 12) return "Obstacles";
  if (id <= 29) return "Mirror routes";
  if (id <= 44) return "Challenge";
  if (id <= 60) return "Portals";
  return "Expert";
}

function overlaps(a, b, pad) {
  return !(
    a.x + a.w + pad < b.x ||
    b.x + b.w + pad < a.x ||
    a.y + a.h + pad < b.y ||
    b.y + b.h + pad < a.y
  );
}

function wallHitsDisk(item, x, y, r) {
  const nearestX = Math.max(item.x, Math.min(x, item.x + item.w));
  const nearestY = Math.max(item.y, Math.min(y, item.y + item.h));
  return Math.hypot(nearestX - x, nearestY - y) < r;
}

function segmentHitsWall(a, b, item, pad) {
  const rect = { x: item.x - pad, y: item.y - pad, w: item.w + pad * 2, h: item.h + pad * 2 };
  const steps = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) return true;
  }
  return false;
}

function pathSegments(level, state) {
  const points = Physics.traceBeam(level, state).points;
  const segments = [];
  for (let i = 1; i < points.length; i += 1) {
    if (points[i].portal) continue;
    segments.push([points[i - 1], points[i]]);
  }
  return segments;
}

function wallIsSafe(level, solution, candidate) {
  if (candidate.x < 24 || candidate.y < 24 || candidate.x + candidate.w > 936 || candidate.y + candidate.h > 576) return false;
  if (wallHitsDisk(candidate, level.laser.x, level.laser.y, 36)) return false;
  if (wallHitsDisk(candidate, level.target.x, level.target.y, level.target.r + 16)) return false;
  if ((level.portals || []).some((item) => wallHitsDisk(candidate, item.x, item.y, item.r + 14))) return false;
  const solved = applySolution(level, solution);
  if (solved.mirrors.some((item) => wallHitsDisk(candidate, item.x, item.y, 28))) return false;
  if (level.walls.some((item) => overlaps(item, candidate, 8))) return false;
  const segments = pathSegments(level, solved);
  return !segments.some((segment) => segmentHitsWall(segment[0], segment[1], candidate, 10));
}

function addSafeWalls(level, solution, candidates) {
  candidates.forEach((candidate) => {
    if (wallIsSafe(level, solution, candidate)) level.walls.push(candidate);
  });
}

function aimedAtTarget(level) {
  const exact = (Math.atan2(level.target.y - level.laser.y, level.target.x - level.laser.x) * 180) / Math.PI;
  return [exact, Math.round(exact), aimAngle(level.laser, level.target)].some((angle) =>
    hits(level, { laser: Object.assign({}, level.laser, { angle }), mirrors: level.mirrors })
  );
}

function accidentalAim(level) {
  for (let angle = 0; angle < 360; angle += 1) {
    const trace = Physics.traceBeam(level, {
      laser: Object.assign({}, level.laser, { angle }),
      mirrors: level.mirrors,
    });
    if (trace.hitTarget) return trace;
  }
  return null;
}

function blockAccidentalAims(level, solution) {
  if (level.id <= 2) return;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const trace = accidentalAim(level);
    if (!trace) return;
    const segments = [];
    for (let i = 1; i < trace.points.length; i += 1) {
      if (trace.points[i].portal) continue;
      segments.push([trace.points[i - 1], trace.points[i]]);
    }
    let placed = false;
    for (const segment of segments) {
      const dx = segment[1].x - segment[0].x;
      const dy = segment[1].y - segment[0].y;
      for (const t of [0.35, 0.5, 0.65, 0.25, 0.75]) {
        const cx = segment[0].x + dx * t;
        const cy = segment[0].y + dy * t;
        const vertical = Math.abs(dx) >= Math.abs(dy);
        const candidate = vertical ? wall(cx - 8, cy - 22, 16, 44) : wall(cx - 22, cy - 8, 44, 16);
        if (!wallIsSafe(level, solution, candidate)) continue;
        level.walls.push(candidate);
        if (hits(level, applySolution(level, solution)) && !Physics.traceBeam(level, { laser: level.laser, mirrors: level.mirrors }).hitTarget) {
          placed = true;
          break;
        }
        level.walls.pop();
      }
      if (placed) break;
    }
    if (!placed) {
      let rescued = false;
      for (let bump = 12; bump <= 48 && !rescued; bump += 6) {
        const previous = level.mirrors.map((item) => item.angle);
        level.mirrors.forEach((item) => {
          item.angle = wrapAngle(item.angle + bump);
        });
        if (!accidentalAim(level) && !hits(level, startState(level))) rescued = true;
        else level.mirrors.forEach((item, index) => {
          item.angle = previous[index];
        });
      }
      if (!rescued) {
        throw new Error(`Level ${level.id} (${level.title}) can be solved by aiming only: ${JSON.stringify(trace.points)}`);
      }
    }
  }
  if (accidentalAim(level)) {
    throw new Error(`Level ${level.id} (${level.title}) still has an aim-only solution`);
  }
}

function blockStraightShot(level, solution) {
  if (level.id <= 2 || !aimedAtTarget(level)) return;
  const dx = level.target.x - level.laser.x;
  const dy = level.target.y - level.laser.y;
  const length = Math.hypot(dx, dy) || 1;
  const px = -dy / length;
  const py = dx / length;
  for (let step = 2; step <= 8; step += 1) {
    const t = step / 10;
    for (const shift of [0, 18, -18, 32, -32]) {
      const cx = level.laser.x + dx * t + px * shift;
      const cy = level.laser.y + dy * t + py * shift;
      const vertical = Math.abs(dx) >= Math.abs(dy);
      const candidate = vertical ? wall(cx - 11, cy - 36, 22, 72) : wall(cx - 36, cy - 11, 72, 22);
      if (!wallIsSafe(level, solution, candidate)) continue;
      level.walls.push(candidate);
      if (!aimedAtTarget(level) && hits(level, applySolution(level, solution))) return;
      level.walls.pop();
    }
  }
  if (aimedAtTarget(level)) {
    throw new Error(`Level ${level.id} (${level.title}) can be solved by aiming straight at the target`);
  }
}

function scrambleStart(level) {
  if (!hits(level, startState(level))) return;
  for (let bump = 10; bump <= 70; bump += 8) {
    level.mirrors.forEach((item) => {
      item.angle = wrapAngle(item.angle + bump);
    });
    if (level.laser.aimable) level.laser.angle = wrapAngle(Number(level.laser.angle) + bump);
    if (!hits(level, startState(level))) return;
  }
  throw new Error(`Level ${level.id} starts solved`);
}

const levels = [];
const savedSolutions = [];

function commit(spec) {
  savedSolutions.push(spec.solution);
  const level = {
    id: levels.length + 1,
    title: spec.title,
    goal: spec.goal,
    hint: spec.hint,
    laser: spec.laser,
    target: spec.target,
    walls: spec.walls || [],
    mirrors: spec.mirrors || [],
    portals: spec.portals || [],
    inventory: spec.inventory || 0,
  };
  const solved = applySolution(level, spec.solution);
  level.walls = (spec.walls || []).filter((candidate) => wallIsSafe(Object.assign({}, level, { walls: [] }), spec.solution, candidate));
  if (!hits(level, solved)) {
    const trace = Physics.traceBeam(level, solved);
    throw new Error(`Level ${level.id} (${level.title}) solution misses: ${JSON.stringify(trace.points)}`);
  }
  addSafeWalls(level, spec.solution, spec.extraWalls || []);
  if (!hits(level, applySolution(level, spec.solution))) {
    throw new Error(`Level ${level.id} extra walls blocked the solution`);
  }
  blockStraightShot(level, spec.solution);
  blockAccidentalAims(level, spec.solution);
  scrambleStart(level);
  level.band = bandTitle(level.id);
  levels.push(level);
}

function mirrorLine(points, startWrong) {
  return points.map((point, index) => {
    const prev = index === 0 ? point.prev : points[index - 1].at;
    const next = index === points.length - 1 ? point.next : points[index + 1].at;
    const angle = bounceAngle(prev, point.at, next);
    return {
      start: mirror(point.at.x, point.at.y, angle + startWrong + index * 9, { movable: point.movable !== false, length: point.length || 84 }),
      solved: { x: point.at.x, y: point.at.y, angle: wrapAngle(angle) },
    };
  });
}

function extras(seed) {
  const spots = [
    wall(120, 70, 70, 18),
    wall(760, 500, 80, 18),
    wall(430, 60, 18, 70),
    wall(640, 250, 18, 80),
    wall(180, 430, 90, 18),
    wall(820, 160, 18, 70),
    wall(500, 500, 70, 18),
    wall(340, 300, 18, 64),
    wall(90, 250, 18, 80),
    wall(700, 360, 64, 18),
  ];
  return spots.slice(seed % 4, (seed % 4) + 4 + (seed % 3));
}

// 1-2 aim
for (let i = 0; i < 2; i += 1) {
  const start = { x: i === 0 ? 90 : 860, y: i === 0 ? 140 : 470 };
  const goal = target(i === 0 ? 850 : 120, i === 0 ? 430 : 110, 22);
  const solved = aimAngle(start, goal);
  commit({
    title: i === 0 ? "Find the target" : "Aim back across",
    goal: "Aim the laser so the beam reaches the target.",
    hint: "Drag the gold handle until the beam crosses the target.",
    laser: laser(start.x, start.y, solved + 28),
    target: goal,
    extraWalls: i === 0 ? [] : [wall(400, 250, 80, 18)],
    solution: { laser: { angle: solved } },
  });
}

// 3-12: different obstacle shapes, mirrors required.
const early = [
  { laser: [80, 470], target: [860, 90], mirrors: [[250, 470], [250, 90]], walls: [wall(470, 160, 34, 300)], title: "Low start, high target" },
  { laser: [860, 120], target: [90, 500], mirrors: [[620, 120], [620, 500]], walls: [wall(360, 80, 32, 280)], title: "Shot from the right" },
  { laser: [140, 80], target: [800, 520], mirrors: [[140, 300], [800, 300]], walls: [wall(300, 250, 280, 30)], title: "Drop and cross" },
  { laser: [80, 300], target: [860, 300], mirrors: [[240, 300], [240, 90], [700, 90], [700, 300]], walls: [wall(430, 150, 30, 320)], title: "Over the tall wall" },
  { laser: [500, 520], target: [500, 80], mirrors: [[500, 400], [160, 400], [160, 160], [500, 160]], walls: [wall(300, 260, 400, 28)], title: "Up the side lane" },
  { laser: [90, 160], target: [840, 320], mirrors: [[280, 160], [280, 320]], walls: [wall(450, 40, 28, 230), wall(450, 380, 28, 160)], title: "Through the gap" },
  { laser: [820, 500], target: [120, 120], mirrors: [[640, 500], [640, 120]], walls: [wall(300, 200, 300, 28), wall(500, 220, 26, 140)], title: "Back and upward" },
  { laser: [100, 520], target: [780, 200], mirrors: [[260, 520], [260, 200]], walls: [wall(420, 300, 28, 220), wall(560, 280, 24, 140)], title: "Corner climb" },
  { laser: [80, 90], target: [860, 500], mirrors: [[220, 90], [220, 340], [640, 340], [640, 500]], walls: [wall(380, 40, 26, 180), wall(380, 400, 26, 150)], title: "Step around two walls" },
  { laser: [760, 80], target: [180, 80], mirrors: [[760, 280], [180, 280]], walls: [wall(300, 140, 320, 26), wall(340, 360, 240, 24)], title: "Under the shelf" },
];

early.forEach((item, index) => {
  const start = { x: item.laser[0], y: item.laser[1] };
  const goalPoint = { x: item.target[0], y: item.target[1] };
  const points = item.mirrors.map((pair, mirrorIndex) => ({
    prev: start,
    at: { x: pair[0], y: pair[1] },
    next: goalPoint,
    movable: index > 3,
  }));
  const built = mirrorLine(points, 32);
  commit({
    title: item.title,
    goal: "The walls block a straight shot. Use the mirrors to reach the target.",
    hint: "Aim at the first mirror, then turn each mirror toward the next point on the path.",
    laser: laser(start.x, start.y, aimAngle(start, points[0].at) + 18),
    target: target(goalPoint.x, goalPoint.y, 20),
    mirrors: built.map((entry) => entry.start),
    walls: item.walls,
    extraWalls: extras(index + 3),
    solution: {
      laser: { angle: aimAngle(start, points[0].at) },
      mirrors: built.map((entry) => entry.solved),
    },
  });
});

// 13-29: more route shapes, some with mirrors from the tray.
const midRoutes = [
  { laser: [80, 520], target: [860, 80], path: [[200, 520], [200, 80]], walls: [wall(360, 140, 26, 340), wall(560, 180, 24, 160)] },
  { laser: [860, 80], target: [100, 500], path: [[680, 80], [680, 500]], walls: [wall(400, 160, 28, 300), wall(220, 80, 22, 140)] },
  { laser: [120, 100], target: [820, 480], path: [[120, 320], [500, 320], [500, 480]], walls: [wall(280, 160, 24, 120), wall(640, 200, 24, 180)] },
  { laser: [80, 300], target: [860, 120], path: [[240, 300], [240, 500], [640, 500], [640, 120]], walls: [wall(400, 40, 26, 220), wall(400, 340, 26, 200)] },
  { laser: [500, 520], target: [120, 90], path: [[500, 360], [800, 360], [800, 90], [120, 90]], walls: [wall(300, 200, 180, 24), wall(620, 160, 24, 140)] },
  { laser: [90, 80], target: [840, 520], path: [[90, 240], [300, 240], [300, 520]], walls: [wall(180, 340, 200, 22), wall(480, 120, 22, 200)] },
  { laser: [840, 300], target: [100, 300], path: [[840, 100], [400, 100], [400, 300]], walls: [wall(560, 180, 22, 180), wall(240, 180, 22, 200)] },
  { laser: [160, 500], target: [760, 100], path: [[160, 180], [480, 180], [480, 100]], walls: [wall(300, 260, 26, 180), wall(600, 200, 22, 220)] },
  { laser: [80, 180], target: [860, 420], path: [[250, 180], [250, 420]], walls: [wall(420, 80, 24, 200), wall(600, 300, 24, 220)] },
  { laser: [700, 520], target: [160, 160], path: [[700, 200], [400, 200], [400, 160]], walls: [wall(520, 280, 22, 180), wall(240, 260, 22, 160)] },
  { laser: [100, 100], target: [100, 500], path: [[280, 100], [280, 500]], walls: [wall(160, 220, 200, 22), wall(420, 160, 22, 220)] },
  { laser: [820, 500], target: [820, 90], path: [[640, 500], [640, 90]], walls: [wall(700, 220, 160, 22), wall(480, 180, 22, 180)] },
  { laser: [90, 400], target: [850, 400], path: [[230, 400], [230, 120], [620, 120], [620, 400]], walls: [wall(380, 200, 24, 240), wall(740, 80, 22, 160)] },
  { laser: [480, 80], target: [480, 520], path: [[200, 80], [200, 520]], walls: [wall(300, 180, 280, 22), wall(340, 360, 240, 22)] },
  { laser: [80, 80], target: [860, 80], path: [[80, 280], [400, 280], [400, 480], [700, 480], [700, 80]], walls: [wall(220, 140, 22, 100), wall(520, 200, 22, 160)] },
  { laser: [860, 200], target: [120, 420], path: [[700, 200], [700, 500], [300, 500], [300, 420]], walls: [wall(480, 80, 22, 180), wall(180, 200, 22, 140)] },
  { laser: [200, 520], target: [780, 200], path: [[200, 300], [520, 300], [520, 200]], walls: [wall(340, 160, 22, 100), wall(640, 280, 22, 180)] },
];

midRoutes.forEach((item, index) => {
  const start = { x: item.laser[0], y: item.laser[1] };
  const goalPoint = { x: item.target[0], y: item.target[1] };
  const points = item.path.map((pair) => ({ prev: start, at: { x: pair[0], y: pair[1] }, next: goalPoint, movable: true }));
  const built = mirrorLine(points, 30);
  const tray = index >= 11;
  commit({
    title: tray ? `Place the route ${index - 10}` : `New route ${index + 1}`,
    goal: tray ? "Place the mirrors, then rotate them so the beam gets around the walls." : "Follow a new route around the walls.",
    hint: tray ? "Drag each mirror from the tray onto the path, then rotate it." : "Each mirror should send the beam to the next mirror or the target.",
    laser: laser(start.x, start.y, aimAngle(start, points[0].at) + 15),
    target: target(goalPoint.x, goalPoint.y, 18),
    mirrors: tray ? [] : built.map((entry) => entry.start),
    inventory: tray ? built.length : 0,
    walls: item.walls,
    extraWalls: extras(index + 8),
    solution: tray
      ? { laser: { angle: aimAngle(start, points[0].at) }, place: built.map((entry) => entry.solved) }
      : { laser: { angle: aimAngle(start, points[0].at) }, mirrors: built.map((entry) => entry.solved) },
  });
});

// 30-44: longer challenges with several walls and mirrors.
const hardRoutes = [
  [[80, 500], [860, 90], [[200, 500], [200, 140], [480, 140], [480, 420], [740, 420], [740, 90]]],
  [[860, 500], [100, 90], [[700, 500], [700, 160], [420, 160], [420, 400], [180, 400], [180, 90]]],
  [[90, 90], [840, 500], [[240, 90], [240, 300], [520, 300], [520, 120], [760, 120], [760, 500]]],
  [[500, 520], [140, 80], [[500, 400], [780, 400], [780, 160], [320, 160], [320, 80]]],
  [[80, 300], [860, 300], [[200, 300], [200, 80], [460, 80], [460, 500], [720, 500], [720, 300]]],
  [[140, 80], [800, 80], [[140, 260], [360, 260], [360, 480], [640, 480], [640, 200], [800, 200]]],
  [[820, 100], [160, 500], [[820, 280], [560, 280], [560, 80], [300, 80], [300, 500]]],
  [[100, 500], [100, 90], [[280, 500], [280, 200], [640, 200], [640, 420], [860, 420], [860, 90], [100, 90]]],
  [[480, 520], [480, 80], [[200, 520], [200, 300], [760, 300], [760, 80]]],
  [[90, 200], [850, 200], [[90, 480], [340, 480], [340, 100], [620, 100], [620, 480], [850, 480]]],
  [[800, 480], [120, 120], [[800, 200], [540, 200], [540, 460], [280, 460], [280, 120]]],
  [[160, 300], [800, 500], [[160, 100], [420, 100], [420, 360], [680, 360], [680, 500]]],
  [[80, 80], [860, 520], [[220, 80], [220, 220], [500, 220], [500, 400], [760, 400], [760, 520]]],
  [[860, 80], [80, 520], [[700, 80], [700, 260], [400, 260], [400, 440], [160, 440], [160, 520]]],
  [[300, 520], [640, 80], [[300, 360], [120, 360], [120, 140], [500, 140], [500, 300], [640, 300]]],
];

hardRoutes.forEach((route, index) => {
  const start = { x: route[0][0], y: route[0][1] };
  const goalPoint = { x: route[1][0], y: route[1][1] };
  const points = route[2].map((pair) => ({ prev: start, at: { x: pair[0], y: pair[1] }, next: goalPoint, movable: true, length: 78 }));
  const built = mirrorLine(points, 34);
  commit({
    title: `Challenge route ${index + 1}`,
    goal: "Several walls block the target. Move and rotate every mirror to thread the beam through.",
    hint: "Set one bounce at a time. A mirror left in the wrong spot sends the beam into a wall.",
    laser: laser(start.x, start.y, aimAngle(start, points[0].at) + 14),
    target: target(goalPoint.x, goalPoint.y, 16),
    mirrors: built.map((entry, mirrorIndex) =>
      mirror(entry.start.x + (mirrorIndex % 2 ? -16 : 14), entry.start.y + (mirrorIndex % 2 ? 12 : -12), entry.start.angle, {
        movable: true,
        length: 78,
      })
    ),
    walls: [
      wall(280 + (index % 5) * 40, 120 + (index % 3) * 30, 22, 110 + (index % 4) * 20),
      wall(520 + (index % 4) * 30, 260 + (index % 3) * 24, 22, 120),
      wall(180 + (index % 3) * 50, 400 - (index % 2) * 40, 90, 18),
    ],
    extraWalls: extras(index + 2).concat([wall(150, 180, 60, 16), wall(780, 300, 16, 60)]),
    solution: {
      laser: { angle: aimAngle(start, points[0].at) },
      mirrors: built.map((entry) => entry.solved),
    },
  });
});

function portalLevel(spec) {
  const start = { x: spec.laser[0], y: spec.laser[1] };
  const goalPoint = { x: spec.target[0], y: spec.target[1] };
  const entry = portal(spec.entry[0], spec.entry[1], 1, "A");
  const exit = portal(spec.exit[0], spec.exit[1], 0, "B");
  const before = (spec.before || []).map((pair) => ({ x: pair[0], y: pair[1] }));
  const after = (spec.after || []).map((pair) => ({ x: pair[0], y: pair[1] }));
  const firstAim = before.length ? before[0] : entry;
  const beforePoints = before.map((at, index) => ({
    prev: start,
    at,
    next: index === before.length - 1 ? entry : before[index + 1],
    length: 76,
  }));
  const builtBefore = mirrorLine(beforePoints, spec.wrong || 26);
  const exitStep = {
    x: exit.x + Math.sign(firstAim.x === start.x && before.length === 0 ? entry.x - start.x : 0) * 0,
    y: exit.y,
  };
  const incoming = before.length ? before[before.length - 1] : start;
  const dir = {
    x: Math.sign(entry.x - incoming.x) || 0,
    y: Math.sign(entry.y - incoming.y) || 0,
  };
  const exitApproach = { x: exit.x + dir.x * 36, y: exit.y + dir.y * 36 };
  const afterPoints = after.map((at, index) => ({
    prev: exitApproach,
    at,
    next: index === after.length - 1 ? goalPoint : after[index + 1],
    length: 76,
  }));
  const builtAfter = mirrorLine(afterPoints, (spec.wrong || 26) + 8);
  const tray = Boolean(spec.tray);
  const solvedMirrors = builtBefore.map((entryMirror) => entryMirror.solved).concat(builtAfter.map((entryMirror) => entryMirror.solved));
  commit({
    title: spec.title,
    goal: spec.goal,
    hint: spec.hint,
    laser: laser(start.x, start.y, aimAngle(start, firstAim) + (spec.aimWrong || 16)),
    target: target(goalPoint.x, goalPoint.y, spec.radius || 16),
    mirrors: tray ? [] : builtBefore.map((entryMirror) => entryMirror.start).concat(builtAfter.map((entryMirror) => entryMirror.start)),
    inventory: tray ? solvedMirrors.length : 0,
    portals: [entry, exit],
    walls: spec.walls || [],
    extraWalls: spec.extraWalls || extras(spec.seed || 3),
    solution: tray
      ? { laser: { angle: aimAngle(start, firstAim) }, place: solvedMirrors }
      : { laser: { angle: aimAngle(start, firstAim) }, mirrors: solvedMirrors },
  });
}

// 45-60: each portal route is a different shape. Some entrances sit behind the laser.
[
  {
    title: "Down into the portal",
    laser: [80, 130],
    before: [[250, 130]],
    entry: [250, 430],
    exit: [640, 160],
    after: [[640, 380]],
    target: [860, 380],
    walls: [wall(400, 40, 26, 240), wall(400, 360, 26, 180)],
    goal: "Bounce down into portal A. Portal B keeps the beam moving down, then a mirror turns it to the target.",
    hint: "Aim at the first mirror. After the portal, the beam is still going the same way.",
  },
  {
    title: "Portal behind the shot",
    laser: [400, 180],
    entry: [120, 180],
    exit: [840, 200],
    after: [[620, 200]],
    target: [620, 500],
    walls: [wall(500, 40, 26, 280), wall(280, 340, 160, 20)],
    aimWrong: 20,
    goal: "Portal A is behind the laser. Turn around, enter it, then use the mirror after portal B.",
    hint: "The target is not in front of the laser. Aim back into the portal behind you.",
  },
  {
    title: "Drop from the top",
    laser: [180, 70],
    before: [[180, 220]],
    entry: [520, 220],
    exit: [180, 470],
    target: [520, 470],
    walls: [wall(300, 80, 22, 90), wall(300, 300, 22, 220), wall(640, 280, 140, 18)],
    goal: "Send the beam across into the portal. It leaves the far portal still moving right.",
    hint: "Turn the downward shot across the board, then look where the exit beam goes.",
  },
  {
    title: "Portal below you",
    laser: [500, 260],
    entry: [500, 510],
    exit: [140, 90],
    after: [[140, 320]],
    target: [720, 320],
    walls: [wall(280, 180, 22, 220), wall(620, 80, 22, 160)],
    aimWrong: -18,
    goal: "The entrance portal is behind the laser, straight down. The exit beam still travels downward.",
    hint: "Aim down into the portal under the laser, then turn the exit beam.",
  },
  {
    title: "Right side, up the portal",
    laser: [860, 420],
    before: [[680, 420]],
    entry: [680, 120],
    exit: [200, 500],
    after: [[200, 260]],
    target: [760, 260],
    walls: [wall(420, 160, 24, 280), wall(560, 80, 80, 18)],
    goal: "Start on the right. The portal sends the beam to the left side, still moving up.",
    hint: "Use the mirror to send the beam up into portal A.",
  },
  {
    title: "Two turns, then behind",
    laser: [90, 500],
    before: [[220, 500], [220, 140]],
    entry: [640, 140],
    exit: [700, 320],
    target: [880, 320],
    walls: [wall(400, 200, 22, 220), wall(520, 360, 140, 18)],
    goal: "Two mirrors lead to the portal. The exit beam continues toward the target.",
    hint: "Build the path one mirror at a time.",
  },
  {
    title: "Straight through, then climb",
    laser: [80, 100],
    entry: [280, 100],
    exit: [500, 420],
    after: [[720, 420], [720, 140]],
    target: [200, 320],
    walls: [wall(380, 40, 24, 200), wall(380, 320, 24, 220)],
    goal: "Aim into the near portal. After the exit, two mirrors finish the route.",
    hint: "The beam leaves portal B moving the same way it entered.",
  },
  {
    title: "Climb, then cross",
    laser: [320, 530],
    before: [[320, 400]],
    entry: [700, 400],
    exit: [140, 150],
    target: [480, 150],
    walls: [wall(160, 280, 120, 20), wall(520, 180, 22, 140), wall(520, 460, 22, 80)],
    goal: "Turn the upward shot into the portal. The exit beam keeps moving right.",
    hint: "Follow the beam after it leaves the far portal.",
  },
  {
    title: "Behind, then across",
    laser: [430, 360],
    entry: [430, 520],
    exit: [800, 120],
    after: [[800, 340]],
    target: [180, 340],
    walls: [wall(300, 80, 22, 180), wall(560, 200, 22, 180)],
    aimWrong: 24,
    goal: "Portal A is behind the laser. After the exit, turn the beam across the board.",
    hint: "Aim down into the portal, then rotate the mirror on the exit path.",
  },
  {
    title: "Place a portal route",
    laser: [100, 520],
    before: [[100, 180]],
    entry: [420, 180],
    exit: [700, 120],
    target: [880, 120],
    walls: [wall(260, 280, 22, 180), wall(560, 240, 22, 200)],
    tray: true,
    goal: "Place the mirror from the tray. It should send the beam into the portal.",
    hint: "Put the mirror where the upward shot can turn toward portal A.",
  },
  {
    title: "Look back along the wall",
    laser: [340, 460],
    entry: [80, 460],
    exit: [860, 180],
    after: [[640, 180]],
    target: [640, 500],
    walls: [wall(220, 80, 22, 220), wall(480, 240, 22, 160)],
    aimWrong: 18,
    goal: "Portal A is behind the laser. Aim back along the wall, then finish after the exit.",
    hint: "The beam leaves the far portal still moving left.",
  },
  {
    title: "Aim back to the right",
    laser: [620, 150],
    entry: [860, 150],
    exit: [140, 400],
    after: [[480, 400]],
    target: [480, 80],
    walls: [wall(300, 80, 22, 160), wall(300, 320, 22, 180), wall(700, 280, 120, 18)],
    aimWrong: 22,
    goal: "The entrance portal sits behind the laser on the right. The exit beam still travels right.",
    hint: "Turn around and aim into the portal behind you.",
  },
  {
    title: "Across, then down the exit",
    laser: [500, 70],
    before: [[500, 230]],
    entry: [160, 230],
    exit: [820, 470],
    after: [[500, 470]],
    target: [500, 560],
    walls: [wall(300, 300, 22, 180), wall(640, 160, 22, 160)],
    goal: "Bounce left into the portal. The exit beam still moves left, then a mirror sends it up.",
    hint: "Watch the exit direction before you turn the last mirror.",
  },
  {
    title: "Corner portal",
    laser: [120, 80],
    before: [[120, 300], [360, 300]],
    entry: [360, 500],
    exit: [780, 140],
    after: [[780, 360]],
    target: [200, 360],
    walls: [wall(240, 80, 22, 140), wall(500, 160, 22, 200), wall(620, 420, 140, 18)],
    goal: "Two mirrors reach the portal. After the exit, turn the beam toward the target.",
    hint: "The last mirror is on the far side, after the portal.",
  },
  {
    title: "Behind and two mirrors",
    laser: [380, 150],
    entry: [100, 150],
    exit: [840, 280],
    after: [[560, 280], [560, 500]],
    target: [860, 500],
    walls: [wall(260, 240, 22, 180), wall(700, 80, 22, 120)],
    aimWrong: 16,
    goal: "Aim behind the laser into portal A. Two mirrors after the exit reach the target.",
    hint: "Portal B leaves the beam moving left. Turn it twice.",
  },
  {
    title: "Up the far lane",
    laser: [840, 500],
    before: [[640, 500]],
    entry: [640, 180],
    exit: [180, 460],
    after: [[180, 180]],
    target: [480, 180],
    walls: [wall(360, 80, 22, 200), wall(360, 360, 22, 160), wall(520, 280, 80, 18)],
    goal: "Start at the bottom right. The portal moves the beam, and a mirror sends it to the target.",
    hint: "Enter the portal going up. The exit beam is still going up.",
  },
].forEach((spec, index) => portalLevel(Object.assign({ seed: index + 2 }, spec)));

// 61-100: expert routes mix start sides, wall shapes, and portal directions.
[
  {
    title: "Three mirrors after the exit",
    laser: [80, 90],
    before: [[220, 90]],
    entry: [220, 460],
    exit: [560, 140],
    after: [[560, 460], [780, 460]],
    target: [780, 120],
    walls: [wall(380, 40, 24, 240), wall(380, 360, 24, 180), wall(680, 200, 20, 120)],
    goal: "Enter the portal, then use the mirrors after portal B.",
    hint: "The exit beam keeps the direction it had when it entered.",
  },
  {
    title: "Behind, over the wall",
    laser: [430, 130],
    entry: [120, 130],
    exit: [850, 210],
    after: [[640, 210], [640, 470]],
    target: [860, 470],
    walls: [wall(300, 220, 22, 180), wall(760, 300, 20, 120)],
    aimWrong: 14,
    goal: "The entrance portal is behind the laser. Two mirrors after the exit reach the target.",
    hint: "Aim backward into portal A.",
  },
  {
    title: "From the right shelf",
    laser: [870, 460],
    before: [[700, 460], [700, 130]],
    entry: [470, 130],
    exit: [220, 310],
    target: [70, 310],
    walls: [wall(560, 200, 22, 200), wall(340, 190, 22, 160), wall(180, 420, 90, 18)],
    goal: "Start on the right. Use both mirrors, then send the beam through the portal.",
    hint: "The portal exit keeps the beam moving left.",
  },
  {
    title: "Up, across, and through",
    laser: [110, 510],
    before: [[110, 170], [330, 170]],
    entry: [330, 430],
    exit: [760, 150],
    after: [[760, 470]],
    target: [880, 470],
    walls: [wall(500, 60, 22, 180), wall(500, 340, 22, 170)],
    goal: "Mirrors lead into the portal. After the exit, one more mirror finishes the route.",
    hint: "Build the first path, enter the portal, then use the last mirror.",
  },
  {
    title: "Portal under the top wall",
    laser: [200, 70],
    before: [[200, 250]],
    entry: [540, 250],
    exit: [160, 480],
    after: [[480, 480]],
    target: [480, 90],
    walls: [wall(340, 80, 22, 100), wall(340, 320, 22, 180), wall(680, 180, 22, 160)],
    goal: "Send the beam across the top lane into the portal, then turn the exit shot upward.",
    hint: "The exit beam is still moving right when it leaves portal B.",
  },
  {
    title: "Behind and down the left",
    laser: [520, 300],
    entry: [520, 80],
    exit: [140, 520],
    after: [[140, 280], [500, 280]],
    target: [860, 280],
    walls: [wall(280, 180, 22, 160), wall(640, 160, 22, 200)],
    aimWrong: -20,
    goal: "Portal A is behind the laser, above it. After the exit, two mirrors reach the target.",
    hint: "Aim up into the portal behind you.",
  },
  {
    title: "Left lane into the portal",
    laser: [80, 280],
    before: [[230, 280], [230, 80]],
    entry: [560, 80],
    exit: [180, 520],
    after: [[800, 520]],
    target: [200, 520],
    walls: [wall(400, 160, 22, 200), wall(640, 200, 22, 100)],
    goal: "Climb the left lane, enter the portal, then turn the exit beam toward the target.",
    hint: "The beam leaves portal B still moving right.",
  },
  {
    title: "Bottom right, portal behind",
    laser: [700, 500],
    entry: [860, 500],
    exit: [80, 400],
    after: [[500, 400]],
    target: [500, 80],
    walls: [wall(360, 80, 22, 200), wall(360, 360, 22, 140), wall(540, 240, 100, 18)],
    aimWrong: 18,
    goal: "The portal is behind the laser on the right. Aim back into it.",
    hint: "After the exit, the beam is still moving right.",
  },
  {
    title: "Cross the middle gap",
    laser: [90, 500],
    before: [[250, 500], [250, 180]],
    entry: [600, 180],
    exit: [180, 360],
    after: [[520, 360]],
    target: [860, 360],
    walls: [wall(380, 80, 22, 70), wall(380, 280, 22, 220), wall(700, 240, 22, 140)],
    goal: "Two mirrors reach the portal. The exit beam continues right into the last mirror.",
    hint: "Use the gap, then check the far portal.",
  },
  {
    title: "Place the expert mirrors",
    laser: [860, 120],
    before: [[680, 120], [680, 420]],
    entry: [400, 420],
    exit: [860, 480],
    after: [[200, 480]],
    target: [200, 160],
    walls: [wall(520, 80, 22, 160), wall(300, 240, 22, 120)],
    tray: true,
    goal: "Place every mirror from the tray, including the mirror after the portal.",
    hint: "The exit beam keeps moving left.",
  },
  {
    title: "Down from the right",
    laser: [800, 80],
    before: [[800, 300]],
    entry: [480, 300],
    exit: [860, 400],
    after: [[200, 400]],
    target: [200, 80],
    walls: [wall(320, 140, 22, 100), wall(320, 360, 22, 160), wall(600, 420, 120, 18)],
    goal: "Turn left into the portal. After the exit, send the beam across to the target.",
    hint: "The exit beam is still moving left.",
  },
  {
    title: "Behind, then the long wall",
    laser: [360, 220],
    entry: [90, 220],
    exit: [850, 120],
    after: [[620, 120], [620, 480]],
    target: [860, 480],
    walls: [wall(240, 340, 22, 160), wall(460, 80, 22, 280)],
    aimWrong: 12,
    goal: "Aim behind the laser. The long wall blocks a direct shot to the target.",
    hint: "Turn the exit beam down, then across.",
  },
  {
    title: "Zigzag into portal A",
    laser: [120, 80],
    before: [[120, 280], [340, 280], [340, 500]],
    entry: [620, 500],
    exit: [180, 360],
    after: [[780, 360]],
    target: [780, 520],
    walls: [wall(220, 140, 22, 80), wall(480, 80, 22, 180), wall(480, 360, 22, 140)],
    goal: "Three mirrors lead into the portal. One mirror after the exit finishes it.",
    hint: "Keep each bounce on the open lane.",
  },
  {
    title: "Top center, portal below",
    laser: [480, 70],
    entry: [480, 520],
    exit: [140, 180],
    after: [[140, 440], [640, 440]],
    target: [640, 100],
    walls: [wall(280, 160, 22, 200), wall(700, 200, 22, 180)],
    aimWrong: 16,
    goal: "Portal A is behind the laser. Aim down, then use two mirrors after the exit.",
    hint: "The exit beam still travels downward.",
  },
  {
    title: "Around the shelf",
    laser: [80, 160],
    before: [[240, 160], [240, 480]],
    entry: [520, 480],
    exit: [180, 480],
    after: [[820, 480]],
    target: [300, 480],
    walls: [wall(400, 80, 22, 180), wall(400, 300, 22, 80), wall(640, 260, 22, 120)],
    goal: "Go around the shelf, through the portal, and back toward the left.",
    hint: "The exit beam keeps moving right until a mirror turns it.",
  },
  {
    title: "Right wall, then behind",
    laser: [640, 400],
    entry: [860, 400],
    exit: [80, 360],
    after: [[400, 360], [400, 80]],
    target: [760, 80],
    walls: [wall(300, 180, 22, 140), wall(700, 80, 22, 200)],
    aimWrong: 20,
    goal: "The entrance portal is behind the laser. Two mirrors after the exit reach the target.",
    hint: "Aim right into the portal, then rebuild the path on the left.",
  },
  {
    title: "Low start, high exit",
    laser: [140, 520],
    before: [[140, 340], [400, 340]],
    entry: [400, 90],
    exit: [740, 500],
    after: [[740, 200]],
    target: [200, 200],
    walls: [wall(260, 180, 22, 100), wall(560, 240, 22, 200)],
    goal: "Climb into the portal. The exit is low, and the beam still travels up.",
    hint: "Turn the upward exit beam toward the target.",
  },
  {
    title: "Mirror before a hidden portal",
    laser: [300, 140],
    before: [[300, 360]],
    entry: [80, 360],
    exit: [820, 180],
    after: [[580, 180]],
    target: [580, 500],
    walls: [wall(440, 80, 22, 180), wall(440, 340, 22, 160)],
    goal: "Bounce left into the portal behind the turn. Then use the mirror after the exit.",
    hint: "The entrance is on the left wall, not in front of the laser.",
  },
  {
    title: "Two walls and a portal",
    laser: [860, 280],
    before: [[700, 280], [700, 80]],
    entry: [420, 80],
    exit: [200, 400],
    target: [70, 400],
    walls: [wall(540, 160, 22, 180), wall(320, 180, 22, 200), wall(160, 80, 80, 18)],
    goal: "Start on the right, go over the walls, and leave the portal moving left.",
    hint: "The target sits just left of the exit portal.",
  },
  {
    title: "Place mirrors around the portal",
    laser: [90, 90],
    before: [[90, 300], [320, 300]],
    entry: [320, 500],
    exit: [700, 120],
    after: [[700, 400]],
    target: [860, 400],
    walls: [wall(200, 160, 22, 80), wall(480, 180, 22, 220)],
    tray: true,
    goal: "Place the mirrors. Two lead into the portal, and one finishes the route after the exit.",
    hint: "The exit beam is still moving down.",
  },
  {
    title: "High right, low target",
    laser: [820, 90],
    before: [[820, 280]],
    entry: [540, 280],
    exit: [860, 460],
    after: [[200, 460]],
    target: [200, 80],
    walls: [wall(360, 80, 22, 120), wall(360, 340, 22, 180), wall(680, 180, 22, 80)],
    goal: "Turn left into the portal, then bring the beam back across the bottom.",
    hint: "Follow the exit beam before the first turn.",
  },
  {
    title: "Behind the bottom laser",
    laser: [470, 360],
    entry: [470, 530],
    exit: [140, 100],
    after: [[140, 320], [500, 320]],
    target: [860, 320],
    walls: [wall(280, 80, 22, 160), wall(640, 80, 22, 160), wall(640, 400, 22, 100)],
    aimWrong: -16,
    goal: "The portal is behind the laser. Aim down, then cross the board after the exit.",
    hint: "Portal B also sends the beam downward.",
  },
  {
    title: "Left start, right finish",
    laser: [70, 400],
    before: [[210, 400], [210, 120]],
    entry: [500, 120],
    exit: [180, 500],
    after: [[800, 500]],
    target: [240, 500],
    walls: [wall(340, 200, 22, 160), wall(620, 160, 22, 100), wall(620, 360, 22, 100)],
    goal: "Climb, cross into the portal, and turn the exit beam back to the left.",
    hint: "The beam leaves portal B moving right.",
  },
  {
    title: "Aim up from behind",
    laser: [560, 280],
    entry: [560, 70],
    exit: [360, 520],
    after: [[360, 200]],
    target: [760, 200],
    walls: [wall(240, 160, 22, 140), wall(700, 180, 22, 220)],
    aimWrong: 18,
    goal: "Portal A is above and behind the laser. One mirror after the exit reaches the target.",
    hint: "Aim up. The exit beam is still moving up.",
  },
  {
    title: "Shelf, gap, portal",
    laser: [100, 240],
    before: [[260, 240], [260, 500]],
    entry: [560, 500],
    exit: [180, 400],
    after: [[800, 400]],
    target: [800, 80],
    walls: [wall(400, 80, 22, 120), wall(400, 300, 22, 80), wall(680, 240, 22, 80)],
    goal: "Drop below the shelf, enter the portal, and turn the exit shot back across.",
    hint: "Keep the beam off the short walls.",
  },
  {
    title: "Three walls on the right",
    laser: [840, 500],
    before: [[660, 500], [660, 160]],
    entry: [400, 160],
    exit: [140, 360],
    target: [40, 360],
    walls: [wall(520, 240, 22, 180), wall(300, 220, 22, 100), wall(760, 80, 22, 60)],
    goal: "Start low on the right. The portal exit continues left into the target.",
    hint: "Aim the second mirror into portal A.",
  },
  {
    title: "Down the left edge",
    laser: [160, 70],
    before: [[160, 220]],
    entry: [500, 220],
    exit: [180, 400],
    after: [[640, 400], [640, 120]],
    target: [860, 120],
    walls: [wall(360, 80, 22, 200), wall(360, 360, 22, 160), wall(740, 180, 22, 80)],
    goal: "The first mirror sends the beam down into the portal. Two mirrors finish the far side.",
    hint: "Portal B leaves the beam moving down.",
  },
  {
    title: "Center laser, portal left",
    laser: [500, 200],
    entry: [180, 200],
    exit: [840, 420],
    after: [[600, 420], [600, 80]],
    target: [200, 80],
    walls: [wall(340, 300, 22, 180), wall(720, 80, 22, 160)],
    aimWrong: 14,
    goal: "Aim behind the laser into the left portal. Two mirrors after the exit reach the target.",
    hint: "The exit beam is still moving left.",
  },
  {
    title: "Across the top shelf",
    laser: [80, 80],
    before: [[80, 260], [300, 260]],
    entry: [300, 500],
    exit: [680, 80],
    after: [[680, 300], [860, 300]],
    target: [860, 520],
    walls: [wall(180, 140, 22, 70), wall(460, 160, 22, 200), wall(760, 120, 22, 80)],
    goal: "Drop into the portal near the bottom, then use two mirrors on the right.",
    hint: "The exit beam is still moving down.",
  },
  {
    title: "Place the behind route",
    laser: [420, 340],
    entry: [120, 340],
    exit: [820, 160],
    after: [[560, 160], [560, 480]],
    target: [860, 480],
    walls: [wall(260, 80, 22, 140), wall(700, 260, 22, 140)],
    tray: true,
    aimWrong: 18,
    goal: "Portal A is behind the laser. Place the mirrors after the exit.",
    hint: "Aim left first. The placed mirrors belong on the exit path.",
  },
  {
    title: "Low right zigzag",
    laser: [860, 480],
    before: [[700, 480], [700, 200], [460, 200]],
    entry: [460, 500],
    exit: [160, 120],
    after: [[160, 360]],
    target: [500, 360],
    walls: [wall(320, 80, 22, 80), wall(320, 300, 22, 140), wall(580, 300, 22, 80)],
    goal: "Three mirrors reach the low portal. One mirror after the exit turns the beam.",
    hint: "The exit beam is still moving down.",
  },
  {
    title: "Wall between laser and target",
    laser: [200, 500],
    before: [[200, 300]],
    entry: [520, 300],
    exit: [100, 430],
    after: [[820, 430]],
    target: [820, 80],
    walls: [wall(360, 80, 22, 140), wall(360, 360, 22, 180), wall(640, 200, 22, 80)],
    goal: "The tall wall blocks the target. Go through the portal and come back from the right.",
    hint: "The exit beam keeps moving right until the mirror turns it.",
  },
  {
    title: "Top right drop",
    laser: [800, 70],
    before: [[800, 240]],
    entry: [500, 240],
    exit: [860, 140],
    after: [[220, 140]],
    target: [220, 480],
    walls: [wall(320, 80, 22, 90), wall(320, 300, 22, 200), wall(640, 320, 100, 18)],
    goal: "Turn left into the portal. The exit is lower, and a mirror sends the beam right.",
    hint: "Watch the left side after the portal.",
  },
  {
    title: "Behind, then the corner",
    laser: [640, 180],
    entry: [860, 180],
    exit: [80, 200],
    after: [[400, 200], [400, 500]],
    target: [800, 500],
    walls: [wall(300, 80, 22, 80), wall(300, 280, 22, 200), wall(700, 300, 22, 80)],
    aimWrong: 16,
    goal: "Aim behind the laser to the right. Two mirrors after the exit reach the lower target.",
    hint: "The exit beam still moves right.",
  },
  {
    title: "Narrow lane portal",
    laser: [90, 360],
    before: [[240, 360], [240, 100]],
    entry: [480, 100],
    exit: [180, 500],
    after: [[760, 500]],
    target: [760, 160],
    walls: [wall(360, 180, 22, 200), wall(600, 80, 22, 100), wall(600, 340, 22, 80)],
    goal: "Climb the lane, cross into the portal, and turn the exit beam back left.",
    hint: "Use the open space between the walls.",
  },
  {
    title: "Laser in the corner",
    laser: [80, 520],
    before: [[80, 360], [280, 360]],
    entry: [280, 100],
    exit: [640, 480],
    after: [[640, 180]],
    target: [860, 180],
    walls: [wall(180, 200, 22, 80), wall(440, 160, 22, 220), wall(760, 280, 22, 140)],
    goal: "Climb from the corner, enter the portal going up, then turn the exit beam right.",
    hint: "Portal B leaves the beam moving up.",
  },
  {
    title: "Middle gap, right portal",
    laser: [480, 520],
    before: [[480, 340]],
    entry: [780, 340],
    exit: [80, 400],
    after: [[200, 400]],
    target: [200, 80],
    walls: [wall(280, 80, 22, 160), wall(280, 360, 22, 140), wall(600, 160, 22, 100)],
    goal: "Turn the upward shot into the right portal. The exit beam still moves right.",
    hint: "A mirror on the left turns the exit beam.",
  },
  {
    title: "Two mirrors behind the laser",
    laser: [340, 260],
    before: [[340, 460]],
    entry: [100, 460],
    exit: [840, 140],
    after: [[560, 140], [560, 420]],
    target: [840, 420],
    walls: [wall(220, 80, 22, 120), wall(700, 240, 22, 100), wall(440, 300, 80, 18)],
    goal: "Bounce down, then left into the portal. Two mirrors finish the route after the exit.",
    hint: "The entrance is on the left, after the first mirror.",
  },
  {
    title: "Final shelf route",
    laser: [860, 160],
    before: [[680, 160], [680, 420]],
    entry: [400, 420],
    exit: [860, 340],
    after: [[220, 340]],
    target: [220, 80],
    walls: [wall(300, 180, 22, 140), wall(560, 80, 22, 160), wall(560, 400, 22, 80)],
    goal: "Work down the right side, through the portal, and back across to the target.",
    hint: "The exit beam keeps moving left.",
  },
  {
    title: "Last portal behind",
    laser: [500, 300],
    entry: [500, 80],
    exit: [140, 420],
    after: [[140, 160], [420, 160], [420, 500]],
    target: [860, 500],
    walls: [wall(280, 240, 22, 160), wall(640, 120, 22, 200), wall(640, 400, 22, 80)],
    aimWrong: -18,
    goal: "Portal A is behind the laser. After the exit, three turns bring the beam to the target.",
    hint: "Aim up into the portal. The exit beam is still moving up.",
  },
].forEach((spec, index) => portalLevel(Object.assign({ seed: index + 5, radius: 15 }, spec)));

if (levels.length !== 100) throw new Error(`Expected 100 levels, built ${levels.length}`);

const titles = new Set(levels.map((level) => level.title));
if (titles.size !== 100) throw new Error("Level titles are not unique");

fs.writeFileSync(path.join(__dirname, "levels.js"), `window.LASER_LEVELS = ${JSON.stringify(levels, null, 2)};\n`);
fs.writeFileSync(
  "/tmp/laser-maze-solutions.json",
  JSON.stringify(
    levels.map((level, index) => ({ id: level.id, solution: savedSolutions[index] })),
    null,
    2
  )
);

console.log(`Built ${levels.length} varied levels.`);
