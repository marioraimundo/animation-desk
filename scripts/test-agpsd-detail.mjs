import fs from "node:fs";
import { readAbr } from "ag-psd";
const file = "C:/Program Files/Adobe/Adobe Photoshop 2026/Presets/Brushes/Legacy Brushes.abr";
const abr = readAbr(fs.readFileSync(file), { logMissingFeatures: false });
console.log("samples", abr.samples.length, "brushes", abr.brushes.length);
console.log("first sample ids", abr.samples.slice(0, 5).map(s => s.id));
for (let i = 0; i < Math.min(8, abr.brushes.length); i++) {
  const b = abr.brushes[i];
  console.log("---", i, b.name, "spacing", b.spacing);
  console.log("shape", JSON.stringify(b.shape).slice(0, 800));
}
