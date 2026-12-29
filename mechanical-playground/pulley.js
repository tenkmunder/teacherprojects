const PULLEY_LOADS = [
  { n: 10, name: "Light", detail: "10 N crate" },
  { n: 25, name: "Medium", detail: "25 N crate" },
  { n: 50, name: "Heavy", detail: "50 N crate" },
  { n: 100, name: "Very heavy", detail: "100 N crate" },
];

const SECTION = 0.5;
const WHEEL = 20;
const BEAM_Y = 70;
const TOP_Y = 128;
const LOAD_Y = 318;

const HOOKS = [
  { id: "f1", kind: "fixed", name: "Top 1", x: 330 },
  { id: "f2", kind: "fixed", name: "Top 2", x: 450 },
  { id: "f3", kind: "fixed", name: "Top 3", x: 570 },
  { id: "m1", kind: "movable", name: "Bottom 1", x: 390 },
  { id: "m2", kind: "movable", name: "Bottom 2", x: 510 },
  { id: "m3", kind: "movable", name: "Bottom 3", x: 630 },
];

const TOOLS = [
  { id: "fixed", name: "Fixed pulley", detail: "Mounts on the beam", x: 78, y: 150 },
  { id: "movable", name: "Movable pulley", detail: "Mounts on the load", x: 78, y: 270 },
  { id: "rope", name: "Thread rope", detail: "Click the path in order", x: 78, y: 390 },
];

const pulleyCanvas = document.getElementById("pulleyCanvas");
const pulleyCtx = pulleyCanvas.getContext("2d");
const pulleyLoadChoices = document.getElementById("pulleyLoadChoices");
const pulleyTools = document.getElementById("pulleyTools");
const mountButtons = document.getElementById("mountButtons");
const ropeButtons = document.getElementById("ropeButtons");
const ropePathText = document.getElementById("ropePath");
const pulleyParts = document.getElementById("pulleyParts");
const ropeSlider = document.getElementById("ropeSlider");
const ropeValue = document.getElementById("ropeValue");
const pulleyReadout = document.getElementById("pulleyReadout");
const pulleyStageMath = document.getElementById("pulleyStageMath");
const pulleyEquation = document.getElementById("pulleyEquation");
const pulleyNotice = document.getElementById("pulleyNotice");
const pulleyLimitText = document.getElementById("pulleyLimitText");
const pulleyLoadHelp = document.getElementById("pulleyLoadHelp");
const pulleyHint = document.getElementById("pulleyHint");
const pullBtn = document.getElementById("pullBtn");
const pulleyResetBtn = document.getElementById("pulleyResetBtn");
const pulleySelectName = document.getElementById("pulleySelectName");
const pulleySelectHow = document.getElementById("pulleySelectHow");

const FREE_SETUP = {
  loadN: 50,
  rise: 0.2,
  lockLoad: false,
  maxPulleys: 4,
  maxRope: 0,
  maxEffort: 0,
  pullDown: false,
  isDoor: false,
};

const pulleyState = {
  ...FREE_SETUP,
  mounted: {},
  path: [],
  rope: 0,
  tool: "fixed",
  focus: "fixed",
  message: "",
  lift: 0,
  anim: null,
  drag: null,
  jobStart: { ...FREE_SETUP },
};

function hookById(id) {
  return HOOKS.find((hook) => hook.id === id);
}

function mountedHooks() {
  return HOOKS.filter((hook) => pulleyState.mounted[hook.id]);
}

function pulleysLeft() {
  return pulleyState.maxPulleys - mountedHooks().length;
}

function levelOf(id) {
  if (id === "beam") return "top";
  if (id === "load") return "bottom";
  const hook = hookById(id);
  if (hook) return hook.kind === "fixed" ? "top" : "bottom";
  return null;
}

function nodeName(id) {
  if (id === "beam") return "Beam tie";
  if (id === "load") return "Load tie";
  if (id === "hand") return "Your hand";
  return hookById(id).name;
}

