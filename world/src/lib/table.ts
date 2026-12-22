// Step 25: the hologram table. Everything that is maths and rules: how a place becomes one square of heights, where snow could break loose,
// and how an avalanche runs. No drawing, no network (components/table draws, lib/server/table.ts downloads), so all of it is tested.
//
// Units: heights in metres. The square has GRID x GRID heights; row 0 is north, column 0 is west.
const tileOf = (lat: number, lon: number, z: number) => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
};

export const GRID = 641;
/** How wide the square can be, in metres: close, normal, wide */
export const SIDES = [6400, 12_800, 25_600] as const;
export type Side = (typeof SIDES)[number];
export const isSide = (n: number): n is Side => (SIDES as readonly number[]).includes(n);
export type TablePlace = { name: string; lat: number; lon: number };
export const DAVOS: TablePlace = { name: "Davos", lat: 46.8002, lon: 9.8362 };
/** Kept on the PC beforehand, so they are there at once (Davos first). */
export const READY_PLACES: TablePlace[] = [DAVOS, { name: "Matterhorn", lat: 45.9763, lon: 7.6586 }, { name: "Eiger", lat: 46.5775, lon: 8.0053 }];

// ---------- the square ----------

/** A square around a place in map-tile coordinates (Web Mercator, zoom z). Over 26 km the map scale is as good as constant. */
export function squareOf(lat: number, lon: number, sideM: number, z: number) {
  const c = tileOf(lat, lon, z);
  const half = sideM / 2 / ((40_075_017 * Math.cos((lat * Math.PI) / 180)) / 2 ** z);
  return { x0: c.x - half, y0: c.y - half, size: half * 2 };
}
/** The zoom with just enough detail: a finer one would only be slower, the source has about 25 to 30 m. */
export function zoomFor(lat: number, sideM: number, wantM = sideM / (GRID - 1)): number {
  const perPixel = (z: number) => (40_075_017 * Math.cos((lat * Math.PI) / 180)) / 2 ** z / 256;
  for (let z = 6; z < 13; z++) if (perPixel(z) <= wantM * 1.5) return z;
  return 13;
}
export function tilesOf(sq: { x0: number; y0: number; size: number }, z: number) {
  const out: { x: number; y: number }[] = [];
  const n = 2 ** z;
  // Half a pixel more on each side: the smoothing between pixels needs its neighbours
  const e = 1 / 256;
  for (let y = Math.floor(sq.y0 - e); y <= Math.floor(sq.y0 + sq.size + e); y++) for (let x = Math.floor(sq.x0 - e); x <= Math.floor(sq.x0 + sq.size + e); x++) if (y >= 0 && y < n) out.push({ x: ((x % n) + n) % n, y });
  return out;
}

export const cell = (sideM: number) => sideM / (GRID - 1);

/** Below this, there is seldom enough snow for an avalanche. A rough rule by latitude: 1,520 m in Davos, 2,300 m at Mount Fuji. */
export const snowLineM = (lat: number) => Math.round(Math.max(0, Math.min(4800, 4800 - Math.abs(lat) * 70)) / 10) * 10;

/** Contour lines at round heights, about 25 to 50 of them. */
export function contourStep(reliefM: number): number {
  for (const s of [1, 2, 5, 10, 20, 50, 100, 200]) if (reliefM / s <= 45) return s;
  return 500;
}
/** Flat land is drawn a little taller, high mountains as they are. */
export const exaggeration = (reliefM: number, sideM: number) => Math.max(1, Math.min(4, 19 / Math.max(0.1, reliefM / (sideM / 128))));

export type Shape = { slope: Float32Array; east: Float32Array; south: Float32Array; min: number; max: number };
/** Slope in degrees and the direction of the fall line, from the heights. */
export function shapeOf(h: Float32Array, sideM: number, n = GRID): Shape {
  const d = cell(sideM);
  const [slope, east, south] = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
  let [min, max] = [Infinity, -Infinity];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const [w, e, a, b] = [i ? k - 1 : k, i < n - 1 ? k + 1 : k, j ? k - n : k, j < n - 1 ? k + n : k];
      const gx = (h[e] - h[w]) / ((e - w) * d);
      const gy = (h[b] - h[a]) / (((b - a) / n) * d);
      east[k] = gx;
      south[k] = gy;
      slope[k] = Math.atan(Math.hypot(gx, gy)) * (180 / Math.PI);
      if (h[k] < min) min = h[k];
      if (h[k] > max) max = h[k];
    }
  return { slope, east, south, min, max };
}

