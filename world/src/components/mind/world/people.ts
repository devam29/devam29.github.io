// Step 24: the people. Dev on the path with his backpack, friends enjoying themselves at the lake, and the ones ORBIT knows by name.
// A person is seven simple parts with joints at the hip and the shoulder; every scene only turns those joints a little each frame.
import * as THREE from "three";
import { box, shape } from "@/components/mind/world/shapes";

type P3 = [number, number, number];
const SKIN: P3[] = [[0.36, 0.2, 0.12], [0.5, 0.32, 0.22], [0.22, 0.12, 0.07], [0.56, 0.38, 0.28]];
const HAIR: P3 = [0.02, 0.016, 0.014];

/** 1 unit tall, feet at 0, looking towards +z */
export class Person extends THREE.Group {
  private hips = new THREE.Group();
  readonly legs: THREE.Mesh[] = [];
  readonly arms: THREE.Mesh[] = [];
  constructor(material: THREE.Material, coat: P3, trousers: P3, look = 0, pack?: P3, skirt = false) {
    super();
    const skin = SKIN[look % SKIN.length];
    const body = shape([
      box([-0.12, 0.44, -0.075], [0.12, 0.6, 0.075], coat, -0.1),
      box([-0.135, 0.6, -0.08], [0.135, 0.8, 0.08], coat, 0.22),
      box([-0.035, 0.8, -0.035], [0.035, 0.85, 0.035], skin),
      box([-0.072, 0.84, -0.075], [0.072, 0.98, 0.08], skin, 0.12),
      box([-0.08, 0.93, -0.088], [0.08, 1.01, 0.06], HAIR, 0.25),
      box([-0.08, 0.86, -0.09], [0.08, 0.95, -0.03], HAIR),
      ...(skirt ? [box([-0.17, 0.02, -0.13], [0.17, 0.5, 0.13], coat, 0.35), box([0.02, 0.5, -0.09], [0.13, 0.81, 0.095], trousers, 0.1), box([-0.075, 0.82, -0.12], [0.075, 0.97, -0.06], HAIR, 0.2)] : []),
      ...(pack ? [box([-0.11, 0.5, -0.24], [0.11, 0.83, -0.08], pack, 0.15)] : []),
    ]);
    const leg = shape([box([-0.05, -0.42, -0.05], [0.05, 0.03, 0.055], trousers, -0.15), box([-0.05, -0.46, -0.055], [0.05, -0.4, 0.12], [0.03, 0.025, 0.02])]);
    const arm = shape([box([-0.036, -0.26, -0.04], [0.036, 0.03, 0.04], coat, -0.1), box([-0.03, -0.34, -0.03], [0.03, -0.26, 0.035], skin)]);
    this.hips.add(new THREE.Mesh(body, material));
    for (const x of [-0.062, 0.062]) {
      const l = new THREE.Mesh(leg, material);
      l.position.set(x, 0.46, 0);
      this.legs.push(l);
      this.hips.add(l);
    }
    for (const x of [-0.17, 0.17]) {
      const a = new THREE.Mesh(arm, material);
      a.position.set(x, 0.77, 0);
      a.rotation.z = x < 0 ? -0.12 : 0.12;
      this.arms.push(a);
      this.hips.add(a);
    }
    this.add(this.hips);
  }
  sit(height = 0.22) {
    this.hips.position.y = height - 0.46;
    for (const l of this.legs) l.rotation.x = -1.35;
    return this;
  }
  /** step = 0..1 of one double step, swing = how far the legs go */
  walk(step: number, swing: number) {
    const a = Math.sin(step * Math.PI * 2) * swing;
    this.legs[0].rotation.x = a;
    this.legs[1].rotation.x = -a;
    this.arms[0].rotation.x = -a * 0.8;
    this.arms[1].rotation.x = a * 0.8;
    this.hips.position.y = Math.abs(Math.cos(step * Math.PI * 2)) * 0.03 * swing;
  }
  /** arms forward and up: 0 = hanging, 1 = straight ahead, 2 = above the head */
  reach(left: number, right = left) {
    this.arms[0].rotation.x = -left * 1.5;
    this.arms[1].rotation.x = -right * 1.5;
  }
  jump(h: number) {
    this.hips.position.y = h;
  }
  /** Both arms around somebody in front */
  hug(on: number) {
    this.arms.forEach((a, i) => a.rotation.set(-1.25 * on, 0, (i ? 0.12 : -0.12) - (i ? 1 : -1) * 0.62 * on));
  }
  /** One arm up, waving */
  wave(t: number, on: number) {
    this.arms[1].rotation.set(-0.15 * on, 0, 0.12 + on * (2.45 + 0.28 * Math.sin(t * 7)));
  }
}

/** Taller than in reality (a person would be 0.04 units), so you can see what they are doing. */
export const TALL = 0.72;
const WOOD: P3 = [0.17, 0.1, 0.055];
const ease = (x: number) => x * x * (3 - 2 * x);

type Ground = (x: number, z: number) => number;
type Scene = { group: THREE.Group; tick: (t: number) => void };

