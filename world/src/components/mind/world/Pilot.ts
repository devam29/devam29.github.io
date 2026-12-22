// Moves the camera. Three ways: like a map (step 26: drag moves the land, the wheel zooms to the mouse, right drag turns), behind the hiker in the
// story, or free like a bird (Fly).
import * as THREE from "three";
import type { Film, Shot } from "@/components/mind/world/follow";
import { FOLLOW_FAR } from "@/components/mind/world/follow";
import { clamp, smooth } from "@/components/mind/world/prepare";
import type { View } from "@/components/mind/world/WorldScene";

const KEYS: Record<string, string> = { arrowup: "w", arrowdown: "s", arrowleft: "a", arrowright: "d" };
type Around = { x: number; y: number; z: number; far: number; turn: number; tilt: number };
type Fly = { at: THREE.Vector3; yaw: number; pitch: number; speed: THREE.Vector3 };

export class Pilot {
  private now: Around = { x: 4, y: 11, z: -6, far: 180, turn: -0.14, tilt: 0.215 };
  private goal: Around = { ...this.now };
  private flying: Fly | null = null;
  private keys = new Set<string>();
  touched = false;
  /** Dev moved by himself since the last place he opened */
  free = false;
  private following = false;
  private followFar = FOLLOW_FAR;
  private own = { turn: 0, tilt: 0 }; // what he turned himself while the story plays
  /** a special moment with a camera of its own (step 30): mix goes from 0 to 1 and back */
  private film: Film | null = null;
  private filmWanted = false;
  private mix = 0;
  private slide = { x: 0, z: 0, at: 0 };
  private held = false;
  private lift = 0;
  private quick = 0;

  get view() {
    return this.now;
  }

  /** Glide to a view, the short way round */
  to(v: View, wide: number, jump = false) {
    let d = (v.turn - this.now.turn) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    this.goal = { x: v.at[0], y: v.at[1], z: v.at[2], far: v.far * wide, turn: this.now.turn + d, tilt: v.tilt };
    if (jump) this.now = { ...this.goal };
    this.free = this.following = this.filmWanted = false;
    this.quick = 0;
    if (jump) this.mix = 0;
    this.stopSlide();
  }
  /** Behind him while the story plays; shot = the planned side from which he can be seen */
  follow(p: THREE.Vector3, shot: Shot, near = 1) {
    const begin = !this.following;
    if (begin) {
      this.following = true;
      this.followFar = FOLLOW_FAR;
      this.own = { turn: 0, tilt: 0 };
      this.stopSlide();
    }
    let turn = shot.turn + this.own.turn;
    if (begin) turn += Math.round((this.now.turn - turn) / (Math.PI * 2)) * Math.PI * 2;
    else turn += Math.round((this.goal.turn - turn) / (Math.PI * 2)) * Math.PI * 2;
    Object.assign(this.goal, { x: p.x, y: p.y + 0.8, z: p.z, far: this.followFar * near, turn, tilt: clamp(shot.tilt + this.own.tilt, 0.12, 1.35) });
    if (begin && this.mix > 0.98) this.now = { ...this.goal }; // hidden behind the film camera: be there already
  }
  /** Give the picture to a special camera, or take it back. at once = no glide */
  show(film: Film | null, atOnce = false) {
    if (film) this.film = film;
    this.filmWanted = !!film;
    if (atOnce) this.mix = film ? 1 : 0;
  }
  get filming() {
    return this.filmWanted;
  }
  /** He takes over with the mouse: the free view goes on from where the special camera stood */
  private takeOver() {
    if (!this.filmWanted || this.following || !this.film) return;
    const [x, y, z] = this.film.mid;
    this.now = { x, y, z, far: 9, turn: this.film.turn, tilt: 0.28 };
    this.goal = { ...this.now };
    this.filmWanted = false;
    this.free = true;
  }
  /** A cut, like in a film: be there at once */
  cut() {
    this.now = { ...this.goal };
    this.mix = this.filmWanted ? 1 : 0;
  }
  endFollow() {
    this.following = false;
  }
  idle(time: number, dt: number) {
    if (!this.touched && !this.flying) this.goal.turn += Math.cos(time * 0.13) * dt * 0.012;
  }

