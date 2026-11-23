/**
 * Espelha tiles GTADB para public/tiles/{set}/…
 *
 * Uso:
 *   node scripts/mirror-tiles.mjs --set day
 *   node scripts/mirror-tiles.mjs --set day --max-zoom 4
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const RANGES = {
  day: {
    0: [
      [0, 0],
      [2, 3],
    ],
    1: [
      [1, 1],
      [5, 6],
    ],
    2: [
      [2, 2],
      [10, 12],
    ],
    3: [
      [4, 4],
      [20, 25],
    ],
    4: [
      [8, 8],
      [41, 51],
    ],
    5: [
      [17, 17],
      [83, 103],
    ],
    6: [
      [34, 34],
      [167, 206],
    ],
  },
};

function parseArgs(argv) {
  const out = { set: "day", maxZoom: 6, concurrency: 8 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--set") out.set = argv[++i];
    else if (argv[i] === "--max-zoom") out.maxZoom = Number(argv[++i]);
    else if (argv[i] === "--concurrency") out.concurrency = Number(argv[++i]);
  }
  return out;
}

async function fetchTile(url) {
  const res = await fetch(url, {
    headers: {
      Referer: "https://map.gtadb.org/",
      "User-Agent": "Mozilla/5.0 (LeonidaMapMirror/0.1)",
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const { set, maxZoom, concurrency } = parseArgs(process.argv.slice(2));
  const ranges = RANGES[set];
  if (!ranges) {
    console.error(`Unknown set: ${set}. Available: ${Object.keys(RANGES).join(", ")}`);
    process.exit(1);
  }

  const jobs = [];
  for (const [zStr, [[x0, y0], [x1, y1]]] of Object.entries(ranges)) {
    const z = Number(zStr);
    if (z > maxZoom) continue;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        jobs.push({ z, x, y });
      }
    }
  }

  const folder = set.replace(",", "-");
  console.log(
    `Mirroring ${jobs.length} tiles for ${set} → public/tiles/${folder}/ (z≤${maxZoom})…`,
  );
  const outRoot = path.join(root, "public", "tiles", folder);
  let done = 0;
  let i = 0;

  async function worker() {
    while (i < jobs.length) {
      const job = jobs[i++];
      const { z, x, y } = job;
      const dest = path.join(outRoot, String(z), `${z},${y},${x}.jpg`);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      try {
        await fs.access(dest);
      } catch {
        const url = `https://maps.gtadb.org/tiles/6/${set}/${z}/${z},${y},${x}.jpg`;
        const buf = await fetchTile(url);
        await fs.writeFile(dest, buf);
      }
      done++;
      if (done % 50 === 0 || done === jobs.length) {
        console.log(`  ${done}/${jobs.length}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log(`Done → public/tiles/${folder}/`);
  console.log(`Build with VITE_TILES_BASE_URL=/tiles`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
