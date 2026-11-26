import fs from "node:fs";
import { readAbr } from "ag-psd";
for (const file of [
  "C:/Program Files/Adobe/Adobe Photoshop 2026/Required/Default Brushes.abr",
  "C:/Program Files/Adobe/Adobe Photoshop 2026/Presets/Brushes/Legacy Brushes.abr"
]) {
  const abr = readAbr(fs.readFileSync(file), { logMissingFeatures: false });
  const sampled = abr.brushes.filter(b => b.shape && b.shape.type === "sampled" && b.shape.sampledData);
  const ids = new Set(abr.samples.map(s => s.id));
  const matched = sampled.filter(b => ids.has(b.shape.sampledData));
  console.log(file.split("/").pop(), "samples", abr.samples.length, "brushes", abr.brushes.length, "sampledPresets", sampled.length, "matched", matched.length);
  console.log("first 5", matched.slice(0,5).map(b => b.name));
}
