const worldCanvas = document.getElementById("worldCanvas");
const worldCtx = worldCanvas.getContext("2d");
const worldView = document.getElementById("worldView");
const operateView = document.getElementById("operateView");
const pulleyView = document.getElementById("pulleyView");
const crewCreateView = document.getElementById("createView");
const crewIntroView = document.getElementById("introView");
const worldHint = document.getElementById("worldHint");
const worldSelectName = document.getElementById("worldSelectName");
const worldSelectHow = document.getElementById("worldSelectHow");
const operateBtn = document.getElementById("operateBtn");
const leaveBtn = document.getElementById("leaveBtn");
const pulleyLeaveBtn = document.getElementById("pulleyLeaveBtn");
const stationMap = document.getElementById("stationMap");
const stationMapCtx = stationMap.getContext("2d");

const VIEW_W = 960;
const VIEW_H = 560;
const ROOM_W = 1100;
const ROOM_H = 780;
const WALL = 36;
const DOOR_SPAN = 200;

const ROOMS = [
  { id: "dock", name: "Dock", col: 0, row: 0, kind: "dock" },
  { id: "c1-force", name: "Cargo Bay 1", col: 1, row: 0, kind: "lever", job: 0 },
  { id: "c1-rise", name: "Cargo Bay 2", col: 2, row: 0, kind: "lever", job: 1 },
  { id: "c1-heavy", name: "Cargo Bay 3", col: 3, row: 0, kind: "lever", job: 2 },
  { id: "c2-barrow", name: "Hangar 1", col: 3, row: 1, kind: "lever", job: 3 },
  { id: "c2-close", name: "Hangar 2", col: 2, row: 1, kind: "lever", job: 4 },
  { id: "c2-hands", name: "Hangar 3", col: 1, row: 1, kind: "lever", job: 5 },
  { id: "c3-rod", name: "Lab 1", col: 0, row: 1, kind: "lever", job: 6 },
  { id: "c3-farther", name: "Lab 2", col: 0, row: 2, kind: "lever", job: 7 },
  { id: "c3-quick", name: "Lab 3", col: 1, row: 2, kind: "lever", job: 8 },
  { id: "p-share", name: "Rig Bay 1", col: 2, row: 2, kind: "pulley", job: 9 },
  { id: "p-force", name: "Rig Bay 2", col: 3, row: 2, kind: "pulley", job: 10 },
  { id: "p-rope", name: "Rig Bay 3", col: 3, row: 3, kind: "pulley", job: 11 },
  { id: "p-door", name: "Dock Gate", col: 2, row: 3, kind: "pulley", job: 12 },
  { id: "obs", name: "Observation", col: 1, row: 3, kind: "exit" },
];

const MAP_W = 4 * ROOM_W;
const MAP_H = 4 * ROOM_H;

const player = {
  x: 220,
  y: 420,
  r: 16,
  facing: 1,
  step: 0,
};

const camera = { x: 0, y: 0 };
const keys = new Set();
const heldPad = new Set();
let walkTarget = null;
let lastTime = 0;
let worldRunning = false;
let playStarted = false;

function roomByJob(index) {
  return ROOMS.find((room) => room.job === index);
}

function roomOpen(room) {
  if (room.kind === "dock") return true;
  if (room.kind === "exit") return Boolean(window.workshopGame && window.workshopGame.allDone());
  return Boolean(window.workshopGame && window.workshopGame.bayOpen(room.job));
}

function doorOpenBetween(from, to) {
  if (!roomOpen(from) || !roomOpen(to)) return false;
  if (from.kind === "dock" || to.kind === "dock") return true;
  if (from.kind === "exit" || to.kind === "exit") {
    return Boolean(window.workshopGame && window.workshopGame.allDone());
  }
  const earlier = Math.min(from.job, to.job);
  return Boolean(window.workshopGame && window.workshopGame.doorOpenAfter(earlier));
}

function interior(room) {
  return {
    left: room.col * ROOM_W + WALL,
    right: (room.col + 1) * ROOM_W - WALL,
    top: room.row * ROOM_H + WALL,
    bottom: (room.row + 1) * ROOM_H - WALL,
  };
}

function roomCenter(room) {
  const box = interior(room);
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
}

