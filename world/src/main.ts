import { lastStop, partStart, snapTo, yearsOf, placeYears, type AreaId } from "@/lib/climb";
import { drawName } from "@/name";
import { AREAS, SPOTS } from "@/places";
import { Sky, type Pass, type Place } from "@/sky";

declare const DEBUG: boolean; // only true in a test build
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
let pass: Pass | null = null;
const two = (n: number) => String(n).padStart(2, "0");
/** The countdown to the next satellite over this place */
function tick() {
  const box = $("next");
  box.hidden = !pass || !sky;
  if (!pass || !sky) return;
  const s = Math.round((pass.at - Date.now()) / 1000);
  $("place").textContent = sky.place.name;
  $("sat").textContent = pass.name;
  $("does").textContent = pass.does;
  const h = Math.floor(s / 3600);
  document.querySelector(".pass small")!.toggleAttribute("hidden", s <= 0);
  $("in").textContent = s <= 0 ? "now" : h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
try {
  sky = new Sky($<HTMLCanvasElement>("sky"), $("sky-names"), calm);
  sky.onPass = (p) => {
    pass = p;
    tick();
  };
  void sky.load().then(() => document.body.classList.add("sky-ready"), () => {});
} catch {
  $("start").classList.add("flat");
}
const clock = window.setInterval(tick, 1000);

// The place: from the browser if it may, otherwise from its clock; or typed, or clicked on the Earth
type City = [name: string, country: string, lat: number, lon: number, zone?: string];
let cities: Promise<City[]> | null = null;
const getCities = () => (cities ??= fetch("data/cities.json").then((r) => r.json() as Promise<City[]>).catch(() => []));
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const km = (a: { lat: number; lon: number }, c: City) => Math.hypot(a.lat - c[2], ((a.lon - c[3] + 540) % 360 - 180) * Math.cos((a.lat * Math.PI) / 180)) * 111;
const say = (t: string) => ($("place-note").textContent = t);
function goTo(p: Place, note = "") {
  sky?.goTo(p);
  $<HTMLFormElement>("where").hidden = true;
  $("here").hidden = false;
  say(note);
}
/** The name of the nearest city, or the coordinates */
async function nameOf(lat: number, lon: number, within: number): Promise<string> {
  const near = (await getCities()).map((c) => [km({ lat, lon }, c), c[0]] as const).sort((a, b) => a[0] - b[0])[0];
  return near && near[0] < within ? near[1] : `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? "W" : "E"}`;
}
async function askPlace() {
  const f = $<HTMLFormElement>("where");
  f.hidden = false;
  $("here").hidden = true;
  $<HTMLInputElement>("city").focus();
  const list = $("cities");
  if (!list.childElementCount) for (const c of (await getCities()).slice(0, 700)) list.append(Object.assign(document.createElement("option"), { value: c[0] }));
}
$("place").onclick = () => void askPlace();
$("here").onclick = () => {
  say("One moment.");
  // No answer from the browser (not allowed, or blocked in a preview): the clock still says roughly where you are
  const guess = async () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const c = (await getCities()).find((x) => x[4] === zone);
    if (c) goTo({ name: c[0], lat: c[2], lon: c[3] }, `${c[0]} is my guess from your time zone. Your browser did not share the exact place.`);
    else say("Your browser did not share your place.");
    void askPlace();
  };
  let answered = false;
  const once = (f: () => void) => () => {
    if (!answered) f();
    answered = true;
  };
  window.setTimeout(once(() => void guess()), 9000);
  if (!navigator.geolocation) return once(() => void guess())();
  navigator.geolocation.getCurrentPosition(
    (p) => once(() => void nameOf(p.coords.latitude, p.coords.longitude, 40).then((name) => goTo({ name, lat: p.coords.latitude, lon: p.coords.longitude })))(),
    once(() => void guess()),
    { maximumAge: 600_000, timeout: 8000 },
  );
};
$<HTMLFormElement>("where").onsubmit = async (e) => {
  e.preventDefault();
  const q = plain($<HTMLInputElement>("city").value);
  if (!q) return;
  const all = await getCities();
  const c = all.find((x) => plain(x[0]) === q) ?? all.find((x) => plain(x[0]).startsWith(q)) ?? all.find((x) => plain(x[0]).includes(q));
  if (c) goTo({ name: c[0], lat: c[2], lon: c[3] });
  else say("I don't know that city. Try a bigger one nearby, or click on the Earth.");
};
$("sky").onclick = async (e) => {
  const r = $("sky").getBoundingClientRect();
  const p = sky?.placeAt(e.clientX - r.left, e.clientY - r.top);
  if (p) goTo({ ...p, name: await nameOf(p.lat, p.lon, 160) });
};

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
      w.onYear = (y) => {
        $("story-year").textContent = `${y}`;
        for (const b of $("years").children) b.setAttribute("aria-current", String(b.textContent === `${y}`));
      };
      w.onWalk = (d) => {
        if (!w.still) slider.value = `${d}`;
      };
      await w.load();
      world = w;
      timeline(w);
      if (DEBUG) Object.assign(window, { w3: w });
      $("start").hidden = true;
      show();
      then?.();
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
  return landing.catch(() => {});
}
$("down").onclick = () => void land(() => (calm ? undefined : tell(true)));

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
  $("time").hidden = $("skip").hidden = !telling;
  $("story").textContent = world?.atEnd ? "Play again" : telling ? (world!.still ? "Go on" : "Pause") : current === "master" ? "Play my Master" : current === "bachelor" ? "Play my Bachelor" : "Play my journey";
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
    if (area.say) text.append(make("p", area.say));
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
    text.append(make("p", "Left to right is time. The blue path is done. The hiker with the light is me, at the foot of my thesis."), make("p", matchMedia("(pointer: coarse)").matches ? "Move with one finger, zoom with two. Tap a name." : "Drag to move, scroll to zoom to the mouse, drag with the right button to turn. Click a name.", "soft"));
  }
}

