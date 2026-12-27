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

const DEFAULTS = {
  leverLeft: 0.5,
  fulcrum: 0.6,
  loadPos: 0.2,
  effortPos: 1.8,
  loadN: 50,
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
const fulcrumSlider = document.getElementById("fulcrumSlider");
const loadSlider = document.getElementById("loadSlider");
const effortSlider = document.getElementById("effortSlider");
const fulcrumValue = document.getElementById("fulcrumValue");
const loadPosValue = document.getElementById("loadPosValue");
const effortPosValue = document.getElementById("effortPosValue");
const pushBtn = document.getElementById("pushBtn");
const resetBtn = document.getElementById("resetBtn");

const state = {
  ...DEFAULTS,
  tilt: 0,
  dragging: null,
  selected: "fulcrum",
  anim: null,
  handles: {},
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
  return roundPos(state.fulcrum - state.loadPos);
}

function effortArm() {
  return roundPos(state.effortPos - state.fulcrum);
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

function constrainPositions() {
  state.leverLeft = roundPos(clamp(snap(state.leverLeft), 0.1, BENCH_LENGTH - LEVER_LENGTH - 0.1));
  state.loadPos = roundPos(clamp(snap(state.loadPos), 0.1, LEVER_LENGTH - MIN_ARM * 2));
  state.effortPos = roundPos(clamp(snap(state.effortPos), state.loadPos + MIN_ARM * 2, LEVER_LENGTH - 0.1));
  state.fulcrum = roundPos(clamp(
    snap(state.fulcrum),
    state.loadPos + MIN_ARM,
    state.effortPos - MIN_ARM
  ));
  state.loadPos = roundPos(clamp(state.loadPos, 0.1, state.fulcrum - MIN_ARM));
  state.effortPos = roundPos(clamp(state.effortPos, state.fulcrum + MIN_ARM, LEVER_LENGTH - 0.1));
}

function leverPoint(along, height) {
  const d = along - state.fulcrum;
  return {
    x: state.leverLeft + state.fulcrum + d * Math.cos(state.tilt),
    y: 0.18 + height - d * Math.sin(state.tilt),
    z: 0,
  };
}

function project(point) {
  const originX = canvas.width * 0.5;
  const originY = canvas.height * 0.78;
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
  const base = project({ x: cx + upX * 0.02, y: cy + upY * 0.02, z: 0 });
  const tip = project({ x: cx + upX * 0.28, y: cy + upY * 0.28, z: 0 });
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
  ctx.fillText("Push", tip.x, tip.y - 16);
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

  const shortLoad = loadArm() < 0.45;
  const shortEffort = effortArm() < 0.45;
  bracket(loadA, fulc, "#c45c26", `Load arm ${formatM(loadArm())}`, shortLoad ? 40 : 22);
  bracket(fulc, effortA, "#1f6feb", `Effort arm ${formatM(effortArm())}`, shortEffort ? 40 : 22);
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
  if (fulc) ctx.fillText("Fulcrum", fulc.x - 78, fulc.y + 14);
  ctx.textAlign = "left";
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, "#eaf3f8");
  sky.addColorStop(1, "#d5e3ee");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawBench();
  drawArms();
  drawFulcrum();
  drawLever();
  drawCrate();
  drawEffort();
  drawTravel();
  drawLabels();

  ctx.fillStyle = "#5b6b7c";
  ctx.font = "600 14px Segoe UI, sans-serif";
  ctx.fillText("2.00 m lever  ·  marks every 0.25 m", 24, 32);
}

function noticeForSetup() {
  const ma = mechanicalAdvantage();
  if (ma > 1.05) {
    return `The effort arm is longer than the load arm, so the mechanical advantage is ${formatMA(ma)}. You push with less force than the load, but your hand travels farther and the load rises more slowly.`;
  }
  if (ma < 0.95) {
    return `The effort arm is shorter than the load arm, so the mechanical advantage is ${formatMA(ma)}. You push harder than the load, and the load moves farther and faster than your hand.`;
  }
  return "The arms are nearly equal, so the mechanical advantage is about 1. The effort force matches the load, and both ends travel about the same distance.";
}

function updatePanel() {
  constrainPositions();
  fulcrumSlider.min = String(Math.round((state.loadPos + MIN_ARM) * 100));
  fulcrumSlider.max = String(Math.round((state.effortPos - MIN_ARM) * 100));
  fulcrumSlider.value = String(Math.round(state.fulcrum * 100));
  loadSlider.min = "10";
  loadSlider.max = String(Math.round((state.fulcrum - MIN_ARM) * 100));
  loadSlider.value = String(Math.round(state.loadPos * 100));
  effortSlider.min = String(Math.round((state.fulcrum + MIN_ARM) * 100));
  effortSlider.max = "190";
  effortSlider.value = String(Math.round(state.effortPos * 100));

  fulcrumValue.textContent = formatM(state.fulcrum);
  loadPosValue.textContent = formatM(state.loadPos);
  effortPosValue.textContent = formatM(state.effortPos);

  const rows = [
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
  stageHint.textContent =
    state.selected === "lever"
      ? "Drag the plank to place the lever on the bench. The arms stay the same."
      : "Drag the plank to move the lever. Drag the fulcrum, load, or effort handle to change the setup.";
}

function render() {
  updatePanel();
  draw();
}

function stopAnimation() {
  state.anim = null;
  state.tilt = 0;
  pushBtn.disabled = false;
  pushBtn.textContent = "Push to lift";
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
  state.tilt = LIFT_ANGLE * wave;
  draw();
  if (t < 1) {
    requestAnimationFrame(stepPush);
  } else {
    stopAnimation();
    draw();
  }
}

function buildLoadChoices() {
  loadChoices.innerHTML = "";
  for (const load of LOADS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice" + (load.n === state.loadN ? " is-active" : "");
    button.innerHTML = `<strong>${load.name}</strong><span>${load.detail}</span>`;
    button.addEventListener("click", () => {
      state.loadN = load.n;
      stopAnimation();
      buildLoadChoices();
      render();
    });
    loadChoices.appendChild(button);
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
  render();
}

function onPointerUp(event) {
  if (!state.dragging) return;
  state.dragging = null;
  canvas.classList.remove("is-dragging");
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  render();
}

fulcrumSlider.addEventListener("input", () => {
  stopAnimation();
  state.fulcrum = Number(fulcrumSlider.value) / 100;
  state.selected = "fulcrum";
  render();
});

loadSlider.addEventListener("input", () => {
  stopAnimation();
  state.loadPos = Number(loadSlider.value) / 100;
  state.selected = "load";
  render();
});

effortSlider.addEventListener("input", () => {
  stopAnimation();
  state.effortPos = Number(effortSlider.value) / 100;
  state.selected = "effort";
  render();
});

pushBtn.addEventListener("click", startPush);
resetBtn.addEventListener("click", () => {
  Object.assign(state, DEFAULTS);
  state.selected = "fulcrum";
  stopAnimation();
  buildLoadChoices();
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
    render();
    event.preventDefault();
  }
});

buildLoadChoices();
render();

window.leverLab = {
  refresh() {
    render();
  },
  getState() {
    return {
      leverLeft: state.leverLeft,
      fulcrum: state.fulcrum,
      loadPos: state.loadPos,
      effortPos: state.effortPos,
      loadN: state.loadN,
      loadArm: loadArm(),
      effortArm: effortArm(),
      effortForce: effortForce(),
      mechanicalAdvantage: mechanicalAdvantage(),
      effortTravel: effortTravel(),
      loadTravel: loadTravel(),
    };
  },
};
