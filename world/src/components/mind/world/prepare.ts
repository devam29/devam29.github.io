// Step 24: gets the land ready once (about a second), then keeps it, so the MIND tab opens at once the next time.
// height.png and bake.webp were calculated beforehand: scripts/world/README.md says how.

export const X0 = -210;
export const Z0 = -190;
export const SX = 420;
export const SZ = 300;
export const FW = 1681;
export const FH = 1201;
/** One height every 0.25 units (10 m) */
export const G = 0.25;

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Random numbers that are the same every time: the trees must not jump between two visits. */
export function dice(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export type Trees = { tile: number; pos: Float32Array; kind: Float32Array };
export type Land = {
  heights: Float32Array;
  /** red = slope in x, green = slope in z, blue = hollow or ridge, alpha = forest */
  shape: Uint8Array;
  bake: HTMLImageElement;
  flat: Uint8Array; // the noise picture, 512 x 512
  deep: Uint8Array; // the noise block for the clouds, 64 x 64 x 64
  tree: Uint8Array; // two trees, painted
  trees: Trees[];
  height: (x: number, z: number) => number;
  noise: (x: number, z: number) => number;
};

const TILES_X = 14;
const breath = () => new Promise<void>((r) => setTimeout(r, 0));

const image = (url: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error(`${url} could not be loaded`));
    i.src = url;
  });

function pixels(i: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = i.width;
  c.height = i.height;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(i, 0, 0);
  return x.getImageData(0, 0, i.width, i.height).data;
}

/** Heights are stored as small differences to their neighbours, which makes the file five times smaller. */
export function unpackHeights(d: ArrayLike<number>, w: number, h: number): Float32Array {
  const n = w * h;
  const q = new Int32Array(n);
  const out = new Float32Array(n);
  for (let j = 0, k = 0; j < h; j++)
    for (let i = 0; i < w; i++, k++) {
      const z = d[k * 4] | (d[(k + n) * 4] << 8);
      const v = z & 1 ? -((z + 1) >> 1) : z >> 1;
      q[k] = v + (i && j ? q[k - 1] + q[k - w] - q[k - w - 1] : i ? q[k - 1] : j ? q[k - w] : 0);
      out[k] = q[k] / 100 - 4;
    }
  return out;
}

function flatNoise(n: number, rnd: () => number) {
  const out = new Float32Array(n * n);
  const ridge = new Float32Array(n * n);
  let a = 0.5;
  for (let f = 4, o = 0; o < 6; o++, f *= 2, a *= 0.5) {
    const g = new Float32Array(f * f).map(rnd);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const [u, v] = [(x / n) * f, (y / n) * f];
        const [i, j] = [u | 0, v | 0];
        const [p, q] = [smooth(0, 1, u - i), smooth(0, 1, v - j)];
        const [i1, j1] = [(i + 1) % f, (j + 1) % f];
        const k = mix(mix(g[j * f + i], g[j * f + i1], p), mix(g[j1 * f + i], g[j1 * f + i1], p), q);
        const r = 1 - Math.abs(k * 2 - 1);
        out[y * n + x] += a * k;
        ridge[y * n + x] += a * r * r;
      }
  }
  const d = new Uint8Array(n * n * 4);
  const h = (x: number, y: number) => out[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      d[i * 4] = clamp(out[i] * 1.6 - 0.3) * 255;
      d[i * 4 + 1] = clamp(ridge[i]) * 255;
      d[i * 4 + 2] = clamp(0.5 + (h(x - 1, y) - h(x + 1, y)) * 5) * 255;
      d[i * 4 + 3] = clamp(0.5 + (h(x, y - 1) - h(x, y + 1)) * 5) * 255;
    }
  return d;
}

function deepNoise(n: number, rnd: () => number) {
  const o = new Float32Array(n * n * n);
  let a = 0.55;
  for (let f = 4, k = 0; k < 4; k++, f *= 2, a *= 0.5) {
    const g = new Float32Array(f * f * f).map(rnd);
    const at = (x: number, y: number, z: number) => g[((z % f) * f + (y % f)) * f + (x % f)];
    for (let z = 0; z < n; z++)
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const [u, v, w] = [(x / n) * f, (y / n) * f, (z / n) * f];
          const [i, j, l] = [u | 0, v | 0, w | 0];
          const [p, q, r] = [smooth(0, 1, u - i), smooth(0, 1, v - j), smooth(0, 1, w - l)];
          const low = mix(mix(at(i, j, l), at(i + 1, j, l), p), mix(at(i, j + 1, l), at(i + 1, j + 1, l), p), q);
          const high = mix(mix(at(i, j, l + 1), at(i + 1, j, l + 1), p), mix(at(i, j + 1, l + 1), at(i + 1, j + 1, l + 1), p), q);
          o[(z * n + y) * n + x] += a * mix(low, high, r);
        }
  }
  return Uint8Array.from(o, (v) => clamp(v * 1.5 - 0.27) * 255);
}

