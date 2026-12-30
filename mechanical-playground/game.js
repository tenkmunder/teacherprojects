const JOBS = [
  {
    id: "c1-force",
    phase: "lever",
    station: "lever",
    leverClass: 1,
    title: "Class 1 · Supply crate",
    bay: "Cargo Bay 1",
    story: "A 50 N supply crate sits on a class 1 lever in the first cargo bay. The fulcrum is between the load and the effort. The starting setup needs too much force.",
    goal: "Lift the crate with an effort force of 25.00 N or less.",
    loadN: 50,
    start: { fulcrum: 1.0, loadPos: 0.2, effortPos: 1.4 },
    maxEffort: 25,
  },
  {
    id: "c1-rise",
    phase: "lever",
    station: "lever",
    leverClass: 1,
    title: "Class 1 · Raise it higher",
    bay: "Cargo Bay 2",
    story: "The crate has to clear a low shelf in the next bay. A class 1 lever can trade force for distance.",
    goal: "Make the load travel at least 0.08 m, and keep the effort force at 40.00 N or less.",
    loadN: 50,
    start: { fulcrum: 0.55, loadPos: 0.3, effortPos: 1.7 },
    minLoadTravel: 0.08,
    maxEffort: 40,
  },
  {
    id: "c1-heavy",
    phase: "lever",
    station: "lever",
    leverClass: 1,
    title: "Class 1 · Heavy crate",
    bay: "Cargo Bay 3",
    story: "This crate is 100 N. A longer effort arm lets a smaller push balance the load.",
    goal: "Lift the 100 N crate with an effort force of 40.00 N or less.",
    loadN: 100,
    start: { fulcrum: 0.7, loadPos: 0.25, effortPos: 1.15 },
    maxEffort: 40,
  },
  {
    id: "c2-barrow",
    phase: "lever",
    station: "lever",
    leverClass: 2,
    title: "Class 2 · Wheelbarrow",
    bay: "Hangar 1",
    story: "A class 2 lever keeps the load between the fulcrum and your hands, like a wheelbarrow.",
    goal: "Lift the 50 N load with an effort force of 25.00 N or less.",
    loadN: 50,
    start: { fulcrum: 0.2, loadPos: 1.1, effortPos: 1.5 },
    maxEffort: 25,
  },
  {
    id: "c2-close",
    phase: "lever",
    station: "lever",
    leverClass: 2,
    title: "Class 2 · Closer to the wheel",
    bay: "Hangar 2",
    story: "The load is heavy. Moving it closer to the fulcrum shortens the load arm.",
    goal: "Lift the 100 N load with an effort force of 40.00 N or less.",
    loadN: 100,
    start: { fulcrum: 0.2, loadPos: 1.0, effortPos: 1.45 },
    maxEffort: 40,
  },
  {
    id: "c2-hands",
    phase: "lever",
    station: "lever",
    leverClass: 2,
    title: "Class 2 · Hands travel farther",
    bay: "Hangar 3",
    story: "On a class 2 lever, the hands move farther than the load. Use that tradeoff and still keep the force down.",
    goal: "Keep the effort force at 30.00 N or less, and make the effort travel at least 0.20 m.",
    loadN: 50,
    start: { fulcrum: 0.2, loadPos: 0.7, effortPos: 0.95 },
    maxEffort: 30,
    minEffortTravel: 0.2,
  },
  {
    id: "c3-rod",
    phase: "lever",
    station: "lever",
    leverClass: 3,
    title: "Class 3 · Fishing rod",
    bay: "Lab 1",
    story: "A class 3 lever puts the effort between the fulcrum and the load. The load can rise farther than your hands.",
    goal: "Make the load travel at least 0.12 m.",
    loadN: 25,
    start: { fulcrum: 0.2, effortPos: 0.4, loadPos: 0.6 },
    minLoadTravel: 0.12,
  },
  {
    id: "c3-farther",
    phase: "lever",
    station: "lever",
    leverClass: 3,
    title: "Class 3 · Load moves farther",
    bay: "Lab 2",
    story: "Class 3 levers multiply distance. The load should move at least twice as far as your hands.",
    goal: "Make the load travel at least 0.10 m, and at least twice as far as the effort travels.",
    loadN: 25,
    start: { fulcrum: 0.2, effortPos: 0.7, loadPos: 1.0 },
    minLoadTravel: 0.1,
    minTravelRatio: 2,
  },
  {
    id: "c3-quick",
    phase: "lever",
    station: "lever",
    leverClass: 3,
    title: "Class 3 · Quick lift",
    bay: "Lab 3",
    story: "The far end has to rise quickly, but your hands can move only a short distance.",
    goal: "Make the load travel at least 0.18 m, and keep the effort travel at 0.10 m or less.",
    loadN: 25,
    start: { fulcrum: 0.2, effortPos: 0.65, loadPos: 0.9 },
    minLoadTravel: 0.18,
    maxEffortTravel: 0.1,
  },
  {
    id: "p-share",
    phase: "pulley",
    station: "pulley",
    title: "Pulleys · Share the load",
    bay: "Rig Bay 1",
    story: "The lever jobs are done. Build a pulley system where more than one rope strand holds up the crate.",
    goal: "Raise the 50 N crate with at least 2 supporting strands. You have 2 pulleys and up to 2.50 m of rope.",
    loadN: 50,
    rise: 0.2,
    minStrands: 2,
    maxPulleys: 2,
    maxRope: 2.5,
  },
  {
    id: "p-force",
    phase: "pulley",
    station: "pulley",
    title: "Pulleys · Heavy crate",
    bay: "Rig Bay 2",
    story: "This crate is 100 N. You can pull with only 30 N, and you have to pull down on the rope.",
    goal: "Raise the 100 N crate with 30.00 N or less, pulling down. You have 4 pulleys and up to 4.00 m of rope.",
    loadN: 100,
    rise: 0.2,
    maxPulleys: 4,
    maxRope: 4.0,
    maxEffort: 30,
    pullDown: true,
  },
  {
    id: "p-rope",
    phase: "pulley",
    station: "pulley",
    title: "Pulleys · Short rope",
    bay: "Rig Bay 3",
    story: "The crate must rise 0.40 m, and rope is scarce. Find the setup that uses the least rope.",
    goal: "Raise the 40 N crate 0.40 m with 25.00 N or less. You have 2 pulleys and only 2.00 m of rope.",
    loadN: 40,
    rise: 0.4,
    maxPulleys: 2,
    maxRope: 2.0,
    maxEffort: 25,
  },
  {
    id: "p-door",
    phase: "pulley",
    station: "pulley",
    title: "Pulleys · Pull the door up",
    bay: "Dock Gate",
    story: "The station hatch weighs 80 N and must rise 0.40 m. You stand on the floor, so you have to pull down.",
    goal: "Raise the door 0.40 m with 40.00 N or less, pulling down. You have 3 pulleys and up to 3.40 m of rope.",
    loadN: 80,
    rise: 0.4,
    maxPulleys: 3,
    maxRope: 3.4,
    maxEffort: 40,
    pullDown: true,
    isDoor: true,
  },
];