export function lakeLife(material: THREE.Material, ground: Ground, at: { chess: P3; poetry: P3; cooking: P3; ball: P3 }): Scene {
  const group = new THREE.Group();
  const ticks: ((t: number) => void)[] = [];
  const put = <T extends THREE.Object3D>(o: T, x: number, z: number, turn = 0, size = TALL, lift = 0) => {
    o.position.set(x, ground(x, z) + lift, z);
    o.rotation.y = turn;
    o.scale.setScalar(size);
    group.add(o);
    return o;
  };
  const thing = (parts: Parameters<typeof shape>[0]) => new THREE.Mesh(shape(parts), material);
  const facing = (x: number, z: number, X: number, Z: number) => Math.atan2(X - x, Z - z);

  // Chess: two players, one friend who knows better
  {
    const [x, z] = [at.chess[0] + 2.3, at.chess[2] + 0.5];
    const squares = Array.from({ length: 16 }, (_, i) => {
      const [a, b] = [i % 4, i >> 2];
      return box([-0.2 + a * 0.1, 0.43, -0.2 + b * 0.1], [-0.1 + a * 0.1, 0.445, -0.1 + b * 0.1], (a + b) % 2 ? [0.75, 0.68, 0.55] : [0.07, 0.04, 0.025]);
    });
    const men = Array.from({ length: 10 }, (_, i) => box([-0.18 + (i % 5) * 0.08, 0.445, i < 5 ? -0.18 : 0.13], [-0.14 + (i % 5) * 0.08, 0.53, i < 5 ? -0.14 : 0.17], i < 5 ? [0.85, 0.8, 0.7] : [0.03, 0.03, 0.03], 0.5));
    put(thing([box([-0.26, 0.38, -0.26], [0.26, 0.43, 0.26], WOOD), box([-0.05, 0, -0.05], [0.05, 0.38, 0.05], WOOD), ...squares, ...men]), x, z);
    const seat = () => thing([box([-0.14, 0, -0.12], [0.14, 0.2, 0.12], WOOD)]);
    put(seat(), x - 0.42, z);
    put(seat(), x + 0.42, z);
    const a = put(new Person(material, [0.5, 0.07, 0.05], [0.06, 0.08, 0.14], 0).sit(), x - 0.42, z, Math.PI / 2);
    const b = put(new Person(material, [0.05, 0.22, 0.4], [0.1, 0.09, 0.08], 1).sit(), x + 0.42, z, -Math.PI / 2);
    const c = put(new Person(material, [0.55, 0.42, 0.08], [0.05, 0.06, 0.09], 2), x + 0.12, z - 0.72, 0);
    ticks.push((t) => {
      const turn = (t / 5) % 2; // five seconds each
      const move = ease(Math.max(0, 1 - Math.abs((turn % 1) - 0.75) * 5));
      a.reach(0.35, 0.35 + (turn < 1 ? move * 0.55 : 0));
      b.reach(0.35, 0.35 + (turn >= 1 ? move * 0.55 : 0));
      c.reach(0.1, 0.55 + 0.4 * Math.max(0, Math.sin(t * 0.7)));
    });
  }

  // Poetry: one reads aloud, two listen
  {
    const [x, z] = [at.poetry[0] + 1.6, at.poetry[2] + 1.7];
    const log = (X: number, Z: number, turn: number) => put(thing([box([-0.55, 0, -0.1], [0.55, 0.2, 0.1], WOOD, 0.06)]), X, Z, turn);
    log(x + 0.2, z + 0.95, 0);
    const reader = put(new Person(material, [0.62, 0.55, 0.45], [0.35, 0.12, 0.05], 0), x + 0.2, z - 0.1, 0);
    const book = thing([box([-0.1, 0.6, 0.26], [0, 0.62, 0.4], [0.8, 0.77, 0.7]), box([0, 0.6, 0.26], [0.1, 0.62, 0.4], [0.72, 0.69, 0.62])]);
    reader.add(book);
    const l = put(new Person(material, [0.4, 0.09, 0.2], [0.08, 0.08, 0.1], 3).sit(), x - 0.05, z + 0.95, Math.PI);
    const r = put(new Person(material, [0.06, 0.3, 0.2], [0.13, 0.1, 0.07], 1).sit(), x + 0.45, z + 0.95, Math.PI);
    ticks.push((t) => {
      reader.reach(0.75, 0.75 + 0.75 * Math.max(0, Math.sin(t * 0.55)) ** 2);
      l.rotation.z = Math.sin(t * 0.8) * 0.05;
      r.rotation.z = Math.sin(t * 0.8 + 0.6) * 0.05;
    });
  }

  // Cooking: a pot over the fire
  {
    const [x, z] = [at.cooking[0] - 0.6, at.cooking[2] + 2];
    put(thing([box([-0.3, 0, -0.05], [0.3, 0.07, 0.05], WOOD), box([-0.05, 0, -0.3], [0.05, 0.08, 0.3], WOOD), box([-0.16, 0.2, -0.16], [0.16, 0.42, 0.16], [0.05, 0.05, 0.055], -0.12), box([-0.14, 0.42, -0.14], [0.14, 0.425, 0.14], [0.5, 0.2, 0.03])]), x, z);
    const fire = put(thing([box([-0.1, 0.04, -0.1], [0.1, 0.24, 0.1], [-1, 0, 0], 0.8)]), x, z);
    const cook = put(new Person(material, [0.75, 0.72, 0.66], [0.07, 0.09, 0.16], 0), x - 0.55, z, Math.PI / 2);
    const spoon = thing([box([-0.012, -0.5, -0.012], [0.012, -0.28, 0.012], WOOD)]);
    cook.arms[1].add(spoon);
    const guest = put(new Person(material, [0.6, 0.2, 0.04], [0.09, 0.09, 0.1], 2), x + 0.6, z + 0.25, facing(x + 0.6, z + 0.25, x, z));
    guest.add(thing([box([-0.09, 0.55, 0.24], [0.09, 0.57, 0.4], [0.8, 0.8, 0.8], -0.2)]));
    ticks.push((t) => {
      cook.reach(0.15, 0.8 + 0.12 * Math.sin(t * 3.2));
      cook.arms[1].rotation.z = 0.12 + 0.22 * Math.cos(t * 3.2);
      guest.reach(0.72);
      fire.scale.set(TALL * (0.9 + 0.12 * Math.sin(t * 11)), TALL * (0.9 + 0.22 * Math.sin(t * 7.3) * Math.sin(t * 3.1)), TALL);
    });
  }

  // Ball: four friends in a circle
  {
    const [x, z] = [at.ball[0], at.ball[2]];
    const coats: P3[] = [[0.7, 0.3, 0.04], [0.06, 0.32, 0.55], [0.55, 0.06, 0.1], [0.2, 0.42, 0.12]];
    const spots = coats.map((_, i) => [x + Math.cos(i * 1.57 + 0.5) * 1.7, z + Math.sin(i * 1.57 + 0.5) * 1.5] as const);
    const crew = coats.map((c, i) => put(new Person(material, c, [0.07, 0.075, 0.1], i), spots[i][0], spots[i][1], facing(spots[i][0], spots[i][1], x, z), TALL * (i % 2 ? 0.85 : 1)));
    const ball = put(thing([box([-0.09, -0.09, -0.09], [0.09, 0, 0.09], [0.9, 0.88, 0.8], -0.5), box([-0.135, 0, -0.135], [0.135, 0.09, 0.135], [0.85, 0.3, 0.05], 0.5)]), x, z);
    const order = [0, 2, 1, 3, 0, 1, 2, 3];
    ticks.push((t) => {
      const beat = t / 1.35;
      const u = beat % 1;
      const [from, to] = [order[Math.floor(beat) % 8], order[(Math.floor(beat) + 1) % 8]];
      const [a, b] = [spots[from], spots[to]];
      ball.position.set(a[0] + (b[0] - a[0]) * u, ground(x, z) + 0.75 + Math.sin(u * Math.PI) * 1.25, a[1] + (b[1] - a[1]) * u);
      ball.rotation.set(t * 4, t * 3, 0);
      crew.forEach((p, i) => {
        const hand = i === to ? ease(u) : i === from ? 1 - u : 0;
        p.reach(0.2 + hand * 1.5);
        p.jump(hand > 0.7 ? (hand - 0.7) * 0.5 : 0);
      });
    });
  }

  // A rowing boat on the lake
  {
    const boat = new THREE.Group();
    boat.add(thing([[[[-0.32, 0.22, -0.8], [0.32, 0.22, -0.8], [0.38, 0.24, 0.2], [0, 0.3, 1.15], [-0.38, 0.24, 0.2], [-0.2, -0.05, -0.7], [0.2, -0.05, -0.7], [0, -0.05, 0.85]], [[0, 5, 6], [0, 6, 1], [1, 6, 7], [1, 7, 2], [2, 7, 3], [0, 4, 5], [4, 7, 5], [4, 3, 7], [5, 7, 6]], [0.45, 0.14, 0.04]], box([-0.3, 0.12, -0.1], [0.3, 0.16, 0.1], WOOD), box([-0.3, 0.12, -0.6], [0.3, 0.16, -0.42], WOOD)]));
    const rower = new Person(material, [0.1, 0.34, 0.5], [0.08, 0.08, 0.09], 1).sit(0.14);
    rower.rotation.y = Math.PI;
    const friend = new Person(material, [0.65, 0.5, 0.12], [0.2, 0.08, 0.06], 3).sit(0.14);
    friend.position.z = -0.52;
    const oars = [-1, 1].map((s) => {
      const o = thing([box([-0.02, -0.02, -0.02], [0.95, 0.02, 0.02], WOOD), box([0.8, -0.07, -0.01], [1.1, 0.07, 0.01], WOOD)]);
      o.position.set(s * 0.34, 0.27, 0.12);
      o.rotation.y = s < 0 ? Math.PI : 0;
      boat.add(o);
      return o;
    });
    boat.add(rower, friend);
    boat.scale.setScalar(TALL * 1.15);
    group.add(boat);
    ticks.push((t) => {
      const a = t * 0.035;
      const pull = Math.sin(t * 1.9);
      boat.position.set(-10 + Math.cos(a) * 11, 0.02 + Math.sin(t * 1.1) * 0.012, 43.5 + Math.sin(a) * 4.6);
      boat.rotation.y = Math.atan2(-Math.sin(a) * 11, Math.cos(a) * 4.6);
      boat.rotation.z = Math.sin(t * 0.9) * 0.03;
      rower.reach(0.75 + pull * 0.18);
      rower.rotation.x = pull * 0.12;
      friend.reach(0.2, 0.2 + 1.5 * Math.max(0, Math.sin(t * 0.4) - 0.8) * 4 * (0.8 + 0.2 * Math.sin(t * 9)));
      oars.forEach((o, i) => {
        const s = i ? 1 : -1;
        o.rotation.set(0, (i ? 0 : Math.PI) - s * pull * 0.45, -0.24 - Math.cos(t * 1.9) * 0.16);
      });
    });
  }

  // A kite, because there is always wind in the mountains
  {
    const [x, z] = [at.chess[0] - 6.5, at.chess[2] + 1.5];
    const kid = put(new Person(material, [0.75, 0.5, 0.05], [0.08, 0.12, 0.22], 0), x, z, 0.9, TALL * 0.8);
    const kite = thing([[[[0, 0.5, 0], [0.32, 0.1, 0.02], [0, -0.55, 0], [-0.32, 0.1, 0.02]], [[0, 3, 1]], [0.85, 0.12, 0.05]], [[[0, 0.5, 0], [0.32, 0.1, 0.02], [0, -0.55, 0], [-0.32, 0.1, 0.02]], [[3, 2, 1]], [0.9, 0.6, 0.06]]]);
    const string = thing([box([-0.006, 0, -0.006], [0.006, 1, 0.006], [0.8, 0.8, 0.8])]);
    group.add(kite, string);
    const hand = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    ticks.push((t) => {
      kid.reach(0.6, 1.3 + 0.2 * Math.sin(t * 1.3));
      kid.rotation.y = 0.9 + Math.sin(t * 0.4) * 0.3;
      hand.set(x + 0.15, ground(x, z) + 0.65, z + 0.1);
      kite.position.set(x + 2.6 + Math.sin(t * 0.7) * 0.8, hand.y + 4.4 + Math.sin(t * 1.1) * 0.5, z - 1.5 + Math.cos(t * 0.5) * 0.7);
      kite.rotation.set(-0.5, Math.sin(t * 0.7) * 0.3, Math.sin(t * 0.9) * 0.35);
      const line = kite.position.clone().sub(hand);
      string.position.copy(hand);
      string.scale.set(1, line.length(), 1);
      string.quaternion.setFromUnitVectors(up, line.normalize());
    });
  }

  return { group, tick: (t) => ticks.forEach((f) => f(t)) };
}

