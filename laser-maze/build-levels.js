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
    {
      x: round(x),
      y: round(y),
      angle: wrapAngle(angle),
      length: 88,
      movable: false,
      rotatable: true,
    },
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
    solution.place.forEach((item) => {
      state.mirrors.push(mirror(item.x, item.y, item.angle, Object.assign({ movable: true }, item)));
    });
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
  if (id <= 52) return "Portals";
  return "Expert";
}

const levels = [];

function makeLevel(spec) {
  const level = {
    id: spec.id,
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
  if (hits(level, startState(level))) {
    let cleared = false;
    for (let bump = 8; bump <= 50 && !cleared; bump += 6) {
      level.mirrors.forEach((item) => {
        item.angle = wrapAngle(item.angle + bump);
      });
      if (level.laser.aimable) level.laser.angle = wrapAngle(level.laser.angle + bump);
      cleared = !hits(level, startState(level));
    }
    if (!cleared) {
      throw new Error(`Level ${spec.id} (${spec.title}) already hits the target at the start`);
    }
  }
  const solved = applySolution(level, spec.solution);
  if (!hits(level, solved)) {
    const trace = Physics.traceBeam(level, solved);
    throw new Error(`Level ${spec.id} (${spec.title}) solution misses. Trace ${JSON.stringify(trace.points)}`);
  }
  level._solution = spec.solution;
  return level;
}

function add(spec) {
  spec.id = levels.length + 1;
  levels.push(makeLevel(spec));
}

function wrong(angle, offset) {
  return wrapAngle(angle + offset);
}

function scrambleMirrors(levelBase, solvedMirrors, inventory) {
  if (inventory) return [];
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const mirrors = solvedMirrors.map((item, index) =>
      mirror(
        item.x + (index % 2 === 0 ? 16 : -14),
        item.y + (index % 2 === 0 ? -12 : 10),
        wrong(item.angle, 30 + attempt * 4 + index * 7),
        { movable: item.movable !== false, length: item.length || 88 }
      )
    );
    const trial = Object.assign({}, levelBase, { mirrors, inventory: 0 });
    if (!hits(trial, startState(trial))) return mirrors;
  }
  throw new Error("Could not scramble mirrors without solving the level");
}

// 1-2: learn to aim.
for (let i = 0; i < 2; i += 1) {
  const start = { x: 90, y: 150 + i * 220 };
  const goal = target(860, 430 - i * 250, 22);
  const solved = aimAngle(start, goal);
  add({
    title: `Clear shot ${i + 1}`,
    goal: "Aim the laser so the beam reaches the target.",
    hint: "Drag the gold handle, or use the aim slider, until the beam crosses the target.",
    laser: laser(start.x, start.y, solved + 32),
    target: goal,
    solution: { laser: { angle: solved } },
  });
}

// 3-12: a wall blocks the straight shot. Mirrors carry the beam around it.
for (let i = 0; i < 10; i += 1) {
  const laserPos = { x: 84, y: 250 + (i % 4) * 28 };
  const lane = i % 2 === 0 ? 88 : 512;
  const column = 280 + (i % 3) * 26;
  const targetPos = target(860, lane, 20);
  const bounceA = { x: column, y: laserPos.y };
  const bounceB = { x: column, y: lane };
  const first = bounceAngle(laserPos, bounceA, bounceB);
  const second = bounceAngle(bounceA, bounceB, targetPos);
  const wallTop = lane < laserPos.y ? 170 : 48;
  add({
    title: `Around the block ${i + 1}`,
    goal: "The wall blocks a straight shot. Use both mirrors to send the beam around it.",
    hint: "Turn the beam into the open lane, then turn it again toward the target.",
    laser: laser(laserPos.x, laserPos.y, aimAngle(laserPos, bounceA) + 16),
    target: targetPos,
    mirrors: [
      mirror(bounceA.x, bounceA.y, wrong(first, 34), { movable: i > 2 }),
      mirror(bounceB.x, bounceB.y, wrong(second, -30), { movable: i > 2 }),
    ],
    walls: [wall(500, wallTop, 36, 300)],
    solution: {
      laser: { angle: aimAngle(laserPos, bounceA) },
      mirrors: [
        { x: bounceA.x, y: bounceA.y, angle: wrapAngle(first) },
        { x: bounceB.x, y: bounceB.y, angle: wrapAngle(second) },
      ],
    },
  });
}

