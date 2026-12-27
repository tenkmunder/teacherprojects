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
  return { x: round(x), y: round(y), r: r || 22 };
}

function mirror(x, y, angle, options) {
  return Object.assign(
    {
      x: round(x),
      y: round(y),
      angle: wrapAngle(angle),
      length: 96,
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
  return { x: round(x), y: round(y), r: 24, link, pair };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function startState(level) {
  return { laser: clone(level.laser), mirrors: clone(level.mirrors) };
}

function applySolution(level, solution) {
  const state = startState(level);
  if (solution.laser) Object.assign(state.laser, solution.laser);
  if (solution.mirrors) {
    solution.mirrors.forEach((item, index) => {
      if (!state.mirrors[index]) state.mirrors[index] = mirror(item.x || 0, item.y || 0, item.angle || 0, item);
      else Object.assign(state.mirrors[index], item);
    });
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

function aimAngle(from, to) {
  return wrapAngle((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI);
}

function bandTitle(id) {
  if (id <= 12) return "Aim";
  if (id <= 28) return "Bounce";
  if (id <= 42) return "Place a mirror";
  if (id <= 58) return "Two mirrors";
  if (id <= 72) return "Walls";
  if (id <= 86) return "Portals";
  return "Challenge";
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
  const start = startState(level);
  const solved = applySolution(level, spec.solution);
  if (hits(level, start)) {
    throw new Error(`Level ${spec.id} already hits the target at the start`);
  }
  if (!hits(level, solved)) {
    const trace = Physics.traceBeam(level, solved);
    throw new Error(
      `Level ${spec.id} (${spec.title}) solution misses. Trace ${JSON.stringify(trace.points)}`
    );
  }
  level._solution = spec.solution;
  return level;
}

function add(spec) {
  spec.id = levels.length + 1;
  levels.push(makeLevel(spec));
}

// 1-12: aim the laser at a clear target.
for (let i = 0; i < 12; i += 1) {
  const side = i % 4;
  let lx;
  let ly;
  let tx;
  let ty;
  if (side === 0) {
    lx = 90;
    ly = 100 + i * 16;
    tx = 860;
    ty = 130 + ((i * 47) % 340);
  } else if (side === 1) {
    lx = 470;
    ly = 520;
    tx = 150 + i * 52;
    ty = 90;
  } else if (side === 2) {
    lx = 870;
    ly = 110 + i * 14;
    tx = 110;
    ty = 470 - ((i * 31) % 280);
  } else {
    lx = 210 + i * 18;
    ly = 80;
    tx = 760 - i * 16;
    ty = 510;
  }
  const goal = target(tx, ty);
  const solved = aimAngle({ x: lx, y: ly }, goal);
  add({
    title: `Clear shot ${i + 1}`,
    goal: "Aim the laser so the beam reaches the target.",
    hint: "Drag the gold handle on the laser, or use the aim slider.",
    laser: laser(lx, ly, solved + 30 + (i % 5) * 3),
    target: goal,
    solution: { laser: { angle: solved } },
  });
}

// 13-28: rotate one mirror. Aim stays locked so the bounce is required.
for (let i = 0; i < 16; i += 1) {
  const horizontal = i % 2 === 0;
  const flip = i % 4 >= 2;
  let lx;
  let ly;
  let mx;
  let my;
  let tx;
  let ty;
  let incoming;
  if (horizontal) {
    lx = flip ? 870 : 90;
    ly = 150 + (i % 8) * 40;
    mx = 480;
    my = ly;
    tx = 480;
    ty = i % 3 === 0 ? 510 : 86;
    incoming = { x: flip ? -1 : 1, y: 0 };
  } else {
    lx = 170 + (i % 8) * 78;
    ly = flip ? 86 : 514;
    mx = lx;
    my = 300;
    tx = i % 3 === 0 ? 860 : 100;
    ty = 300;
    incoming = { x: 0, y: flip ? 1 : -1 };
  }
  const outgoing = { x: tx - mx, y: ty - my };
  const solvedAngle = Physics.mirrorAngleFor(incoming.x, incoming.y, outgoing.x, outgoing.y);
  add({
    title: `First bounce ${i + 1}`,
    goal: "Rotate the mirror so the beam bounces onto the target.",
    hint: "Select the mirror, then drag its round handle or use Rotate.",
    laser: laser(lx, ly, aimAngle({ x: lx, y: ly }, { x: mx, y: my }), { aimable: false }),
    target: target(tx, ty),
    mirrors: [mirror(mx, my, solvedAngle + 34 + (i % 4) * 5)],
    solution: { mirrors: [{ angle: wrapAngle(solvedAngle) }] },
  });
}

// 29-42: place one mirror. Aim stays locked on the starting line.
for (let i = 0; i < 14; i += 1) {
  const ly = 120 + (i % 7) * 55;
  const mx = 280 + (i % 5) * 80;
  const up = i % 2 === 0;
  const ty = up ? 84 : 516;
  const solvedAngle = Physics.mirrorAngleFor(1, 0, 0, ty - ly);
  add({
    title: `Place and turn ${i + 1}`,
    goal: "Place the mirror in the beam, then rotate it toward the target.",
    hint: "Drag the mirror from the tray onto the glowing beam line, then rotate it.",
    laser: laser(90, ly, 0, { aimable: false }),
    target: target(mx, ty),
    inventory: 1,
    solution: { place: [{ x: mx, y: ly, angle: wrapAngle(solvedAngle), movable: true }] },
  });
}

// 43-58: two mirrors share a column so the beam can turn twice.
for (let i = 0; i < 16; i += 1) {
  const y1 = 130 + (i % 4) * 28;
  const y2 = 470 - (i % 5) * 22;
  const column = 320 + (i % 3) * 36;
  const firstAngle = Physics.mirrorAngleFor(1, 0, 0, y2 > y1 ? 1 : -1);
  const secondAngle = Physics.mirrorAngleFor(0, y2 > y1 ? 1 : -1, 1, 0);
  const placeBoth = i >= 8;
  const movable = i >= 4;
  add({
    title: placeBoth ? `Two placements ${i - 7}` : `Relay bounce ${i + 1}`,
    goal: "Use both mirrors so the beam turns twice and reaches the target.",
    hint: "Send the first bounce straight to the second mirror, then turn toward the target.",
    laser: laser(80, y1, 0, { aimable: false }),
    target: target(880, y2),
    mirrors: placeBoth
      ? []
      : [
          mirror(column, y1, firstAngle + 38, { movable }),
          mirror(column, y2, secondAngle - 34, { movable }),
        ],
    inventory: placeBoth ? 2 : 0,
    walls: i % 3 === 0 ? [wall(column + 150, Math.min(y1, y2) + 50, 22, Math.abs(y2 - y1) - 100)] : [],
    solution: placeBoth
      ? {
          place: [
            { x: column, y: y1, angle: wrapAngle(firstAngle), movable: true },
            { x: column, y: y2, angle: wrapAngle(secondAngle), movable: true },
          ],
        }
      : {
          mirrors: [
            { x: column, y: y1, angle: wrapAngle(firstAngle) },
            { x: column, y: y2, angle: wrapAngle(secondAngle) },
          ],
        },
  });
}

// 59-72: a wall blocks the middle. Route the beam above or below it.
for (let i = 0; i < 14; i += 1) {
  const ly = 250 + (i % 5) * 18;
  const lane = i % 2 === 0 ? 96 : 504;
  const column = 250;
  const firstAngle = Physics.mirrorAngleFor(1, 0, 0, lane > ly ? 1 : -1);
  const secondAngle = Physics.mirrorAngleFor(0, lane > ly ? 1 : -1, 1, 0);
  const wallTop = 170;
  add({
    title: `Around the wall ${i + 1}`,
    goal: "Bounce the beam around the wall and into the target.",
    hint: "The wall stops a straight shot. Travel along the open lane, then turn toward the target.",
    laser: laser(78, ly, 0, { aimable: false, movable: false }),
    target: target(880, lane),
    mirrors: [
      mirror(column, ly, firstAngle + 30, { movable: true }),
      mirror(column, lane, secondAngle - 28, { movable: true }),
    ],
    walls: [wall(500, wallTop, 28, 260)],
    solution: {
      mirrors: [
        { x: column, y: ly, angle: wrapAngle(firstAngle) },
        { x: column, y: lane, angle: wrapAngle(secondAngle) },
      ],
    },
  });
}

// 73-86: portals carry the beam past a wall.
for (let i = 0; i < 14; i += 1) {
  const ly = 150 + (i % 7) * 48;
  const useMirror = i >= 4;
  if (!useMirror) {
    const entry = portal(320, ly, 1, "A");
    const exit = portal(700, ly, 0, "B");
    const solved = aimAngle({ x: 90, y: ly }, entry);
    add({
      title: `Open the portal ${i + 1}`,
      goal: "Aim through portal A. The beam comes out of portal B.",
      hint: "The wall blocks a straight shot. Send the beam into the near portal.",
      laser: laser(90, ly, solved + 24),
      target: target(880, ly),
      portals: [entry, exit],
      walls: [wall(500, 40, 26, 520)],
      solution: { laser: { angle: solved } },
    });
  } else {
    const mirrorY = 120 + (i % 5) * 36;
    const entry = portal(360, 430, 1, "A");
    const exit = portal(700, 360, 0, "B");
    const solvedAngle = Physics.mirrorAngleFor(1, 0, 0, 1);
    add({
      title: `Portal bounce ${i - 3}`,
      goal: "Bounce the beam into portal A. It leaves portal B and must hit the target.",
      hint: "Portals keep the beam moving in the same direction. Aim the bounce into the ring.",
      laser: laser(80, mirrorY, 0, { aimable: false }),
      target: target(700, 530),
      mirrors: [mirror(360, mirrorY, solvedAngle + 32, { movable: true })],
      portals: [entry, exit],
      walls: [wall(520, 40, 26, 520)],
      solution: { mirrors: [{ x: 360, y: mirrorY, angle: wrapAngle(solvedAngle) }] },
    });
  }
}

// 87-100: mirror into a portal, then a second mirror after the exit.
for (let i = 0; i < 14; i += 1) {
  const ly = 110 + (i % 5) * 26;
  const column = 280;
  const entry = portal(column, 430, 1, "A");
  const exit = portal(640, 400, 0, "B");
  const firstAngle = Physics.mirrorAngleFor(1, 0, 0, 1);
  const secondAngle = Physics.mirrorAngleFor(0, 1, 1, 0);
  add({
    title: `Final route ${i + 1}`,
    goal: "Use the mirror, the portals, and the last bounce to reach the target.",
    hint: "Turn the beam down into portal A. After it leaves portal B, use the second mirror.",
    laser: laser(80, ly, 0, { aimable: false, movable: false }),
    target: target(880, 500),
    mirrors: [
      mirror(column, ly, firstAngle - 36, { movable: true }),
      mirror(640, 500, secondAngle + 30, { movable: true }),
    ],
    portals: [entry, exit],
    walls: [wall(450, 40, 24, 520)],
    solution: {
      mirrors: [
        { x: column, y: ly, angle: wrapAngle(firstAngle) },
        { x: 640, y: 500, angle: wrapAngle(secondAngle) },
      ],
    },
  });
}

if (levels.length !== 100) {
  throw new Error(`Expected 100 levels, built ${levels.length}`);
}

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
  const start = startState(level);
  const solved = applySolution(level, solutions[index].solution);
  if (hits(level, start) || !hits(level, solved)) {
    failed += 1;
    console.error("Check failed for level", level.id);
  }
});

console.log(`Built ${shipped.length} levels. Failed checks: ${failed}`);
