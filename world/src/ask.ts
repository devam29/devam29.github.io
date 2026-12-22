// "Ask": prepared answers, found by the words in the question. No AI behind it, so it can't invent anything about Dev, and nothing is sent anywhere.
export type Answer = { text: string; go?: string; link?: { text: string; url: string } };
type Entry = Answer & { ask: string; words: string };

const MAIL = { text: "Write to me", url: "mailto:devamss29@gmail.com" };
export const ENTRIES: Entry[] = [
  { ask: "What do you do?", words: "who are you what do about yourself introduce background focus work field summary", text: "I am a Geomatics Master's student at ETH Zurich. I turn satellite and terrain data into maps and predictions, mostly for natural hazards.", go: "thesis" },
  { ask: "What is your thesis about?", words: "thesis avalanche release area pra slf snow davos buhler bühler schindler segmentation polygon research now current", text: "Finding the places where an avalanche could start. A network looks at a terrain model and draws each release area as its own polygon. It is with ETH and WSL-SLF in Davos, until May 2027.", go: "thesis" },
  { ask: "When can you start?", words: "start available availability when notice begin date free hire hiring open looking job role position internship graduate full time employ", text: "From May 2027, right after the thesis. I am looking for a graduate role or an internship in Switzerland.", go: "job", link: MAIL },
  { ask: "Which tools do you use?", words: "skills tools stack python pytorch programming language software gis qgis code coding libraries technical xarray geopandas rasterio xgboost", text: "Python every day: PyTorch, XGBoost, xarray, GeoPandas, Rasterio. QGIS and ArcGIS for maps. Data from Sentinel-1 and 2, EnMAP, ERA5 and GNSS." },
  { ask: "Have you worked with radar?", words: "radar sar radars sentinel-1 sentinel1 flood floods water unet u-net isro india iirs", text: "Yes, at IIRS (ISRO) in Dehradun. I trained a U-Net on Sentinel-1 images to find floods under monsoon clouds: 92% accuracy and F1 0.70 on held-out data.", go: "isro" },
  { ask: "What did you do with GNSS?", words: "gnss gps rain rainfall precipitation water vapour vapor zenith wet delay geodesy era5 lstm forecast weather stations", text: "GNSS signals are delayed by water vapour, so a station can feel heavy rain coming. I tested LSTM and XGBoost on about 5,500 European stations and 12 years of data.", go: "gnss" },
  { ask: "What are the plant trait maps?", words: "plant plants traits vegetation biodiversity ecology planttraits map maps leaf mixture experts", text: "World maps of 37 traits, such as leaf area or wood density, made from 150 layers of satellite and climate data. You can look at them on the project page.", go: "plants" },
  { ask: "What is BioScale?", words: "bioscale uzh university zurich esa hyperspectral chime enmap spectroscopy intern internship biodiversity", text: "A satellite mission concept of ESA for biodiversity. One day a week at the University of Zurich I work on the step from Sentinel-2 to hyperspectral data.", go: "bioscale" },
  { ask: "What have you published?", words: "paper papers publication publications published journal article first author mapsam mapsam2 sam2 scholar", text: "Four journal papers and one conference paper. Two of them as first author. The newest is MapSAM2 in IEEE TGRS, as a co-author.", go: "mapsam", link: { text: "Google Scholar", url: "https://scholar.google.com/citations?user=WFhp_GkAAAAJ" } },
  { ask: "Where did you study?", words: "study studied university degree bachelor vit vellore eth education grade gpa school master msc btech", text: "Civil engineering at VIT Vellore in India (9.33 of 10, second of about 150), then Geomatics at ETH Zurich (5.33 of 6 so far).", go: "bachelor" },
  { ask: "Which languages do you speak?", words: "language languages speak german english hindi deutsch sprache", text: "Hindi is my mother tongue, English C1, German A2 and getting better. I am building my own app to learn it.", go: "german" },
  { ask: "What is ORBIT?", words: "orbit assistant jarvis ai voice hologram table build building project side", text: "My own assistant. You can talk to it, it sees hand gestures, and it puts places on a hologram table. The avalanche on the thesis summit comes from there.", go: "orbit" },
  { ask: "What do you do for fun?", words: "fun hobby hobbies free time chess poetry cooking food cook play interests outside weekend", text: "Chess, reading and writing Hindi poetry, and cooking. They are all at the lake.", go: "lake" },
  { ask: "How was this world made?", words: "made how website world built three.js threejs webgl technology 3d site page satellites real", text: "With three.js, without a 3D program. The land is computed by a small C program with rain that carves the valleys. The satellites are at their real positions, and the avalanche runs on real heights of Davos.", go: "builds" },
  { ask: "How can I contact you?", words: "contact email mail phone call linkedin reach write talk meet message", text: "Mail is best. LinkedIn works too.", link: MAIL, go: "job" },
  { ask: "Where do you live?", words: "live living where based location city country zurich switzerland move relocate", text: "In Zurich." },
];

const clean = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 1);
const EMPTY = new Set("the a an is are was were do does did you your i my me of in on at to for with and or it this that can could would what which how have has about tell show please dev his he him".split(" "));

/** The best entry, or null when no word fits */
export function answer(question: string): Entry | null {
  const all = clean(question);
  const words = all.filter((w) => !EMPTY.has(w));
  let [best, score] = [null as Entry | null, 0];
  for (const e of ENTRIES) {
    const known = clean(e.words);
    let s = 0;
    for (const w of words) s += known.includes(w) ? 2 : w.length > 3 && known.some((k) => k.length > 3 && (k.startsWith(w) || w.startsWith(k))) ? 1 : 0;
    // "who are you" and "when" have only small words
    if (/^who\b/.test(all.join(" ")) && e.ask.startsWith("What do you do?")) s += 2;
    if (all.includes("where") && e.ask.startsWith("Where")) s += 1;
    if (all.includes("when") && e.ask.startsWith("When")) s += 1;
    if (s > score) [best, score] = [e, s];
  }
  return best;
}
