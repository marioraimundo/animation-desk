import { readAbr } from "ag-psd";
import { encode } from "fast-png";

export interface AbrTip {
  id: string;
  name: string;
  width: number;
  height: number;
  spacing: number;
  angle: number;
  roundness: number;
  diameter: number;
  dataUrl: string;
}

function alphaToPng(alpha: Uint8Array, width: number, height: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  const count = Math.min(alpha.length, width * height);

  for (let i = 0; i < count; i++) {
    const offset = i * 4;
    rgba[offset] = 255;
    rgba[offset + 1] = 255;
    rgba[offset + 2] = 255;
    rgba[offset + 3] = alpha[i];
  }

  return encode({ width, height, data: rgba, channels: 4 });
}

/**
 * Parse a Photoshop .ABR using ag-psd (MIT).
 *
 * Suporta v6, v7, v9 e v10 (minor 1/2), incluindo o Legacy Brushes.abr v10.2.
 * Retorna apenas presets "sampled" que tenham um bitmap correspondente.
 */
export function parseAbr(data: ArrayBuffer): AbrTip[] {
  const abr: any = readAbr(new Uint8Array(data), { logMissingFeatures: false });
  const samples = new Map<string, any>();

  for (const sample of abr.samples || []) {
    if (!sample || !sample.id || !sample.alpha) continue;
    const width = Number(sample.bounds && sample.bounds.w) || 0;
    const height = Number(sample.bounds && sample.bounds.h) || 0;
    if (width <= 0 || height <= 0) continue;
    if (sample.alpha.length < width * height) continue;
    samples.set(sample.id, sample);
  }

  const tips: AbrTip[] = [];

  for (let index = 0; index < (abr.brushes || []).length; index++) {
    const brush = abr.brushes[index];
    const shape = brush && brush.shape;
    if (!shape || shape.type !== "sampled" || !shape.sampledData) continue;

    const sample = samples.get(shape.sampledData);
    if (!sample) continue;

    const width = Number(sample.bounds.w);
    const height = Number(sample.bounds.h);
    const png = alphaToPng(sample.alpha, width, height);
    const spacing = Number(shape.spacing) > 0 ? Number(shape.spacing) * 100 : 25;

    tips.push({
      id: `abr_${index}_${shape.sampledData}`,
      name: brush.name || shape.name || `Brush ${index + 1}`,
      width,
      height,
      spacing: Math.max(1, spacing),
      angle: Number(shape.angle) || 0,
      roundness: Math.max(1, Math.min(100, (Number(shape.roundness) || 1) * 100)),
      diameter: Number(shape.size) || Math.max(width, height),
      dataUrl: "data:image/png;base64," + Buffer.from(png).toString("base64")
    });
  }

  return tips;
}
