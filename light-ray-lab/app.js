const MEDIUMS = [
  { id: "air", name: "Air", n: 1.0, color: "#9fd0ff", deep: "#6fb4f0" },
  { id: "water", name: "Water", n: 1.33, color: "#2f86c9", deep: "#1d679f" },
  { id: "ice", name: "Ice", n: 1.31, color: "#b9e4f5", deep: "#7ec4dc" },
  { id: "glass", name: "Glass", n: 1.52, color: "#8fd0c8", deep: "#5aa89f" },
  { id: "acrylic", name: "Acrylic", n: 1.49, color: "#c7b7f0", deep: "#9580d4" },
  { id: "oil", name: "Vegetable oil", n: 1.47, color: "#e0c15a", deep: "#c49a2a" },
  { id: "diamond", name: "Diamond", n: 2.42, color: "#d7e7ff", deep: "#9eb6e0" },
];

const SURFACES = [
  { id: "mirror", name: "Mirror", detail: "Smooth and shiny", scatter: 0, specularity: 1 },
  { id: "polished", name: "Polished", detail: "Mostly shiny", scatter: 0.18, specularity: 0.82 },
  { id: "matte", name: "Matte", detail: "Soft and dull", scatter: 0.7, specularity: 0.28 },
  { id: "rough", name: "Rough", detail: "Bumpy finish", scatter: 1, specularity: 0.08 },
];

const canvas = document.getElementById("labCanvas");
const ctx = canvas.getContext("2d");
const readout = document.getElementById("readout");
const noticeText = document.getElementById("noticeText");
const stageHint = document.getElementById("stageHint");
const surfaceChoices = document.getElementById("surfaceChoices");
const mediumTop = document.getElementById("mediumTop");
const mediumBottom = document.getElementById("mediumBottom");
const incidenceSlider = document.getElementById("incidenceSlider");
const incidenceValue = document.getElementById("incidenceValue");
const showScatter = document.getElementById("showScatter");

const state = {
  mode: "reflection",
  surfaceId: "mirror",
  topId: "air",
  bottomId: "water",
  incidenceDeg: 40,
  showScatter: true,
  dragging: false,
  source: { x: 250, y: 150 },
};

const layout = {
  width: 960,
  height: 620,
  hitX: 480,
  surfaceY: 360,
};

function mediumById(id) {
  return MEDIUMS.find((item) => item.id === id);
}

function surfaceById(id) {
  return SURFACES.find((item) => item.id === id);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad) {
  return (rad * 180) / Math.PI;
}

function formatAngle(value) {
  return `${value.toFixed(1)}°`;
}

function contrastText(hex) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.62 ? "#12324d" : "#f4fbff";
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * layout.width,
    y: ((event.clientY - rect.top) / rect.height) * layout.height,
  };
}

function reflectionIncidence() {
  const dx = layout.hitX - state.source.x;
  const dy = layout.surfaceY - state.source.y;
  return clamp(radToDeg(Math.atan2(Math.abs(dx), Math.abs(dy))), 0, 85);
}

function sourceFromIncidence(angleDeg, fromLeft = true) {
  const distance = 250;
  const radians = degToRad(angleDeg);
  const dx = Math.sin(radians) * distance;
  const dy = Math.cos(radians) * distance;
  return {
    x: fromLeft ? layout.hitX - dx : layout.hitX + dx,
    y: layout.surfaceY - dy,
  };
}

function refractedAngle(n1, n2, incidenceDeg) {
  const sine = (n1 / n2) * Math.sin(degToRad(incidenceDeg));
  if (Math.abs(sine) > 1) {
    return null;
  }
  return radToDeg(Math.asin(sine));
}

function criticalAngle(n1, n2) {
  if (n1 <= n2) {
    return null;
  }
  return radToDeg(Math.asin(n2 / n1));
}

