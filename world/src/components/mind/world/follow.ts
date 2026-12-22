// Step 30: where the camera walks while the story plays. The mountains stand in the way in many directions, so the whole walk is planned
// beforehand: for every few metres of the path, from which side is Dev visible, and which chain of these sides turns the least?
// (This is "dynamic programming": the best way to every state is the best way to a state before it, plus one step.)

type Ground = (x: number, z: number) => number;
export type Shot = { turn: number; tilt: number };
export const STEP = 4; // path units between two planned spots
const TURNS = 36; // 10 degrees
const TILTS = [0.3, 0.45, 0.65, 0.9, 1.15];
export const FOLLOW_FAR = 15;

/** How much land lies between the eye and him. 0 = he can be seen. */
export function covered(ground: Ground, x: number, y: number, z: number, turn: number, tilt: number, far: number): number {
  const c = Math.cos(tilt) * far;
  const [ex, ey, ez] = [x + Math.sin(turn) * c, y + 0.6 + Math.sin(tilt) * far, z + Math.cos(turn) * c];
  let bad = Math.max(0, ground(ex, ez) + 1.4 - ey);
  for (let i = 1; i < 18; i++) {
    const t = i / 18;
    // a little air around the line, so that a ridge does not touch him either
    bad += Math.max(0, ground(x + (ex - x) * t, z + (ez - z) * t) + 0.25 * Math.min(1, t * 5) - (y + 0.6 + (ey - y - 0.6) * t)) * 0.5;
  }
  return bad;
}

/** wishes = near this point the camera should stand on this side (in front of a screen, for example).
 *  points = the path every STEP units. first = the direction at the start. Returns the direction for each of them; turns grow or fall without jumps. */
