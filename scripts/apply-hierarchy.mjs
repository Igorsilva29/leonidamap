/**
 * Aplica ao src/data/labels.json o modelo de
 * .cursor/Leonida_hierarquia_geografica_relacionada.md:
 *
 *  - `parent`  → só subordinação real: cidade → condado, bairro → cidade.
 *  - `county`  → onde o local está (located_in): vale para TODO nome fora os condados.
 *                Ilhas, baías, parques e POIs usam só isto, sem `parent`.
 *  - `inferred`→ associação não listada no documento (ou marcada "a confirmar").
 *
 * Mantém x, y, minZoom e demais campos já existentes. Sobrescreve parent, county e
 * inferred: não rode depois de ajustar pais pelo editor sem conferir o resultado.
 * NÃO rode `build:labels` depois disto: ele recria o arquivo e apaga tudo.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(__dirname, "..", "src", "data", "labels.json");
const labels = JSON.parse(fs.readFileSync(file, "utf8"));

const COUNTIES = [
  "Lummox County",
  "Kelly County",
  "Leonard County",
  "Vice-Dale County",
  "Mariana County",
];

/** nome → { parent?, county, inferred?, kind? } */
const RULES = {};

/** Núcleos habitados: filhos diretos do condado. */
function settlements(county, names, inferred = []) {
  for (const name of names) {
    RULES[name] = { parent: county, county, inferred: inferred.includes(name) };
  }
}

/** Feições, parques, POIs e áreas menores: só `county` (sem parent). */
function located(county, names, inferred = []) {
  for (const name of names) {
    RULES[name] = { county, inferred: inferred.includes(name) };
  }
}

/** Bairros / áreas urbanas: filhos de uma cidade. */
function urban(city, county, names, inferred = []) {
  for (const name of names) {
    RULES[name] = { parent: city, county, inferred: inferred.includes(name) };
  }
}

// ── Lummox County
settlements("Lummox County", ["Bonanza", "Grayson"]);
// Subdivisão territorial: filha direta do condado.
settlements("Lummox County", ["East Lummox County"]);
located("Lummox County", [
  "Moreau",
  "Mount Kalaga National Park",
  "Hyde Island",
  "San Malo Bay",
  "Saint Attaway Islands",
  "Frampton Islands",
  "Redhill",
  "Yorktown",
], ["Redhill", "Yorktown"]);

// ── Leonard County
settlements("Leonard County", ["Millport", "Ambrosia", "Belville", "Waning Sands"], ["Waning Sands"]);
located("Leonard County", [
  "Richard Barebone State Park",
  "Leaf Links",
  "Lake Leonida",
  "Washington Beach",
  "Little Hardin Island",
  "Vinewood Beach",
], ["Vinewood Beach"]);
RULES["Washington Beach"].kind = "area"; // praia/área; não é bairro de Vice Beach

// ── Kelly County
settlements("Kelly County", ["Port Gellhorn", "Capri"]);
located("Kelly County", [
  "Draper Island",
  "Wild Hog Point",
  "Buckskin Swamp",
  "Emerald Springs",
  "Big Pine",
  "Capri Sound",
  "Gellhorn Raceway",
], ["Gellhorn Raceway"]);

// ── Vice-Dale County
settlements("Vice-Dale County", ["Vice City", "Vice Beach", "Grassrivers", "Hamlet"]);
located("Vice-Dale County", [
  "VCIA",
  "Catalan Bay",
  "Catalan Key",
  "Gloriana Key",
  "Dalton Island",
  "Starfish Island",
  "Vespucci Island",
  "Waxman Island",
  "Salton Memorial Island",
  "Peacock Bay",
  "Rialto Islands",
  "Tequesta Key",
  "Peregrine Bay",
], ["Rialto Islands", "Tequesta Key", "Peregrine Bay"]); // Tequesta Key: ignorado se não existir mais