/** A pug: fawn, black mask, curled tail, legs that are a bit too short */
class Pug extends THREE.Group {
  private legs: THREE.Mesh[] = [];
  private tail: THREE.Mesh;
  private body = new THREE.Group();
  private head: THREE.Mesh;
  constructor(material: THREE.Material) {
    super();
    const [FAWN, DARK]: P3[] = [[0.4, 0.25, 0.13], [0.02, 0.016, 0.014]];
    const mesh = (parts: Parameters<typeof shape>[0]) => new THREE.Mesh(shape(parts), material);
    this.body.add(mesh([box([-0.085, 0.1, -0.16], [0.085, 0.27, 0.14], FAWN, 0.2), box([-0.075, 0.13, 0.1], [0.075, 0.29, 0.18], FAWN, 0.25), box([-0.078, 0.235, 0.115], [0.078, 0.262, 0.185], [0.75, 0.08, 0.05])]));
    this.head = mesh([
      box([-0.085, -0.06, -0.06], [0.085, 0.1, 0.075], FAWN, 0.2),
      box([-0.052, -0.055, 0.06], [0.052, 0.03, 0.115], DARK, 0.15),
      box([-0.07, 0.035, 0.062], [-0.032, 0.066, 0.082], DARK),
      box([0.032, 0.035, 0.062], [0.07, 0.066, 0.082], DARK),
      box([-0.105, 0.03, -0.03], [-0.07, 0.105, 0.03], DARK, 0.3),
      box([0.07, 0.03, -0.03], [0.105, 0.105, 0.03], DARK, 0.3),
    ]);
    this.head.position.set(0, 0.33, 0.19);
    this.tail = mesh([box([-0.022, 0, -0.022], [0.022, 0.09, 0.022], FAWN), box([-0.022, 0.07, -0.022], [0.022, 0.11, 0.07], FAWN), box([-0.022, 0.03, 0.04], [0.022, 0.08, 0.075], FAWN)]);
    this.tail.position.set(0, 0.25, -0.15);
    this.body.add(this.head, this.tail);
    for (const [x, z] of [[-0.055, 0.1], [0.055, 0.1], [-0.055, -0.11], [0.055, -0.11]]) {
      const l = mesh([box([-0.024, -0.13, -0.024], [0.024, 0.02, 0.028], FAWN), box([-0.026, -0.14, -0.024], [0.026, -0.11, 0.036], DARK)]);
      l.position.set(x, 0.14, z);
      this.legs.push(l);
      this.body.add(l);
    }
    this.add(this.body);
  }
  /** run 0..1 = how fast, hop = jumps up at somebody, sits = waits */
  move(t: number, run: number, hop: number, sits: boolean) {
    this.tail.rotation.z = Math.sin(t * 17) * (sits ? 0.35 : 0.7);
    this.legs.forEach((l, i) => (l.rotation.x = run * 0.9 * Math.sin(t * 16 + (i % 3 ? Math.PI : 0)) - (hop && i < 2 ? 1.1 : 0)));
    this.body.rotation.x = hop ? -0.55 : sits ? -0.32 : 0;
    this.body.position.y = run * 0.03 * Math.abs(Math.sin(t * 16)) + hop * 0.09 * Math.abs(Math.sin(t * 6)) + (sits ? 0.015 : 0);
    this.head.rotation.set(sits || hop ? 0.25 : 0, 0, 0.18 * Math.sin(t * 0.9));
  }
}