function rig() {
  const path = pulleyState.path;
  const mounted = mountedHooks();
  const used = path.filter((id) => hookById(id));
  const finished = path[path.length - 1] === "hand";
  let problem = "";
  let strands = 0;

  for (let i = 1; i < path.length; i += 1) {
    const from = levelOf(path[i - 1]);
    const to = levelOf(path[i]);
    if (to && from === to) {
      problem = problem || `${nodeName(path[i - 1])} and ${nodeName(path[i])} are on the same level. The rope has to go between the top and the bottom.`;
      continue;
    }
    if (from === "bottom" || to === "bottom") strands += 1;
  }

  const last = used.length ? hookById(used[used.length - 1]) : null;
  const direction = last ? (last.kind === "fixed" ? "down" : "up") : null;

  if (!problem) {
    if (!mounted.length) problem = "Mount at least one pulley.";
    else if (!path.length) problem = "Tie the rope to the beam or the load.";
    else if (!used.length) problem = "Run the rope over a pulley.";
    else if (!finished) problem = "Finish the rope at your hand.";
    else if (used.length < mounted.length) {
      const idle = mounted.find((hook) => !used.includes(hook.id));
      problem = `${idle.name} has a pulley with no rope on it. Thread it or take it off.`;
    }
  }

  const sections = Math.max(0, path.length - 1);
  const valid = !problem;
  const pulled = valid ? strands * pulleyState.rise : 0;
  const needed = valid ? Math.round((sections * SECTION + pulled) * 100) / 100 : 0;
  return {
    valid,
    problem,
    strands: valid ? strands : 0,
    sections,
    direction,
    pulled,
    needed,
    effort: valid ? pulleyState.loadN / strands : 0,
    pulleys: mounted.length,
    fixed: mounted.filter((hook) => hook.kind === "fixed").length,
    movable: mounted.filter((hook) => hook.kind === "movable").length,
  };
}

function formatPulleyN(value) {
  return `${value.toFixed(2)} N`;
}

function formatPulleyM(value) {
  return `${value.toFixed(2)} m`;
}

function liftPx() {
  return pulleyState.lift * 90;
}

function hookPoint(hook) {
  return { x: hook.x, y: hook.kind === "fixed" ? TOP_Y : LOAD_Y - liftPx() };
}

function nodePoint(id) {
  if (id === "beam") return { x: 260, y: BEAM_Y + 22 };
  if (id === "load") return { x: 310, y: LOAD_Y + 26 - liftPx() };
  if (id === "hand") {
    const used = pulleyState.path.filter((item) => hookById(item));
    const last = used.length ? hookById(used[used.length - 1]) : null;
    const shift = pulleyState.lift * 40;
    if (last && last.kind === "movable") return { x: 740, y: 150 - shift * 0.5 };
    return { x: 740, y: 330 + shift };
  }
  return hookPoint(hookById(id));
}

function drawPulleyWheel(x, y, r, kind) {
  pulleyCtx.fillStyle = kind === "movable" ? "#d9a066" : "#8aa0b0";
  pulleyCtx.beginPath();
  pulleyCtx.arc(x, y, r, 0, Math.PI * 2);
  pulleyCtx.fill();
  pulleyCtx.fillStyle = "#e7eef3";
  pulleyCtx.beginPath();
  pulleyCtx.arc(x, y, r * 0.42, 0, Math.PI * 2);
  pulleyCtx.fill();
  pulleyCtx.strokeStyle = kind === "movable" ? "#8d5a2b" : "#4e6272";
  pulleyCtx.lineWidth = 3;
  pulleyCtx.beginPath();
  pulleyCtx.arc(x, y, r, 0, Math.PI * 2);
  pulleyCtx.stroke();
}

function label(text, x, y, color = "#3e4c59", size = 14, align = "center") {
  pulleyCtx.fillStyle = color;
  pulleyCtx.font = `700 ${size}px Segoe UI, sans-serif`;
  pulleyCtx.textAlign = align;
  pulleyCtx.fillText(text, x, y);
  pulleyCtx.textAlign = "left";
}

function drawTray() {
  pulleyCtx.fillStyle = "rgba(255,255,255,0.7)";
  pulleyCtx.fillRect(14, 70, 128, 390);
  label("Parts", 78, 96, "#1b2836", 16);
  for (const tool of TOOLS) {
    if (pulleyState.tool === tool.id) {
      pulleyCtx.strokeStyle = "#1f6feb";
      pulleyCtx.lineWidth = 3;
      pulleyCtx.strokeRect(22, tool.y - 40, 112, 100);
    }
    if (tool.id === "rope") {
      pulleyCtx.strokeStyle = "#8a6a32";
      pulleyCtx.lineWidth = 4;
      pulleyCtx.beginPath();
      pulleyCtx.arc(tool.x, tool.y, 18, 0, Math.PI * 1.7);
      pulleyCtx.stroke();
      label("Rope", tool.x, tool.y + 44);
    } else {
      drawPulleyWheel(tool.x, tool.y, WHEEL, tool.id);
      label(tool.id === "fixed" ? "Fixed" : "Movable", tool.x, tool.y + 44);
    }
  }
  label(`${pulleysLeft()} left`, 78, 484, "#1b2836", 16);
}

