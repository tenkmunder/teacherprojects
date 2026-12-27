const PULLEY_LOADS = [
  { n: 10, name: "Light", detail: "10 N crate" },
  { n: 25, name: "Medium", detail: "25 N crate" },
  { n: 40, name: "Job crate", detail: "40 N crate" },
  { n: 50, name: "Heavy", detail: "50 N crate" },
  { n: 80, name: "Door", detail: "80 N door" },
  { n: 100, name: "Very heavy", detail: "100 N crate" },
];

const STRANDS = [
  { n: 1, name: "1 pulley", detail: "1 strand · changes direction" },
  { n: 2, name: "2 pulleys", detail: "2 strands · half the force" },
  { n: 3, name: "3 pulleys", detail: "3 strands · one third the force" },
  { n: 4, name: "4 pulleys", detail: "4 strands · one fourth the force" },
];

const pulleyCanvas = document.getElementById("pulleyCanvas");
const pulleyCtx = pulleyCanvas.getContext("2d");
const pulleyLoadChoices = document.getElementById("pulleyLoadChoices");
const strandChoices = document.getElementById("strandChoices");
const pulleyReadout = document.getElementById("pulleyReadout");
const pulleyStageMath = document.getElementById("pulleyStageMath");
const pulleyEquation = document.getElementById("pulleyEquation");
const pulleyNotice = document.getElementById("pulleyNotice");
const pulleyLimitText = document.getElementById("pulleyLimitText");
const pulleyLoadHelp = document.getElementById("pulleyLoadHelp");
const pullBtn = document.getElementById("pullBtn");
const pulleyResetBtn = document.getElementById("pulleyResetBtn");

const pulleyState = {
  loadN: 50,
  strands: 2,
  rise: 0.2,
  lift: 0,
  anim: null,
  lockLoad: false,
  maxPulleys: 0,
  maxRope: 0,
  maxEffort: 0,
  jobStart: null,
};

function pulleyEffort() {
  return pulleyState.loadN / pulleyState.strands;
}

function ropePull() {
  return pulleyState.rise * pulleyState.strands;
}

function pulleyCount() {
  return pulleyState.strands;
}

function formatPulleyN(value) {
  return `${value.toFixed(2)} N`;
}

function formatPulleyM(value) {
  return `${value.toFixed(2)} m`;
}

function drawPulleyWheel(x, y, r) {
  pulleyCtx.fillStyle = "#8aa0b0";
  pulleyCtx.beginPath();
  pulleyCtx.arc(x, y, r, 0, Math.PI * 2);
  pulleyCtx.fill();
  pulleyCtx.fillStyle = "#e7eef3";
  pulleyCtx.beginPath();
  pulleyCtx.arc(x, y, r * 0.45, 0, Math.PI * 2);
  pulleyCtx.fill();
  pulleyCtx.strokeStyle = "#4e6272";
  pulleyCtx.lineWidth = 3;
  pulleyCtx.beginPath();
  pulleyCtx.arc(x, y, r, 0, Math.PI * 2);
  pulleyCtx.stroke();
}

function drawPullHandle(x, y) {
  pulleyCtx.strokeStyle = "#1f6feb";
  pulleyCtx.fillStyle = "#1f6feb";
  pulleyCtx.lineWidth = 4;
  pulleyCtx.beginPath();
  pulleyCtx.moveTo(x, y);
  pulleyCtx.lineTo(x, y + 34);
  pulleyCtx.stroke();
  pulleyCtx.beginPath();
  pulleyCtx.moveTo(x, y + 34);
  pulleyCtx.lineTo(x - 8, y + 22);
  pulleyCtx.lineTo(x + 8, y + 22);
  pulleyCtx.closePath();
  pulleyCtx.fill();
  pulleyCtx.font = "700 16px Segoe UI, sans-serif";
  pulleyCtx.fillText("Pull", x + 14, y + 26);
}

