/**
 * Monta src/data/labels.json a partir dos landmarks GTADB,
 * com kinds alinhados ao poster oficial Rockstar.
 *
 * ATENÇÃO: recria o arquivo do zero. Isso apaga `id`, `parent`, `minZoom` e todas
 * as edições feitas no editor do mapa. Só use para regenerar a base inicial;
 * depois rode `node scripts/apply-hierarchy.mjs` para reaplicar a hierarquia.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const landmarksPath =
  process.env.TEMP
    ? path.join(process.env.TEMP, "gtadb-landmarks.json")
    : path.join(root, "data", "landmarks.json");

const landmarks = JSON.parse(fs.readFileSync(landmarksPath, "utf8"));

function avg(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    x: +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1),
    y: +(ys.reduce((a, b) => a + b, 0) / ys.length).toFixed(1),
    n: points.length,
  };
}

/** Coleta pontos cujo nome contém o token (case-insensitive). */
function find(token, { exactPart = false } = {}) {
  const t = token.toLowerCase();
  const pts = [];
  for (const row of Object.values(landmarks)) {
    const name = String(row[0] || "");
    const xy = row[1];
    if (!Array.isArray(xy) || xy.length < 2) continue;
    if (exactPart) {
      const parts = name.split(",").map((s) => s.trim().toLowerCase());
      if (parts.includes(t) || parts[0] === t) pts.push(xy);
    } else if (name.toLowerCase().includes(t)) {
      pts.push(xy);
    }
  }
  return pts.length ? avg(pts) : null;
}

/**
 * Catálogo do poster oficial (grafia Rockstar) + kind tipográfico.
 * Coord: GTADB quando existir; senão fallback relativo a vizinhos.
 */
const CATALOG = [
  // Condados
  ["Lummox County", "county"],
  ["Kelly County", "county"],
  ["Leonard County", "county"],
  ["Vice-Dale County", "county"],
  ["Mariana County", "county"],

  // Regiões / cidades grandes (CAPS no poster)
  ["Vice City", "region"],
  ["Vice Beach", "region"],
  ["Port Gellhorn", "region"],
  ["Ambrosia", "region"],
  ["Grassrivers", "region"],
  ["Hamlet", "region"],

  // Áreas / parques
  ["Mount Kalaga National Park", "area", "Mount Kalaga"],
  ["Pelican Valley", "area"],
  ["Gullet Marsh", "area"],
  ["Buckskin Swamp", "area", "Buckskin"],
  ["Big Pine", "area"],
  ["Bluegrass", "area"],
  ["Emerald Springs", "area"],
  ["Richard Barebone State Park", "area", "Barebone"],

  // Cidades / vilas
  ["Key Lento", "city"],
  ["Watson Bay", "city"],
  ["Capri", "city"],
  ["Waning Sands", "city"],
  ["Belville", "city"],
  ["Millport", "city"],
  ["Bonanza", "city"],
  ["Grayson", "city"],
  ["Moreau", "city"],
  ["Southwind", "city"],
  ["Mile Zero Air Station", "city"],
  ["Port Vice City", "city"],
  ["Draper Island", "city"],
  ["Wild Hog Point", "city"],
  ["Redhill", "city"],
  ["Yorktown", "city"],
  ["VCIA", "city", "Vice City International Airport"],
  ["Gellhorn Raceway", "city", "Gellhorn International Raceway"],

  // Keys / ilhas (dourado)
  ["Riquezas Keys", "key"],
  ["Permit Keys", "key"],
  ["Goose Key", "key"],
  ["Maroon Key", "key"],
  ["Abismo Key", "key"],
  ["Shoeless Keys", "key"],
  ["Corsair Key", "key"],
  ["Bobcat Key", "key"],
  ["Catalan Key", "key"],
  ["Gloriana Key", "key"],
  ["Starfish Island", "key"],
  ["Dalton Island", "key"],
  ["Leaf Links", "key"],
  ["Rialto Islands", "key"],
  ["Hyde Island", "key"],
  ["Vespucci Island", "key", "Vespucio"],
  ["Salton Memorial Island", "key"],
  ["Waxman Island", "key"],
  ["Tequesta Retreat", "key"],
  ["Tequesta Key", "key"],

  // Água
  ["Lake Leonida", "water"],
  ["Cottonmouth Lake", "water"],
  ["Catalan Bay", "water"],
  ["Peregrine Bay", "water"],
  ["Gambit Bay", "water"],
  ["Wetman Bay", "water"],
  ["Peacock Bay", "water"],
  ["San Malo Bay", "water"],
  ["Capri Sound", "water"],
  ["Tola Bay", "water"],
  ["Leonida Bay", "water"],
  ["Leonida Straits", "water"],

  // Bairros
  ["Downtown", "district"],
  ["Little Cuba", "district"],
  ["Tisha-Wocka", "district"],
  ["Ocean Beach", "district"],
  ["Washington Beach", "district"],
  ["Rockridge", "district"],
  ["Crosstown", "district"],
  ["Stockyard", "district"],
  ["La Perle", "district"],
  ["Tequesta", "district"],
  ["Southside", "district"],
  ["Salton", "district"],
  ["Bayside", "district"],
  ["Balsero", "district"],
  ["Shoreline", "district"],
  ["Vice Decor District", "district", "Decor District"],
  ["Peacock Estates", "district"],
];

