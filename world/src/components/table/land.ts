// Step 25: gets a place ready for the table and keeps the last few in memory, so going back to one is instant.
import { DAVOS, GRID, contourStep, exaggeration, marksOf, releaseAreas, shapeOf, snowLineM, waterOf, type Mark, type ReleaseMap, type Shape, type TablePlace } from "@/lib/table";

export type Land = {
  key: string;
  place: TablePlace;
  sideM: number;
  sharp: boolean;
  heights: Float32Array;
  shape: Shape;
  /** height in metres, slope east, slope south, water: one picture for the graphics chip */
  packed: Float32Array;
  baseM: number;
  reliefM: number;
  stepM: number;
  snowM: number;
  taller: number;
  marks: Mark[];
  /** null until they are worked out (a moment after the land is on the table) */
  release: ReleaseMap | null;
};

export const landKey = (p: TablePlace, sideM: number) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)},${sideM}`;
const MID = (GRID - 1) / 2;
/** Is this spot on the round table? */
export const onTable = (col: number, row: number) => Math.hypot(col - MID, row - MID) < MID * (57 / 64);

function makeLand(place: TablePlace, sideM: number, heights: Float32Array, sharp: boolean): Land {
  const shape = shapeOf(heights, sideM);
  let [lo, hi] = [Infinity, -Infinity];
  for (let j = 0; j < GRID; j += 2) for (let i = 0; i < GRID; i += 2) if (onTable(i, j)) {
    lo = Math.min(lo, heights[j * GRID + i]);
    hi = Math.max(hi, heights[j * GRID + i]);
  }
  const reliefM = Math.max(20, hi - lo);
  const water = reliefM > 120 ? waterOf(heights, sideM) : new Uint8Array(GRID * GRID);
  const packed = new Float32Array(GRID * GRID * 4);
  for (let k = 0; k < GRID * GRID; k++) {
    packed[k * 4] = heights[k];
    packed[k * 4 + 1] = shape.east[k];
    packed[k * 4 + 2] = shape.south[k];
    packed[k * 4 + 3] = water[k] / 255;
  }
  return { key: landKey(place, sideM), place, sideM, sharp, heights, shape, packed, baseM: lo, reliefM, stepM: contourStep(reliefM), snowM: snowLineM(place.lat), taller: exaggeration(reliefM, sideM), marks: reliefM < 60 ? [] : marksOf(heights, place, sideM, onTable), release: null };
}

/** Davos: real heights, 641 x 641 points, 20 m apart. Stored as differences to the neighbour in half metres, so the file is small. */
export async function loadDavos(): Promise<Land> {
  const file = await (await fetch("data/davos.bin")).arrayBuffer();
  const head = new Uint8Array(file, 0, 2);
  // gzip, unless the server has unpacked it already
  const raw = new Uint8Array(head[0] === 0x1f && head[1] === 0x8b ? await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : file);
  const n = GRID * GRID;
  const h = new Float32Array(n);
  const at = (k: number) => ((raw[k] | (raw[n + k] << 8)) << 16) >> 16;
  for (let j = 0, left = 0; j < GRID; j++) {
    left += at(j * GRID);
    for (let i = 0, v = left; i < GRID; i++) {
      if (i) v += at(j * GRID + i);
      h[j * GRID + i] = v / 2;
    }
  }
  return makeLand(DAVOS, 12_800, h, true);
}

/** Works the release areas out (a quarter of a second), once per place. */
export function findReleases(land: Land): ReleaseMap {
  land.release ??= releaseAreas(land.heights, land.shape, land.sideM, land.snowM, onTable);
  return land.release;
}

/** Height at a spot between the grid points */
export function heightAt(land: Land, col: number, row: number): number {
  const u = Math.max(0, Math.min(GRID - 1.001, col));
  const v = Math.max(0, Math.min(GRID - 1.001, row));
  const [i, j] = [u | 0, v | 0];
  const [a, b] = [u - i, v - j];
  const k = j * GRID + i;
  const h = land.heights;
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + GRID] * (1 - a) + h[k + GRID + 1] * a) * b;
}
