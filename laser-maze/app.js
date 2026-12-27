const canvas = document.getElementById("mazeCanvas");
const ctx = canvas.getContext("2d");
const levels = window.LASER_LEVELS;
const STORAGE_KEY = "laser-maze-progress-v3";

const ui = {
  progressLabel: document.getElementById("progressLabel"),
  levelBand: document.getElementById("levelBand"),
  levelTitle: document.getElementById("levelTitle"),
  stageHint: document.getElementById("stageHint"),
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
  inventoryLeft: 0,
  selected: -1,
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

function freshState(level) {
  state.laser = clone(level.laser);
  state.mirrors = clone(level.mirrors);
  state.inventoryLeft = level.inventory || 0;
  state.selected = state.mirrors.length ? 0 : -1;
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
    state.inventoryLeft = Number.isFinite(saved.inventoryLeft) ? saved.inventoryLeft : level.inventory || 0;
    state.selected = state.mirrors.length ? 0 : -1;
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
  for (let i = state.mirrors.length - 1; i >= 0; i -= 1) {
    const mirror = state.mirrors[i];
    const segment = LaserPhysics.mirrorSegment(mirror);
    const vx = segment.x2 - segment.x1;
    const vy = segment.y2 - segment.y1;
    const length = Math.hypot(vx, vy) || 1;
    const t = Math.max(0, Math.min(1, ((point.x - segment.x1) * vx + (point.y - segment.y1) * vy) / (length * length)));
    const px = segment.x1 + vx * t;
    const py = segment.y1 + vy * t;
    if (Math.hypot(point.x - px, point.y - py) <= 16) return i;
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
  return state.selected >= 0 ? state.mirrors[state.selected] : null;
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
  const trace = LaserPhysics.traceBeam(level, { laser: state.laser, mirrors: state.mirrors });
  state.trace = trace;
  if (trace.hitTarget) {
    markComplete();
    ui.statusText.textContent = "The beam reached the target. This level is complete.";
    ui.winBanner.hidden = false;
    ui.winBanner.classList.remove("hidden");
    ui.winText.textContent = level.id === levels.length ? "Target hit. You finished the maze." : "Target hit. Level complete.";
    ui.nextBtn.textContent = level.id === levels.length ? "Back to level 1" : "Next level";
  } else {
    state.won = false;
    ui.statusText.textContent = "The beam has not reached the target yet.";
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

  const mirror = selectedMirror();
  const canRotate = Boolean(mirror && mirror.rotatable);
  ui.rotateSlider.disabled = !canRotate;
  ui.rotateLeftBtn.disabled = !canRotate;
  ui.rotateRightBtn.disabled = !canRotate;
  ui.rotateSlider.value = String(mirror ? Math.round(mirror.angle) % 180 : 0);
  ui.rotateValue.textContent = `${mirror ? Math.round(mirror.angle) % 180 : 0}°`;
  ui.mirrorHelp.textContent = state.mirrors.length
    ? "Select a mirror, then drag its blue handle or use Rotate."
    : level.inventory
      ? "Place a mirror from the tray, then rotate it."
      : "This level has no mirrors.";

  ui.mirrorTray.hidden = !level.inventory;
  ui.mirrorTray.innerHTML = "";
  for (let i = 0; i < state.inventoryLeft; i += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tray-item" + (state.placing ? " is-active" : "");
    button.textContent = "Mirror";
    button.addEventListener("click", () => {
      state.placing = !state.placing;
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

function drawBeam(points) {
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
  ctx.lineWidth = 10;
  strokePath();
  ctx.strokeStyle = "#ff4d6d";
  ctx.lineWidth = 3;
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

  drawBeam((state.trace && state.trace.points) || []);

  state.mirrors.forEach((mirror, index) => {
    const segment = LaserPhysics.mirrorSegment(mirror);
    ctx.strokeStyle = index === state.selected ? "#9fd0ff" : "#e6eef6";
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
  ctx.fillStyle = "#d9e2ec";
  ctx.fillRect(-16, -10, 28, 20);
  ctx.fillStyle = "#ff4d6d";
  ctx.fillRect(10, -4, 12, 8);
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

  if (state.placing) {
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.font = "600 16px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Click the board to place the mirror.", 28, 36);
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
      length: 96,
      movable: true,
      rotatable: true,
      fromTray: true,
    });
    state.inventoryLeft -= 1;
    state.selected = state.mirrors.length - 1;
    state.placing = state.inventoryLeft > 0;
    canvas.classList.add("is-dragging");
    afterChange();
    return;
  }

  if (state.laser.aimable && dist(point, aimHandle()) <= 18) {
    state.drag = { type: "aim" };
  } else {
    const mirrorIndex = hitMirror(point);
    if (mirrorIndex >= 0) {
      state.selected = mirrorIndex;
      const mirror = state.mirrors[mirrorIndex];
      if (mirror.rotatable && dist(point, rotateHandle(mirror)) <= 16) state.drag = { type: "rotate", index: mirrorIndex };
      else if (mirror.movable) state.drag = { type: "move-mirror", index: mirrorIndex };
      else state.drag = { type: "select", index: mirrorIndex };
    } else if (dist(point, state.laser) <= 22 && (state.laser.movable || state.laser.aimable)) {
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
    if (selectedMirror()) setMirrorAngle((selectedMirror().angle || 0) - 3);
    else setAim(state.laser.angle - 3);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    if (selectedMirror()) setMirrorAngle((selectedMirror().angle || 0) + 3);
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
  state.selected = state.mirrors.length ? 0 : -1;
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

loadProgress();
loadLevel(state.levelIndex, true);