function drawFrame() {
  pulleyCtx.fillStyle = "#8d6b3d";
  pulleyCtx.fillRect(180, BEAM_Y, 640, 18);
  pulleyCtx.fillStyle = "#6f6254";
  pulleyCtx.fillRect(190, BEAM_Y + 18, 14, 400);
  pulleyCtx.fillRect(796, BEAM_Y + 18, 14, 400);
  label("Beam · fixed mounts", 680, BEAM_Y + 14, "#fff7ef", 13);

  const blockY = LOAD_Y + 26 - liftPx();
  pulleyCtx.fillStyle = "#5d6d7e";
  pulleyCtx.fillRect(290, blockY, 380, 12);
  const crateW = pulleyState.isDoor ? 220 : 110;
  const crateX = 480 - crateW / 2;
  pulleyCtx.fillStyle = pulleyState.isDoor ? "#6f879c" : "#c45c26";
  pulleyCtx.fillRect(crateX, blockY + 12, crateW, 70);
  label(`${pulleyState.isDoor ? "Door " : ""}${pulleyState.loadN} N`, 480, blockY + 52, "#fff7ef", 17);
  label("Load · movable mounts", 480, blockY + 104, "#3e4c59", 13);
}

function drawHooks() {
  for (const hook of HOOKS) {
    const p = hookPoint(hook);
    pulleyCtx.strokeStyle = "#6b7c8a";
    pulleyCtx.lineWidth = 2;
    pulleyCtx.beginPath();
    if (hook.kind === "fixed") {
      pulleyCtx.moveTo(p.x, BEAM_Y + 18);
      pulleyCtx.lineTo(p.x, p.y - WHEEL);
    } else {
      pulleyCtx.moveTo(p.x, p.y + WHEEL);
      pulleyCtx.lineTo(p.x, LOAD_Y + 26 - liftPx());
    }
    pulleyCtx.stroke();
    if (pulleyState.mounted[hook.id]) {
      drawPulleyWheel(p.x, p.y, WHEEL, hook.kind);
    } else {
      pulleyCtx.setLineDash([5, 4]);
      pulleyCtx.strokeStyle = pulleyState.tool === hook.kind ? "#1f6feb" : "#8aa0b0";
      pulleyCtx.lineWidth = 2;
      pulleyCtx.beginPath();
      pulleyCtx.arc(p.x, p.y, WHEEL, 0, Math.PI * 2);
      pulleyCtx.stroke();
      pulleyCtx.setLineDash([]);
    }
    label(hook.name, p.x, hook.kind === "fixed" ? p.y + 38 : p.y - 28, "#5b6b7c", 12);
  }
}

function drawTie(id, text) {
  const p = nodePoint(id);
  const active = pulleyState.path[0] === id;
  pulleyCtx.fillStyle = active ? "#8a6a32" : "#ffffff";
  pulleyCtx.strokeStyle = pulleyState.tool === "rope" ? "#1f6feb" : "#6b7c8a";
  pulleyCtx.lineWidth = 3;
  pulleyCtx.beginPath();
  pulleyCtx.arc(p.x, p.y, 10, 0, Math.PI * 2);
  pulleyCtx.fill();
  pulleyCtx.stroke();
  label(text, p.x - 16, p.y + (id === "beam" ? 26 : 28), "#5b6b7c", 12);
}

function drawHand() {
  const p = nodePoint("hand");
  const info = rig();
  pulleyCtx.fillStyle = "#1f6feb";
  pulleyCtx.beginPath();
  pulleyCtx.arc(p.x, p.y, 14, 0, Math.PI * 2);
  pulleyCtx.fill();
  label("Your hand", p.x, p.y + 34, "#1f6feb", 14);
  if (info.valid) {
    const dir = info.direction === "down" ? 1 : -1;
    const x = p.x + 30;
    pulleyCtx.strokeStyle = "#1f6feb";
    pulleyCtx.lineWidth = 4;
    pulleyCtx.beginPath();
    pulleyCtx.moveTo(x, p.y - dir * 16);
    pulleyCtx.lineTo(x, p.y + dir * 16);
    pulleyCtx.stroke();
    pulleyCtx.beginPath();
    pulleyCtx.moveTo(x, p.y + dir * 24);
    pulleyCtx.lineTo(x - 8, p.y + dir * 10);
    pulleyCtx.lineTo(x + 8, p.y + dir * 10);
    pulleyCtx.closePath();
    pulleyCtx.fill();
  }
}

