import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LABELS_FILE = path.join(__dirname, "src", "data", "labels.json");
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function isValidLabel(item) {
  return (
    item &&
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.kind === "string" &&
    Number.isFinite(item.x) &&
    Number.isFinite(item.y)
  );
}

const BACKUP_DIR = path.join(__dirname, ".backups");
const MAX_BACKUPS = 30;

function readCurrentLabels() {
  try {
    const data = JSON.parse(fs.readFileSync(LABELS_FILE, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Guarda uma cópia do labels.json antes de cada salvamento (mantém as últimas 30). */
function backupCurrentLabels() {
  if (!fs.existsSync(LABELS_FILE)) return;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  fs.copyFileSync(LABELS_FILE, path.join(BACKUP_DIR, `labels-${stamp}.json`));
  const old = fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => /^labels-\d{4}.*\.json$/.test(name))
    .sort()
    .slice(0, -MAX_BACKUPS);
  for (const name of old) fs.rmSync(path.join(BACKUP_DIR, name), { force: true });
}

/**
 * Só em `npm run dev`: o editor de nomes faz POST em /__save-labels
 * e o JSON é gravado direto em src/data/labels.json (Git guarda o histórico).
 */
function saveLabelsPlugin() {
  return {
    name: "leonida-save-labels",
    configureServer(server) {
      // No Windows, um arquivo travado por outro programa (EBUSY/EPERM) gera um evento
      // 'error' no vigia de arquivos; sem tratador, o Node derruba o servidor inteiro.
      server.watcher.on("error", (error) => {
        console.warn(`[watch] ignorando erro de arquivo (${error?.code || "?"}): ${error?.path || error?.message || error}`);
      });

      server.middlewares.use("/__save-labels", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("Use POST.");
          return;
        }

        const force = new URL(req.url || "/", "http://localhost").searchParams.has("force");
        let body = "";
        let tooBig = false;
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > MAX_BODY_BYTES) {
            tooBig = true;
            req.destroy();
          }
        });
        req.on("end", () => {
          if (tooBig) return;
          try {
            const data = JSON.parse(body);
            if (!Array.isArray(data) || !data.every(isValidLabel)) {
              res.statusCode = 400;
              res.end("JSON inválido: esperado uma lista de nomes com id, name, kind, x e y.");
              return;
            }

            // Proteção: salvar um estado antigo do navegador apagaria a hierarquia.
            const current = readCurrentLabels();
            const before = current.filter((item) => item.parent).length;
            const after = data.filter((item) => item.parent).length;
            if (!force && before >= 10 && after < before / 2) {
              res.statusCode = 409;
              res.end(
                `Salvar agora apagaria a hierarquia: o arquivo tem ${before} nomes com pai e o editor só ${after}. ` +
                  "O editor provavelmente está com dados antigos.",
              );
              return;
            }

            backupCurrentLabels();
            fs.writeFileSync(LABELS_FILE, JSON.stringify(data, null, 2) + "\n");
            res.statusCode = 200;
            res.end("ok");
          } catch (error) {
            res.statusCode = 500;
            res.end(String(error?.message || error));
          }
        });
      });
    },
  };
}

const MARKERS_FILE = path.join(__dirname, "src", "data", "markers.json");
const MARKER_IMAGES_DIR = path.join(__dirname, "public", "marker-images");
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function isValidMarker(item) {
  return (
    item &&
    typeof item.id === "string" &&
    typeof item.type === "string" &&
    Number.isFinite(item.x) &&
    Number.isFinite(item.y)
  );
}

