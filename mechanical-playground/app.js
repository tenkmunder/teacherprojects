const LEVER_LENGTH = 2;
const BENCH_LENGTH = 3;
const MIN_ARM = 0.15;
const SNAP = 0.05;
const LIFT_ANGLE = (14 * Math.PI) / 180;
const LOADS = [
  { n: 10, name: "Light", detail: "10 N crate" },
  { n: 25, name: "Medium", detail: "25 N crate" },
  { n: 50, name: "Heavy", detail: "50 N crate" },
  { n: 100, name: "Very heavy", detail: "100 N crate" },
];
const CLASSES = [
  { n: 1, name: "Class 1", detail: "Fulcrum in the middle" },
  { n: 2, name: "Class 2", detail: "Load in the middle" },
  { n: 3, name: "Class 3", detail: "Effort in the middle" },
];
const CLASS_STARTS = {
  1: { fulcrum: 0.6, loadPos: 0.2, effortPos: 1.8 },
  2: { fulcrum: 0.2, loadPos: 0.7, effortPos: 1.8 },
  3: { fulcrum: 0.2, effortPos: 0.7, loadPos: 1.8 },
};

const DEFAULTS = {
  leverLeft: 0.5,
  fulcrum: 0.6,
  loadPos: 0.2,
  effortPos: 1.8,
  loadN: 50,
  lockedClass: 0,
  lockLoad: false,
  workSide: -1,
};

const SCALE = 280;
const canvas = document.getElementById("leverCanvas");
const ctx = canvas.getContext("2d");
const readout = document.getElementById("readout");
const stageMath = document.getElementById("stageMath");
const equationText = document.getElementById("equationText");
const noticeText = document.getElementById("noticeText");
const stageHint = document.getElementById("stageHint");
const loadChoices = document.getElementById("loadChoices");
const classChoices = document.getElementById("classChoices");
const classHelp = document.getElementById("classHelp");
const leverLoadHelp = document.getElementById("leverLoadHelp");
const fulcrumSlider = document.getElementById("fulcrumSlider");
const loadSlider = document.getElementById("loadSlider");
const effortSlider = document.getElementById("effortSlider");
const fulcrumValue = document.getElementById("fulcrumValue");
const loadPosValue = document.getElementById("loadPosValue");
const effortPosValue = document.getElementById("effortPosValue");
const pushBtn = document.getElementById("pushBtn");
const resetBtn = document.getElementById("resetBtn");
const leverSelectName = document.getElementById("leverSelectName");
const leverSelectHow = document.getElementById("leverSelectHow");

const LEVER_SELECT = {
  lever: ["Lever plank selected", "Drag to slide it, or press Left / Right"],
  fulcrum: ["Fulcrum selected", "Drag along the plank, or press Left / Right"],
  load: ["Load selected", "Drag along the plank, or press Left / Right"],
  effort: ["Effort handle selected", "Drag along the plank, or press Left / Right"],
};

const state = {
  ...DEFAULTS,
  tilt: 0,
  dragging: null,
  selected: "fulcrum",
  anim: null,
  handles: {},
  jobStart: null,
};

function snap(value) {
  return Math.round(value / SNAP) * SNAP;
}

