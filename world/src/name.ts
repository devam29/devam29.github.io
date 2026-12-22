// The name as satellites would see it: from pixels of 1 km down to 30 cm. The sharper picture runs over the name from left to right, and every
// step fades softly into the next. Near the pointer the picture gets coarse again.
const STEPS = [
  { cell: 74, label: "1 km", who: "MODIS" },
  { cell: 52, label: "500 m", who: "MODIS" },
  { cell: 37, label: "300 m", who: "Sentinel-3" },
  { cell: 26, label: "100 m", who: "Landsat, heat" },
  { cell: 18.5, label: "60 m", who: "Sentinel-2, air" },
  { cell: 13, label: "30 m", who: "Landsat" },
  { cell: 9.2, label: "20 m", who: "Sentinel-2, plants" },
  { cell: 6.5, label: "10 m", who: "Sentinel-2, colour" },
  { cell: 4.6, label: "3 m", who: "PlanetScope" },
  { cell: 3.2, label: "1 m", who: "Ikonos" },
];
const N = STEPS.length; // N itself = the sharp name
const EACH = 430; // ms per step
const LAG = 2.4; // so many steps is the right end behind the left end
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const soft = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
/** Colours of a false-colour picture. The coarser the pixels, the more of it is seen. */
const TINTS = [[58, 126, 196], [92, 182, 240], [128, 206, 214], [178, 222, 246], [255, 164, 77]];

type Level = { cell: number; cols: number; rows: number; image: HTMLCanvasElement };

