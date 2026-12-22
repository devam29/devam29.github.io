// Step 24: draws the MIND world. It gets places and people from lib/climb.ts and knows nothing about Dev itself.
//
// One frame: 1. the lake's mirror picture (only near the lake)  2. land, forest, houses, people  3. clouds, at half size  4. put together + film colours
import * as THREE from "three";
import * as S from "@/components/mind/world/glsl";
import { box, cairn, canada, flag, house, shape, sign, tent } from "@/components/mind/world/shapes";
import { asideFilm, hugFilm, planShots, shotAt, STEP, thesisFilm, type Film, type Shot } from "@/components/mind/world/follow";
import { Person, TALL, gate, homeLife, lab, lakeLife, medal, paper, party, stage, station, talk } from "@/components/mind/world/people";
import { FH, FW, G, SX, SZ, X0, Z0, clamp, dice, getLand, mix, smooth, type Land } from "@/components/mind/world/prepare";
import { BALL_SPOT, GAZE_SPOT, ETH_VILLAGE, FIRST_STEPS, FIRST_VILLAGE, LEGS, STAGES, ASIDE, alongOf, distanceAt, pointAt, type Spot, type Vec, type Way } from "@/lib/climb";

const SUN = new THREE.Vector3(-0.66, 0.47, 0.58).normalize(); // must be the same as in scripts/world/gen.c: the shadows were made with it
const [TX, TZ, TILE] = [14, 10, 120];
const LAKE = { x: -10, z: 42, rx: 24, rz: 13.5 };
const STEPS = 90; // points per leg of the path

export type View = { at: Vec; far: number; turn: number; tilt: number };
export type Frame = { time: number; calm: boolean };
type Cloud = { at: THREE.Vector3; r: THREE.Vector3; on: number; spot?: string };