/** Home at the lake, with mother, father, his younger brother and the pug. hug: 1 = they hold him, 0 = he is on his way; far = how far away he is */
export function homeLife(material: THREE.Material, ground: Ground, house: P3, start: [number, number]): { group: THREE.Group; tick: (t: number, hug: number, far: number, away: boolean, him: THREE.Vector3) => void } {
  const group = new THREE.Group();
  const [sx, sz] = start;
  const toHouse = Math.atan2(house[0] - sx, house[2] - sz);
  const side = 1.8; // they stand so that the camera of the first scene sees the hug from the side
  const place = (p: Person, turn: number, r: number, size: number) => {
    const [x, z] = [sx + Math.sin(side + turn) * r, sz + Math.cos(side + turn) * r];
    p.position.set(x, ground(x, z), z);
    p.scale.setScalar(TALL * size);
  };
  const mother = new Person(material, [0.62, 0.08, 0.16], [0.85, 0.5, 0.08], 0, undefined, true);
  const father = new Person(material, [0.82, 0.8, 0.74], [0.3, 0.28, 0.26], 1);
  const brother = new Person(material, [0.05, 0.42, 0.4], [0.09, 0.11, 0.2], 2);
  const family = [mother, father, brother];
  const tall = [0.94, 1.03, 0.82];
  const dog = new Pug(material);
  dog.scale.setScalar(TALL * 0.95); // a little too big, so that he can be found
  const dogAt = { x: sx + 0.5, z: sz + 0.1, last: 0 };
  group.add(...family, dog);
  const look = (p: Person, x: number, z: number) => (p.rotation.y = Math.atan2(x - p.position.x, z - p.position.z));
  return {
    group,
    tick: (t, hug, far, away, him) => {
      // Close to him while they hug; one step back when he goes
      place(mother, 0, mix(0.42, 0.16, hug), tall[0]);
      place(father, 1.25, mix(0.55, 0.19, hug), tall[1]);
      place(brother, 2.75, mix(0.62, 0.25, hug), tall[2]);
      const [x, z] = away && far < 60 ? [him.x, him.z] : [sx - Math.sin(toHouse) * 9, sz - Math.cos(toHouse) * 9];
      for (const p of family) look(p, x, z);
      const waving = away && hug < 0.05 && far < 45 ? 1 : 0;
      for (const [i, p] of family.entries()) {
        if (hug > 0.02) p.hug(hug);
        else if (waving) {
          p.hug(0);
          p.wave(t + i * 0.7, 1);
        } else {
          p.hug(0);
          p.reach(0.06 + 0.03 * Math.sin(t * 0.8 + i), 0.06);
        }
        p.rotation.z = hug * 0.03 * Math.sin(t * 1.1 + i * 2);
      }
      // The pug: jumps up at him while they hug, runs along for a while, then sits down and looks after him
      const dt = Math.min(0.1, Math.max(0, t - dogAt.last));
      dogAt.last = t;
      const LEASH = 6.5;
      let goal: [number, number] = [sx + 0.62, sz + 0.12];
      if (hug > 0.5) goal = [sx + 0.46, sz + 0.2];
      else if (away && far < LEASH) goal = [him.x + 0.45, him.z + 0.35];
      else if (away && far < 40) goal = [dogAt.x, dogAt.z];
      const [dx, dz] = [goal[0] - dogAt.x, goal[1] - dogAt.z];
      const d = Math.hypot(dx, dz);
      const go = d > 40 || !dt ? d : Math.min(d, dt * Math.min(11.5, 1.5 + d * 6));
      if (d > 0.01) [dogAt.x, dogAt.z] = [dogAt.x + (dx / d) * go, dogAt.z + (dz / d) * go];
      const runs = d > 0.08;
      dog.position.set(dogAt.x, ground(dogAt.x, dogAt.z), dogAt.z);
      dog.rotation.y = runs ? Math.atan2(dx, dz) : Math.atan2((hug > 0.5 || away ? him.x : sx) - dogAt.x, (hug > 0.5 || away ? him.z : sz) - dogAt.z);
      dog.move(t, runs ? 1 : 0, !runs && hug > 0.5 ? 1 : 0, !runs && hug <= 0.5);
    },
  };
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** A small open-air stage next to the path: a screen with a chart, a speaker, and five people who listen */
export function stage(material: THREE.Material, ground: Ground, at: [number, number], face: [number, number], kind: number): { group: THREE.Group; tick: (t: number, he: boolean) => void } {
  const group = new THREE.Group();
  const [fx, fz] = face;
  const turn = Math.atan2(fx, fz);
  /** a = towards the audience, b = to the side */
  const spot = (a: number, b: number) => [at[0] + fx * a - fz * b, at[1] + fz * a + fx * b] as const;
  const put = <T extends THREE.Object3D>(o: T, a: number, b: number, r: number, size = TALL) => {
    const [x, z] = spot(a, b);
    o.position.set(x, ground(x, z), z);
    o.rotation.y = r;
    o.scale.setScalar(size);
    group.add(o);
    return o;
  };
  const DARK: P3 = [0.03, 0.05, 0.08];
  const bars = [[0.3, 0.55, 0.42, 0.75, 0.6], [0.2, 0.3, 0.75, 0.5, 0.25], [0.65, 0.5, 0.72, 0.4, 0.8]][kind % 3];
  const screen = new THREE.Mesh(
    shape([
      box([-0.95, -0.6, -0.05], [-0.88, 1.75, 0.02], WOOD),
      box([0.88, -0.6, -0.05], [0.95, 1.75, 0.02], WOOD),
      box([-1.02, 0.62, -0.02], [1.02, 1.8, 0.04], [0.72, 0.76, 0.8]),
      box([-0.96, 0.68, 0.03], [0.96, 1.74, 0.05], DARK),
      ...bars.map((h, i) => box([-0.72 + i * 0.3, 0.8, 0.05], [-0.54 + i * 0.3, 0.8 + h * 0.8, 0.065], i === 2 ? [0.95, 0.4, 0.05] : [0.1, 0.55, 0.95])),
    ]),
    material,
  );
  put(screen, -0.75, 0, turn, 0.95);
  const speaker = put(new Person(material, [0.85, 0.28, 0.02], [0.05, 0.07, 0.12], 0), 0, 0, turn);
  const coats: P3[] = [[0.12, 0.3, 0.45], [0.5, 0.42, 0.3], [0.4, 0.08, 0.1], [0.14, 0.34, 0.2], [0.45, 0.45, 0.5]];
  const seats = [[1.25, -0.5], [1.25, 0], [1.25, 0.5], [1.85, -0.26], [1.85, 0.26]] as const;
  const crowd = seats.map(([a, b], i) => {
    put(new THREE.Mesh(shape([box([-0.13, -0.3, -0.11], [0.13, 0.2, 0.11], WOOD)]), material), a, b, turn);
    return put(new Person(material, coats[(i + kind) % 5], [0.06, 0.07, 0.1], i + kind).sit(), a, b, turn + Math.PI);
  });
  return {
    group,
    tick: (t, he) => {
      speaker.visible = !he; // in the story he comes by himself
      talk(speaker, t);
      crowd.forEach((p, i) => {
        const clap = he && Math.sin(t * 0.9) > 0.2 ? 1 : 0;
        p.reach(clap ? 0.75 : 0.32);
        const c = clap * (0.42 + 0.2 * Math.sin(t * 13 + i));
        p.arms[0].rotation.z = -0.12 + c;
        p.arms[1].rotation.z = 0.12 - c;
      });
    },
  };
}
/** The Bachelor is done: friends throw their caps */
export function party(material: THREE.Material, ground: Ground, at: [number, number], face: [number, number]): { group: THREE.Group; tick: (t: number, he: boolean) => void } {
  const group = new THREE.Group();
  const NAVY: P3 = [0.03, 0.05, 0.13];
  const cap = () => new THREE.Mesh(shape([box([-0.07, 0, -0.07], [0.07, 0.05, 0.07], NAVY), box([-0.14, 0.05, -0.14], [0.14, 0.066, 0.14], NAVY), box([0.1, -0.05, 0.1], [0.115, 0.06, 0.115], [0.95, 0.6, 0.08])]), material);
  const spots = [[0.75, -0.62], [1.05, 0], [0.75, 0.62], [0, 0]] as const;
  const silver = medal(material);
  const crew = spots.map(([a, b], i) => {
    const [x, z] = [at[0] + face[0] * a - face[1] * b, at[1] + face[1] * a + face[0] * b];
    const p = new Person(material, i === 3 ? [0.85, 0.28, 0.02] : NAVY, [0.05, 0.06, 0.1], i, undefined, i === 1);
    p.position.set(x, ground(x, z), z);
    p.scale.setScalar(TALL * (i === 1 ? 0.95 : 1));
    p.rotation.y = i === 3 ? Math.atan2(face[0], face[1]) : Math.atan2(at[0] - x, at[1] - z);
    const c = cap();
    c.scale.setScalar(TALL);
    group.add(p, c);
    if (i === 3) p.children[0].add(silver);
    return { p, c };
  });
  return {
    group,
    tick: (t, he) => {
      crew.forEach(({ p, c }, i) => {
        p.visible = i < 3 || !he;
        const u = (t * 0.42 + i * 0.06) % 1;
        const fly = u < 0.62 ? Math.sin((u / 0.62) * Math.PI) : 0;
        p.reach(0.5 + 1.5 * (u < 0.7 ? 1 : 0.2));
        p.jump(Math.max(0, Math.sin(u * 5.1)) * 0.07);
        c.position.set(p.position.x, p.position.y + (1.02 + fly * 1.25) * TALL, p.position.z);
        c.rotation.set(fly ? t * 7 + i : 0, t * 2 * (fly ? 1 : 0), fly ? t * 4 : 0);
      });
    },
  };
}

/** Second place: silver on a blue ribbon, big enough to be seen */
export const medal = (material: THREE.Material) =>
  new THREE.Mesh(
    shape([
      ...[-1, 1].map((s): Parameters<typeof shape>[0][number] => [[[s * 0.1, 0.8, 0.075], [s * 0.05, 0.8, 0.075], [-0.015, 0.63, 0.115], [0.015, 0.63, 0.115]], [[0, 1, 2], [2, 1, 0], [0, 2, 3], [3, 2, 0], [1, 3, 2], [2, 3, 1]], [0.05, 0.25, 0.85]]),
      ...[[0.085, 0.112, [0.5, 0.54, 0.6]], [0.062, 0.126, [0.95, 0.97, 1.0]]].map(([r, z, c]): Parameters<typeof shape>[0][number] => [Array.from({ length: 14 }, (_, i): P3 => [Math.cos((i / 14) * 6.2832) * (r as number), 0.57 + Math.sin((i / 14) * 6.2832) * (r as number), z as number]), Array.from({ length: 12 }, (_, i) => [0, i + 1, i + 2]), c as P3]),
    ]),
    material,
  );

/** A paper is out: its first page on a board next to the path, and somebody who reads it */
export function paper(material: THREE.Material, ground: Ground, at: [number, number], face: [number, number]): { group: THREE.Group; tick: (t: number, he: boolean) => void } {
  const group = new THREE.Group();
  const turn = Math.atan2(face[0], face[1]);
  const put = <T extends THREE.Object3D>(o: T, a: number, b: number, r: number, size = TALL) => {
    const [x, z] = [at[0] + face[0] * a - face[1] * b, at[1] + face[1] * a + face[0] * b];
    o.position.set(x, ground(x, z), z);
    o.rotation.y = r;
    o.scale.setScalar(size);
    group.add(o);
    return o;
  };
  const INK: P3 = [0.16, 0.18, 0.22];
  const line = (x: number, X: number, y: number): Parameters<typeof shape>[0][number] => box([x, y, 0.03], [X, y + 0.022, 0.036], INK);
  put(
    new THREE.Mesh(
      shape([
        box([-0.56, -0.6, -0.05], [-0.49, 1.95, 0.0], WOOD), box([0.49, -0.6, -0.05], [0.56, 1.95, 0.0], WOOD),
        box([-0.56, 0.42, -0.01], [0.56, 1.98, 0.03], [0.86, 0.87, 0.88]),
        box([-0.46, 1.78, 0.03], [0.3, 1.85, 0.036], [0.05, 0.3, 0.6]), box([-0.46, 1.67, 0.03], [0.46, 1.73, 0.036], [0.05, 0.3, 0.6]),
        ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [line(-0.46, -0.05 - (i === 7 ? 0.16 : 0), 1.52 - i * 0.055), line(0.05, 0.46, 0.92 - i * 0.055)]),
        ...[0, 1, 2, 3, 4, 5].map((i) => line(-0.46, -0.05, 0.92 - i * 0.055)),
        // The figure: dirty water in, clean water out
        box([0.05, 1.02, 0.03], [0.46, 1.54, 0.036], [0.62, 0.74, 0.82]), box([0.09, 1.08, 0.036], [0.22, 1.44, 0.042], [0.3, 0.26, 0.08]), box([0.23, 1.06, 0.036], [0.27, 1.5, 0.044], [0.75, 0.68, 0.5]), box([0.28, 1.08, 0.036], [0.42, 1.44, 0.042], [0.04, 0.4, 0.75]),
      ]),
      material,
    ),
    -0.7, 0, turn, 0.95,
  );
  const reader = put(new Person(material, [0.14, 0.34, 0.2], [0.06, 0.07, 0.1], 1), 0.15, 0.62, turn + Math.PI + 0.5);
  const me = put(new Person(material, [0.85, 0.28, 0.02], [0.05, 0.07, 0.12], 0), 0, -0.1, turn);
  return {
    group,
    tick: (t, he) => {
      me.visible = !he;
      talk(me, t);
      reader.reach(0.1, 0.35 + 0.75 * Math.max(0, Math.sin(t * 0.7)));
    },
  };
}

