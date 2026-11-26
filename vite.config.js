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

/**
 * maps.gtadb.org bloqueia hotlink (Referer de localhost → 403).
 * Proxy de desenvolvimento reexpõe as tiles em /gtadb-tiles/...
 *
 * Usa `yanis-15` no path local (sem vírgula) e reescreve para `yanis,15` no CDN.
 */
export default defineConfig({
  plugins: [saveLabelsPlugin()],
  server: {
    // Notas em .cursor/ não fazem parte do app; no Windows, vigiar um arquivo aberto
    // em outro programa derruba o servidor com EBUSY.
    watch: {
      ignored: ["**/.cursor/**", "**/.backups/**"],
    },
    proxy: {
      "/gtadb-tiles": {
        target: "https://maps.gtadb.org",
        changeOrigin: true,
        secure: true,
        rewrite: (path) =>
          path
            .replace(/^\/gtadb-tiles/, "/tiles/6")
            .replace(/\/yanis-(\d+)\//, "/yanis,$1/"),
        headers: {
          Referer: "https://map.gtadb.org/",
          "User-Agent":
            "Mozilla/5.0 (compatible; LeonidaMapDev/0.1; +https://map.gtadb.org)",
        },
      },
    },
  },
});
