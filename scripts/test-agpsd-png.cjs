const fs = require("fs");
const { parseAbr } = require("../app/abr-parser.cjs");
const file = "C:/Program Files/Adobe/Adobe Photoshop 2026/Presets/Brushes/Legacy Brushes.abr";
const b = fs.readFileSync(file);
const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const tips = parseAbr(ab);
for (let i = 0; i < 3; i++) {
  const url = tips[i].dataUrl;
  const png = Buffer.from(url.split(",")[1], "base64");
  const out = "spikes/abr-test-v10-agpsd/tip-" + (i + 1) + ".png";
  fs.mkdirSync("spikes/abr-test-v10-agpsd", { recursive: true });
  fs.writeFileSync(out, png);
  console.log(out, tips[i].name, tips[i].width + "x" + tips[i].height, tips[i].spacing, tips[i].angle, tips[i].roundness, png.length);
}