/** Research assistant in Space Geodesy: antennas that listen to GPS satellites, and the rain they find */
export function station(material: THREE.Material, ground: Ground, at: [number, number], face: [number, number]): { group: THREE.Group; tick: (t: number, he: boolean) => void } {
  const group = new THREE.Group();
  const turn = Math.atan2(face[0], face[1]);
  const spot = (a: number, b: number) => [at[0] + face[0] * a - face[1] * b, at[1] + face[1] * a + face[0] * b] as const;
  const put = <T extends THREE.Object3D>(o: T, a: number, b: number, r: number, size = TALL) => {
    const [x, z] = spot(a, b);
    o.position.set(x, ground(x, z), z);
    o.rotation.y = r;
    o.scale.setScalar(size);
    group.add(o);
    return o;
  };
  const GREY: P3 = [0.32, 0.34, 0.38];
  const antenna = shape([
    ...[[-0.3, -0.18], [0.3, -0.18], [0, 0.34]].map(([x, z]): Parameters<typeof shape>[0][number] => [[[x - 0.02, -0.3, z], [x + 0.02, -0.3, z], [0.02, 0.86, 0.01], [-0.02, 0.86, 0.01], [x, -0.3, z + 0.03], [0, 0.86, -0.02]], [[0, 1, 2], [0, 2, 3], [1, 4, 5], [1, 5, 2], [4, 0, 3], [4, 3, 5]], WOOD]),
    box([-0.05, 0.84, -0.05], [0.05, 0.98, 0.05], GREY),
    box([-0.17, 0.98, -0.17], [0.17, 1.03, 0.17], GREY),
    box([-0.15, 1.03, -0.15], [0.15, 1.14, 0.15], [0.88, 0.89, 0.9], 0.55),
  ]);
  for (const [a, b] of [[1.0, -0.8], [1.5, 0.55], [2.5, -0.1]] as const) put(new THREE.Mesh(antenna, material), a, b, turn + a * 3);
  const me = put(new Person(material, [0.85, 0.28, 0.02], [0.05, 0.07, 0.12], 0), 0, 0, turn);
  const body = shape([box([-0.1, -0.13, -0.1], [0.1, 0.13, 0.1], [0.75, 0.55, 0.16]), box([0.12, -0.09, -0.01], [0.72, 0.09, 0.01], [0.05, 0.12, 0.42]), box([-0.72, -0.09, -0.01], [-0.12, 0.09, 0.01], [0.05, 0.12, 0.42]), box([-0.12, -0.012, -0.012], [0.12, 0.012, 0.012], GREY)]);
  const sats = [0, 1, 2].map(() => {
    const s = new THREE.Mesh(body, material);
    s.scale.setScalar(0.62);
    group.add(s);
    return s;
  });
  // One small cloud with rain over the far antenna
  const cloud = new THREE.Mesh(shape([box([-0.42, 0, -0.2], [0.3, 0.2, 0.2], [0.16, 0.19, 0.25], 0.3), box([-0.2, 0.1, -0.18], [0.45, 0.34, 0.2], [0.24, 0.28, 0.35], 0.35)]), material);
  const drops = Array.from({ length: 14 }, () => {
    const d = new THREE.Mesh(shape([box([-0.008, 0, -0.008], [0.008, 0.11, 0.008], [0.15, 0.5, 0.95])]), material);
    group.add(d);
    return d;
  });
  group.add(cloud);
  const [cx, cz] = spot(2.5, -0.1);
  const cy = ground(cx, cz) + 1.75;
  const y = ground(...at);
  return {
    group,
    tick: (t, he) => {
      me.visible = !he;
      me.reach(0.1, 1.3 + 0.12 * Math.sin(t * 1.4)); // points at the satellites
      sats.forEach((s, i) => {
        const u = ((t * 0.055 + i / 3) % 1) * 2 - 1;
        const [x, z] = spot(0.9 + (i - 1) * 0.5, u * 4.2);
        s.position.set(x, y + 2.9 - u * u * 1.1, z);
        s.rotation.set(0.2, turn + Math.PI / 2, -u * 0.5);
      });
      cloud.position.set(cx + 0.06 * Math.sin(t * 0.6), cy, cz);
      cloud.rotation.y = turn;
      drops.forEach((d, i) => {
        const f = (t * 1.1 + i * 0.37) % 1;
        d.position.set(cx + Math.sin(i * 2.4) * 0.3, cy - f * 0.95, cz + Math.cos(i * 1.7) * 0.17);
      });
    },
  };
}

