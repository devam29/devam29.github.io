// Step 24: small things made of flat faces with one colour per face: houses, tents, flags, and the parts of a person.
import * as THREE from "three";

type P3 = [number, number, number];
type Part = [points: P3[], faces: number[][], colour: P3];

/** Points and faces -> one shape. A negative red means "lit window". */
export function shape(parts: Part[]) {
  const p: number[] = [];
  const c: number[] = [];
  for (const [points, faces, colour] of parts)
    for (const f of faces)
      for (const i of f) {
        p.push(...points[i]);
        c.push(...colour);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

const BOX = [[0, 5, 1], [0, 4, 5], [1, 6, 2], [1, 5, 6], [2, 7, 3], [2, 6, 7], [3, 4, 0], [3, 7, 4], [4, 6, 5], [4, 7, 6], [0, 1, 2], [0, 2, 3]];
/** A box from one corner to the other; `narrow` pulls the top in. */
export function box(a: P3, b: P3, colour: P3, narrow = 0): Part {
  const [x, y, z] = a;
  const [X, Y, Z] = b;
  const [nx, nz] = [((X - x) / 2) * narrow, ((Z - z) / 2) * narrow];
  return [[[x, y, z], [X, y, z], [X, y, Z], [x, y, Z], [x + nx, Y, z + nz], [X - nx, Y, z + nz], [X - nx, Y, Z - nz], [x + nx, Y, Z - nz]], BOX, colour];
}

export function house(wall: P3, roof: P3, lit: boolean) {
  return shape([
    box([-0.5, -0.3, -0.36], [0.5, 0.42, 0.36], wall),
    [[[-0.5, 0.42, 0.36], [-0.5, 0.42, -0.36], [-0.5, 0.82, 0], [0.5, 0.42, 0.36], [0.5, 0.42, -0.36], [0.5, 0.82, 0]], [[0, 2, 1], [3, 4, 5]], wall],
    [[[-0.62, 0.34, 0.5], [0.62, 0.34, 0.5], [0.62, 0.86, 0], [-0.62, 0.86, 0], [-0.62, 0.34, -0.5], [0.62, 0.34, -0.5]], [[0, 1, 2], [0, 2, 3], [3, 2, 5], [3, 5, 4]], roof],
    box([0.18, 0.7, -0.24], [0.3, 1, -0.12], [0.2, 0.16, 0.14]),
    ...[-0.28, 0.02, 0.3].map((x): Part => [[[x - 0.08, 0.1, 0.366], [x + 0.08, 0.1, 0.366], [x + 0.08, 0.3, 0.366], [x - 0.08, 0.3, 0.366]], [[0, 1, 2], [0, 2, 3]], lit ? [-1, 0, 0] : [0.03, 0.035, 0.045]]),
  ]);
}

export const tent = (c: P3) =>
  shape([[[[-0.5, 0, 0.45], [0.5, 0, 0.45], [0.5, 0, -0.45], [-0.5, 0, -0.45], [-0.4, 0.55, 0], [0.4, 0.55, 0]], [[0, 1, 5], [0, 5, 4], [2, 3, 4], [2, 4, 5], [1, 2, 5], [3, 0, 4]], c]]);

export const flag = (c: P3) => shape([box([-0.025, 0, -0.025], [0.025, 1.5, 0.025], [0.5, 0.5, 0.5]), [[[0.02, 1.5, 0], [0.8, 1.3, 0.08], [0.02, 1.05, 0]], [[0, 1, 2]], c]]);

/** The flag of Canada, for the internship in Montréal */
export const canada = () => {
  const [RED, WHITE]: P3[] = [[0.8, 0.02, 0.03], [0.9, 0.9, 0.9]];
  // half a maple leaf, from the tip to the stem; the other half is the mirror
  const half: [number, number][] = [[0, 0.2], [0.035, 0.125], [0.075, 0.145], [0.06, 0.05], [0.115, 0.105], [0.13, 0.07], [0.185, 0.08], [0.165, 0.025], [0.2, 0], [0.1, -0.085], [0.11, -0.12], [0.012, -0.105], [0.012, -0.19], [0, -0.19]];
  const leaf = (z: number): Part[] =>
    [1, -1].map((s): Part => {
      const p = [[0, -0.02] as [number, number], ...half].map(([x, y]): P3 => [0.52 + s * x, 1.22 + y, z]);
      return [p, half.slice(1).map((_, i) => [0, i + 1, i + 2]), RED];
    });
  return shape([box([-0.025, 0, -0.025], [0.025, 1.5, 0.025], [0.5, 0.5, 0.5]), box([0.02, 0.97, -0.008], [0.27, 1.47, 0.008], RED), box([0.27, 0.97, -0.008], [0.77, 1.47, 0.008], WHITE), box([0.77, 0.97, -0.008], [1.02, 1.47, 0.008], RED), ...leaf(0.011), ...leaf(-0.011)]);
};

/** A pile of stones, as hikers build it on a summit they have reached. */
export const cairn = () => shape([box([-0.24, -0.1, -0.22], [0.24, 0.16, 0.22], [0.24, 0.23, 0.22], 0.15), box([-0.17, 0.16, -0.15], [0.16, 0.34, 0.17], [0.3, 0.28, 0.27], 0.2), box([-0.1, 0.34, -0.09], [0.1, 0.48, 0.08], [0.2, 0.2, 0.2], 0.3)]);

export const sign = () => shape([box([-0.03, 0, -0.03], [0.03, 0.95, 0.03], [0.2, 0.13, 0.07]), box([-0.32, 0.6, 0.03], [0.4, 0.88, 0.07], [0.85, 0.3, 0.03])]);
