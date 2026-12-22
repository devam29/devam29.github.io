// What stands in the world. Only public facts, the same as on the main page and in the CV.
import world from "@/data/climb.generated.json";
import type { Area, Spot, Vec } from "@/lib/climb";

export const AREAS: Area[] = [
  { id: "bachelor", name: "Bachelor", when: "VIT Vellore, India, 2019 to 2023", say: "Civil engineering, mostly about water.", at: [-72, 17, -12], view: { at: [-70, 6, -4], far: 74, turn: -0.25, tilt: 0.34 } },
  { id: "master", name: "Master", when: "ETH Zurich, since September 2024", say: "Geomatics: satellites, terrain and machine learning.", at: [-18, 27, -34], view: { at: [0, 13, -14], far: 88, turn: 0.05, tilt: 0.26 } },
  { id: "job", name: "Next", when: "From May 2027", say: "A job in Switzerland.", at: [72, 37, -26], view: { at: [70, 15, -18], far: 84, turn: -0.32, tilt: 0.24 } },
  { id: "builds", name: "Things I build", when: "In my free time", say: "", at: [47, 14, 47], view: { at: [47, 4, 44], far: 44, turn: -0.3, tilt: 0.3 } },
  { id: "lake", name: "Hobbies", when: "At the lake", say: "", at: [-10, 4, 42], view: { at: [-7, 0.6, 48], far: 27, turn: -0.1, tilt: 0.24 } },
];

