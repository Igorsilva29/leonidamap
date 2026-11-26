/**
 * Migração única: adiciona `id` e `parent` (hierarquia do .cursor/nomes.md)
 * ao src/data/labels.json.
 *
 * Depois de rodar, o labels.json passa a ser a fonte da verdade (edite pelo
 * editor do mapa). NÃO rode `build:labels` de novo: ele recria o arquivo do zero
 * e apaga a hierarquia e as edições manuais.
 *
 * Itens marcados como `inferred` não estão no nomes.md (ou o mapa deixa dúvida):
 * o pai foi deduzido pela posição e deve ser conferido no editor.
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

/** nome → [pai, inferido?] */
const PARENTS = {};
const put = (parent, names, inferred = false) => {
  for (const name of names) PARENTS[name] = [parent, inferred];
};

// ── Lummox County
put("Lummox County", [
  "Bonanza",
  "Grayson",
  "Moreau",
  "Mount Kalaga National Park",
  "Hyde Island",
  "San Malo Bay",
]);
put("Lummox County", ["Redhill", "Yorktown"], true);

// ── Leonard County
put("Leonard County", [
  "Millport",
  "Ambrosia",
  "Belville",
  "Waning Sands",
  "Richard Barebone State Park",
  "Leaf Links",
  "Lake Leonida",
  "Vice Decor District",
]);

// ── Kelly County
put("Kelly County", [
  "Port Gellhorn",
  "Capri",
  "Draper Island",
  "Wild Hog Point",
  "Buckskin Swamp",
  "Emerald Springs",
  "Big Pine",
  "Capri Sound",
]);
put("Kelly County", ["Gellhorn Raceway"], true);

// ── Vice-Dale County
put("Vice-Dale County", [
  "Vice City",
  "Vice Beach",
  "Hamlet",
  "Grassrivers",
  "VCIA",
  "Catalan Bay",
  "Catalan Key",
  "Gloriana Key",
  "Dalton Island",
  "Tequesta Retreat",
]);
put(
  "Vice-Dale County",
  [
    "Tequesta Key",
    "Peacock Bay",
    "Peregrine Bay",
    "Bluegrass",
    "Starfish Island",
    "Vespucci Island",
    "Salton Memorial Island",
    "Waxman Island",
    "Rialto Islands",
  ],
  true,
);

// ── Bairros e áreas urbanas de Vice City
put("Vice City", [
  "Little Cuba",
  "Bayside",
  "Rockridge",
  "Crosstown",
  "Salton",
  "Southside",
  "Stockyard",
  "Tisha-Wocka",
  "La Perle",
  "Tequesta",
  "Balsero",
  "Port Vice City",
]);
put("Vice City", ["Downtown", "Shoreline", "Peacock Estates"], true);

// ── Bairros de Vice Beach
put("Vice Beach", ["Ocean Beach", "Washington Beach"], true);

// ── Mariana County
put("Mariana County", [
  "Southwind",
  "Key Lento",
  "Pelican Valley",
  "Mile Zero Air Station",
  "Bobcat Key",
  "Corsair Key",
  "Shoeless Keys",
  "Abismo Key",
  "Maroon Key",
  "Permit Keys",
  "Riquezas Keys",
  "Goose Key",
  "Leonida Bay",
  "Leonida Straits",
  "Gambit Bay",
]);
put(
  "Mariana County",
  ["Watson Bay", "Gullet Marsh", "Cottonmouth Lake", "Wetman Bay", "Tola Bay"],
  true,
);

function slugify(name) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const idByName = new Map(labels.map((l) => [l.name, slugify(l.name)]));
if (new Set(idByName.values()).size !== labels.length) {
  throw new Error("Slugs duplicados: ajuste os nomes antes de migrar.");
}

const unknown = [];
const out = labels.map((l) => {
  const { id: _id, parent: _parent, inferred: _inferred, name, kind, x, y, ...extra } = l;
  const item = { id: idByName.get(name), name, kind };

  if (!COUNTIES.includes(name)) {
    const entry = PARENTS[name];
    if (!entry) {
      unknown.push(name);
    } else {
      const [parentName, inferred] = entry;
      if (!idByName.has(parentName)) throw new Error(`Pai inexistente: ${parentName}`);
      item.parent = idByName.get(parentName);
      if (inferred) item.inferred = true;
    }
  }

  return { ...item, x, y, ...extra };
});

const missing = Object.keys(PARENTS).filter((name) => !idByName.has(name));
if (missing.length) console.warn("Nomes da tabela que não existem no JSON:", missing.join(", "));
if (unknown.length) console.warn("Sem pai definido:", unknown.join(", "));

fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");

const inferred = out.filter((i) => i.inferred).length;
console.log(`OK: ${out.length} nomes, ${out.filter((i) => i.parent).length} com pai (${inferred} inferidos).`);
