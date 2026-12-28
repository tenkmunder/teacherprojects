(function (root) {
  const EPS = 0.45;
  const MAX_BOUNCES = 28;
  const BOUNDS = { minX: 18, minY: 18, maxX: 942, maxY: 582 };

  function degToRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function normalize(x, y) {
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  }

  function directionFromAngle(deg) {
    const rad = degToRad(deg);
    return { x: Math.cos(rad), y: Math.sin(rad) };
  }

  function mirrorSegment(mirror) {
    const dir = directionFromAngle(mirror.angle);
    const half = mirror.length / 2;
    return {
      x1: mirror.x - dir.x * half,
      y1: mirror.y - dir.y * half,
      x2: mirror.x + dir.x * half,
      y2: mirror.y + dir.y * half,
    };
  }

  function raySegment(ox, oy, dx, dy, x1, y1, x2, y2) {
    const sx = x2 - x1;
    const sy = y2 - y1;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-10) return null;
    const qx = x1 - ox;
    const qy = y1 - oy;
    const t = (qx * sy - qy * sx) / denom;
    const u = (qx * dy - qy * dx) / denom;
    if (t > EPS && u >= -0.002 && u <= 1.002) {
      return { t, x: ox + dx * t, y: oy + dy * t };
    }
    return null;
  }

  function rayCircle(ox, oy, dx, dy, cx, cy, radius) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const root = Math.sqrt(disc);
    let t = -b - root;
    if (t <= EPS) t = -b + root;
    if (t <= EPS) return null;
    return { t, x: ox + dx * t, y: oy + dy * t };
  }

  function rayAabb(ox, oy, dx, dy, rect) {
    const invX = dx === 0 ? 1e12 : 1 / dx;
    const invY = dy === 0 ? 1e12 : 1 / dy;
    let t1 = (rect.x - ox) * invX;
    let t2 = (rect.x + rect.w - ox) * invX;
    let t3 = (rect.y - oy) * invY;
    let t4 = (rect.y + rect.h - oy) * invY;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax || tmin <= EPS) return null;
    return { t: tmin, x: ox + dx * tmin, y: oy + dy * tmin };
  }

  function rayBounds(ox, oy, dx, dy) {
    const hits = [];
    if (dx > 0) hits.push((BOUNDS.maxX - ox) / dx);
    if (dx < 0) hits.push((BOUNDS.minX - ox) / dx);
    if (dy > 0) hits.push((BOUNDS.maxY - oy) / dy);
    if (dy < 0) hits.push((BOUNDS.minY - oy) / dy);
    const positive = hits.filter((t) => t > EPS);
    if (!positive.length) return null;
    const t = Math.min.apply(null, positive);
    return { t, x: ox + dx * t, y: oy + dy * t };
  }

  function reflect(dx, dy, mirrorAngle) {
    const line = directionFromAngle(mirrorAngle);
    let nx = -line.y;
    let ny = line.x;
    const dot = dx * nx + dy * ny;
    return normalize(dx - 2 * dot * nx, dy - 2 * dot * ny);
  }

  function consider(best, hit, payload) {
    if (!hit) return best;
    if (!best || hit.t < best.t) return Object.assign({ t: hit.t, x: hit.x, y: hit.y }, payload);
    return best;
  }

  function refract(dx, dy, lens, x, y) {
    const line = directionFromAngle(lens.angle);
    let ax = -line.y;
    let ay = line.x;
    if (dx * ax + dy * ay < 0) {
      ax = -ax;
      ay = -ay;
    }
    const along = dx * ax + dy * ay;
    if (along < 0.15) return { x: dx, y: dy };
    const across = dx * line.x + dy * line.y;
    const offset = (x - lens.x) * line.x + (y - lens.y) * line.y;
    const power = (lens.kind === "concave" ? -1 : 1) / lens.focal;
    const slope = across / along - offset * power;
    return normalize(ax + line.x * slope, ay + line.y * slope);
  }

  function beamOffsets(level) {
    const count = level.beams || 1;
    if (count <= 1) return [0];
    const spacing = level.beamSpacing || 18;
    const offsets = [];
    for (let i = 0; i < count; i += 1) offsets.push((i - (count - 1) / 2) * spacing);
    return offsets;
  }

  function traceRay(level, state, offset, used) {
    const laser = state.laser;
    const mirrors = state.mirrors || [];
    const lenses = state.lenses || level.lenses || [];
    const start = directionFromAngle(laser.angle);
    const sx = laser.x - start.y * offset;
    const sy = laser.y + start.x * offset;
    let ox = sx + start.x * 22;
    let oy = sy + start.y * 22;
    let dx = start.x;
    let dy = start.y;
    const points = [{ x: sx, y: sy }];
    let hitTarget = false;
    let ignorePortal = -1;
    const keepOffset = (level.beams || 1) > 1;

    for (let step = 0; step < MAX_BOUNCES; step += 1) {
      let best = null;
      best = consider(best, rayBounds(ox, oy, dx, dy), { type: "bounds" });
      best = consider(best, rayCircle(ox, oy, dx, dy, level.target.x, level.target.y, level.target.r), {
        type: "target",
      });

      (level.walls || []).forEach((wall, index) => {
        best = consider(best, rayAabb(ox, oy, dx, dy, wall), { type: "wall", index });
      });

      mirrors.forEach((mirror, index) => {
        const segment = mirrorSegment(mirror);
        best = consider(best, raySegment(ox, oy, dx, dy, segment.x1, segment.y1, segment.x2, segment.y2), {
          type: "mirror",
          index,
        });
      });

      lenses.forEach((lens, index) => {
        const segment = mirrorSegment(lens);
        best = consider(best, raySegment(ox, oy, dx, dy, segment.x1, segment.y1, segment.x2, segment.y2), {
          type: "lens",
          index,
        });
      });

      (level.portals || []).forEach((portal, index) => {
        if (index === ignorePortal) return;
        best = consider(best, rayCircle(ox, oy, dx, dy, portal.x, portal.y, portal.r), {
          type: "portal",
          index,
        });
      });

      if (!best) break;
      points.push({ x: best.x, y: best.y });

      if (best.type === "target") {
        hitTarget = true;
        break;
      }
      if (best.type === "wall" || best.type === "bounds") break;

      if (best.type === "mirror") {
        used.mirrors.add(best.index);
        const bounced = reflect(dx, dy, mirrors[best.index].angle);
        dx = bounced.x;
        dy = bounced.y;
        ox = best.x + dx * EPS;
        oy = best.y + dy * EPS;
        ignorePortal = -1;
        continue;
      }

      if (best.type === "lens") {
        used.lenses.add(best.index);
        const bent = refract(dx, dy, lenses[best.index], best.x, best.y);
        dx = bent.x;
        dy = bent.y;
        ox = best.x + dx * EPS;
        oy = best.y + dy * EPS;
        ignorePortal = -1;
        continue;
      }

      if (best.type === "portal") {
        const portal = level.portals[best.index];
        const exit = level.portals[portal.link];
        used.portals.add(Math.min(best.index, portal.link));
        let ex = exit.x;
        let ey = exit.y;
        if (keepOffset) {
          const px = -dy;
          const py = dx;
          const lateral = (ox - portal.x) * px + (oy - portal.y) * py;
          ex += px * lateral;
          ey += py * lateral;
        }
        ox = ex + dx * (exit.r + 3);
        oy = ey + dy * (exit.r + 3);
        points.push({ x: ex, y: ey, portal: true });
        ignorePortal = portal.link;
        continue;
      }
    }

    return { points, hitTarget };
  }

  function traceBeam(level, state) {
    const used = { mirrors: new Set(), portals: new Set(), lenses: new Set() };
    const rays = beamOffsets(level).map((offset) => traceRay(level, state, offset, used));
    const mirrors = state.mirrors || [];
    const lenses = state.lenses || level.lenses || [];
    const portals = level.portals || [];
    const placedFromTray = mirrors.filter((mirror) => mirror.fromTray).length;
    const trayLeft = Number.isFinite(state.inventoryLeft)
      ? state.inventoryLeft
      : Math.max(0, (level.inventory || 0) - placedFromTray);
    const pieces = {
      mirrors: { used: used.mirrors.size, total: mirrors.length + trayLeft },
      portals: { used: used.portals.size, total: Math.floor(portals.length / 2) },
      lenses: { used: used.lenses.size, total: lenses.length },
    };
    const beamsHit = rays.filter((ray) => ray.hitTarget).length;
    const hitTarget = beamsHit === rays.length;
    const allUsed = Object.keys(pieces).every((key) => pieces[key].used >= pieces[key].total);
    const center = rays[Math.floor(rays.length / 2)];
    return {
      points: center.points,
      beams: rays.map((ray) => ray.points),
      beamsHit,
      hitTarget,
      pieces,
      allUsed,
      solved: hitTarget && allUsed,
      used: {
        mirrors: Array.from(used.mirrors),
        portals: Array.from(used.portals),
        lenses: Array.from(used.lenses),
      },
    };
  }

  function mirrorAngleFor(inX, inY, outX, outY) {
    const incoming = normalize(inX, inY);
    const outgoing = normalize(outX, outY);
    let nx = incoming.x - outgoing.x;
    let ny = incoming.y - outgoing.y;
    const length = Math.hypot(nx, ny);
    if (length < 1e-6) return 0;
    nx /= length;
    ny /= length;
    return (Math.atan2(nx, -ny) * 180) / Math.PI;
  }

  const api = {
    BOUNDS,
    directionFromAngle,
    mirrorSegment,
    traceBeam,
    mirrorAngleFor,
    reflect,
    refract,
  };

  root.LaserPhysics = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
