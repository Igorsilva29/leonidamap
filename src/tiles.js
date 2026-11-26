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
  });

  layer.getTileUrl = (coords) => buildTileUrl(tileSetId, coords);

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