function drawPulleyScene() {
  pulleyCtx.clearRect(0, 0, pulleyCanvas.width, pulleyCanvas.height);
  const sky = pulleyCtx.createLinearGradient(0, 0, 0, pulleyCanvas.height);
  sky.addColorStop(0, "#eaf3f8");
  sky.addColorStop(1, "#d5e3ee");
  pulleyCtx.fillStyle = sky;
  pulleyCtx.fillRect(0, 0, pulleyCanvas.width, pulleyCanvas.height);

  const beamY = 70;
  pulleyCtx.fillStyle = "#8d6b3d";
  pulleyCtx.fillRect(180, beamY, 600, 18);
  pulleyCtx.fillStyle = "#6f6254";
  pulleyCtx.fillRect(200, beamY + 18, 16, 300);
  pulleyCtx.fillRect(744, beamY + 18, 16, 300);

  const strands = pulleyState.strands;
  const liftPx = pulleyState.lift * 70 * (pulleyState.rise / 0.2);
  pulleyCtx.strokeStyle = "#8a6a32";
  pulleyCtx.lineWidth = 4;
  pulleyCtx.lineCap = "round";

  if (strands === 1) {
    const wheelX = 470;
    const wheelY = 150;
    const loadY = 250 - liftPx;
    const pullY = 250 + liftPx;
    drawPulleyWheel(wheelX, wheelY, 30);
    pulleyCtx.strokeStyle = "#8a6a32";
    pulleyCtx.beginPath();
    pulleyCtx.moveTo(wheelX - 30, wheelY);
    pulleyCtx.lineTo(wheelX - 30, loadY);
    pulleyCtx.moveTo(wheelX + 30, wheelY);
    pulleyCtx.lineTo(wheelX + 30, pullY);
    pulleyCtx.stroke();
    pulleyCtx.fillStyle = "#c45c26";
    pulleyCtx.fillRect(wheelX - 58, loadY, 56, 46);
    pulleyCtx.fillStyle = "#8d3d16";
    pulleyCtx.font = "700 16px Segoe UI, sans-serif";
    pulleyCtx.fillText(`${pulleyState.loadN} N`, wheelX - 52, loadY - 8);
    drawPullHandle(wheelX + 30, pullY);
  } else {
    const gap = 36;
    const left = 430 - ((strands - 1) * gap) / 2;
    const topY = 148;
    const blockY = 268 - liftPx;
    const pullX = left + strands * gap + 28;
    const pullY = 210 + liftPx * strands * 0.35;

    pulleyCtx.strokeStyle = "#8a6a32";
    pulleyCtx.beginPath();
    pulleyCtx.moveTo(left, beamY + 18);
    pulleyCtx.lineTo(left, blockY);
    pulleyCtx.stroke();

    for (let i = 0; i < strands; i += 1) {
      const x = left + i * gap;
      pulleyCtx.beginPath();
      pulleyCtx.moveTo(x, topY);
      pulleyCtx.lineTo(x, blockY);
      pulleyCtx.stroke();
      pulleyCtx.fillStyle = "#5b6b7c";
      pulleyCtx.font = "700 13px Segoe UI, sans-serif";
      pulleyCtx.fillText(String(i + 1), x - 4, (topY + blockY) / 2);
    }

    for (let i = 0; i < Math.ceil(strands / 2); i += 1) {
      drawPulleyWheel(left + i * gap * 2, topY, 18);
    }
    for (let i = 0; i < Math.floor(strands / 2); i += 1) {
      drawPulleyWheel(left + gap + i * gap * 2, blockY, 18);
    }

    pulleyCtx.strokeStyle = "#8a6a32";
    pulleyCtx.beginPath();
    pulleyCtx.moveTo(left + (strands - 1) * gap, topY);
    pulleyCtx.lineTo(pullX, topY);
    pulleyCtx.lineTo(pullX, pullY);
    pulleyCtx.stroke();

    pulleyCtx.fillStyle = "#5d6d7e";
    pulleyCtx.fillRect(left - 16, blockY + 16, (strands - 1) * gap + 32, 12);
    const crateW = 70 + pulleyState.loadN / 5;
    const crateX = left + ((strands - 1) * gap) / 2 - crateW / 2;
    pulleyCtx.fillStyle = "#c45c26";
    pulleyCtx.fillRect(crateX, blockY + 36, crateW, 48);
    pulleyCtx.fillStyle = "#fff7ef";
    pulleyCtx.font = "700 16px Segoe UI, sans-serif";
    pulleyCtx.fillText(`${pulleyState.loadN} N`, crateX + 12, blockY + 66);
    drawPullHandle(pullX, pullY);
  }

  pulleyCtx.fillStyle = "#5b6b7c";
  pulleyCtx.font = "600 15px Segoe UI, sans-serif";
  pulleyCtx.fillText(
    `${pulleyCount()} pulley${pulleyCount() === 1 ? "" : "s"} · ${strands} supporting strand${strands === 1 ? "" : "s"} · raise ${formatPulleyM(pulleyState.rise)}`,
    28,
    36
  );
}