function stationBox(room) {
  const center = roomCenter(room);
  if (room.kind === "lever") return { x: center.x - 120, y: center.y - 36, w: 240, h: 74 };
  if (room.kind === "pulley") return { x: center.x - 80, y: center.y - 58, w: 160, h: 116 };
  return null;
}

function crateBox(room) {
  const box = interior(room);
  return { x: box.left + 36, y: box.top + 150, w: 110, h: 64 };
}

function doors() {
  const list = [];
  for (let i = 0; i < ROOMS.length - 1; i += 1) {
    const from = ROOMS[i];
    const to = ROOMS[i + 1];
    const open = doorOpenBetween(from, to);
    if (from.row === to.row) {
      const leftRoom = from.col < to.col ? from : to;
      list.push({
        from,
        to,
        open,
        x: (leftRoom.col + 1) * ROOM_W - WALL,
        y: from.row * ROOM_H + ROOM_H / 2 - DOOR_SPAN / 2,
        w: WALL * 2,
        h: DOOR_SPAN,
      });
    } else {
      const topRoom = from.row < to.row ? from : to;
      list.push({
        from,
        to,
        open,
        x: from.col * ROOM_W + ROOM_W / 2 - DOOR_SPAN / 2,
        y: (topRoom.row + 1) * ROOM_H - WALL,
        w: DOOR_SPAN,
        h: WALL * 2,
      });
    }
  }
  return list;
}

function nearBox(box, range) {
  const cx = clamp(player.x, box.x, box.x + box.w);
  const cy = clamp(player.y, box.y, box.y + box.h);
  return Math.hypot(player.x - cx, player.y - cy) < range;
}

function currentRoom() {
  return ROOMS.find((room) => {
    const box = interior(room);
    return player.x >= box.left - 8 && player.x <= box.right + 8 && player.y >= box.top - 8 && player.y <= box.bottom + 8;
  }) || ROOMS[0];
}

function nearbyStation() {
  const room = currentRoom();
  const station = stationBox(room);
  if (station && roomOpen(room) && nearBox(station, 62)) return room.kind;
  const exitDoor = doors().find((door) => door.to.kind === "exit" || door.from.kind === "exit");
  if (exitDoor && exitDoor.open && nearBox(exitDoor, 50)) return "door";
  return null;
}

function insideRect(x, y, left, top, right, bottom) {
  return x >= left && x <= right && y >= top && y <= bottom;
}

function walkable(x, y) {
  const openRooms = ROOMS.filter(roomOpen);
  if (openRooms.some((room) => {
    const box = interior(room);
    return insideRect(x, y, box.left + player.r, box.top + player.r, box.right - player.r, box.bottom - player.r);
  })) {
    return true;
  }
  return doors().some((door) => {
    if (!door.open) return false;
    const pad = player.r + 10;
    if (door.h > door.w) {
      return insideRect(x, y, door.x - pad, door.y + 8, door.x + door.w + pad, door.y + door.h - 8);
    }
    return insideRect(x, y, door.x + 8, door.y - pad, door.x + door.w - 8, door.y + door.h + pad);
  });
}

function hitsSolid(x, y) {
  const solids = [];
  ROOMS.forEach((room) => {
    if (!roomOpen(room)) return;
    const station = stationBox(room);
    if (station) solids.push(station);
    if (room.kind === "lever" || room.kind === "pulley") solids.push(crateBox(room));
  });
  return solids.some((box) => (
    x > box.x - player.r &&
    x < box.x + box.w + player.r &&
    y > box.y - player.r &&
    y < box.y + box.h + player.r
  ));
}