/** Water: big, perfectly level patches, and everything at or below the sea. A guess (there is no water in elevation data). */
export function waterOf(h: Float32Array, sideM: number, n = GRID): Uint8Array {
  const flat = new Uint8Array(n * n);
  for (let j = 1; j < n - 1; j++)
    for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      let level = true;
      for (const e of [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1]) if (Math.abs(h[k + e] - h[k]) > 0.12) level = false;
      if (level || h[k] <= 0) flat[k] = 1;
    }
  const need = Math.max(30, 60_000 / cell(sideM) ** 2); // at least 6 hectares
  const seen = new Uint8Array(n * n);
  const out = new Uint8Array(n * n);
  for (let s = 0; s < n * n; s++) {
    if (!flat[s] || seen[s]) continue;
    const list = [s];
    seen[s] = 1;
    for (let q = 0; q < list.length; q++) for (const e of [1, -1, n, -n]) {
      const m = list[q] + e;
      if (flat[m] && !seen[m]) {
        seen[m] = 1;
        list.push(m);
      }
    }
    if (list.length >= need) for (const k of list) out[k] = 255;
  }
  return out;
}

// ---------- where snow could break loose ----------

export type Release = { cells: number[]; row: number; col: number; heightM: number; hectares: number };
export type ReleaseMap = { areas: Release[]; id: Uint8Array; edge: Uint8Array };

function blurred(src: Float32Array, times: number, n: number) {
  let a = src;
  for (let p = 0; p < times; p++) {
    const b = a.slice();
    for (let j = 2; j < n - 2; j++)
      for (let i = 2; i < n - 2; i++) {
        const k = j * n + i;
        b[k] = (a[k] * 2 + a[k - 2] + a[k + 2] + a[k - 2 * n] + a[k + 2 * n]) / 6;
      }
    a = b;
  }
  return a;
}

/**
 * Release areas: 28.5 to 52 degrees steep, above the snow line, facing one way, 2 to 25 hectares. A much simpler answer to the question of
 * Dev's thesis: grow an area from its highest spot while the slope keeps facing the same way, then smooth the outline by majority vote.
 * inside(col, row) = the part of the square that is on the round table.
 */
