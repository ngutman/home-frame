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
let requests = 0;
const body = { className: "" };
const listeners = {};
const sandbox = vm.createContext({
  window: {
    innerWidth: 1280,
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  },
  document: { getElementById, body },
  localStorage: {},
  fetch: (path) => {
    if (path === "status") requests++;
    return new Promise(() => {});
  },
  setInterval() {},
  setTimeout(fn, ms) {
    delay = ms;
    return ms;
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

assert.equal(run("tempValue(21)"), "21°");
assert.equal(run("tempValue(21.44)"), "21.4°");
assert.equal(run("tempValue(21.0)"), "21°");
assert.equal(run("tempValue(null)"), "—");
assert.equal(run("wholeValue(51.6, '%')"), "52%");
assert.equal(run("available('returning_home')"), "Returning home");
assert.equal(run("available('unavailable')"), "—");
assert.equal(run("deviceTone('coffee', 'on')"), " warm");
assert.equal(run("deviceTone('vacuum', 'cleaning')"), " active");
assert.equal(run("deviceTone('vacuum', 'error')"), " alert");
assert.equal(run("deviceTone('coffee', 'off')"), "");
assert.equal(run("escapeText('<A & \"B\">')"), "&lt;A &amp; &quot;B&quot;&gt;");

run("openPanel()");
assert.equal(getElementById("panel").hidden, false);
assert.equal(body.className, "panel-open");
listeners.keydown({ key: "Escape" });
assert.equal(getElementById("panel").hidden, true);
assert.equal(body.className, "");

delay = null;
getElementById("pause").onclick();
assert.equal(run("paused"), true);
assert.equal(getElementById("paused-badge").hidden, false);
assert.equal(getElementById("pause-hint").hidden, false);
assert.equal(getElementById("pause").className, "paused");
assert.equal(delay, null);
getElementById("pause").onclick();
assert.equal(run("paused"), false);
assert.equal(getElementById("paused-badge").hidden, true);
assert.equal(getElementById("pause-hint").hidden, true);
assert.equal(delay, 300000);

run("openPanel()");
getElementById("fit").onclick();
assert.equal(sandbox.localStorage.fill, true);
assert.equal(getElementById("panel").hidden, true);

// The initial request is still pending. Multiple taps must not fork the polling loop.
getElementById("live").onclick();
getElementById("live").onclick();
assert.equal(requests, 1);
assert.equal(getElementById("live").textContent, "Connecting");
console.log("Formatting, controls and panel state passed");
