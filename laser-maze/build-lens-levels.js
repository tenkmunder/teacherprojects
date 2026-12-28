const DIRS = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];

const CONVEX_TITLES = [
  "Meet the convex lens",
  "Bring the beams together",
  "Focus through the portal",
  "Lens after the portal",
  "Behind the laser, into focus",
  "Walls around the lens",
  "Turn the focused beams",
  "Gather the three beams",
  "Route to the convex lens",
  "Place mirrors for the lens",
  "Portal behind, lens ahead",
  "Through the lens",
  "Across to the focus",
  "Focus past the walls",
  "Mirror maze to the lens",
  "Back into the portal",
  "Lens between the walls",
  "Long way to the focus",
  "Place the focusing route",
  "Convex lens challenge",
];

const CONCAVE_TITLES = [
  "Meet the concave lens",
  "Spread and gather",
  "Concave lens and a portal",
  "Portal into the concave lens",
  "Behind the laser, spread out",
  "Two lenses in a row",
  "Gather the spread beams",
  "Lenses past the portal",
  "Route into the concave lens",
  "Place mirrors for two lenses",
  "Portal behind, lenses ahead",
  "Through both lenses",
  "Lenses on the far side",
  "Past the walls and through",
  "Mirror maze to the lenses",
  "Back through the portal",
  "Lenses between the walls",
  "Long way through both lenses",
  "Place the lens route",
  "Concave lens challenge",
  "Final lens maze",
];