function blocked(x, y) {
  return !walkable(x, y) || hitsSolid(x, y);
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

function followCamera() {
  camera.x = clamp(player.x - VIEW_W / 2, 0, MAP_W - VIEW_W);
  camera.y = clamp(player.y - VIEW_H / 2, 0, MAP_H - VIEW_H);
}

function nextGoalRoom() {
  const job = window.workshopGame && window.workshopGame.currentJob();
  if (!job) return ROOMS.find((room) => room.kind === "exit");
  return roomByJob(window.workshopGame.jobIndex(job));
}

function updateWorld(dt) {
  const input = inputVector();
  if (input.x || input.y) {
    walkTarget = null;
    const length = Math.hypot(input.x, input.y) || 1;
    tryMove((input.x / length) * 190 * dt, (input.y / length) * 190 * dt);
  } else if (walkTarget) {
    const dx = walkTarget.x - player.x;
    const dy = walkTarget.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      walkTarget = null;
    } else {
      const step = Math.min(dist, 190 * dt);
      const beforeX = player.x;
      const beforeY = player.y;
      tryMove((dx / dist) * step, (dy / dist) * step);
      if (player.x === beforeX && player.y === beforeY) walkTarget = null;
    }
  }

  followCamera();

  const station = nearbyStation();
  const room = currentRoom();
  const job = window.workshopGame && window.workshopGame.currentJob();
  const wrongBay = Boolean(job && room.job != null && room.job !== window.workshopGame.jobIndex(job) && station && station !== "door");
  operateBtn.disabled = !station || wrongBay;
  operateBtn.textContent = station === "door"
    ? "Enter the deck"
    : station === "pulley"
      ? "Operate pulleys"
      : station === "lever"
        ? "Operate lever"
        : "Operate";

  if (station === "lever" && !wrongBay) {
    worldHint.textContent = "You are at the lever bench. Press Operate lever, or press E.";
    worldSelectName.textContent = "Lever bench selected";
    worldSelectHow.textContent = "Press E, tap Operate, or tap the bench";
  } else if (station === "pulley" && !wrongBay) {
    worldHint.textContent = "You are at the pulley frame. Press Operate pulleys, or press E.";
    worldSelectName.textContent = "Pulley frame selected";
    worldSelectHow.textContent = "Press E, tap Operate, or tap the frame";
  } else if (wrongBay) {
    worldHint.textContent = "This bay is finished. Walk to the open door and the current job.";
    worldSelectName.textContent = "Bay finished";
    worldSelectHow.textContent = "The current job is farther along the station";
  } else if (station === "door") {
    worldHint.textContent = "The last hatch is open. Press Enter the deck, or press E.";
    worldSelectName.textContent = "Hatch selected";
    worldSelectHow.textContent = "Press E, tap Enter the deck, or tap the hatch";
  } else if (window.workshopGame && window.workshopGame.allDone()) {
    worldHint.textContent = "Every job is finished. Walk through the open hatch to the observation deck.";
    worldSelectName.textContent = "Walking";
    worldSelectHow.textContent = "Arrow keys, WASD, the walk pad, or tap the floor";
  } else if (job) {
    worldHint.textContent = `Walk to ${job.bay}. Finish the job there to open the next door.`;
    worldSelectName.textContent = "Walking";
    worldSelectHow.textContent = "Arrow keys, WASD, the walk pad, or tap the floor";
  }
}

function drawStars() {
  worldCtx.fillStyle = "#07111f";
  worldCtx.fillRect(camera.x, camera.y, VIEW_W, VIEW_H);
  for (let i = 0; i < 80; i += 1) {
    const x = camera.x + ((i * 97) % VIEW_W);
    const y = camera.y + ((i * 53) % VIEW_H);
    worldCtx.fillStyle = "rgba(220, 232, 255, 0.7)";
    worldCtx.fillRect(x, y, 2, 2);
  }
}