const SAVE_KEY = "machine-workshop-jobs";
const jobPhase = document.getElementById("jobPhase");
const jobTitle = document.getElementById("jobTitle");
const jobStory = document.getElementById("jobStory");
const jobGoal = document.getElementById("jobGoal");
const jobStatus = document.getElementById("jobStatus");
const jobList = document.getElementById("jobList");
const leverJobGoal = document.getElementById("leverJobGoal");
const pulleyJobGoal = document.getElementById("pulleyJobGoal");
const leverJobResult = document.getElementById("leverJobResult");
const pulleyJobResult = document.getElementById("pulleyJobResult");
const stationNote = document.getElementById("stationNote");

const progress = {
  done: [],
  finished: false,
};

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (saved && Array.isArray(saved.done)) {
      progress.done = saved.done.filter((id) => JOBS.some((job) => job.id === id));
      progress.finished = Boolean(saved.finished) && progress.done.length === JOBS.length;
    }
  } catch (error) {
    progress.done = [];
    progress.finished = false;
  }
}

function saveProgress() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
}

function currentJob() {
  return JOBS.find((job) => !progress.done.includes(job.id)) || null;
}

function jobIndex(job) {
  return JOBS.findIndex((item) => item.id === job.id);
}

function bayOpen(index) {
  if (index <= 0) return true;
  return progress.done.includes(JOBS[index - 1].id);
}

function doorOpenAfter(index) {
  return progress.done.includes(JOBS[index].id);
}

function leversDone() {
  return JOBS.filter((job) => job.phase === "lever").every((job) => progress.done.includes(job.id));
}