// 13-29: longer routes, placed mirrors, and more than one obstacle.
for (let i = 0; i < 17; i += 1) {
  const laserPos = { x: 78, y: 90 + (i % 6) * 28 };
  const lane = i % 2 === 0 ? 500 : 86;
  const column = 250 + (i % 4) * 24;
  const targetPos = target(870, lane, 18);
  const a = { x: column, y: laserPos.y };
  const b = { x: column, y: lane };
  const c = { x: 700, y: lane };
  const useThree = i >= 8;
  const place = i >= 12;
  const first = bounceAngle(laserPos, a, b);
  const second = bounceAngle(a, b, useThree ? c : targetPos);
  const third = bounceAngle(b, c, targetPos);
  const walls = [
    wall(430, 160, 28, 280),
    wall(610, 180, 24, 160),
  ];
  const solvedMirrors = [
    { x: a.x, y: a.y, angle: wrapAngle(first), movable: true },
    { x: b.x, y: b.y, angle: wrapAngle(second), movable: true },
  ];
  if (useThree) solvedMirrors.push({ x: c.x, y: c.y, angle: wrapAngle(third), movable: true });
  add({
    title: useThree ? `Three mirrors ${i - 7}` : `Blocked lane ${i + 1}`,
    goal: "Route the beam around the obstacles. More than one mirror is required.",
    hint: "Follow the open lane. Each mirror should send the beam to the next mirror or the target.",
    laser: laser(laserPos.x, laserPos.y, aimAngle(laserPos, a) + 14),
    target: targetPos,
    mirrors: place
      ? []
      : solvedMirrors.map((item, index) => mirror(item.x, item.y, wrong(item.angle, 26 + index * 8), { movable: true })),
    inventory: place ? solvedMirrors.length : 0,
    walls,
    solution: place
      ? { laser: { angle: aimAngle(laserPos, a) }, place: solvedMirrors }
      : {
          laser: { angle: aimAngle(laserPos, a) },
          mirrors: solvedMirrors.map((item) => ({ x: item.x, y: item.y, angle: item.angle })),
        },
  });
}

// 30-44: genuine challenges with several obstacles and mirrors.
for (let i = 0; i < 15; i += 1) {
  const laserPos = { x: 76, y: 500 - (i % 5) * 36 };
  const targetPos = target(880, 90 + (i % 4) * 40, 16);
  const points = [
    { x: 210, y: laserPos.y },
    { x: 210, y: 120 },
    { x: 500, y: 120 },
    { x: 500, y: 470 },
    { x: 760, y: 470 },
    { x: 760, y: targetPos.y },
  ];
  const mirrors = points.map((point, index) => {
    const prev = index === 0 ? laserPos : points[index - 1];
    const next = index === points.length - 1 ? targetPos : points[index + 1];
    return { point, angle: bounceAngle(prev, point, next) };
  });
  const walls = [
    wall(320, 170, 24, 150),
    wall(320, 360, 24, 200),
    wall(620, 180, 24, 250),
    wall(250, 250, 60, 22),
    wall(560, 300, 150, 22),
  ];
  add({
    title: `Long route ${i + 1}`,
    goal: "Several walls block the target. Use every mirror to thread the beam through.",
    hint: "Build the path one bounce at a time. A mirror in the wrong place sends the beam into a wall.",
    laser: laser(laserPos.x, laserPos.y, aimAngle(laserPos, points[0]) + 16, { aimable: true }),
    target: targetPos,
    mirrors: mirrors.map((item, index) =>
      mirror(item.point.x + (index % 2 === 0 ? 18 : -16), item.point.y + (index % 2 === 0 ? -14 : 12), wrong(item.angle, 34), {
        movable: true,
        length: 80,
      })
    ),
    walls,
    solution: {
      laser: { angle: aimAngle(laserPos, points[0]) },
      mirrors: mirrors.map((item) => ({ x: item.point.x, y: item.point.y, angle: wrapAngle(item.angle) })),
    },
  });
}