export function releaseAreas(h: Float32Array, shape: Shape, sideM: number, lowestM: number, inside: (col: number, row: number) => boolean, n = GRID): ReleaseMap {
  const d = cell(sideM);
  const ha = (d * d) / 10_000;
  const [least, most] = [Math.max(12, Math.round(3.4 / ha)), Math.max(40, Math.round(22 / ha))];
  const steep = blurred(shape.slope, d > 30 ? 2 : 4, n);
  const len = new Float32Array(n * n);
  const [ax, ay] = [new Float32Array(n * n), new Float32Array(n * n)];
  for (let k = 0; k < n * n; k++) {
    len[k] = Math.hypot(shape.east[k], shape.south[k]) || 1;
    ax[k] = -shape.east[k] / len[k];
    ay[k] = -shape.south[k] / len[k];
  }
  const [bx, by] = [blurred(ax, 5, n), blurred(ay, 5, n)];
  const ok = new Uint8Array(n * n);
  const start: number[] = [];
  for (let j = 4; j < n - 4; j++)
    for (let i = 4; i < n - 4; i++) {
      const k = j * n + i;
      if (steep[k] > 28.5 && steep[k] < 52 && h[k] > lowestM && inside(i, j)) {
        ok[k] = 1;
        if (i % 3 === 0 && j % 3 === 0) start.push(k);
      }
    }
  start.sort((a, b) => h[b] - h[a]);
  let id: Uint8Array = new Uint8Array(n * n);
  const taken = new Uint8Array(n * n);
  let count = 0;
  for (const s of start) {
    if (taken[s] || count >= 250) continue;
    const list = [s];
    taken[s] = 1;
    let [sx, sy] = [bx[s], by[s]];
    for (let q = 0; q < list.length && list.length < most; q++)
      for (const e of [1, -1, n, -n]) {
        const m = list[q] + e;
        if (!ok[m] || taken[m] || Math.abs(h[m] - h[s]) > 320) continue;
        if ((bx[m] * sx + by[m] * sy) / (Math.hypot(sx, sy) * Math.hypot(bx[m], by[m]) || 1) < 0.8) continue;
        taken[m] = 1;
        list.push(m);
        sx += bx[m];
        sy += by[m];
      }
    if (list.length < least) continue;
    count++;
    for (const k of list) id[k] = count;
  }
  // Clean outlines: every spot joins the area most of its neighbours belong to, a few times over
  const votes = new Uint8Array(256);
  for (let p = 0; p < 5; p++) {
    const o = id;
    id = o.slice();
    for (let j = 3; j < n - 3; j++)
      for (let i = 3; i < n - 3; i++) {
        const k = j * n + i;
        if (!o[k] && !o[k + 3] && !o[k - 3] && !o[k + 3 * n] && !o[k - 3 * n]) continue;
        const who: number[] = [];
        for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) if (!votes[o[k + b * n + a]]++) who.push(o[k + b * n + a]);
        let best = o[k];
        for (const w of who) if (votes[w] > votes[best]) best = w;
        for (const w of who) votes[w] = 0;
        id[k] = best;
      }
  }
  // Number them again: only what is still big enough
  const lists: number[][] = Array.from({ length: count + 1 }, () => []);
  for (let k = 0; k < n * n; k++) if (id[k]) lists[id[k]].push(k);
  const areas: Release[] = [];
  const next = new Uint8Array(count + 1);
  lists.forEach((cells, was) => {
    if (!was || cells.length < least * 0.9) return;
    let [col, row, heightM] = [0, 0, 0];
    for (const k of cells) {
      col += k % n;
      row += (k / n) | 0;
      heightM += h[k];
    }
    areas.push({ cells, col: col / cells.length, row: row / cells.length, heightM: heightM / cells.length, hectares: cells.length * ha });
    next[was] = areas.length;
  });
  for (let k = 0; k < n * n; k++) id[k] = next[id[k]];
  // edge = how much of the neighbourhood belongs to the same area: 128 is the outline (drawn as a smooth line)
  const edge = new Uint8Array(n * n);
  const wide = id.slice();
  for (let j = 3; j < n - 3; j++)
    for (let i = 3; i < n - 3; i++) {
      const k = j * n + i;
      let own = id[k];
      if (!own) for (const e of [1, -1, n, -n, 2, -2, 2 * n, -2 * n]) if (id[k + e]) {
        own = id[k + e];
        break;
      }
      if (!own) continue;
      wide[k] = own;
      let c = 0;
      for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) if (id[k + b * n + a] === own) c++;
      edge[k] = (c / 25) * 255;
    }
  return { areas, id: wide, edge };
}

/** Where the snow would go: down the steepest way until it is nearly flat. Returns the end point (col, row) and how much lower it is. */
export function fallLine(at: (col: number, row: number) => number, col: number, row: number, sideM: number, flat = 0.12, steps = 900) {
  const d = cell(sideM);
  let [x, y] = [col, row];
  const top = at(x, y);
  for (let k = 0; k < steps; k++) {
    const gx = (at(x + 2, y) - at(x - 2, y)) / (4 * d);
    const gy = (at(x, y + 2) - at(x, y - 2)) / (4 * d);
    const l = Math.hypot(gx, gy);
    if (l < flat) break;
    x = Math.max(3, Math.min(GRID - 4, x - (gx / l) * 0.6));
    y = Math.max(3, Math.min(GRID - 4, y - (gy / l) * 0.6));
  }
  return { col: x, row: y, dropM: top - at(x, y) };
}

