// Fresh satellite orbits for the start page of the 3D world. GitHub runs this once a week (.github/workflows/orbits.yml).
// By hand: node world/scripts/orbits.mjs
//
// The data comes from CelesTrak (celestrak.org): one small request per satellite, with a pause in between.
// If one satellite can't be loaded, its old orbit stays. If most of them fail, nothing is written and the job turns red.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const FILE = new URL("../data/satellites.json", import.meta.url);
const SOURCE = process.env.ORBITS_URL ?? "https://celestrak.org/NORAD/elements/gp.php";
const PAUSE = Number(process.env.ORBITS_PAUSE ?? 3000); // milliseconds
const DAY = 86_400_000;

// Catalogue numbers. To add a satellite, add its number here.
const SATELLITES = [
  39634, 62261, 66315, // Sentinel-1A, 1C, 1D
  40697, 42063, 60989, // Sentinel-2A, 2B, 2C
  41335, 43437, 42969, // Sentinel-3A, 3B, 5P
  39084, 49260, // Landsat 8, 9
  25544, 48274, // ISS, Tiangong
  52159, 27424, 43613, 54754, 31698, 63772, // EnMAP, Aqua, ICESat-2, SWOT, TerraSAR-X, Biomass
  38771, 43689, // MetOp-B, C
];
const NUMBERS = ["MEAN_MOTION", "ECCENTRICITY", "INCLINATION", "RA_OF_ASC_NODE", "ARG_OF_PERICENTER", "MEAN_ANOMALY", "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT"];

const age = (o) => (Date.now() - Date.parse(`${o.EPOCH}Z`)) / DAY;

/** Is this really the orbit of this satellite, and a sensible one? */
function check(o, id) {
  if (Number(o?.NORAD_CAT_ID) !== id) throw new Error("another satellite came back");
  for (const n of NUMBERS) if (typeof o[n] !== "number" || !Number.isFinite(o[n])) throw new Error(`${n} is not a number`);
  if (o.MEAN_MOTION < 10 || o.MEAN_MOTION > 17 || o.ECCENTRICITY < 0 || o.ECCENTRICITY > 0.1) throw new Error("not a low orbit");
  if (!(age(o) > -3 && age(o) < 30)) throw new Error(`measured on ${o.EPOCH}, too far from today`);
  return o;
}

async function load(id) {
  const res = await fetch(`${SOURCE}?CATNR=${id}&FORMAT=JSON`, { headers: { "User-Agent": "devam29.github.io weekly orbit update" }, signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  if (!res.ok || !text.trimStart().startsWith("[")) throw new Error(`answer ${res.status}: ${text.trim().slice(0, 80)}`);
  return check(JSON.parse(text)[0], id);
}

const old = new Map(JSON.parse(await readFile(FILE, "utf8")).map((o) => [Number(o.NORAD_CAT_ID), o]));
const list = [];
let loaded = 0;
for (const id of SATELLITES) {
  if (id !== SATELLITES[0]) await wait(PAUSE);
  const before = old.get(id);
  try {
    const now = await load(id);
    loaded++;
    list.push(before && age(before) < age(now) ? before : now); // never go back in time
  } catch (e) {
    console.log(`${before?.OBJECT_NAME ?? id}: ${e.message}`);
    // An orbit older than a month would show a wrong place: better one satellite less
    if (before && age(before) < 30) list.push(before);
  }
}
console.log(`${loaded} of ${SATELLITES.length} orbits loaded.`);
if (loaded < SATELLITES.length / 2) {
  console.error("Too few. The file stays as it was.");
  process.exit(1);
}
await writeFile(FILE, JSON.stringify(list));
console.log(`Oldest orbit in the file: ${Math.max(...list.map(age)).toFixed(1)} days.`);
