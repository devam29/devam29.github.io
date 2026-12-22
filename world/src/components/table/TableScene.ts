// Step 25: draws the hologram table. The rules (where, how fast, how far) are in lib/table.ts; this file only turns them into light.
import * as THREE from "three";
import * as G from "@/components/table/glsl";
import { heightAt, type Land } from "@/components/table/land";
import { HOVER, ThingView } from "@/components/table/thing3d";
import { Avalanche, GRID, SIM_CELLS, bestRelease, cell, fallLine, type Release, type Snow } from "@/lib/table";
import type { Thing } from "@/lib/thing";

export type Mode = "light" | "slope" | "snow" | "photo";
const MODES: Mode[] = ["light", "slope", "snow", "photo"];
const { HALF, RADIUS } = G;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
type View = { x: number; y: number; z: number; far: number; turn: number; tilt: number };
export type Reading = { heightM: number; slope: number; faces: string } | null;

const FACES = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export class TableScene {
  readonly camera = new THREE.PerspectiveCamera(36, 1, 1, 900);
  quality = 1;
  land: Land | null = null;
  run: Avalanche | null = null;
  /** Dev moved the view himself: then ORBIT does not turn it any more */
  touched = false;
  /** the page sizes the drawing again after the quality went down */
  onQuality: () => void = () => {};
  private slow = 0;
  private seen = 0;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private u = {
    time: { value: 0 }, rise: { value: 0 }, busy: { value: 0 }, base: { value: 0 }, unit: { value: 0.01 }, relief: { value: 1000 }, stepM: { value: 50 }, snowM: { value: 1500 }, cellM: { value: 20 },
    mode: { value: new THREE.Vector4(1, 0, 0, 0) }, pick: { value: -1 }, show: { value: 0 }, speed: { value: 0 }, box: { value: new THREE.Vector4(0, 0, 1, 0) }, ripple: { value: new THREE.Vector4(0, 0, 0, 0) }, px: { value: 1 },
    HT: { value: null as THREE.Texture | null }, ID: { value: null as THREE.Texture | null }, ED: { value: null as THREE.Texture | null }, AV: { value: null as THREE.Texture | null }, PH: { value: null as THREE.Texture | null },
  };
  private mode: Mode = "light";
  private showGoal = 0;
  private now: View = { x: 0, y: 2, z: 0, far: 230, turn: -0.55, tilt: 0.62 };
  private goal: View = { ...this.now, far: 205 };
  private wide = 1;
  private risen = 0;
  private snowData = new Float32Array(SIM_CELLS * SIM_CELLS * 4);
  private snowTexture: THREE.DataTexture;
  private air: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pillar: THREE.Mesh;
  private beam: THREE.Mesh;
  private ground: THREE.Object3D[] = [];
  private owed = 0;
  private main: THREE.WebGLRenderTarget | null = null;
  private soft: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private flat = new THREE.Scene();
  private flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>(new THREE.PlaneGeometry(2, 2));
  private passes: Record<"bright" | "blur" | "final", THREE.ShaderMaterial>;
  private size = { w: 1, h: 1 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.autoClear = false;
    if (!this.renderer.extensions.has("OES_texture_float_linear")) console.warn("Table: this graphics chip draws the land a little rougher");
    const empty = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    empty.needsUpdate = true;
    for (const k of ["ID", "ED", "PH"] as const) this.u[k].value = empty;
    this.snowTexture = new THREE.DataTexture(this.snowData, SIM_CELLS, SIM_CELLS, THREE.RGBAFormat, THREE.FloatType);
    this.snowTexture.minFilter = this.snowTexture.magFilter = THREE.LinearFilter;
    this.u.AV.value = this.snowTexture;

    const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
    const mat = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, ...more });
    const add = <T extends THREE.Object3D>(o: T) => {
      o.frustumCulled = false;
      this.scene.add(o);
      return o;
    };
    this.ground.push(add(new THREE.Mesh(new THREE.PlaneGeometry(RADIUS * 2, RADIUS * 2, 440, 440).rotateX(-Math.PI / 2), mat(G.LAND_V, G.LAND_F))));
    const rim = new THREE.CylinderGeometry(RADIUS, RADIUS, 1, 720, 1, true);
    this.ground.push(add(new THREE.Mesh(rim, mat(G.EDGE_V, G.EDGE_F, { ...glow, side: THREE.DoubleSide }))));
    // Step 29: the light that carries an object
    this.beam = add(new THREE.Mesh(new THREE.CylinderGeometry(46, 15, HOVER + 7, 96, 1, true).translate(0, (HOVER + 7) / 2 - 7, 0), mat(G.BEAM_V, G.BEAM_F, { ...glow, side: THREE.DoubleSide })));
    this.beam.visible = false;
    add(new THREE.Mesh(new THREE.CircleGeometry(96, 128).rotateX(-Math.PI / 2).translate(0, -7, 0), mat(G.DISC_V, G.DISC_F)));
    const dust = new Float32Array(700 * 3);
    let s = 9;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 700; k++) {
      const [a, r] = [rnd() * 6.283, Math.sqrt(rnd()) * 66];
      dust.set([Math.cos(a) * r, rnd() * 44, Math.sin(a) * r], k * 3);
    }
    const points = (position: Float32Array, more: [string, Float32Array, number][] = []) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(position, 3));
      for (const [n, a, size] of more) g.setAttribute(n, new THREE.BufferAttribute(a, size));
      return g;
    };
    add(new THREE.Points(points(dust), mat(G.DUST_V, G.DUST_F, glow)));
    this.pillar = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 8, 1, true).translate(0, 0.5, 0), mat(G.PILLAR_V, G.PILLAR_F, glow)));
    this.pillar.visible = false;
    this.air = add(new THREE.Points(points(new Float32Array(6000 * 3), [["dat", new Float32Array(6000 * 2), 2]]), mat(G.SNOW_V, G.SNOW_F, { transparent: true, depthWrite: false })));
    this.air.visible = false;

    this.quad.frustumCulled = false;
    this.flat.add(this.quad);
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms, vertexShader: G.PICTURE_V, fragmentShader, depthTest: false, depthWrite: false });
    this.passes = {
      bright: pass(G.BRIGHT_F, { A: { value: null } }),
      blur: pass(G.BLUR_F, { A: { value: null }, d: { value: new THREE.Vector2() } }),
      final: pass(G.FINAL_F, { A: { value: null }, B: { value: null }, time: this.u.time }),
    };
  }

  // ---------- the land ----------

  private swap(name: "HT" | "ID" | "ED" | "PH", t: THREE.Texture) {
    this.u[name].value?.dispose();
    this.u[name].value = t;
  }

  /** A new place rises from the table; the sharp version of the same place just takes over. */
  setLand(l: Land) {
    const same = this.land?.key === l.key;
    this.land = l;
    const t = new THREE.DataTexture(l.packed as Float32Array<ArrayBuffer>, GRID, GRID, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.swap("HT", t);
    this.u.base.value = l.baseM;
    this.u.unit.value = (128 / l.sideM) * l.taller;
    this.u.relief.value = l.reliefM;
    this.u.stepM.value = l.stepM;
    this.u.snowM.value = l.snowM;
    this.u.cellM.value = cell(l.sideM);
    this.pillar.visible = true;
    const top = this.heightUnits((GRID - 1) / 2, (GRID - 1) / 2);
    this.pillar.position.set(0, top, 0);
    this.pillar.scale.set(1, 9, 1);
    if (same) return;
    this.risen = 0;
    this.clearRun();
    this.showGoal = this.u.show.value = 0;
    this.u.pick.value = -1;
    this.home();
  }
  /** Before a new place comes: the old one sinks into the table */
  sink() {
    this.clearRun();
    this.showGoal = 0;
    this.land = null;
    this.pillar.visible = false;
  }
  setBusy(on: boolean) {
    this.busy = on;
  }
  private busy = false;

  // ---------- an object instead of land (step 29) ----------

  private thing: ThingView | null = null;
  private thingRise = 0;
  private apart = 0;
  lit = -1;
  setThing(t: Thing | null) {
    if (this.thing) {
      this.scene.remove(this.thing.group);
      this.thing.dispose();
    }
    this.thing = t && new ThingView(t);
    this.thingRise = this.apart = 0;
    this.lit = -1;
    this.beam.visible = !!t;
    this.ground.forEach((g) => (g.visible = !t));
    if (!this.thing) return;
    this.sink();
    this.scene.add(this.thing.group);
    this.touched = false;
    this.home();
  }
  /** 0 = together, 1 = all parts apart */
  pull(amount: number) {
    this.apart = clamp(amount);
    if (this.goal.far > 90) this.goal.far = 104 + this.apart * 15; // step back, unless Dev has gone close to look at something
    return this.apart;
  }
  get pulled() {
    return this.apart;
  }
  partAt(px: number, py: number): number {
    return this.thing ? this.thing.hit(this.ray(px, py)) : -1;
  }
  private ray(px: number, py: number) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / this.size.w) * 2 - 1, 1 - (py / this.size.h) * 2), this.camera);
    return ray;
  }

  setReleases(id: Uint8Array, edge: Uint8Array) {
    const make = (d: Uint8Array, smooth: boolean) => {
      const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, GRID, GRID, THREE.RedFormat);
      t.unpackAlignment = 1;
      if (smooth) t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    };
    this.swap("ID", make(id, false));
    this.swap("ED", make(edge, true));
  }
  setPhoto(c: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.anisotropy = 8;
    this.swap("PH", t);
  }
  setMode(m: Mode) {
    this.mode = m;
  }
  /** how strongly the release areas glow (0 to 1), and which one is picked (-1 = none) */
  setAreas(show: number, pick: number) {
    this.showGoal = show;
    this.u.pick.value = pick < 0 ? -1 : pick + 1;
  }

  private heightUnits(col: number, row: number) {
    const l = this.land;
    return l ? (heightAt(l, col, row) - l.baseM) * this.u.unit.value : 0;
  }
  /** grid column / row -> a point over the table */
  private place(col: number, row: number, up = 0) {
    const f = 128 / (GRID - 1);
    return new THREE.Vector3(col * f - HALF, this.heightUnits(col, row) + up, row * f - HALF);
  }

  // ---------- the avalanche ----------

  clearRun() {
    this.run = null;
    this.air.visible = false;
    this.u.box.value.w = 0;
    this.u.speed.value = 0;
  }

  release(a: Release, slabCm: number, snow: Snow) {
    const l = this.land;
    if (!l) return;
    const d = cell(l.sideM);
    const end = fallLine((c, r) => heightAt(l, c, r), a.col, a.row, l.sideM, 0.08);
    // Big enough for the whole way down: 3 to 6 km
    const size = Math.min(l.sideM * 0.9, clamp(Math.max(Math.abs(a.col - end.col), Math.abs(a.row - end.row)) * d + 2400, SIM_CELLS * 10, SIM_CELLS * 20));
    const corner = (p: number, q: number) => clamp(((p + q) / 2) * d, size / 2, l.sideM - size / 2) - size / 2;
    const at: [number, number] = [corner(a.col, end.col), corner(a.row, end.row)];
    const from = a.cells.map((k) => ({ x: ((k % GRID) + Math.random() - 0.5) * d, y: (((k / GRID) | 0) + Math.random() - 0.5) * d }));
    this.run = new Avalanche(at, (x, y) => heightAt(l, x / d, y / d), from, a.hectares * 10_000, slabCm / 100, snow, size);
    const f = 128 / l.sideM;
    this.u.box.value.set((at[0] - 5) * f - HALF, (at[1] - 5) * f - HALF, size * f, 1);
    this.u.speed.value = 0;
    this.owed = 0;
    this.air.visible = true;
    const p = this.place(a.col, a.row);
    this.ripple(p.x, p.z);
    this.goal.far = Math.min(this.goal.far, 52 * Math.sqrt(12_800 / l.sideM));
    this.paintRun();
  }

  /** After it came to rest: step back until the whole track is in the picture */
  private wholeTrack() {
    const [r, l] = [this.run, this.land];
    if (!r || !l) return;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < SIM_CELLS * SIM_CELLS; k++) {
      if (r.fastest[k] < 2) continue;
      const [i, j] = [k % SIM_CELLS, (k / SIM_CELLS) | 0];
      [x0, x1, y0, y1] = [Math.min(x0, i), Math.max(x1, i), Math.min(y0, j), Math.max(y1, j)];
    }
    if (x1 < x0) return;
    const d = cell(l.sideM);
    const c = (r.cellM / d) as number;
    const p = this.place(r.corner[0] / d + ((x0 + x1) / 2) * c, r.corner[1] / d + ((y0 + y1) / 2) * c);
    const wide = (Math.hypot(x1 - x0, y1 - y0) * r.cellM * 128) / l.sideM;
    Object.assign(this.goal, { x: p.x, y: p.y + 1, z: p.z, far: clamp(wide * 1.75 + 14, 34, 150), tilt: Math.max(0.5, this.goal.tilt) });
  }

  private paintRun() {
    const [r, l] = [this.run, this.land];
    if (!r || !l) return;
    const M = SIM_CELLS;
    const v = r.fastest;
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++) {
        const k = j * M + i;
        this.snowData[k * 4] = r.depth[k];
        this.snowData[k * 4 + 1] = i && j && i < M - 1 && j < M - 1 ? (v[k] * 2 + v[k - 1] + v[k + 1] + v[k - M] + v[k + M]) / 6 : 0;
      }
    this.snowTexture.needsUpdate = true;
    const pos = this.air.geometry.attributes.position as THREE.BufferAttribute;
    const dat = this.air.geometry.attributes.dat as THREE.BufferAttribute;
    const f = 128 / l.sideM;
    const d = cell(l.sideM);
    const n = r.parcels;
    for (let k = 0; k < n; k++) {
      const [x, y] = [r.corner[0] + r.x[k], r.corner[1] + r.y[k]];
      const e = clamp(Math.hypot(r.vx[k], r.vy[k]) / 34);
      // Dry powder flies up when it is fast, wet snow stays on the ground
      const up = (r.snow === "dry" ? 150 : 35) * e * r.luck[k] ** 2 * this.u.unit.value;
      pos.setXYZ(k, x * f - HALF + (r.luck[(k * 7) % n] - 0.5) * e * 50 * f, this.heightUnits(x / d, y / d) + 0.06 + up, y * f - HALF + (r.luck[(k * 13) % n] - 0.5) * e * 50 * f);
      dat.setXY(k, e, r.luck[k]);
    }
    pos.needsUpdate = dat.needsUpdate = true;
  }

  // ---------- looking around ----------

  home() {
    this.goal = this.thing ? { x: 0, y: HOVER * 0.86, z: 0, far: 104 + this.apart * 15, turn: this.now.turn, tilt: 0.24 } : { x: 0, y: 2, z: 0, far: 205, turn: this.now.turn, tilt: 0.62 };
    this.touched = false;
  }
  lookAt(a: Release) {
    const l = this.land;
    if (!l) return;
    const p = this.place(a.col, a.row);
    const k = Math.round(a.row) * GRID + Math.round(a.col);
    const len = Math.hypot(l.shape.east[k], l.shape.south[k]) || 1;
    const [dx, dz] = [-l.shape.east[k] / len, -l.shape.south[k] / len];
    let turn = Math.atan2(dx, dz) + 0.45;
    while (turn - this.now.turn > Math.PI) turn -= Math.PI * 2;
    while (turn - this.now.turn < -Math.PI) turn += Math.PI * 2;
    const s = 12_800 / l.sideM;
    this.goal = { x: p.x + dx * 7 * s, y: p.y * 0.7, z: p.z + dz * 7 * s, far: 62 * Math.sqrt(s), turn, tilt: 0.5 };
    this.touched = true;
  }
  turn(dx: number, dy: number) {
    this.touched = true;
    this.goal.turn -= dx;
    this.goal.tilt = clamp(this.goal.tilt + dy, 0.12, 1.4);
  }
  zoom(factor: number) {
    this.touched = true;
    this.goal.far = clamp(this.goal.far * factor, 14, 300);
    if (this.goal.far > 150) {
      this.goal.x *= 0.8;
      this.goal.z *= 0.8;
    }
  }
  ripple(x: number, z: number) {
    this.u.ripple.value.set(x, z, 1, 0);
  }

  /** A point on the screen -> the grid spot of the land under it */
  hit(px: number, py: number): { col: number; row: number } | null {
    if (!this.land) return null;
    const { origin: o, direction: d } = this.ray(px, py).ray;
    const p = new THREE.Vector3();
    const ceiling = this.land.reliefM * this.u.unit.value + 1;
    for (let t = d.y < 0 ? Math.max(0, (ceiling - o.y) / d.y) : 0, n = 0; n < 1400; n++, t += 0.2) {
      p.copy(d).multiplyScalar(t).add(o);
      if (p.y < -6) return null;
      if (Math.hypot(p.x, p.z) > RADIUS) continue;
      const [col, row] = [((p.x + HALF) / 128) * (GRID - 1), ((p.z + HALF) / 128) * (GRID - 1)];
      if (p.y <= this.heightUnits(col, row)) return { col, row };
    }
    return null;
  }
  read(at: { col: number; row: number } | null): Reading {
    if (!at || !this.land) return null;
    const k = Math.round(at.row) * GRID + Math.round(at.col);
    const { slope, east, south } = this.land.shape;
    // the fall line points down; north is up on the grid
    const a = Math.atan2(-east[k], south[k]) / (Math.PI / 4);
    return { heightM: heightAt(this.land, at.col, at.row), slope: slope[k], faces: slope[k] < 3 ? "" : FACES[((Math.round(a) % 8) + 8) % 8] };
  }
  areaAt(at: { col: number; row: number }): number {
    const id = this.land?.release?.id;
    if (!id) return -1;
    const [c, r] = [Math.round(at.col), Math.round(at.row)];
    for (let q = 0; q < 6; q++) for (let b = -q; b <= q; b++) for (let a = -q; a <= q; a++) {
      const v = id[clamp(r + b, 0, GRID - 1) * GRID + clamp(c + a, 0, GRID - 1)];
      if (v) return v - 1;
    }
    return -1;
  }
  best(): number {
    const l = this.land;
    return l?.release ? bestRelease(l.release.areas, (c, r) => heightAt(l, c, r), l.sideM) : -1;
  }

  /** The names, as points on the screen (null = not to be seen now) */
  labels(): { text: string; x: number; y: number }[] {
    if (this.thing) {
      const t = this.thing;
      // Pulled apart, every part has its name; together only the one Dev points at
      const some = t.apart > 0.55 ? t.thing.parts.map((_, i) => i) : this.lit >= 0 ? [this.lit] : [];
      return some.sort((a, b) => Number(b === this.lit) - Number(a === this.lit)).map((i) => {
        const p = t.middle(i).project(this.camera);
        return { text: t.thing.parts[i].name, x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h };
      });
    }
    if (!this.land || this.risen < 0.95) return [];
    return this.land.marks.flatMap((m) => {
      const spot = this.place(m.col, m.row, 1.4);
      if (this.hidden(spot)) return [];
      const p = spot.project(this.camera);
      return p.z < 1 ? [{ text: m.text, x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h }] : [];
    });
  }

  /** Is a mountain in front of this spot? */
  private hidden(spot: THREE.Vector3): boolean {
    const p = new THREE.Vector3();
    const way = this.camera.position.clone().sub(spot);
    const steps = 40;
    const reach = Math.min(1, 45 / way.length());
    for (let i = 1; i <= steps; i++) {
      p.copy(way).multiplyScalar((i / steps) * reach).add(spot);
      if (Math.hypot(p.x, p.z) > RADIUS) return false;
      if (p.y < this.heightUnits(((p.x + HALF) / 128) * (GRID - 1), ((p.z + HALF) / 128) * (GRID - 1))) return true;
    }
    return false;
  }

  // ---------- drawing ----------

  resize(w: number, h: number, shiftX: number, shiftY: number, wide: number) {
    this.size = { w, h };
    this.wide = wide;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.6) * this.quality;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.main?.dispose();
    this.soft?.forEach((t) => t.dispose());
    const [W, H] = [Math.max(4, Math.round(w * ratio)), Math.max(4, Math.round(h * ratio))];
    this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    const small = () => new THREE.WebGLRenderTarget(W >> 2, H >> 2, { type: THREE.HalfFloatType });
    this.soft = [small(), small()];
    this.u.px.value = H / 720;
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, -shiftX, -shiftY, w, h);
    this.camera.updateProjectionMatrix();
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.flat, this.flatCamera);
  }

  /** Returns true in the frame in which an avalanche comes to rest */
  draw(time: number, dt: number, calm: boolean): boolean {
    const { u, main, soft } = this;
    if (!main || !soft) return false;
    let ended = false;
    // A slow graphics chip gets a coarser picture instead of a jerky one
    if (++this.seen > 40 && !calm) {
      this.slow = this.slow * 0.95 + dt * 0.05;
      if (this.slow > 0.034 && this.quality > 0.5 && this.seen > 80) {
        this.quality -= 0.2;
        this.seen = this.slow = 0;
        this.onQuality();
      }
    }
    const k = 1 - Math.exp(-dt * 3);
    const ease = (from: number, to: number, f = k) => from + (to - from) * (calm ? 1 : f);
    u.time.value = calm ? 3 : time % 1000;
    this.risen = clamp(this.risen + (this.land ? dt / 2.2 : -dt / 0.35));
    if (calm) this.risen = this.land ? 1 : 0;
    u.rise.value = this.risen;
    u.busy.value = ease(u.busy.value, this.busy ? 1 : this.thing ? 0.45 : 0);
    if (this.thing) {
      this.thingRise = calm ? 1 : clamp(this.thingRise + dt / 2.4);
      this.thing.update(u.time.value, this.thingRise, this.apart, this.lit, calm ? 1 : k);
    }
    u.show.value = ease(u.show.value, this.showGoal);
    MODES.forEach((m, i) => u.mode.value.setComponent(i, ease(u.mode.value.getComponent(i), this.mode === m ? 1 : 0)));
    if (u.ripple.value.z > 0) u.ripple.value.w += dt * 14;

    const r = this.run;
    if (r?.running && this.land) {
      // Four times faster than real, in equal steps, whatever the frame rate
      this.owed = Math.min(0.5, this.owed + dt * 4);
      while (this.owed > 0.06 && r.running) {
        r.step(0.06);
        this.owed -= 0.06;
      }
      this.paintRun();
      let [x, y, w] = [0, 0, 0];
      for (let q = 0; q < r.parcels; q += 20) {
        const e = Math.hypot(r.vx[q], r.vy[q]) + 0.2;
        x += r.x[q] * e;
        y += r.y[q] * e;
        w += e;
      }
      const d = cell(this.land.sideM);
      const p = this.place((r.corner[0] + x / w) / d, (r.corner[1] + y / w) / d);
      Object.assign(this.goal, { x: p.x, y: p.y, z: p.z });
      ended = !r.running;
      if (ended) this.wholeTrack();
    } else if (r) {
      u.speed.value = ease(u.speed.value, 1, k * 0.5);
      const dat = this.air.geometry.attributes.dat as THREE.BufferAttribute;
      for (let q = 0; q < dat.count; q++) dat.setX(q, dat.getX(q) * 0.94);
      dat.needsUpdate = true;
    }

    if (!this.touched && !calm) this.goal.turn += dt * 0.05;
    const v = this.now;
    for (const q of ["x", "y", "z", "far", "turn", "tilt"] as const) v[q] = ease(v[q], this.goal[q]);
    const far = v.far * (v.far > 120 ? this.wide : 1);
    const c = Math.cos(v.tilt) * far;
    const cam = this.camera;
    cam.position.set(v.x + Math.sin(v.turn) * c, v.y + Math.sin(v.tilt) * far, v.z + Math.cos(v.turn) * c);
    const f = (GRID - 1) / 128;
    if (Math.hypot(cam.position.x, cam.position.z) < RADIUS) cam.position.y = Math.max(cam.position.y, this.heightUnits((cam.position.x + HALF) * f, (cam.position.z + HALF) * f) + 2);
    cam.lookAt(v.x, v.y, v.z);
    cam.updateMatrixWorld();

    const R = this.renderer;
    R.setRenderTarget(main);
    R.setClearColor(0x000001, 1);
    R.clear();
    R.render(this.scene, cam);
    const { bright, blur, final } = this.passes;
    bright.uniforms.A.value = main.texture;
    this.pass(bright, soft[0]);
    blur.uniforms.A.value = soft[0].texture;
    blur.uniforms.d.value.set(1.3 / soft[0].width, 0);
    this.pass(blur, soft[1]);
    blur.uniforms.A.value = soft[1].texture;
    blur.uniforms.d.value.set(0, 1.3 / soft[0].height);
    this.pass(blur, soft[0]);
    final.uniforms.A.value = main.texture;
    final.uniforms.B.value = soft[0].texture;
    this.pass(final, null);
    return ended;
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    for (const x of [this.main, ...(this.soft ?? []), this.quad.geometry, ...Object.values(this.passes), this.u.HT.value, this.u.ID.value, this.u.ED.value, this.u.AV.value, this.u.PH.value]) x?.dispose();
    this.renderer.dispose();
  }
}
