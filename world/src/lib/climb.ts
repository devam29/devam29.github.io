// The path through the world and what stands on it. The rules for walking come from ORBIT (Dev's assistant); the texts are in places.ts.
import world from "@/data/climb.generated.json";
import { SPOTS } from "@/places";

export type Vec = [number, number, number];
export type AreaId = "bachelor" | "master" | "job" | "builds" | "lake";
export type Look = "summit" | "wall" | "cabin" | "house" | "person" | "sign" | "hut" | "stage" | "home" | "party" | "gate" | "lab" | "paper" | "station" | "field";
export type Spot = {
  id: string;
  area: AreaId;
  name: string;
  at: Vec;
  look: Look;
  /** The year it comes into Dev's life ("Play my story" shows it from then on) */
  from: number;
  when: string;
  lines: string[];
  links: { text: string; url: string }[];
  /** How far the camera stays away */
  view: number;
  /** What the camera looks at, if it isn't the place itself: the people next to a cabin */
  focus?: [dx: number, dz: number];
  climbed?: boolean;
  big?: boolean;
  /** 0 = clear sky, 1 = in cloud */
  fog?: number;
  thing?: string;
  /** something to try: opens the hologram table */
  play?: "avalanche" | "Sentinel-1" | "Sentinel-2";
};
export type Area = { id: AreaId; name: string; when: string; say: string; at: Vec; view: { at: Vec; far: number; turn: number; tilt: number } };

export const LEGS = world.legs.map((l) => ({ to: l.to, at: l.at }));
export const leg = (to: string) => LEGS.findIndex((l) => l.to === to);
/** Special spots of the path: talks, the Bachelor thesis, the gate to the Master, the desk at UZH. face = where the others stand */
export const STAGES = world.stages.map((q) => ({ id: q.id, s: q.leg + q.f, face: q.face as [number, number] }));
/** Just before the thesis I look over to the things I build: not a step of the way, so only a look */
export const ASIDE = { id: "aside", s: LEGS.findIndex((l) => l.to === "eth") + 0.965 };
/** How near the camera comes at a stop: near where people are, nearest to the medal */
export function nearOf(s: number) {
  const q = STAGES.find((x) => Math.abs(x.s - s) < 0.003);
  return !q ? 0.68 : q.id === "bthesis" ? 0.4 : 0.55;
}
/** How far up the thesis I am: the first steps are done */
export const FIRST_STEPS = 0.15;
/** Everything reached so far, in the order of the path: summits and talks */
export const reached = () =>
  [...LEGS.map((l, i) => ({ id: l.to as string, s: i + 1 })), ...STAGES, ASIDE]
    .flatMap((p) => {
      const from = p.id === ASIDE.id ? 2026.9 : SPOTS.find((x) => x.id === p.id && x.climbed)?.from;
      return from ? [{ id: p.id, s: p.s, from }] : [];
    })
    .sort((a, b) => a.s - b.s);
export type Camp = { name: string; date: string; done: boolean; s: number };
/** s = how far along the path: 3.5 is the middle of the fourth leg. */
export type Way = { knots: [year: number, s: number][]; camps: Camp[]; here: number; now: number; end: number };

/** The other way round: in which year was he at this spot of the path? */
export function yearAt(knots: Way["knots"], s: number): number {
  if (s <= knots[0][1]) return knots[0][0];
  for (let i = 1; i < knots.length; i++) if (s <= knots[i][1]) return knots[i - 1][0] + ((knots[i][0] - knots[i - 1][0]) * (s - knots[i - 1][1])) / (knots[i][1] - knots[i - 1][1]);
  return knots.at(-1)![0];
}

// ---------- the walk, measured in ground distance (step 26) ----------
// The legs are between 15 and 73 units long and took between two months and three years. Neither "one leg per second" nor "one year per second"
// looks like walking. So the story counts metres, and the year is only the label.

const METRE = LEGS.map(({ at }) => {
  const sum = [0];
  for (let k = 2; k < at.length; k += 2) sum.push(sum.at(-1)! + Math.hypot(at[k] - at[k - 2], at[k + 1] - at[k - 1]));
  return sum;
});
const BEFORE = METRE.reduce<number[]>((a, m) => [...a, a.at(-1)! + m.at(-1)!], [0]);

/** Position on the path (s) -> distance walked */
export function distanceAt(s: number): number {
  const i = Math.max(0, Math.min(LEGS.length - 1, Math.floor(s)));
  const m = METRE[i];
  const u = Math.max(0, Math.min(1, s - i)) * (m.length - 1);
  const k = Math.min(m.length - 2, Math.floor(u));
  return BEFORE[i] + m[k] + (m[k + 1] - m[k]) * (u - k);
}
/** Distance walked -> position on the path (s) */
export function alongOf(d: number): number {
  let i = 0;
  while (i < LEGS.length - 1 && d >= BEFORE[i + 1]) i++;
  const m = METRE[i];
  const r = Math.max(0, Math.min(m.at(-1)!, d - BEFORE[i]));
  let k = 0;
  while (k < m.length - 2 && r >= m[k + 1]) k++;
  return i + (k + (r - m[k]) / Math.max(1e-6, m[k + 1] - m[k])) / (m.length - 1);
}

