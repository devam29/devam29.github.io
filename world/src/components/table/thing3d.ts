// Step 29: draws a Thing (lib/thing.ts) as a hologram: dark glass with bright edges. Each part can move away and light up on its own.
import * as THREE from "three";
import { reach, type PartLook, type Thing } from "@/lib/thing";

const V = `varying vec3 n,v,w;void main(){n=normalize(normalMatrix*normal);vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 p=viewMatrix*q;v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`;
// cut = how high the thing has been "printed" already
const F = `uniform vec3 tint;uniform float time,cut,on,cells;varying vec3 n,v,w;
void main(){if(w.y>cut)discard;vec3 N=normalize(n);float f=1.-abs(dot(N,v)),l=.5+.5*dot(N,normalize(vec3(.4,.8,.5)));vec3 c=tint*(.10+l*l*.62)+vec3(.16,.62,.95)*pow(f,2.4)*.75;c*=.86+.14*sin(w.y*22.-time*2.2);
 c=mix(c,vec3(1.,.42,.07)*(.22+l*.5+pow(f,2.)*.9),on);float e=cut-w.y;c+=vec3(.35,.9,1.2)*exp(-e*e*3.)*1.5;gl_FragColor=vec4(c,1.);}`;
const LV = `varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`;
const LF = `uniform vec3 tint;uniform float cut,on;varying vec3 w;void main(){if(w.y>cut)discard;gl_FragColor=vec4(mix(tint,vec3(1.3,.62,.16),on),1.);}`;

const TINT: Record<PartLook, [number, number, number]> = { body: [0.16, 0.5, 0.78], gold: [0.72, 0.5, 0.2], panel: [0.07, 0.24, 0.62], lens: [0.5, 0.75, 0.95], dark: [0.12, 0.2, 0.3], light: [0.62, 0.72, 0.82] };
const LINE: Record<PartLook, [number, number, number]> = { body: [0.2, 0.75, 1.1], gold: [0.95, 0.68, 0.3], panel: [0.22, 0.6, 1.15], lens: [0.5, 0.95, 1.25], dark: [0.25, 0.6, 0.85], light: [0.65, 0.95, 1.15] };

function geometry(shape: string, [a, b, c]: number[]): THREE.BufferGeometry {
  if (shape === "box") return new THREE.BoxGeometry(a, b, c);
  if (shape === "cylinder") return new THREE.CylinderGeometry(a, b, c, 36);
  if (shape === "sphere") return new THREE.SphereGeometry(a, 32, 20);
  if (shape === "ring") return new THREE.TorusGeometry(a, b / 2, 12, 56).rotateX(Math.PI / 2);
  if (shape === "dish") return new THREE.LatheGeometry(Array.from({ length: 15 }, (_, i) => new THREE.Vector2((a * i) / 14, b * (i / 14) ** 2 - b / 2)), 48);
  return new THREE.BoxGeometry(a, Math.max(a, b) * 0.012, b);
}
/** The cells of a solar panel, on both sides */
function cells(w: number, d: number): THREE.BufferGeometry {
  const y = Math.max(w, d) * 0.0075;
  const [nx, nz] = [Math.max(2, Math.round((w / Math.min(w, d)) * 6)), Math.max(2, Math.round((d / Math.min(w, d)) * 6))];
  const at: number[] = [];
  for (const s of [y, -y]) {
    for (let i = 1; i < nx; i++) at.push(-w / 2 + (w * i) / nx, s, -d / 2, -w / 2 + (w * i) / nx, s, d / 2);
    for (let i = 1; i < nz; i++) at.push(-w / 2, s, -d / 2 + (d * i) / nz, w / 2, s, -d / 2 + (d * i) / nz);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
}

type Made = { group: THREE.Group; apart: THREE.Vector3; on: { value: number }; meshes: THREE.Mesh[]; middle: THREE.Vector3 };
export const HOVER = 25; // the middle of the thing over the table

export class ThingView {
  readonly group = new THREE.Group();
  readonly scale: number;
  private parts: Made[] = [];
  private shared = { time: { value: 0 }, cut: { value: -10 } };
  private trash: { dispose(): void }[] = [];
  apart = 0;

  constructor(readonly thing: Thing) {
    // Together it fills the table; pulled apart it may be twice as wide
    this.scale = Math.min(29 / reach(thing), 40 / reach(thing, 1));
    this.group.scale.setScalar(this.scale);
    this.group.position.y = HOVER;
    for (const p of thing.parts) {
      const on = { value: 0 };
      const group = new THREE.Group();
      const glass = new THREE.ShaderMaterial({ uniforms: { ...this.shared, on, tint: { value: new THREE.Vector3(...TINT[p.look]) }, cells: { value: 0 } }, vertexShader: V, fragmentShader: F, side: p.pieces.some((g) => g.shape === "dish") ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const line = new THREE.ShaderMaterial({ uniforms: { ...this.shared, on, tint: { value: new THREE.Vector3(...LINE[p.look]) } }, vertexShader: LV, fragmentShader: LF });
      const thin = line.clone(); // the cells of a solar panel: many lines, so each one is faint
      thin.uniforms = { ...line.uniforms, tint: { value: new THREE.Vector3(0.06, 0.2, 0.42) } };
      this.trash.push(glass, line, thin);
      const meshes: THREE.Mesh[] = [];
      const middle = new THREE.Vector3(...p.pieces[0].at); // the name stands at the first piece: the middle of two wings would be the body
      for (const g of p.pieces) {
        const geo = geometry(g.shape, g.size);
        const mesh = new THREE.Mesh(geo, glass);
        mesh.position.set(...g.at);
        mesh.rotation.set(...(g.turn.map((d) => (d * Math.PI) / 180) as [number, number, number]));
        const edges = new THREE.EdgesGeometry(geo, 28);
        mesh.add(new THREE.LineSegments(edges, line));
        this.trash.push(geo, edges);
        if (g.shape === "panel") {
          const c = cells(g.size[0], g.size[1]);
          mesh.add(new THREE.LineSegments(c, thin));
          this.trash.push(c);
        }
        group.add(mesh);
        meshes.push(mesh);
      }
      this.group.add(group);
      this.parts.push({ group, on, meshes, apart: new THREE.Vector3(...p.apart), middle });
    }
  }
  /** rise 0 to 1: printed from the bottom to the top */
  update(time: number, rise: number, apart: number, lit: number, k: number) {
    this.apart += (apart - this.apart) * k;
    this.shared.time.value = time;
    this.shared.cut.value = -8 + rise * 82;
    this.parts.forEach((p, i) => {
      p.group.position.copy(p.apart).multiplyScalar(this.apart);
      p.on.value += ((i === lit ? 1 : 0) - p.on.value) * Math.min(1, k * 3);
    });
  }
  hit(ray: THREE.Raycaster): number {
    this.group.updateMatrixWorld(true);
    let [best, at] = [Infinity, -1];
    this.parts.forEach((p, i) => {
      const h = ray.intersectObjects(p.meshes, false)[0];
      if (h && h.distance < best) [best, at] = [h.distance, i];
    });
    return at;
  }
  /** Where a part is now (world) */
  middle(i: number): THREE.Vector3 {
    const p = this.parts[i];
    return p.middle.clone().add(p.group.position).multiplyScalar(this.scale).add(this.group.position);
  }
  dispose() {
    this.trash.forEach((t) => t.dispose());
  }
}