/** Fallbacks manuais quando GTADB não tem o nome (vizinhos do poster). */
const FALLBACK = {
  "Mount Kalaga National Park": { x: -3500, y: 7400 },
  "Pelican Valley": { x: -3600, y: -4200 },
  "Richard Barebone State Park": { x: -400, y: 5200 },
  Bonanza: { x: -3800, y: 8200 },
  "Leonida Bay": { x: -5200, y: -5600 },
  "Leonida Straits": { x: -5500, y: -7800 },
  "Vespucci Island": { x: 900, y: 200 },
  "Waxman Island": { x: 1100, y: 350 },
  "Salton Memorial Island": { x: 500, y: 100 },
  "Peacock Estates": { x: -1300, y: -2300 },
  // Catalan Bay: entre Port Vice City e Dalton Island (poster)
  "Catalan Bay": { x: 1223, y: -927 },
  "Tequesta Key": { x: -280, y: -1065 },
  "Salton Memorial Island": { x: 812, y: 935 },
};

const labels = [];
const missing = [];

for (const [display, kind, searchAs] of CATALOG) {
  const query = searchAs || display;
  let hit = find(query, { exactPart: false });

  // Catalan Bay: GTADB tem pontos ruins/espalhados — usa fallback calibrado
  if (display === "Catalan Bay") hit = null;

  const fb = FALLBACK[display];
  if (!hit && !fb) {
    missing.push(display);
    continue;
  }
  labels.push({
    name: display,
    kind,
    x: hit?.x ?? fb.x,
    y: hit?.y ?? fb.y,
    ...(hit?.n ? { n: hit.n } : { source: "fallback" }),
  });
}

// Ajuste fino: Dalton Island centroid só com landmarks da ilha
const dalton = find("Dalton Island");
if (dalton) {
  const i = labels.findIndex((l) => l.name === "Dalton Island");
  if (i >= 0) Object.assign(labels[i], dalton);
}

const leaf = find("Leaf Links");
if (leaf) {
  const i = labels.findIndex((l) => l.name === "Leaf Links");
  if (i >= 0) Object.assign(labels[i], leaf);
}

const outPath = path.join(root, "src", "data", "labels.json");
fs.writeFileSync(outPath, JSON.stringify(labels, null, 2) + "\n");
console.log(`Wrote ${labels.length} labels → ${outPath}`);
if (missing.length) console.log("Missing (no coords):", missing.join(", "));
