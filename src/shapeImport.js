/**
 * Lê formas de um arquivo SVG, GeoJSON ou regions.json e devolve anéis [x, y]
 * com o y para cima. A posição e o tamanho finais são ajustados no mapa.
 */
import { simplifyRing } from "./regionGeometry.js";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const SVG_NS = "http://www.w3.org/2000/svg";
const SAMPLES = 600;

/** Só atributos de geometria são copiados: scripts e eventos do arquivo nunca rodam. */
const SHAPE_ATTRS = {
  path: ["d"],
  polygon: ["points"],
  polyline: ["points"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
};
const IGNORED_PARENTS = "defs, clipPath, mask, pattern, symbol, marker";

/** Percorre o traço e devolve um anel por subcaminho. */
function sample(shape, matrix) {
  const length = shape.getTotalLength();
  if (!length) return [];
  const step = length / SAMPLES;
  const rings = [[]];
  let previous = null;
  for (let i = 0; i <= SAMPLES; i++) {
    const point = shape.getPointAtLength(Math.min(length, i * step));
    // Dentro de um subcaminho a distância nunca passa do passo: um salto é outra forma.
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) > step * 1.5) {
      rings.push([]);
    }
    previous = point;
    const moved = matrix ? point.matrixTransform(matrix) : point;
    rings.at(-1).push([moved.x, -moved.y]); // no SVG o y cresce para baixo
  }
  return rings;
}

function parseSvg(text) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  if (doc.querySelector("parsererror")) throw new Error("SVG inválido.");

  const stage = document.createElementNS(SVG_NS, "svg");
  stage.setAttribute("style", "position:absolute;width:0;height:0;visibility:hidden");
  document.body.append(stage);
  try {
    const rings = [];
    for (const source of doc.querySelectorAll(Object.keys(SHAPE_ATTRS).join(","))) {
      if (source.closest(IGNORED_PARENTS)) continue;
      const shape = document.createElementNS(SVG_NS, source.localName);
      for (const name of SHAPE_ATTRS[source.localName]) {
        if (source.hasAttribute(name)) shape.setAttribute(name, source.getAttribute(name));
      }
      const transforms = [];
      for (let node = source; node; node = node.parentElement) {
        if (node.hasAttribute("transform")) transforms.unshift(node.getAttribute("transform"));
      }
      const group = document.createElementNS(SVG_NS, "g");
      group.setAttribute("transform", transforms.join(" "));
      group.append(shape);
      stage.replaceChildren(group);
      rings.push(...sample(shape, group.transform.baseVal.consolidate()?.matrix));
    }
    return rings;
  } finally {
    stage.remove();
  }
}

/** Anéis externos de GeoJSON (buracos são ignorados) ou do formato do regions.json. */
function parseJson(text) {
  const rings = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    if (node.type === "Polygon") rings.push(node.coordinates?.[0]);
    else if (node.type === "MultiPolygon") node.coordinates?.forEach((p) => rings.push(p?.[0]));
    else if (Array.isArray(node.polygons)) rings.push(...node.polygons);
    else walk(node.features ?? node.geometries ?? node.geometry);
  };
  walk(JSON.parse(text));
  return rings.map((ring) =>
    (Array.isArray(ring) ? ring : []).map((p) => [Number(p?.[0]), Number(p?.[1])]),
  );
}

export async function readShapeFile(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error("Arquivo grande demais (máximo 2 MB).");
  const text = await file.text();
  const isSvg = /\.svg$/i.test(file.name) || text.trimStart().startsWith("<");
  const parsed = isSvg ? parseSvg(text) : parseJson(text);

  const all = parsed.flat().filter((p) => p.every(Number.isFinite));
  if (!all.length) throw new Error("Nenhuma forma encontrada no arquivo.");
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const size = Math.max(
    xs.reduce((a, b) => Math.max(a, b)) - xs.reduce((a, b) => Math.min(a, b)),
    ys.reduce((a, b) => Math.max(a, b)) - ys.reduce((a, b) => Math.min(a, b)),
  );

  const rings = parsed
    .map((ring) => ring.filter((p) => p.every(Number.isFinite)))
    // Menos pontos: o contorno continua editável no mapa.
    .map((ring) => simplifyRing(ring, size / 400))
    .filter((ring) => ring.length >= 3);
  if (!rings.length) throw new Error("Nenhuma área fechada encontrada no arquivo.");
  return rings;
}
