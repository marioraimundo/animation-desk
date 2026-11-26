const fs = require("fs");
const { parseAbr } = require("../app/abr-parser.cjs");
for (const file of [
  "C:/Program Files/Adobe/Adobe Photoshop 2026/Required/Default Brushes.abr",
  "C:/Program Files/Adobe/Adobe Photoshop 2026/Presets/Brushes/Legacy Brushes.abr"
]) {
  const b = fs.readFileSync(file);
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  const tips = parseAbr(ab);
  console.log(file.split("/").pop(), "tips", tips.length, "first", tips[0] && tips[0].name, tips[0] && tips[0].width + "x" + tips[0].height);
}