  takeOff(cam: THREE.PerspectiveCamera) {
    if (this.flying) return;
    this.filmWanted = false;
    this.mix = 0;
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    this.flying = { at: cam.position.clone(), yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(clamp(d.y, -1, 1)), speed: new THREE.Vector3() };
  }
  land() {
    const f = this.flying;
    if (!f) return;
    const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(f.pitch, f.yaw, 0, "YXZ")).multiplyScalar(40);
    this.now = { x: f.at.x + d.x, y: f.at.y + d.y, z: f.at.z + d.z, far: 40, turn: f.yaw, tilt: -f.pitch };
    this.goal = { ...this.now };
    this.flying = null;
    this.keys.clear();
  }

  /** Moves the land under the mouse. h = height of the picture in pixels. */
  pan(dx: number, dy: number, h: number, now: number) {
    if (this.flying || this.following) return this.turn(dx, dy);
    this.takeOver();
    const k = (2 * this.now.far * Math.tan((40 * Math.PI) / 360)) / Math.max(200, h);
    const deep = k / Math.max(0.5, Math.sin(this.now.tilt + this.lift)); // a flat view shows more land per pixel
    const [s, c] = [Math.sin(this.now.turn), Math.cos(this.now.turn)];
    const [mx, mz] = [-dx * k * c - dy * deep * s, dx * k * s - dy * deep * c];
    this.move(mx, mz);
    this.quick = 9;
    const dt = clamp((now - this.slide.at) / 1000, 0.008, 0.1);
    this.slide = { x: this.slide.x * 0.6 + (mx / dt) * 0.4, z: this.slide.z * 0.6 + (mz / dt) * 0.4, at: now };
  }
  /** The mouse button went down / up. Letting go in the middle of a move lets the land slide on a little. */
  hold(down: boolean, now: number) {
    this.held = down;
    if (down || now - this.slide.at > 70) this.stopSlide();
  }
  private stopSlide() {
    this.slide = { x: 0, z: 0, at: 0 };
  }
  private move(mx: number, mz: number) {
    this.touched = this.free = true;
    this.goal.x = clamp(this.goal.x + mx, -135, 125);
    this.goal.z = clamp(this.goal.z + mz, -95, 90);
    this.moved += Math.hypot(mx, mz);
  }
  private moved = 0;

  /** Turns the view around the middle (or the head, when flying) */
  turn(dx: number, dy: number) {
    this.touched = true;
    this.quick = 9;
    if (this.flying) {
      this.flying.yaw += dx * 0.0036;
      this.flying.pitch = clamp(this.flying.pitch + dy * 0.0032, -1.4, 1.4);
    } else if (this.following) {
      this.own.turn -= dx * 0.005;
      this.own.tilt += dy * 0.004;
    } else {
      this.takeOver();
      this.goal.turn -= dx * 0.005;
      this.goal.tilt = clamp(this.goal.tilt + dy * 0.004, 0.03, 1.35);
    }
  }
  /** Zooms so that the spot under the mouse stays under the mouse. Without a spot: to the middle. */
  zoom(factor: number, at?: THREE.Vector3 | null) {
    this.touched = true;
    this.quick = 7;
    if (this.flying) this.flying.speed.add(new THREE.Vector3(0, 0, -(1 - factor) * 60).applyEuler(new THREE.Euler(this.flying.pitch, this.flying.yaw, 0, "YXZ")));
    else if (this.following) this.followFar = clamp(this.followFar * factor, 6, 90);
    else {
      this.takeOver();
      const g = this.goal;
      const far = clamp(g.far * factor, 3.5, 230);
      const f = far / g.far;
      g.far = far;
      if (!at) return;
      this.free = true;
      this.stopSlide();
      g.x = clamp(at.x + (g.x - at.x) * f, -135, 125);
      g.y = clamp(at.y + (g.y - at.y) * f, 0, 40);
      g.z = clamp(at.z + (g.z - at.z) * f, -95, 90);
      // Far out, the picture finds its own way back to the middle
      const back = f > 1 ? clamp((far - 90) / 140) * 0.25 : 0;
      g.x += (4 - g.x) * back;
      g.y += (11 - g.y) * back;
      g.z += (-6 - g.z) * back;
    }
  }
  /** Double click: glide to this spot */
  glide(at: THREE.Vector3) {
    if (this.flying || this.following) return;
    this.takeOver();
    this.touched = this.free = true;
    this.quick = 0;
    this.stopSlide();
    const far = clamp(this.goal.far * 0.4, 9, 60);
    Object.assign(this.goal, { x: at.x, y: at.y + far * 0.04, z: at.z, far, tilt: Math.max(0.3, this.goal.tilt) });
  }
  /** true = this key was for moving */
  key(name: string, down: boolean) {
    const k = KEYS[name.toLowerCase()] ?? name.toLowerCase();
    if (!["w", "a", "s", "d", "q", "e", "shift"].includes(k)) return false;
    if (!down) this.keys.delete(k);
    else if (!this.following) this.keys.add(k);
    return !this.following;
  }
  letGo() {
    this.keys.clear();
  }

  update(cam: THREE.PerspectiveCamera, dt: number, ground: (x: number, z: number) => number, calm: boolean) {
    const f = this.flying;
    if (f) {
      this.lens(cam, 40);
      const on = (k: string) => (this.keys.has(k) ? 1 : 0);
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(f.pitch, f.yaw, 0, "YXZ"));
      const push = new THREE.Vector3(on("d") - on("a"), 0, on("s") - on("w")).applyQuaternion(turn);
      push.y += on("e") - on("q");
      const above = f.at.y - ground(f.at.x, f.at.z);
      // Slow near the ground, faster high up
      f.speed.addScaledVector(push, dt * (on("shift") ? 120 : 34) * clamp(0.35 + above * 0.06, 0.35, 1.6)).multiplyScalar(Math.exp(-dt * 2.4));
      f.at.addScaledVector(f.speed, dt);
      f.at.x = clamp(f.at.x, -200, 200);
      f.at.z = clamp(f.at.z, -180, 130);
      f.at.y = clamp(f.at.y, Math.max(0.25, ground(f.at.x, f.at.z)) + 0.45, 110);
      cam.position.copy(f.at);
      cam.quaternion.copy(turn);
      return;
    }
    const g = this.goal;
    const v = this.now;
    // Keys move the land too
    const on = (k: string) => (this.keys.has(k) ? 1 : 0);
    const [side, ahead, spin] = [on("d") - on("a"), on("w") - on("s"), on("e") - on("q")];
    if (side || ahead || spin) {
      this.takeOver();
      const step = dt * clamp(g.far, 8, 120) * (on("shift") ? 1.3 : 0.55);
      const [s, c] = [Math.sin(v.turn), Math.cos(v.turn)];
      this.move((side * c - ahead * s) * step, (-side * s - ahead * c) * step);
      g.turn += spin * dt * 0.9;
      this.quick = 6;
    }
    // The land slides on after a quick drag
    if (!this.held && !calm && (Math.abs(this.slide.x) > 0.05 || Math.abs(this.slide.z) > 0.05)) {
      const most = g.far * 1.6;
      const f = Math.min(1, most / Math.hypot(this.slide.x, this.slide.z));
      this.move(this.slide.x * f * dt, this.slide.z * f * dt);
      const slow = Math.exp(-dt * 4.5);
      this.slide = { x: this.slide.x * f * slow, z: this.slide.z * f * slow, at: this.slide.at };
    }
    // Wherever he moves, the middle of the picture settles on the ground there (the average around it, so ridges don't shake the picture)
    if (this.moved > 0) {
      const r = g.far * 0.12;
      let sum = 0;
      for (let i = 0; i < 9; i++) sum += Math.max(0, ground(g.x + ((i % 3) - 1) * r, g.z + (((i / 3) | 0) - 1) * r));
      g.y += (sum / 9 + g.far * 0.03 - g.y) * Math.min(1, (this.moved / g.far) * 1.6);
      this.moved = 0;
    }
    const k = calm ? 1 : 1 - Math.exp(-dt * (this.quick || 2.2));
    for (const q of ["x", "y", "z", "far", "turn", "tilt"] as const) v[q] += (g[q] - v[q]) * k;
    const place = (lift: number) => {
      const t = Math.min(1.4, v.tilt + lift);
      const c = Math.cos(t) * v.far;
      return cam.position.set(v.x + Math.sin(v.turn) * c, v.y + Math.sin(t) * v.far, v.z + Math.cos(v.turn) * c);
    };
    // A mountain in front of the place he moved to: look over it
    const blocked = (lift: number) => {
      const e = place(lift);
      for (let i = 2; i < 22; i++) {
        const t = i / 22;
        if (v.y + 0.5 + (e.y - v.y) * t < ground(v.x + (e.x - v.x) * t, v.z + (e.z - v.z) * t) - 0.2) return true;
      }
      return false;
    };
    if (!this.free && !this.following) this.lift += (0 - this.lift) * k;
    else if (blocked(this.lift)) this.lift = Math.min(1, this.lift + dt * (calm ? 9 : 0.9));
    else if (this.lift > 0 && !blocked(this.lift - 0.08)) this.lift = Math.max(0, this.lift - dt * 0.4);
    place(this.lift);
    cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + 1.2, 1.2);
    cam.up.set(0, 1, 0);
    cam.lookAt(v.x, v.y, v.z);
    this.mix = clamp(this.mix + (this.filmWanted ? dt / 3.4 : -dt / 2.6) * (calm ? 99 : 1));
    if (this.film && this.mix > 0) {
      const m = smooth(0, 1, this.mix);
      const [eye, turn] = [new THREE.Vector3(...this.film.eye), cam.quaternion.clone()];
      cam.position.lerp(eye, m);
      cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + 0.3, 0.3);
      const there = cam.position.clone();
      cam.position.copy(eye);
      cam.lookAt(...this.film.look);
      cam.quaternion.copy(turn.slerp(cam.quaternion, m));
      cam.position.copy(there);
      this.lens(cam, 40 + (this.film.fov - 40) * m);
    } else this.lens(cam, 40);
  }
  private lens(cam: THREE.PerspectiveCamera, fov: number) {
    if (Math.abs(cam.fov - fov) < 0.01) return;
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
}
