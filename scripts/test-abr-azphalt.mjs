import fs from "node:fs";
import path from "node:path";
import { parseAbr, encodeGrayPng } from "@azphalt/importer-abr";

const abrPath = process.argv[2];
const outDir = process.argv[3] || path.join(process.cwd(), "spikes", "abr-test", "azphalt");

if (!abrPath) {
  console.error("Usage: node scripts/test-abr-azphalt.mjs <file.abr> [outDir]");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

try {
  const bytes = fs.readFileSync(abrPath);
  const parsed = parseAbr(bytes);
  console.log("ABR:", abrPath);
  console.log("version:", parsed.version, "sub:", parsed.subVersion);
  console.log("brushes:", parsed.brushes.length);

  for (const brush of parsed.brushes.slice(0, 5)) {
    console.log("---");
    console.log("name:", brush.name);
    console.log("kind:", brush.kind);
    console.log("size:", brush.width + "x" + brush.height, "depth:", brush.depth);
    console.log("spacing:", brush.spacing);
    console.log("params keys:", Object.keys(brush.params || {}).join(", "));
    console.log("params:", JSON.stringify(brush.params || {}).slice(0, 1200));
  }

  const sampled = parsed.brushes.filter((b) => b.kind === "sampled" && b.gray);
  const count = Math.min(sampled.length, 6);
  for (let i = 0; i < count; i++) {
    const brush = sampled[i];
    const png = encodeGrayPng(brush.width, brush.height, brush.gray);
    const file = path.join(outDir, `brush-${String(i + 1).padStart(3, "0")}.png`);
    fs.writeFileSync(file, png);
    console.log("saved:", file);
  }
} catch (error) {
  console.error("ERROR:", error && error.stack ? error.stack : error);
  process.exit(1);
}