/** The most impressive one: big, far to fall, and in the middle of the table. */
export function bestRelease(areas: Release[], at: (col: number, row: number) => number, sideM: number): number {
  let [best, score] = [-1, -1];
  areas.forEach((a, i) => {
    const f = fallLine(at, a.col, a.row, sideM);
    const out = Math.max(Math.hypot(a.col - 320, a.row - 320), Math.hypot(f.col - 320, f.row - 320)) / 320;
    const s = f.dropM * Math.min(a.hectares, 14) * (out < 0.55 ? 1.3 : out < 0.8 ? 1 : 0.15);
    if (s > score) [best, score] = [i, s];
  });
  return best;
}

// ---------- the avalanche ----------

export type Snow = "dry" | "wet";
/** Friction after Voellmy: mu holds the snow back on flat ground, xi (m/s2) brakes it when it is fast. Values in the usual range, not calibrated. */
export const FRICTION: Record<Snow, { mu: number; xi: number }> = { dry: { mu: 0.215, xi: 2200 }, wet: { mu: 0.33, xi: 1100 } };
export const SNOW_CM = { min: 30, max: 150, step: 10, start: 80 };

export const SIM_CELLS = 300;
const PARCELS = 6000;
const g0 = 9.81;

/**
 * Six thousand parcels of snow on a 10 m grid. Gravity pulls each one down the slope, thick snow pushes thin snow apart, Voellmy friction holds
 * it back. It is over when the movement is down to 7% of its peak (RAMMS stops in a similar way). A teaching model: no forest, no powder cloud
 * pressure, no snow picked up on the way.
 */
export class Avalanche {
  readonly cellM: number;
  /** metres inside the simulated square */
  readonly x = new Float32Array(PARCELS);
  readonly y = new Float32Array(PARCELS);
  readonly vx = new Float32Array(PARCELS);
  readonly vy = new Float32Array(PARCELS);
  /** a fixed random number per parcel */
  readonly luck = new Float32Array(PARCELS);
  readonly depth = new Float32Array(SIM_CELLS * SIM_CELLS);
  readonly fastest = new Float32Array(SIM_CELLS * SIM_CELLS);
  readonly volumeM3: number;
  time = 0;
  speed = 0;
  topSpeed = 0;
  reachM = 0;
  dropM = 0;
  /** part of the snow reached the border of the simulated square: the real run would be longer */
  left = false;
  running = true;
  private z = new Float32Array(SIM_CELLS * SIM_CELLS);
  private gx = new Float32Array(SIM_CELLS * SIM_CELLS);
  private gy = new Float32Array(SIM_CELLS * SIM_CELLS);
  private spare = new Float32Array(SIM_CELLS * SIM_CELLS);
  private hist = new Uint16Array(140);
  private peak = 0;
  private highest = -Infinity;
  private home: [number, number];