/** The internship at UZH: a desk outside, a colleague, and Sentinel-2 above them */
export function lab(material: THREE.Material, ground: Ground, at: [number, number], face: [number, number]): { group: THREE.Group; tick: (t: number, he: boolean) => void } {
  const group = new THREE.Group();
  const turn = Math.atan2(face[0], face[1]);
  const put = <T extends THREE.Object3D>(o: T, a: number, b: number, r: number, size = TALL) => {
    const [x, z] = [at[0] + face[0] * a - face[1] * b, at[1] + face[1] * a + face[0] * b];
    o.position.set(x, ground(x, z), z);
    o.rotation.y = r;
    o.scale.setScalar(size);
    group.add(o);
    return o;
  };
  const mesh = (parts: Parameters<typeof shape>[0]) => new THREE.Mesh(shape(parts), material);
  const GREY: P3 = [0.3, 0.33, 0.37];
  // the same picture twice: a few broad colours on the left screen, many fine ones on the right
  const bands = (x0: number, n: number) => Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1);
    const c: P3 = [Math.max(0.05, 1.1 * Math.max(0, u * 1.6 - 0.6)), 0.75 * Math.max(0.1, 1 - Math.abs(u - 0.5) * 2.2), Math.max(0.05, 1 - u * 2)];
    return box([x0 + (i * 0.3) / n, 0.66, 0.045], [x0 + ((i + 0.86) * 0.3) / n, 0.66 + 0.2 * (0.55 + 0.45 * Math.sin(u * 5 + 1)), 0.052], c);
  });
  put(
    mesh([
      box([-0.62, 0.52, -0.2], [0.62, 0.57, 0.24], WOOD), box([-0.58, -0.4, -0.16], [-0.52, 0.52, 0.2], WOOD), box([0.52, -0.4, -0.16], [0.58, 0.52, 0.2], WOOD),
      box([-0.42, 0.62, 0.0], [-0.04, 0.9, 0.03], GREY), box([0.04, 0.62, 0.0], [0.42, 0.9, 0.03], GREY), box([-0.25, 0.57, 0], [-0.21, 0.63, 0.03], GREY), box([0.21, 0.57, 0], [0.25, 0.63, 0.03], GREY),
      box([-0.4, 0.64, 0.03], [-0.06, 0.88, 0.04], [0.02, 0.03, 0.05]), box([0.06, 0.64, 0.03], [0.4, 0.88, 0.04], [0.02, 0.03, 0.05]),
      ...bands(-0.38, 5).map((p) => p), ...bands(0.08, 14),
    ]),
    0.62, 0, turn + Math.PI, TALL * 1.15,
  );
  const friend = put(new Person(material, [0.4, 0.09, 0.2], [0.07, 0.08, 0.12], 3, undefined, true), 0.1, 0.62, turn);
  const me = put(new Person(material, [0.85, 0.28, 0.02], [0.05, 0.07, 0.12], 0), 0, 0, turn);
  const satellite = mesh([box([-0.13, -0.16, -0.13], [0.13, 0.16, 0.13], [0.75, 0.55, 0.16]), box([0.16, -0.12, -0.012], [1.0, 0.12, 0.012], [0.05, 0.12, 0.42]), box([0.13, -0.015, -0.015], [0.16, 0.015, 0.015], GREY), box([-0.06, -0.24, -0.06], [0.06, -0.16, 0.06], GREY)]);
  group.add(satellite);
  const y = ground(...at);
  return {
    group,
    tick: (t, he) => {
      me.visible = !he;
      me.reach(0.62 + 0.05 * Math.sin(t * 9), 0.62 + 0.05 * Math.sin(t * 9 + 2));
      friend.reach(0.1, 0.75 + 0.2 * Math.sin(t * 0.9));
      satellite.position.set(at[0] + face[0] * 0.7 + Math.sin(t * 0.5) * 0.35, y + 2 + 0.06 * Math.sin(t * 1.3), at[1] + face[1] * 0.7 + Math.cos(t * 0.5) * 0.35);
      satellite.rotation.set(0.12, t * 0.35, 0.1);
    },
  };
}

