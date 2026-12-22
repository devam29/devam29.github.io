// Something to try on a summit: an avalanche on real Davos terrain, or a satellite that can be pulled apart. The table comes from ORBIT.
import { findReleases, loadDavos, type Land } from "@/components/table/land";
import { TableScene } from "@/components/table/TableScene";
import { arrange, type Wish } from "@/components/mind/world/labels";
import { kmh, metres, type Snow } from "@/lib/table";
import { THINGS } from "@/lib/thing";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let davos: Promise<Land> | null = null;

export async function openPlay(what: "avalanche" | "Sentinel-1" | "Sentinel-2", calm: boolean): Promise<() => void> {
  const [canvas, room, names] = [$<HTMLCanvasElement>("play-canvas"), $("play-room"), $("play-names")];
  const t = new TableScene(canvas);
  let gone = false;
  const spans = Array.from({ length: 12 }, () => names.appendChild(document.createElement("span")));
  const fit = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const r = room.getBoundingClientRect();
    if (w && h) t.resize(w, h, r.left + r.width / 2 - w / 2, (r.top + r.height / 2 - h / 2) * 0.7, Math.max(1, 1.42 / (r.width / r.height)));
  };
  fit();
  const size = new ResizeObserver(fit);
  size.observe(canvas);
  size.observe(room);
  t.onQuality = fit;

  const say = (s: string) => ($("play-say").textContent = s);
  const go = $<HTMLButtonElement>("play-go");
  const list = $("play-parts");
  const snowBox = $("play-snow");
  const result = $("play-result");
  list.replaceChildren();
  result.textContent = "";
  let act = () => {};
  let point = (_x: number, _y: number) => {};
  let ended = () => {};
  go.onclick = () => act();

  if (what === "avalanche") {
    $("play-title").textContent = "Davos, real heights";
    $("play-note").textContent = "A simple teaching model with friction after Voellmy, not my thesis model. Never use it for decisions in the snow. Terrain: Mapzen Terrain Tiles on AWS.";
    snowBox.hidden = false;
    list.hidden = true;
    say("One moment.");
    go.disabled = true;
    t.setBusy(true);
    let snow: Snow = "dry";
    const range = $<HTMLInputElement>("play-cm");
    const cm = () => Number(range.value);
    const show = () => ($("play-cm-out").textContent = `${cm()} cm`);
    range.oninput = show;
    show();
    for (const b of snowBox.querySelectorAll<HTMLButtonElement>("[data-snow]"))
      b.onclick = () => {
        snow = b.dataset.snow as Snow;
        snowBox.querySelectorAll("[data-snow]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      };
    void (davos ??= loadDavos())
      .then((land) => {
        if (gone) return;
        t.setBusy(false);
        t.setLand(land);
        const areas = findReleases(land);
        t.setReleases(areas.id, areas.edge);
        let pick = -1;
        const choose = (i: number) => {
          pick = i;
          t.setAreas(1, i);
          t.clearRun();
          t.lookAt(areas.areas[i]);
          const a = areas.areas[i];
          say(`This slope has ${a.hectares.toFixed(0)} hectares and lies at ${Math.round(a.heightM / 10) * 10} metres.`);
          go.textContent = "Let it go";
          go.className = "go hot";
        };
        say(`Snow can break loose where it is steep enough, but not too steep. Here that is true for ${areas.areas.length} areas.`);
        go.textContent = "Choose a slope";
        go.className = "go";
        go.disabled = false;
        window.setTimeout(() => !gone && pick < 0 && t.setAreas(1, -1), calm ? 0 : 1500);
        act = () => {
          if (pick < 0) return choose(t.best());
          t.release(areas.areas[pick], cm(), snow);
          t.setAreas(0.25, pick);
          say(snow === "dry" ? "Dry powder. It flies." : "Wet snow. Slower, but heavy.");
          go.textContent = "Four times faster than real";
          go.disabled = true;
          snowBox.inert = true;
        };
        ended = () => {
          const r = t.run!;
          t.setAreas(0.6, pick);
          say(`It came to rest after ${Math.round(r.time)} seconds.`);
          const before = result.dataset.last ? `\nBefore: ${result.dataset.last}` : "";
          const line = `${cm()} cm ${snow}: ${kmh(r.topSpeed)}, ${metres(r.reachM)} far, ${metres(r.dropM)} down`;
          result.textContent = line + before;
          result.dataset.last = line;
          go.textContent = "Let it go again";
          go.disabled = false;
          snowBox.inert = false;
        };
        point = (x, y) => {
          const h = t.hit(x, y);
          const i = h && !t.run?.running ? t.areaAt(h) : -1;
          if (i >= 0) choose(i);
        };
      })
      .catch(() => say("The terrain could not be loaded. Please try again later."));
  } else {
    const thing = THINGS.find((x) => x.name === what)!;
    $("play-title").textContent = thing.name;
    $("play-note").textContent = "Simplified. The main parts are where they really are.";
    snowBox.hidden = true;
    list.hidden = false;
    say(what === "Sentinel-1" ? "The radar satellite I used to find floods under monsoon clouds." : "The satellite whose 13 bands I translate for BioScale.");
    t.setThing(thing);
    go.disabled = false;
    go.className = "go";
    go.textContent = "Pull it apart";
    act = () => {
      const apart = t.pulled < 0.5;
      t.pull(apart ? 1 : 0);
      go.textContent = apart ? "Put it together" : "Pull it apart";
    };
    const pickPart = (i: number) => {
      t.lit = i;
      [...list.children].forEach((li, k) => {
        li.classList.toggle("on", k === i);
        li.querySelector("p")!.hidden = k !== i;
      });
    };
    thing.parts.forEach((p, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = p.name;
      b.onclick = () => pickPart(i);
      const info = document.createElement("p");
      info.textContent = p.info;
      info.hidden = true;
      li.append(b, info);
      list.append(li);
    });
    point = (x, y) => {
      const i = t.partAt(x, y);
      if (i >= 0) pickPart(i);
    };
  }

  let [frame, last] = [0, performance.now()];
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (t.draw(now / 1000, dt, calm)) ended();
    else if (t.run?.running) result.textContent = `${kmh(t.run.speed)} now, ${metres(t.run.reachM)} far`;
    const r = room.getBoundingClientRect();
    const found = t.labels().slice(0, spans.length);
    const wishes: Wish[] = found.map((l, i) => {
      if (spans[i].textContent !== l.text) spans[i].textContent = l.text;
      return { key: `${i}`, x: l.x, y: l.y, w: spans[i].offsetWidth, h: spans[i].offsetHeight, weight: 20 - i };
    });
    const spots = arrange(wishes.filter((q) => q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom), { x: r.left, y: r.top, w: r.width, h: r.height }, []);
    spans.forEach((e, i) => {
      const p = spots.get(`${i}`);
      e.style.opacity = p ? "1" : "0";
      if (p) e.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`;
    });
  };
  frame = requestAnimationFrame(loop);
  const stopHands = hands(room, { drag: (dx, dy) => t.turn(dx * 0.006, dy * 0.004), zoom: (f) => t.zoom(f), click: (x, y) => point(x, y) });

  return () => {
    gone = true;
    cancelAnimationFrame(frame);
    size.disconnect();
    stopHands();
    snowBox.inert = false;
    delete result.dataset.last;
    names.replaceChildren();
    t.dispose();
  };
}

/** Mouse and touch on an element: drag, wheel or two fingers, click */
export function hands(el: HTMLElement, on: { drag: (dx: number, dy: number, turn: boolean) => void; zoom: (f: number, x: number, y: number) => void; click: (x: number, y: number) => void; twice?: (x: number, y: number) => void; hold?: (down: boolean) => void; twist?: (a: number) => void }) {
  const fingers = new Map<number, { x: number; y: number }>();
  const spin = new Set<number>();
  let [pinch, moved, angle] = [0, 0, 0];
  const stop = new AbortController();
  const o = { signal: stop.signal };
  el.addEventListener("pointerdown", (e) => {
    if (e.target !== el) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.button === 2 || e.ctrlKey || e.shiftKey) spin.add(e.pointerId);
    el.setPointerCapture(e.pointerId);
    if (fingers.size === 1) moved = 0;
    pinch = 0;
    on.hold?.(true);
  }, o);
  el.addEventListener("pointermove", (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      const [d, w] = [Math.hypot(a.x - b.x, a.y - b.y), Math.atan2(b.y - a.y, b.x - a.x)];
      if (pinch) {
        on.zoom(pinch / d, (a.x + b.x) / 2, (a.y + b.y) / 2);
        on.twist?.(Math.atan2(Math.sin(w - angle), Math.cos(w - angle)));
      }
      [pinch, angle] = [d, w];
    } else on.drag(dx, dy, spin.has(e.pointerId));
  }, o);
  const up = (e: PointerEvent) => {
    const click = fingers.delete(e.pointerId) && moved < 7 && e.type === "pointerup" && !spin.has(e.pointerId);
    spin.delete(e.pointerId);
    pinch = 0;
    if (!fingers.size) on.hold?.(false);
    if (click) on.click(e.clientX, e.clientY);
  };
  el.addEventListener("pointerup", up, o);
  el.addEventListener("pointercancel", up, o);
  el.addEventListener("contextmenu", (e) => e.preventDefault(), o);
  el.addEventListener("dblclick", (e) => e.target === el && on.twice?.(e.clientX, e.clientY), o);
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    on.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), e.clientX, e.clientY);
  }, { ...o, passive: false });
  return () => stop.abort();
}