// ── Áreas urbanas de Vice City (associação provisória no documento)
urban("Vice City", "Vice-Dale County", [
  "Little Cuba",
  "Downtown",
  "Salton",
  "Balsero",
  "Rockridge",
  "Crosstown",
  "Bayside",
  "Stockyard",
  "La Perle",
  "Southside",
  "Bluegrass",
  "Port Vice City",
  "Ocean Beach",
  "Tequesta",
  "Tequesta Retreat",
  "Tisha-Wocka",
  "Vice Decor District",
  "Decor District", // nome atual no mapa (renomeado de "Vice Decor District")
  "Shoreline",
  "Peacock Estates",
], ["Vice Decor District", "Decor District", "Shoreline", "Peacock Estates"]);
RULES["Bluegrass"].kind = "district";
RULES["Tequesta Retreat"].kind = "district";

// ── Mariana County
settlements("Mariana County", ["Southwind", "Key Lento", "Watson Bay"], ["Watson Bay"]);
located("Mariana County", [
  "Pelican Valley",
  "Mile Zero Air Station",
  "Bobcat Key",
  "Riquezas Keys",
  "Goose Key",
  "Permit Keys",
  "Maroon Key",
  "Corsair Key",
  "Shoeless Keys",
  "Abismo Key",
  "Cottonmouth Lake",
  "Leonida Bay",
  "Leonida Straits",
  "Gambit Bay",
  "Gullet Marsh",
  "Wetman Bay",
  "Tola Bay",
], ["Gullet Marsh", "Wetman Bay", "Tola Bay"]);

function slugify(name) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Compara nomes sem quebra de linha (2 linhas no mapa) e sem diferença de
 * maiúsculas ("Vinewood Beach" = "VINEWOOD BEACH").
 */
const flat = (name) => name.replace(/\s*\n\s*/g, " ").toLowerCase();

const RULES_BY_KEY = new Map(Object.entries(RULES).map(([n, r]) => [flat(n), r]));
const COUNTY_KEYS = new Set(COUNTIES.map(flat));

const idByName = new Map();
for (const l of labels) {
  const id = l.id || slugify(l.name);
  if ([...idByName.values()].includes(id)) {
    throw new Error(`Id duplicado: ${id}`);
  }
  idByName.set(flat(l.name), id);
}
const ref = (name) => {
  const id = idByName.get(flat(name));
  if (!id) throw new Error(`Nome inexistente no JSON: ${name}`);
  return id;
};

const unknown = [];
const out = labels.map((l) => {
  const {
    id: _id,
    parent: _parent,
    county: _county,
    inferred: _inferred,
    name,
    kind,
    x,
    y,
    ...extra
  } = l;

  const key = flat(name);
  const item = { id: idByName.get(key), name, kind };

  if (!COUNTY_KEYS.has(key)) {
    const rule = RULES_BY_KEY.get(key);
    if (!rule) {
      unknown.push(key);
    } else {
      if (rule.kind) item.kind = rule.kind;
      if (rule.parent) item.parent = ref(rule.parent);
      item.county = ref(rule.county);
      if (rule.inferred) item.inferred = true;
    }
  }

  const { inferred, ...rest } = item;
  return { ...rest, x, y, ...extra, ...(inferred ? { inferred } : {}) };
});

const missing = Object.keys(RULES).filter((name) => !idByName.has(flat(name)));
if (missing.length) console.warn("Na tabela mas não no JSON (ignorado):", missing.join(", "));
if (unknown.length) console.warn("Sem regra:", unknown.join(", "));

if (process.argv.includes("--dry")) {
  console.log("--dry: nada foi gravado.");
} else {
  // Cópia de segurança antes de sobrescrever.
  const backupDir = path.resolve(__dirname, "..", ".backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  fs.copyFileSync(file, path.join(backupDir, `labels-${stamp}.json`));
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
}

const count = (fn) => out.filter(fn).length;
console.log(
  `OK: ${out.length} nomes · ${count((i) => i.parent)} com parent · ${count((i) => i.county)} com county · ${count((i) => i.inferred)} inferidos.`,
);