export class WorldScene {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.12, 1100);
  /** 1 = full quality; goes down by itself on a slow graphics chip */
  quality = 1;
  land!: Land;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private uniforms = {
    time: { value: 0 }, sun: { value: SUN }, eye: { value: new THREE.Vector3() }, clip: { value: -99 },
    NT: { value: null as THREE.Texture | null }, HT: { value: null as THREE.Texture | null }, NM: { value: null as THREE.Texture | null }, BK: { value: null as THREE.Texture | null },
  };
  private solid = this.material(S.SOLID_V, S.SOLID_F, {}, { side: THREE.DoubleSide });
  private lods: THREE.BufferGeometry[] = [];
  private tiles: { mesh: THREE.Mesh; box: THREE.Box3; far: number }[] = [];
  private forest: { mesh: THREE.Mesh; geometry: THREE.InstancedBufferGeometry; n: number; tile: number }[] = [];
  private lake!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private mirror = new THREE.WebGLRenderTarget(640, 400, { type: THREE.HalfFloatType });
  private mirrorCamera = new THREE.PerspectiveCamera();
  private mirrorMatrix = new THREE.Matrix4();
  private main: THREE.WebGLRenderTarget | null = null;
  private half: THREE.WebGLRenderTarget | null = null;
  private flatScene = new THREE.Scene();
  private flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>(new THREE.PlaneGeometry(2, 2));
  private cloudPass!: THREE.ShaderMaterial;
  private finalPass!: THREE.ShaderMaterial;
  private clouds: Cloud[] = [];
  private life = new THREE.Group(); // rebuilt when what ORBIT knows changes
  private fun: ReturnType<typeof lakeLife> | null = null;
  private home: ReturnType<typeof homeLife> | null = null;
  private stages: { id: string; s: number; face: [number, number]; at: Vec; set: { group: THREE.Group; tick: (t: number, he: boolean, eye: THREE.Vector3) => void } }[] = [];
  private shots: Shot[] = [];
  private canada: THREE.Object3D | null = null;
  private path: { mesh: THREE.Mesh; dots: THREE.InstancedMesh; points: THREE.Vector3[] } | null = null;
  private dev = { person: null as Person | null, halo: null as THREE.Mesh | null, book: null as THREE.Mesh | null, silver: null as THREE.Mesh | null, at: 0, walked: 0, last: -9, telling: false, here: 0, turn: 0 };
  private camps: { mesh: THREE.Mesh; done: boolean }[] = [];
  private walkedTo = "";
  private marks: { object: THREE.Object3D; spot: Spot }[] = [];
  private shapes = new Map<string, THREE.BufferGeometry>();
  private frustum = new THREE.Frustum();
  private gone = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.autoClear = false;
    this.quad.frustumCulled = false;
    this.flatScene.add(this.quad);
  }

  private material(vertexShader: string, fragmentShader: string, extra: Record<string, THREE.IUniform> = {}, options: THREE.ShaderMaterialParameters = {}) {
    return new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, ...extra }, vertexShader, fragmentShader: S.LIGHT + fragmentShader, ...options });
  }
  private add(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = this.scene) {
    const m = new THREE.Mesh(geometry, material);
    m.frustumCulled = false;
    parent.add(m);
    return m;
  }

  async load() {
    this.land = await getLand();
    if (this.gone) return;
    const { heights, shape: slopes, bake, flat, deep } = this.land;
    const data = (d: Uint8Array, w: number, h: number, repeat: boolean, sharp: number) => {
      const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, h);
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = sharp;
      t.needsUpdate = true;
      return t;
    };
    this.uniforms.NT.value = data(flat, 512, 512, true, 4);
    this.uniforms.NM.value = data(slopes, FW, FH, false, 8);
    const ht = new THREE.DataTexture(heights as Float32Array<ArrayBuffer>, FW, FH, THREE.RedFormat, THREE.FloatType);
    ht.needsUpdate = true;
    this.uniforms.HT.value = ht;
    const bk = new THREE.Texture(bake);
    bk.flipY = false;
    bk.minFilter = THREE.LinearMipmapLinearFilter;
    bk.anisotropy = 8;
    bk.needsUpdate = true;
    this.uniforms.BK.value = bk;

    this.buildTiles();
    this.buildFarMountains();
    const sky = this.add(new THREE.SphereGeometry(1, 32, 20), this.material(S.SKY_V, S.SKY_F, {}, { side: THREE.BackSide, depthWrite: false }));
    sky.renderOrder = -5;
    this.buildForest();
    this.buildVillages();
    this.buildLake();
    this.buildPasses(deep);
    this.scene.add(this.life);
  }

  /** The land in 140 tiles; a far tile uses fewer points. The heights are read from a picture on the graphics chip. */
  private buildTiles() {
    const grid = (n: number) => {
      const p: number[] = [];
      const ix: number[] = [];
      const m = n + 1;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push((i * TILE) / n, 0, (j * TILE) / n);
      const at = (i: number, j: number) => j * m + i;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) ix.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
      // A small skirt hangs down at every edge, so no gap shows between a near and a far tile
      const skirt = (f: (i: number) => number) => {
        for (let i = 0; i < n; i++) {
          const [a, b, k] = [f(i), f(i + 1), p.length / 3];
          for (const q of [a, b]) p.push(p[q * 3], -1, p[q * 3 + 2]);
          ix.push(a, k, b, b, k, k + 1, a, b, k, b, k + 1, k);
        }
      };
      skirt((i) => at(i, 0));
      skirt((i) => at(i, n));
      skirt((i) => at(0, i));
      skirt((i) => at(n, i));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(ix);
      return g;
    };
    this.lods = [120, 60, 30, 15].map(grid);
    const material = this.material(S.TILE_V, S.GROUND + S.TILE_F);
    const H = this.land.heights;
    for (let j = 0; j < TZ; j++)
      for (let i = 0; i < TX; i++) {
        let [lo, hi] = [99, -9];
        for (let b = 0; b <= TILE; b += 4)
          for (let a = 0; a <= TILE; a += 4) {
            const v = H[(j * TILE + b) * FW + i * TILE + a];
            lo = Math.min(lo, v);
            hi = Math.max(hi, v);
          }
        const mesh = this.add(this.lods[2], material);
        mesh.position.set(i * TILE, 0, j * TILE);
        const [x, z, w] = [X0 + i * TILE * G, Z0 + j * TILE * G, TILE * G];
        this.tiles.push({ mesh, far: 0, box: new THREE.Box3(new THREE.Vector3(x, lo - 1.5, z), new THREE.Vector3(x + w, hi + 1.5, z + w)) });
      }
  }

  /** Mountains behind the map, so the land never ends */
  private buildFarMountains() {
    const noise = this.land.noise;
    const ridge = (a: number, b: number) => (1 - Math.abs(noise(a, b) * 2 - 1)) ** 2;
    const g = new THREE.PlaneGeometry(1500, 1500, 300, 300).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const [x, z] = [p.getX(k), p.getZ(k)];
      const out = Math.hypot(Math.max(0, Math.abs(x) - SX / 2), Math.max(0, Math.abs(z + 40) - SZ / 2));
      if (out <= 0) {
        p.setY(k, -4);
        continue;
      }
      const wx = x + noise(x * 0.0013, z * 0.0013) * 60;
      const m = ridge(wx * 0.00115 + 0.1, z * 0.00115) * 0.62 + ridge(wx * 0.0031, z * 0.0031 + 0.3) * 0.26 + ridge(x * 0.0083, z * 0.0083) * 0.12;
      p.setY(k, smooth(0, 30, out) * 2 + smooth(12, 150, out) * (m * m * 62 + noise(x * 0.00061 + 0.4, z * 0.00061) * 8 - 4) - 1);
    }
    g.computeVertexNormals();
    this.add(g, this.material(S.FAR_V, S.GROUND + S.FAR_F));
  }

  /** Every tree is three crossed pictures of a tree */
  private buildForest() {
    const tt = new THREE.DataTexture(this.land.tree as Uint8Array<ArrayBuffer>, 512, 512);
    tt.generateMipmaps = true;
    tt.minFilter = THREE.LinearMipmapLinearFilter;
    tt.magFilter = THREE.LinearFilter;
    tt.needsUpdate = true;
    const [p, u, ix]: number[][] = [[], [], []];
    for (let k = 0; k < 3; k++) {
      const [c, s, o] = [Math.cos((k * Math.PI) / 3) * 0.27, Math.sin((k * Math.PI) / 3) * 0.27, p.length / 3];
      p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s);
      u.push(0, 1, 1, 1, 1, 0, 0, 0);
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const material = this.material(S.TREE_V, S.TREE_F, { TT: { value: tt } }, { side: THREE.DoubleSide });
    // No tree where people stand: at the special spots of the path, and at home
    const free = [...STAGES.map((q) => pointAt(q.s)), pointAt(0), pointAt(firstSteps(FIRST_STEPS))];
    for (const t of this.land.trees) {
      for (let k = 0; k < t.kind.length / 2; k++) if (free.some(([x, z]) => Math.hypot(t.pos[k * 4] - x, t.pos[k * 4 + 2] - z) < 2.3)) t.pos[k * 4 + 3] = 0;
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(ix);
      g.setAttribute("pos", new THREE.InstancedBufferAttribute(t.pos, 4));
      g.setAttribute("kind", new THREE.InstancedBufferAttribute(t.kind, 2));
      const n = t.kind.length / 2;
      g.instanceCount = n;
      this.forest.push({ mesh: this.add(g, material), geometry: g, n, tile: t.tile });
    }
  }

  private buildVillages() {
    const rnd = dice(77);
    const kinds = [house([0.62, 0.56, 0.47], [0.24, 0.1, 0.07], false), house([0.27, 0.16, 0.09], [0.12, 0.1, 0.1], true), house([0.7, 0.68, 0.64], [0.17, 0.15, 0.15], true)];
    const lists: Vec[][] = [[], [], []];
    const h = this.land.height;
    // No house where people listen to a talk, or in front of the camera at the end of the story
    const end = pointAt(firstSteps(FIRST_STEPS));
    const free: [number, number, number][] = [...STAGES.map((q): [number, number, number] => [...addTo(pointAt(q.s), q.face, 0.8), 2.6]), [end[0] - 1.6, end[1] + 1.9, 3.2]];
    for (const [[x, z], n, r] of [[FIRST_VILLAGE, 46, 8], [ETH_VILLAGE, 34, 8]] as const)
      for (let k = 0, m = 0; k < 900 && m < n; k++) {
        const [a, q] = [rnd() * 6.28, Math.sqrt(rnd()) * r];
        const [X, Z] = [x + Math.cos(a) * q, z + Math.sin(a) * q * 0.7];
        const y = h(X, Z);
        if (y < 0.4 || Math.abs(h(X + 0.7, Z) - y) > 0.2 || Math.abs(h(X, Z + 0.7) - y) > 0.2 || free.some((q) => Math.hypot(q[0] - X, q[1] - Z) < q[2]) || lists.flat().some((l) => Math.hypot(l[0] - X, l[2] - Z) < 1.05)) continue;
        lists[(rnd() * 3) | 0].push([X, y, Z]);
        m++;
      }
    const o = new THREE.Object3D();
    lists.forEach((l, k) => {
      const m = new THREE.InstancedMesh(kinds[k], this.solid, Math.max(1, l.length));
      l.forEach((p, i) => {
        o.position.set(p[0], p[1] + 0.12, p[2]);
        o.rotation.y = Math.round(rnd() * 3) * 1.57 + 0.3 + rnd() * 0.3;
        o.scale.setScalar(0.52 + rnd() * 0.22);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.count = l.length;
      m.frustumCulled = false;
      this.scene.add(m);
    });
  }

  private buildLake() {
    const material = this.material(S.LAKE_V, S.LAKE_F, { MR: { value: this.mirror.texture }, MM: { value: this.mirrorMatrix }, on: { value: 0 } });
    this.lake = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), material);
    this.lake.frustumCulled = false;
    this.lake.scale.set(LAKE.rx, 1, LAKE.rz);
    this.lake.position.set(LAKE.x, 0, LAKE.z);
    this.scene.add(this.lake);
  }

  private buildPasses(deep: Uint8Array) {
    const nc = new THREE.Data3DTexture(deep as Uint8Array<ArrayBuffer>, 64, 64, 64);
    nc.format = THREE.RedFormat;
    nc.wrapS = nc.wrapT = nc.wrapR = THREE.RepeatWrapping;
    nc.magFilter = nc.minFilter = THREE.LinearFilter;
    nc.needsUpdate = true;
    const none = { depthTest: false, depthWrite: false };
    this.cloudPass = this.material(S.PICTURE_V, S.CLOUD_F, {
      DP: { value: null }, NC: { value: nc }, iv: { value: new THREE.Matrix4() }, steps: { value: 30 },
      cc: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0)) }, cr: { value: Array.from({ length: 6 }, () => new THREE.Vector3(1, 1, 1)) },
    }, none);
    this.finalPass = new THREE.ShaderMaterial({ uniforms: { A: { value: null }, C: { value: null }, px: { value: new THREE.Vector2() }, time: this.uniforms.time }, vertexShader: S.PICTURE_V, fragmentShader: S.FINAL_F, ...none });
  }

  private glow(r: number, g: number, b: number) {
    return new THREE.ShaderMaterial({ uniforms: { tint: { value: new THREE.Vector3(r, g, b) } }, vertexShader: S.GLOW_V, fragmentShader: S.GLOW_F });
  }
  private shape(key: string, make: () => THREE.BufferGeometry) {
    if (!this.shapes.has(key)) this.shapes.set(key, make());
    return this.shapes.get(key)!;
  }

  // ---------- what ORBIT knows ----------

  /** Puts names, flags, people, camps and clouds where they belong. Called again whenever something changes. */
  setLife(spots: Spot[], way: Way) {
    const h = this.land.height;
    this.life.traverse((o) => {
      // shared shapes stay; only what was made for this one life goes
      if (o instanceof THREE.Mesh && o.userData.own) o.geometry.dispose();
    });
    this.life.clear();
    this.marks = [];
    this.camps = [];
    this.walkedTo = "";

    if (!this.path) {
      const points: THREE.Vector3[] = [];
      for (let k = 0; k <= LEGS.length * STEPS; k++) {
        const [x, z] = pointAt(k / STEPS);
        points.push(new THREE.Vector3(x, h(x, z), z));
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => p.clone().setY(p.y + 0.1))), points.length - 1, 0.085, 5);
      const mesh = this.add(g, this.glow(0.03, 0.52, 1.32));
      const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), this.glow(1.32, 0.38, 0.04), points.length);
      dots.frustumCulled = false;
      this.scene.add(dots);
      const person = new Person(this.solid, [0.85, 0.28, 0.02], [0.05, 0.07, 0.12], 0, [0.04, 0.3, 0.55]);
      const pole = new THREE.Mesh(shape([box([-0.011, -0.95, -0.011], [0.011, -0.25, 0.011], [0.6, 0.6, 0.6])]), this.solid);
      pole.rotation.x = 0.5;
      person.arms[1].add(pole);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: S.HALO_V, fragmentShader: S.HALO_F }));
      this.scene.add(person, halo);
      this.path = { mesh, dots, points };
      const book = new THREE.Mesh(shape([box([-0.13, 0.6, 0.2], [0, 0.615, 0.4], [0.85, 0.83, 0.76]), box([0, 0.6, 0.2], [0.13, 0.615, 0.4], [0.78, 0.75, 0.68]), box([-0.1, 0.615, 0.24], [-0.03, 0.618, 0.36], [0.1, 0.4, 0.7]), box([0.03, 0.615, 0.24], [0.1, 0.618, 0.3], [0.85, 0.3, 0.03])]), this.solid);
      person.add(book);
      const silver = medal(this.solid);
      silver.visible = false;
      person.children[0].add(silver);
      this.dev = { ...this.dev, person, halo, book, silver };
      // His parents, and the places where he gave a talk
      const start = pointAt(0);
      const spot = spots.find((q) => q.look === "home")?.at ?? [start[0] - 1, 0, start[1] - 1.5];
      this.home = homeLife(this.solid, h, [spot[0], 0, spot[2]], start);
      this.scene.add(this.home.group);
      this.stages = STAGES.map((q, k) => {
        const [x, z] = pointAt(q.s);
        const [ax, az] = pointAt(q.s + 0.02);
        const far = Math.hypot(ax - x, az - z) || 1;
        const set = q.id === "gate" ? gate(this.solid, h, [x, z], [(ax - x) / far, (az - z) / far]) : (q.id === "bthesis" ? party : q.id === "bioscale" ? lab : q.id === "csce" ? paper : q.id === "ra" ? station : stage)(this.solid, h, [x, z], q.face, k);
        this.scene.add(set.group);
        return { id: q.id, s: q.s, face: q.face, at: [x, h(x, z), z] as Vec, set };
      });
    }

    this.dev.here = way.here;
    // The camps on the thesis mountain
    const [done, ahead] = [this.shape("tent-done", () => tent([0.05, 0.34, 0.62])), this.shape("tent-ahead", () => tent([0.86, 0.27, 0.03]))];
    way.camps.slice(0, -1).forEach((c, k) => {
      const [x, z] = pointAt(c.s);
      const m = this.add(c.done ? done : ahead, this.solid, this.life);
      m.position.set(x + 0.55, h(x + 0.55, z + 0.4) + 0.02, z + 0.4);
      m.scale.setScalar(0.85);
      m.rotation.y = k * 1.1;
      this.camps.push({ mesh: m, done: c.done });
    });

    for (const s of spots) {
      const [x, z] = [s.at[0], s.at[2]];
      const y = s.look === "summit" || s.look === "wall" ? s.at[1] : h(x, z);
      s.at = [x, y, z];
      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      if (s.look === "summit" && s.climbed) {
        // The path ends on this summit: flag and stones stand a step further, so that he has room next to them
        const leg = LEGS.findIndex((l) => l.to === s.id);
        const [ex, ez] = leg < 0 ? [x, z] : pointAt(leg + 1);
        const d = Math.hypot(x - ex, z - ez);
        if (leg >= 0) {
          const [ux, uz] = d > 0.1 ? [(x - ex) / d, (z - ez) / d] : [1, 0];
          const [X, Z] = [ex + ux * 0.75, ez + uz * 0.75];
          holder.position.set(X, h(X, Z) - 0.03, Z);
        }
      }
      const put = (g: THREE.BufferGeometry, size = 1, lift = 0, turn = 0) => {
        const m = this.add(g, this.solid, holder);
        m.scale.setScalar(size);
        m.position.y = lift;
        m.rotation.y = turn;
      };
      if (s.look === "summit") {
        put(s.climbed ? this.shape("flag-blue", () => flag([0.06, 0.4, 0.75])) : this.shape("flag-orange", () => flag([0.9, 0.3, 0.03])), s.id === "job" ? 2.6 : s.big ? 1.2 : 0.9, -0.1); // the goal can be seen from far away
        if (s.climbed) put(this.shape("cairn", cairn), 0.85, 0, 0.6);
        if (s.id === "mitacs") {
          (holder.children[0] as THREE.Mesh).geometry = this.shape("flag-canada", canada);
          holder.children[0].scale.setScalar(1.25);
          this.canada = holder.children[0];
        }
      } else if (s.look === "cabin") put(this.shape("cabin", () => house([0.2, 0.105, 0.05], [0.11, 0.085, 0.075], true)), 1.5, 0.2, s.id === "chess" ? 2.6 : 0.25);
      else if (s.look === "house") put(this.shape("house", () => house([0.7, 0.6, 0.42], [0.05, 0.16, 0.3], true)), 0.95, 0.15, 0.4);
      else if (s.look === "hut") put(this.shape("hut", () => house([0.12, 0.2, 0.27], [0.06, 0.07, 0.09], true)), 1, 0.15, -0.4);
      else if (s.look === "home") put(this.shape("home", () => house([0.78, 0.66, 0.44], [0.42, 0.13, 0.07], true)), 1.7, 0.25, 0.62);
      else if (s.look === "sign") put(this.shape("sign", sign), 1, 0, 0.2);
      else if (s.look === "person") {
        const n = [...s.id].reduce((a, c) => a + c.charCodeAt(0), 0);
        const p = new Person(this.solid, ([[0.06, 0.24, 0.36], [0.4, 0.1, 0.08], [0.16, 0.3, 0.14], [0.45, 0.36, 0.12]] as Vec[])[n % 4], [0.07, 0.07, 0.09], n);
        p.traverse((o) => (o.userData.own = true));
        p.scale.setScalar(TALL);
        p.rotation.y = 0.4 - (n % 5) * 0.2;
        p.reach(0.1, 0.1);
        holder.add(p);
      }
      this.life.add(holder);
      this.marks.push({ object: holder, spot: s });
    }

    // Friends at the lake: always there. The cabins next to them come and go with what ORBIT knows.
    if (!this.fun) {
      const at = (x: number, z: number): Vec => [x, h(x, z), z];
      this.fun = lakeLife(this.solid, h, { chess: at(-9.25, 55.75), poetry: at(-31.5, 33), cooking: at(11, 33.5), ball: BALL_SPOT, gaze: GAZE_SPOT });
      this.scene.add(this.fun.group);
    }

    // Clouds: over every summit that is not reached yet, thinner with every step towards it
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.clouds = [];
    const foggy = spots.filter((s) => s.fog !== undefined).sort((a, b) => Number(!!b.big) - Number(!!a.big));
    for (const s of foggy.slice(0, 3)) {
      const [x, y, z] = s.at;
      this.clouds.push(s.big ? { at: v(x + 1, y - 8.5, z + 4), r: v(31, 6.5, 22), on: s.fog!, spot: s.id } : { at: v(x + (x < 78 ? -3 : 3), y - 3, z + 2.5), r: v(20, 5, 13), on: s.fog! * 0.9, spot: s.id });
    }
    this.clouds.push({ at: v(-118, 15, -95), r: v(44, 6, 20), on: 0.8 }, { at: v(-46, 43, -128), r: v(70, 7, 22), on: 0.75 });
  }

  /** The story: only what was there in that year, and the path as far as it was walked. today = as things are now. */
  walkTo(s: number, year: number, today: boolean) {
    if (!this.path) return;
    this.dev.at = s;
    this.dev.telling = !today;
    for (const m of this.marks) m.object.visible = today || m.spot.from <= year;
    const { mesh, dots, points } = this.path;
    const last = Math.max(0, Math.min(points.length - 1, Math.round(s * STEPS)));
    const state = `${last}/${today}`;
    if (state === this.walkedTo) return; // called for every picture of the story: only do the work when something changes
    this.walkedTo = state;
    mesh.geometry.setDrawRange(0, last * 30);
    const o = new THREE.Object3D();
    let n = 0;
    let before: THREE.Vector3 | null = null;
    for (let k = last + 1; k < points.length; k++) {
      if (before && before.distanceTo(points[k]) < 1.15) continue; // evenly spaced dots
      before = points[k];
      o.position.copy(before).y += 0.14;
      o.updateMatrix();
      dots.setMatrixAt(n++, o.matrix);
    }
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    for (const c of this.camps) c.mesh.geometry = this.shapes.get(today && c.done ? "tent-done" : "tent-ahead")!;
  }

  devAt() {
    return this.dev.person?.position ?? new THREE.Vector3();
  }

  /** From which side to look at him after this distance (planned once, when the story is played for the first time) */
  shot(d: number): Shot {
    if (!this.shots.length) {
      const end = distanceAt(this.dev.here);
      const points = Array.from({ length: Math.ceil(end / STEP) + 1 }, (_, i) => pointAt(alongOf(Math.min(end, i * STEP))));
      // A cairn or a flag in front of the camera hides him too
      const poles = this.marks.filter((m) => m.spot.look === "summit").map((m) => m.object.position);
      const ground = (x: number, z: number) => this.land.height(x, z) + (poles.some((p) => Math.hypot(p.x - x, p.z - z) < 0.8) ? 2 : 0);
      // In front of a screen; at the gate from ahead at an angle, so that he comes through it towards us
      const wishes = STAGES.map((q) => {
        const [[x, z], [ax, az]] = [pointAt(q.s), pointAt(q.s + 0.02)];
        return { at: distanceAt(q.s) / STEP, turn: q.id === "gate" ? Math.atan2(ax - x, az - z) + 0.6 : Math.atan2(q.face[0], q.face[1]) + (q.id === "bioscale" ? 1.9 : q.id === "ra" ? 1.35 : 0.55) };
      });
      this.shots = planShots(points, ground, 0.1, wishes);
    }
    return shotAt(this.shots, d);
  }
  film(which: "hug" | "aside" | "thesis"): Film {
    if (which === "aside") return asideFilm(this.land.height, this.camera.aspect);
    const [x, z] = pointAt(which === "hug" ? 0 : this.dev.here);
    return which === "hug" ? hugFilm(this.land.height, x, z, this.camera.aspect) : thesisFilm(this.land.height, x, z, this.camera.aspect, pointAt(Math.floor(this.dev.here) + 1));
  }

  private moveDev(time: number, calm: boolean) {
    const { person, halo, book, telling, here, at: s } = this.dev;
    if (!person || !halo || !book || !this.path) return;
    const [x, z] = pointAt(s);
    const y = this.land.height(x, z);
    const moved = Math.hypot(person.position.x - x, person.position.z - z);
    person.position.set(x, y, z);
    // Always big enough to find: he grows a little when you are far away
    const far = this.camera.position.distanceTo(person.position);
    const size = Math.max(TALL, far * 0.021);
    person.scale.setScalar(size);
    if (moved > 0.0005 && moved < 5) this.dev.last = time;
    const walking = time - this.dev.last < 0.2;
    const hugging = telling && s < 0.004;
    const at = telling && !walking ? this.stages.find((q) => Math.abs(q.s - s) < 0.003) : undefined;
    const aside = telling && !walking && Math.abs(s - ASIDE.s) < 0.003;
    const ready = Math.abs(s - here) < 0.003 && !walking;
    const [ax, az] = pointAt(s + 0.012);
    let turn = Math.hypot(ax - x, az - z) > 0.01 ? Math.atan2(ax - x, az - z) : this.dev.turn;
    const up = ready && !calm && (time % 9) > 5.6; // reads, then looks up to the summit
    if (hugging && this.home) turn = Math.atan2(this.home.group.children[0].position.x - x, this.home.group.children[0].position.z - z); // to his mother
    else if (at?.id === "bthesis") turn = Math.atan2(this.camera.position.x - x, this.camera.position.z - z); // shows us his medal
    else if (at && at.id !== "gate") turn = Math.atan2(at.face[0], at.face[1]);
    else if (aside) turn = Math.atan2(47 - x, 44 - z);
    else if (ready && s < LEGS.length - 3.5) {
      // Half turned to the camera while he reads; then up to the summit he wants to climb
      const [tx, tz] = pointAt(Math.floor(s) + 1);
      turn = Math.atan2(tx - x, tz - z) - (up ? 0.25 : 0.95);
    }
    const d = Math.atan2(Math.sin(turn - this.dev.turn), Math.cos(turn - this.dev.turn));
    this.dev.turn += calm || moved >= 5 ? d : d * 0.09;
    person.rotation.y = this.dev.turn;
    person.hug(0);
    // The medal stays on until he leaves for Switzerland
    if (this.dev.silver) this.dev.silver.visible = telling && s >= BACHELOR_DONE - 0.003 && s < MASTER_STARTS;
    book.visible = ready && !up;
    if (walking) {
      this.dev.walked += clamp(moved / (size * 0.9), 0, 0.12);
      person.walk(this.dev.walked, 0.6);
    } else {
      person.walk(0, 0);
      if (hugging) person.hug(1);
      else if (at?.id === "bthesis" || at?.id === "gate") {
        person.reach(1.75 + 0.15 * Math.sin(time * 6));
        person.arms.forEach((a, i) => (a.rotation.z = i ? 0.55 : -0.55));
        person.jump(Math.max(0, Math.sin(time * 6)) * 0.08);
      } else if (at?.id === "bioscale") person.reach(0.62 + 0.05 * Math.sin(time * 9), 0.62 + 0.05 * Math.sin(time * 9 + 2));
      else if (at?.id === "ra") person.reach(0.1, 1.3 + 0.12 * Math.sin(time * 1.4));
      else if (at) talk(person, time);
      else if (aside) person.reach(0.1, 1.05);
      else if (up) {
        person.reach(0.1, 1.55);
        person.arms[1].rotation.z = -0.25;
      } else if (ready) {
        person.reach(0.72);
        person.legs[0].rotation.x = -0.3; // one foot on the first step
      } else person.reach(0.15, 0.45 + (calm ? 0 : 0.04 * Math.sin(time * 1.4)));
    }
    if (this.home) {
      const away = Math.hypot(x - pointAt(0)[0], z - pointAt(0)[1]);
      this.home.tick(calm ? 0.8 : time, hugging ? 1 : telling ? clamp(1 - away * 1.6) : 0, away, telling, person.position);
      this.home.group.visible = this.camera.position.distanceTo(this.home.group.children[0].position) < 110;
    }
    // The flag of Canada always blows so that its leaf can be seen
    if (this.canada) {
      const p = this.canada.getWorldPosition(new THREE.Vector3());
      this.canada.rotation.y = Math.atan2(this.camera.position.x - p.x, this.camera.position.z - p.z) + (calm ? 0 : 0.14 * Math.sin(time * 2));
    }
    for (const q of this.stages) {
      // On the thesis he is alone: the way up starts where the last talk and the desk were
      q.set.group.visible = this.camera.position.distanceTo(new THREE.Vector3(...q.at)) < 120 && !(telling && s > firstSteps(0.01));
      if (q.set.group.visible) q.set.tick(calm ? 0.8 : time, telling && Math.abs(q.s - s) < 0.12, this.camera.position);
    }
    // The light makes him easy to find from far away; close to him it would only hide him
    halo.visible = far > 12;
    halo.position.set(x, y + size * 0.55, z);
    halo.scale.setScalar(size * (1.05 + (calm ? 0 : Math.sin(time * 2.2) * 0.06)));
  }

  // ---------- drawing ----------

  /** shift = how far the picture's middle moves (in pixels), because a panel covers one side */
  resize(w: number, h: number, shiftX: number, shiftY: number) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * this.quality;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.main?.dispose();
    this.half?.dispose();
    const [W, H] = [Math.max(2, Math.round(w * ratio)), Math.max(2, Math.round(h * ratio))];
    this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.quality > 0.75 ? 4 : 0, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    this.half = new THREE.WebGLRenderTarget(Math.ceil(W / 2), Math.ceil(H / 2), { type: THREE.HalfFloatType });
    this.finalPass?.uniforms.px.value.set(1 / this.half.width, 1 / this.half.height);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, -shiftX, -shiftY, w, h);
    this.camera.updateProjectionMatrix();
  }

  /** Which tiles and trees are in the picture, and how detailed they have to be */
  private choose(cam: THREE.PerspectiveCamera, coarse: number) {
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const t of this.tiles) {
      t.mesh.visible = this.frustum.intersectsBox(t.box);
      t.far = t.box.distanceToPoint(cam.position) * coarse;
      t.mesh.geometry = this.lods[t.far < 34 ? 0 : t.far < 95 ? 1 : t.far < 200 ? 2 : 3];
    }
    for (const f of this.forest) {
      const t = this.tiles[f.tile];
      f.mesh.visible = t.mesh.visible && t.far < 230;
      f.geometry.instanceCount = Math.ceil(f.n * (t.far < 70 ? 1 : mix(1, 0.45, smooth(70, 230, t.far))));
    }
  }

  draw({ time, calm }: Frame) {
    if (!this.main || !this.half || !this.path) return;
    const { renderer: R, camera: cam, uniforms: U, scene } = this;
    cam.updateMatrixWorld();
    U.time.value = time;
    this.moveDev(time, calm);
    const lakeFar = Math.hypot(Math.max(0, Math.abs(cam.position.x - LAKE.x) - LAKE.rx), cam.position.y, Math.max(0, Math.abs(cam.position.z - LAKE.z) - LAKE.rz));
    if (this.fun) {
      this.fun.group.visible = lakeFar < 130;
      if (this.fun.group.visible) this.fun.tick(calm ? 0.8 : time);
    }

    this.choose(cam, 1);
    const near = lakeFar < 95 && this.frustum.intersectsBox(LAKE_BOX);
    this.lake.material.uniforms.on.value = near ? 1 : 0;
    if (near) {
      // The same camera upside down, under the water
      const m = this.mirrorCamera;
      const p = cam.position;
      const look = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      m.copy(cam, false);
      m.up.set(0, 1, 0);
      m.position.set(p.x, -p.y, p.z);
      m.lookAt(p.x + look.x, -p.y - look.y, p.z + look.z);
      m.updateMatrixWorld();
      this.mirrorMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
      this.choose(m, 2.2);
      this.lake.visible = false;
      U.clip.value = 0.02;
      U.eye.value.copy(m.position);
      R.setRenderTarget(this.mirror);
      R.clear();
      R.render(scene, m);
      this.lake.visible = true;
      U.clip.value = -99;
      this.choose(cam, 1);
    }
    U.eye.value.copy(cam.position);
    R.setRenderTarget(this.main);
    R.clear();
    R.render(scene, cam);

    const c = this.cloudPass.uniforms;
    for (let i = 0; i < 6; i++) {
      const cloud = this.clouds[i];
      c.cc.value[i].set(cloud?.at.x ?? 0, cloud?.at.y ?? -99, cloud?.at.z ?? 0, cloud?.on ?? 0);
      if (cloud) c.cr.value[i].copy(cloud.r);
    }
    c.DP.value = this.main.depthTexture;
    c.iv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    c.steps.value = this.quality > 0.75 ? 30 : 18;
    this.quad.material = this.cloudPass;
    R.setRenderTarget(this.half);
    R.render(this.flatScene, this.flatCamera);
    this.finalPass.uniforms.A.value = this.main.texture;
    this.finalPass.uniforms.C.value = this.half.texture;
    this.quad.material = this.finalPass;
    R.setRenderTarget(null);
    R.render(this.flatScene, this.flatCamera);
  }

  /** The spot on the ground under the mouse (pixels in the picture). null = sky */
  groundAt(px: number, py: number, w: number, h: number): THREE.Vector3 | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, 1 - (py / h) * 2), this.camera);
    const { origin: o, direction: d } = ray.ray;
    const p = new THREE.Vector3();
    let before = 0;
    for (let t = 0.5; t < 420; t += Math.max(0.25, t * 0.012)) {
      p.copy(d).multiplyScalar(t).add(o);
      if (p.y > 60 && d.y > 0) return null;
      if (p.y <= Math.max(0, this.land.height(p.x, p.z))) {
        let [a, b] = [before, t];
        for (let i = 0; i < 8; i++) {
          const m = (a + b) / 2;
          p.copy(d).multiplyScalar(m).add(o);
          if (p.y <= Math.max(0, this.land.height(p.x, p.z))) b = m;
          else a = m;
        }
        return p;
      }
      before = t;
    }
    return null;
  }

  /** Is a mountain between the eye and this place? */
  /** Behind a ridge? Then the height where it would just look over it: there its name can stand */
  over(at: Vec): number {
    let y = at[1];
    while (y < at[1] + 40 && this.hidden([at[0], y, at[2]])) y += 0.5;
    return y;
  }
  hidden(at: Vec) {
    const e = this.camera.position;
    for (let i = 1; i < 26; i++) {
      const t = (i / 26) * 0.97;
      if (mix(e.y, at[1] + 0.6, t) < this.land.height(mix(e.x, at[0], t), mix(e.z, at[2], t)) - 0.6) return true;
    }
    return false;
  }

  dispose() {
    this.gone = true;
    const seen = new Set<{ dispose(): void }>();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      seen.add(o.geometry);
      for (const m of [o.material].flat()) seen.add(m);
    });
    for (const x of [...seen, ...this.lods, ...this.shapes.values(), this.quad.geometry, this.cloudPass, this.finalPass, this.mirror, this.main, this.half, ...Object.values(this.uniforms).map((u) => u.value as unknown)]) if (x && typeof (x as { dispose?: unknown }).dispose === "function") (x as { dispose(): void }).dispose();
    this.renderer.dispose();
  }
}

const BACHELOR_DONE = STAGES.find((q) => q.id === "bthesis")?.s ?? 1e9;
const MASTER_STARTS = STAGES.find((q) => q.id === "gate")?.s ?? 1e9;
/** the first steps of the thesis, as a position on the path */
const firstSteps = (steps: number) => LEGS.findIndex((l) => l.to === "thesis") + steps;
const addTo = (p: [number, number], d: [number, number], k: number): [number, number] => [p[0] + d[0] * k, p[1] + d[1] * k];
const LAKE_BOX = new THREE.Box3(new THREE.Vector3(-34, -0.2, 28), new THREE.Vector3(14, 0.4, 56));