function rng(seed) {
  let value = seed >>> 0;
  return function next() {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function add(p, d, dist) {
  return { x: p.x + d.x * dist, y: p.y + d.y * dist };
}

function inside(p, margin) {
  return p.x >= margin && p.x <= 960 - margin && p.y >= margin && p.y <= 600 - margin;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dirAngle(d) {
  return ((Math.atan2(d.y, d.x) * 180) / Math.PI + 360) % 360;
}

function pointSeg(p, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}

function segDist(a, b, c, d) {
  const steps = 12;
  let best = Infinity;
  for (let i = 0; i <= steps; i += 1) {
    const p = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps };
    best = Math.min(best, pointSeg(p, c, d));
  }
  return best;
}

module.exports = function buildLensLevels(ctx) {
  const { levels, savedSolutions, Physics } = ctx;

  function lens(p, d, kind, focal, length, movable) {
    return {
      x: Math.round(p.x),
      y: Math.round(p.y),
      angle: (dirAngle(d) + 90) % 180,
      length,
      kind,
      focal: Math.round(focal),
      movable,
      rotatable: true,
    };
  }

  function candidate(id, attempt) {
    const rand = rng(id * 7919 + attempt * 104729);
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const range = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
    const concave = id >= 80;
    const step = concave ? id - 80 : id - 60;
    const intro = step < 2;
    const behind = !intro && step % 5 === 4;
    const usePortal = intro ? false : behind || step % 4 !== 1;
    const tray = !intro && step % 9 === 0;
    const postTurn = !intro && !tray && rand() < 0.55;

    const nodes = [];
    const segs = [];
    const clearPoint = (p, r) => nodes.every((n) => dist(n.p, p) >= n.r + r);
    const clearSeg = (a, b, pad) =>
      segs.every((s) => {
        if (dist(s.a, a) < 1 || dist(s.b, a) < 1 || dist(s.a, b) < 1 || dist(s.b, b) < 1) return true;
        return segDist(a, b, s.a, s.b) >= pad;
      }) &&
      nodes.every((n) => dist(n.p, a) < 1 || dist(n.p, b) < 1 || pointSeg(n.p, a, b) >= n.r + pad * 0.6);

    function occupy(p, r) {
      nodes.push({ p, r });
    }

    const d = pick(DIRS);
    const spacing = 15;
    const lenses = [];
    const mirrors = [];
    const portals = [];

    // Optical section.
    const origin = { x: range(120, 840), y: range(110, 490) };
    let focusFrom;
    let focusDir = d;
    let focusDist;
    if (!concave) {
      const focal = range(170, 240);
      lenses.push(lens(origin, d, "convex", focal, 110, step >= 6 && rand() < 0.5));
      occupy(origin, 58);
      focusFrom = origin;
      focusDist = focal;
    } else {
      const bend = step >= 6 && step % 3 === 0;
      if (bend) {
        const f1 = range(240, 300);
        const a = range(110, 130);
        const b = range(110, 130);
        const f2 = range(110, 130);
        const turn = pick(DIRS.filter((item) => item.x * d.x + item.y * d.y === 0));
        const corner = add(origin, d, a);
        const second = add(corner, turn, b);
        if (!inside(corner, 90) || !inside(second, 90)) return null;
        const object = a + b + f1;
        lenses.push(lens(origin, d, "concave", f1, 100, false));
        lenses.push(lens(second, turn, "convex", f2, 140, false));
        mirrors.push({ p: corner, angle: ctx.bounceAngle(origin, corner, second) });
        occupy(origin, 50);
        occupy(corner, 50);
        occupy(second, 68);
        segs.push({ a: origin, b: corner });
        segs.push({ a: corner, b: second });
        focusFrom = second;
        focusDir = turn;
        focusDist = 1 / (1 / f2 - 1 / object);
      } else {
        const f1 = range(120, 170);
        const gap = range(110, 140);
        const f2 = range(95, 120);
        const object = gap + f1;
        const second = add(origin, d, gap);
        if (!inside(second, 90)) return null;
        lenses.push(lens(origin, d, "concave", f1, 100, step >= 6 && rand() < 0.4));
        lenses.push(lens(second, d, "convex", f2, 140, false));
        occupy(origin, 50);
        occupy(second, 68);
        segs.push({ a: origin, b: second });
        focusFrom = second;
        focusDist = 1 / (1 / f2 - 1 / object);
      }
    }
    if (!inside(origin, 90)) return null;

    let goal;
    if (postTurn && focusDist > 190) {
      const m = Math.round(focusDist * 0.5);
      const at = add(focusFrom, focusDir, m);
      const turn = pick(DIRS.filter((item) => item.x * focusDir.x + item.y * focusDir.y === 0));
      goal = add(at, turn, focusDist - m);
      if (!inside(at, 80) || !inside(goal, 50)) return null;
      if (!clearPoint(at, 40) || !clearPoint(goal, 30)) return null;
      if (!clearSeg(focusFrom, at, 50) || !clearSeg(at, goal, 50)) return null;
      mirrors.push({ p: at, angle: ctx.bounceAngle(focusFrom, at, goal) });
      occupy(at, 50);
      segs.push({ a: focusFrom, b: at });
      segs.push({ a: at, b: goal });
    } else {
      goal = add(focusFrom, focusDir, focusDist);
      if (!inside(goal, 50) || !clearPoint(goal, 30) || !clearSeg(focusFrom, goal, 50)) return null;
      segs.push({ a: focusFrom, b: goal });
    }
    occupy(goal, 30);

    // Lead-in, built backward from the first lens.
    let cursor = origin;
    let heading = d;
    const leadCount = intro ? step : tray ? 2 : Math.min(3, 1 + Math.floor(step / 7) + (rand() < 0.5 ? 1 : 0));
    const portalAt = usePortal ? (behind ? leadCount : Math.floor(rand() * (leadCount + 1))) : -1;
    const leadMirrors = [];

    function back(distance) {
      return add(cursor, heading, -distance);
    }

    function placePortal() {
      const exit = back(range(110, 150));
      if (!inside(exit, 60) || !clearPoint(exit, 36) || !clearSeg(exit, cursor, 50)) return false;
      occupy(exit, 36);
      segs.push({ a: exit, b: cursor });
      for (let tries = 0; tries < 30; tries += 1) {
        const entry = { x: range(90, 870), y: range(90, 510) };
        const before = add(entry, heading, -130);
        if (!inside(before, 70)) continue;
        if (!clearPoint(entry, 40) || !clearPoint(before, 40)) continue;
        if (nodes.some((n) => pointSeg(n.p, before, entry) < n.r + 30)) continue;
        if (!clearSeg(before, entry, 60)) continue;
        portals.push(Object.assign(ctx.portal(entry.x, entry.y, 1, "A"), { r: 30 }));
        portals.push(Object.assign(ctx.portal(exit.x, exit.y, 0, "B"), { r: 30 }));
        occupy(entry, 36);
        cursor = entry;
        return true;
      }
      return false;
    }

    for (let i = 0; i <= leadCount; i += 1) {
      if (i === portalAt && !placePortal()) return null;
      if (i === leadCount) break;
      const at = back(range(130, 220));
      if (!inside(at, 80) || !clearPoint(at, 48) || !clearSeg(at, cursor, 50)) return null;
      const nextHeading = pick(DIRS.filter((item) => item.x * heading.x + item.y * heading.y === 0));
      const prev = add(at, nextHeading, -100);
      leadMirrors.unshift({ p: at, angle: ctx.bounceAngle(prev, at, cursor) });
      occupy(at, 50);
      segs.push({ a: at, b: cursor });
      cursor = at;
      heading = nextHeading;
    }

    const start = back(range(120, 180));
    if (!inside(start, 60) || !clearPoint(start, 36) || !clearSeg(start, cursor, 50)) return null;
    if (behind && !inside(add(start, heading, -150), 30)) return null;
    occupy(start, 36);
    segs.push({ a: start, b: cursor });

    const allMirrors = leadMirrors.concat(mirrors);
    if (!allMirrors.length && !intro) return null;
    const mirrorLength = 104;
    const solvedMirrors = allMirrors.map((item) => ({
      x: Math.round(item.p.x),
      y: Math.round(item.p.y),
      angle: ctx.wrapAngle(Math.round(item.angle)),
    }));
    const solvedLenses = lenses.map((item) => ({ x: item.x, y: item.y, angle: item.angle }));
    const aim = dirAngle(heading);

    const startMirrors = solvedMirrors.map((item, index) => {
      const shift = step >= 8 && !tray ? 10 : 0;
      return ctx.mirror(item.x + (index % 2 ? -shift : shift), item.y + (index % 2 ? shift : -shift), item.angle + 25 + index * 7, {
        length: mirrorLength,
        movable: true,
      });
    });
    const startLenses = lenses.map((item, index) => {
      const copy = Object.assign({}, item);
      if (intro && index === 0) {
        copy.rotatable = false;
        copy.movable = false;
      } else {
        copy.angle = (item.angle + 20 + index * 10) % 180;
        if (copy.movable) {
          const side = Physics.directionFromAngle(item.angle);
          copy.x = Math.round(item.x + side.x * 14);
          copy.y = Math.round(item.y + side.y * 14);
        }
      }
      return copy;
    });

    const title = concave ? CONCAVE_TITLES[step] : CONVEX_TITLES[step];
    const goalText = concave
      ? "A concave lens spreads the beams apart. Use the convex lens to gather them, and get every beam to the target."
      : "A convex lens bends the beams together. Guide every beam to the target.";
    const hintText = behind
      ? "Portal A is behind the laser. Turn around, then line up the lens so all three beams meet at the target."
      : concave
        ? "Keep the lenses square to the beams. The concave lens spreads them, and the convex lens brings them back together."
        : intro
          ? "Send all three beams through the convex lens and watch them meet at the target."
          : "Send all three beams through the convex lens. Turn the lens until the beams meet at the target.";

    const level = {
      id,
      title,
      goal: behind ? `Portal A is behind the laser. ${goalText}` : goalText,
      hint: hintText,
      laser: ctx.laser(start.x, start.y, behind ? aim + 180 : aim + (rand() < 0.5 ? 18 : -18)),
      target: ctx.target(goal.x, goal.y, step >= 10 ? 28 : 24),
      walls: [],
      mirrors: tray ? [] : startMirrors,
      portals,
      inventory: tray ? solvedMirrors.length : 0,
      lenses: startLenses,
      beams: 3,
      beamSpacing: spacing,
    };
    if (tray) level.trayLength = mirrorLength;
    const solution = tray
      ? { laser: { angle: aim }, place: solvedMirrors, lenses: solvedLenses }
      : { laser: { angle: aim }, mirrors: solvedMirrors, lenses: solvedLenses };

    const solved = ctx.applySolution(level, solution);
    const trace = Physics.traceBeam(level, solved);
    if (!trace.solved) return null;
    // Every beam should pass through every lens.
    if (!trace.beams.every((beam) => lenses.every((item) => beam.some((p) => Math.abs(p.x - item.x) + Math.abs(p.y - item.y) < item.length / 2 && onLens(item, p))))) {
      return null;
    }
    return { level, solution, rand, range, nodes, segs };
  }

  function onLens(item, p) {
    const seg = Physics.mirrorSegment(item);
    return pointSeg(p, { x: seg.x1, y: seg.y1 }, { x: seg.x2, y: seg.y2 }) < 1;
  }

  function addWalls(built) {
    const { level, solution, rand, range } = built;
    const solved = ctx.applySolution(level, solution);
    const segments = ctx.pathSegments(level, solved);
    const pieces = solved.mirrors.concat(solved.lenses);

    function safe(candidateWall) {
      if (!ctx.wallIsSafe(level, solution, candidateWall)) return false;
      return pieces.every((piece) => {
        const seg = Physics.mirrorSegment(piece);
        for (let i = 0; i <= 6; i += 1) {
          const x = seg.x1 + ((seg.x2 - seg.x1) * i) / 6;
          const y = seg.y1 + ((seg.y2 - seg.y1) * i) / 6;
          const nx = Math.max(candidateWall.x, Math.min(x, candidateWall.x + candidateWall.w));
          const ny = Math.max(candidateWall.y, Math.min(y, candidateWall.y + candidateWall.h));
          if (Math.hypot(nx - x, ny - y) < 16) return false;
        }
        return true;
      });
    }

    // Block the direct line from the laser to the target.
    const dx = level.target.x - level.laser.x;
    const dy = level.target.y - level.laser.y;
    let blockers = 0;
    for (let t = 0.2; t <= 0.85 && blockers < 2; t += 0.05) {
      const cx = level.laser.x + dx * t;
      const cy = level.laser.y + dy * t;
      const len = range(90, 160);
      const item = Math.abs(dx) >= Math.abs(dy) ? ctx.wall(cx - 11, cy - len / 2, 22, len) : ctx.wall(cx - len / 2, cy - 11, len, 22);
      if (safe(item)) {
        level.walls.push(item);
        blockers += 1;
        t += 0.2;
      }
    }

    // Walls beside the route make corridors.
    segments.forEach((segment, index) => {
      if (index % 3 !== 0 || level.walls.length >= 5) return;
      const [a, b] = segment;
      const len = dist(a, b);
      if (len < 110) return;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      const side = rand() < 0.5 ? 1 : -1;
      const off = range(52, 70) * side;
      const mx = (a.x + b.x) / 2 - uy * off;
      const my = (a.y + b.y) / 2 + ux * off;
      const span = Math.min(150, len * 0.7);
      const item = Math.abs(ux) > Math.abs(uy) ? ctx.wall(mx - span / 2, my - 10, span, 20) : ctx.wall(mx - 10, my - span / 2, 20, span);
      if (safe(item)) level.walls.push(item);
    });

    const want = level.id < 62 || (level.id >= 80 && level.id < 82) ? 3 : 6;
    for (let tries = 0; tries < 200 && level.walls.length < want; tries += 1) {
      const vertical = rand() < 0.5;
      const len = range(80, 170);
      const item = vertical ? ctx.wall(range(40, 900), range(40, 560 - len), 20, len) : ctx.wall(range(40, 920 - len), range(40, 540), len, 20);
      if (safe(item)) level.walls.push(item);
    }
  }

  function tolerant(level, solution) {
    const solved = ctx.applySolution(level, solution);
    const check = (state) => Physics.traceBeam(level, state).solved;
    let ok = 0;
    let total = 0;
    solved.mirrors.forEach((item, index) => {
      [-2, 2].forEach((delta) => {
        const copy = ctx.applySolution(level, solution);
        copy.mirrors[index].x += delta;
        total += 1;
        if (check(copy)) ok += 1;
      });
      [-1, 1].forEach((delta) => {
        const copy = ctx.applySolution(level, solution);
        copy.mirrors[index].angle += delta;
        total += 1;
        if (check(copy)) ok += 1;
      });
    });
    solved.lenses.forEach((item, index) => {
      [-1, 1].forEach((delta) => {
        const copy = ctx.applySolution(level, solution);
        copy.lenses[index].angle += delta;
        total += 1;
        if (check(copy)) ok += 1;
      });
    });
    return total === 0 || ok / total >= 0.75;
  }

  for (let id = 60; id <= 100; id += 1) {
    let built = null;
    for (let attempt = 0; attempt < 4000; attempt += 1) {
      const option = candidate(id, attempt);
      if (!option) continue;
      addWalls(option);
      if (option.level.walls.length < 3) continue;
      if (!Physics.traceBeam(option.level, ctx.applySolution(option.level, option.solution)).solved) continue;
      if (Physics.traceBeam(option.level, ctx.startState(option.level)).hitTarget) continue;
      if (!tolerant(option.level, option.solution)) continue;
      let aimOnly = false;
      for (let angle = 0; angle < 360 && !aimOnly; angle += 1) {
        const state = ctx.startState(option.level);
        state.laser.angle = angle;
        if (Physics.traceBeam(option.level, state).solved) aimOnly = true;
      }
      if (aimOnly && option.level.id !== 60 && option.level.id !== 80) continue;
      built = option;
      break;
    }
    if (!built) throw new Error(`Could not build lens level ${id}`);
    built.level.band = ctx.bandTitle(id);
    levels.push(built.level);
    savedSolutions.push(built.solution);
  }
};