/** A spruce (left) and a golden larch (right), painted branch by branch. */
function paintTrees(rnd: () => number) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  for (const larch of [false, true]) {
    const cx = larch ? 384 : 128;
    x.fillStyle = larch ? "#4a3420" : "#2c2118";
    x.fillRect(cx - 4, 300, 8, 212);
    for (let y = 16; y < 488; y += larch ? 5 : 4) {
      const w = ((y - 10) / 478) * (larch ? 86 : 100) * (0.75 + 0.35 * Math.sin(y * 0.21) + 0.2 * rnd());
      for (let k = 0; k < (larch ? 15 : 22); k++) {
        const s = rnd() * 2 - 1;
        const down = w * Math.abs(s) * (larch ? 0.18 : 0.34);
        const light = larch ? 28 + rnd() * 26 : (9 + rnd() * 17 + (s < 0 ? 7 : 0)) * 0.92;
        x.strokeStyle = larch ? `hsl(${34 + rnd() * 12} ${58 + rnd() * 18}% ${light}%)` : `hsl(${92 + rnd() * 40} ${13 + rnd() * 13}% ${light}%)`;
        x.lineWidth = larch ? 2 : 2.6;
        x.beginPath();
        x.moveTo(cx, y);
        x.quadraticCurveTo(cx + s * w * 0.5, y + down * 0.3, cx + s * w, y + down + rnd() * 5);
        x.stroke();
      }
    }
  }
  const d = x.getImageData(0, 0, 512, 512).data;
  // The empty parts get the tree's colour too, or far trees would have a dark edge
  for (let k = 0; k < d.length; k += 4)
    if (d[k + 3] < 8) {
      const larch = (k >> 2) % 512 > 255;
      d[k] = larch ? 96 : 24;
      d[k + 1] = larch ? 66 : 36;
      d[k + 2] = larch ? 22 : 20;
    }
  return new Uint8Array(d.buffer.slice(0));
}

async function prepare(): Promise<Land> {
  const [packed, bake] = await Promise.all([image("data/height.png"), image("data/bake.webp")]);
  const rnd = dice(5);
  const heights = unpackHeights(pixels(packed), FW, FH);
  await breath();
  const flat = flatNoise(512, rnd);
  await breath();
  const deep = deepNoise(64, rnd);
  await breath();
  const noise = (x: number, z: number) => flat[((((z * 512) | 0) & 511) * 512 + (((x * 512) | 0) & 511)) * 4] / 255;
  const height = (x: number, z: number) => {
    const u = clamp((x - X0) / G, 0, FW - 1.001);
    const v = clamp((z - Z0) / G, 0, FH - 1.001);
    const [i, j] = [u | 0, v | 0];
    const [a, b] = [u - i, v - j];
    const k = j * FW + i;
    return (heights[k] * (1 - a) + heights[k + 1] * a) * (1 - b) + (heights[k + FW] * (1 - a) + heights[k + FW + 1] * a) * b;
  };

  const shape = new Uint8Array(FW * FH * 4);
  const wood = new Float32Array(FW * FH);
  for (let j = 0; j < FH; j++) {
    if (j % 300 === 299) await breath();
    for (let i = 0; i < FW; i++) {
      const k = j * FW + i;
      const l = i ? k - 1 : k;
      const r = i < FW - 1 ? k + 1 : k;
      const t = j ? k - FW : k;
      const b = j < FH - 1 ? k + FW : k;
      const dx = (heights[l] - heights[r]) / ((r - l) * G);
      const dz = (heights[t] - heights[b]) / (((b - t) / FW) * G);
      const m = 1 / Math.hypot(dx, 1, dz);
      const hollow = i > 4 && j > 4 && i < FW - 5 && j < FH - 5 ? (heights[k - 4] + heights[k + 4] + heights[k - 4 * FW] + heights[k + 4 * FW] - 4 * heights[k]) * 0.25 : 0;
      const [x, z, y] = [X0 + i * G, Z0 + j * G, heights[k]];
      // Forest: in patches, not too high, not too steep, not on the shore
      const patch = noise(x * 0.0061 + 0.2, z * 0.0061) * 0.75 + noise(x * 0.031, z * 0.031) * 0.25;
      const w = smooth(0.4, 0.5, patch - Math.max(0, y - 9) * 0.045 + clamp(hollow, -0.3, 0.3) * 0.12) * smooth(0.6, 1.4, y) * smooth(0.36, 0.27, 1 - m) * smooth(15, 11, y);
      wood[k] = w;
      shape[k * 4] = 127.5 + dx * m * 127.5;
      shape[k * 4 + 1] = 127.5 + dz * m * 127.5;
      shape[k * 4 + 2] = clamp(0.5 + hollow * 0.55) * 255;
      shape[k * 4 + 3] = w * 255;
    }
  }
  await breath();

  const by = new Map<number, number[]>();
  for (let n = 0, k = 0; n < 1_500_000 && k < 120_000; n++) {
    const x = X0 + 6 + rnd() * (SX - 12);
    const z = Z0 + 6 + rnd() * (SZ - 12);
    if (rnd() > wood[(((z - Z0) / G) | 0) * FW + (((x - X0) / G) | 0)] * 0.9) continue;
    // a free meadow around the lake: that is where the people are
    if (Math.hypot((x + 10) / 30, (z - 45) / 19.5) < 1) continue;
    const y = height(x, z);
    const tile = (((z - Z0) / 30) | 0) * TILES_X + (((x - X0) / 30) | 0);
    const larch = y > 7 + noise(x * 0.02, z * 0.02) * 5 && rnd() < 0.62;
    if (!by.has(tile)) by.set(tile, []);
    by.get(tile)!.push(x, y - 0.03, z, (0.62 + rnd() * 0.55) * (larch ? 0.8 : 1), rnd() * 6.28, (larch ? 0.5 : 0) + rnd() * 0.49);
    k++;
  }
  const trees = [...by].map(([tile, a]) => {
    const n = a.length / 6;
    const pos = new Float32Array(n * 4);
    const kind = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pos.set(a.slice(i * 6, i * 6 + 4), i * 4);
      kind.set(a.slice(i * 6 + 4, i * 6 + 6), i * 2);
    }
    return { tile, pos, kind };
  });
  return { heights, shape, bake, flat, deep, tree: paintTrees(rnd), trees, height, noise };
}

let ready: Promise<Land> | null = null;
export function getLand(): Promise<Land> {
  ready ??= prepare().catch((e) => {
    ready = null; // try again on the next visit
    throw e;
  });
  return ready;
}
