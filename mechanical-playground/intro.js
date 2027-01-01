(function () {
const introView = document.getElementById("introView");
const introCanvas = document.getElementById("introCanvas");
const introCtx = introCanvas.getContext("2d");
const introEyebrow = document.getElementById("introEyebrow");
const introTitle = document.getElementById("introTitle");
const introText = document.getElementById("introText");
const introSkipBtn = document.getElementById("introSkipBtn");

const SCENES = [
  {
    eyebrow: "Arrival",
    title: "A shuttle in the dark",
    text: "A small shuttle crosses toward Orbital Machine Station. The crew still needs working levers and pulleys.",
    duration: 4.2,
  },
  {
    eyebrow: "Docking",
    title: "The station ring",
    text: "The shuttle lines up with the dock. Each bay ahead is sealed until its machine job is finished.",
    duration: 4.2,
  },
  {
    eyebrow: "Airlock",
    title: "Boots on the deck",
    text: "The airlock opens. Walk the station, finish one job in each bay, and the next door will open.",
    duration: 4.4,
  },
];

let introRunning = false;
let introStart = 0;
let introFrame = 0;
let onIntroDone = null;
const stars = Array.from({ length: 70 }, (_, index) => ({
  x: (index * 97) % 960,
  y: (index * 53) % 540,
  r: 0.6 + (index % 3) * 0.5,
}));

function sceneAt(elapsed) {
  let time = 0;
  for (let i = 0; i < SCENES.length; i += 1) {
    time += SCENES[i].duration;
    if (elapsed < time) return { index: i, local: elapsed - (time - SCENES[i].duration) };
  }
  return { index: SCENES.length - 1, local: SCENES[SCENES.length - 1].duration };
}

function drawStars(shift) {
  introCtx.fillStyle = "#07111f";
  introCtx.fillRect(0, 0, introCanvas.width, introCanvas.height);
  stars.forEach((star) => {
    const x = (star.x + shift) % introCanvas.width;
    introCtx.fillStyle = "rgba(232, 240, 255, 0.85)";
    introCtx.beginPath();
    introCtx.arc(x, star.y, star.r, 0, Math.PI * 2);
    introCtx.fill();
  });
}

function drawStation(x, y, scale) {
  introCtx.save();
  introCtx.translate(x, y);
  introCtx.scale(scale, scale);
  introCtx.strokeStyle = "#8fb4d8";
  introCtx.lineWidth = 10;
  introCtx.beginPath();
  introCtx.arc(0, 0, 92, 0, Math.PI * 2);
  introCtx.stroke();
  introCtx.fillStyle = "#1d3558";
  introCtx.fillRect(-28, -120, 56, 240);
  introCtx.fillRect(-150, -22, 300, 44);
  introCtx.fillStyle = "#79d0ff";
  introCtx.fillRect(-18, -108, 12, 18);
  introCtx.fillRect(8, 86, 12, 18);
  introCtx.fillRect(-136, -10, 18, 12);
  introCtx.fillRect(118, -10, 18, 12);
  introCtx.fillStyle = "#d7e7f7";
  introCtx.beginPath();
  introCtx.arc(0, 0, 18, 0, Math.PI * 2);
  introCtx.fill();
  introCtx.restore();
}

function drawShuttle(x, y, flame) {
  introCtx.fillStyle = "#d9e4ef";
  introCtx.beginPath();
  introCtx.moveTo(x + 54, y);
  introCtx.lineTo(x - 28, y - 16);
  introCtx.lineTo(x - 18, y);
  introCtx.lineTo(x - 28, y + 16);
  introCtx.closePath();
  introCtx.fill();
  introCtx.fillStyle = "#1f6feb";
  introCtx.fillRect(x - 8, y - 6, 16, 12);
  introCtx.fillStyle = flame ? "#f0b429" : "#c45c26";
  introCtx.beginPath();
  introCtx.moveTo(x - 28, y - 8);
  introCtx.lineTo(x - 48 - flame * 8, y);
  introCtx.lineTo(x - 28, y + 8);
  introCtx.closePath();
  introCtx.fill();
}

function drawAirlock(progress) {
  introCtx.fillStyle = "#15243c";
  introCtx.fillRect(0, 0, introCanvas.width, introCanvas.height);
  introCtx.fillStyle = "#243656";
  introCtx.fillRect(180, 70, 600, 400);
  introCtx.fillStyle = "#0d1728";
  const door = 150 * (1 - progress);
  introCtx.fillRect(330, 120, door, 300);
  introCtx.fillRect(630 - door, 120, door, 300);
  introCtx.fillStyle = "#79d0ff";
  introCtx.fillRect(300, 96, 360, 10);
  const look = window.stationCrew ? window.stationCrew.look() : null;
  if (look && window.stationCrew) {
    window.stationCrew.draw(introCtx, 480, 340, look, 1, progress * 20, 2.4);
    window.stationCrew.drawNamePlate(introCtx, 480, 300, look.name);
  }
}

function drawIntro(now) {
  if (!introRunning) return;
  const elapsed = (now - introStart) / 1000;
  const total = SCENES.reduce((sum, scene) => sum + scene.duration, 0);
  if (elapsed >= total) {
    finishIntro();
    return;
  }
  const scene = sceneAt(elapsed);
  const info = SCENES[scene.index];
  introEyebrow.textContent = info.eyebrow;
  introTitle.textContent = info.title;
  introText.textContent = info.text;

  if (scene.index === 0) {
    drawStars(elapsed * 18);
    drawStation(760, 250, 1);
    drawShuttle(120 + scene.local * 90, 300, Math.sin(elapsed * 10) > 0 ? 1 : 0);
  } else if (scene.index === 1) {
    drawStars(80 + elapsed * 8);
    drawStation(500, 250, 1.35);
    drawShuttle(250 + scene.local * 40, 268, 1);
  } else {
    drawAirlock(Math.min(1, scene.local / 3.2));
  }

  introFrame = requestAnimationFrame(drawIntro);
}

function finishIntro() {
  if (!introRunning) return;
  introRunning = false;
  cancelAnimationFrame(introFrame);
  introView.hidden = true;
  if (window.stationCrew) window.stationCrew.markIntroSeen();
  if (onIntroDone) onIntroDone();
}

function startIntro(done) {
  onIntroDone = done;
  introView.hidden = false;
  introRunning = true;
  introStart = performance.now();
  introCanvas.focus();
  introFrame = requestAnimationFrame(drawIntro);
}

introSkipBtn.addEventListener("click", finishIntro);
introCanvas.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    finishIntro();
  }
});

window.stationIntro = {
  start: startIntro,
  skip: finishIntro,
  running() {
    return introRunning;
  },
};
})();
