const canvas = document.getElementById("mazeCanvas");
const ctx = canvas.getContext("2d");
const levels = window.LASER_LEVELS;
const STORAGE_KEY = "laser-maze-progress-v4";

const ui = {
  progressLabel: document.getElementById("progressLabel"),
  levelBand: document.getElementById("levelBand"),
  levelTitle: document.getElementById("levelTitle"),
  stageHint: document.getElementById("stageHint"),
  canvasWrap: document.getElementById("canvasWrap"),
  selectHalo: document.getElementById("selectHalo"),
  selectChip: document.getElementById("selectChip"),
  selectChipTitle: document.getElementById("selectChipTitle"),
  selectChipText: document.getElementById("selectChipText"),
  placeChip: document.getElementById("placeChip"),
  overlayDock: document.getElementById("overlayDock"),
  laserControls: document.getElementById("laserControls"),
  pieceControls: document.getElementById("pieceControls"),
  aimSlider: document.getElementById("aimSlider"),
  aimValue: document.getElementById("aimValue"),
  aimField: document.getElementById("aimField"),
  aimLeftBtn: document.getElementById("aimLeftBtn"),
  aimRightBtn: document.getElementById("aimRightBtn"),
  laserHelp: document.getElementById("laserHelp"),
  rotateSlider: document.getElementById("rotateSlider"),
  rotateValue: document.getElementById("rotateValue"),
  rotateLeftBtn: document.getElementById("rotateLeftBtn"),
  rotateRightBtn: document.getElementById("rotateRightBtn"),
  mirrorHelp: document.getElementById("mirrorHelp"),
  mirrorTray: document.getElementById("mirrorTray"),
  returnMirrorBtn: document.getElementById("returnMirrorBtn"),
  statusText: document.getElementById("statusText"),
  pieceList: document.getElementById("pieceList"),
  pieceRule: document.getElementById("pieceRule"),
  lensLegend: document.getElementById("lensLegend"),
  pieceHeading: document.getElementById("pieceHeading"),
  rotateLabel: document.getElementById("rotateLabel"),
  hintText: document.getElementById("hintText"),
  hintBtn: document.getElementById("hintBtn"),
  winBanner: document.getElementById("winBanner"),
  winText: document.getElementById("winText"),
  nextBtn: document.getElementById("nextBtn"),
  resetBtn: document.getElementById("resetBtn"),
  levelsBtn: document.getElementById("levelsBtn"),
  levelDialog: document.getElementById("levelDialog"),
  levelGrid: document.getElementById("levelGrid"),
};

const state = {
  levelIndex: 0,
  laser: null,
  mirrors: [],
  lenses: [],
  inventoryLeft: 0,
  selected: -1,
  selectedLens: -1,
  selectedLaser: false,
  placing: false,
  completed: [],
  setups: {},
  drag: null,
  won: false,
  hintShown: false,
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function currentLevel() {
  return levels[state.levelIndex];
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    state.completed = Array.isArray(saved.completed) ? saved.completed : [];
    state.setups = saved.setups && typeof saved.setups === "object" ? saved.setups : {};
    const next = Number(saved.currentLevel) || 1;
    state.levelIndex = Math.min(levels.length, Math.max(1, next)) - 1;
    if (!isUnlocked(state.levelIndex + 1)) state.levelIndex = 0;
  } catch (error) {
    state.completed = [];
    state.setups = {};
  }
}

function saveProgress() {
  const level = currentLevel();
  state.setups[String(level.id)] = {
    laser: clone(state.laser),
    mirrors: clone(state.mirrors),
    lenses: clone(state.lenses),
    inventoryLeft: state.inventoryLeft,
  };
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      currentLevel: level.id,
      completed: state.completed,
      setups: state.setups,
    })
  );
}

function isUnlocked(id) {
  if (id <= 1) return true;
  return state.completed.includes(id) || state.completed.includes(id - 1);
}

function isComplete(id) {
  return state.completed.includes(id);
}

function selectFirst() {
  state.selectedLaser = false;
  state.selected = state.mirrors.length ? 0 : -1;
  state.selectedLens = -1;
  if (state.selected < 0) {
    state.selectedLens = state.lenses.findIndex((lens) => lens.rotatable);
  }
  if (state.selected < 0 && state.selectedLens < 0 && state.lenses.length) {
    state.selectedLens = 0;
  }
  if (state.selected < 0 && state.selectedLens < 0) {
    state.selectedLaser = true;
  }
}

function freshState(level) {
  state.laser = clone(level.laser);
  state.mirrors = clone(level.mirrors);
  state.lenses = clone(level.lenses || []);
  state.inventoryLeft = level.inventory || 0;
  selectFirst();
  state.placing = false;
  state.won = false;
  state.hintShown = false;
}