export function planShots(points: [x: number, z: number][], ground: Ground, first: number, wishes: { at: number; turn: number }[] = []): Shot[] {
  const S = TURNS * TILTS.length;
  let cost = new Float64Array(S).fill(Infinity);
  const from: Uint16Array[] = [];
  const angle = (k: number) => (k / TURNS) * Math.PI * 2;
  const start = ((Math.round((first / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;
  points.forEach(([x, z], i) => {
    const y = ground(x, z);
    const [ax, az] = points[Math.min(points.length - 1, i + 1)];
    const [bx, bz] = points[Math.max(0, i - 1)];
    const ahead = Math.atan2(ax - bx, az - bz);
    const here = new Float64Array(S);
    const close = wishes.some((w) => Math.abs(w.at - i) < 1.6); // the camera comes nearer there: it must see him from both distances
    for (let k = 0; k < TURNS; k++)
      for (let q = 0; q < TILTS.length; q++) {
        // Best seen from the side or a little from behind, never from straight ahead
        const side = 0.35 * Math.max(0, Math.cos(angle(k) - ahead)) ** 2;
        const wish = wishes.reduce((sum, w) => sum + (1 - Math.cos(angle(k) - w.turn)) * 3 * Math.max(0, 1 - Math.abs(w.at - i) / 2.5), 0);
        const near = close ? covered(ground, x, y, z, angle(k), TILTS[q], FOLLOW_FAR * 0.55) * 8 : 0;
        here[k * TILTS.length + q] = wish + near + covered(ground, x, y, z, angle(k), TILTS[q], FOLLOW_FAR) * 6 + side + q * 0.16;
      }
    const next = new Float64Array(S).fill(Infinity);
    const back = new Uint16Array(S);
    for (let k = 0; k < TURNS; k++)
      for (let q = 0; q < TILTS.length; q++) {
        const me = k * TILTS.length + q;
        if (!i) {
          next[me] = here[me] + (k === start ? 0 : 50);
          continue;
        }
        for (let dk = -1; dk <= 1; dk++)
          for (let dq = -1; dq <= 1; dq++) {
            const Q = q + dq;
            if (Q < 0 || Q >= TILTS.length) continue;
            const old = ((k + dk + TURNS) % TURNS) * TILTS.length + Q;
            const c = cost[old] + here[me] + Math.abs(dk) * 0.22 + Math.abs(dq) * 0.18;
            if (c < next[me]) [next[me], back[me]] = [c, old];
          }
      }
    cost = next;
    from.push(back);
  });
  let best = 0;
  for (let k = 1; k < S; k++) if (cost[k] < cost[best]) best = k;
  const states: number[] = [];
  for (let i = points.length - 1; i >= 0; i--) {
    states[i] = best;
    best = from[i][best];
  }
  // Back to angles without the jump from 350 to 0 degrees, then soft
  let last = angle(start) + Math.round((first - angle(start)) / (Math.PI * 2)) * Math.PI * 2;
  const raw = states.map((s) => {
    let a = angle(Math.floor(s / TILTS.length));
    a += Math.round((last - a) / (Math.PI * 2)) * Math.PI * 2;
    last = a;
    return { turn: a, tilt: TILTS[s % TILTS.length] };
  });
  const soft = (key: "turn" | "tilt") => raw.map((_, i) => {
    let [sum, n] = [0, 0];
    for (let d = -2; d <= 2; d++) {
      const r = raw[i + d];
      if (r) [sum, n] = [sum + r[key] * (3 - Math.abs(d)), n + 3 - Math.abs(d)];
    }
    return sum / n;
  });
  const [turns, tilts] = [soft("turn"), soft("tilt")];
  return raw.map((_, i) => ({ turn: turns[i], tilt: tilts[i] }));
}
/** The planned direction at this distance */
export function shotAt(shots: Shot[], d: number): Shot {
  const u = Math.max(0, Math.min(shots.length - 1.001, d / STEP));
  const i = Math.floor(u);
  const [a, b] = [shots[i], shots[Math.min(shots.length - 1, i + 1)]];
  return { turn: a.turn + (b.turn - a.turn) * (u - i), tilt: a.tilt + (b.tilt - a.tilt) * (u - i) };
}

/** A fixed camera for a special moment: eye and look are points, fov in degrees; mid and turn are where the free view goes on afterwards */
export type Film = { eye: [number, number, number]; look: [number, number, number]; fov: number; mid: [number, number, number]; turn: number };
function film(ground: Ground, x: number, z: number, from: number, far: number, up: number, dir: number, pitch: number, fov: number): Film {
  const y = ground(x, z);
  const [ex, ez] = [x + Math.sin(from) * far, z + Math.cos(from) * far];
  const ey = Math.max(y + up, ground(ex, ez) + 0.35, 0.35);
  const r = 40;
  return { eye: [ex, ey, ez], look: [ex + Math.sin(dir) * Math.cos(pitch) * r, ey + Math.sin(pitch) * r, ez - Math.cos(dir) * Math.cos(pitch) * r], fov, mid: [x, y + 0.5, z], turn: from };
}
const RAD = Math.PI / 180;
/** The beginning: he says goodbye to his parents, behind them the lake and the mountains he will climb */
export const hugFilm = (ground: Ground, x: number, z: number, ratio: number) => film(ground, x, z, 6 * RAD, ratio < 1 ? 5.6 : 4.3, 0.95, (ratio < 1 ? 1 : -4) * RAD, (ratio < 1 ? -5 : -2) * RAD, ratio < 1 ? 56 : 44);
/** A look across the valley at the things he builds in his free time */
export function asideFilm(ground: Ground, ratio: number): Film {
  const [x, z, turn, far, tilt] = [45, 45, -0.3, ratio < 1 ? 60 : 44, 0.32];
  const [ex, ez] = [x + Math.sin(turn) * Math.cos(tilt) * far, z + Math.cos(turn) * Math.cos(tilt) * far];
  return { eye: [ex, Math.max(ground(ex, ez) + 1, 6 + Math.sin(tilt) * far), ez], look: [x, 6, z], fov: 40, mid: [x, 5, z], turn };
}
/** The end: he has climbed the first part of the thesis, above him the summit, and behind it the job in the clouds */
export function thesisFilm(ground: Ground, x: number, z: number, ratio: number, summit: [number, number]): Film {
  const y = ground(x, z);
  const top = ground(...summit) + 1;
  const straight = Math.atan2(summit[0] - x, z - summit[1]);
  /** How deep the straight line from the eye to a point runs through the land */
  const blocked = (e: [number, number, number], X: number, Y: number, Z: number) => {
    let bad = 0;
    for (let i = 1; i < 30; i++) bad += Math.max(0, ground(e[0] + ((X - e[0]) * i) / 30, e[2] + ((Z - e[2]) * i) / 30) + 0.12 - (e[1] + ((Y - e[1]) * i) / 30));
    return bad;
  };
  // From behind him, a little to the side, so that he does not stand in front of the summit he looks at. A ridge in between? Then from another side.
  let best = { cost: Infinity, from: 0, far: 6, up: 1.2 };
  for (let off = -55; off <= 55; off += 5)
    for (const far of [5.4, 6.6, 8])
      for (const up of [1.2, 1.9, 2.8]) {
        if (Math.abs(off) < 12) continue;
        const from = off * RAD - straight;
        const [ex, ez] = [x + Math.sin(from) * far, z + Math.cos(from) * far];
        const e: [number, number, number] = [ex, Math.max(y + up, ground(ex, ez) + 0.6), ez];
        const cost = blocked(e, x, y + 0.4, z) * 9 + blocked(e, summit[0], top, summit[1]) * 3 + Math.abs(off - 18) / 40 + Math.max(0, e[1] - y - 1.2) * 0.35 + Math.abs(far - 6.6) * 0.1;
        if (cost < best.cost) best = { cost, from, far, up };
      }
  const [ex, ez] = [x + Math.sin(best.from) * best.far, z + Math.cos(best.from) * best.far];
  const dir = Math.atan2(summit[0] - ex, ez - summit[1]) + (ratio < 1 ? 2 : 9) * RAD;
  return film(ground, x, z, best.from, best.far, best.up, dir, (ratio < 1 ? 8 : 14) * RAD, ratio < 1 ? 98 : 76);
}

/** A view of one place: if a mountain stands in front of it, turn as little as possible until it can be seen */
export function openView<V extends { at: [number, number, number]; far: number; turn: number; tilt: number }>(v: V, place: [number, number, number], ground: Ground): V {
  for (const tilt of [v.tilt, v.tilt + 0.16, v.tilt + 0.34])
    for (const t of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7]) if (covered(ground, place[0], place[1], place[2], v.turn + t, tilt, v.far) < 0.35) return { ...v, turn: v.turn + t, tilt };
  return v;
}
