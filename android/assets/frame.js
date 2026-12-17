"use strict";
const $ = (id) => document.getElementById(id);
const asset = (name) => window.demoArt?.[name] || name + ".svg";
const icon = (name) => '<img alt="" src="' + asset(name) + '">';
const time = (d) =>
  d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
function tick() {
  const d = new Date();
  const clock = time(d);
  $("clock").textContent = clock;
  $("panel-clock").textContent = clock;
  $("date").textContent = d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
tick();
setInterval(tick, 5000);
const conditions = {
  "clear-night": ["moon", "Clear"],
  sunny: ["sun", "Sunny"],
  cloudy: ["cloud", "Cloudy"],
  partlycloudy: ["cloud-sun", "Partly cloudy"],
  rainy: ["cloud-rain", "Rain"],
  pouring: ["cloud-rain", "Heavy rain"],
  lightning: ["cloud-lightning", "Thunder"],
  "lightning-rainy": ["cloud-lightning", "Thunderstorms"],
  snowy: ["cloud-snow", "Snow"],
  fog: ["cloud-fog", "Fog"],
  windy: ["wind", "Windy"],
  "windy-variant": ["wind", "Windy"],
};
const roomIcons = ["sofa", "armchair", "bed-double", "blocks"];
function escapeText(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
const tempValue = (n) => {
  if (!Number.isFinite(n)) return "—";
  const rounded = Math.round(n * 10) / 10;
  return (Number.isInteger(rounded) ? rounded : rounded.toFixed(1)) + "°";
};
const wholeValue = (n, suffix = "°") =>
  Number.isFinite(n) ? Math.round(n) + suffix : "—";
const available = (s) => {
  if (["unavailable", "unknown", "", null, undefined].includes(s)) return "—";
  const clean = String(s).replace(/_/g, " ").trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "—";
};
function deviceTone(kind, raw) {
  const state = typeof raw === "string" ? raw.toLowerCase() : "";
  if (state === "error" || state === "problem") return " alert";
  if (kind === "coffee" && ["on", "heating", "brewing"].includes(state))
    return " warm";
  if (
    kind === "vacuum" &&
    ["cleaning", "returning", "returning_home", "spot_cleaning"].includes(state)
  )
    return " active";
  return "";
}
const device = (name, label, reading, tone = "") =>
  '<div class="device' +
  tone +
  '"><span class="device-icon">' +
  icon(name) +
  '</span><div class="device-text"><small>' +
  label +
  '</small><span class="reading">' +
  escapeText(reading) +
  "</span></div></div>";
async function get(path) {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw Error("Offline");
  return res.json();
}
let statusTimer,
  updating = false;
function setStatus(state, label) {
  const el = $("live");
  el.className = state ? "status " + state : "status";
  el.textContent = label;
}
async function update() {
  if (updating) return;
  updating = true;
  clearTimeout(statusTimer);
  try {
    const d = await get("status");
    const day = d.sun === "above_horizon",
      sun = day ? d.set : d.rise;
    let [glyph, desc] = conditions[d.weather] || [
      "cloud",
      available(d.weather),
    ];
    if (!day && glyph === "cloud-sun") glyph = "cloud-moon";
    const outside = wholeValue(d.outside);
    $("sky").innerHTML = icon(glyph) + outside;
    $("summary").textContent = desc;
    $("panel-weather").textContent =
      outside !== "—" && desc !== "—"
        ? outside + " " + desc
        : outside !== "—"
          ? outside
          : desc !== "—"
            ? desc
            : "";
    const names = Array.isArray(d.names) ? d.names : [];
    const rooms = Array.isArray(d.rooms) ? d.rooms : [];
    const roomsEl = $("rooms");
    roomsEl.hidden = names.length === 0;
    if (roomsEl.setAttribute)
      roomsEl.setAttribute("data-count", String(names.length));
    roomsEl.innerHTML = names
      .map((name, i) => {
        const im = roomIcons[i] || "house",
          label = escapeText(name);
        const [temp, humidity] = rooms[i] || [];
        return (
          '<div class="room"><div class="room-head">' +
          icon(im) +
          "<span>" +
          label +
          '</span></div><div class="room-values"><strong class="temp">' +
          tempValue(temp) +
          '</strong><span class="humidity">' +
          icon("droplet") +
          wholeValue(humidity, "%") +
          "</span></div></div>"
        );
      })
      .join("");
    const devicesEl = $("devices");
    devicesEl.hidden = false;
    devicesEl.innerHTML =
      device(
        day ? "sunset" : "sunrise",
        day ? "Sunset" : "Sunrise",
        sun ? time(new Date(sun)) : "—",
      ) +
      device("thermometer", "Hot water", wholeValue(d.water)) +
      device(
        "coffee",
        "Coffee",
        available(d.coffee),
        deviceTone("coffee", d.coffee),
      ) +
      device(
        "bot",
        "Vacuum",
        available(d.vacuum),
        deviceTone("vacuum", d.vacuum),
      );
    setStatus("", "Live");
  } catch (e) {
    setStatus("stale", "Offline");
    $("sky").textContent = "";
    $("summary").textContent = "Offline";
    $("panel-weather").textContent = "";
    const roomsEl = $("rooms");
    roomsEl.hidden = false;
    if (roomsEl.setAttribute) roomsEl.setAttribute("data-count", "0");
    roomsEl.innerHTML =
      '<div class="empty-state"><span>Waiting for Home Assistant</span><button id="retry" type="button">' +
      icon("refresh-cw") +
      "Retry</button></div>";
    const retry = $("retry");
    if (retry)
      retry.onclick = () => {
        setStatus("connecting", "Connecting");
        update();
      };
    const devicesEl = $("devices");
    devicesEl.hidden = true;
    devicesEl.innerHTML = "";
  } finally {
    updating = false;
    statusTimer = setTimeout(update, 30000);
  }
}
setStatus("connecting", "Connecting");
update();

const samples = [asset("dawn"), asset("night")];
const intervals = [1, 2, 5, 10, 15, 30, 60];
let minutes = Number(localStorage.minutes) || 5,
  fill = localStorage.fill === "true";
let album = [],
  bag = [],
  historyList = [],
  current,
  paused = false,
  timer,
  hideTimer;
function schedule() {
  clearTimeout(timer);
  if (!paused) timer = setTimeout(() => advance(false, true), minutes * 60000);
}
function controls() {
  const pauseBtn = $("pause");
  pauseBtn.innerHTML = icon(paused ? "play" : "pause");
  pauseBtn.className = paused ? "paused" : "";
  pauseBtn.ariaLabel = paused ? "Resume slideshow" : "Pause slideshow";
  if (pauseBtn.setAttribute) {
    pauseBtn.setAttribute("aria-pressed", String(paused));
    pauseBtn.setAttribute("aria-label", pauseBtn.ariaLabel);
  }
  $("paused-badge").hidden = !paused;
  $("pause-hint").hidden = !paused;
  $("interval").querySelector("span").textContent = minutes + " min";
  $("fit").innerHTML =
    icon(fill ? "expand" : "shrink") +
    "<span>" +
    (fill ? "Fill" : "Fit") +
    "</span>";
  $("source").textContent = album === samples ? "Landscapes" : "Google Photos";
  $("count").textContent = albumCount();
}
function albumCount() {
  return (
    album.length.toLocaleString("en-US") +
    " photo" +
    (album.length === 1 ? "" : "s")
  );
}
function layout() {
  $("back").hidden = fill;
  for (const node of $("front").children)
    node.style.backgroundSize = fill ? "cover" : "contain";
}
function shuffleIfEmpty() {
  if (bag.length) return;
  bag = album.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (bag.length > 1 && bag[bag.length - 1] === current)
    [bag[0], bag[bag.length - 1]] = [current, bag[0]];
}

function choose() {
  shuffleIfEmpty();
  return bag.pop();
}

// Keep only a small window in RAM. A blob URL lets both CSS layers reuse
// the same JPEG even when Android WebView's HTTP cache is disabled.
const photos = new Map();
const ahead = 7,
  behind = 6;
let jobs = [],
  workers = 0,
  navigation = 0,
  displayed;
let future = [];

function discard(src) {
  const entry = photos.get(src);
  if (!entry) return;
  photos.delete(src);
  entry.controller?.abort();
  if (entry.url?.startsWith("blob:")) URL.revokeObjectURL(entry.url);
}

async function prepare(src, decode) {
  let entry = photos.get(src);
  if (!entry) {
    entry = {};
    photos.set(src, entry);
    if (src.startsWith("photo/")) {
      entry.controller = new AbortController();
      entry.download = fetch(src, {
        cache: "no-store",
        signal: entry.controller.signal,
      }).then(async (response) => {
        if (!response.ok) throw Error("Photo unavailable");
        const bytes = await response.blob();
        if (photos.get(src) !== entry) throw Error("Discarded");
        entry.url = URL.createObjectURL(bytes);
        entry.controller = null;
      });
    } else entry.url = src;
  }
  try {
    if (!entry.url) await entry.download;
    if (decode && !entry.decoded) {
      entry.image = new Image();
      entry.image.src = entry.url;
      entry.decoded = entry.image.decode();
    }
    if (decode) await entry.decoded;
    return entry.url;
  } catch (error) {
    if (photos.get(src) === entry) discard(src);
    throw error;
  }
}

function pump() {
  while (workers < 2 && jobs.length) {
    const [src, decode] = jobs.shift();
    workers++;
    // A failed speculative download can be retried when actually requested.
    prepare(src, decode)
      .catch(() => {})
      .finally(() => {
        workers--;
        pump();
      });
  }
}

function warm() {
  if (!album.length) return;
  shuffleIfEmpty();
  const back = historyList.slice(-behind).reverse();
  const next = future.slice(-ahead).reverse();
  // Peek without consuming the shuffle or changing back/forward order.
  const fresh = bag.slice(-ahead).reverse();
  // When going back, keep already-prefetched photos in unused history
  // slots so a quick reversal does not re-download the tail of the queue.
  const free = ahead + behind - back.length - next.length;
  next.push(...fresh.slice(0, free));
  if (!back.length && fresh.length) back.push(fresh[0]);
  const keep = new Set([displayed, current, ...next, ...back]);
  const hot = new Set([current, ...next.slice(0, 2), ...back.slice(0, 2)]);
  for (const [src, entry] of photos) {
    if (!keep.has(src)) discard(src);
    else if (!hot.has(src)) entry.image = entry.decoded = null;
  }
  jobs = [];
  for (const src of new Set([...hot, ...next, ...back])) {
    if (!src || src === current) continue;
    const entry = photos.get(src);
    if (!entry || (hot.has(src) && !entry.decoded))
      jobs.push([src, hot.has(src)]);
  }
  pump();
}

function show(url, fade) {
  for (const id of ["back", "front"]) {
    const container = $(id);
    const slide = document.createElement("div");
    slide.style.backgroundImage = 'url("' + url + '")';
    if (!fade || !container.lastElementChild) {
      // Manual navigation should present the new image on the next paint.
      slide.className = "slide show";
      container.replaceChildren(slide);
      continue;
    }
    const old = container.lastElementChild;
    slide.className = "slide";
    container.appendChild(slide);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!slide.isConnected) return;
        slide.classList.add("show");
        old.classList.remove("show");
        setTimeout(() => old.remove(), 1000);
      }),
    );
  }
  layout();
}

