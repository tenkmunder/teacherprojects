const worldCanvas = document.getElementById("worldCanvas");
const worldCtx = worldCanvas.getContext("2d");
const worldView = document.getElementById("worldView");
const operateView = document.getElementById("operateView");
const worldHint = document.getElementById("worldHint");
const operateBtn = document.getElementById("operateBtn");
const leaveBtn = document.getElementById("leaveBtn");

const ROOM = {
  left: 36,
  top: 36,
  right: 924,
  bottom: 524,
};

const BENCH = { x: 560, y: 210, w: 250, h: 78 };
const SHELF = { x: 78, y: 86, w: 150, h: 54 };
const CRATES = { x: 96, y: 390, w: 120, h: 70 };
const DOOR = { x: 430, y: 500, w: 90, h: 24 };

const player = {
  x: 300,
  y: 430,
  r: 16,
  facing: 1,
  step: 0,
};

const keys = new Set();
const heldPad = new Set();
let walkTarget = null;
let lastTime = 0;
let worldRunning = true;

function nearBench() {
  const cx = clamp(player.x, BENCH.x, BENCH.x + BENCH.w);
  const cy = clamp(player.y, BENCH.y, BENCH.y + BENCH.h);
  return Math.hypot(player.x - cx, player.y - cy) < 58;
}

function blocked(x, y) {
  if (x < ROOM.left + player.r || x > ROOM.right - player.r) return true;
  if (y < ROOM.top + player.r || y > ROOM.bottom - player.r) return true;
  const solids = [BENCH, SHELF, CRATES];
  return solids.some((box) => (
    x > box.x - player.r &&
    x < box.x + box.w + player.r &&
    y > box.y - player.r &&
    y < box.y + box.h + player.r
  ));
}

function tryMove(dx, dy) {
  const nextX = player.x + dx;
  const nextY = player.y + dy;
  if (!blocked(nextX, player.y)) player.x = nextX;
  if (!blocked(player.x, nextY)) player.y = nextY;
  if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
  if (dx !== 0 || dy !== 0) player.step += Math.hypot(dx, dy);
}

function inputVector() {
  let x = 0;
  let y = 0;
  if (keys.has("ArrowLeft") || keys.has("a") || heldPad.has("left")) x -= 1;
  if (keys.has("ArrowRight") || keys.has("d") || heldPad.has("right")) x += 1;
  if (keys.has("ArrowUp") || keys.has("w") || heldPad.has("up")) y -= 1;
  if (keys.has("ArrowDown") || keys.has("s") || heldPad.has("down")) y += 1;
  return { x, y };
}

function updateWorld(dt) {
  const input = inputVector();
  if (input.x || input.y) {
    walkTarget = null;
    const length = Math.hypot(input.x, input.y) || 1;
    tryMove((input.x / length) * 180 * dt, (input.y / length) * 180 * dt);
  } else if (walkTarget) {
    const dx = walkTarget.x - player.x;
    const dy = walkTarget.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      walkTarget = null;
    } else {
      const step = Math.min(dist, 180 * dt);
      const beforeX = player.x;
      const beforeY = player.y;
      tryMove((dx / dist) * step, (dy / dist) * step);
      if (player.x === beforeX && player.y === beforeY) walkTarget = null;
    }
  }

  const ready = nearBench();
  operateBtn.disabled = !ready;
  worldHint.textContent = ready
    ? "You are at the lever bench. Press Operate lever, or press E."
    : "Use the arrow keys, WASD, or tap the floor to walk. Go to the lever bench.";
}

function drawRoom() {
  worldCtx.fillStyle = "#d5e0d4";
  worldCtx.fillRect(0, 0, worldCanvas.width, worldCanvas.height);

  worldCtx.fillStyle = "#c4b49a";
  worldCtx.fillRect(ROOM.left, ROOM.top, ROOM.right - ROOM.left, ROOM.bottom - ROOM.top);

  worldCtx.strokeStyle = "#8d7b63";
  worldCtx.lineWidth = 1;
  for (let y = ROOM.top + 28; y < ROOM.bottom; y += 28) {
    worldCtx.beginPath();
    worldCtx.moveTo(ROOM.left, y);
    worldCtx.lineTo(ROOM.right, y);
    worldCtx.stroke();
  }

  worldCtx.fillStyle = "#6f6254";
  worldCtx.fillRect(ROOM.left - 10, ROOM.top - 10, ROOM.right - ROOM.left + 20, 16);
  worldCtx.fillRect(ROOM.left - 10, ROOM.bottom - 6, ROOM.right - ROOM.left + 20, 16);
  worldCtx.fillRect(ROOM.left - 10, ROOM.top - 10, 16, ROOM.bottom - ROOM.top + 20);
  worldCtx.fillRect(ROOM.right - 6, ROOM.top - 10, 16, ROOM.bottom - ROOM.top + 20);

  worldCtx.fillStyle = "#8aa0b5";
  worldCtx.fillRect(DOOR.x, DOOR.y, DOOR.w, DOOR.h);
  worldCtx.fillStyle = "#f4f7fa";
  worldCtx.font = "700 14px Segoe UI, sans-serif";
  worldCtx.fillText("Door", DOOR.x + 26, DOOR.y + 17);

  worldCtx.fillStyle = "#7d8f78";
  worldCtx.fillRect(SHELF.x, SHELF.y, SHELF.w, SHELF.h);
  worldCtx.fillStyle = "#e7efe4";
  worldCtx.fillText("Parts shelf", SHELF.x + 28, SHELF.y + 32);

  worldCtx.fillStyle = "#c45c26";
  worldCtx.fillRect(CRATES.x, CRATES.y, 52, 52);
  worldCtx.fillRect(CRATES.x + 58, CRATES.y + 16, 52, 52);
  worldCtx.fillStyle = "#fff7ef";
  worldCtx.fillText("Loads", CRATES.x + 8, CRATES.y + 32);

  worldCtx.fillStyle = "#b08958";
  worldCtx.fillRect(BENCH.x, BENCH.y, BENCH.w, BENCH.h);
  worldCtx.fillStyle = "#e0c392";
  worldCtx.fillRect(BENCH.x + 8, BENCH.y + 10, BENCH.w - 16, 16);
  worldCtx.fillStyle = "#5d6d7e";
  worldCtx.beginPath();
  worldCtx.moveTo(BENCH.x + 118, BENCH.y + 48);
  worldCtx.lineTo(BENCH.x + 136, BENCH.y + 68);
  worldCtx.lineTo(BENCH.x + 100, BENCH.y + 68);
  worldCtx.closePath();
  worldCtx.fill();
  worldCtx.fillStyle = "#c45c26";
  worldCtx.fillRect(BENCH.x + 36, BENCH.y + 28, 28, 24);
  worldCtx.strokeStyle = "#1f6feb";
  worldCtx.lineWidth = 3;
  worldCtx.beginPath();
  worldCtx.moveTo(BENCH.x + 196, BENCH.y + 18);
  worldCtx.lineTo(BENCH.x + 196, BENCH.y + 40);
  worldCtx.stroke();
  worldCtx.fillStyle = "#1b2836";
  worldCtx.font = "700 16px Segoe UI, sans-serif";
  worldCtx.fillText("Lever bench", BENCH.x + 78, BENCH.y - 12);

  if (nearBench()) {
    worldCtx.strokeStyle = "#1f6feb";
    worldCtx.lineWidth = 3;
    worldCtx.strokeRect(BENCH.x - 8, BENCH.y - 8, BENCH.w + 16, BENCH.h + 16);
  }
}