function ropeEnds(index) {
  const path = pulleyState.path;
  const id = path[index];
  const p = nodePoint(id);
  if (!hookById(id)) return { enter: p, leave: p };
  const prev = index > 0 ? nodePoint(path[index - 1]) : p;
  const next = index < path.length - 1 ? nodePoint(path[index + 1]) : null;
  const enterSide = prev.x <= p.x ? -1 : 1;
  const leaveSide = next ? (next.x >= p.x ? 1 : -1) : -enterSide;
  return {
    enter: { x: p.x + enterSide * WHEEL, y: p.y },
    leave: { x: p.x + (leaveSide === enterSide ? -enterSide : leaveSide) * WHEEL, y: p.y },
  };
}

function drawRope() {
  const path = pulleyState.path;
  if (path.length < 2) return;
  pulleyCtx.lineWidth = 4;
  pulleyCtx.lineCap = "round";
  let strand = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = ropeEnds(i - 1).leave;
    const b = ropeEnds(i).enter;
    const from = levelOf(path[i - 1]);
    const to = levelOf(path[i]);
    const bad = to && from === to;
    pulleyCtx.strokeStyle = bad ? "#c0392b" : "#8a6a32";
    pulleyCtx.beginPath();
    pulleyCtx.moveTo(a.x, a.y);
    pulleyCtx.lineTo(b.x, b.y);
    pulleyCtx.stroke();
    if (!bad && (from === "bottom" || to === "bottom")) {
      strand += 1;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      pulleyCtx.fillStyle = "#ffffff";
      pulleyCtx.beginPath();
      pulleyCtx.arc(mx, my, 10, 0, Math.PI * 2);
      pulleyCtx.fill();
      label(String(strand), mx, my + 5, "#8a6a32", 13);
    }
  }
  for (const id of path) {
    const hook = hookById(id);
    if (!hook) continue;
    const p = hookPoint(hook);
    pulleyCtx.strokeStyle = "#8a6a32";
    pulleyCtx.lineWidth = 4;
    pulleyCtx.beginPath();
    if (hook.kind === "fixed") pulleyCtx.arc(p.x, p.y, WHEEL, Math.PI, 0);
    else pulleyCtx.arc(p.x, p.y, WHEEL, 0, Math.PI);
    pulleyCtx.stroke();
  }
}

function drawPulleyScene() {
  pulleyCtx.clearRect(0, 0, pulleyCanvas.width, pulleyCanvas.height);
  const sky = pulleyCtx.createLinearGradient(0, 0, 0, pulleyCanvas.height);
  sky.addColorStop(0, "#eaf3f8");
  sky.addColorStop(1, "#d5e3ee");
  pulleyCtx.fillStyle = sky;
  pulleyCtx.fillRect(0, 0, pulleyCanvas.width, pulleyCanvas.height);
  pulleyCtx.fillStyle = "#e7eef3";
  pulleyCtx.fillRect(0, 520, pulleyCanvas.width, Math.max(0, pulleyCanvas.height - 520));

  drawTray();
  drawFrame();
  drawHooks();
  drawRope();
  drawTie("beam", "Beam tie");
  drawTie("load", "Load tie");
  drawHand();

  if (pulleyState.drag && pulleyState.drag.moved) {
    drawPulleyWheel(pulleyState.drag.x, pulleyState.drag.y, WHEEL, pulleyState.drag.kind);
  }

  drawPulleySelection();

  const info = rig();
  label(
    info.valid
      ? `${info.strands} supporting strand${info.strands === 1 ? "" : "s"} · pull ${info.direction} · raise ${formatPulleyM(pulleyState.rise)}`
      : `Build a pulley system to raise the load ${formatPulleyM(pulleyState.rise)}`,
    24,
    36,
    "#5b6b7c",
    16,
    "left"
  );
}