async function advance(previous, automatic = false) {
  if (!album.length) return;
  clearTimeout(timer);
  const from = previous ? historyList : future;
  const to = previous ? future : historyList;
  const src = from.length ? from.pop() : choose();
  if (current && current !== src) {
    to.push(current);
    if (to.length > 50) to.shift();
  }
  current = src;
  // Advance the cursor immediately. Only the latest tap may paint, even
  // when several taps race a slow first download or a direction reversal.
  const ticket = ++navigation;
  const ready = prepare(src, true);
  warm();
  try {
    const url = await ready;
    if (ticket !== navigation) return;
    show(url, automatic);
    displayed = src;
    $("count").textContent = albumCount();
    schedule();
  } catch (error) {
    if (ticket !== navigation) return;
    $("count").textContent = "Photo unavailable";
    if (!displayed) show(samples[0], false);
    if (!paused) timer = setTimeout(() => advance(false), 15000);
  }
}

async function refresh() {
  let list;
  try {
    const keys = await get("album");
    list = keys
      .filter((k) => /^[0-9a-f]{24}$/.test(k))
      .map((k) => "photo/" + k);
  } catch (e) {
    if (album.length) return;
  }
  if (!list?.length) list = samples;
  if (album.length !== list.length || list.some((s, i) => s !== album[i])) {
    if (album.length && list !== samples && album !== samples) {
      const remaining = new Set(bag),
        before = new Set(album);
      bag = list.filter((s) => remaining.has(s) || !before.has(s));
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      const members = new Set(list);
      historyList = historyList.filter((s) => members.has(s));
      future = future.filter((s) => members.has(s));
    } else {
      bag = [];
      historyList = [];
      future = [];
    }
    album = list;
    controls();
    if (!album.includes(current)) {
      current = displayed = null;
      advance(false);
    } else warm();
  }
}
controls();
refresh();
setInterval(refresh, 60000);
function nudge(id) {
  const el = $(id);
  if (!el) return;
  el.className = "nudge";
  void el.offsetWidth;
  el.className = "nudge pulse";
}
function openPanel() {
  $("panel").hidden = false;
  if (document.body) document.body.className = "panel-open";
  autoHide();
}
function closePanel() {
  $("panel").hidden = true;
  if (document.body) document.body.className = "";
  clearTimeout(hideTimer);
}
function autoHide() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(closePanel, 30000);
}
$("canvas").onclick = (e) => {
  const x = e.clientX / window.innerWidth;
  if (x < 1 / 3) {
    nudge("nudge-left");
    return advance(true);
  }
  if (x > 2 / 3) {
    nudge("nudge-right");
    return advance(false);
  }
  openPanel();
};
$("panel").onclick = (e) => {
  if (e.target === $("panel")) closePanel();
  else autoHide();
};
if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("panel").hidden) closePanel();
  });
}
$("live").onclick = () => {
  setStatus("connecting", "Connecting");
  update();
  autoHide();
};
$("close").onclick = closePanel;
$("next").onclick = () => {
  advance(false);
  closePanel();
};
$("prev").onclick = () => {
  advance(true);
  closePanel();
};
$("interval").onclick = () => {
  minutes = intervals[(intervals.indexOf(minutes) + 1) % intervals.length];
  localStorage.minutes = minutes;
  controls();
  schedule();
};
$("pause").onclick = () => {
  paused = !paused;
  controls();
  schedule();
};
$("fit").onclick = () => {
  fill = !fill;
  localStorage.fill = fill;
  layout();
  controls();
  closePanel();
};
$("frameo").onclick = () => {
  closePanel();
  location.href = "open-frameo";
};