function drawRoom(room) {
  const x = room.col * ROOM_W;
  const y = room.row * ROOM_H;
  const open = roomOpen(room);
  worldCtx.fillStyle = open ? "#2a3d5c" : "#1a283c";
  worldCtx.fillRect(x, y, ROOM_W, ROOM_H);
  worldCtx.fillStyle = open ? "#3d5474" : "#24344c";
  worldCtx.fillRect(x + WALL, y + WALL, ROOM_W - WALL * 2, ROOM_H - WALL * 2);
  worldCtx.strokeStyle = open ? "rgba(180, 210, 235, 0.18)" : "rgba(120, 140, 160, 0.12)";
  worldCtx.lineWidth = 1;
  for (let gx = x + WALL + 40; gx < x + ROOM_W - WALL; gx += 40) {
    worldCtx.beginPath();
    worldCtx.moveTo(gx, y + WALL);
    worldCtx.lineTo(gx, y + ROOM_H - WALL);
    worldCtx.stroke();
  }
  for (let gy = y + WALL + 40; gy < y + ROOM_H - WALL; gy += 40) {
    worldCtx.beginPath();
    worldCtx.moveTo(x + WALL, gy);
    worldCtx.lineTo(x + ROOM_W - WALL, gy);
    worldCtx.stroke();
  }

  worldCtx.fillStyle = open ? "#79d0ff" : "#4d647c";
  worldCtx.fillRect(x + 70, y + 48, 70, 18);
  worldCtx.fillRect(x + ROOM_W - 140, y + 48, 70, 18);

  worldCtx.fillStyle = open ? "#e8eef6" : "#8aa0b5";
  worldCtx.font = "700 22px Segoe UI, sans-serif";
  worldCtx.fillText(room.name, x + 56, y + 168);
  if (!open) {
    worldCtx.font = "700 16px Segoe UI, sans-serif";
    worldCtx.fillText("Locked", x + 56, y + 194);
  }

  if (room.kind === "dock") {
    worldCtx.fillStyle = "#8fb4d8";
    worldCtx.fillRect(x + 80, y + 180, 220, 18);
    worldCtx.fillStyle = "#d7e7f7";
    worldCtx.font = "700 16px Segoe UI, sans-serif";
    worldCtx.fillText("Airlock · shuttle dock", x + 96, y + 230);
    worldCtx.fillStyle = "#c9d7e6";
    worldCtx.beginPath();
    worldCtx.moveTo(x + 250, y + 430);
    worldCtx.lineTo(x + 150, y + 400);
    worldCtx.lineTo(x + 170, y + 430);
    worldCtx.lineTo(x + 150, y + 460);
    worldCtx.closePath();
    worldCtx.fill();
    worldCtx.fillStyle = "#9fd0ff";
    worldCtx.fillText("Walk right to Cargo Bay 1", x + 620, y + 400);
  }

  if (room.kind === "exit" && open) {
    worldCtx.fillStyle = "#1b4d3a";
    worldCtx.fillRect(x + 180, y + 220, ROOM_W - 360, 220);
    worldCtx.fillStyle = "#9fe7c2";
    worldCtx.font = "700 20px Segoe UI, sans-serif";
    worldCtx.fillText("Observation deck", x + 250, y + 340);
  }

  const crates = crateBox(room);
  if ((room.kind === "lever" || room.kind === "pulley") && open) {
    worldCtx.fillStyle = "#c45c26";
    worldCtx.fillRect(crates.x, crates.y, 48, 48);
    worldCtx.fillRect(crates.x + 54, crates.y + 14, 48, 48);
    worldCtx.fillStyle = "#fff7ef";
    worldCtx.font = "700 14px Segoe UI, sans-serif";
    worldCtx.fillText("Loads", crates.x + 8, crates.y + 30);
  }

  const station = stationBox(room);
  if (station && room.kind === "lever") {
    worldCtx.fillStyle = open ? "#b08958" : "#6d6254";
    worldCtx.fillRect(station.x, station.y, station.w, station.h);
    worldCtx.fillStyle = "#e0c392";
    worldCtx.fillRect(station.x + 8, station.y + 10, station.w - 16, 16);
    worldCtx.fillStyle = "#5d6d7e";
    worldCtx.beginPath();
    worldCtx.moveTo(station.x + 118, station.y + 46);
    worldCtx.lineTo(station.x + 136, station.y + 66);
    worldCtx.lineTo(station.x + 100, station.y + 66);
    worldCtx.closePath();
    worldCtx.fill();
    worldCtx.fillStyle = "#c45c26";
    worldCtx.fillRect(station.x + 36, station.y + 28, 28, 24);
    worldCtx.fillStyle = "#e8eef6";
    worldCtx.font = "700 16px Segoe UI, sans-serif";
    worldCtx.fillText(open ? "Lever bench" : "Lever bench · locked", station.x + 58, station.y - 10);
  }
  if (station && room.kind === "pulley") {
    worldCtx.fillStyle = "#6f6254";
    worldCtx.fillRect(station.x + 18, station.y, 12, station.h);
    worldCtx.fillRect(station.x + station.w - 30, station.y, 12, station.h);
    worldCtx.fillStyle = "#8d6b3d";
    worldCtx.fillRect(station.x + 12, station.y, station.w - 24, 12);
    worldCtx.strokeStyle = "#8a6a32";
    worldCtx.lineWidth = 3;
    worldCtx.beginPath();
    worldCtx.moveTo(station.x + 70, station.y + 12);
    worldCtx.lineTo(station.x + 70, station.y + 62);
    worldCtx.stroke();
    worldCtx.fillStyle = "#8aa0b0";
    worldCtx.beginPath();
    worldCtx.arc(station.x + 70, station.y + 28, 14, 0, Math.PI * 2);
    worldCtx.fill();
    worldCtx.fillStyle = "#c45c26";
    worldCtx.fillRect(station.x + 56, station.y + 62, 28, 24);
    worldCtx.fillStyle = "#e8eef6";
    worldCtx.font = "700 16px Segoe UI, sans-serif";
    worldCtx.fillText(open ? "Pulley frame" : "Pulley frame · locked", station.x + 8, station.y - 12);
  }

  const here = currentRoom();
  const near = nearbyStation();
  if (station && here === room && (near === "lever" || near === "pulley")) {
    worldCtx.strokeStyle = "#1f6feb";
    worldCtx.lineWidth = 3;
    worldCtx.strokeRect(station.x - 8, station.y - 8, station.w + 16, station.h + 16);
  }
}