function drawPulleySelection() {
  const focus = pulleyState.focus;
  let point = null;
  if (focus === "fixed" || focus === "movable" || focus === "rope") {
    const tool = TOOLS.find((item) => item.id === focus);
    if (tool) point = tool;
  } else if (hookById(focus)) {
    point = hookPoint(hookById(focus));
  } else if (focus === "beam" || focus === "load" || focus === "hand") {
    point = nodePoint(focus);
  }
  if (!point) return;
  pulleyCtx.save();
  pulleyCtx.strokeStyle = "#1f6feb";
  pulleyCtx.lineWidth = 3;
  pulleyCtx.lineCap = "round";
  const size = 30;
  const arm = 10;
  const x = point.x;
  const y = point.y;
  pulleyCtx.beginPath();
  pulleyCtx.moveTo(x - size, y - size + arm);
  pulleyCtx.lineTo(x - size, y - size);
  pulleyCtx.lineTo(x - size + arm, y - size);
  pulleyCtx.moveTo(x + size - arm, y - size);
  pulleyCtx.lineTo(x + size, y - size);
  pulleyCtx.lineTo(x + size, y - size + arm);
  pulleyCtx.moveTo(x + size, y + size - arm);
  pulleyCtx.lineTo(x + size, y + size);
  pulleyCtx.lineTo(x + size - arm, y + size);
  pulleyCtx.moveTo(x - size + arm, y + size);
  pulleyCtx.lineTo(x - size, y + size);
  pulleyCtx.lineTo(x - size, y + size - arm);
  pulleyCtx.stroke();
  pulleyCtx.restore();
}

function pulleyOverlayCopy() {
  const focus = pulleyState.focus;
  if (focus === "fixed") return ["Fixed pulley selected", "Click or drag onto a top mount"];
  if (focus === "movable") return ["Movable pulley selected", "Click or drag onto a bottom mount"];
  if (focus === "rope") {
    const info = rig();
    if (info.valid) return ["Rope threaded", "Set the rope length, then pull"];
    return ["Rope selected", "Click tie, pulleys, then your hand"];
  }
  if (hookById(focus)) {
    const hook = hookById(focus);
    if (pulleyState.tool === "rope") return [`${hook.name} selected`, "Click to run the rope over this pulley"];
    if (pulleyState.mounted[focus]) return [`${hook.name} selected`, "Click the mounted pulley to take it off"];
    return [`${hook.name} selected`, hook.kind === "fixed" ? "Click to mount a fixed pulley here" : "Click to mount a movable pulley here"];
  }
  if (focus === "beam") return ["Beam tie selected", "Click to start the rope here"];
  if (focus === "load") return ["Load tie selected", "Click to start the rope here"];
  if (focus === "hand") return ["Your hand selected", "Click to finish the rope here"];
  return ["Pulley station", "Pick a part in the tray, or click a mount on the picture"];
}

function updatePulleyOverlay() {
  const copy = pulleyOverlayCopy();
  pulleySelectName.textContent = copy[0];
  pulleySelectHow.textContent = copy[1];
}

function pulleyNoticeText(info) {
  if (!info.valid) {
    return "A fixed pulley stays on the beam and changes the direction of the pull. A movable pulley rides up with the load, so more strands share the weight.";
  }
  if (info.strands === 1) {
    return "One supporting strand only changes the direction of the pull. The effort force matches the load, and the rope moves the same distance as the load.";
  }
  return `${info.strands} strands share the load, so the mechanical advantage is ${info.strands.toFixed(2)}. You pull with less force, and you pull the rope ${info.strands} times as far as the load rises.`;
}

function limitText() {
  const parts = [`Raise the ${formatPulleyN(pulleyState.loadN)} ${pulleyState.isDoor ? "door" : "load"} ${formatPulleyM(pulleyState.rise)}.`];
  parts.push(`You have ${pulleyState.maxPulleys} pulley${pulleyState.maxPulleys === 1 ? "" : "s"}.`);
  if (pulleyState.maxEffort) parts.push(`Effort force at most ${formatPulleyN(pulleyState.maxEffort)}.`);
  if (pulleyState.maxRope) parts.push(`Use at most ${formatPulleyM(pulleyState.maxRope)} of rope.`);
  if (pulleyState.pullDown) parts.push("You have to pull down.");
  return parts.join(" ");
}

function rowsHtml(rows) {
  return rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("");
}