function roundPos(value) {
  return Math.round(value * 100) / 100;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatM(value) {
  return `${value.toFixed(2)} m`;
}

function formatN(value) {
  return `${value.toFixed(2)} N`;
}

function formatTorque(value) {
  return `${value.toFixed(2)} N·m`;
}

function formatMA(value) {
  return value.toFixed(2);
}

function loadArm() {
  return roundPos(Math.abs(state.fulcrum - state.loadPos));
}

function effortArm() {
  return roundPos(Math.abs(state.effortPos - state.fulcrum));
}

function leverClass() {
  const loadOffset = state.loadPos - state.fulcrum;
  const effortOffset = state.effortPos - state.fulcrum;
  if (loadOffset === 0 || effortOffset === 0) return 0;
  if (Math.sign(loadOffset) !== Math.sign(effortOffset)) return 1;
  if (Math.abs(loadOffset) < Math.abs(effortOffset)) return 2;
  if (Math.abs(effortOffset) < Math.abs(loadOffset)) return 3;
  return 0;
}

function effortForce() {
  return (state.loadN * loadArm()) / effortArm();
}

function mechanicalAdvantage() {
  return effortArm() / loadArm();
}

function effortTravel() {
  return effortArm() * LIFT_ANGLE;
}

function loadTravel() {
  return loadArm() * LIFT_ANGLE;
}

function liftSign() {
  return state.loadPos < state.fulcrum ? 1 : -1;
}

function effortGoesDown() {
  return leverClass() === 1;
}

function placeOnSide(pos, side) {
  if (side < 0) return roundPos(clamp(snap(pos), 0.1, state.fulcrum - MIN_ARM));
  return roundPos(clamp(snap(pos), state.fulcrum + MIN_ARM, LEVER_LENGTH - 0.1));
}

function separateFrom(pos, other) {
  if (Math.abs(pos - other) >= MIN_ARM) return pos;
  const dir = pos <= other ? -1 : 1;
  const next = roundPos(other + dir * MIN_ARM);
  if (next >= 0.1 && next <= LEVER_LENGTH - 0.1) return next;
  return roundPos(other - dir * MIN_ARM);
}

function keepLockedClass() {
  if (!state.lockedClass) return;
  const side = state.workSide || (state.loadPos < state.fulcrum ? -1 : 1);
  state.workSide = side;
  state.fulcrum = roundPos(clamp(snap(state.fulcrum), 0.1 + MIN_ARM, LEVER_LENGTH - 0.1 - MIN_ARM));

  if (state.lockedClass === 1) {
    state.loadPos = placeOnSide(state.loadPos, side);
    state.effortPos = placeOnSide(state.effortPos, -side);
    return;
  }

  state.loadPos = placeOnSide(state.loadPos, side);
  state.effortPos = placeOnSide(state.effortPos, side);
  const loadDist = Math.abs(state.loadPos - state.fulcrum);
  const effortDist = Math.abs(state.effortPos - state.fulcrum);

  if (state.lockedClass === 2 && loadDist >= effortDist) {
    const closer = roundPos(effortDist - MIN_ARM);
    if (closer >= MIN_ARM) {
      state.loadPos = side < 0 ? roundPos(state.fulcrum - closer) : roundPos(state.fulcrum + closer);
    } else {
      state.effortPos = side < 0
        ? roundPos(Math.max(0.1, state.loadPos - MIN_ARM))
        : roundPos(Math.min(LEVER_LENGTH - 0.1, state.loadPos + MIN_ARM));
    }
  }

  if (state.lockedClass === 3 && effortDist >= loadDist) {
    const closer = roundPos(loadDist - MIN_ARM);
    if (closer >= MIN_ARM) {
      state.effortPos = side < 0 ? roundPos(state.fulcrum - closer) : roundPos(state.fulcrum + closer);
    } else {
      state.loadPos = side < 0
        ? roundPos(Math.max(0.1, state.effortPos - MIN_ARM))
        : roundPos(Math.min(LEVER_LENGTH - 0.1, state.effortPos + MIN_ARM));
    }
  }
}

function constrainPositions() {
  state.leverLeft = roundPos(clamp(snap(state.leverLeft), 0.1, BENCH_LENGTH - LEVER_LENGTH - 0.1));
  state.fulcrum = roundPos(clamp(snap(state.fulcrum), 0.1 + MIN_ARM, LEVER_LENGTH - 0.1 - MIN_ARM));
  state.loadPos = roundPos(clamp(snap(state.loadPos), 0.1, LEVER_LENGTH - 0.1));
  state.effortPos = roundPos(clamp(snap(state.effortPos), 0.1, LEVER_LENGTH - 0.1));

  if (Math.abs(state.loadPos - state.fulcrum) < MIN_ARM) {
    state.loadPos = state.loadPos < state.fulcrum
      ? roundPos(state.fulcrum - MIN_ARM)
      : roundPos(state.fulcrum + MIN_ARM);
  }
  if (Math.abs(state.effortPos - state.fulcrum) < MIN_ARM) {
    state.effortPos = state.effortPos < state.fulcrum
      ? roundPos(state.fulcrum - MIN_ARM)
      : roundPos(state.fulcrum + MIN_ARM);
  }
  state.loadPos = separateFrom(state.loadPos, state.effortPos);
  if (Math.abs(state.loadPos - state.fulcrum) < MIN_ARM) {
    state.loadPos = state.loadPos < state.fulcrum
      ? roundPos(state.fulcrum - MIN_ARM)
      : roundPos(state.fulcrum + MIN_ARM);
  }
  keepLockedClass();
}

function leverPoint(along, height) {
  const d = along - state.fulcrum;
  return {
    x: state.leverLeft + state.fulcrum + d * Math.cos(state.tilt),
    y: 0.18 + height - d * Math.sin(state.tilt),
    z: 0,
  };
}

const LEVER_PLAY_HEIGHT = 520;

function project(point) {
  const originX = canvas.width * 0.5;
  const originY = LEVER_PLAY_HEIGHT * 0.78;
  return {
    x: originX + (point.x - BENCH_LENGTH / 2) * SCALE + point.z * 58,
    y: originY - point.y * SCALE - point.z * 38,
  };
}

function unprojectAlongLever(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = ((clientX - rect.left) / rect.width) * canvas.width;
  const left = project(leverPoint(0, 0.06));
  const right = project(leverPoint(LEVER_LENGTH, 0.06));
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = clamp(((px - left.x) * dx + (((clientY - rect.top) / rect.height) * canvas.height - left.y) * dy) / lengthSq, 0, 1);
  return t * LEVER_LENGTH;
}

function pointerOnCanvas(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function hitTest(pointer) {
  const order = ["effort", "load", "fulcrum"];
  for (const name of order) {
    const handle = state.handles[name];
    if (handle && distance(pointer, handle) <= 28) return name;
  }
  const left = project(leverPoint(0, 0.06));
  const right = project(leverPoint(LEVER_LENGTH, 0.06));
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = clamp(((pointer.x - left.x) * dx + (pointer.y - left.y) * dy) / lengthSq, 0, 1);
  const closest = { x: left.x + dx * t, y: left.y + dy * t };
  if (distance(pointer, closest) <= 26) return "lever";
  return null;
}

function drawFace(points, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function boxCorners(x, y, z, w, h, d) {
  return {
    a: project({ x, y, z }),
    b: project({ x: x + w, y, z }),
    c: project({ x: x + w, y, z: z + d }),
    d: project({ x, y, z: z + d }),
    e: project({ x, y: y + h, z }),
    f: project({ x: x + w, y: y + h, z }),
    g: project({ x: x + w, y: y + h, z: z + d }),
    h: project({ x, y: y + h, z: z + d }),
  };
}

function drawBench() {
  const top = boxCorners(0.05, 0, -0.42, BENCH_LENGTH - 0.1, 0.08, 0.84);
  drawFace([top.h, top.g, top.c, top.d], "#c5d3de");
  drawFace([top.d, top.c, top.b, top.a], "#b7c6d2");
  drawFace([top.e, top.f, top.g, top.h], "#e7eef3", "#c3d0da");

  ctx.fillStyle = "#6b7c8a";
  ctx.font = "600 16px Segoe UI, sans-serif";
  ctx.fillText("Bench", project({ x: 0.12, y: 0.02, z: 0.46 }).x, project({ x: 0.12, y: 0.02, z: 0.46 }).y);
}

function drawFulcrum() {
  const baseX = state.leverLeft + state.fulcrum;
  const tip = project({ x: baseX, y: 0.18, z: 0 });
  const left = project({ x: baseX - 0.12, y: 0.08, z: 0.16 });
  const right = project({ x: baseX + 0.12, y: 0.08, z: 0.16 });
  const backL = project({ x: baseX - 0.1, y: 0.08, z: -0.14 });
  const backR = project({ x: baseX + 0.1, y: 0.08, z: -0.14 });
  drawFace([backL, backR, tip], "#7d8b98");
  drawFace([left, right, tip], "#5d6d7e", "#3e4c59");
  drawFace([left, backL, tip], "#4e5c68");
  state.handles.fulcrum = tip;
}

function drawLever() {
  const halfZ = 0.1;
  const thick = 0.07;
  const ends = [0, LEVER_LENGTH];
  const topFront = [];
  const topBack = [];
  const botFront = [];
  const botBack = [];

  for (const along of ends) {
    const d = along - state.fulcrum;
    const cx = state.leverLeft + state.fulcrum + d * Math.cos(state.tilt);
    const cy = 0.18 - d * Math.sin(state.tilt);
    const upX = Math.sin(state.tilt);
    const upY = Math.cos(state.tilt);
    topFront.push(project({ x: cx + upX * thick, y: cy + upY * thick, z: halfZ }));
    topBack.push(project({ x: cx + upX * thick, y: cy + upY * thick, z: -halfZ }));
    botFront.push(project({ x: cx, y: cy, z: halfZ }));
    botBack.push(project({ x: cx, y: cy, z: -halfZ }));
  }

  drawFace([topBack[0], topBack[1], botBack[1], botBack[0]], "#a9844f");
  drawFace([botFront[0], botFront[1], botBack[1], botBack[0]], "#8d6b3d");
  drawFace([topFront[0], topFront[1], botFront[1], botFront[0]], "#c4a574", "#8a6a32");
  drawFace([topFront[0], topFront[1], topBack[1], topBack[0]], "#e0c392", "#b08958");

  ctx.strokeStyle = "rgba(90, 64, 32, 0.45)";
  ctx.lineWidth = 1;
  for (let mark = 0; mark <= LEVER_LENGTH + 0.001; mark += 0.25) {
    const d = mark - state.fulcrum;
    const cx = state.leverLeft + state.fulcrum + d * Math.cos(state.tilt);
    const cy = 0.18 + thick - d * Math.sin(state.tilt);
    const a = project({ x: cx, y: cy, z: -0.07 });
    const b = project({ x: cx, y: cy, z: 0.07 });
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawCrate() {
  const size = 0.12 + state.loadN / 500;
  const height = 0.12 + state.loadN / 700;
  const d = state.loadPos - state.fulcrum;
  const cx = state.leverLeft + state.fulcrum + d * Math.cos(state.tilt);
  const cy = 0.25 - d * Math.sin(state.tilt);
  const upX = Math.sin(state.tilt);
  const upY = Math.cos(state.tilt);
  const alongX = Math.cos(state.tilt);
  const alongY = -Math.sin(state.tilt);

  function corner(along, up, z) {
    return project({
      x: cx + alongX * along + upX * up,
      y: cy + alongY * along + upY * up,
      z,
    });
  }

  const fl = corner(-size / 2, 0, size / 2);
  const fr = corner(size / 2, 0, size / 2);
  const bl = corner(-size / 2, 0, -size / 2);
  const br = corner(size / 2, 0, -size / 2);
  const flt = corner(-size / 2, height, size / 2);
  const frt = corner(size / 2, height, size / 2);
  const blt = corner(-size / 2, height, -size / 2);
  const brt = corner(size / 2, height, -size / 2);

  drawFace([blt, brt, br, bl], "#a34b1d");
  drawFace([fl, fr, frt, flt], "#c45c26", "#8d3d16");
  drawFace([fr, br, brt, frt], "#a85120");
  drawFace([flt, frt, brt, blt], "#e08a4f", "#a34b1d");

  const label = project({
    x: cx + upX * (height + 0.08),
    y: cy + upY * (height + 0.08),
    z: 0,
  });
  ctx.fillStyle = "#8d3d16";
  ctx.font = "700 16px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${state.loadN} N`, label.x, label.y - 6);
  ctx.textAlign = "left";
  state.handles.load = corner(0, height * 0.55, 0);
}

function drawEffort() {
  const d = state.effortPos - state.fulcrum;
  const cx = state.leverLeft + state.fulcrum + d * Math.cos(state.tilt);
  const cy = 0.25 - d * Math.sin(state.tilt);
  const upX = Math.sin(state.tilt);
  const upY = Math.cos(state.tilt);
  const pushDown = effortGoesDown();
  const base = project({ x: cx + upX * 0.02, y: cy + upY * 0.02, z: 0 });
  const tip = pushDown
    ? project({ x: cx + upX * 0.28, y: cy + upY * 0.28, z: 0 })
    : project({ x: cx - upX * 0.22, y: cy - upY * 0.22, z: 0 });
  ctx.strokeStyle = "#1f6feb";
  ctx.fillStyle = "#1f6feb";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(base.x, base.y);
  ctx.stroke();
  const angle = Math.atan2(base.y - tip.y, base.x - tip.x);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x - 12 * Math.cos(angle - 0.4), base.y - 12 * Math.sin(angle - 0.4));
  ctx.lineTo(base.x - 12 * Math.cos(angle + 0.4), base.y - 12 * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#1f6feb";
  ctx.font = "700 16px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(pushDown ? "Push" : "Lift", tip.x, tip.y + (pushDown ? -16 : 24));
  ctx.textAlign = "left";
  state.handles.effort = tip;
}

function drawArms() {
  const y = 0.01;
  const loadA = project({ x: state.leverLeft + state.loadPos, y, z: 0.22 });
  const fulc = project({ x: state.leverLeft + state.fulcrum, y, z: 0.22 });
  const effortA = project({ x: state.leverLeft + state.effortPos, y, z: 0.22 });

  function bracket(a, b, color, text, labelDrop) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 8);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(b.x, b.y - 8);
    ctx.stroke();
    ctx.font = "700 16px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, (a.x + b.x) / 2, a.y + labelDrop);
    ctx.textAlign = "left";
  }

  const sameSide = Math.sign(state.loadPos - state.fulcrum) === Math.sign(state.effortPos - state.fulcrum);
  const shortLoad = loadArm() < 0.45;
  const shortEffort = effortArm() < 0.45;
  bracket(loadA, fulc, "#c45c26", `Load arm ${formatM(loadArm())}`, shortLoad ? 40 : 22);
  bracket(fulc, effortA, "#1f6feb", `Effort arm ${formatM(effortArm())}`, sameSide || shortEffort ? 58 : 22);
}

function drawTravel() {
  if (Math.abs(state.tilt) < 0.01) return;
  const loadNow = project(leverPoint(state.loadPos, 0.08));
  const effortNow = project(leverPoint(state.effortPos, 0.08));
  const saved = state.tilt;
  state.tilt = 0;
  const loadStart = project(leverPoint(state.loadPos, 0.08));
  const effortStart = project(leverPoint(state.effortPos, 0.08));
  state.tilt = saved;

  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#c45c26";
  ctx.beginPath();
  ctx.moveTo(loadStart.x, loadStart.y);
  ctx.lineTo(loadNow.x, loadNow.y);
  ctx.stroke();
  ctx.strokeStyle = "#1f6feb";
  ctx.beginPath();
  ctx.moveTo(effortStart.x, effortStart.y);
  ctx.lineTo(effortNow.x, effortNow.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawLabels() {
  ctx.fillStyle = "#3e4c59";
  ctx.font = "700 16px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  const fulc = state.handles.fulcrum;
  if (fulc) ctx.fillText("Fulcrum", fulc.x, fulc.y + 48);
  const klass = leverClass();
  if (klass) ctx.fillText(`Class ${klass} lever`, canvas.width / 2, 58);
  ctx.textAlign = "left";
}

function drawCornerMarks(x, y, size) {
  const arm = 10;
  ctx.beginPath();
  ctx.moveTo(x - size, y - size + arm);
  ctx.lineTo(x - size, y - size);
  ctx.lineTo(x - size + arm, y - size);
  ctx.moveTo(x + size - arm, y - size);
  ctx.lineTo(x + size, y - size);
  ctx.lineTo(x + size, y - size + arm);
  ctx.moveTo(x + size, y + size - arm);
  ctx.lineTo(x + size, y + size);
  ctx.lineTo(x + size - arm, y + size);
  ctx.moveTo(x - size + arm, y + size);
  ctx.lineTo(x - size, y + size);
  ctx.lineTo(x - size, y + size - arm);
  ctx.stroke();
}

function drawSelection() {
  ctx.save();
  ctx.strokeStyle = "#1f6feb";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  if (state.selected === "lever") {
    const left = project(leverPoint(0, 0.1));
    const right = project(leverPoint(LEVER_LENGTH, 0.1));
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y - 22);
    ctx.lineTo(right.x, right.y - 22);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (state.handles[state.selected]) {
    const handle = state.handles[state.selected];
    drawCornerMarks(handle.x, handle.y, 28);
  }
  ctx.restore();
}

function updateLeverOverlay() {
  const copy = LEVER_SELECT[state.selected] || LEVER_SELECT.fulcrum;
  leverSelectName.textContent = copy[0];
  leverSelectHow.textContent = copy[1];
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, "#eaf3f8");
  sky.addColorStop(1, "#d5e3ee");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#e7eef3";
  ctx.fillRect(0, LEVER_PLAY_HEIGHT, canvas.width, canvas.height - LEVER_PLAY_HEIGHT);

  drawBench();
  drawArms();
  drawFulcrum();
  drawLever();
  drawCrate();
  drawEffort();
  drawTravel();
  drawLabels();
  drawSelection();

  ctx.fillStyle = "#5b6b7c";
  ctx.font = "600 14px Segoe UI, sans-serif";
  ctx.fillText("2.00 m lever  ·  marks every 0.25 m", 24, 32);
}

function noticeForSetup() {
  const klass = leverClass();
  const ma = mechanicalAdvantage();
  if (klass === 2) {
    return `This is a class 2 lever: the load is between the fulcrum and the effort. The effort arm is longer, so the mechanical advantage is ${formatMA(ma)}. You lift with less force, and your hands travel farther than the load.`;
  }
  if (klass === 3) {
    return `This is a class 3 lever: the effort is between the fulcrum and the load. The effort arm is shorter, so the mechanical advantage is ${formatMA(ma)}. You lift with more force, and the load moves farther and faster than your hands.`;
  }
  if (ma > 1.05) {
    return `This is a class 1 lever. The effort arm is longer than the load arm, so the mechanical advantage is ${formatMA(ma)}. You push with less force than the load, but your hand travels farther and the load rises more slowly.`;
  }
  if (ma < 0.95) {
    return `This is a class 1 lever. The effort arm is shorter than the load arm, so the mechanical advantage is ${formatMA(ma)}. You push harder than the load, and the load moves farther and faster than your hand.`;
  }
  return "This is a class 1 lever. The arms are nearly equal, so the mechanical advantage is about 1. The effort force matches the load, and both ends travel about the same distance.";
}

function classHelpText() {
  if (state.lockedClass === 1) return "This job uses a class 1 lever. Keep the fulcrum between the load and the effort.";
  if (state.lockedClass === 2) return "This job uses a class 2 lever. Keep the load between the fulcrum and the effort.";
  if (state.lockedClass === 3) return "This job uses a class 3 lever. Keep the effort between the fulcrum and the load.";
  return "Class 1 has the fulcrum between the load and the effort. Class 2 has the load in the middle. Class 3 has the effort in the middle.";
}

function updatePanel() {
  constrainPositions();
  fulcrumSlider.value = String(Math.round(state.fulcrum * 100));
  loadSlider.value = String(Math.round(state.loadPos * 100));
  effortSlider.value = String(Math.round(state.effortPos * 100));

  fulcrumValue.textContent = formatM(state.fulcrum);
  loadPosValue.textContent = formatM(state.loadPos);
  effortPosValue.textContent = formatM(state.effortPos);

  const rows = [
    ["Lever class", `Class ${leverClass()}`],
    ["Load", formatN(state.loadN)],
    ["Effort force", formatN(effortForce())],
    ["Load arm", formatM(loadArm())],
    ["Effort arm", formatM(effortArm())],
    ["Mechanical advantage", formatMA(mechanicalAdvantage())],
    ["Effort travels", formatM(effortTravel())],
    ["Load travels", formatM(loadTravel())],
  ];
  readout.innerHTML = rows
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("");

  const torque = state.loadN * loadArm();
  equationText.textContent =
    `Effort force = (${formatN(state.loadN)} × ${formatM(loadArm())}) ÷ ${formatM(effortArm())} = ${formatN(effortForce())}. ` +
    `Both sides turn the lever with ${formatTorque(torque)}.`;

  stageMath.innerHTML = [
    ["Effort force", formatN(effortForce())],
    ["Mechanical advantage", formatMA(mechanicalAdvantage())],
    ["Effort travels", formatM(effortTravel())],
    ["Load travels", formatM(loadTravel())],
  ]
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("");

  noticeText.textContent = noticeForSetup();
  classHelp.textContent = classHelpText();
  leverLoadHelp.textContent = state.lockLoad
    ? "This job sets the load. Change the lever setup so the job can be finished."
    : "Choose how heavy the crate is. A heavier load needs more effort, or a longer effort arm.";
  if (!state.anim) pushBtn.textContent = effortGoesDown() ? "Push to lift" : "Lift the load";
  stageHint.textContent =
    state.selected === "lever"
      ? "Drag the plank to place the lever on the bench. The arms stay the same."
      : "Drag the plank to move the lever. Drag the fulcrum, load, or effort handle to change the setup.";
  updateLeverOverlay();
}

function render() {
  updatePanel();
  draw();
}

function stopAnimation() {
  state.anim = null;
  state.tilt = 0;
  pushBtn.disabled = false;
  pushBtn.textContent = effortGoesDown() ? "Push to lift" : "Lift the load";
}

function startPush() {
  if (state.anim) return;
  state.dragging = null;
  pushBtn.disabled = true;
  pushBtn.textContent = "Lifting…";
  state.anim = { start: performance.now(), duration: 1600 };
  requestAnimationFrame(stepPush);
}

function stepPush(now) {
  if (!state.anim) return;
  const t = clamp((now - state.anim.start) / state.anim.duration, 0, 1);
  const wave = t < 0.55 ? t / 0.55 : 1 - (t - 0.55) / 0.45;
  state.tilt = liftSign() * LIFT_ANGLE * wave;
  draw();
  if (t < 1) {
    requestAnimationFrame(stepPush);
  } else {
    stopAnimation();
    draw();
    if (window.workshopGame && window.workshopGame.onLeverAttempt) window.workshopGame.onLeverAttempt();
  }
}

function buildLoadChoices() {
  loadChoices.innerHTML = "";
  const loads = state.lockLoad ? [{ n: state.loadN, name: "Job load", detail: `${state.loadN} N` }] : LOADS;
  for (const load of loads) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice" + (load.n === state.loadN ? " is-active" : "");
    button.disabled = state.lockLoad;
    button.innerHTML = `<strong>${load.name}</strong><span>${load.detail}</span>`;
    button.addEventListener("click", () => {
      if (state.lockLoad) return;
      state.loadN = load.n;
      stopAnimation();
      buildLoadChoices();
      render();
    });
    loadChoices.appendChild(button);
  }
}

function applyClassStart(klass) {
  const start = CLASS_STARTS[klass];
  state.fulcrum = start.fulcrum;
  state.loadPos = start.loadPos;
  state.effortPos = start.effortPos;
  state.workSide = state.loadPos < state.fulcrum ? -1 : 1;
  state.selected = "fulcrum";
}

function buildClassChoices() {
  classChoices.innerHTML = "";
  for (const item of CLASSES) {
    const button = document.createElement("button");
    button.type = "button";
    const active = (state.lockedClass || leverClass()) === item.n;
    button.className = "choice" + (active ? " is-active" : "");
    button.disabled = Boolean(state.lockedClass) && state.lockedClass !== item.n;
    button.innerHTML = `<strong>${item.name}</strong><span>${item.detail}</span>`;
    button.addEventListener("click", () => {
      if (state.lockedClass) return;
      stopAnimation();
      applyClassStart(item.n);
      buildClassChoices();
      render();
    });
    classChoices.appendChild(button);
  }
}

function onPointerDown(event) {
  const pointer = pointerOnCanvas(event);
  const hit = hitTest(pointer);
  if (!hit) return;
  stopAnimation();
  state.dragging = hit;
  state.selected = hit;
  canvas.classList.add("is-dragging");
  canvas.setPointerCapture(event.pointerId);
  if (hit === "lever") {
    state.dragPointerX = pointer.x;
    state.dragStartLeft = state.leverLeft;
  }
  render();
}

function onPointerMove(event) {
  if (!state.dragging) return;
  const along = unprojectAlongLever(event.clientX, event.clientY);
  if (state.dragging === "fulcrum") state.fulcrum = along;
  if (state.dragging === "load") state.loadPos = along;
  if (state.dragging === "effort") state.effortPos = along;
  if (state.dragging === "lever") {
    const pointer = pointerOnCanvas(event);
    state.leverLeft = state.dragStartLeft + (pointer.x - state.dragPointerX) / SCALE;
  }
  if (!state.lockedClass) state.workSide = state.loadPos < state.fulcrum ? -1 : 1;
  render();
  buildClassChoices();
}

function onPointerUp(event) {
  if (!state.dragging) return;
  state.dragging = null;
  canvas.classList.remove("is-dragging");
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  render();
  buildClassChoices();
}

function selectFromSlider(name) {
  state.selected = name;
  render();
}

fulcrumSlider.addEventListener("pointerdown", () => selectFromSlider("fulcrum"));
loadSlider.addEventListener("pointerdown", () => selectFromSlider("load"));
effortSlider.addEventListener("pointerdown", () => selectFromSlider("effort"));
fulcrumSlider.addEventListener("focus", () => selectFromSlider("fulcrum"));
loadSlider.addEventListener("focus", () => selectFromSlider("load"));
effortSlider.addEventListener("focus", () => selectFromSlider("effort"));

fulcrumSlider.addEventListener("input", () => {
  stopAnimation();
  state.fulcrum = Number(fulcrumSlider.value) / 100;
  state.selected = "fulcrum";
  render();
  buildClassChoices();
});

loadSlider.addEventListener("input", () => {
  stopAnimation();
  state.loadPos = Number(loadSlider.value) / 100;
  state.selected = "load";
  if (!state.lockedClass) state.workSide = state.loadPos < state.fulcrum ? -1 : 1;
  render();
  buildClassChoices();
});

effortSlider.addEventListener("input", () => {
  stopAnimation();
  state.effortPos = Number(effortSlider.value) / 100;
  state.selected = "effort";
  render();
  buildClassChoices();
});

pushBtn.addEventListener("click", startPush);
resetBtn.addEventListener("click", () => {
  if (state.jobStart) {
    Object.assign(state, state.jobStart);
  } else {
    Object.assign(state, DEFAULTS);
  }
  state.selected = "fulcrum";
  stopAnimation();
  buildLoadChoices();
  buildClassChoices();
  render();
});

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", onPointerUp);

canvas.addEventListener("keydown", (event) => {
  const step = event.shiftKey ? 0.1 : 0.05;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    const dir = event.key === "ArrowRight" ? step : -step;
    stopAnimation();
    if (state.selected === "fulcrum") state.fulcrum += dir;
    if (state.selected === "load") state.loadPos += dir;
    if (state.selected === "effort") state.effortPos += dir;
    if (state.selected === "lever") state.leverLeft += dir;
    if (!state.lockedClass) state.workSide = state.loadPos < state.fulcrum ? -1 : 1;
    render();
    buildClassChoices();
    event.preventDefault();
  }
});

buildLoadChoices();
buildClassChoices();
render();

window.leverLab = {
  refresh() {
    buildLoadChoices();
    buildClassChoices();
    render();
  },
  applySetup(setup) {
    stopAnimation();
    state.leverLeft = setup.leverLeft ?? 0.5;
    state.fulcrum = setup.fulcrum;
    state.loadPos = setup.loadPos;
    state.effortPos = setup.effortPos;
    state.loadN = setup.loadN;
    state.lockedClass = setup.lockedClass || 0;
    state.lockLoad = Boolean(setup.lockLoad);
    state.workSide = setup.loadPos < setup.fulcrum ? -1 : 1;
    state.jobStart = {
      leverLeft: state.leverLeft,
      fulcrum: state.fulcrum,
      loadPos: state.loadPos,
      effortPos: state.effortPos,
      loadN: state.loadN,
      lockedClass: state.lockedClass,
      lockLoad: state.lockLoad,
      workSide: state.workSide,
    };
    state.selected = "fulcrum";
    buildLoadChoices();
    buildClassChoices();
    render();
  },
  clearJob() {
    state.lockedClass = 0;
    state.lockLoad = false;
    state.jobStart = null;
    buildLoadChoices();
    buildClassChoices();
    render();
  },
  getState() {
    return {
      leverLeft: state.leverLeft,
      fulcrum: state.fulcrum,
      loadPos: state.loadPos,
      effortPos: state.effortPos,
      loadN: state.loadN,
      leverClass: leverClass(),
      loadArm: loadArm(),
      effortArm: effortArm(),
      effortForce: effortForce(),
      mechanicalAdvantage: mechanicalAdvantage(),
      effortTravel: effortTravel(),
      loadTravel: loadTravel(),
    };
  },
};
