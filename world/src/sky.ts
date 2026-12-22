// The first picture: the Earth as it is now (real day and night), and the one satellite that flies over the visitor next, with its way to him.
import * as THREE from "three";
import { eciToEcf, eciToGeodetic, ecfToLookAngles, gstime, json2satrec, propagate, type SatRec } from "satellite.js";

type Sat = { name: string; rec: SatRec; epoch: number };
export type Pass = { name: string; does: string; at: number };
export type Place = { lat: number; lon: number; name: string };
/** What it is good for, in one line */
const DOES: [RegExp, string][] = [
  [/Sentinel-1/, "Radar. It sees through clouds, day and night."],
  [/Sentinel-2/, "Photographs all land in 13 colours, 10 m per pixel."],
  [/Sentinel-3/, "Measures the temperature and colour of land and sea."],
  [/Sentinel-5P/, "Measures air pollution."],
  [/Landsat/, "Its family has photographed the Earth since 1972."],
  [/ISS/, "The space station. People are on board."],
  [/Tiangong/, "The Chinese space station. People are on board."],
  [/EnMAP/, "Splits light into more than 200 colours."],
  [/Aqua/, "Follows water through air, land and sea."],
  [/ICESat/, "Measures the height of ice with a laser."],
  [/SWOT/, "Measures the height of rivers, lakes and seas."],
  [/TerraSAR/, "Radar with very sharp pictures."],
  [/Biomass/, "Radar that weighs forests."],
  [/Metop/, "Feeds the weather forecast."],
];
const RAD = Math.PI / 180;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const KM = 6371;
/** Latitude, longitude -> a point; +z is 0 E, +x is 90 E, y is north */
const at = (lat: number, lon: number, r = 1) => new THREE.Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD) * r, Math.sin(lat * RAD) * r, Math.cos(lat * RAD) * Math.cos(lon * RAD) * r);
const nice = (n: string) => n.replace("ISS (ZARYA)", "ISS").replace("CSS (TIANHE)", "Tiangong").replace(/ \(.*\)/, "").replace("SENTINEL", "Sentinel").replace("LANDSAT", "Landsat").replace("ENMAP", "EnMAP").replace("TERRASAR", "TerraSAR").replace("ICESAT", "ICESat").replace("BIOMASS", "Biomass").replace("AQUA", "Aqua").replace("METOP", "Metop");

const EARTH_V = `varying vec3 n,v;varying vec2 u;void main(){u=uv;n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-p.xyz);gl_Position=projectionMatrix*viewMatrix*p;}`;
const EARTH_F = `uniform sampler2D day,cloud,water;uniform vec3 sun;uniform float drift,near;varying vec3 n,v;varying vec2 u;
void main(){vec3 N=normalize(n);float s=dot(N,sun),l=smoothstep(-.12,.35,s);vec3 c=pow(texture2D(day,u).rgb,vec3(2.2));float w=texture2D(water,u).r;vec3 h=normalize(sun+v);
 c=c*(l*1.55+.012)+vec3(1.,.9,.72)*pow(max(dot(N,h),0.),220.)*w*l*.28*(1.-texture2D(cloud,u+vec2(drift,0.)).r);float k=texture2D(cloud,u+vec2(drift,0.)).r;c=mix(c,vec3(1.)*(l*1.05+.01),k*.78);
 c+=vec3(.9,.36,.12)*exp(-pow((s-.02)/.09,2.))*.05;float f=pow(1.-max(dot(N,v),0.),3.2);c+=vec3(.16,.42,.95)*f*(l*.95+.05);c=c/(1.+c*.35);gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}`;
const AIR_F = `uniform vec3 sun;varying vec3 n,v;void main(){float f=pow(max(dot(normalize(n),-v),0.),4.5);gl_FragColor=vec4(vec3(.2,.5,1.)*f*(smoothstep(-.35,.4,dot(normalize(n),sun))+.03)*1.9,1.);}`;

