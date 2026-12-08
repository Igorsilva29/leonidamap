/** Geometria dos contornos. Pontos são [x, y] em metros RAGE. */

/** Ponto dentro do polígono (ray casting). */
export function pointInPolygon([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function polygonArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  }
  return Math.abs(sum / 2);
}

/** Caixa que envolve todos os anéis. */
export function boundsOf(rings) {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const ring of rings) {
    for (const [x, y] of ring) {
      box.minX = Math.min(box.minX, x);
      box.minY = Math.min(box.minY, y);
      box.maxX = Math.max(box.maxX, x);
      box.maxY = Math.max(box.maxY, y);
    }
  }
  box.center = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
  return box;
}

/** Gira (radianos) e escala em torno de `center`, depois leva o centro para `to`. */
export function transformRings(rings, { center, to = center, scale = 1, angle = 0 }) {
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  return rings.map((ring) =>
    ring.map(([x, y]) => {
      const dx = x - center[0];
      const dy = y - center[1];
      return [to[0] + dx * cos - dy * sin, to[1] + dx * sin + dy * cos];
    }),
  );
}

/** Douglas–Peucker em um anel fechado: remove pontos que quase não mudam o traço. */
export function simplifyRing(ring, tolerance) {
  const last = ring.at(-1);
  const closed =
    ring.length > 1 && Math.hypot(last[0] - ring[0][0], last[1] - ring[0][1]) <= tolerance;
  const open = closed ? ring.slice(0, -1) : ring;
  if (open.length <= 3) return open;

  const reduce = (points) => {
    const a = points[0];
    const b = points.at(-1);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let index = 0;
    let max = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      const d = length
        ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length
        : Math.hypot(p[0] - a[0], p[1] - a[1]);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (max <= tolerance) return [a, b];
    return [...reduce(points.slice(0, index + 1)).slice(0, -1), ...reduce(points.slice(index))];
  };
  const middle = Math.floor(open.length / 2);
  return [
    ...reduce(open.slice(0, middle + 1)).slice(0, -1),
    ...reduce([...open.slice(middle), open[0]]).slice(0, -1),
  ];
}

/**
 * Qual região destacar entre as que contêm o ponto.
 * Candidato: { minZoom, area }. Vence a menor que o zoom atual já "alcançou"
 * (de longe o condado; aproximando, a cidade; depois o bairro). Se nenhuma foi
 * alcançada ainda, vence a maior.
 */
export function pickRegion(candidates, zoom, tolerance = 0.25) {
  if (!candidates.length) return null;
  const bySize = [...candidates].sort((a, b) => a.area - b.area);
  return bySize.find((c) => c.minZoom - tolerance <= zoom) || bySize.at(-1);
}
