const fs = require("fs");
const path = require("path");
const { parseAbr } = require("../.tmp/abr-parser.cjs");

const abrPath = process.argv[2];
const outDir = process.argv[3] || path.join(__dirname, "..", "spikes", "abr-test");

if (!abrPath) {
  console.error("Usage: node scripts/test-abr.cjs <file.abr> [outDir]");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

try {
  const buffer = fs.readFileSync(abrPath);
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  const brushes = parseAbr(arrayBuffer);

  console.log("ABR:", abrPath);
  console.log("brushes:", brushes.length);

  for (const brush of brushes.slice(0, 5)) {
    const data = brush.brushData || {};
    console.log("---");
    console.log("name:", brush.name);
    console.log("size:", brush.width + "x" + brush.height);
    console.log("keys:", Object.keys(data).join(", "));
    console.log("data:", JSON.stringify(data).slice(0, 1200));
  }

  const count = Math.min(brushes.length, 6);
  for (let i = 0; i < count; i++) {
    const file = path.join(outDir, `brush-${String(i + 1).padStart(3, "0")}.png`);
    fs.writeFileSync(file, brushes[i].pngData);
    console.log("saved:", file);
  }
} catch (error) {
  console.error("ERROR:", error && error.stack ? error.stack : error);
  process.exit(1);
}
