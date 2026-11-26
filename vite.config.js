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

/**
 * Só em `npm run dev`: o editor de nomes faz POST em /__save-labels
 * e o JSON é gravado direto em src/data/labels.json (Git guarda o histórico).
 */
function saveLabelsPlugin() {
  return {
    name: "leonida-save-labels",
    configureServer(server) {
      server.middlewares.use("/__save-labels", (req, res) => {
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
            if (!Array.isArray(data) || !data.every(isValidLabel)) {
              res.statusCode = 400;
              res.end("JSON inválido: esperado uma lista de nomes com id, name, kind, x e y.");
              return;
            }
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