function pulleyNoticeText() {
  if (pulleyState.strands === 1) {
    return "One pulley and one supporting strand change the direction of the pull. The effort force matches the load, and the rope moves the same distance as the load.";
  }
  return `${pulleyState.strands} strands share the load, so the mechanical advantage is ${pulleyState.strands.toFixed(2)}. You pull with less force, and you pull the rope ${pulleyState.strands} times as far as the load rises.`;
}

function limitText() {
  const parts = [`Raise the ${formatPulleyN(pulleyState.loadN)} load ${formatPulleyM(pulleyState.rise)}.`];
  if (pulleyState.maxEffort) parts.push(`Effort force at most ${formatPulleyN(pulleyState.maxEffort)}.`);
  if (pulleyState.maxPulleys) parts.push(`Use at most ${pulleyState.maxPulleys} pulley${pulleyState.maxPulleys === 1 ? "" : "s"}.`);
  if (pulleyState.maxRope) parts.push(`Use at most ${formatPulleyM(pulleyState.maxRope)} of rope.`);
  if (!pulleyState.maxEffort && !pulleyState.maxPulleys && !pulleyState.maxRope) {
    parts.push("Choose a pulley setup, then pull the rope.");
  }
  return parts.join(" ");
}

function updatePulleyPanel() {
  const rows = [
    ["Load", formatPulleyN(pulleyState.loadN)],
    ["Pulleys", String(pulleyCount())],
    ["Supporting strands", String(pulleyState.strands)],
    ["Effort force", formatPulleyN(pulleyEffort())],
    ["Mechanical advantage", pulleyState.strands.toFixed(2)],
    ["Load rises", formatPulleyM(pulleyState.rise)],
    ["Rope pulled", formatPulleyM(ropePull())],
  ];
  if (pulleyState.maxRope) rows.push(["Rope allowed", formatPulleyM(pulleyState.maxRope)]);
  if (pulleyState.maxPulleys) rows.push(["Pulleys allowed", String(pulleyState.maxPulleys)]);
  pulleyReadout.innerHTML = rows
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("");
  pulleyStageMath.innerHTML = [
    ["Effort force", formatPulleyN(pulleyEffort())],
    ["Mechanical advantage", pulleyState.strands.toFixed(2)],
    ["Load rises", formatPulleyM(pulleyState.rise)],
    ["Rope pulled", formatPulleyM(ropePull())],
  ]
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("");
  pulleyEquation.textContent =
    `Effort force = ${formatPulleyN(pulleyState.loadN)} ÷ ${pulleyState.strands} = ${formatPulleyN(pulleyEffort())}. ` +
    `To raise the load ${formatPulleyM(pulleyState.rise)}, pull ${formatPulleyM(ropePull())} of rope.`;
  pulleyNotice.textContent = pulleyNoticeText();
  pulleyLimitText.textContent = limitText();
  pulleyLoadHelp.textContent = pulleyState.lockLoad
    ? "This job sets the load. Choose a pulley setup that stays inside the job limits."
    : "Choose how heavy the crate is. A heavier load needs more effort, unless more rope strands share the load.";
}