function updatePulleyPanel() {
  const info = rig();
  const dash = "—";
  const effort = info.valid ? formatPulleyN(info.effort) : dash;
  const ma = info.valid ? info.strands.toFixed(2) : dash;
  const needed = info.valid ? formatPulleyM(info.needed) : dash;
  const rows = [
    ["Load", formatPulleyN(pulleyState.loadN)],
    ["Fixed pulleys", String(info.fixed)],
    ["Movable pulleys", String(info.movable)],
    ["Supporting strands", info.valid ? String(info.strands) : dash],
    ["Effort force", effort],
    ["Mechanical advantage", ma],
    ["Load rises", formatPulleyM(pulleyState.rise)],
    ["Rope pulled", info.valid ? formatPulleyM(info.pulled) : dash],
    ["Rope needed", needed],
    ["Rope chosen", formatPulleyM(pulleyState.rope)],
  ];
  if (pulleyState.maxRope) rows.push(["Rope allowed", formatPulleyM(pulleyState.maxRope)]);
  pulleyReadout.innerHTML = rowsHtml(rows);
  pulleyStageMath.innerHTML = rowsHtml([
    ["Effort force", effort],
    ["Mechanical advantage", ma],
    ["Rope needed", needed],
    ["Rope chosen", formatPulleyM(pulleyState.rope)],
  ]);
  pulleyEquation.textContent = info.valid
    ? `Effort force = ${formatPulleyN(pulleyState.loadN)} ÷ ${info.strands} = ${effort}. ` +
      `Rope needed = ${info.sections} sections × ${formatPulleyM(SECTION)} + ${formatPulleyM(info.pulled)} pulled = ${needed}.`
    : "Finish threading the rope to see the effort force and the rope needed.";
  pulleyNotice.textContent = pulleyNoticeText(info);
  pulleyLimitText.textContent = limitText();
  pulleyLoadHelp.textContent = pulleyState.lockLoad
    ? "This job sets the load. Build a pulley system that stays inside the job limits."
    : "Choose how heavy the crate is. A heavier load needs more effort, unless more rope strands share the load.";
  pulleyParts.textContent = `${pulleysLeft()} of ${pulleyState.maxPulleys} pulleys left. Pick a type, then click or drag it onto a mount. Click a mounted pulley to take it off.`;
  ropeSlider.value = String(Math.round(pulleyState.rope * 10));
  ropeValue.textContent = formatPulleyM(pulleyState.rope);
  const pathText = pulleyState.path.length ? pulleyState.path.map(nodeName).join(" → ") : "No rope yet.";
  ropePathText.textContent = info.valid ? `${pathText}. Ready to pull ${info.direction}.` : `${pathText} ${info.problem}`;
  ropePathText.classList.toggle("is-bad", !info.valid && pulleyState.path.length > 1);
  pulleyHint.textContent = pulleyState.message || (
    pulleyState.tool === "rope"
      ? "Click a tie, then your pulleys in order, then your hand."
      : `Click a ${pulleyState.tool === "fixed" ? "top" : "bottom"} mount to place a ${pulleyState.tool} pulley.`
  );
  updatePulleyOverlay();
}

function makeButton(text, onClick, active, disabled) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.className = active ? "is-active" : "";
  button.disabled = Boolean(disabled);
  button.addEventListener("click", onClick);
  return button;
}

function buildPulleyControls() {
  pulleyLoadChoices.innerHTML = "";
  const loads = pulleyState.lockLoad
    ? [{ n: pulleyState.loadN, name: "Job load", detail: `${pulleyState.loadN} N` }]
    : PULLEY_LOADS;
  for (const load of loads) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice" + (load.n === pulleyState.loadN ? " is-active" : "");
    button.disabled = pulleyState.lockLoad;
    button.innerHTML = `<strong>${load.name}</strong><span>${load.detail}</span>`;
    button.addEventListener("click", () => {
      pulleyState.loadN = load.n;
      changed();
    });
    pulleyLoadChoices.appendChild(button);
  }

  pulleyTools.innerHTML = "";
  for (const tool of TOOLS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice" + (pulleyState.tool === tool.id ? " is-active" : "");
    button.innerHTML = `<strong>${tool.name}</strong><span>${tool.detail}</span>`;
    button.addEventListener("click", () => chooseTool(tool.id));
    pulleyTools.appendChild(button);
  }

  mountButtons.innerHTML = "";
  for (const hook of HOOKS) {
    const on = Boolean(pulleyState.mounted[hook.id]);
    mountButtons.appendChild(makeButton(
      on ? `Remove ${hook.name}` : `Mount ${hook.name}`,
      () => toggleMount(hook, hook.kind),
      on,
      !on && pulleysLeft() <= 0
    ));
  }

  ropeButtons.innerHTML = "";
  const path = pulleyState.path;
  const done = path[path.length - 1] === "hand";
  if (!path.length) {
    ropeButtons.appendChild(makeButton("Beam tie", () => addToPath("beam")));
    ropeButtons.appendChild(makeButton("Load tie", () => addToPath("load")));
  } else {
    for (const hook of mountedHooks()) {
      ropeButtons.appendChild(makeButton(hook.name, () => addToPath(hook.id), path.includes(hook.id), done || path.includes(hook.id)));
    }
    ropeButtons.appendChild(makeButton("Your hand", () => addToPath("hand"), done, done || path.length < 2));
    ropeButtons.appendChild(makeButton("Undo", () => {
      pulleyState.path.pop();
      changed();
    }));
    ropeButtons.appendChild(makeButton("Clear rope", () => {
      pulleyState.path = [];
      changed();
    }));
  }
}