function drawPlayer() {
  const bob = Math.sin(player.step / 8) * 1.5;
  worldCtx.fillStyle = "rgba(27, 40, 54, 0.18)";
  worldCtx.beginPath();
  worldCtx.ellipse(player.x, player.y + 16, 14, 6, 0, 0, Math.PI * 2);
  worldCtx.fill();

  worldCtx.fillStyle = "#1f4f86";
  worldCtx.fillRect(player.x - 9, player.y - 2 + bob, 18, 18);
  worldCtx.fillStyle = "#f0c7a4";
  worldCtx.beginPath();
  worldCtx.arc(player.x, player.y - 12 + bob, 10, 0, Math.PI * 2);
  worldCtx.fill();
  worldCtx.fillStyle = "#2c241c";
  worldCtx.fillRect(player.x - 8, player.y - 22 + bob, 16, 7);
  worldCtx.fillStyle = "#1b2836";
  worldCtx.fillRect(player.x + player.facing * 3 - 1, player.y - 14 + bob, 3, 3);
  worldCtx.fillStyle = "#3d4c5c";
  worldCtx.fillRect(player.x - 8, player.y + 14, 6, 8);
  worldCtx.fillRect(player.x + 2, player.y + 14, 6, 8);
}

function drawWorld() {
  drawRoom();
  drawPlayer();
}

function enterOperate() {
  if (!nearBench()) return;
  worldRunning = false;
  walkTarget = null;
  keys.clear();
  heldPad.clear();
  worldView.hidden = true;
  operateView.hidden = false;
  document.getElementById("leverCanvas").focus();
  if (window.leverLab && window.leverLab.refresh) window.leverLab.refresh();
}

function leaveOperate() {
  operateView.hidden = true;
  worldView.hidden = false;
  worldRunning = true;
  worldCanvas.focus();
  lastTime = performance.now();
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  if (worldRunning) {
    updateWorld(dt);
    drawWorld();
  }
  requestAnimationFrame(loop);
}

function canvasPoint(event) {
  const rect = worldCanvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * worldCanvas.width,
    y: ((event.clientY - rect.top) / rect.height) * worldCanvas.height,
  };
}

worldCanvas.addEventListener("pointerdown", (event) => {
  worldCanvas.focus();
  const point = canvasPoint(event);
  if (nearBench() && point.x > BENCH.x && point.x < BENCH.x + BENCH.w && point.y > BENCH.y && point.y < BENCH.y + BENCH.h) {
    enterOperate();
    return;
  }
  walkTarget = point;
});

window.addEventListener("keydown", (event) => {
  if (!worldRunning) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", " "].includes(key) || event.key === " ") {
    event.preventDefault();
  }
  keys.add(key);
  if ((event.key === "e" || event.key === "E" || event.key === "Enter") && nearBench()) enterOperate();
});

window.addEventListener("keyup", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.delete(key);
});

document.querySelectorAll(".walk-pad button").forEach((button) => {
  const dir = button.dataset.dir;
  const start = (event) => {
    event.preventDefault();
    heldPad.add(dir);
    button.classList.add("is-held");
  };
  const stop = () => {
    heldPad.delete(dir);
    button.classList.remove("is-held");
  };
  button.addEventListener("pointerdown", start);
  button.addEventListener("pointerup", stop);
  button.addEventListener("pointerleave", stop);
  button.addEventListener("pointercancel", stop);
});

operateBtn.addEventListener("click", enterOperate);
leaveBtn.addEventListener("click", leaveOperate);

worldCanvas.focus();
requestAnimationFrame(loop);

window.leverWorld = {
  getPlayer() {
    return { x: player.x, y: player.y, nearBench: nearBench(), operating: !worldRunning };
  },
  placeAtBench() {
    player.x = BENCH.x + BENCH.w / 2;
    player.y = BENCH.y + BENCH.h + player.r + 8;
  },
};
