// The mountain world: moving, the names, the story. Drawing: components/mind/world (from ORBIT).
import { Quality } from "@/lib/quality";
import * as THREE from "three";
import { arrange, type Wish } from "@/components/mind/world/labels";
import { openView } from "@/components/mind/world/follow";
import { Pilot } from "@/components/mind/world/Pilot";
import { WorldScene, type View } from "@/components/mind/world/WorldScene";
import { ASIDE, FIRST_STEPS, LEGS, STAGES, WALK, distanceAt, alongOf, nearOf, leg, reached, yearAt, stopsOf, walkOn, type AreaId, type Spot, type Walk, type Way } from "@/lib/climb";
import { AREAS, SPOTS } from "@/places";
import { hands } from "@/play";

const HOME: View = { at: [4, 11, -6], far: 128, turn: -0.14, tilt: 0.215 };
/** The path is walked up to where the thesis begins; in the story each place appears when he gets there. */
const T = leg("thesis");
const KNOTS: Way["knots"] = [[2019, 0], ...reached().map((p): Way["knots"][number] => [p.from, p.s]), [2026.92, T], [2027.9, LEGS.length]];
const WAY: Way = { knots: KNOTS, camps: [], here: T + FIRST_STEPS, now: 2026.97, end: 2027.9 };
export type Goal = { area: AreaId | null; spot: Spot | null };
const NOWHERE = 1e9;

export class World {
  private scene: WorldScene;
  private pilot = new Pilot();
  private names = new Map<string, HTMLButtonElement>();
  private frame = 0;
  private walk: Walk | null = null;
  private arrived = false;
  private told = -1;
  private goal: Goal = { area: null, spot: null };
  private hiddenSpots = new Map<string, boolean>();
  flying = false;
  onPick: (id: string) => void = () => {};
  onYear: (year: number) => void = () => {};
  /** how far he has walked, for the slider */
  onWalk: (d: number) => void = () => {};
  /** the hand is on the slider, or Pause */
  still = false;
  private cuts = 0;
  onStop: (id: string | null, end: boolean) => void = () => {};