/** From the Bachelor to the Master: a gate over the path with the flags of India and Switzerland, and a plane on its way */
export function gate(material: THREE.Material, ground: Ground, at: [number, number], along: [number, number]): { group: THREE.Group; tick: (t: number, he: boolean, eye: THREE.Vector3) => void } {
  const group = new THREE.Group();
  const y = ground(...at);
  const RED: P3 = [0.78, 0.03, 0.03];
  const WHITE: P3 = [0.88, 0.88, 0.88];
  const arch = new THREE.Mesh(shape([box([-1.02, -0.8, -0.07], [-0.88, 1.75, 0.07], WOOD), box([0.88, -0.8, -0.07], [1.02, 1.75, 0.07], WOOD), box([-1.2, 1.7, -0.09], [1.2, 1.84, 0.09], WOOD), box([-1.1, 1.42, -0.04], [1.1, 1.5, 0.04], WOOD)]), material);
  const cloth = (parts: Parameters<typeof shape>[0]) => new THREE.Mesh(shape(parts), material);
  const pole = () => box([-0.02, 0, -0.02], [0.02, 1.5, 0.02], [0.55, 0.55, 0.55]);
  // the wheel in the middle of the Indian flag
  const wheel = (z: number): Parameters<typeof shape>[0][number] => [Array.from({ length: 16 }, (_, i): P3 => [0.38 + 0.062 * Math.cos((i / 16) * 6.2832), 1.18 + 0.062 * Math.sin((i / 16) * 6.2832), z]), Array.from({ length: 14 }, (_, i) => [0, i + 1, i + 2]), [0.03, 0.05, 0.4]];
  const india = cloth([pole(), box([0.02, 1.26, -0.008], [0.74, 1.42, 0.008], [0.95, 0.36, 0.03]), box([0.02, 1.1, -0.008], [0.74, 1.26, 0.008], WHITE), box([0.02, 0.94, -0.008], [0.74, 1.1, 0.008], [0.03, 0.36, 0.06]), wheel(0.012), wheel(-0.012)]);
  const swiss = cloth([pole(), box([0.02, 0.92, -0.008], [0.52, 1.42, 0.008], RED), box([0.22, 1.01, -0.012], [0.32, 1.33, 0.012], WHITE), box([0.11, 1.12, -0.012], [0.43, 1.22, 0.012], WHITE)]);
  const door = new THREE.Group();
  india.position.set(-1.0, 1.8, 0);
  swiss.position.set(0.9, 1.8, 0);
  door.add(arch, india, swiss);
  door.position.set(at[0], y, at[1]);
  door.rotation.y = Math.atan2(along[0], along[1]);
  door.scale.setScalar(0.95);
  const plane = new THREE.Mesh(
    shape([box([-0.11, -0.1, -0.9], [0.11, 0.12, 0.8], WHITE, 0.25), box([-0.08, -0.07, 0.8], [0.08, 0.08, 1.05], WHITE, 0.4), box([-1.15, -0.05, -0.2], [1.15, -0.015, 0.2], WHITE), box([-0.42, 0.02, -0.88], [0.42, 0.05, -0.66], WHITE), box([-0.018, 0.08, -0.92], [0.018, 0.45, -0.66], RED), box([-0.5, -0.17, -0.1], [-0.36, -0.05, 0.22], [0.3, 0.32, 0.36]), box([0.36, -0.17, -0.1], [0.5, -0.05, 0.22], [0.3, 0.32, 0.36])]),
    material,
  );
  group.add(door, plane);
  return {
    group,
    tick: (t, _he, eye) => {
      // Always from India to Switzerland: from behind him, over the gate, and away
      const u = (t / 11) % 1;
      const d = -16 + u * 40;
      plane.position.set(at[0] + along[0] * d - along[1] * 1.6, y + 3.1 + Math.max(0, u - 0.25) * 9, at[1] + along[1] * d + along[0] * 1.6);
      plane.rotation.set(-0.2, Math.atan2(along[0], along[1]), 0.05 * Math.sin(t));
      // The flags blow so that they can be read
      const look = Math.atan2(eye.x - at[0], eye.z - at[1]) - door.rotation.y;
      india.rotation.y = look + 0.16 * Math.sin(t * 2.1);
      swiss.rotation.y = look + 0.16 * Math.sin(t * 2.1 + 0.8);
    },
  };
}
/** Somebody who explains a picture behind him */
export function talk(p: Person, t: number) {
  p.reach(0.35 + 0.25 * Math.sin(t * 1.7), 0.5 + 0.55 * Math.max(0, Math.sin(t * 0.8)));
  p.arms[1].rotation.z = 0.12 + 0.7 * Math.max(0, Math.sin(t * 0.8));
}
