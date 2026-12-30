(function () {
const CREW_KEY = "machine-workshop-crew";

const HAIR_COLOURS = [
  { id: "black", name: "Black", value: "#1b1714" },
  { id: "brown", name: "Brown", value: "#6a4328" },
  { id: "blonde", name: "Blonde", value: "#d7b15a" },
  { id: "red", name: "Red", value: "#b5522a" },
  { id: "silver", name: "Silver", value: "#c5ced6" },
];

const SHIRT_COLOURS = [
  { id: "blue", name: "Blue", value: "#1f6feb" },
  { id: "red", name: "Red", value: "#c44536" },
  { id: "green", name: "Green", value: "#2f8f5b" },
  { id: "gold", name: "Gold", value: "#d39a2a" },
  { id: "white", name: "White", value: "#e8eef4" },
  { id: "navy", name: "Navy", value: "#243b67" },
];

const PANT_COLOURS = [
  { id: "navy", name: "Navy", value: "#243044" },
  { id: "black", name: "Black", value: "#1c1f24" },
  { id: "khaki", name: "Khaki", value: "#b59a6a" },
  { id: "grey", name: "Grey", value: "#6d7782" },
  { id: "green", name: "Green", value: "#3d5a45" },
];

const DEFAULT_CREW = {
  name: "",
  gender: "female",
  hair: "brown",
  shirt: "blue",
  pants: "navy",
  introSeen: false,
};

const createView = document.getElementById("createView");
const createForm = document.getElementById("createForm");
const createPreview = document.getElementById("createPreview");
const createPreviewCtx = createPreview.getContext("2d");
const createPreviewName = document.getElementById("createPreviewName");
const createEyebrow = document.getElementById("createEyebrow");
const createTitle = document.getElementById("createTitle");
const createHelp = document.getElementById("createHelp");
const crewNameInput = document.getElementById("crewName");
const genderChoices = document.getElementById("genderChoices");
const hairChoices = document.getElementById("hairChoices");
const shirtChoices = document.getElementById("shirtChoices");
const pantChoices = document.getElementById("pantChoices");
const keepCrewBtn = document.getElementById("keepCrewBtn");

const draft = { ...DEFAULT_CREW };
let savedCrew = loadCrew();
let onCrewReady = null;

function colourValue(list, id) {
  const match = list.find((item) => item.id === id);
  return match ? match.value : list[0].value;
}

function loadCrew() {
  try {
    const saved = JSON.parse(localStorage.getItem(CREW_KEY) || "null");
    if (!saved || typeof saved !== "object") return null;
    const name = String(saved.name || "").trim().slice(0, 16);
    if (!name) return null;
    return {
      name,
      gender: saved.gender === "male" ? "male" : "female",
      hair: HAIR_COLOURS.some((item) => item.id === saved.hair) ? saved.hair : DEFAULT_CREW.hair,
      shirt: SHIRT_COLOURS.some((item) => item.id === saved.shirt) ? saved.shirt : DEFAULT_CREW.shirt,
      pants: PANT_COLOURS.some((item) => item.id === saved.pants) ? saved.pants : DEFAULT_CREW.pants,
      introSeen: Boolean(saved.introSeen),
    };
  } catch (error) {
    return null;
  }
}

function saveCrew() {
  localStorage.setItem(CREW_KEY, JSON.stringify(savedCrew));
}

function currentLook() {
  const source = savedCrew || draft;
  return {
    name: source.name || "Crew",
    gender: source.gender,
    hair: colourValue(HAIR_COLOURS, source.hair),
    shirt: colourValue(SHIRT_COLOURS, source.shirt),
    pants: colourValue(PANT_COLOURS, source.pants),
  };
}

function drawCrewMember(ctx, x, y, look, facing, step, scale) {
  const size = scale || 1;
  const bob = Math.sin((step || 0) / 8) * 1.5 * size;
  const dir = facing < 0 ? -1 : 1;
  const female = look.gender === "female";

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);

  ctx.fillStyle = "rgba(8, 16, 32, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 16, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = look.pants;
  ctx.fillRect(-8, 8, 6, 14);
  ctx.fillRect(2, 8, 6, 14);

  ctx.fillStyle = look.shirt;
  if (female) {
    ctx.beginPath();
    ctx.moveTo(-9, -2 + bob);
    ctx.lineTo(9, -2 + bob);
    ctx.lineTo(12, 16 + bob);
    ctx.lineTo(-12, 16 + bob);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(-12, -2 + bob, 24, 18);
  }

  ctx.fillStyle = "#f0c7a4";
  ctx.beginPath();
  ctx.arc(0, -12 + bob, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = look.hair;
  if (female) {
    ctx.beginPath();
    ctx.arc(0, -14 + bob, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-11, -14 + bob, 5, 16);
    ctx.fillRect(6, -14 + bob, 5, 16);
  } else {
    ctx.fillRect(-9, -22 + bob, 18, 8);
    ctx.fillRect(-10, -16 + bob, 4, 6);
    ctx.fillRect(6, -16 + bob, 4, 6);
  }

  ctx.fillStyle = "#1b2836";
  ctx.fillRect(dir * 3 - 1, -14 + bob, 3, 3);

  ctx.restore();
}

function drawNamePlate(ctx, x, y, name) {
  const label = name || "Crew";
  ctx.font = "700 12px Segoe UI, sans-serif";
  const width = Math.max(36, ctx.measureText(label).width + 12);
  const left = x - width / 2;
  const top = y - 62;
  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.strokeStyle = "#1f6feb";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(left, top, width, 18, 8);
  else ctx.rect(left, top, width, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1b2836";
  ctx.textAlign = "center";
  ctx.fillText(label, x, top + 13);
  ctx.textAlign = "left";
}

function drawPreview() {
  const look = {
    name: draft.name.trim() || "Crew",
    gender: draft.gender,
    hair: colourValue(HAIR_COLOURS, draft.hair),
    shirt: colourValue(SHIRT_COLOURS, draft.shirt),
    pants: colourValue(PANT_COLOURS, draft.pants),
  };
  createPreviewCtx.fillStyle = "#10203a";
  createPreviewCtx.fillRect(0, 0, createPreview.width, createPreview.height);
  createPreviewCtx.fillStyle = "#1b3358";
  createPreviewCtx.fillRect(18, 250, 244, 18);
  drawCrewMember(createPreviewCtx, 140, 210, look, 1, 0, 3.2);
  drawNamePlate(createPreviewCtx, 140, 128, look.name);
  createPreviewName.textContent = look.name;
}

function renderGender() {
  genderChoices.innerHTML = "";
  [
    { id: "female", name: "Female", detail: "Longer hair" },
    { id: "male", name: "Male", detail: "Shorter hair" },
  ].forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice" + (draft.gender === item.id ? " is-active" : "");
    button.innerHTML = `<strong>${item.name}</strong><span>${item.detail}</span>`;
    button.addEventListener("click", () => {
      draft.gender = item.id;
      renderGender();
      drawPreview();
    });
    genderChoices.appendChild(button);
  });
}

function renderSwatches(root, list, key) {
  root.innerHTML = "";
  list.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch-btn" + (draft[key] === item.id ? " is-active" : "");
    button.style.background = item.value;
    button.title = item.name;
    button.setAttribute("aria-label", item.name);
    button.addEventListener("click", () => {
      draft[key] = item.id;
      renderSwatches(root, list, key);
      drawPreview();
    });
    root.appendChild(button);
  });
}

