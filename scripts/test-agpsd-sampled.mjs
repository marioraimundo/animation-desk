import fs from "node:fs";
import { readAbr } from "ag-psd";
const file = "C:/Program Files/Adobe/Adobe Photoshop 2026/Presets/Brushes/Legacy Brushes.abr";
const abr = readAbr(fs.readFileSync(file), { logMissingFeatures: false });
const sampled = abr.brushes.filter(b => b.shape && b.shape.type === "sampled");
console.log("sampled presets", sampled.length);
for (const b of sampled.slice(0, 8)) {
  console.log("---", b.name, "spacing", b.spacing);
  console.log(JSON.stringify(b.shape).slice(0, 600));
}