function renderPulley() {
  updatePulleyPanel();
  drawPulleyScene();
}

function buildPulleyChoices() {
  pulleyLoadChoices.innerHTML = "";
  const loads = pulleyState.lockLoad
    ? [{ n: pulleyState.loadN, name: "Job load", detail: `${pulleyState.loadN} N` }]
    : PULLEY_LOADS.filter((load) => load.n !== 40 && load.n !== 80);
  for (const load of loads) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice" + (load.n === pulleyState.loadN ? " is-active" : "");
    button.disabled = pulleyState.lockLoad;
    button.innerHTML = `<strong>${load.name}</strong><span>${load.detail}</span>`;
    button.addEventListener("click", () => {
      if (pulleyState.lockLoad) return;
      pulleyState.loadN = load.n;
      stopPulleyAnimation();
      buildPulleyChoices();
      renderPulley();
    });
    pulleyLoadChoices.appendChild(button);
  }

  strandChoices.innerHTML = "";
  for (const strand of STRANDS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice" + (strand.n === pulleyState.strands ? " is-active" : "");
    button.innerHTML = `<strong>${strand.name}</strong><span>${strand.detail}</span>`;
    button.addEventListener("click", () => {
      pulleyState.strands = strand.n;
      stopPulleyAnimation();
      buildPulleyChoices();
      renderPulley();
    });
    strandChoices.appendChild(button);
  }
}

function stopPulleyAnimation() {
  pulleyState.anim = null;
  pulleyState.lift = 0;
  pullBtn.disabled = false;
  pullBtn.textContent = "Pull the rope";
}

function startPull() {
  if (pulleyState.anim) return;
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

function snapshotJob() {
  return {
    loadN: pulleyState.loadN,
    strands: pulleyState.strands,
    rise: pulleyState.rise,
    lockLoad: pulleyState.lockLoad,
    maxPulleys: pulleyState.maxPulleys,
    maxRope: pulleyState.maxRope,
    maxEffort: pulleyState.maxEffort,
  };
}

pullBtn.addEventListener("click", startPull);
pulleyResetBtn.addEventListener("click", () => {
  const start = pulleyState.jobStart || {
    loadN: 50,
    strands: 2,
    rise: 0.2,
    lockLoad: false,
    maxPulleys: 0,
    maxRope: 0,
    maxEffort: 0,
  };
  Object.assign(pulleyState, start);
  stopPulleyAnimation();
  buildPulleyChoices();
  renderPulley();
});

buildPulleyChoices();
renderPulley();

window.pulleyLab = {
  refresh() {
    buildPulleyChoices();
    renderPulley();
  },
  applySetup(setup) {
    stopPulleyAnimation();
    pulleyState.loadN = setup.loadN;
    pulleyState.strands = setup.strands || 1;
    pulleyState.rise = setup.rise || 0.2;
    pulleyState.lockLoad = Boolean(setup.lockLoad);
    pulleyState.maxPulleys = setup.maxPulleys || 0;
    pulleyState.maxRope = setup.maxRope || 0;
    pulleyState.maxEffort = setup.maxEffort || 0;
    pulleyState.jobStart = snapshotJob();
    buildPulleyChoices();
    renderPulley();
  },
  clearJob() {
    pulleyState.loadN = 50;
    pulleyState.strands = 2;
    pulleyState.lockLoad = false;
    pulleyState.maxPulleys = 0;
    pulleyState.maxRope = 0;
    pulleyState.maxEffort = 0;
    pulleyState.rise = 0.2;
    pulleyState.jobStart = null;
    buildPulleyChoices();
    renderPulley();
  },
  getState() {
    return {
      loadN: pulleyState.loadN,
      strands: pulleyState.strands,
      pulleys: pulleyCount(),
      effortForce: pulleyEffort(),
      mechanicalAdvantage: pulleyState.strands,
      loadRise: pulleyState.rise,
      ropePull: ropePull(),
    };
  },
};
