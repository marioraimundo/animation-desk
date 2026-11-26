import fs from "node:fs";
import { readAbr } from "ag-psd";
for (const file of [
  "C:/Program Files/Adobe/Adobe Photoshop 2026/Required/Default Brushes.abr",
  "C:/Program Files/Adobe/Adobe Photoshop 2026/Presets/Brushes/Legacy Brushes.abr"
]) {
  try {
    const buf = fs.readFileSync(file);
    const abr = readAbr(buf, { logMissingFeatures: true });
    console.log("===", file.split("/").pop());
    console.log("keys", Object.keys(abr));
    console.log("samples", abr.samples && abr.samples.length, "brushes", abr.brushes && abr.brushes.length, "patterns", abr.patterns && abr.patterns.length);
    if (abr.samples && abr.samples[0]) {
      const s = abr.samples[0];
      console.log("sample keys", Object.keys(s));
      console.log("sample", JSON.stringify({ id: s.id, bounds: s.bounds, alpha: s.alpha && s.alpha.length, depth: s.depth, width: s.width, height: s.height }).slice(0, 500));
    }
    if (abr.brushes && abr.brushes[0]) {
      const br = abr.brushes[0];
      console.log("brush keys", Object.keys(br));
      console.log("brush", JSON.stringify({ name: br.name, shape: br.shape && br.shape.name, keys: Object.keys(br) }).slice(0, 500));
    }
  } catch (e) {
    console.log("ERROR", file, e && e.stack ? e.stack : e);
  }
}
