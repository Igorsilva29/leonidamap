import { defineConfig } from "vite";

/**
 * maps.gtadb.org bloqueia hotlink (Referer de localhost → 403).
 * Proxy de desenvolvimento reexpõe as tiles em /gtadb-tiles/...
 *
 * Usa `yanis-15` no path local (sem vírgula) e reescreve para `yanis,15` no CDN.
 */
export default defineConfig({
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
