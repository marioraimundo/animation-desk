const fs = require("fs");
const { decode } = require("fast-png");
const { parseAbr } = require("../app/abr-parser.cjs");
const file = "C:/Program Files/Adobe/Adobe Photoshop 2026/Presets/Brushes/Legacy Brushes.abr";
const b = fs.readFileSync(file);
const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const tips = parseAbr(ab);
for (let i = 0; i < 5; i++) {
  const png = Buffer.from(tips[i].dataUrl.split(",")[1], "base64");
  const d = decode(png);
  let nz = 0, max = 0, sum = 0;
  for (let p = 3; p < d.data.length; p += 4) { const a = d.data[p]; if (a) nz++; if (a > max) max = a; sum += a; }
  const center = d.data[((Math.floor(d.height/2)*d.width + Math.floor(d.width/2))*4)+3];
  console.log(tips[i].name, d.width + "x" + d.height, "nz", nz, "max", max, "avg", (sum/(d.width*d.height)).toFixed(1), "center", center);
}