  constructor(
    private canvas: HTMLCanvasElement,
    private room: HTMLElement,
    private labels: HTMLElement,
    private calm: boolean,
  ) {
    this.scene = new WorldScene(canvas);
    if (matchMedia("(pointer: coarse)").matches) this.scene.quality = 0.7;
  }
  async load() {
    await this.scene.load();
    this.scene.setLife(SPOTS, WAY);
    this.scene.walkTo(WAY.here, NOWHERE, true);
    const make = (key: string, text: string, big: boolean) => {
      const b = document.createElement("button");
      b.type = "button";
      b.tabIndex = -1;
      b.textContent = text;
      b.className = big ? "name big" : "name";
      b.dataset.place = key;
      b.onclick = () => this.onPick(key);
      this.labels.append(b);
      this.names.set(key, b);
    };
    AREAS.forEach((a) => make(a.id, a.name, true));
    SPOTS.forEach((s) => make(`spot:${s.id}`, s.name, false));
    const fit = () => this.fit();
    const size = new ResizeObserver(fit);
    size.observe(this.canvas);
    size.observe(this.room);
    fit(); // the first scene has to know at once whether this is a phone
    this.input();
    this.look(0.001);
    this.start();
  }
  private fit() {
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const r = this.room.getBoundingClientRect();
    if (w && h) this.scene.resize(w, h, r.left + r.width / 2 - w / 2, (r.top + r.height / 2 - h / 2) * 0.6);
  }
  private readonly fine = new Quality();
  start() {
    let [last, turn] = [performance.now(), 0];
    const point = new THREE.Vector3();
    cancelAnimationFrame(this.frame);
    const loop = (t: number) => {
      this.frame = requestAnimationFrame(loop);
      if (t - last < (this.calm ? 90 : 13)) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const s = this.scene;
      const p = this.pilot;
      if (!this.calm && this.fine.frame(dt, document.hidden)) {
        s.quality = this.fine.level;
        this.fit();
      }
      if (this.walk) {
        const stops = this.stops();
        if (!this.still) this.walk = walkOn(this.walk, Math.min(dt, 0.05), stops);
        const here = this.walk.d;
        const along = alongOf(here);
        const year = yearAt(WAY.knots, along);
        s.walkTo(along, year, false);
        this.onYear(Math.floor(year));
        this.onWalk(here);
        const end = here >= stops.at(-1)!.d;
        if (!end) {
          p.follow(s.devAt(), s.shot(here), this.walk.rest > 0 && here > 0 ? nearOf(along) : 1);
          // Just before the thesis: a look over to the things I build, then back
          const aside = this.walk.rest > 1.6 && Math.abs(along - ASIDE.s) < 0.003;
          if (aside && !p.filming) p.show(s.film("aside"));
          else if (!aside && p.filming && here > 0.2) p.show(null);
        } else if (!this.arrived) {
          // At the foot of the thesis: the camera shows him, the summit, and the job behind it
          this.arrived = true;
          p.endFollow();
          p.show(s.film("thesis"));
        }
        if (this.cuts > 0) {
          this.cuts--;
          p.cut();
        }
        const at = stops.find((q) => Math.abs(q.d - here) < 0.01);
        if (at && this.told !== here) {
          this.told = here;
          this.onStop(at.id, end);
        }
      } else if (!this.calm && !this.goal.area && !this.goal.spot) p.idle(t / 1000, dt);
      p.update(s.camera, dt, s.land.height, this.calm);
      s.draw({ time: t / 1000, calm: this.calm });

      const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
      const wishes: Wish[] = [];
      const ask = (key: string, x: number, y: number, z: number, up: number, weight: number) => {
        point.set(x, y, z).project(s.camera);
        const b = this.names.get(key)!;
        const [px, py] = [((point.x + 1) / 2) * w, ((1 - point.y) / 2) * h - up];
        if (point.z < 1 && px > 0 && px < w && py > 0 && py < h) wishes.push({ key, x: px, y: py, w: b.offsetWidth, h: b.offsetHeight, weight });
      };
      const v = p.view;
      const story = !!this.walk;
      const near = p.free && v.far < 62;
      if (!this.flying && !story && !near && (p.free || (!this.goal.area && !this.goal.spot))) for (const a of AREAS) ask(a.id, a.at[0], a.at[1], a.at[2], 0, 2);
      const shown = SPOTS.filter((q) => (story && !this.arrived && p.filming && this.walk!.d > 1 ? q.area === "builds" : this.arrived && story ? q.id === "thesis" || q.id === "job" : story ? s.camera.position.distanceTo(point.set(...q.at)) < 46 && this.passed(q) : this.flying ? s.camera.position.distanceTo(point.set(...q.at)) < 90 : near ? Math.hypot(q.at[0] - v.x, q.at[2] - v.z) < v.far * 0.9 + 8 : this.goal.area && !p.free ? q.area === this.goal.area : q.id === "thesis"));
      for (let k = 0; k < 4 && shown.length; k++) {
        const q = shown[turn++ % shown.length];
        this.hiddenSpots.set(q.id, s.hidden(q.at));
      }
      const rests = this.walk?.rest ? this.stops().find((q) => Math.abs(q.d - this.walk!.d) < 0.01)?.id : null; // its name already stands in the panel
      for (const q of shown) if (q.id === rests) continue;
      else if (q.id === "job" && this.arrived && story) ask("spot:job", q.at[0], s.over(q.at), q.at[2], 12, 3);
      else if (q.id === this.goal.spot?.id ? !q.focus : !this.hiddenSpots.get(q.id)) ask(`spot:${q.id}`, q.at[0], q.at[1], q.at[2], story && !this.arrived ? 58 : q.look === "summit" ? 26 : q.look === "field" ? (q.id === "gazing" ? -52 : 78) : 34, q.id === this.goal.spot?.id ? 3 : q.big ? 1.5 : 1);
      const r = this.room.getBoundingClientRect();
      const spots = arrange(wishes, { x: r.left, y: r.top, w: r.width, h: r.height }, []);
      for (const [key, b] of this.names) {
        const at = spots.get(key);
        b.style.visibility = at ? "visible" : "hidden";
        if (at) b.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`;
      }
    };
    this.frame = requestAnimationFrame(loop);
  }
  /** While something else covers the page */
  pause() {
    cancelAnimationFrame(this.frame);
  }
  /** In the story: only the summits he has already reached have a name */
  private passed(q: Spot) {
    if (this.arrived && (q.id === "thesis" || q.id === "job")) return true;
    if (q.id === "home") return false;
    const d = this.walk?.d ?? NOWHERE;
    const p = reached().find((x) => x.id === q.id);
    return !!p && distanceAt(p.s) <= d + 0.5;
  }

  go(goal: Goal) {
    this.goal = goal;
    this.stopStory();
    this.land();
    this.look();
  }
  private look(jump = 0) {
    const { area, spot } = this.goal;
    let v = HOME;
    if (spot) {
      const turn = AREAS.find((a) => a.id === spot.area)!.view.turn + 0.3;
      const low = spot.look !== "summit" && spot.look !== "wall";
      const [dx, dz] = spot.focus ?? [0, 0];
      v = { at: [spot.at[0] + dx, low ? spot.at[1] + (spot.focus ? 0.3 : 0.7) : spot.at[1] * 0.82, spot.at[2] + dz], far: spot.view, turn, tilt: low ? 0.24 : 0.22 };
    } else if (area) v = AREAS.find((a) => a.id === area)!.view;
    const ratio = this.canvas.clientWidth / this.canvas.clientHeight;
    const wide = spot ? (ratio < 1 ? 1.25 : 1) : ratio < 1 ? 1.5 : ratio < 1.4 ? 1.15 : 1;
    if (jump) this.pilot.to({ ...v, far: 220, tilt: 0.6 }, 1, true); // from high up, after the clouds
    if (spot) v = openView(v, spot.at, this.scene.land.height);
    this.pilot.to(v, wide);
  }
  /** from = the distance where it begins, 0 = home. at once = the clouds open right on the hug */
  story(from = 0, atOnce = false) {
    this.land();
    this.goal = { area: null, spot: null };
    const cut = !!this.walk && Math.abs(this.walk.d - from) > 0.01; // from one place of the story to another
    this.walk = { d: from, rest: from ? 2.4 : atOnce ? WALK.hug + 1.5 : WALK.hug };
    this.arrived = false;
    this.told = -1;
    this.pilot.show(from ? null : this.scene.film("hug"), atOnce);
    if (cut) this.cuts = 3;
  }
  get way() {
    return WAY;
  }
  stopStory() {
    this.still = false;
    if (!this.walk) return;
    this.walk = null;
    this.pilot.endFollow();
    this.scene.walkTo(WAY.here, NOWHERE, true);
  }
  stops() {
    return stopsOf(WAY);
  }
  /** the story has reached the thesis */
  get atEnd() {
    return !!this.walk && this.arrived;
  }
  get telling() {
    return !!this.walk;
  }
  fly(on: boolean) {
    if (on === this.flying) return;
    this.stopStory();
    this.flying = on;
    if (on) this.pilot.takeOff(this.scene.camera);
    else {
      this.pilot.land();
      this.look();
    }
  }
  private land() {
    if (this.flying) this.pilot.land();
    this.flying = false;
  }
  key(name: string, down: boolean) {
    return this.pilot.key(name, down);
  }

  private input() {
    const spotAt = (x: number, y: number) => {
      const r = this.canvas.getBoundingClientRect();
      return this.scene.groundAt(x - r.left, y - r.top, r.width, r.height);
    };
    const p = this.pilot;
    hands(this.room, {
      drag: (dx, dy, turn) => (turn ? p.turn(dx, dy) : p.pan(dx, dy, this.canvas.clientHeight, performance.now())),
      zoom: (f, x, y) => p.zoom(f, spotAt(x, y)),
      twist: (a) => p.turn(-a * 200, 0),
      hold: (down) => p.hold(down, performance.now()),
      twice: (x, y) => {
        const at = spotAt(x, y);
        if (at) p.glide(at);
      },
      click: (x, y) => {
        const v = new THREE.Vector3();
        const r = this.canvas.getBoundingClientRect();
        const hit = SPOTS.map((q) => {
          v.set(...q.at).project(this.scene.camera);
          return { q, d: v.z < 1 ? Math.hypot(((v.x + 1) / 2) * r.width - (x - r.left), ((1 - v.y) / 2) * r.height - (y - r.top)) : NOWHERE };
        })
          .sort((a, b) => a.d - b.d)
          .find((c) => c.d < 38 && !this.scene.hidden(c.q.at));
        if (hit) this.onPick(`spot:${hit.q.id}`);
      },
    });
    // Over a name the wheel zooms to that place
    this.labels.addEventListener("wheel", (e) => {
      const key = (e.target as HTMLElement).dataset?.place;
      if (!key) return;
      e.preventDefault();
      const at = key.startsWith("spot:") ? SPOTS.find((s) => `spot:${s.id}` === key)!.at : AREAS.find((a) => a.id === key)!.view.at;
      p.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), new THREE.Vector3(...at));
    }, { passive: false });
  }
}
