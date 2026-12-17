"use strict";
const $ = (id) => document.getElementById(id);
const asset = (name) => window.demoArt?.[name] || name + ".svg";
const icon = (name) => '<img alt="" src="' + asset(name) + '">';
const time = (d) =>
  d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
function tick() {
  const d = new Date();
  $("clock").textContent = time(d);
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
  const el = document.createElement("span");
  el.textContent = String(text);
  return el.innerHTML;
}
const value = (n, suffix = "°") => (Number.isFinite(n) ? n + suffix : "—");
const device = (name, label, reading) =>
  '<div class="device">' +
  icon(name) +
  "<div><small>" +
  label +
  "</small>" +
  escapeText(reading) +
  "</div></div>";
const available = (s) =>
  ["unavailable", "unknown", null, undefined].includes(s)
    ? "—"
    : s.charAt(0).toUpperCase() + s.slice(1);
async function get(path) {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw Error("Offline");
  return res.json();
}
async function update() {
  try {
    const d = await get("status");
    const day = d.sun === "above_horizon",
      sun = day ? d.set : d.rise;
    let [glyph, desc] = conditions[d.weather] || [
      "cloud",
      available(d.weather),
    ];
    if (!day && glyph === "cloud-sun") glyph = "cloud-moon";
    $("sky").innerHTML =
      icon(glyph) +
      value(Number.isFinite(d.outside) ? Math.round(d.outside) : null);
    $("summary").textContent = desc;
    $("rooms").innerHTML = d.names
      .map((name, i) => {
        const im = roomIcons[i],
          label = escapeText(name);
        const [temp, humidity] = d.rooms[i];
        return (
          '<div class="room"><div>' +
          icon(im) +
          label +
          "</div><div><b>" +
          value(temp) +
          "</b><span>" +
          icon("droplet") +
          " " +
          value(humidity, "%") +
          "</span></div></div>"
        );
      })
      .join("");
    $("devices").innerHTML =
      device(
        day ? "sunset" : "sunrise",
        day ? "Sunset" : "Sunrise",
        sun ? time(new Date(sun)) : "—",
      ) +
      device("thermometer", "Hot water", value(d.water)) +
      device("coffee", "Coffee", available(d.coffee)) +
      device("bot", "Vacuum", available(d.vacuum));
    $("live").className = "";
    $("live").textContent = "Live";
  } catch (e) {
    $("live").className = "stale";
    $("live").textContent = "Offline";
    $("sky").textContent = "";
    $("summary").textContent = "Offline";
    $("rooms").textContent = "Waiting for Home Assistant";
    $("devices").textContent = "";
  } finally {
    setTimeout(update, 30000);
  }
}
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
  hideTimer,
  loading = false;
function schedule() {
  clearTimeout(timer);
  if (!paused) timer = setTimeout(() => advance(false), minutes * 60000);
}
function controls() {
  $("pause").innerHTML = icon(paused ? "play" : "pause");
  $("interval").querySelector("span").textContent = minutes + " min";
  $("fit").textContent = fill ? "Fill" : "Fit";
  $("source").textContent = album === samples ? "Landscapes" : "Google Photos";
  $("count").textContent =
    album.length.toLocaleString("en-US") +
    " photo" +
    (album.length === 1 ? "" : "s");
}
function layout() {
  $("back").hidden = fill;
  for (const node of $("front").children)
    node.style.backgroundSize = fill ? "cover" : "contain";
}
function choose() {
  if (!bag.length) {
    bag = album.slice();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag.length > 1 && bag[bag.length - 1] === current)
      [bag[0], bag[bag.length - 1]] = [current, bag[0]];
  }
  return bag.pop();
}
function show(src) {
  for (const id of ["back", "front"]) {
    const container = $(id),
      old = container.lastElementChild,
      slide = document.createElement("div");
    slide.className = "slide";
    slide.style.backgroundImage = 'url("' + src + '")';
    container.appendChild(slide);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        slide.classList.add("show");
        if (old) {
          old.classList.remove("show");
          setTimeout(() => old.remove(), 1000);
        }
      }),
    );
  }
  layout();
}
async function advance(previous) {
  if (loading || !album.length) return;
  loading = true;
  clearTimeout(timer);
  let src = previous && historyList.length ? historyList.pop() : choose();
  try {
    if (current === src) return;
    const im = new Image();
    im.src = src;
    await im.decode();
    if (!album.includes(src)) return;
    if (current && !previous) {
      historyList.push(current);
      if (historyList.length > 50) historyList.shift();
    }
    if (previous && current) bag.push(current);
    current = src;
    show(src);
    controls();
  } catch (e) {
    $("count").textContent = "Photo unavailable";
    if (!current) show(samples[0]);
    clearTimeout(timer);
    if (!paused) timer = setTimeout(() => advance(false), 15000);
    loading = false;
    return;
  } finally {
    if (loading) {
      loading = false;
      schedule();
    }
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
      historyList = historyList.filter((s) => list.includes(s));
    } else {
      bag = [];
      historyList = [];
    }
    album = list;
    controls();
    if (!album.includes(current)) {
      current = null;
      advance(false);
    }
  }
}
controls();
refresh();
setInterval(refresh, 60000);
function closePanel() {
  $("panel").hidden = true;
  clearTimeout(hideTimer);
}
function autoHide() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(closePanel, 30000);
}
$("canvas").onclick = (e) => {
  const x = e.clientX / window.innerWidth;
  if (x < 1 / 3) return advance(true);
  if (x > 2 / 3) return advance(false);
  $("panel").hidden = false;
  autoHide();
};
$("panel").onclick = (e) => {
  if (e.target === $("panel")) closePanel();
  else autoHide();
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