function rayEndpoint(origin, angleFromNormal, length, downward) {
  const radians = degToRad(angleFromNormal);
  const direction = origin.x <= layout.hitX || state.mode === "refraction" ? 1 : -1;
  const signed = state.mode === "reflection"
    ? (state.source.x <= layout.hitX ? 1 : -1)
    : direction;
  return {
    x: origin.x + signed * Math.sin(radians) * length,
    y: origin.y + (downward ? 1 : -1) * Math.cos(radians) * length,
  };
}

function drawArrow(from, to, color, width = 4) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const head = 14;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - ux * head - uy * 7, to.y - uy * head + ux * 7);
  ctx.lineTo(to.x - ux * head + uy * 7, to.y - uy * head - ux * 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLabel(text, x, y, color) {
  ctx.save();
  ctx.font = "600 16px Segoe UI, Noto Sans, sans-serif";
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawAngleArc(center, start, end, radius, color, label, labelOffset = 18) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, start, end, end < start);
  ctx.stroke();

  const mid = (start + end) / 2;
  const lx = center.x + Math.cos(mid) * (radius + labelOffset);
  const ly = center.y + Math.sin(mid) * (radius + labelOffset);
  ctx.font = "700 15px Segoe UI, Noto Sans, sans-serif";
  ctx.fillText(label, lx - 12, ly + 5);
  ctx.restore();
}

function drawSun(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffd15a";
  for (let i = 0; i < 10; i += 1) {
    ctx.rotate((Math.PI * 2) / 10);
    ctx.fillRect(-2, -34, 4, 12);
  }
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 24);
  glow.addColorStop(0, "#fff4c2");
  glow.addColorStop(1, "#f0a202");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawNormal() {
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "rgba(220, 230, 240, 0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(layout.hitX, 70);
  ctx.lineTo(layout.hitX, layout.height - 40);
  ctx.stroke();
  ctx.restore();
  drawLabel("Normal", layout.hitX + 10, 88, "#d7e3ef");
}

function drawReflectionScene() {
  const surface = surfaceById(state.surfaceId);
  const incidence = reflectionIncidence();
  const hit = { x: layout.hitX, y: layout.surfaceY };
  const incomingSide = state.source.x <= layout.hitX ? -1 : 1;

  const sky = ctx.createLinearGradient(0, 0, 0, layout.surfaceY);
  sky.addColorStop(0, "#7eb6ea");
  sky.addColorStop(1, "#d7ecff");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, layout.width, layout.surfaceY);

  if (surface.id === "mirror") {
    const metal = ctx.createLinearGradient(0, layout.surfaceY, 0, layout.height);
    metal.addColorStop(0, "#d9e2ea");
    metal.addColorStop(0.2, "#8ea0b0");
    metal.addColorStop(1, "#4d5d6b");
    ctx.fillStyle = metal;
  } else if (surface.id === "polished") {
    ctx.fillStyle = "#7f8d99";
  } else if (surface.id === "matte") {
    ctx.fillStyle = "#c4b39a";
  } else {
    ctx.fillStyle = "#8a7358";
  }
  ctx.fillRect(0, layout.surfaceY, layout.width, layout.height - layout.surfaceY);

  if (surface.id === "rough") {
    ctx.strokeStyle = "#6d5840";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, layout.surfaceY);
    for (let x = 0; x <= layout.width; x += 18) {
      ctx.lineTo(x, layout.surfaceY + ((x / 18) % 2 === 0 ? 7 : -5));
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = surface.id === "mirror" ? "#f4f7fa" : "#5c5044";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, layout.surfaceY);
    ctx.lineTo(layout.width, layout.surfaceY);
    ctx.stroke();
  }

  drawNormal();
  drawSun(state.source.x, state.source.y);
  drawArrow(state.source, hit, "#f0b429", 5);

  const reflectedEnd = {
    x: hit.x - incomingSide * Math.sin(degToRad(incidence)) * 250,
    y: hit.y - Math.cos(degToRad(incidence)) * 250,
  };

  if (surface.specularity > 0.15) {
    ctx.globalAlpha = surface.specularity;
    drawArrow(hit, reflectedEnd, "#4ea2ff", 5);
    ctx.globalAlpha = 1;
  }

  if (state.showScatter && surface.scatter > 0) {
    const rays = Math.round(5 + surface.scatter * 9);
    for (let i = 0; i < rays; i += 1) {
      const spread = -78 + (156 * i) / (rays - 1);
      const wobble = Math.sin(i * 12.9898 + incidence) * 10 * surface.scatter;
      const angle = clamp(spread + wobble, -84, 84);
      const length = 90 + surface.scatter * 50;
      const end = {
        x: hit.x + Math.sin(degToRad(angle)) * length,
        y: hit.y - Math.cos(degToRad(angle)) * length,
      };
      ctx.globalAlpha = 0.28 + surface.scatter * 0.35;
      drawArrow(hit, end, "#ffe08a", 2);
    }
    ctx.globalAlpha = 1;
  }

  const normalUp = -Math.PI / 2;
  const incidentAngle = Math.atan2(state.source.y - hit.y, state.source.x - hit.x);
  const reflectedAngle = Math.atan2(reflectedEnd.y - hit.y, reflectedEnd.x - hit.x);
  drawAngleArc(hit, incidentAngle, normalUp, 54, "#f0b429", `${Math.round(incidence)}°`);
  if (surface.specularity > 0.15) {
    drawAngleArc(hit, normalUp, reflectedAngle, 78, "#4ea2ff", `${Math.round(incidence)}°`);
  }

  drawLabel("i", hit.x + incomingSide * -78, hit.y - 70, "#f0b429");
  if (surface.specularity > 0.15) {
    drawLabel("r", hit.x + incomingSide * 70, hit.y - 92, "#4ea2ff");
  }
}