function drawDoors() {
  doors().forEach((door) => {
    worldCtx.fillStyle = door.open ? "#3f8f62" : "#8a3b32";
    worldCtx.fillRect(door.x, door.y, door.w, door.h);
    worldCtx.fillStyle = "#f4f7fa";
    worldCtx.font = "700 13px Segoe UI, sans-serif";
    const label = door.open ? "Open" : "Locked";
    if (door.w > door.h) worldCtx.fillText(label, door.x + 22, door.y + 22);
    else worldCtx.fillText(label, door.x + 8, door.y + door.h / 2);
  });
}

function drawPlayer() {
  const look = window.stationCrew ? window.stationCrew.look() : {
    name: "Crew",
    gender: "female",
    hair: "#6a4328",
    shirt: "#1f6feb",
    pants: "#243044",
  };
  if (window.stationCrew) {
    window.stationCrew.draw(worldCtx, player.x, player.y, look, player.facing, player.step, 1);
    window.stationCrew.drawNamePlate(worldCtx, player.x, player.y, look.name);
  }
}

function drawGoalArrow() {
  const goal = nextGoalRoom();
  if (!goal) return;
  const target = roomCenter(goal);
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  if (Math.hypot(dx, dy) < 180) return;
  const angle = Math.atan2(dy, dx);
  const ax = clamp(player.x + Math.cos(angle) * 54, camera.x + 28, camera.x + VIEW_W - 28);
  const ay = clamp(player.y + Math.sin(angle) * 54, camera.y + 28, camera.y + VIEW_H - 28);
  worldCtx.save();
  worldCtx.translate(ax, ay);
  worldCtx.rotate(angle);
  worldCtx.fillStyle = "#f0b429";
  worldCtx.beginPath();
  worldCtx.moveTo(14, 0);
  worldCtx.lineTo(-10, 8);
  worldCtx.lineTo(-10, -8);
  worldCtx.closePath();
  worldCtx.fill();
  worldCtx.restore();
}

function drawWorld() {
  worldCtx.save();
  worldCtx.setTransform(1, 0, 0, 1, 0, 0);
  worldCtx.clearRect(0, 0, VIEW_W, VIEW_H);
  worldCtx.translate(-camera.x, -camera.y);
  drawStars();
  ROOMS.forEach(drawRoom);
  drawDoors();
  drawGoalArrow();
  drawPlayer();
  worldCtx.restore();
  drawStationMap();
}