  /** corner = the north-west corner of the simulated square, in metres from the corner of the table's square */
  constructor(readonly corner: [number, number], groundAt: (xM: number, yM: number) => number, release: { x: number; y: number }[], areaM2: number, slabM: number, readonly snow: Snow, size = SIM_CELLS * 10, random: () => number = Math.random) {
    const M = SIM_CELLS;
    this.cellM = size / M;
    const c = this.cellM;
    this.volumeM3 = areaM2 * slabM;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) this.z[j * M + i] = groundAt(corner[0] + i * c, corner[1] + j * c);
    for (let p = 0; p < 2; p++) {
      this.spare.set(this.z);
      const o = this.spare;
      for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) {
        const k = j * M + i;
        this.z[k] = (o[k] * 4 + o[k - 1] + o[k + 1] + o[k - M] + o[k + M]) / 8;
      }
    }
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) {
      const k = j * M + i;
      this.gx[k] = (this.z[k + 1] - this.z[k - 1]) / (2 * c);
      this.gy[k] = (this.z[k + M] - this.z[k - M]) / (2 * c);
    }
    let [hx, hy] = [0, 0];
    for (let k = 0; k < PARCELS; k++) {
      const r = release[Math.floor(random() * release.length)];
      this.x[k] = r.x - corner[0];
      this.y[k] = r.y - corner[1];
      this.luck[k] = random();
      hx += this.x[k];
      hy += this.y[k];
      this.highest = Math.max(this.highest, this.z[this.cellOf(k)]);
    }
    this.home = [hx / PARCELS, hy / PARCELS];
  }

  private cellOf(k: number) {
    const M = SIM_CELLS;
    const i = Math.max(1, Math.min(M - 2, (this.x[k] / this.cellM + 0.5) | 0));
    const j = Math.max(1, Math.min(M - 2, (this.y[k] / this.cellM + 0.5) | 0));
    return j * M + i;
  }

  step(dt = 0.06) {
    if (!this.running) return;
    const M = SIM_CELLS;
    const c = this.cellM;
    const { x, y, vx, vy, luck, depth, spare, gx, gy } = this;
    const { mu, xi } = FRICTION[this.snow];
    const each = this.volumeM3 / PARCELS / (c * c);
    depth.fill(0);
    for (let k = 0; k < PARCELS; k++) {
      const u = Math.max(1, Math.min(M - 2.01, x[k] / c));
      const v = Math.max(1, Math.min(M - 2.01, y[k] / c));
      const [i, j] = [u | 0, v | 0];
      const [a, b] = [u - i, v - j];
      const q = j * M + i;
      depth[q] += each * (1 - a) * (1 - b);
      depth[q + 1] += each * a * (1 - b);
      depth[q + M] += each * (1 - a) * b;
      depth[q + M + 1] += each * a * b;
    }
    spare.set(depth);
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) {
      const k = j * M + i;
      depth[k] = (spare[k] * 4 + (spare[k - 1] + spare[k + 1] + spare[k - M] + spare[k + M]) * 2 + spare[k - M - 1] + spare[k - M + 1] + spare[k + M - 1] + spare[k + M + 1]) / 16;
    }
    this.hist.fill(0);
    let [far, low, sum, out] = [0, Infinity, 0, 0];
    for (let k = 0; k < PARCELS; k++) {
      const q = this.cellOf(k);
      const [sx, sy] = [gx[q], gy[q]];
      const s2 = 1 + sx * sx + sy * sy;
      const cos = 1 / Math.sqrt(s2);
      const thick = Math.max(0.25, depth[q]);
      let ax = (-g0 * (sx + ((depth[q + 1] - depth[q - 1]) / (2 * c)) * 1.1)) / s2;
      let ay = (-g0 * (sy + ((depth[q + M] - depth[q - M]) / (2 * c)) * 1.1)) / s2;
      // a little spread: no two parcels run exactly the same way
      const w = (luck[k] - 0.5) * 0.2;
      [ax, ay] = [ax - ay * w, ay + ax * w];
      let X = vx[k] + ax * dt;
      let Y = vy[k] + ay * dt;
      let v = Math.hypot(X, Y);
      const brake = (mu * (0.85 + 0.3 * luck[k]) * g0 * cos * cos + (g0 * v * v) / (xi * thick)) * dt;
      if (v <= brake) X = Y = v = 0;
      else {
        X *= 1 - brake / v;
        Y *= 1 - brake / v;
        v -= brake;
      }
      vx[k] = X;
      vy[k] = Y;
      x[k] = Math.max(c * 1.5, Math.min((M - 2.5) * c, x[k] + X * dt));
      y[k] = Math.max(c * 1.5, Math.min((M - 2.5) * c, y[k] + Y * dt));
      if (x[k] < c * 2 || y[k] < c * 2 || x[k] > (M - 3) * c || y[k] > (M - 3) * c) out++;
      const real = v / cos; // along the slope, not on the map
      this.hist[Math.min(139, real | 0)]++;
      sum += real;
      if (real > this.fastest[q]) this.fastest[q] = real;
      far = Math.max(far, Math.hypot(x[k] - this.home[0], y[k] - this.home[1]));
      low = Math.min(low, this.z[q]);
    }
    // The front: the fastest 3%, so one lonely parcel is not "the speed"
    let [n, f] = [0, 139];
    for (; f > 0 && n < PARCELS * 0.03; f--) n += this.hist[f];
    this.speed = f + 1;
    this.topSpeed = Math.max(this.topSpeed, this.speed);
    if (out > PARCELS * 0.02) this.left = true;
    this.reachM = far;
    this.dropM = this.highest - low;
    this.time += dt;
    this.peak = Math.max(this.peak, sum);
    if ((sum < this.peak * 0.07 && this.time > 10) || this.time > 240) {
      this.running = false;
      this.speed = 0;
    }
  }

  get parcels() {
    return PARCELS;
  }
}