function fillDraft(source) {
  draft.name = source.name || "";
  draft.gender = source.gender || DEFAULT_CREW.gender;
  draft.hair = source.hair || DEFAULT_CREW.hair;
  draft.shirt = source.shirt || DEFAULT_CREW.shirt;
  draft.pants = source.pants || DEFAULT_CREW.pants;
  crewNameInput.value = draft.name;
  renderGender();
  renderSwatches(hairChoices, HAIR_COLOURS, "hair");
  renderSwatches(shirtChoices, SHIRT_COLOURS, "shirt");
  renderSwatches(pantChoices, PANT_COLOURS, "pants");
  drawPreview();
}

function showCreate(options) {
  const opts = options || {};
  savedCrew = loadCrew();
  fillDraft(savedCrew || DEFAULT_CREW);
  createView.hidden = false;
  keepCrewBtn.hidden = !opts.allowKeep || !savedCrew;
  if (opts.restart) {
    createEyebrow.textContent = "Restart";
    createTitle.textContent = "Keep this crew member or remake the look";
    createHelp.textContent = "The jobs start over. You can keep the same name and colours, or make a new character.";
  } else if (savedCrew) {
    createEyebrow.textContent = "Welcome back";
    createTitle.textContent = "Continue with this crew member";
    createHelp.textContent = "Keep this look, or remake the character before you walk the station.";
  } else {
    createEyebrow.textContent = "Crew sign-in";
    createTitle.textContent = "Make your station crew member";
    createHelp.textContent = "Choose a look and a name. The name plate follows you through the station.";
  }
  crewNameInput.focus();
}

function hideCreate() {
  createView.hidden = true;
}

function finishCrew(keepExisting) {
  if (keepExisting && savedCrew) {
    hideCreate();
    if (onCrewReady) onCrewReady(savedCrew, { remade: false });
    return;
  }
  const name = crewNameInput.value.trim().slice(0, 16);
  if (!name) {
    crewNameInput.focus();
    createHelp.textContent = "Type a name for the name plate, then press Start.";
    return;
  }
  savedCrew = {
    name,
    gender: draft.gender,
    hair: draft.hair,
    shirt: draft.shirt,
    pants: draft.pants,
    introSeen: false,
  };
  saveCrew();
  hideCreate();
  if (onCrewReady) onCrewReady(savedCrew, { remade: true });
}

crewNameInput.addEventListener("input", () => {
  draft.name = crewNameInput.value;
  drawPreview();
});

createForm.addEventListener("submit", (event) => {
  event.preventDefault();
  finishCrew(false);
});

keepCrewBtn.addEventListener("click", () => finishCrew(true));

window.stationCrew = {
  load: loadCrew,
  get() {
    return savedCrew || loadCrew();
  },
  look: currentLook,
  draw: drawCrewMember,
  drawNamePlate,
  markIntroSeen() {
    if (!savedCrew) savedCrew = loadCrew();
    if (!savedCrew) return;
    savedCrew.introSeen = true;
    saveCrew();
  },
  showCreate,
  hideCreate,
  onReady(handler) {
    onCrewReady = handler;
  },
};
})();