function drawStationMap() {
  const pad = 10;
  const cellW = (stationMap.width - pad * 2) / 4;
  const cellH = (stationMap.height - pad * 2) / 4;
  stationMapCtx.fillStyle = "#10203a";
  stationMapCtx.fillRect(0, 0, stationMap.width, stationMap.height);
  ROOMS.forEach((room) => {
    const x = pad + room.col * cellW;
    const y = pad + room.row * cellH;
    stationMapCtx.fillStyle = roomOpen(room) ? "#3f8f62" : "#3a4a60";
    stationMapCtx.fillRect(x + 3, y + 3, cellW - 6, cellH - 6);
  });
  doors().forEach((door) => {
    stationMapCtx.fillStyle = door.open ? "#9fe7c2" : "#c45c26";
    const mx = pad + ((door.from.col + door.to.col) / 2) * cellW + cellW / 2;
    const my = pad + ((door.from.row + door.to.row) / 2) * cellH + cellH / 2;
    stationMapCtx.fillRect(mx - 3, my - 3, 6, 6);
  });
  const px = pad + (player.x / MAP_W) * (stationMap.width - pad * 2);
  const py = pad + (player.y / MAP_H) * (stationMap.height - pad * 2);
  stationMapCtx.fillStyle = "#f0b429";
  stationMapCtx.beginPath();
  stationMapCtx.arc(px, py, 4, 0, Math.PI * 2);
  stationMapCtx.fill();
}

function enterStation() {
  const station = nearbyStation();
  if (!station) return;
  const room = currentRoom();
  const job = window.workshopGame && window.workshopGame.currentJob();
  if (job && room.job != null && room.job !== window.workshopGame.jobIndex(job) && station !== "door") return;
  if (station === "door") {
    if (window.workshopGame) window.workshopGame.markDoorOpened();
    worldHint.textContent = "You reached the observation deck. The station bays stay open.";
    return;
  }
  worldRunning = false;
  walkTarget = null;
  keys.clear();
  heldPad.clear();
  worldView.hidden = true;
  operateView.hidden = station !== "lever";
  pulleyView.hidden = station !== "pulley";
  if (window.workshopGame && window.workshopGame.applyCurrentJob) window.workshopGame.applyCurrentJob();
  if (station === "lever") {
    document.getElementById("leverCanvas").focus();
    if (window.leverLab && window.leverLab.refresh) window.leverLab.refresh();
  } else {
    document.getElementById("pulleyCanvas").focus();
    if (window.pulleyLab && window.pulleyLab.refresh) window.pulleyLab.refresh();
  }
}

function leaveStation() {
  operateView.hidden = true;
  pulleyView.hidden = true;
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
    x: ((event.clientX - rect.left) / rect.width) * worldCanvas.width + camera.x,
    y: ((event.clientY - rect.top) / rect.height) * worldCanvas.height + camera.y,
  };
}

function pointIn(box, point) {
  return point.x > box.x && point.x < box.x + box.w && point.y > box.y && point.y < box.y + box.h;
}

function placeAt(x, y) {
  player.x = x;
  player.y = y;
  walkTarget = null;
  followCamera();
}

function placeInRoom(room) {
  const box = interior(room);
  if (room.kind === "dock") {
    placeAt(box.right - 120, (box.top + box.bottom) / 2);
    player.facing = 1;
    return;
  }
  const station = stationBox(room);
  if (station) {
    placeAt(station.x + station.w / 2, Math.min(box.bottom - 50, station.y + station.h + 70));
    return;
  }
  placeAt((box.left + box.right) / 2, (box.top + box.bottom) / 2);
}

function startWorld() {
  crewCreateView.hidden = true;
  crewIntroView.hidden = true;
  operateView.hidden = true;
  pulleyView.hidden = true;
  worldView.hidden = false;
  playStarted = true;
  worldRunning = true;
  const state = window.workshopGame ? window.workshopGame.getState() : { done: [], allDone: false };
  const job = window.workshopGame && window.workshopGame.currentJob();
  if (!state.done.length) placeInRoom(ROOMS[0]);
  else if (job) placeInRoom(roomByJob(window.workshopGame.jobIndex(job)));
  else if (state.allDone) placeInRoom(ROOMS.find((room) => room.kind === "exit") || ROOMS[0]);
  else placeInRoom(ROOMS[0]);
  worldCanvas.focus();
  lastTime = performance.now();
}

function showIntroThenWorld() {
  if (window.stationIntro) window.stationIntro.start(startWorld);
  else startWorld();
}

function boot() {
  worldView.hidden = true;
  operateView.hidden = true;
  pulleyView.hidden = true;
  crewIntroView.hidden = true;
  const crew = window.stationCrew && window.stationCrew.get();
  window.stationCrew.onReady((saved, info) => {
    if (info.remade || !saved.introSeen) showIntroThenWorld();
    else startWorld();
  });
  window.stationCrew.showCreate({ allowKeep: Boolean(crew) });
}