// ---------- names ----------

/** Summits around Davos (heights from the national map). A name is shown only where the elevation data has a summit of that height. */
export const DAVOS_TOPS: [name: string, lat: number, lon: number, heightM: number][] = [
  ["Weissfluh", 46.8353, 9.7953, 2843], ["Schiahorn", 46.8156, 9.8028, 2709], ["Jakobshorn", 46.7722, 9.8492, 2590], ["Salezer Horn", 46.831, 9.828, 2536], ["Seehorn", 46.8181, 9.8822, 2238], ["Chüpfenflue", 46.795, 9.765, 2658], ["Rinerhorn", 46.7436, 9.7972, 2528],
];

export type Mark = { text: string; col: number; row: number };
/** The names over the land: known summits that check out, and the height of the other highest points. */
export function marksOf(h: Float32Array, place: TablePlace, sideM: number, inside: (col: number, row: number) => boolean, n = GRID): Mark[] {
  const d = cell(sideM);
  const spot = (lat: number, lon: number) => ({ col: n / 2 + ((lon - place.lon) * 111_320 * Math.cos((place.lat * Math.PI) / 180)) / d, row: n / 2 - ((lat - place.lat) * 111_320) / d });
  const out: Mark[] = [];
  const highest = (col: number, row: number, r: number) => {
    let best = -1;
    for (let j = Math.max(0, Math.round(row - r)); j <= Math.min(n - 1, row + r); j++) for (let i = Math.max(0, Math.round(col - r)); i <= Math.min(n - 1, col + r); i++) if (best < 0 || h[j * n + i] > h[best]) best = j * n + i;
    return best;
  };
  const free = (col: number, row: number, gap: number) => out.every((m) => Math.hypot(m.col - col, m.row - row) > gap / d);
  for (const [name, lat, lon, m] of DAVOS_TOPS) {
    const s = spot(lat, lon);
    if (s.col < 4 || s.row < 4 || s.col > n - 5 || s.row > n - 5) continue;
    const k = highest(s.col, s.row, 600 / d);
    const [col, row] = [k % n, (k / n) | 0];
    if (Math.abs(h[k] - m) <= 60 && inside(col, row)) out.push({ text: `${name} ${m} m`, col, row });
  }
  // The highest points that have no name yet
  const tops: number[] = [];
  const r = Math.round(700 / d);
  for (let j = r; j < n - r; j += 2) for (let i = r; i < n - r; i += 2) {
    const k = j * n + i;
    if (!inside(i, j)) continue;
    let top = true;
    for (let a = 0; a < 16 && top; a++) for (const q of [0.35, 0.7, 1]) if (h[(j + Math.round(Math.sin(a * 0.3927) * r * q)) * n + i + Math.round(Math.cos(a * 0.3927) * r * q)] > h[k]) top = false;
    if (top) tops.push(k);
  }
  tops.sort((a, b) => h[b] - h[a]);
  for (const k of tops) {
    if (out.length >= 9) break;
    const best = highest(k % n, (k / n) | 0, 3);
    const [col, row] = [best % n, (best / n) | 0];
    if (free(col, row, sideM / 9)) out.push({ text: `${Math.round(h[best])} m`, col, row });
  }
  return out;
}

export const kmh = (v: number) => `${Math.round((v * 3.6) / 5) * 5} km/h`;
export const metres = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${Math.round(v / 10) * 10} m`);
