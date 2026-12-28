const Physics = require("./physics.js");

global.window = global;
require("./levels.js");

const levels = window.LASER_LEVELS;
if (!Array.isArray(levels) || levels.length !== 100) {
  throw new Error(`Expected 100 levels, found ${levels && levels.length}`);
}

let problems = 0;
levels.forEach((level) => {
  const trace = Physics.traceBeam(level, { laser: level.laser, mirrors: level.mirrors, lenses: level.lenses || [] });
  if (trace.hitTarget) {
    problems += 1;
    console.error(`Level ${level.id} starts already solved`);
  }
  const kinds = (level.lenses || []).map((lens) => lens.kind);
  if (level.id < 60 && kinds.length) {
    problems += 1;
    console.error(`Level ${level.id} has a lens too early`);
  }
  if (level.id >= 60 && !kinds.includes("convex")) {
    problems += 1;
    console.error(`Level ${level.id} is missing a convex lens`);
  }
  if (level.id < 80 && kinds.includes("concave")) {
    problems += 1;
    console.error(`Level ${level.id} has a concave lens too early`);
  }
  if (level.id >= 80 && !kinds.includes("concave")) {
    problems += 1;
    console.error(`Level ${level.id} is missing a concave lens`);
  }
});

if (problems) process.exit(1);
console.log("100 levels loaded. None start already solved.");