function drawRefractionScene() {
  const top = mediumById(state.topId);
  const bottom = mediumById(state.bottomId);
  const incidence = state.incidenceDeg;
  const refraction = refractedAngle(top.n, bottom.n, incidence);
  const hit = { x: layout.hitX, y: layout.surfaceY };
  const source = sourceFromIncidence(incidence, true);

  ctx.fillStyle = top.color;
  ctx.fillRect(0, 0, layout.width, layout.surfaceY);
  ctx.fillStyle = bottom.deep;
  ctx.fillRect(0, layout.surfaceY, layout.width, layout.height - layout.surfaceY);

  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(0, layout.surfaceY - 3, layout.width, 6);

  const topText = contrastText(top.color);
  const bottomText = contrastText(bottom.deep);
  drawLabel(top.name, 24, 36, topText);
  drawLabel(`n = ${top.n.toFixed(2)}`, 24, 58, topText);
  drawLabel(bottom.name, 24, layout.surfaceY + 36, bottomText);
  drawLabel(`n = ${bottom.n.toFixed(2)}`, 24, layout.surfaceY + 58, bottomText);

  drawNormal();
  drawSun(source.x, source.y);
  drawArrow(source, hit, "#f0b429", 5);

  const reflectedEnd = {
    x: hit.x + Math.sin(degToRad(incidence)) * 230,
    y: hit.y - Math.cos(degToRad(incidence)) * 230,
  };
  drawArrow(hit, reflectedEnd, "#4ea2ff", refraction === null ? 6 : 4);

  if (refraction !== null) {
    const refractedEnd = {
      x: hit.x + Math.sin(degToRad(refraction)) * 240,
      y: hit.y + Math.cos(degToRad(refraction)) * 240,
    };
    drawArrow(hit, refractedEnd, "#ef6bb3", 5);
    drawAngleArc(
      hit,
      Math.PI / 2,
      Math.atan2(refractedEnd.y - hit.y, refractedEnd.x - hit.x),
      70,
      "#ef6bb3",
      `${Math.round(refraction)}°`
    );
  } else {
    drawLabel("Total internal reflection", hit.x + 28, hit.y + 48, bottomText);
  }

  drawAngleArc(
    hit,
    Math.atan2(source.y - hit.y, source.x - hit.x),
    -Math.PI / 2,
    52,
    "#f0b429",
    `${Math.round(incidence)}°`
  );
  drawAngleArc(
    hit,
    -Math.PI / 2,
    Math.atan2(reflectedEnd.y - hit.y, reflectedEnd.x - hit.x),
    86,
    "#4ea2ff",
    `${Math.round(incidence)}°`
  );
}