/** Where he rests in the story: every summit he has climbed, and the end. */
export type Stop = { id: string | null; d: number };
export function stopsOf(way: Way): Stop[] {
  const end = distanceAt(way.here);
  const tops = reached().map((p) => ({ id: p.id, d: distanceAt(p.s) })).filter((s) => s.d < end - 1);
  return [...tops, { id: null, d: end }];
}
/** hug = how long I stay with my parents before I go; rest = long enough to read one line */
export const WALK = { speed: 9.5, soft: 8, rest: 3, hug: 6.5, aside: 7 };
export type Walk = { d: number; rest: number };
/** One moment of the story: an even pace, slower just before and after a summit, a short rest on top. */
export function walkOn(w: Walk, dt: number, stops: Stop[]): Walk {
  if (w.rest > 0) return { d: w.d, rest: Math.max(0, w.rest - dt) };
  const next = stops.find((s) => s.d > w.d + 1e-6);
  if (!next) return { d: stops.at(-1)!.d, rest: 0 };
  const from = stops.filter((s) => s.d <= w.d + 1e-6).at(-1)?.d ?? 0;
  // From home he sets off slowly and only finds his pace along the lake (step 33)
  const v = Math.min(WALK.speed, 1.6 + w.d * 0.12, 1.5 + Math.sqrt(2 * WALK.soft * (w.d - from)), 1 + Math.sqrt(2 * WALK.soft * (next.d - w.d)));
  const d = w.d + v * dt;
  return d >= next.d ? { d: next.d, rest: next.id === ASIDE.id ? WALK.aside : next.id ? WALK.rest : 0 } : { d, rest: 0 };
}

// ---------- jumping in the story, like in a video (step 34) ----------

/** Where each year begins in the story: its first stop. For the marks under the slider. */
export function yearsOf(way: Way): { year: number; d: number }[] {
  const out = [{ year: Math.floor(way.knots[0][0]), d: 0 }];
  for (const s of stopsOf(way)) {
    const year = Math.floor(yearAt(way.knots, alongOf(s.d)) + 1e-6);
    if (s.id && s.id !== ASIDE.id && year > out.at(-1)!.year) out.push({ year, d: s.d });
  }
  return out;
}
/** The stop a hand on the slider means: the nearest one, if it is near. Otherwise just this spot of the way. */
export function snapTo(stops: Stop[], d: number, within = 9): number {
  if (d < within / 2) return 0;
  const near = [...stops].sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d))[0];
  return near && Math.abs(near.d - d) <= within ? near.d : d;
}
/** What the panel says at this spot: the last stop he has reached. null = still at home */
export const lastStop = (stops: Stop[], d: number): Stop | null => stops.filter((s) => s.d <= d + 0.01).at(-1) ?? null;
/** Where the story of one part begins */
export function partStart(way: Way, area: AreaId | null): number {
  const id = area === "bachelor" ? "village" : area === "master" ? "gate" : null;
  return id ? (stopsOf(way).find((s) => s.id === id)?.d ?? 0) : 0;
}

export function alongAt(knots: Way["knots"], year: number): number {
  if (year <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) if (year <= knots[i][0]) return knots[i - 1][1] + ((knots[i][1] - knots[i - 1][1]) * (year - knots[i - 1][0])) / (knots[i][0] - knots[i - 1][0]);
  return knots.at(-1)![1];
}

/** A point on the path (x, z). */
export function pointAt(s: number): [number, number] {
  const i = Math.max(0, Math.min(LEGS.length - 1, Math.floor(s)));
  const a = LEGS[i].at;
  const n = a.length / 2 - 1;
  const u = Math.max(0, Math.min(1, s - i)) * n;
  const k = Math.min(n - 1, Math.floor(u));
  const f = u - k;
  return [a[k * 2] + (a[k * 2 + 2] - a[k * 2]) * f, a[k * 2 + 1] + (a[k * 2 + 3] - a[k * 2 + 1]) * f];
}

export const BALL_SPOT = world.ball as Vec;
export const GAZE_SPOT = world.gaze as Vec;
/** The village where the Bachelor began. */
export const FIRST_VILLAGE: [number, number] = [-84, 24];
export const ETH_VILLAGE: [number, number] = [-9, 15];

/** Places for the years under the bar (pixels): as near to their spot as possible, never closer than `need`, and the last one leaves room for
 *  "Today". On a very narrow bar every second one is left out (null). `at` = 0 to 1. */
export function placeYears(at: number[], width: number, need: number): (number | null)[] {
  const end = width - need * 1.55;
  let step = 1;
  while (step < at.length && Math.ceil(at.length / step) * need > end + need) step++;
  const keep = at.map((_, i) => i).filter((i) => i % step === 0);
  const x = keep.map((i) => at[i] * width);
  for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i], x[i - 1] + need);
  for (let i = x.length - 1; i > 0; i--) x[i] = Math.min(x[i], i === x.length - 1 ? end : x[i + 1] - need);
  return at.map((_, i) => (keep.includes(i) ? Math.round(x[keep.indexOf(i)]) : null));
}