worldCanvas.addEventListener("pointerdown", (event) => {
  if (!worldRunning) return;
  worldCanvas.focus();
  const point = canvasPoint(event);
  const room = currentRoom();
  const station = stationBox(room);
  const near = nearbyStation();
  if (station && near === "lever" && pointIn(station, point)) {
    enterStation();
    return;
  }
  if (station && near === "pulley" && pointIn(station, point)) {
    enterStation();
    return;
  }
  const exitDoor = doors().find((door) => (door.to.kind === "exit" || door.from.kind === "exit") && door.open);
  if (exitDoor && near === "door" && pointIn(exitDoor, point)) {
    enterStation();
    return;
  }
  walkTarget = point;
});

window.addEventListener("keydown", (event) => {
  if (!worldRunning) return;
  if (event.target.closest && event.target.closest("#restartBtn, #restartCancelBtn, #keepAfterRestartBtn, #remakeAfterRestartBtn, #crewName") && (event.key === "Enter" || event.key === " ")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", " "].includes(key) || event.key === " ") {
    event.preventDefault();
  }
  keys.add(key);
  if ((event.key === "e" || event.key === "E" || event.key === "Enter") && nearbyStation()) enterStation();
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

const restartBtn = document.getElementById("restartBtn");
const restartCancelBtn = document.getElementById("restartCancelBtn");
const keepAfterRestartBtn = document.getElementById("keepAfterRestartBtn");
const remakeAfterRestartBtn = document.getElementById("remakeAfterRestartBtn");

function setRestartConfirm(confirming) {
  restartBtn.textContent = confirming ? "Yes, start over" : "Restart game";
  restartCancelBtn.hidden = !confirming;
}

function setRestartChoice(showing) {
  keepAfterRestartBtn.hidden = !showing;
  remakeAfterRestartBtn.hidden = !showing;
  restartBtn.hidden = showing;
  restartCancelBtn.hidden = true;
}

restartBtn.addEventListener("click", () => {
  if (restartCancelBtn.hidden && window.workshopGame.getState().done.length) {
    setRestartConfirm(true);
    return;
  }
  setRestartConfirm(false);
  window.workshopGame.resetProgress();
  placeInRoom(ROOMS[0]);
  setRestartChoice(true);
  worldHint.textContent = "The station is back at the first bay. Keep this character or remake the look.";
});
restartCancelBtn.addEventListener("click", () => {
  setRestartConfirm(false);
  worldCanvas.focus();
});
keepAfterRestartBtn.addEventListener("click", () => {
  setRestartChoice(false);
  worldCanvas.focus();
});
remakeAfterRestartBtn.addEventListener("click", () => {
  setRestartChoice(false);
  worldRunning = false;
  worldView.hidden = true;
  window.stationCrew.showCreate({ allowKeep: true, restart: true });
});

operateBtn.addEventListener("click", enterStation);
leaveBtn.addEventListener("click", leaveStation);
pulleyLeaveBtn.addEventListener("click", leaveStation);

boot();
requestAnimationFrame(loop);

window.leverWorld = {
  getPlayer() {
    return {
      x: player.x,
      y: player.y,
      station: nearbyStation(),
      operating: !worldRunning,
      room: currentRoom().id,
      camera: { x: camera.x, y: camera.y },
    };
  },
  placeAtBench() {
    const job = window.workshopGame && window.workshopGame.currentJob();
    const room = job ? roomByJob(window.workshopGame.jobIndex(job)) : ROOMS[1];
    const station = stationBox(room);
    placeAt(station.x + station.w / 2, station.y + station.h + player.r + 8);
  },
  placeAtPulley() {
    const job = window.workshopGame && window.workshopGame.currentJob();
    const room = job && job.station === "pulley" ? roomByJob(window.workshopGame.jobIndex(job)) : roomByJob(9);
    const station = stationBox(room);
    placeAt(station.x + station.w / 2, station.y + station.h + player.r + 8);
  },
  placeAtDoor() {
    const exitDoor = doors().find((door) => door.to.kind === "exit" || door.from.kind === "exit");
    if (exitDoor) placeAt(exitDoor.x + exitDoor.w / 2, exitDoor.y - player.r - 8);
  },
  startWorld,
};
