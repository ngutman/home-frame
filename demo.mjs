// Produce a self-contained local demo. Only synthetic readings and bundled art.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const read = (path) => readFileSync(path, "utf8");
const url = (mime, data) =>
  "data:" + mime + ";base64," + Buffer.from(data).toString("base64");
const font = readFileSync(
  "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
);
const css = read("android/assets/frame.css").replace(
  "manrope.woff2",
  url("font/woff2", font),
);
const icons = {};
for (const name of "sun moon cloud cloud-moon cloud-sun cloud-rain cloud-snow cloud-fog cloud-lightning wind house sofa bed-double blocks armchair coffee bot thermometer sunset sunrise pause play chevron-right chevron-left x images expand shrink droplet timer refresh-cw".split(
  " ",
)) {
  icons[name] = url(
    "image/svg+xml",
    read("node_modules/lucide-static/icons/" + name + ".svg")
      .replace('stroke="currentColor"', 'stroke="white"')
      .replace('stroke-width="2"', 'stroke-width="1.7"'),
  );
}
const mock = {
  names: ["Studio", "Library", "Guest room", "Workshop"],
  rooms: [
    [21, 51],
    [20, 48],
    [19, 55],
    [22, 50],
  ],
  weather: "partlycloudy",
  outside: 18,
  water: 48,
  coffee: "off",
  vacuum: "docked",
  sun: "above_horizon",
};
for (const name of ["night", "dawn"]) {
  icons[name] = url("image/svg+xml", read("android/assets/" + name + ".svg"));
}
const demo = `
window.demoArt=${JSON.stringify(icons)};
const mock=${JSON.stringify(mock)};
mock.set=new Date().setHours(19,30,0,0);
const fetch=async path=>({ok:true,json:async()=>path==='status'?mock:[]});
`;
const script = read("android/assets/frame.js");
const notices = [
  ["Home Frame", "LICENSE"],
  ["Manrope", "node_modules/@fontsource-variable/manrope/LICENSE"],
  ["Lucide and Feather", "node_modules/lucide-static/LICENSE"],
]
  .map(([name, path]) => name + "\n\n" + read(path).trim())
  .join("\n\n")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");
const licenses = `
<style>
  #licenses { background: #17212b; color: white; border: 0; border-radius: 20px; padding: 24px; }
  #licenses::backdrop { background: #0009; }
  #licenses pre { max-width: 80vw; max-height: 65vh; overflow: auto; white-space: pre-wrap;
    overflow-wrap: anywhere; user-select: text; font: 15px/1.5 monospace; }
</style>
<dialog id="licenses" aria-label="Licenses">
  <form method="dialog"><button>Close licenses</button></form>
  <pre tabindex="0">${notices}</pre>
</dialog>
<script>
  const licenses = document.getElementById("licenses");
  document.getElementById("show-licenses").onclick = (event) => {
    event.stopPropagation();
    clearTimeout(hideTimer);
    licenses.showModal();
  };
  licenses.onkeydown = (event) => event.stopPropagation();
  licenses.onclose = autoHide;
</script>`;
const page = read("android/assets/index.html")
  .replace(/<meta http-equiv=.*>/, "")
  .replace(/<link rel="stylesheet".*>/, "<style>" + css + "</style>")
  .replace(/src="([\w-]+)\.svg"/g, (_, key) => 'src="' + icons[key] + '"')
  .replace(
    '<button id="frameo"',
    '<button id="show-licenses" type="button">Licenses</button><button hidden id="frameo"',
  )
  .replace(
    '<script src="frame.js"></script>',
    () => "<script>" + demo + script + "</script>" + licenses,
  );
mkdirSync("build", { recursive: true });
writeFileSync("build/demo.html", page);
console.log("Open build/demo.html in your browser.");