/** Só em `npm run dev`: o editor de marcadores faz POST em /__save-markers (grava src/data/markers.json). */
function saveMarkersPlugin() {
  return {
    name: "leonida-save-markers",
    configureServer(server) {
      // Imagens dos marcadores: o editor envia o arquivo (já reduzido) e recebe o caminho.
      server.middlewares.use("/__upload-marker-image", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("Use POST.");
          return;
        }
        const type = String(req.headers["content-type"] || "").split(";")[0].trim();
        const ext = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" }[type];
        if (!ext) {
          res.statusCode = 400;
          res.end("Formato não aceito: use WebP, JPEG ou PNG.");
          return;
        }
        const chunks = [];
        let size = 0;
        let tooBig = false;
        req.on("data", (chunk) => {
          size += chunk.length;
          if (size > MAX_IMAGE_BYTES) {
            tooBig = true;
            res.statusCode = 413;
            res.end("Imagem grande demais (máximo 8 MB).");
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        req.on("end", () => {
          if (tooBig) return;
          try {
            fs.mkdirSync(MARKER_IMAGES_DIR, { recursive: true });
            const name = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.${ext}`;
            fs.writeFileSync(path.join(MARKER_IMAGES_DIR, name), Buffer.concat(chunks));
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ path: `/marker-images/${name}` }));
          } catch (error) {
            res.statusCode = 500;
            res.end(String(error?.message || error));
          }
        });
      });

      server.middlewares.use("/__save-markers", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("Use POST.");
          return;
        }
        let body = "";
        let tooBig = false;
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > MAX_BODY_BYTES) {
            tooBig = true;
            req.destroy();
          }
        });
        req.on("end", () => {
          if (tooBig) return;
          try {
            const data = JSON.parse(body);
            if (!Array.isArray(data) || !data.every(isValidMarker)) {
              res.statusCode = 400;
              res.end("JSON inválido: esperado uma lista de marcadores com id, type, x e y.");
              return;
            }
            if (fs.existsSync(MARKERS_FILE)) {
              fs.mkdirSync(BACKUP_DIR, { recursive: true });
              const stamp = new Date().toISOString().replace(/[:.]/g, "-");
              fs.copyFileSync(MARKERS_FILE, path.join(BACKUP_DIR, `markers-${stamp}.json`));
              const old = fs
                .readdirSync(BACKUP_DIR)
                .filter((name) => /^markers-\d{4}.*\.json$/.test(name))
                .sort()
                .slice(0, -MAX_BACKUPS);
              for (const name of old) fs.rmSync(path.join(BACKUP_DIR, name), { force: true });
            }
            fs.writeFileSync(MARKERS_FILE, JSON.stringify(data, null, 2) + "\n");
            res.statusCode = 200;
            res.end("ok");
          } catch (error) {
            res.statusCode = 500;
            res.end(String(error?.message || error));
          }
        });
      });
    },
  };
}

const REGIONS_FILE = path.join(__dirname, "src", "data", "regions.json");

function isValidRegion(item) {
  return (
    item &&
    typeof item.id === "string" &&
    Array.isArray(item.polygons) &&
    item.polygons.every(
      (ring) =>
        Array.isArray(ring) &&
        ring.length >= 3 &&
        ring.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])),
    )
  );
}

/** Só em `npm run dev`: o editor de regiões faz POST em /__save-regions (grava src/data/regions.json). */
function saveRegionsPlugin() {
  return {
    name: "leonida-save-regions",
    configureServer(server) {
      server.middlewares.use("/__save-regions", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("Use POST.");
          return;
        }
        let body = "";
        let tooBig = false;
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > MAX_BODY_BYTES) {
            tooBig = true;
            req.destroy();
          }
        });
        req.on("end", () => {
          if (tooBig) return;
          try {
            const data = JSON.parse(body);
            if (!Array.isArray(data) || !data.every(isValidRegion)) {
              res.statusCode = 400;
              res.end("JSON inválido: esperado uma lista de contornos com id e polygons.");
              return;
            }
            if (fs.existsSync(REGIONS_FILE)) {
              fs.mkdirSync(BACKUP_DIR, { recursive: true });
              const stamp = new Date().toISOString().replace(/[:.]/g, "-");
              fs.copyFileSync(REGIONS_FILE, path.join(BACKUP_DIR, `regions-${stamp}.json`));
              const old = fs
                .readdirSync(BACKUP_DIR)
                .filter((name) => /^regions-\d{4}.*\.json$/.test(name))
                .sort()
                .slice(0, -MAX_BACKUPS);
              for (const name of old) fs.rmSync(path.join(BACKUP_DIR, name), { force: true });
            }
            fs.writeFileSync(REGIONS_FILE, JSON.stringify(data) + "\n");
            res.statusCode = 200;
            res.end("ok");
          } catch (error) {
            res.statusCode = 500;
            res.end(String(error?.message || error));
          }
        });
      });
    },
  };
}

const TILE_CACHE_ROOT = path.join(__dirname, "public", "tiles");
const TILE_PATH = /^\/([a-z0-9,-]+)\/(\d{1,2})\/(\d{1,2}),(\d{1,3}),(\d{1,3})\.jpg$/i;
/** Downloads em andamento (evita baixar o mesmo tile duas vezes em paralelo). */
const tileInflight = new Map();

async function downloadTile(set, z, y, x, dest) {
  const remoteSet = set.replace(/^yanis-(\d+)$/, "yanis,$1");
  const url = `https://maps.gtadb.org/tiles/6/${remoteSet}/${z}/${z},${y},${x}.jpg`;
  const res = await fetch(url, {
    headers: {
      Referer: "https://map.gtadb.org/",
      "User-Agent": "Mozilla/5.0 (compatible; LeonidaMapDev/0.1; +https://map.gtadb.org)",
    },
  });
  if (!res.ok) {
    const error = new Error(`HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  await fs.promises.mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${process.pid}.tmp`;
  await fs.promises.writeFile(tmp, buffer);
  await fs.promises.rename(tmp, dest);
  return buffer;
}

/**
 * Só em `npm run dev`: maps.gtadb.org bloqueia hotlink (Referer de localhost → 403),
 * então o servidor busca as tiles e as guarda em public/tiles/{set}/{z}/{z},{y},{x}.jpg
 * (a mesma pasta do `npm run mirror:tiles`). A 1ª visita baixa; as seguintes saem do disco,
 * com cache longo no navegador — o mapa carrega bem mais rápido.
 */
function tileCachePlugin() {
  return {
    name: "leonida-tile-cache",
    configureServer(server) {
      server.middlewares.use("/gtadb-tiles", async (req, res) => {
        const pathname = decodeURIComponent((req.url || "").split("?")[0]);
        const match = TILE_PATH.exec(pathname);
        if (!match) {
          res.statusCode = 404;
          res.end();
          return;
        }
        const [, set, z, fileZ, y, x] = match;
        if (z !== fileZ) {
          res.statusCode = 404;
          res.end();
          return;
        }
        const dest = path.join(TILE_CACHE_ROOT, set.replace(",", "-"), z, `${z},${y},${x}.jpg`);

        const send = (buffer) => {
          res.statusCode = 200;
          res.setHeader("Content-Type", "image/jpeg");
          res.setHeader("Content-Length", buffer.length);
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          res.end(buffer);
        };

        try {
          send(await fs.promises.readFile(dest));
          return;
        } catch {
          // não está no cache local: baixa
        }

        try {
          let job = tileInflight.get(dest);
          if (!job) {
            job = downloadTile(set, z, y, x, dest).finally(() => tileInflight.delete(dest));
            tileInflight.set(dest, job);
          }
          send(await job);
        } catch (error) {
          res.statusCode = error?.status === 404 ? 404 : 502;
          res.end();
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [saveLabelsPlugin(), saveMarkersPlugin(), saveRegionsPlugin(), tileCachePlugin()],
  server: {
    // Notas em .cursor/ não fazem parte do app; no Windows, vigiar um arquivo aberto
    // em outro programa derruba o servidor com EBUSY. O cache de tiles tem milhares
    // de arquivos que não precisam ser vigiados.
    watch: {
      ignored: ["**/.cursor/**", "**/.backups/**", "**/public/tiles/**"],
    },
  },
});
