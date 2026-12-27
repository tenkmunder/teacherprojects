const Physics = require("./physics.js");

global.window = global;
require("./levels.js");

const levels = window.LASER_LEVELS;
if (!Array.isArray(levels) || levels.length !== 100) {
  throw new Error(`Expected 100 levels, found ${levels && levels.length}`);
}

let autoWins = 0;
levels.forEach((level) => {
  const hit = Physics.traceBeam(level, { laser: level.laser, mirrors: level.mirrors }).hitTarget;
  if (hit) {
    autoWins += 1;
    console.error(`Level ${level.id} starts already solved`);
  }
});

if (autoWins) process.exit(1);
console.log("100 levels loaded. None start already solved.");