const l = (text: string, url: string) => ({ text, url });
type Fixed = Omit<Spot, "at">;
const LIST: Fixed[] = [
  { id: "home", area: "lake", name: "Home", look: "home", from: 2019, when: "With my family at the lake", lines: ["A hug from my parents, my brother and our pug, and off I go."], links: [], view: 7.5, focus: [0.9, 1.3] },
  { id: "village", area: "bachelor", name: "Bachelor starts", look: "house", from: 2019.6, when: "Civil Engineering, VIT Vellore, July 2019", lines: ["Four years of concrete, water and maps."], links: [], view: 13, climbed: true },
  { id: "conf1", area: "bachelor", name: "Conference presentation 1", look: "stage", from: 2022.17, when: "Roorkee Water Conclave, March 2022", lines: ["Finding flood-prone areas in Bihar with HEC-RAS and satellite data."], links: [], view: 9, climbed: true },
  { id: "mitacs", area: "bachelor", name: "Internship in Canada", look: "summit", from: 2022.6, when: "Concordia University, Montréal, summer 2022", lines: ["I built a geotextile filter for wetland water. It removed half of the nutrients."], links: [], view: 19, climbed: true },
  { id: "csce", area: "bachelor", name: "1st paper", look: "paper", from: 2023.36, when: "CSCE Annual Conference, Moncton, Canada, 2023", lines: ["Cleaning wetland water with a geotextile filter, from my work in Canada. Co-author."], links: [l("Read it", "https://doi.org/10.1007/978-3-031-61515-3_22")], view: 8, climbed: true },
  { id: "bthesis", area: "bachelor", name: "Bachelor finished", look: "party", from: 2023.42, when: "VIT Vellore, May 2023", lines: ["Second of about 150 students, and Best Outgoing Student.", "Thesis: flood risk in the Dhansiri river basin."], links: [], view: 8, climbed: true },
  { id: "cauvery", area: "bachelor", name: "2nd paper", look: "summit", from: 2023.7, when: "Scientific Reports, 2023", lines: ["Short, heavy rain over the Cauvery basin in South India. Co-author."], links: [l("Read it", "https://doi.org/10.1038/s41598-023-41417-6")], view: 20, climbed: true },
  { id: "isro", area: "bachelor", name: "Internship at ISRO", look: "summit", from: 2023.95, when: "IIRS, Dehradun, 2023", lines: ["Flood maps from Sentinel-1 radar with a U-Net. 92% accuracy, F1 0.70."], links: [], view: 25, climbed: true, play: "Sentinel-1" },
  { id: "hecras", area: "bachelor", name: "3rd paper", look: "summit", from: 2024.2, when: "Journal of the Geological Society of India, 2024", lines: ["How the width of a river cross-section changes a flood map. First author."], links: [l("Read it", "https://doi.org/10.17491/jgsi/2024/173843")], view: 21, climbed: true },
  { id: "gate", area: "master", name: "Master at ETH Zurich", look: "gate", from: 2024.68, when: "Geomatics, since September 2024", lines: ["From India to Switzerland."], links: [], view: 10, climbed: true },
  { id: "coasts", area: "bachelor", name: "4th paper", look: "summit", from: 2025.1, when: "Estuaries and Coasts, 2025", lines: ["What changing land use does to water quality and heat at a coast. First author."], links: [l("Read it", "https://doi.org/10.1007/s12237-025-01509-0")], view: 21, climbed: true },
  { id: "gnss", area: "master", name: "Semester project 1", look: "summit", from: 2025.6, when: "Heavy rain from GNSS, ETH Space Geodesy, 2025", lines: ["Water vapour delays GNSS signals. I used that delay to detect heavy rain."], links: [l("Explore the map", "../projects/gnss-precipitation.html"), l("Code", "https://github.com/devam29/gnss-precipitation-detection")], view: 27, climbed: true },
  { id: "ra", area: "master", name: "Research assistant", look: "station", from: 2025.75, when: "ETH Space Geodesy, September 2025 to March 2026", lines: ["The same rain idea, much bigger: 12 years of data from about 5,500 stations in Europe."], links: [l("More", "../index.html#experience")], view: 8, climbed: true },
  { id: "conf2", area: "master", name: "Conference presentation 2", look: "stage", from: 2025.93, when: "Swiss Geoscience Meeting, Bern, December 2025", lines: ["Detecting heavy rain from the delay of GNSS signals."], links: [], view: 9, climbed: true },
  { id: "plants", area: "master", name: "Semester project 2", look: "summit", from: 2026.1, when: "Plant trait maps, ETH Zurich, 2025 to 2026", lines: ["World maps of 37 plant traits, such as leaf area, from satellite and climate data."], links: [l("Explore the maps", "../projects/plant-traits.html"), l("Code", "https://github.com/devam29/plant-traits-earth-v2")], view: 25, climbed: true },
  { id: "mapsam", area: "master", name: "5th paper", look: "summit", from: 2026.22, when: "IEEE TGRS, 2026", lines: ["MapSAM2: a foundation model that reads old maps. Co-author."], links: [l("Read it", "https://doi.org/10.1109/TGRS.2026.3678420")], view: 29, climbed: true },
  { id: "bioscale", area: "master", name: "Internship at UZH", look: "lab", from: 2026.5, when: "University of Zurich, one day a week since July 2026", lines: ["BioScale, for ESA: turning Sentinel-2 images into hyperspectral ones."], links: [l("More", "../index.html#experience")], view: 8, climbed: true, play: "Sentinel-2" },
  { id: "conf3", area: "master", name: "Conference presentation 3", look: "stage", from: 2026.87, when: "Swiss Geoscience Meeting, Fribourg, November 2026", lines: ["From Sentinel-2 to hyperspectral images, for BioScale."], links: [], view: 9, climbed: true },
  { id: "thesis", area: "master", name: "Master's thesis", look: "summit", from: 2026.92, when: "ETH Zurich and SLF Davos, December 2026 to May 2027", big: true, lines: ["Finding the slopes where avalanches can start, with deep learning on terrain models.", "With Dr. Yves Bühler (SLF) and Prof. Konrad Schindler (ETH)."], links: [l("Project page", "../projects/avalanche-pra.html")], view: 46, play: "avalanche" },
  { id: "job", area: "job", name: "Job in Switzerland", look: "summit", from: 2026.92, when: "From May 2027", big: true, fog: 0.8, lines: ["Earth observation, geospatial machine learning or natural hazards."], links: [l("Write to me", "mailto:devamss29@gmail.com"), l("LinkedIn", "https://www.linkedin.com/in/devshreesaini")], view: 44 },
  { id: "german", area: "job", name: "German", look: "wall", from: 2026.92, when: "A2, still learning", lines: ["The rock wall on the way to the job."], links: [], view: 22 },
  { id: "orbitwatch", area: "builds", name: "OrbitWatch", look: "summit", from: 2026.5, when: "2026", lines: ["Live satellites on a 3D globe."], links: [l("Code", "https://github.com/devam29/orbitwatch")], view: 17, climbed: true },
  { id: "deutschreel", area: "builds", name: "DeutschReel", look: "summit", from: 2026.85, when: "2026", lines: ["Learning German with short videos."], links: [l("Code", "https://github.com/devam29/deutschreel")], view: 17 },
  { id: "orbit", area: "builds", name: "ORBIT", look: "summit", from: 2026.92, when: "Since December 2026", lines: ["My own assistant. It talks, sees my hands and puts any place on Earth on a hologram table."], links: [l("See ORBIT", "../projects/orbit.html")], view: 19 },
  { id: "poetry", area: "lake", name: "Hindi poetry", look: "cabin", from: 2019, when: "Reading and writing", lines: [], links: [], view: 7.5, focus: [1.2, 1.9] },
  { id: "cricket", area: "lake", name: "Cricket", look: "field", from: 2019, when: "With friends", lines: [], links: [], view: 11 },
  { id: "gazing", area: "lake", name: "Satellite gazing", look: "field", from: 2019, when: "Watching satellites pass", lines: [], links: [], view: 7 },
  { id: "chess", area: "lake", name: "Chess", look: "cabin", from: 2019, when: "Playing for many years", lines: [], links: [], view: 6.5, focus: [1.9, 0.5] },
  { id: "cooking", area: "lake", name: "Cooking", look: "cabin", from: 2019, when: "Indian fusion", lines: [], links: [], view: 7, focus: [-0.4, 1.6] },
];
export const SPOTS: Spot[] = LIST.map((s) => ({ ...s, at: world.top[s.id as keyof typeof world.top] as Vec }));
