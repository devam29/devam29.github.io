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
  constructor(material: THREE.Material, coat: P3, trousers: P3, look = 0, pack?: P3) {
    super();
    const skin = SKIN[look % SKIN.length];
    const body = shape([
      box([-0.12, 0.44, -0.075], [0.12, 0.6, 0.075], coat, -0.1),
      box([-0.135, 0.6, -0.08], [0.135, 0.8, 0.08], coat, 0.22),
      box([-0.035, 0.8, -0.035], [0.035, 0.85, 0.035], skin),
      box([-0.072, 0.84, -0.075], [0.072, 0.98, 0.08], skin, 0.12),
      box([-0.08, 0.93, -0.088], [0.08, 1.01, 0.06], HAIR, 0.25),
      box([-0.08, 0.86, -0.09], [0.08, 0.95, -0.03], HAIR),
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
