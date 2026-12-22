import { ENTRIES, answer } from "@/ask";
import type { AreaId } from "@/lib/climb";
import { drawName } from "@/name";
import { AREAS, SPOTS } from "@/places";
import { Sky } from "@/sky";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = "") => {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = className;
  return e;
};

// ---------- the start: the Earth, now ----------

let sky: Sky | null = null;
const stopName = drawName($<HTMLCanvasElement>("name"), innerWidth < 700 ? ["Dev", "Shree", "Saini"] : ["Dev Shree", "Saini"], $("cell"), calm);
function tellSky() {
  if (!sky) return;
  const { here, next } = sky.above();
  const names = here.slice(0, 4).map((h) => h.name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  $("above").textContent = here.length ? `Above ${sky.place.name} right now: ${list}.` : next ? `Next over ${sky.place.name}: ${next.name}, in ${next.minutes} minutes.` : "";
  $("above-note").textContent = sky.age > 14 ? "Positions are approximate." : "";
}
try {
  sky = new Sky($<HTMLCanvasElement>("sky"), $("sky-names"), calm);
  void sky.load().then(() => {
    document.body.classList.add("sky-ready");
    tellSky();
  }, () => {});
} catch {
  $("start").classList.add("flat");
}
const clock = window.setInterval(tellSky, 20_000);
$("here").onclick = () =>
  navigator.geolocation?.getCurrentPosition(
    (p) => {
      if (!sky) return;
      sky.place = { lat: p.coords.latitude, lon: p.coords.longitude, name: "you" };
      $("here").hidden = true;
      tellSky();
    },
    () => ($("above-note").textContent = "I did not get your place, so I stay with Zurich."),
    { maximumAge: 600_000, timeout: 8000 },
  );

// ---------- down into the world ----------

type World = import("@/world").World;
let world: World | null = null;
let landing: Promise<void> | null = null;
const status = (t: string) => ($("clouds-say").textContent = t);

function land(then?: () => void): Promise<void> {
  if (world) {
    then?.();
    return Promise.resolve();
  }
  landing ??= (async () => {
    document.body.classList.add("falling");
    const code = import("@/world"); // loads while the picture falls
    await (sky ? sky.dive() : Promise.resolve());
    $("clouds").classList.add("on");
    status("Through the clouds");
    clearInterval(clock);
    stopName();
    try {
      const { World } = await code;
      sky?.dispose();
      sky = null;
      $("world").hidden = false;
      await new Promise((r) => setTimeout(r, calm ? 0 : 450));
      const w = new World($<HTMLCanvasElement>("land"), $("room"), $("names"), calm);
      w.onPick = pick;
      w.onStop = stopped;
      w.onYear = (y) => ($("story-year").textContent = `${y}`);
      await w.load();
      world = w;
      $("start").hidden = true;
      show();
      requestAnimationFrame(() => requestAnimationFrame(() => $("clouds").classList.remove("on")));
      document.body.classList.add("landed");
      $("title").focus({ preventScroll: true });
    } catch (e) {
      console.error(e);
      status("The 3D world can't start in this browser.");
      const a = make("a", "Go to the normal page", "go");
      a.setAttribute("href", "../index.html");
      $("clouds").append(a);
      throw e;
    }
  })();
  return landing.then(then, () => {});
}
$("down").onclick = () => void land();

// ---------- the panel ----------

const areaButtons = new Map<string, HTMLButtonElement>();
for (const a of [{ id: "", name: "Everything" }, ...AREAS]) {
  const b = make("button", a.name);
  b.type = "button";
  b.onclick = () => pick(a.id);
  areaButtons.set(a.id, b);
  $("areas").append(b);
}

let current = "";
function pick(id: string) {
  current = id;
  world?.go(id.startsWith("spot:") ? spotGoal(id) : { area: (id || null) as AreaId | null, spot: null });
  show();
  history.replaceState(null, "", id ? `#${id.replace("spot:", "")}` : location.pathname + location.search);
}
const spotOf = (id: string) => SPOTS.find((s) => `spot:${s.id}` === id) ?? null;
const spotGoal = (id: string) => {
  const spot = spotOf(id);
  return { area: spot?.area ?? null, spot };
};

function show() {
  const [title, when, text, more] = [$("title"), $("when"), $("text"), $("more")];
  const spot = spotOf(current);
  const area = AREAS.find((a) => a.id === (spot?.area ?? current));
  const telling = !!world?.telling;
  document.body.classList.toggle("telling", telling);
  document.body.classList.toggle("flying", !!world?.flying);
  $("story-year").hidden = !telling;
  for (const [id, b] of areaButtons) b.setAttribute("aria-pressed", String(!telling && !world?.flying && id === (area?.id ?? "")));
  $("story").textContent = telling ? "Stop" : "Play my story";
  $("fly").setAttribute("aria-pressed", String(!!world?.flying));
  more.replaceChildren();
  text.replaceChildren();
  const back = $("back");
  back.hidden = !spot || telling;
  if (telling) return;
  if (world?.flying) {
    title.textContent = "You are flying";
    when.textContent = "";
    text.append(make("p", "W A S D or the arrows move you, dragging turns your head. E is up, Q is down, Shift is fast. Click a name to land there."));
    return;
  }
  if (spot) {
    title.textContent = spot.name;
    when.textContent = spot.when;
    back.textContent = area!.name;
    back.onclick = () => pick(area!.id);
    spot.lines.forEach((l) => text.append(make("p", l)));
    if (spot.play) {
      const b = make("button", spot.play === "avalanche" ? "Let an avalanche go" : `Take ${spot.play} apart`, "go");
      b.type = "button";
      b.onclick = () => void play(spot.play!);
      more.append(b);
    }
    for (const l of spot.links) {
      const a = make("a", l.text);
      a.href = l.url;
      if (/^https/.test(l.url)) [a.target, a.rel] = ["_blank", "noopener"];
      more.append(a);
    }
  } else if (area) {
    title.textContent = area.name;
    when.textContent = area.when;
    text.append(make("p", area.say));
    const ul = make("ul");
    for (const s of SPOTS.filter((q) => q.area === area.id)) {
      const li = make("li");
      const b = make("button", s.name);
      b.type = "button";
      b.onclick = () => pick(`spot:${s.id}`);
      li.append(b);
      ul.append(li);
    }
    more.append(ul);
  } else {
    title.textContent = "My way so far";
    when.textContent = "";
    text.append(make("p", "Left to right is time. The blue path is walked, over every summit I have reached. The hiker with the light is me, where the thesis begins."), make("p", matchMedia("(pointer: coarse)").matches ? "Move with one finger, zoom with two. Tap a name." : "Drag to move, scroll to zoom to the mouse, drag with the right button to turn. Click a name.", "soft"));
  }
}

function stopped(id: string | null, end: boolean) {
  const s = SPOTS.find((q) => q.id === id);
  $("title").textContent = end ? "Today" : (s?.name ?? "VIT Vellore");
  $("when").textContent = end ? "Where the thesis begins" : (s?.when ?? "");
  $("text").replaceChildren(make("p", end ? "Behind me: every summit so far. In front of me: the thesis, and then a job in Switzerland." : (s?.lines[0] ?? "")));
  if (end) window.setTimeout(() => world?.telling && pick(""), 5000);
}
$("story").onclick = () => {
  if (!world) return;
  if (world.telling) return pick("");
  current = "";
  world.story();
  show();
  $("title").textContent = "VIT Vellore";
  $("when").textContent = "Where it starts";
  $("text").replaceChildren(make("p", "Civil engineering, 2019. The first path goes up from here."));
};
$("fly").onclick = () => {
  if (!world) return;
  world.fly(!world.flying);
  if (world.flying) current = "";
  show();
};
const typing = (e: Event) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]") || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (world?.key(e.key, true)) e.preventDefault();
});
addEventListener("keyup", (e) => void world?.key(e.key, false));