function renderPulley() {
  updatePulleyPanel();
  drawPulleyScene();
}

function clearPulleyResult() {
  const result = document.getElementById("pulleyJobResult");
  if (result.classList.contains("is-bad")) {
    result.textContent = "";
    result.classList.remove("is-bad");
  }
}

function changed(message = "") {
  clearPulleyResult();
  stopPulleyAnimation();
  pulleyState.message = message;
  buildPulleyControls();
  renderPulley();
}

function chooseTool(id) {
  pulleyState.tool = id;
  pulleyState.focus = id;
  changed();
}

function toggleMount(hook, kind) {
  pulleyState.focus = hook.id;
  if (pulleyState.mounted[hook.id]) {
    delete pulleyState.mounted[hook.id];
    const at = pulleyState.path.indexOf(hook.id);
    if (at >= 0) pulleyState.path = pulleyState.path.slice(0, at);
    changed(`Removed the pulley from ${hook.name}.`);
    return;
  }
  if (kind !== hook.kind) {
    changed(kind === "fixed"
      ? "A fixed pulley mounts on the beam at the top."
      : "A movable pulley mounts on the load at the bottom.");
    return;
  }
  if (pulleysLeft() <= 0) {
    changed("You have no pulleys left. Take one off to move it.");
    return;
  }
  pulleyState.mounted[hook.id] = true;
  if (pulleyState.path[pulleyState.path.length - 1] === "hand") pulleyState.path.pop();
  changed(`Mounted a ${kind} pulley on ${hook.name}.`);
}

function addToPath(id) {
  const path = pulleyState.path;
  pulleyState.tool = "rope";
  pulleyState.focus = id;
  if (id === "beam" || id === "load") {
    pulleyState.path = [id];
    changed();
    return;
  }
  if (!path.length) {
    changed("Start by tying the rope to the beam or the load.");
    return;
  }
  if (path[path.length - 1] === "hand") {
    changed("The rope is finished. Undo a step to change it.");
    return;
  }
  if (id === "hand") {
    if (path.length < 2) {
      changed("Run the rope over a pulley first.");
      return;
    }
    path.push("hand");
    changed();
    return;
  }
  if (!pulleyState.mounted[id]) {
    changed("Mount a pulley there before threading it.");
    return;
  }
  if (path.includes(id)) {
    changed("The rope already runs over that pulley.");
    return;
  }
  path.push(id);
  changed();
}

function pulleyPoint(event) {
  const rect = pulleyCanvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * pulleyCanvas.width,
    y: ((event.clientY - rect.top) / rect.height) * pulleyCanvas.height,
  };
}

function near(a, b, r) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= r;
}

function hitPulley(p) {
  for (const tool of TOOLS) if (near(p, tool, 40)) return { type: "tool", id: tool.id };
  for (const hook of HOOKS) if (near(p, hookPoint(hook), 30)) return { type: "hook", id: hook.id };
  for (const id of ["beam", "load", "hand"]) if (near(p, nodePoint(id), 26)) return { type: "node", id };
  return null;
}

pulleyCanvas.addEventListener("pointerdown", (event) => {
  if (pulleyState.anim) return;
  const p = pulleyPoint(event);
  const hit = hitPulley(p);
  if (!hit) return;
  if (hit.type === "tool") {
    chooseTool(hit.id);
    if (hit.id !== "rope") {
      pulleyState.drag = { kind: hit.id, x: p.x, y: p.y, startX: p.x, startY: p.y, moved: false };
      pulleyCanvas.setPointerCapture(event.pointerId);
    }
    return;
  }
  if (hit.type === "node") {
    addToPath(hit.id);
    return;
  }
  pulleyState.focus = hit.id;
  if (pulleyState.tool === "rope") addToPath(hit.id);
  else toggleMount(hookById(hit.id), pulleyState.tool);
});

