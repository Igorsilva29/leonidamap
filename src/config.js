/** Mundo RAGE: ±16 384 m a partir da origem central. */
export const MAP_SIZE_METERS = 32_768;
export const TILE_SIZE = 256;
/** No zoom 0 a mapa inteira ocupa 1024 px (grade 4×4). */
export const ZOOM0_PIXELS = 1024;
export const ZOOM0_SCALE = ZOOM0_PIXELS / MAP_SIZE_METERS; // 1/32

export const MIN_ZOOM = -0.5;
/** Zoom max Leaflet (upscale além do nativo). */
export const MAX_ZOOM = 8;

export const WORLD_HALF = MAP_SIZE_METERS / 2;

/** Emprise aproximada das terras (metros RAGE: [x, y]). */
export const LANDMASS_BOUNDS = [
  [-9800, -8400],
  [3300, 8400],
];

export const DEFAULT_CENTER = [-2000, 1500]; // [y, x] → L.latLng(y, x)
export const DEFAULT_ZOOM = 2;

/**
 * Base das tiles.
 * Em dev: proxy Vite (`/gtadb-tiles`) — o CDN bloqueia hotlink de localhost.
 * Em prod: espelho próprio (VITE_TILES_BASE_URL).
 * URL: `{base}/{set}/{z}/{z},{y},{x}.jpg`
 */
export const TILES_BASE_URL =
  import.meta.env.VITE_TILES_BASE_URL?.replace(/\/+$/, "") || "/gtadb-tiles";

export const BLANK_TILE =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * Estilo “igual MapGenie” = mapa pause in-game (Day).
 * MapGenie hospeda day/night no CDN deles (proprietário).
 * Aqui usamos o set público `day` do GTADB — mesma família visual (arte © Rockstar,
 * pirâmide de tiles CC BY 4.0 via gtadb.org).
 *
 * Cobertura: maps/maps.js do gtadb.org — [[xMin,yMin],[xMax,yMax]]
 */
export const TILE_SETS = {
  day: {
    id: "day",
    label: "In-game (Day)",
    maxNativeZoom: 6,
    ranges: {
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
  },
};

export const DEFAULT_TILE_SET = "day";

export const ATTRIBUTION =
  'Map: <a href="https://map.gtadb.org" target="_blank" rel="noopener">GTADB Day tiles + landmarks</a> (CC BY 4.0). Artwork © Rockstar Games. Fan project, not affiliated with Rockstar / MapGenie / IGN.';