function setReadout(rows) {
  readout.innerHTML = rows
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("");
}

function updatePanels() {
  if (state.mode === "reflection") {
    const surface = surfaceById(state.surfaceId);
    const incidence = reflectionIncidence();
    setReadout([
      ["Surface", surface.name],
      ["Angle of incidence", formatAngle(incidence)],
      ["Angle of reflection", surface.specularity > 0.15 ? formatAngle(incidence) : "Scattered"],
      ["Law", surface.id === "mirror" ? "Angle i = angle r" : "Depends on the surface"],
    ]);
    noticeText.textContent =
      surface.id === "mirror"
        ? "On a mirror, the angle of incidence equals the angle of reflection. Both angles are measured from the normal, the dashed line perpendicular to the surface."
        : surface.id === "rough"
          ? "A rough surface scatters light in many directions. This is diffuse reflection. You can still picture lots of tiny mirrors, each facing a different way."
          : "A smoother surface keeps more of the light in one reflected beam. A duller surface spreads more of the light out.";
    stageHint.textContent = "Drag the sun to change the angle of incidence.";
  } else {
    const top = mediumById(state.topId);
    const bottom = mediumById(state.bottomId);
    const refraction = refractedAngle(top.n, bottom.n, state.incidenceDeg);
    const critical = criticalAngle(top.n, bottom.n);
    setReadout([
      ["First medium", `${top.name} (n = ${top.n.toFixed(2)})`],
      ["Second medium", `${bottom.name} (n = ${bottom.n.toFixed(2)})`],
      ["Angle of incidence", formatAngle(state.incidenceDeg)],
      ["Angle of reflection", formatAngle(state.incidenceDeg)],
      ["Angle of refraction", refraction === null ? "No refracted ray" : formatAngle(refraction)],
      ["Critical angle", critical === null ? "None for this pair" : formatAngle(critical)],
    ]);
    if (refraction === null) {
      noticeText.textContent =
        "The light is trying to leave a slower medium at a steep angle, so it cannot pass through. All of the ray reflects back. This is total internal reflection.";
    } else if (bottom.n > top.n) {
      noticeText.textContent =
        "When light enters a slower medium, it bends toward the normal. Some light still reflects at the boundary, so you can see both a reflected ray and a refracted ray.";
    } else if (bottom.n < top.n) {
      noticeText.textContent =
        "When light enters a faster medium, it bends away from the normal. If the angle gets large enough, the refracted ray disappears and total internal reflection begins.";
    } else {
      noticeText.textContent =
        "The two mediums have the same refractive index, so the ray keeps going in a straight line.";
    }
    stageHint.textContent = "Drag the sun or use the slider to change the angle of incidence.";
  }
}

function draw() {
  ctx.clearRect(0, 0, layout.width, layout.height);
  if (state.mode === "reflection") {
    drawReflectionScene();
  } else {
    drawRefractionScene();
  }
  updatePanels();
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".tab").forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-pressed", String(active));
  });
  const reflectionControls = document.getElementById("reflectionControls");
  const refractionControls = document.getElementById("refractionControls");
  reflectionControls.classList.toggle("hidden", mode !== "reflection");
  refractionControls.classList.toggle("hidden", mode !== "refraction");
  reflectionControls.hidden = mode !== "reflection";
  refractionControls.hidden = mode !== "refraction";
  document.querySelector(".swatch.refracted").parentElement.style.display =
    mode === "refraction" ? "inline-flex" : "none";
  if (mode === "refraction") {
    state.source = sourceFromIncidence(state.incidenceDeg, true);
  }
  draw();
}

