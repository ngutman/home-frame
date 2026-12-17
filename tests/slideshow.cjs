const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const nodes = new Map();
function getElementById(id) {
  if (!nodes.has(id))
    nodes.set(id, { querySelector: () => ({}), children: [] });
  return nodes.get(id);
}
let delay;
const sandbox = vm.createContext({
  window: { innerWidth: 1280 },
  document: { getElementById },
  localStorage: {},
  fetch: () => new Promise(() => {}),
  setInterval() {},
  setTimeout(fn, ms) {
    delay = ms;
  },
  clearTimeout() {},
});
const run = (code) => vm.runInContext(code, sandbox);
run(fs.readFileSync(__dirname + "/../android/assets/frame.js", "utf8"));
for (const n of [1, 2, 10, 10000]) {
  run(
    "album=Array.from({length:" + n + "},(_,i)=>String(i));bag=[];current=null",
  );
  for (let i = 0; i < 5; i++) {
    const last = run("current");
    const cycle = run("album.map(()=>current=choose())");
    assert.equal(new Set(cycle).size, n);
    if (n > 1) assert.notEqual(last, cycle[0]);
  }
}
run("schedule()");
assert.equal(delay, 300000);
for (const m of [10, 15, 30, 60, 1, 2, 5]) {
  getElementById("interval").onclick();
  assert.equal(delay, m * 60000);
}
console.log("Shuffle cycles, repeat boundaries and timer settings passed");

for (const width of [800, 1280]) {
  sandbox.window.innerWidth = width;
  const steps = [];
  sandbox.advance = (previous) => steps.push(previous);
  const tap = (x) => getElementById("canvas").onclick({ clientX: x });
  tap(1);
  tap(width * 0.32);
  tap(width * 0.68);
  tap(width - 1);
  assert.deepEqual(steps, [true, true, false, false]);
  getElementById("panel").hidden = true;
  tap(width / 2);
  assert.equal(getElementById("panel").hidden, false);
  getElementById("panel").onclick({ target: getElementById("fit") });
  assert.equal(steps.length, 4);
}
console.log("Portrait, landscape and panel taps passed");
