// The name as a satellite would see it: big pixels first, then 60, 20 and 10 metres. Near the pointer the picture gets coarse again.
const STEPS = [
  { cell: 34, label: "60 m" },
  { cell: 16, label: "20 m" },
  { cell: 8, label: "10 m" },
];
const EACH = 850; // ms per resolution

export function drawName(canvas: HTMLCanvasElement, text: string[], label: HTMLElement, calm: boolean): () => void {
  const x = canvas.getContext("2d")!;
  const ink = document.createElement("canvas");
  const n = ink.getContext("2d", { willReadFrequently: true })!;
  let [w, h, dpr, frame, start] = [0, 0, 1, 0, 0];
  let grids: { cell: number; cols: number; rows: number; v: Float32Array }[] = [];
  let mouse: { x: number; y: number } | null = null;
  let near = 0;

  function measure() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    canvas.width = ink.width = Math.round(w * dpr);
    canvas.height = ink.height = Math.round(h * dpr);
    const size = Math.min((h / text.length) * 1.02, 400);
    n.setTransform(dpr, 0, 0, dpr, 0, 0);
    n.fillStyle = "#fff";
    n.textBaseline = "alphabetic";
    let px = size;
    n.font = `600 ${px}px Barlow`;
    const widest = Math.max(...text.map((t) => n.measureText(t).width));
    px = Math.min(px, (px * w) / widest);
    n.font = `600 ${px}px Barlow`;
    text.forEach((t, i) => n.fillText(t, 0, px * (0.8 + i * 0.92)));
    const data = n.getImageData(0, 0, ink.width, ink.height).data;
    const scale = Math.max(0.42, Math.min(1, px / 190));
    grids = STEPS.map(({ cell }) => {
      const c = cell * scale;
      const [cols, rows] = [Math.ceil(w / c), Math.ceil(h / c)];
      const v = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          let [sum, k] = [0, 0];
          for (let b = 0; b < 5; b++)
            for (let a = 0; a < 5; a++) {
              const [sx, sy] = [Math.floor((i + (a + 0.5) / 5) * c * dpr), Math.floor((j + (b + 0.5) / 5) * c * dpr)];
              if (sx < ink.width && sy < ink.height) sum += data[(sy * ink.width + sx) * 4 + 3];
              k++;
            }
          v[j * cols + i] = sum / k / 255;
        }
      return { cell: c, cols, rows, v };
    });
  }

  // Colours like a false-colour image: dark water blue to bright snow
  const shade = (v: number) => `rgba(${Math.round(120 + 135 * v)},${Math.round(190 + 60 * v)},${Math.round(235 + 20 * v)},${(0.12 + 0.88 * v).toFixed(3)})`;
  function cells(g: (typeof grids)[number], inside: (cx: number, cy: number) => number) {
    const s = g.cell;
    for (let j = 0; j < g.rows; j++)
      for (let i = 0; i < g.cols; i++) {
        const v = g.v[j * g.cols + i];
        if (v < 0.06) continue;
        const a = inside((i + 0.5) * s, (j + 0.5) * s);
        if (a <= 0) continue;
        x.globalAlpha = a;
        x.fillStyle = shade(v);
        x.fillRect(i * s, j * s, s - 0.8, s - 0.8);
      }
    x.globalAlpha = 1;
  }

  function paint(now: number) {
    if (!w || !grids.length || (!calm && now < start)) {
      frame = requestAnimationFrame(paint);
      return;
    }
    const t = calm ? STEPS.length : (now - start) / EACH;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    const step = Math.min(STEPS.length - 1, Math.floor(t));
    if (t < STEPS.length) {
      // a new resolution runs over the name from left to right, like a scan
      const edge = Math.min(1, (t - step) * 1.7) * (w + 60);
      if (step > 0) cells(grids[step - 1], (cx) => (cx > edge ? 1 : 0));
      cells(grids[step], (cx) => (cx <= edge ? 1 : 0));
      label.textContent = STEPS[step].label;
    } else {
      near += ((mouse ? 1 : 0) - near) * 0.12;
      const r = 130 * near;
      const m = mouse ?? { x: -999, y: -999 };
      const sharp = calm ? 1 : Math.min(1, (t - STEPS.length) * 1.4);
      cells(grids[2], (cx, cy) => (Math.hypot(cx - m.x, cy - m.y) < r ? 0 : 1 - sharp));
      cells(grids[1], (cx, cy) => (Math.hypot(cx - m.x, cy - m.y) < r ? 1 : 0));
      x.save();
      if (r > 1) {
        x.beginPath();
        x.rect(0, 0, w, h);
        x.arc(m.x, m.y, r, 0, Math.PI * 2, true);
        x.clip();
      }
      x.globalAlpha = sharp;
      x.drawImage(ink, 0, 0, w, h);
      x.restore();
      label.textContent = near > 0.4 ? "20 m" : "";
    }
    if (!calm || t < STEPS.length) frame = requestAnimationFrame(paint);
  }
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    mouse = p.x > -40 && p.y > -40 && p.x < w + 40 && p.y < h + 40 ? p : null;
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
  addEventListener("pointermove", move, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    removeEventListener("pointermove", move);
  };
}
