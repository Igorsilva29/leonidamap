import L from "leaflet";
import {
  ATTRIBUTION,
  BLANK_TILE,
  MAX_ZOOM,
  MIN_ZOOM,
  TILE_SETS,
  TILE_SIZE,
  TILES_BASE_URL,
} from "./config.js";

function inRange(ranges, z, x, y) {
  const range = ranges[z];
  if (!range) return false;
  const [[x0, y0], [x1, y1]] = range;
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

export function buildTileUrl(tileSetId, coords) {
  const set = TILE_SETS[tileSetId];
  if (!set) return BLANK_TILE;

  const maxZ = set.maxNativeZoom ?? 6;
  const z = Math.min(maxZ, Math.max(0, Math.round(Number(coords.z))));
  const x = Number(coords.x);
  const y = Number(coords.y);

  if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y)) {
    return BLANK_TILE;
  }

  if (!inRange(set.ranges, z, x, y)) {
    return BLANK_TILE;
  }

  const pathSet = tileSetId.replace(",", "-");
  return `${TILES_BASE_URL}/${pathSet}/${z}/${z},${y},${x}.jpg`;
}

/** TileLayer com URL GTADB `{z}/{z},{y},{x}.jpg`. */
export function createGtaTileLayer(tileSetId) {
  const set = TILE_SETS[tileSetId];
  const maxNativeZoom = set?.maxNativeZoom ?? 6;

  const layer = L.tileLayer("", {
    tileSize: TILE_SIZE,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    minNativeZoom: 0,
    maxNativeZoom,
    noWrap: true,
    attribution: ATTRIBUTION,
    errorTileUrl: BLANK_TILE,
    className: `tiles-${tileSetId.replace(",", "-")}`,
    // Mantém mais tiles em volta da tela: voltar/arrastar não recarrega nada.
    keepBuffer: 6,
    // Não baixa tiles de níveis intermediários durante a animação de zoom.
    updateWhenZooming: false,
    updateInterval: 100,
  });

  layer.getTileUrl = (coords) => buildTileUrl(tileSetId, coords);

  // Nitidez: o Leaflet arredonda o nível dos tiles (2,4 → nível 2, ampliado 1,3×, borrado).
  // Aqui o arredondamento sobe um pouco antes (≥ x,25 usa o nível seguinte, reduzido),
  // então a imagem nunca é ampliada mais que ~1,19×.
  const SHARPNESS_BIAS = 0.25;
  const baseSetView = layer._setView;
  const baseClampZoom = layer._clampZoom;
  let rawZoom = null;
  layer._setView = function (center, zoom, noPrune, noUpdate) {
    rawZoom = zoom;
    try {
      return baseSetView.call(this, center, zoom, noPrune, noUpdate);
    } finally {
      rawZoom = null;
    }
  };
  layer._clampZoom = function (zoom) {
    if (rawZoom !== null && zoom === Math.round(rawZoom)) {
      return baseClampZoom.call(this, Math.round(rawZoom + SHARPNESS_BIAS));
    }
    return baseClampZoom.call(this, zoom);
  };

  // Erro passageiro (rede, CDN, servidor reiniciando): tenta de novo algumas vezes
  // em vez de deixar o tile em branco até o próximo zoom.
  const MAX_RETRIES = 3;
  layer.on("tileerror", (event) => {
    const { tile, coords } = event;
    const attempt = (tile._retries || 0) + 1;
    if (attempt > MAX_RETRIES) return;
    tile._retries = attempt;
    setTimeout(() => {
      if (!tile.isConnected) return; // tile já foi descartado pelo mapa
      tile.src = buildTileUrl(tileSetId, coords);
    }, 800 * attempt);
  });

  return layer;
}
