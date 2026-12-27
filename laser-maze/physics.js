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

  function traceBeam(level, state) {
    const laser = state.laser;
    const mirrors = state.mirrors || [];
    const start = directionFromAngle(laser.angle);
    let ox = laser.x + start.x * 22;
    let oy = laser.y + start.y * 22;
    let dx = start.x;
    let dy = start.y;
    const points = [{ x: laser.x, y: laser.y }];
    let hitTarget = false;
    let ignorePortal = -1;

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
        const bounced = reflect(dx, dy, mirrors[best.index].angle);
        dx = bounced.x;
        dy = bounced.y;
        ox = best.x + dx * EPS;
        oy = best.y + dy * EPS;
        ignorePortal = -1;
        continue;
      }

      if (best.type === "portal") {
        const portal = level.portals[best.index];
        const exit = level.portals[portal.link];
        ox = exit.x + dx * (exit.r + 3);
        oy = exit.y + dy * (exit.r + 3);
        points.push({ x: exit.x, y: exit.y, portal: true });
        ignorePortal = portal.link;
        continue;
      }
    }

    return { points, hitTarget };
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
  };

  root.LaserPhysics = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