function allDone() {
  return progress.done.length === JOBS.length;
}

function formatN(value) {
  return `${value.toFixed(2)} N`;
}

function formatM(value) {
  return `${value.toFixed(2)} m`;
}

function leverReasons(job, setup) {
  const reasons = [];
  if (setup.leverClass !== job.leverClass) {
    reasons.push(`This setup is a class ${setup.leverClass} lever. The job needs a class ${job.leverClass} lever.`);
  }
  if (job.maxEffort != null && setup.effortForce > job.maxEffort + 0.005) {
    reasons.push(`The effort force is ${formatN(setup.effortForce)}. This job needs ${formatN(job.maxEffort)} or less.`);
  }
  if (job.minLoadTravel != null && setup.loadTravel + 1e-9 < job.minLoadTravel) {
    reasons.push(`The load travels ${formatM(setup.loadTravel)}. This job needs at least ${formatM(job.minLoadTravel)}.`);
  }
  if (job.minEffortTravel != null && setup.effortTravel + 1e-9 < job.minEffortTravel) {
    reasons.push(`The effort travels ${formatM(setup.effortTravel)}. This job needs at least ${formatM(job.minEffortTravel)}.`);
  }
  if (job.maxEffortTravel != null && setup.effortTravel > job.maxEffortTravel + 1e-9) {
    reasons.push(`The effort travels ${formatM(setup.effortTravel)}. This job allows ${formatM(job.maxEffortTravel)} or less.`);
  }
  if (job.minTravelRatio != null && setup.loadTravel + 1e-9 < job.minTravelRatio * setup.effortTravel) {
    reasons.push(`The load travels ${formatM(setup.loadTravel)} and the effort travels ${formatM(setup.effortTravel)}. The load needs to travel at least ${job.minTravelRatio} times as far.`);
  }
  return reasons;
}

function pulleyReasons(job, setup) {
  if (!setup.valid) return [setup.problem];
  const reasons = [];
  if (setup.ropeChosen + 1e-9 < setup.ropeNeeded) {
    reasons.push(`You chose ${formatM(setup.ropeChosen)} of rope. This setup needs ${formatM(setup.ropeNeeded)}.`);
  }
  if (!job) return reasons;
  if (job.minStrands != null && setup.strands < job.minStrands) {
    reasons.push(`This setup has ${setup.strands} supporting strand. This job needs at least ${job.minStrands}.`);
  }
  if (job.maxRope != null && setup.ropeChosen > job.maxRope + 1e-9) {
    reasons.push(`You chose ${formatM(setup.ropeChosen)} of rope. This job allows ${formatM(job.maxRope)}.`);
  }
  if (job.maxEffort != null && setup.effortForce > job.maxEffort + 0.005) {
    reasons.push(`The effort force is ${formatN(setup.effortForce)}. This job needs ${formatN(job.maxEffort)} or less.`);
  }
  if (job.pullDown && setup.direction !== "down") {
    reasons.push("You are pulling up. End the rope over a fixed pulley so you can pull down.");
  }
  return reasons;
}

function setResult(node, text, good) {
  node.textContent = text;
  node.classList.toggle("is-good", Boolean(good));
  node.classList.toggle("is-bad", Boolean(text) && !good);
}

function renderBoard() {
  const job = currentJob();
  jobList.innerHTML = JOBS.map((item) => {
    const done = progress.done.includes(item.id);
    const current = job && job.id === item.id;
    const klass = done ? "is-done" : current ? "is-current" : "";
    return `<li class="${klass}">${item.bay}: ${item.title}${done ? " · done" : ""}</li>`;
  }).join("");

  if (!job) {
    jobPhase.textContent = "Station open";
    jobTitle.textContent = "Every job is finished";
    jobStory.textContent = "The last hatch is open. Walk to the observation deck, or go back to any bay and try another setup.";
    jobGoal.textContent = "Walk through the open hatch to the observation deck.";
    jobStatus.textContent = progress.finished ? "You reached the observation deck." : "";
    stationNote.textContent = "Every bay stays open. The last hatch is open too.";
    leverJobGoal.textContent = "The jobs are finished. You can still change the lever and check the math.";
    pulleyJobGoal.textContent = "The jobs are finished. You can still change the pulleys and check the math.";
    return;
  }

  jobPhase.textContent = job.phase === "lever" ? "Lever jobs" : "Pulley jobs";
  jobTitle.textContent = `${job.bay} · ${job.title}`;
  jobStory.textContent = job.story;
  jobGoal.textContent = job.goal;
  jobStatus.textContent = job.station === "lever"
    ? `Walk to the lever bench in ${job.bay} and operate the lever. The next door opens when this job works.`
    : `Walk to the pulley frame in ${job.bay} and operate the pulleys. The next door opens when this job works.`;
  stationNote.textContent = "Finish the job in the open bay. That opens the next door farther into the station.";
  leverJobGoal.textContent = job.station === "lever" ? job.goal : "This bench is for a lever job. The current job is at a pulley frame.";
  pulleyJobGoal.textContent = job.station === "pulley" ? job.goal : "This frame is for a pulley job. Finish the open lever job first.";
}