function loadLevel(index, restore) {
  state.levelIndex = index;
  const level = currentLevel();
  const saved = restore ? state.setups[String(level.id)] : null;
  if (saved && saved.laser && Array.isArray(saved.mirrors)) {
    state.laser = clone(saved.laser);
    state.mirrors = clone(saved.mirrors);
    state.lenses = clone(Array.isArray(saved.lenses) ? saved.lenses : level.lenses || []);
    state.inventoryLeft = Number.isFinite(saved.inventoryLeft) ? saved.inventoryLeft : level.inventory || 0;
    selectFirst();
    state.placing = false;
    state.won = false;
    state.hintShown = false;
  } else {
    freshState(level);
  }
  saveProgress();
  renderLevelGrid();
  syncControls();
  evaluate();
  draw();
}

function markComplete() {
  const id = currentLevel().id;
  if (!state.completed.includes(id)) state.completed.push(id);
  state.completed.sort((a, b) => a - b);
  state.won = true;
  saveProgress();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  };
}

function angleOf(dx, dy) {
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}

function aimHandle() {
  const dir = LaserPhysics.directionFromAngle(state.laser.angle);
  return { x: state.laser.x + dir.x * 48, y: state.laser.y + dir.y * 48 };
}

function rotateHandle(mirror) {
  const dir = LaserPhysics.directionFromAngle(mirror.angle);
  return { x: mirror.x + dir.x * (mirror.length / 2 + 16), y: mirror.y + dir.y * (mirror.length / 2 + 16) };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function hitMirror(point) {
  return hitPiece(point, state.mirrors, 16);
}

function hitPiece(point, pieces, reach) {
  for (let i = pieces.length - 1; i >= 0; i -= 1) {
    const mirror = pieces[i];
    const segment = LaserPhysics.mirrorSegment(mirror);
    const vx = segment.x2 - segment.x1;
    const vy = segment.y2 - segment.y1;
    const length = Math.hypot(vx, vy) || 1;
    const t = Math.max(0, Math.min(1, ((point.x - segment.x1) * vx + (point.y - segment.y1) * vy) / (length * length)));
    const px = segment.x1 + vx * t;
    const py = segment.y1 + vy * t;
    if (Math.hypot(point.x - px, point.y - py) <= reach) return i;
  }
  return -1;
}

function clampToBoard(x, y) {
  return {
    x: Math.min(LaserPhysics.BOUNDS.maxX - 24, Math.max(LaserPhysics.BOUNDS.minX + 24, x)),
    y: Math.min(LaserPhysics.BOUNDS.maxY - 24, Math.max(LaserPhysics.BOUNDS.minY + 24, y)),
  };
}

function selectedMirror() {
  if (state.selectedLens >= 0) return state.lenses[state.selectedLens] || null;
  return state.selected >= 0 ? state.mirrors[state.selected] : null;
}

function selectLaser() {
  state.selectedLaser = true;
  state.selected = -1;
  state.selectedLens = -1;
}

function selectMirror(index) {
  state.selectedLaser = false;
  state.selected = index;
  state.selectedLens = -1;
}

function selectLens(index) {
  state.selectedLaser = false;
  state.selected = -1;
  state.selectedLens = index;
}

function pieceNames(pieces) {
  const names = [];
  const add = (key, one, many) => {
    const left = pieces[key].total - pieces[key].used;
    if (left > 0) names.push(`${left} ${left === 1 ? one : many}`);
  };
  add("mirrors", "mirror", "mirrors");
  add("portals", "portal pair", "portal pairs");
  add("lenses", "lens", "lenses");
  return names;
}

function renderPieces(level, trace) {
  const rows = [];
  const pieces = trace.pieces;
  if (pieces.mirrors.total) rows.push(["Mirrors", pieces.mirrors]);
  if (pieces.portals.total) rows.push(["Portals", pieces.portals]);
  if (pieces.lenses.total) rows.push(["Lenses", pieces.lenses]);
  if (trace.beams.length > 1) rows.push(["Beams on target", { used: trace.beamsHit, total: trace.beams.length }]);
  ui.pieceRule.hidden = rows.length === 0;
  ui.pieceRule.textContent =
    trace.beams.length > 1
      ? "Every beam must reach the target, and every mirror, portal, and lens must be used."
      : "Use every mirror and portal on the way to the target.";
  ui.pieceList.innerHTML = "";
  rows.forEach(([label, count]) => {
    const item = document.createElement("li");
    const done = count.used >= count.total;
    item.className = done ? "is-done" : "";
    item.textContent = `${label}: ${count.used} of ${count.total}`;
    ui.pieceList.appendChild(item);
  });
  ui.lensLegend.hidden = !(level.lenses && level.lenses.length);
}

function setAim(angle) {
  if (!state.laser.aimable) return;
  state.laser.angle = ((angle % 360) + 360) % 360;
  afterChange();
}

function setMirrorAngle(angle) {
  const mirror = selectedMirror();
  if (!mirror || !mirror.rotatable) return;
  mirror.angle = ((angle % 180) + 180) % 180;
  afterChange();
}

function afterChange() {
  evaluate();
  syncControls();
  saveProgress();
  draw();
}

function evaluate() {
  const level = currentLevel();
  const trace = LaserPhysics.traceBeam(level, {
    laser: state.laser,
    mirrors: state.mirrors,
    lenses: state.lenses,
    inventoryLeft: state.inventoryLeft,
  });
  state.trace = trace;
  renderPieces(level, trace);
  if (trace.solved) {
    markComplete();
    ui.statusText.textContent =
      trace.beams.length > 1
        ? "Every beam reached the target. This level is complete."
        : "The beam reached the target. This level is complete.";
    ui.winBanner.hidden = false;
    ui.winBanner.classList.remove("hidden");
    ui.winText.textContent = level.id === levels.length ? "Target hit. You finished the maze." : "Target hit. Level complete.";
    ui.nextBtn.textContent = level.id === levels.length ? "Back to level 1" : "Next level";
  } else {
    state.won = false;
    if (trace.hitTarget) {
      ui.statusText.textContent = `The target is hit, but you still need to use ${pieceNames(trace.pieces).join(" and ")}.`;
    } else if (trace.beams.length > 1 && trace.beamsHit > 0) {
      ui.statusText.textContent = `${trace.beamsHit} of ${trace.beams.length} beams reached the target. Every beam has to get there.`;
    } else if (trace.beams.length > 1) {
      ui.statusText.textContent = "The beams have not reached the target yet.";
    } else {
      ui.statusText.textContent = "The beam has not reached the target yet.";
    }
    ui.winBanner.hidden = true;
    ui.winBanner.classList.add("hidden");
  }
}

function syncControls() {
  const level = currentLevel();
  const doneCount = state.completed.length;
  ui.progressLabel.textContent = `Level ${level.id} of ${levels.length} · ${doneCount} complete`;
  ui.levelBand.textContent = level.band;
  ui.levelTitle.textContent = level.title;
  ui.stageHint.textContent = level.goal;
  ui.aimSlider.value = String(Math.round(state.laser.angle) % 360);
  ui.aimValue.textContent = `${Math.round(state.laser.angle)}°`;
  ui.aimSlider.disabled = !state.laser.aimable;
  ui.aimLeftBtn.disabled = !state.laser.aimable;
  ui.aimRightBtn.disabled = !state.laser.aimable;
  ui.laserHelp.textContent = state.laser.aimable
    ? state.laser.movable
      ? "Drag the laser to move it, and drag the gold handle to aim."
      : "Drag the gold handle to aim."
    : "This level locks the laser aim. Use the mirrors.";
  ui.laserControls.classList.toggle("is-active", state.selectedLaser && !state.placing);
  ui.pieceControls.hidden = !(state.mirrors.length || state.lenses.length || level.inventory);
  ui.pieceControls.classList.toggle("is-active", !state.selectedLaser && !state.placing && Boolean(selectedMirror()));

  const mirror = selectedMirror();
  const canRotate = Boolean(mirror && mirror.rotatable);
  ui.rotateSlider.disabled = !canRotate;
  ui.rotateLeftBtn.disabled = !canRotate;
  ui.rotateRightBtn.disabled = !canRotate;
  ui.rotateSlider.value = String(mirror ? Math.round(mirror.angle) % 180 : 0);
  ui.rotateValue.textContent = `${mirror ? Math.round(mirror.angle) % 180 : 0}°`;
  ui.pieceHeading.textContent = state.lenses.length ? "Mirrors and lenses" : "Mirrors";
  ui.rotateLabel.textContent = state.selectedLens >= 0 ? "Rotate selected lens" : "Rotate selected mirror";
  if (state.lenses.length) {
    const lens = state.selectedLens >= 0 ? state.lenses[state.selectedLens] : null;
    ui.mirrorHelp.textContent = lens
      ? `${lens.kind === "concave" ? "Concave" : "Convex"} lens selected. ${lens.movable ? "Drag it to move it, and use" : "Use"} Rotate to turn it.`
      : state.mirrors.length || level.inventory || state.lenses.some((item) => item.rotatable)
        ? "Select a mirror or a lens, then use Rotate."
        : "This lens stays in place. Aim the laser through it.";
  } else {
    ui.mirrorHelp.textContent = state.mirrors.length
      ? "Select a mirror, then drag its blue handle or use Rotate."
      : level.inventory
        ? "Place a mirror from the tray, then rotate it."
        : "This level has no mirrors.";
  }

  ui.mirrorTray.hidden = !level.inventory;
  ui.mirrorTray.innerHTML = "";
  for (let i = 0; i < state.inventoryLeft; i += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tray-item" + (state.placing ? " is-active" : "");
    button.textContent = "Mirror";
    button.addEventListener("click", () => {
      state.placing = !state.placing;
      if (state.placing) {
        state.selectedLaser = false;
      }
      syncControls();
      draw();
    });
    ui.mirrorTray.appendChild(button);
  }

  const canReturn = Boolean(mirror && mirror.fromTray);
  ui.returnMirrorBtn.hidden = !canReturn;

  if (state.hintShown) ui.hintText.textContent = level.hint;
  else ui.hintText.textContent = "Try the level first, then open a hint if you want one.";
}

function renderLevelGrid() {
  ui.levelGrid.innerHTML = "";
  levels.forEach((level, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = String(level.id);
    button.disabled = !isUnlocked(level.id);
    if (index === state.levelIndex) button.classList.add("is-current");
    if (isComplete(level.id)) button.classList.add("is-done");
    button.addEventListener("click", () => {
      loadLevel(index, true);
      ui.levelDialog.close();
    });
    ui.levelGrid.appendChild(button);
  });
}

function drawBeam(points, thin) {
  if (points.length < 2) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(255, 77, 109, 0.28)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  const strokePath = () => {
    ctx.beginPath();
    points.forEach((point, index) => {
      if (index === 0 || point.portal) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
  };
  ctx.strokeStyle = "rgba(255, 77, 109, 0.28)";
  ctx.lineWidth = thin ? 6 : 10;
  strokePath();
  ctx.strokeStyle = "#ff4d6d";
  ctx.lineWidth = thin ? 2.5 : 3;
  strokePath();
}

function draw() {
  const level = currentLevel();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#102033";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let x = 40; x < canvas.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 40; y < canvas.height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  (level.walls || []).forEach((wall) => {
    ctx.fillStyle = "#31465c";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.strokeStyle = "#8aa0b5";
    ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
  });

  (level.portals || []).forEach((portal) => {
    ctx.beginPath();
    ctx.arc(portal.x, portal.y, portal.r, 0, Math.PI * 2);
    ctx.fillStyle = portal.pair === "A" ? "rgba(124, 108, 255, 0.28)" : "rgba(61, 214, 255, 0.25)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = portal.pair === "A" ? "#9b8cff" : "#5ad7ff";
    ctx.stroke();
    ctx.fillStyle = "#f4fbff";
    ctx.font = "700 14px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(portal.pair, portal.x, portal.y);
  });

  const target = level.target;
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
  ctx.fillStyle = state.won ? "#3dd68c" : "rgba(61, 214, 140, 0.18)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#3dd68c";
  ctx.stroke();

  const beams = (state.trace && state.trace.beams) || [];
  beams.forEach((points) => drawBeam(points, beams.length > 1));
  const used = (state.trace && state.trace.used) || { mirrors: [], lenses: [], portals: [] };

  state.lenses.forEach((lens, index) => {
    const selected = index === state.selectedLens;
    const half = lens.length / 2;
    ctx.save();
    ctx.translate(lens.x, lens.y);
    ctx.rotate((lens.angle * Math.PI) / 180);
    ctx.beginPath();
    if (lens.kind === "concave") {
      ctx.moveTo(-half, -14);
      ctx.quadraticCurveTo(0, 4, half, -14);
      ctx.lineTo(half, 14);
      ctx.quadraticCurveTo(0, -4, -half, 14);
    } else {
      ctx.moveTo(-half, 0);
      ctx.quadraticCurveTo(0, -28, half, 0);
      ctx.quadraticCurveTo(0, 28, -half, 0);
    }
    ctx.closePath();
    ctx.fillStyle = lens.kind === "concave" ? "rgba(255, 196, 87, 0.32)" : "rgba(120, 230, 220, 0.32)";
    ctx.fill();
    ctx.lineWidth = selected ? 4 : 3;
    ctx.strokeStyle = selected ? "#9fd0ff" : lens.kind === "concave" ? "#ffc457" : "#78e6dc";
    ctx.stroke();
    ctx.restore();

    const normal = LaserPhysics.directionFromAngle(lens.angle + 90);
    ctx.font = "700 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = lens.kind === "concave" ? "#ffd98a" : "#a8f3ec";
    const labelAt = LaserPhysics.directionFromAngle(lens.angle);
    const lx = lens.x - labelAt.x * (half + 10) + normal.x * 26;
    const ly = lens.y - labelAt.y * (half + 10) + normal.y * 26;
    ctx.fillText(lens.kind === "concave" ? "Concave" : "Convex", Math.min(920, Math.max(40, lx)), Math.min(585, Math.max(15, ly)));

    if (selected && lens.rotatable) {
      const handle = rotateHandle(lens);
      ctx.beginPath();
      ctx.arc(handle.x, handle.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#4ea3ff";
      ctx.fill();
    }
  });

  state.mirrors.forEach((mirror, index) => {
    const segment = LaserPhysics.mirrorSegment(mirror);
    ctx.strokeStyle = index === state.selected ? "#9fd0ff" : used.mirrors.includes(index) ? "#c8f5dc" : "#e6eef6";
    ctx.lineWidth = index === state.selected ? 8 : 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(segment.x1, segment.y1);
    ctx.lineTo(segment.x2, segment.y2);
    ctx.stroke();
    if (index === state.selected && mirror.rotatable) {
      const handle = rotateHandle(mirror);
      ctx.beginPath();
      ctx.arc(handle.x, handle.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#4ea3ff";
      ctx.fill();
    }
  });

  const laser = state.laser;
  const dir = LaserPhysics.directionFromAngle(laser.angle);
  ctx.save();
  ctx.translate(laser.x, laser.y);
  ctx.rotate((laser.angle * Math.PI) / 180);
  const spread = beams.length > 1 ? ((beams.length - 1) / 2) * (level.beamSpacing || 18) : 0;
  ctx.fillStyle = "#d9e2ec";
  ctx.fillRect(-16, -10 - spread, 28, 20 + spread * 2);
  ctx.fillStyle = "#ff4d6d";
  ctx.fillRect(10, -4 - spread, 12, 8 + spread * 2);
  ctx.restore();

  if (laser.aimable) {
    const handle = aimHandle();
    ctx.beginPath();
    ctx.moveTo(laser.x + dir.x * 18, laser.y + dir.y * 18);
    ctx.lineTo(handle.x, handle.y);
    ctx.strokeStyle = "#f0c14a";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(handle.x, handle.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#f0c14a";
    ctx.fill();
  }

  layoutOverlays();
}

function wrapMetrics() {
  const canvasRect = canvas.getBoundingClientRect();
  const wrapRect = ui.canvasWrap.getBoundingClientRect();
  return {
    left: canvasRect.left - wrapRect.left,
    top: canvasRect.top - wrapRect.top,
    width: wrapRect.width,
    height: wrapRect.height,
    scaleX: canvasRect.width / canvas.width,
    scaleY: canvasRect.height / canvas.height,
  };
}

function toWrapPoint(x, y, metrics) {
  return {
    x: metrics.left + x * metrics.scaleX,
    y: metrics.top + y * metrics.scaleY,
  };
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function overlapArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function pointInExpandedRect(x, y, rect, pad) {
  return x >= rect.x - pad && x <= rect.x + rect.w + pad && y >= rect.y - pad && y <= rect.y + rect.h + pad;
}

function segmentHitsRect(x1, y1, x2, y2, rect, pad) {
  const expanded = { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 };
  if (pointInExpandedRect(x1, y1, expanded, 0) || pointInExpandedRect(x2, y2, expanded, 0)) return true;
  const edges = [
    [expanded.x, expanded.y, expanded.x + expanded.w, expanded.y],
    [expanded.x + expanded.w, expanded.y, expanded.x + expanded.w, expanded.y + expanded.h],
    [expanded.x + expanded.w, expanded.y + expanded.h, expanded.x, expanded.y + expanded.h],
    [expanded.x, expanded.y + expanded.h, expanded.x, expanded.y],
  ];
  return edges.some(([ax, ay, bx, by]) => {
    const denom = (x1 - x2) * (ay - by) - (y1 - y2) * (ax - bx);
    if (Math.abs(denom) < 1e-8) return false;
    const t = ((x1 - ax) * (ay - by) - (y1 - ay) * (ax - bx)) / denom;
    const u = ((x1 - ax) * (y1 - y2) - (y1 - ay) * (x1 - x2)) / denom;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  });
}

function occupiedShapes(level) {
  const circles = [];
  const segments = [];
  const boxes = [];
  const addCircle = (x, y, r) => circles.push({ x, y, r });
  const addSeg = (x1, y1, x2, y2, thickness) => segments.push({ x1, y1, x2, y2, thickness });
  const addBox = (x, y, w, h) => boxes.push({ x, y, w, h });

  addCircle(level.target.x, level.target.y, level.target.r + 8);
  (level.portals || []).forEach((portal) => addCircle(portal.x, portal.y, portal.r + 8));
  (level.walls || []).forEach((wall) => addBox(wall.x, wall.y, wall.w, wall.h));

  addCircle(state.laser.x, state.laser.y, 28);
  if (state.laser.aimable) {
    const handle = aimHandle();
    addCircle(handle.x, handle.y, 14);
    addSeg(state.laser.x, state.laser.y, handle.x, handle.y, 8);
  }

  state.mirrors.forEach((mirror, index) => {
    const segment = LaserPhysics.mirrorSegment(mirror);
    addSeg(segment.x1, segment.y1, segment.x2, segment.y2, 12);
    if (index === state.selected && mirror.rotatable) {
      const handle = rotateHandle(mirror);
      addCircle(handle.x, handle.y, 14);
    }
  });

  state.lenses.forEach((lens, index) => {
    addCircle(lens.x, lens.y, Math.max(28, lens.length / 2 + 8));
    if (index === state.selectedLens && lens.rotatable) {
      const handle = rotateHandle(lens);
      addCircle(handle.x, handle.y, 14);
    }
  });

  const beams = (state.trace && state.trace.beams) || [];
  beams.forEach((points) => {
    for (let i = 1; i < points.length; i += 1) {
      if (points[i].portal) continue;
      addSeg(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y, 16);
    }
  });

  return { circles, segments, boxes };
}

function wrapRectHitsShapes(wrapRect, shapes, metrics, pad) {
  const canvasRect = {
    x: (wrapRect.x - metrics.left) / metrics.scaleX,
    y: (wrapRect.y - metrics.top) / metrics.scaleY,
    w: wrapRect.w / metrics.scaleX,
    h: wrapRect.h / metrics.scaleY,
  };
  const canvasPad = pad / Math.max(metrics.scaleX, 0.001);

  if (shapes.boxes.some((box) => rectsOverlap(canvasRect, { x: box.x - canvasPad, y: box.y - canvasPad, w: box.w + canvasPad * 2, h: box.h + canvasPad * 2 }))) {
    return true;
  }
  if (
    shapes.circles.some((circle) => {
      const nearestX = Math.max(canvasRect.x, Math.min(circle.x, canvasRect.x + canvasRect.w));
      const nearestY = Math.max(canvasRect.y, Math.min(circle.y, canvasRect.y + canvasRect.h));
      return Math.hypot(circle.x - nearestX, circle.y - nearestY) <= circle.r + canvasPad;
    })
  ) {
    return true;
  }
  return shapes.segments.some((segment) =>
    segmentHitsRect(segment.x1, segment.y1, segment.x2, segment.y2, canvasRect, canvasPad + segment.thickness)
  );
}

function overlapScore(wrapRect, shapes, metrics) {
  let score = 0;
  const canvasRect = {
    x: (wrapRect.x - metrics.left) / metrics.scaleX,
    y: (wrapRect.y - metrics.top) / metrics.scaleY,
    w: wrapRect.w / metrics.scaleX,
    h: wrapRect.h / metrics.scaleY,
  };
  shapes.boxes.forEach((box) => {
    score += overlapArea(canvasRect, box) * 4;
  });
  shapes.circles.forEach((circle) => {
    const nearestX = Math.max(canvasRect.x, Math.min(circle.x, canvasRect.x + canvasRect.w));
    const nearestY = Math.max(canvasRect.y, Math.min(circle.y, canvasRect.y + canvasRect.h));
    if (Math.hypot(circle.x - nearestX, circle.y - nearestY) <= circle.r) score += circle.r * circle.r;
  });
  shapes.segments.forEach((segment) => {
    if (segmentHitsRect(segment.x1, segment.y1, segment.x2, segment.y2, canvasRect, segment.thickness)) {
      score += 80;
    }
  });
  return score;
}

function placeOverlayChip(chip, shapes, metrics, avoidPoint) {
  const margin = 8;
  chip.hidden = false;
  chip.style.left = "0px";
  chip.style.top = "0px";
  const chipW = Math.min(chip.offsetWidth || 220, metrics.width - margin * 2);
  const chipH = chip.offsetHeight || 52;
  const candidates = [];
  const stepX = Math.max(10, Math.round(chipW / 5));
  const stepY = Math.max(8, Math.round(chipH / 3));
  for (let y = margin; y <= metrics.height - chipH - margin; y += stepY) {
    for (let x = margin; x <= metrics.width - chipW - margin; x += stepX) {
      candidates.push({ x, y });
    }
  }
  candidates.push(
    { x: margin, y: margin },
    { x: metrics.width - chipW - margin, y: margin },
    { x: margin, y: metrics.height - chipH - margin },
    { x: metrics.width - chipW - margin, y: metrics.height - chipH - margin }
  );

  let best = candidates[0];
  let bestScore = Infinity;
  candidates.forEach((spot) => {
    const rect = { x: spot.x, y: spot.y, w: chipW, h: chipH };
    let score = overlapScore(rect, shapes, metrics) * 12;
    const hitsPieces = wrapRectHitsShapes(rect, shapes, metrics, 10);
    if (hitsPieces) score += 5000;
    if (avoidPoint) {
      const cx = spot.x + chipW / 2;
      const cy = spot.y + chipH / 2;
      const distToPiece = Math.hypot(cx - avoidPoint.x, cy - avoidPoint.y);
      const haloPad = Math.max(56, Math.min(chipW, chipH) + 18);
      if (distToPiece < haloPad) score += 4000;
      if (!hitsPieces) score -= Math.min(distToPiece, 220) * 0.2;
    }
    const edgeBonus = Math.min(spot.x, spot.y, metrics.width - spot.x - chipW, metrics.height - spot.y - chipH);
    score += edgeBonus * 0.4;
    if (score < bestScore) {
      bestScore = score;
      best = spot;
    }
  });

  chip.style.left = `${Math.round(best.x)}px`;
  chip.style.top = `${Math.round(best.y)}px`;
}

function selectedFocus() {
  if (state.placing) return { kind: "place" };
  if (state.selectedLaser) return { kind: "laser", x: state.laser.x, y: state.laser.y, radius: 36 };
  if (state.selectedLens >= 0 && state.lenses[state.selectedLens]) {
    const lens = state.lenses[state.selectedLens];
    return { kind: "lens", piece: lens, x: lens.x, y: lens.y, radius: Math.max(34, lens.length / 2 + 10) };
  }
  if (state.selected >= 0 && state.mirrors[state.selected]) {
    const mirror = state.mirrors[state.selected];
    return { kind: "mirror", piece: mirror, x: mirror.x, y: mirror.y, radius: Math.max(32, mirror.length / 2 + 8) };
  }
  return null;
}

function overlayCopy(focus) {
  if (!focus || focus.kind === "place") return null;
  if (focus.kind === "laser") {
    const how = state.laser.aimable
      ? state.laser.movable
        ? "Drag to move. Use the gold handle or Aim to turn."
        : "Drag the gold handle, or use Aim."
      : "Aim is locked. Select a mirror or lens.";
    return { title: "Laser selected", text: how, piece: false };
  }
  if (focus.kind === "lens") {
    const lens = focus.piece;
    const name = lens.kind === "concave" ? "Concave lens" : "Convex lens";
    let how = "Stays in place. Aim the beam through it.";
    if (lens.rotatable && lens.movable) how = "Drag to move. Use the blue handle or Turn.";
    else if (lens.rotatable) how = "Drag the blue handle, or use Turn.";
    else if (lens.movable) how = "Drag the lens to move it.";
    return { title: `${name} selected`, text: how, piece: true };
  }
  const mirror = focus.piece;
  let how = "This mirror stays in place.";
  if (mirror.rotatable && mirror.movable) how = "Drag to move. Use the blue handle or Turn.";
  else if (mirror.rotatable) how = "Drag the blue handle, or use Turn.";
  else if (mirror.movable) how = "Drag the mirror to a new spot.";
  return { title: "Mirror selected", text: how, piece: true };
}

function chipPlacementClear(chip, shapes, metrics, avoidPoint) {
  const rect = {
    x: parseFloat(chip.style.left) || 0,
    y: parseFloat(chip.style.top) || 0,
    w: chip.offsetWidth,
    h: chip.offsetHeight,
  };
  if (wrapRectHitsShapes(rect, shapes, metrics, 10)) return false;
  if (!avoidPoint) return true;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return Math.hypot(cx - avoidPoint.x, cy - avoidPoint.y) >= Math.max(56, Math.min(rect.w, rect.h) + 18);
}

function dockOverlay(text) {
  ui.selectChip.hidden = true;
  ui.placeChip.hidden = true;
  ui.overlayDock.hidden = false;
  ui.overlayDock.textContent = text;
}

function clearDock() {
  ui.overlayDock.hidden = true;
  ui.overlayDock.textContent = "";
}

function layoutOverlays() {
  if (!ui.selectChip || !ui.canvasWrap) return;
  const metrics = wrapMetrics();
  if (!metrics.width || !metrics.height) return;
  const level = currentLevel();
  const shapes = occupiedShapes(level);
  const focus = selectedFocus();
  const copy = overlayCopy(focus);

  if (state.placing) {
    ui.selectHalo.hidden = true;
    ui.selectChip.hidden = true;
    ui.placeChip.hidden = false;
    placeOverlayChip(ui.placeChip, shapes, metrics, null);
    if (!chipPlacementClear(ui.placeChip, shapes, metrics, null)) {
      dockOverlay("Tap an empty spot to place the mirror.");
    } else {
      clearDock();
    }
    return;
  }

  ui.placeChip.hidden = true;

  if (!focus || !copy) {
    ui.selectHalo.hidden = true;
    ui.selectChip.hidden = true;
    clearDock();
    return;
  }

  const center = toWrapPoint(focus.x, focus.y, metrics);
  const haloSize = Math.max(36, focus.radius * 2 * metrics.scaleX);
  ui.selectHalo.hidden = false;
  ui.selectHalo.classList.toggle("is-piece", copy.piece);
  ui.selectHalo.style.width = `${haloSize}px`;
  ui.selectHalo.style.height = `${haloSize}px`;
  ui.selectHalo.style.left = `${center.x}px`;
  ui.selectHalo.style.top = `${center.y}px`;

  ui.selectChipTitle.textContent = copy.title;
  ui.selectChipText.textContent = copy.text;
  ui.selectChip.hidden = false;
  placeOverlayChip(ui.selectChip, shapes, metrics, center);
  if (!chipPlacementClear(ui.selectChip, shapes, metrics, center)) {
    dockOverlay(`${copy.title}. ${copy.text}`);
  } else {
    clearDock();
  }
}

canvas.addEventListener("pointerdown", (event) => {
  canvas.setPointerCapture(event.pointerId);
  const point = canvasPoint(event);
  const level = currentLevel();

  if (state.placing && state.inventoryLeft > 0) {
    const spot = clampToBoard(point.x, point.y);
    state.mirrors.push({
      x: spot.x,
      y: spot.y,
      angle: 45,
      length: level.trayLength || 96,
      movable: true,
      rotatable: true,
      fromTray: true,
    });
    state.inventoryLeft -= 1;
    selectMirror(state.mirrors.length - 1);
    state.placing = state.inventoryLeft > 0;
    canvas.classList.add("is-dragging");
    afterChange();
    return;
  }

  const activeLens = state.selectedLens >= 0 ? state.lenses[state.selectedLens] : null;
  if (state.laser.aimable && dist(point, aimHandle()) <= 18) {
    selectLaser();
    state.drag = { type: "aim" };
  } else if (activeLens && activeLens.rotatable && dist(point, rotateHandle(activeLens)) <= 16) {
    selectLens(state.selectedLens);
    state.drag = { type: "rotate-lens", index: state.selectedLens };
  } else {
    const mirrorIndex = hitMirror(point);
    const lensIndex = mirrorIndex >= 0 ? -1 : hitPiece(point, state.lenses, 18);
    if (lensIndex >= 0) {
      selectLens(lensIndex);
      state.drag = state.lenses[lensIndex].movable ? { type: "move-lens", index: lensIndex } : { type: "select", index: lensIndex };
    } else if (mirrorIndex >= 0) {
      selectMirror(mirrorIndex);
      const mirror = state.mirrors[mirrorIndex];
      if (mirror.rotatable && dist(point, rotateHandle(mirror)) <= 16) state.drag = { type: "rotate", index: mirrorIndex };
      else if (mirror.movable) state.drag = { type: "move-mirror", index: mirrorIndex };
      else state.drag = { type: "select", index: mirrorIndex };
    } else if (dist(point, state.laser) <= 22 && (state.laser.movable || state.laser.aimable)) {
      selectLaser();
      state.drag = { type: state.laser.movable ? "move-laser" : "aim" };
    }
  }

  canvas.classList.toggle("is-dragging", Boolean(state.drag));
  syncControls();
  draw();
});

canvas.addEventListener("pointermove", (event) => {
  if (!state.drag) return;
  const point = canvasPoint(event);
  if (state.drag.type === "aim") {
    state.laser.angle = angleOf(point.x - state.laser.x, point.y - state.laser.y);
  } else if (state.drag.type === "move-laser") {
    const spot = clampToBoard(point.x, point.y);
    state.laser.x = spot.x;
    state.laser.y = spot.y;
  } else if (state.drag.type === "move-mirror") {
    const spot = clampToBoard(point.x, point.y);
    state.mirrors[state.drag.index].x = spot.x;
    state.mirrors[state.drag.index].y = spot.y;
  } else if (state.drag.type === "move-lens") {
    const spot = clampToBoard(point.x, point.y);
    state.lenses[state.drag.index].x = spot.x;
    state.lenses[state.drag.index].y = spot.y;
  } else if (state.drag.type === "rotate-lens") {
    const lens = state.lenses[state.drag.index];
    lens.angle = angleOf(point.x - lens.x, point.y - lens.y);
  } else if (state.drag.type === "rotate") {
    const mirror = state.mirrors[state.drag.index];
    mirror.angle = angleOf(point.x - mirror.x, point.y - mirror.y);
  }
  evaluate();
  syncControls();
  draw();
});

function endDrag() {
  if (!state.drag) return;
  state.drag = null;
  canvas.classList.remove("is-dragging");
  saveProgress();
}

canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

canvas.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    if (!state.selectedLaser && selectedMirror()) setMirrorAngle((selectedMirror().angle || 0) - 3);
    else setAim(state.laser.angle - 3);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    if (!state.selectedLaser && selectedMirror()) setMirrorAngle((selectedMirror().angle || 0) + 3);
    else setAim(state.laser.angle + 3);
  }
});

ui.aimSlider.addEventListener("input", () => setAim(Number(ui.aimSlider.value)));
ui.aimLeftBtn.addEventListener("click", () => setAim(state.laser.angle - 2));
ui.aimRightBtn.addEventListener("click", () => setAim(state.laser.angle + 2));
ui.rotateSlider.addEventListener("input", () => setMirrorAngle(Number(ui.rotateSlider.value)));
ui.rotateLeftBtn.addEventListener("click", () => {
  if (selectedMirror()) setMirrorAngle(selectedMirror().angle - 2);
});
ui.rotateRightBtn.addEventListener("click", () => {
  if (selectedMirror()) setMirrorAngle(selectedMirror().angle + 2);
});
ui.returnMirrorBtn.addEventListener("click", () => {
  const mirror = selectedMirror();
  if (!mirror || !mirror.fromTray) return;
  state.mirrors.splice(state.selected, 1);
  state.inventoryLeft += 1;
  selectFirst();
  afterChange();
});
ui.resetBtn.addEventListener("click", () => {
  delete state.setups[String(currentLevel().id)];
  freshState(currentLevel());
  afterChange();
});
ui.hintBtn.addEventListener("click", () => {
  state.hintShown = true;
  syncControls();
});
ui.nextBtn.addEventListener("click", () => {
  if (state.levelIndex >= levels.length - 1) loadLevel(0, true);
  else loadLevel(state.levelIndex + 1, true);
});
ui.levelsBtn.addEventListener("click", () => {
  renderLevelGrid();
  ui.levelDialog.showModal();
});

window.addEventListener("resize", () => layoutOverlays());
if (window.ResizeObserver) {
  new ResizeObserver(() => layoutOverlays()).observe(ui.canvasWrap);
}

loadProgress();
loadLevel(state.levelIndex, true);