pulleyCanvas.addEventListener("pointermove", (event) => {
  const drag = pulleyState.drag;
  if (!drag) return;
  const p = pulleyPoint(event);
  drag.x = p.x;
  drag.y = p.y;
  if (Math.hypot(p.x - drag.startX, p.y - drag.startY) > 12) drag.moved = true;
  drawPulleyScene();
});

function endPulleyDrag(event) {
  const drag = pulleyState.drag;
  if (!drag) return;
  pulleyState.drag = null;
  if (pulleyCanvas.hasPointerCapture(event.pointerId)) pulleyCanvas.releasePointerCapture(event.pointerId);
  if (drag.moved) {
    const hit = hitPulley(pulleyPoint(event));
    if (hit && hit.type === "hook" && !pulleyState.mounted[hit.id]) {
      toggleMount(hookById(hit.id), drag.kind);
      return;
    }
  }
  drawPulleyScene();
}

pulleyCanvas.addEventListener("pointerup", endPulleyDrag);
pulleyCanvas.addEventListener("pointercancel", endPulleyDrag);

ropeSlider.addEventListener("input", () => {
  clearPulleyResult();
  stopPulleyAnimation();
  pulleyState.focus = "rope";
  pulleyState.rope = Number(ropeSlider.value) / 10;
  renderPulley();
});
ropeSlider.addEventListener("focus", () => {
  pulleyState.focus = "rope";
  renderPulley();
});

function stopPulleyAnimation() {
  pulleyState.anim = null;
  pulleyState.lift = 0;
  pullBtn.disabled = false;
  pullBtn.textContent = "Pull the rope";
}

function startPull() {
  if (pulleyState.anim) return;
  if (window.workshopGame && !window.workshopGame.checkPulleyAttempt()) return;
  pullBtn.disabled = true;
  pullBtn.textContent = "Pulling…";
  pulleyState.anim = { start: performance.now(), duration: 1600 };
  requestAnimationFrame(stepPull);
}

function stepPull(now) {
  if (!pulleyState.anim) return;
  const t = Math.min(1, (now - pulleyState.anim.start) / pulleyState.anim.duration);
  const wave = t < 0.55 ? t / 0.55 : 1 - (t - 0.55) / 0.45;
  pulleyState.lift = wave;
  drawPulleyScene();
  if (t < 1) requestAnimationFrame(stepPull);
  else {
    stopPulleyAnimation();
    drawPulleyScene();
    if (window.workshopGame && window.workshopGame.onPulleyAttempt) window.workshopGame.onPulleyAttempt();
  }
}

function resetRig(setup) {
  Object.assign(pulleyState, setup);
  pulleyState.mounted = {};
  pulleyState.path = [];
  pulleyState.rope = 0;
  pulleyState.tool = "fixed";
  pulleyState.focus = "fixed";
  pulleyState.drag = null;
  changed();
}

pullBtn.addEventListener("click", startPull);
pulleyResetBtn.addEventListener("click", () => resetRig(pulleyState.jobStart));

resetRig(FREE_SETUP);

window.pulleyLab = {
  refresh() {
    buildPulleyControls();
    renderPulley();
  },
  applySetup(setup) {
    pulleyState.jobStart = {
      ...FREE_SETUP,
      ...setup,
      maxPulleys: setup.maxPulleys || 4,
      maxRope: setup.maxRope || 0,
      maxEffort: setup.maxEffort || 0,
    };
    resetRig(pulleyState.jobStart);
  },
  clearJob() {
    pulleyState.jobStart = { ...FREE_SETUP };
    resetRig(FREE_SETUP);
  },
  getState() {
    const info = rig();
    return {
      loadN: pulleyState.loadN,
      valid: info.valid,
      problem: info.problem,
      strands: info.strands,
      pulleys: info.pulleys,
      fixed: info.fixed,
      movable: info.movable,
      direction: info.direction,
      effortForce: info.effort,
      mechanicalAdvantage: info.strands,
      loadRise: pulleyState.rise,
      ropePull: info.pulled,
      ropeNeeded: info.needed,
      ropeChosen: pulleyState.rope,
      path: pulleyState.path.slice(),
    };
  },
};