// ---------- something to try ----------

let closePlay: (() => void) | null = null;
async function play(what: "avalanche" | "Sentinel-1" | "Sentinel-2") {
  const d = $<HTMLDialogElement>("play");
  d.showModal();
  world?.pause();
  const { openPlay } = await import("@/play");
  if (d.open) closePlay = await openPlay(what, calm);
}
$<HTMLDialogElement>("play").addEventListener("close", () => {
  closePlay?.();
  closePlay = null;
  world?.start();
});

// ---------- ask, and the short version ----------

function say(who: "you" | "dev", text: string, more?: HTMLElement[]) {
  const p = make("div", "", who);
  p.append(make("p", text), ...(more ?? []));
  $("ask-log").append(p);
  p.scrollIntoView({ block: "end", behavior: calm ? "auto" : "smooth" });
}
function ask(question: string) {
  const q = question.trim().slice(0, 200);
  if (!q) return;
  say("you", q);
  const a = answer(q);
  if (!a) return say("dev", "I have no answer prepared for that. Write to me and I will tell you.", [Object.assign(make("a", "Write to me"), { href: "mailto:devamss29@gmail.com" })]);
  const more: HTMLElement[] = [];
  if (a.go) {
    const b = make("button", AREAS.some((x) => x.id === a.go) ? "Take me there" : "Show me the summit");
    b.type = "button";
    b.onclick = () => {
      $<HTMLDialogElement>("ask").close();
      const id = AREAS.some((x) => x.id === a.go) ? a.go! : `spot:${a.go}`;
      void land(() => pick(id));
    };
    more.push(b);
  }
  if (a.link) more.push(Object.assign(make("a", a.link.text), { href: a.link.url }));
  say("dev", a.text, more);
}
for (const e of [ENTRIES[1], ENTRIES[2], ENTRIES[3], ENTRIES[13]]) {
  const b = make("button", e.ask);
  b.type = "button";
  b.onclick = () => ask(e.ask);
  $("ask-ideas").append(b);
}
$<HTMLFormElement>("ask-form").onsubmit = (e) => {
  e.preventDefault();
  const i = $<HTMLInputElement>("ask-text");
  ask(i.value);
  i.value = "";
};
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-open]")) b.onclick = () => $<HTMLDialogElement>(b.dataset.open!).showModal();
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => (e.target === d || (e.target as HTMLElement).closest("[data-close]")) && d.close());

// A link like world/#thesis opens that summit
const wanted = location.hash.slice(1);
if (wanted === "short") $<HTMLDialogElement>("short").showModal();
else if (wanted && (SPOTS.some((s) => s.id === wanted) || AREAS.some((a) => a.id === wanted))) void land(() => pick(AREAS.some((a) => a.id === wanted) ? wanted : `spot:${wanted}`));