// 45-52: portals enter the maze, already combined with a mirror.
for (let i = 0; i < 8; i += 1) {
  const laserPos = { x: 80, y: 100 + i * 22 };
  const mirrorPos = { x: 240, y: laserPos.y };
  const entry = portal(240, 430, 1, "A");
  const exit = portal(640, 180 + i * 12, 0, "B");
  const targetPos = target(640, 500, 17);
  const angle = bounceAngle(laserPos, mirrorPos, entry);
  add({
    title: `Portal bounce ${i + 1}`,
    goal: "Bounce the beam into portal A. After portal B, the beam must still reach the target.",
    hint: "Turn the beam down into the portal. It comes out of the far portal moving the same way.",
    laser: laser(laserPos.x, laserPos.y, aimAngle(laserPos, mirrorPos) + 12),
    target: targetPos,
    mirrors: [mirror(mirrorPos.x, mirrorPos.y, wrong(angle, 32), { movable: true, length: 82 })],
    portals: [entry, exit],
    walls: [wall(450, 40, 28, 520), wall(720, 80, 22, 90)],
    solution: {
      laser: { angle: aimAngle(laserPos, mirrorPos) },
      mirrors: [{ x: mirrorPos.x, y: mirrorPos.y, angle: wrapAngle(angle) }],
    },
  });
}

// 53-100: portals, several mirrors, and tight obstacles.
for (let i = 0; i < 48; i += 1) {
  const laserPos = { x: 74, y: 80 + (i % 8) * 18 };
  const first = { x: 200, y: laserPos.y };
  const entry = portal(200, 470, i >= 24 ? 1 : 1, "A");
  const exitY = 140 + (i % 6) * 28;
  const exit = portal(560, exitY, 0, "B");
  const after = { x: 560, y: 500 };
  const targetPos = target(880, i % 2 === 0 ? 456 : 84, 15);
  const last = { x: 760, y: after.y };
  const turn = { x: last.x, y: targetPos.y };
  const useLastTurn = i >= 12;
  const angle1 = bounceAngle(laserPos, first, entry);
  const angle2 = bounceAngle({ x: exit.x, y: exit.y + 40 }, after, useLastTurn ? last : targetPos);
  const angle3 = bounceAngle(after, last, turn);
  const angle4 = bounceAngle(last, turn, targetPos);
  const walls = [
    wall(360, 40, 26, 520),
    wall(250, 250, 90, 20),
    wall(820, 200, 22, 140),
  ];
  const portals = [entry, exit];
  if (i >= 30) {
    portals.push(portal(470, 540, 3, "C"));
    portals.push(portal(900, 300, 2, "D"));
  }
  const solved = [
    { x: first.x, y: first.y, angle: wrapAngle(angle1), movable: true },
    { x: after.x, y: after.y, angle: wrapAngle(angle2), movable: true },
  ];
  if (useLastTurn) {
    solved[1].angle = wrapAngle(bounceAngle({ x: exit.x, y: exit.y + 40 }, after, last));
    solved.push({ x: last.x, y: last.y, angle: wrapAngle(angle3), movable: true });
    solved.push({ x: turn.x, y: turn.y, angle: wrapAngle(angle4), movable: true });
  }
  add({
    title: `Hard route ${i + 1}`,
    goal: "Use the mirrors and the portal together. The target is behind several obstacles.",
    hint: "Send the beam down into portal A. After portal B, rebuild the path with the remaining mirrors.",
    laser: laser(laserPos.x, laserPos.y, aimAngle(laserPos, first) + 10),
    target: targetPos,
    mirrors: solved.map((item, index) =>
      mirror(item.x + 14, item.y - 10, wrong(item.angle, 28 + index * 6), { movable: true, length: 76 })
    ),
    portals,
    walls,
    solution: {
      laser: { angle: aimAngle(laserPos, first) },
      mirrors: solved.map((item) => ({ x: item.x, y: item.y, angle: item.angle })),
    },
  });
}

if (levels.length !== 100) throw new Error(`Expected 100 levels, built ${levels.length}`);

const shipped = levels.map((level) => {
  const copy = clone(level);
  delete copy._solution;
  copy.band = bandTitle(level.id);
  return copy;
});
const solutions = levels.map((level) => ({ id: level.id, solution: level._solution }));
fs.writeFileSync(path.join(__dirname, "levels.js"), `window.LASER_LEVELS = ${JSON.stringify(shipped, null, 2)};\n`);
fs.writeFileSync("/tmp/laser-maze-solutions.json", JSON.stringify(solutions, null, 2));

let failed = 0;
shipped.forEach((level, index) => {
  if (hits(level, startState(level)) || !hits(level, applySolution(level, solutions[index].solution))) {
    failed += 1;
    console.error("Check failed for level", level.id);
  }
});
console.log(`Built ${shipped.length} levels. Failed checks: ${failed}`);