/** Where the Sun stands (good to about a degree) */
function sunAt(d: Date): THREE.Vector3 {
  const days = d.getTime() / 86_400_000 - 10_957.5;
  const g = (357.529 + 0.98560028 * days) * RAD;
  const L = (280.459 + 0.98564736 * days + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const dec = Math.asin(Math.sin(23.44 * RAD) * Math.sin(L)) / RAD;
  const ra = Math.atan2(Math.cos(23.44 * RAD) * Math.sin(L), Math.cos(L));
  return at(dec, (ra - gstime(d)) / RAD);
}

export class Sky {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.005, 60);
  private u = { day: { value: null as THREE.Texture | null }, cloud: { value: null as THREE.Texture | null }, water: { value: null as THREE.Texture | null }, sun: { value: new THREE.Vector3(1, 0, 0) }, drift: { value: 0 }, near: { value: 0 } };
  private sats: Sat[] = [];
  private frame = 0;
  private pin = new THREE.Mesh(new THREE.RingGeometry(0.62, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffa44d, side: THREE.DoubleSide }));
  private pinName = document.createElement("span");
  private satName = document.createElement("span");
  private sat = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  private glow = new THREE.Mesh(new THREE.SphereGeometry(0.02, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffa44d, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  private track: THREE.Mesh | null = null;
  private tint = { now: { value: 0 } };
  private next: { sat: Sat; at: number; from: number; to: number } | null = null;
  private last = 0;
  private spin = 0;
  private fall = -1;
  private done: (() => void) | null = null;
  private gone = false;
  place: Place = { lat: 47.37, lon: 8.55, name: "Zurich" };
  private seen = { lat: 47.37, lon: 8.55 }; // glides to the place
  onPass: (p: Pass | null) => void = () => {};

  constructor(
    private canvas: HTMLCanvasElement,
    private names: HTMLElement,
    private calm: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x03060c, 1);
    const mat = (f: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: EARTH_V, fragmentShader: f, ...more });
    // three's sphere has 0 E at -x: turn it so that it fits at()
    const ball = new THREE.SphereGeometry(1, 128, 80).rotateY(-Math.PI / 2);
    this.scene.add(new THREE.Mesh(ball, mat(EARTH_F)));
    this.scene.add(new THREE.Mesh(ball.clone().scale(1.045, 1.045, 1.045), mat(AIR_F, { side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    const stars = new Float32Array(1400 * 3);
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1400; i++) {
      const [z, a] = [rnd() * 2 - 1, rnd() * 6.2832];
      const r = Math.sqrt(1 - z * z);
      stars.set([Math.cos(a) * r * 30, z * 30, Math.sin(a) * r * 30], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(stars, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x9fb8d8, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
  }

  async load() {
    const t = new THREE.TextureLoader();
    const get = async (url: string) => {
      const x = await t.loadAsync(url);
      x.wrapS = THREE.RepeatWrapping;
      x.anisotropy = 8;
      return x;
    };
    [this.u.day.value, this.u.cloud.value, this.u.water.value] = await Promise.all([get("data/earth.webp"), get("data/clouds.webp"), get("../textures/earth_specular_2048.jpg")]);
    const list = (await (await fetch("data/satellites.json")).json()) as Record<string, string | number>[];
    for (const o of list) {
      try {
        this.sats.push({ name: nice(String(o.OBJECT_NAME)), rec: json2satrec(o as never), epoch: Date.parse(`${o.EPOCH}Z`) });
      } catch {
        /* one satellite less */
      }
    }
    this.scene.add(this.sat, this.glow);
    this.satName.className = "sat";
    this.names.append(this.satName);
    this.scene.add(this.pin);
    this.pinName.className = "pin";
    this.names.append(this.pinName);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    this.look();
    this.frame = requestAnimationFrame(this.draw);
  }
  /** Days since the orbits were measured. After about two weeks the positions are only roughly right. */
  get age() {
    return this.sats.length ? (Date.now() - Math.min(...this.sats.map((s) => s.epoch))) / 86_400_000 : 0;
  }

  private spotOf(s: Sat, d: Date): { p: THREE.Vector3; up: number } | null {
    const r = propagate(s.rec, d);
    if (!r || typeof r.position !== "object") return null;
    const gmst = gstime(d);
    const geo = eciToGeodetic(r.position, gmst);
    const look = ecfToLookAngles({ latitude: this.place.lat * RAD, longitude: this.place.lon * RAD, height: 0.4 }, eciToEcf(r.position, gmst));
    return { p: at(geo.latitude / RAD, geo.longitude / RAD, 1 + geo.height / KM), up: look.elevation / RAD };
  }
  goTo(place: Place) {
    this.place = place;
    this.look();
  }
  /** Which satellite is the next one high over this place, and when exactly? */
  private look(now = Date.now()) {
    this.next = null;
    const up = (s: Sat, t: number) => this.spotOf(s, new Date(t))?.up ?? -90;
    const MIN = 60_000;
    const last = this.sats.map((s) => [up(s, now - MIN), up(s, now)]);
    for (let m = 1; m < 900 && !this.next; m++) {
      this.sats.forEach((s, i) => {
        const u = up(s, now + m * MIN);
        const [a, b] = last[i];
        last[i] = [b, u];
        if (b < 24 || b < a || b < u) return; // only the highest minute of a pass counts
        let t = now + (m - 1) * MIN;
        for (const step of [20_000, 6000, 2000, 700]) for (let k = 0; k < 6; k++) t = up(s, t + step) > up(s, t) ? t + step : up(s, t - step) > up(s, t) ? t - step : t;
        if (t > now + 4000 && up(s, t) > 30 && (!this.next || t < this.next.at)) this.next = { sat: s, at: t, from: 0, to: 0 };
      });
    }
    this.drawTrack(now);
    const n = this.next as { sat: Sat; at: number } | null;
    this.satName.textContent = n?.sat.name ?? "";
    this.onPass(n && { name: n.sat.name, does: DOES.find(([k]) => k.test(n.sat.name))?.[1] ?? "", at: n.at });
  }
  /** Its way to the visitor: a thin line that ends over him */
  private drawTrack(now: number) {
    this.track?.geometry.dispose();
    if (this.track) this.scene.remove(this.track);
    this.track = null;
    const n = this.next;
    if (!n) return;
    [n.from, n.to] = [Math.max(now, n.at - 34 * 60_000), n.at + 70_000];
    const points = Array.from({ length: 90 }, (_, i) => this.spotOf(n.sat, new Date(n.from + ((n.to - n.from) * i) / 89))?.p).filter((p): p is THREE.Vector3 => !!p);
    if (points.length < 9) return;
    const m = new THREE.ShaderMaterial({
      uniforms: this.tint, transparent: true, depthWrite: false,
      vertexShader: "varying float t;void main(){t=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "uniform float now;varying float t;void main(){float a=t<now?0.:.32+.68*smoothstep(.45,1.,t);gl_FragColor=vec4(1.,.66,.33,a*smoothstep(1.,.985,t));}",
    });
    this.track = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 260, 0.0024, 6), m);
    this.track.frustumCulled = false;
    this.scene.add(this.track);
  }
  /** The place on the Earth under the mouse. null = beside the Earth */
  placeAt(px: number, py: number): { lat: number; lon: number } | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / this.canvas.clientWidth) * 2 - 1, 1 - (py / this.canvas.clientHeight) * 2), this.camera);
    const p = ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3());
    return p && { lat: Math.asin(p.y) / RAD, lon: Math.atan2(p.x, p.z) / RAD };
  }

  private resize() {
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Down through the clouds. Resolves when the picture is white. */
  dive(): Promise<void> {
    this.fall = 0;
    return new Promise((ok) => (this.done = ok));
  }

  private draw = (t: number) => {
    if (this.gone) return;
    this.frame = requestAnimationFrame(this.draw);
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    const now = new Date();
    this.u.sun.value.copy(sunAt(now));
    if (!this.calm) {
      this.u.drift.value += dt * 0.00035;
      this.spin += dt * 0.006;
    }
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const wide = w > h * 1.1;
    // Glides to a new place, the short way around the Earth
    const step = this.calm ? 1 : 1 - Math.exp(-dt * 2.4);
    this.seen.lat += (this.place.lat - this.seen.lat) * step;
    this.seen.lon += (((this.place.lon - this.seen.lon + 540) % 360) - 180) * step;
    const here = this.seen;
    // Above the visitor, a little to the south, so that his place lies in the upper middle of the Earth
    if (this.fall >= 0) this.fall = Math.min(1, this.fall + dt / (this.calm ? 0.4 : 3.1));
    const f = Math.max(0, this.fall);
    const e = f * f * f * (f * (f * 6 - 15) + 10);
    const from = at(Math.max(-70, here.lat - 19 * (1 - e)), here.lon - 6 * Math.cos(this.spin) * (1 - e) + (wide ? -7 : 0) * (1 - e));
    const target = { lat: 46.8 * e + here.lat * (1 - e), lon: 9.84 * e + here.lon * (1 - e) };
    const far = 3.5 * (1 - e) ** 1.6 + 1.012;
    const dir = from.multiplyScalar(1 - e).add(at(target.lat, target.lon).multiplyScalar(e)).normalize();
    this.camera.position.copy(dir).multiplyScalar(wide ? far : far * 1.12 - 0.12);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    // The Earth stands to the right of the name (or under it on a phone)
    this.camera.setViewOffset(w, h, wide ? -w * 0.2 * (1 - e) : 0, wide ? -h * 0.03 * (1 - e) : -h * 0.2 * (1 - e), w, h);
    this.camera.updateMatrixWorld();

    // The place of the visitor
    const home = at(this.place.lat, this.place.lon, 1.002);
    this.pin.position.copy(home);
    this.pin.lookAt(home.clone().multiplyScalar(2));
    this.pin.scale.setScalar(this.camera.position.distanceTo(home) * 0.0052);
    this.pin.visible = e < 0.5;
    const hp = home.clone().project(this.camera);
    const pinAt = { x: ((hp.x + 1) / 2) * w, y: ((1 - hp.y) / 2) * h };
    const seen = this.camera.position.clone().sub(home).dot(home) > 0;
    this.pinName.textContent = this.place.name;
    this.pinName.style.opacity = seen && e < 0.05 ? "1" : "0";
    this.pinName.style.transform = `translate(${(pinAt.x + 14).toFixed(1)}px,${(pinAt.y - 13).toFixed(1)}px)`;

    // The satellite: where it is now, on its line
    const n = this.next;
    if (n && Date.now() > n.at + 60_000) this.look();
    const p = n && this.spotOf(n.sat, now)?.p;
    this.sat.visible = this.glow.visible = !!p && e < 0.6;
    if (this.track) this.track.visible = e < 0.3;
    let shown = false;
    if (n && p) {
      this.tint.now.value = clamp((now.getTime() - n.from) / (n.to - n.from));
      const size = this.camera.position.distanceTo(p) * 0.42;
      this.sat.position.copy(p);
      this.sat.scale.setScalar(size);
      this.glow.position.copy(p);
      this.glow.scale.setScalar(size * (1 + (this.calm ? 0 : 0.18 * Math.sin(t / 420))));
      // behind the Earth?
      const c = this.camera.position;
      const ray = p.clone().sub(c);
      const len = ray.length();
      ray.normalize();
      const b = c.dot(ray);
      const hit = b * b - (c.lengthSq() - 1);
      const hidden = hit > 0 && -b - Math.sqrt(hit) < len;
      const v = p.clone().project(this.camera);
      const [x, y] = [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
      shown = !hidden && e < 0.05 && x > 8 && x < w - 60 && y > 60 && y < h - 40;
      const left = x > w - 190;
      this.satName.style.transform = `translate(${(x + (left ? -14 : 14)).toFixed(1)}px,${(y - 14).toFixed(1)}px)${left ? " translateX(-100%)" : ""}`;
      if (Math.hypot(x - pinAt.x, y - pinAt.y) < 60) this.pinName.style.opacity = "0";
    }
    this.satName.style.opacity = shown ? "1" : "0";
    this.renderer.render(this.scene, this.camera);
    if (this.fall >= 1 && this.done) {
      this.done();
      this.done = null;
    }
  };
  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    for (const k of ["day", "cloud", "water"] as const) this.u[k].value?.dispose();
    this.renderer.dispose();
    this.names.replaceChildren();
  }
}