function applyCurrentJob() {
  const job = currentJob();
  setResult(leverJobResult, "", false);
  setResult(pulleyJobResult, "", false);
  if (!job) {
    window.leverLab.clearJob();
    window.pulleyLab.clearJob();
    renderBoard();
    return;
  }
  if (job.station === "lever") {
    window.leverLab.applySetup({
      fulcrum: job.start.fulcrum,
      loadPos: job.start.loadPos,
      effortPos: job.start.effortPos,
      loadN: job.loadN,
      lockedClass: job.leverClass,
      lockLoad: true,
    });
  } else {
    window.pulleyLab.applySetup({
      loadN: job.loadN,
      rise: job.rise,
      pullDown: Boolean(job.pullDown),
      isDoor: Boolean(job.isDoor),
      lockLoad: true,
      maxPulleys: job.maxPulleys || 0,
      maxRope: job.maxRope || 0,
      maxEffort: job.maxEffort || 0,
    });
  }
  renderBoard();
}

function completeJob(job) {
  if (!progress.done.includes(job.id)) progress.done.push(job.id);
  saveProgress();
  const next = currentJob();
  const message = next
    ? `Job finished. The next door is open. Next: ${next.bay} · ${next.title}.`
    : "Job finished. Every job is done. Go back and walk through the last hatch.";
  applyCurrentJob();
  if (job.station === "lever") setResult(leverJobResult, message, true);
  else setResult(pulleyJobResult, message, true);
}

function onLeverAttempt() {
  const job = currentJob();
  if (!job || job.station !== "lever") {
    setResult(leverJobResult, "The lever moved. Check the effort force, the arms, and the distances.", true);
    return;
  }
  const reasons = leverReasons(job, window.leverLab.getState());
  if (reasons.length) {
    setResult(leverJobResult, reasons.join(" "), false);
    return;
  }
  completeJob(job);
}

function checkPulleyAttempt() {
  const job = currentJob();
  const reasons = pulleyReasons(job && job.station === "pulley" ? job : null, window.pulleyLab.getState());
  if (reasons.length) {
    setResult(pulleyJobResult, reasons.join(" "), false);
    return false;
  }
  setResult(pulleyJobResult, "", false);
  return true;
}

function onPulleyAttempt() {
  const job = currentJob();
  if (!job || job.station !== "pulley") {
    setResult(pulleyJobResult, "The load rose. Check the effort force and the rope pulled.", true);
    return;
  }
  completeJob(job);
}

function stationOpen(station) {
  const job = currentJob();
  if (!job) return station === "lever" || station === "pulley";
  if (station === "lever") return true;
  if (station === "pulley") return leversDone() || job.station === "pulley";
  return false;
}

function markDoorOpened() {
  if (!allDone()) return false;
  progress.finished = true;
  saveProgress();
  renderBoard();
  return true;
}

loadProgress();
applyCurrentJob();

window.workshopGame = {
  jobs: JOBS,
  currentJob,
  jobIndex,
  bayOpen,
  doorOpenAfter,
  stationOpen,
  leversDone,
  allDone,
  markDoorOpened,
  onLeverAttempt,
  checkPulleyAttempt,
  onPulleyAttempt,
  applyCurrentJob,
  getState() {
    return {
      done: progress.done.slice(),
      current: currentJob() ? currentJob().id : null,
      finished: progress.finished,
      leversDone: leversDone(),
      allDone: allDone(),
    };
  },
  resetProgress() {
    progress.done = [];
    progress.finished = false;
    saveProgress();
    window.pulleyLab.clearJob();
    applyCurrentJob();
  },
};
