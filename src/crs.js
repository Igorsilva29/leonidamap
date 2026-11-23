import L from "leaflet";
import { WORLD_HALF, ZOOM0_SCALE } from "./config.js";

/**
 * Projection identidade: lat = y (norte), lng = x (leste), em metros RAGE.
 * Redefine bounds para ±16384 m (LonLat padrão é ±180/±90 e corta as tiles).
 */
const GtaProjection = L.extend({}, L.Projection.LonLat, {
  bounds: L.bounds([-WORLD_HALF, -WORLD_HALF], [WORLD_HALF, WORLD_HALF]),
});

/**
 * CRS alinhado às tiles GTADB:
 * px = (x + 16384) / 32 · 2^z
 * py = (16384 − y) / 32 · 2^z
 *
 * Use L.latLng(y, x) com x/y em metros.
 */
export const GtaCRS = L.extend({}, L.CRS.Simple, {
  projection: GtaProjection,
  transformation: new L.Transformation(
    ZOOM0_SCALE,
    WORLD_HALF * ZOOM0_SCALE,
    -ZOOM0_SCALE,
    WORLD_HALF * ZOOM0_SCALE,
  ),
  infinite: false,
});