function stopped(id: string | null, end: boolean) {
  const aside = id === "aside";
  const s = aside ? { name: "Things I build", when: "In my free time", lines: ["OrbitWatch, DeutschReel and ORBIT. A look across the valley, then the thesis."] } : SPOTS.find((q) => q.id === id);
  $("title").textContent = end ? "Now the big one" : (s?.name ?? "");
  $("when").textContent = end ? "My Master's thesis, until May 2027" : (s?.when ?? "");
  $("text").replaceChildren(make("p", end ? "The first steps are done. Behind this summit, above the clouds: a job in Switzerland." : (s?.lines[0] ?? "")));
  if (!end) return;
  $("story").textContent = "Play again";
  const button = (t: string, f: () => void, look = "") => {
    const b = make("button", t, look);
    b.type = "button";
    b.onclick = f;
    return b;
  };
  $("more").replaceChildren(button("Open the thesis", () => pick("spot:thesis"), "go"), button("Look around", () => pick("")));
}
/** at once = the clouds open right on the hug. from = how far along the way it begins. still = he waits there (the hand is on the slider) */
function tell(atOnce = false, from = 0, still = false) {
  if (!world) return;
  const w = world;
  current = "";
  w.still = still;
  w.story(from, atOnce);
  show();
  $("more").replaceChildren();
  const at = lastStop(w.stops(), from);
  if (at) return stopped(at.id, !at.id);
  const home = SPOTS.find((q) => q.id === "home")!;
  $("title").textContent = home.name;
  $("when").textContent = home.when;
  $("text").replaceChildren(make("p", home.lines[0]));
}
$("story").onclick = () => {
  if (!world) return;
  if (!world.telling || world.atEnd) return tell(false, world.telling ? 0 : partStart(world.way, (current || null) as AreaId | null));
  world.still = !world.still;
  $("story").textContent = world.still ? "Go on" : "Pause";
};
$("skip").onclick = () => pick("");

/** The bar under the story, like under a video: pull it, or press a year, and the story goes on from there */
const slider = $<HTMLInputElement>("slider");
function timeline(w: World) {
  const whole = w.stops().at(-1)!.d;
  slider.max = `${whole}`;
  const all = yearsOf(w.way);
  const names = all.map((y) => {
    const b = make("button", `${y.year}`);
    b.type = "button";
    b.title = `Play from ${y.year}`;
    b.onclick = () => tell(false, y.d);
    $("years").append(b);
    return b;
  });
  // They never stand on top of each other, however narrow the bar is
  new ResizeObserver(() => {
    const need = parseFloat(getComputedStyle(names[0]).fontSize) * 2.8;
    placeYears(all.map((y) => y.d / whole), $("years").clientWidth, need).forEach((x, i) => {
      names[i].hidden = x === null;
      names[i].style.left = `${x ?? 0}px`;
    });
  }).observe($("years"));
  slider.oninput = () => {
    const d = snapTo(w.stops(), +slider.value);
    tell(false, d, true);
  };
  slider.onchange = () => {
    w.still = false;
    if (!w.atEnd) $("story").textContent = "Pause";
  };
}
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

// ---------- the short version ----------

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-open]")) b.onclick = () => $<HTMLDialogElement>(b.dataset.open!).showModal();
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => (e.target === d || (e.target as HTMLElement).closest("[data-close]")) && d.close());

// A link like world/#thesis opens that summit
const wanted = location.hash.slice(1);
if (wanted === "short") $<HTMLDialogElement>("short").showModal();
else if (wanted && (SPOTS.some((s) => s.id === wanted) || AREAS.some((a) => a.id === wanted))) void land(() => pick(AREAS.some((a) => a.id === wanted) ? wanted : `spot:${wanted}`));