export function drawName(canvas: HTMLCanvasElement, text: string[], label: HTMLElement, calm: boolean): () => void {
  const x = canvas.getContext("2d")!;
  const ink = document.createElement("canvas");
  const n = ink.getContext("2d", { willReadFrequently: true })!;
  const sheet = document.createElement("canvas");
  const s = sheet.getContext("2d")!;
  let [w, h, dpr, frame, start] = [0, 0, 1, 0, 0];
  let levels: Level[] = [];
  let mouse: { x: number; y: number } | null = null;
  let [near, at] = [0, { x: 0, y: 0 }];
  let still = false;

  function measure() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    canvas.width = ink.width = sheet.width = Math.round(w * dpr);
    canvas.height = ink.height = sheet.height = Math.round(h * dpr);
    n.setTransform(dpr, 0, 0, dpr, 0, 0);
    n.fillStyle = "#fff";
    n.textBaseline = "alphabetic";
    let px = Math.min((h / text.length) * 1.02, 400);
    n.font = `600 ${px}px Barlow`;
    px = Math.min(px, (px * w) / Math.max(...text.map((t) => n.measureText(t).width)));
    n.font = `600 ${px}px Barlow`;
    text.forEach((t, i) => n.fillText(t, 0, px * (0.8 + i * 0.92)));
    const data = n.getImageData(0, 0, ink.width, ink.height).data;
    const scale = Math.max(0.42, Math.min(1.25, px / 190));
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    levels = STEPS.map(({ cell }, k) => {
      const c = cell * scale;
      const [cols, rows] = [Math.ceil(w / c), Math.ceil(h / c)];
      const image = document.createElement("canvas");
      [image.width, image.height] = [cols, rows];
      const g = image.getContext("2d")!;
      const out = g.createImageData(cols, rows);
      const m = c > 12 ? 6 : 4;
      const white = (k / (N - 1)) ** 1.5;
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          let sum = 0;
          for (let b = 0; b < m; b++)
            for (let a = 0; a < m; a++) {
              const [sx, sy] = [Math.floor((i + (a + 0.5) / m) * c * dpr), Math.floor((j + (b + 0.5) / m) * c * dpr)];
              if (sx < ink.width && sy < ink.height) sum += data[(sy * ink.width + sx) * 4 + 3];
            }
          const v = sum / m / m / 255;
          const r = rnd();
          const tint = TINTS[r > 0.93 ? 4 : Math.floor(r * 4.3) % 4];
          const o = (j * cols + i) * 4;
          for (let q = 0; q < 3; q++) out.data[o + q] = tint[q] + (255 - tint[q]) * (white + (1 - white) * v * 0.18);
          out.data[o + 3] = v < 0.05 ? 0 : 255 * (0.14 + 0.86 * v);
        }
      g.putImageData(out, 0, 0);
      return { cell: c, cols, rows, image };
    });
    still = false;
  }

  /** Draws one step through a mask: weight says how strong it is (at a share of the width, or of the circle around the pointer) */
  function layer(k: number, weight: (u: number) => number, circle?: { x: number; y: number; r: number }) {
    const stops = Array.from({ length: 19 }, (_, i) => weight(i / 18));
    if (Math.max(...stops) < 0.01) return;
    s.setTransform(dpr, 0, 0, dpr, 0, 0);
    s.globalCompositeOperation = "source-over";
    s.clearRect(0, 0, w, h);
    if (k >= N) s.drawImage(ink, 0, 0, w, h);
    else {
      const l = levels[k];
      s.imageSmoothingEnabled = false;
      s.drawImage(l.image, 0, 0, l.cols * l.cell, l.rows * l.cell);
      const gap = Math.min(1.4, l.cell * 0.09);
      for (let i = 1; i < l.cols && l.cell > 4; i++) s.clearRect(i * l.cell - gap / 2, 0, gap, h);
      for (let j = 1; j < l.rows && l.cell > 4; j++) s.clearRect(0, j * l.cell - gap / 2, w, gap);
    }
    const g = circle ? s.createRadialGradient(circle.x, circle.y, 0, circle.x, circle.y, circle.r) : s.createLinearGradient(0, 0, w, 0);
    stops.forEach((a, i) => g.addColorStop(i / 18, `rgba(0,0,0,${a.toFixed(3)})`));
    s.globalCompositeOperation = "destination-in";
    s.fillStyle = g;
    s.fillRect(0, 0, w, h);
    x.drawImage(sheet, 0, 0, w, h);
  }
  /** f = which step (with fractions) is seen. Step k comes in between k - 1 and k and leaves between k and k + 1. */
  const share = (f: number, k: number) => soft(f - k + 1) * (k >= N ? 1 : 1 - soft(f - k));

  function paint(now: number) {
    frame = requestAnimationFrame(paint);
    if (!w || !levels.length || (!calm && now < start)) return;
    const p = calm ? 99 : (now - start) / EACH;
    const over = p > N + LAG;
    near += ((over && mouse ? 1 : 0) - near) * 0.1;
    if (mouse) at = { x: at.x + (mouse.x - at.x) * 0.35, y: at.y + (mouse.y - at.y) * 0.35 };
    if (over && near < 0.004 && still) return;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    if (!over) {
      for (let k = 0; k <= N; k++) layer(k, (u) => share(p - u * LAG, k));
      const now = STEPS[Math.max(0, Math.min(N - 1, Math.round(p - LAG / 2)))];
      label.textContent = p > N + LAG - 1.4 ? "30 cm, WorldView" : `${now.label}, ${now.who}`;
      label.style.opacity = `${Math.min(1, (N + LAG - p) * 1.2)}`;
    } else {
      const r = 60 + Math.min(210, h * 0.55);
      const c = { ...at, r };
      if (near > 0.004) for (let k = 3; k < N; k++) layer(k, (u) => (u >= 1 ? 0 : share(N - (N - 3.6) * near * (1 - soft(u)), k)), c);
      layer(N, (u) => (near > 0.004 ? (u >= 1 ? 1 : share(N - (N - 3.6) * near * (1 - soft(u)), N)) : 1), near > 0.004 ? c : undefined);
      label.style.opacity = "0";
      still = near < 0.004;
    }
    if (calm && still) cancelAnimationFrame(frame);
  }
  const move = (e: PointerEvent) => {
    if (calm) return;
    const r = canvas.getBoundingClientRect();
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    const inside = p.x > -40 && p.y > -40 && p.x < w + 40 && p.y < h + 40;
    if (inside && !mouse && near < 0.05) at = p;
    mouse = inside ? p : null;
  };
  // A click plays it again
  const again = () => {
    if (!calm && performance.now() - start > EACH * (N + LAG)) start = performance.now();
  };
  const size = new ResizeObserver(() => {
    measure();
    if (calm) paint(0);
  });
  void document.fonts.load("600 100px Barlow").finally(() => {
    start = performance.now() + 250;
    measure();
    size.observe(canvas);
    frame = requestAnimationFrame(paint);
  });
  canvas.addEventListener("click", again);
  addEventListener("pointermove", move, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    canvas.removeEventListener("click", again);
    removeEventListener("pointermove", move);
  };
}
