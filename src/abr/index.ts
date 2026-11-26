import { AbrBrushFile } from "./AbrBrushFile";

export interface ParsedAbrBrush {
  name: string;
  width: number;
  height: number;
  pngData: Uint8Array;
  brushData: Record<string, any>;
  brushId: string;
  index: number;
}

/**
 * Parse a Photoshop .ABR file into sampled brush tips.
 *
 * Compatibilidade: ABR v6+ com seções 8BIM `samp` e `desc`.
 * Retorna a imagem da ponta em PNG (grayscale) + os descritores disponíveis.
 */
export function parseAbr(data: ArrayBuffer): ParsedAbrBrush[] {
  const file: any = new AbrBrushFile(data);
  const result: ParsedAbrBrush[] = [];

  for (const sample of file.samples) {
    const pngData = sample.getOrCreatePNG();
    if (!pngData) continue;

    result.push({
      name: sample.brushName || `Brush ${sample.index + 1}`,
      width: sample.width,
      height: sample.height,
      pngData,
      brushData: sample.brushData || {},
      brushId: sample.brushId,
      index: sample.index
    });
  }

  return result;
}