function buildControls() {
  surfaceChoices.innerHTML = SURFACES.map(
    (surface) => `
      <button class="choice${surface.id === state.surfaceId ? " is-active" : ""}" type="button" data-surface="${surface.id}">
        <strong>${surface.name}</strong>
        <span>${surface.detail}</span>
      </button>
    `
  ).join("");

  const options = MEDIUMS.map(
    (medium) => `<option value="${medium.id}">${medium.name} (n = ${medium.n.toFixed(2)})</option>`
  ).join("");
  mediumTop.innerHTML = options;
  mediumBottom.innerHTML = options;
  mediumTop.value = state.topId;
  mediumBottom.value = state.bottomId;
}

function resetLab() {
  state.surfaceId = "mirror";
  state.topId = "air";
  state.bottomId = "water";
  state.incidenceDeg = 40;
  state.source = { x: 250, y: 150 };
  state.showScatter = true;
  showScatter.checked = true;
  incidenceSlider.value = "40";
  incidenceValue.textContent = "40°";
  mediumTop.value = state.topId;
  mediumBottom.value = state.bottomId;
  buildControls();
  draw();
}

function moveSource(point) {
  const margin = 36;
  const next = {
    x: clamp(point.x, margin, layout.width - margin),
    y: clamp(point.y, margin, layout.surfaceY - 50),
  };
  if (state.mode === "refraction") {
    const dx = layout.hitX - next.x;
    const dy = layout.surfaceY - next.y;
    state.incidenceDeg = clamp(Math.round(radToDeg(Math.atan2(Math.abs(dx), Math.abs(dy)))), 0, 85);
    state.source = sourceFromIncidence(state.incidenceDeg, next.x <= layout.hitX);
    incidenceSlider.value = String(state.incidenceDeg);
    incidenceValue.textContent = `${state.incidenceDeg}°`;
  } else {
    state.source = next;
  }
  draw();
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => setMode(tab.dataset.mode));
});

surfaceChoices.addEventListener("click", (event) => {
  const button = event.target.closest("[data-surface]");
  if (!button) {
    return;
  }
  state.surfaceId = button.dataset.surface;
  buildControls();
  draw();
});

mediumTop.addEventListener("change", () => {
  state.topId = mediumTop.value;
  draw();
});

mediumBottom.addEventListener("change", () => {
  state.bottomId = mediumBottom.value;
  draw();
});

incidenceSlider.addEventListener("input", () => {
  state.incidenceDeg = Number(incidenceSlider.value);
  incidenceValue.textContent = `${state.incidenceDeg}°`;
  state.source = sourceFromIncidence(state.incidenceDeg, true);
  draw();
});

showScatter.addEventListener("change", () => {
  state.showScatter = showScatter.checked;
  draw();
});

document.getElementById("resetBtn").addEventListener("click", resetLab);

canvas.addEventListener("pointerdown", (event) => {
  state.dragging = true;
  canvas.classList.add("is-dragging");
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch (error) {
    // Some environments cannot capture the pointer; dragging still works.
  }
  moveSource(canvasPoint(event));
});

canvas.addEventListener("pointermove", (event) => {
  if (!state.dragging) {
    return;
  }
  moveSource(canvasPoint(event));
});

function stopDragging(event) {
  state.dragging = false;
  canvas.classList.remove("is-dragging");
  if (event && canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
}

canvas.addEventListener("pointerup", stopDragging);
canvas.addEventListener("pointercancel", stopDragging);

buildControls();
setMode("reflection");
