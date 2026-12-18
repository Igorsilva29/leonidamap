import L from "leaflet";
import seedRegions from "./data/regions.json";
import { flatName } from "./labels.js";
import {
  boundsOf,
  pickRegion,
  pointInPolygon,
  polygonArea,
  transformRings,
} from "./regionGeometry.js";

const STORAGE_KEY = "leonidamap.regions.v1";
const SAVE_ENDPOINT = "/__save-regions";
const PANE = "regions";
/** Distância (px) para grudar num vértice vizinho ou fechar o contorno. */
const SNAP_PX = 10;

export const REGION_COLORS = {
  county: "#ffd166",
  city: "#ff6fb5",
  area: "#9be37a",
  district: "#c9a7ff",
  key: "#f0d48a",
  water: "#7ec8dc",
};

/** Última versão do regions.json (atualizada via HMR depois de salvar). */
let seed = seedRegions;

const round = (value) => +value.toFixed(1);
const toPoint = (latlng) => [round(latlng.lng), round(latlng.lat)];
const toLatLng = ([x, y]) => L.latLng(y, x);

/** [{ id: <id do nome>, polygons: [ [[x,y], …], … ] }] */
function normalizeAll(list) {
  const byId = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const polygons = (Array.isArray(raw?.polygons) ? raw.polygons : [])
      .map((ring) =>
        (Array.isArray(ring) ? ring : [])
          .map((p) => [Number(p?.[0]), Number(p?.[1])])
          .filter((p) => p.every(Number.isFinite)),
      )
      .filter((ring) => ring.length >= 3);
    if (raw?.id && polygons.length) byId.set(String(raw.id), { id: String(raw.id), polygons });
  }
  return [...byId.values()];
}

function loadStored() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(parsed) ? normalizeAll(parsed) : null;
  } catch {
    return null;
  }
}

/**
 * Contornos de condados / cidades / bairros: destaque ao passar o mouse e edição
 * (desenhar, mover vértices, salvar no regions.json). Cada contorno usa o id de
 * um nome do labels.json, de onde vêm o texto, o tipo e o zoom.
 */
export function createRegionManager(map, { labels }) {
  // Acima das tiles (200), abaixo dos nomes (600) e ícones (650).
  map.createPane(PANE).style.zIndex = "350";

  /** Camada de visualização (ligada/desligada pelo botão "Regiões"). */
  const layer = L.layerGroup().addTo(map);
  const hoverLayer = L.layerGroup().addTo(layer);
  const focusLayer = L.layerGroup().addTo(layer);
  const editLayer = L.layerGroup().addTo(map);

  const stored = loadStored();
  let items = stored || normalizeAll(seed);
  let dirty = Boolean(stored);

  let editing = false;
  let selectedId = null;
  let hoveredId = null;
  let lastLatLng = null;
  /** Pontos do contorno em desenho (null = não está desenhando). */
  let drawing = null;
  let cursor = null;
  let draftLine = null;
  /** Anéis importados sendo posicionados (null = nenhum). */
  let imported = null;

  const listeners = [];
  const emit = () => listeners.forEach((cb) => cb());

  const tooltip = L.tooltip({ direction: "top", offset: [0, -12], className: "region-tooltip" });

  const getRegion = (id) => items.find((item) => item.id === id) || null;
  const getLabel = (id) => labels.getItems().find((item) => item.id === id) || null;

  /** Regiões (com nome existente) que contêm o ponto. */
  function candidatesAt(point) {
    const byId = new Map(labels.getItems().map((item) => [item.id, item]));
    const found = [];
    for (const region of items) {
      const label = byId.get(region.id);
      if (!label) continue;
      const hits = region.polygons.filter((ring) => pointInPolygon(point, ring));
      if (!hits.length) continue;
      found.push({
        id: region.id,
        label,
        area: region.polygons.reduce((sum, ring) => sum + polygonArea(ring), 0),
        minZoom: labels.getZoomRange(label).min,
      });
    }
    return found;
  }

  /** Nomes cujos contornos contêm o ponto, do menor para o maior. */
  function labelsAt(x, y) {
    return candidatesAt([x, y])
      .sort((a, b) => a.area - b.area)
      .map((candidate) => candidate.label);
  }

  // Contorno tracejado, sem preenchimento, numa cor única (teste).
  const OUTLINE_COLOR = "#fff";

  // Espessura e traço são os de OUTLINE_REF_ZOOM e crescem/encolhem junto com o mapa,
  // então o contorno tem sempre a mesma aparência que no zoom 2.75.
  const OUTLINE_REF_ZOOM = 2.75;
  const OUTLINE_DASH = [10, 7];

  function outlineStyle(baseWeight, zoom = map.getZoom()) {
    const k = 2 ** (zoom - OUTLINE_REF_ZOOM);
    return {
      weight: baseWeight * k,
      dashArray: OUTLINE_DASH.map((n) => n * k).join(" "),
    };
  }

  function drawOutline(group, region, kind, { weight = 3 } = {}) {
    for (const ring of region.polygons) {
      const poly = L.polygon(ring.map(toLatLng), {
        pane: PANE,
        interactive: false,
        lineCap: "butt",
        fill: false,
        color: REGION_COLORS[kind] || OUTLINE_COLOR,
        className: "region-shape",
        ...outlineStyle(weight),
      }).addTo(group);
      poly._baseWeight = weight;
    }
  }

  function rescaleOutlines() {
    for (const group of [hoverLayer, focusLayer, editLayer]) {
      group.eachLayer((poly) => {
        if (poly._baseWeight) poly.setStyle(outlineStyle(poly._baseWeight));
      });
    }
  }
  map.on("zoomend", rescaleOutlines);

  // --- Hover ---------------------------------------------------------------
  function clearHover() {
    hoveredId = null;
    hoverLayer.clearLayers();
    tooltip.remove();
  }

  function updateHover(latlng = lastLatLng) {
    if (editing || !latlng || !map.hasLayer(layer)) return clearHover();
    const best = pickRegion(candidatesAt(toPoint(latlng)), map.getZoom());
    if (!best) return clearHover();

    if (best.id !== hoveredId) {
      hoveredId = best.id;
      hoverLayer.clearLayers();
      drawOutline(hoverLayer, getRegion(best.id), best.label.kind);
      const text = document.createElement("span");
      text.textContent = flatName(best.label.name);
      tooltip.setContent(text);
    }
    tooltip.setLatLng(latlng);
    if (!map.hasLayer(tooltip)) tooltip.addTo(map);
  }

  // --- Destaque vindo do painel Explorar -----------------------------------
  function clearFocus() {
    focusLayer.clearLayers();
  }

  /** Destaca e enquadra o contorno. Devolve false se não deu (sem contorno ou editando). */
  function focus(id) {
    clearFocus();
    const region = getRegion(id);
    const label = getLabel(id);
    if (editing || !region || !label) return false;

    drawOutline(focusLayer, region, label.kind);

    const bounds = L.latLngBounds(region.polygons.flat().map(toLatLng));
    const left = window.innerWidth > 640 ? 360 : 40;
    map.flyToBounds(bounds, {
      paddingTopLeft: [left, 60],
      paddingBottomRight: [60, 60],
      maxZoom: 5,
      duration: 0.8,
    });
    return true;
  }

  // --- Edição --------------------------------------------------------------
  /** Gruda no vértice mais próximo de outro contorno (bordas vizinhas coincidem). */
  function snap(latlng, ignoreRing = null) {
    const target = map.latLngToContainerPoint(latlng);
    let best = null;
    let bestDistance = SNAP_PX;
    for (const region of items) {
      for (const ring of region.polygons) {
        if (ring === ignoreRing) continue;
        for (const point of ring) {
          const distance = target.distanceTo(map.latLngToContainerPoint(toLatLng(point)));
          if (distance <= bestDistance) {
            best = point;
            bestDistance = distance;
          }
        }
      }
    }
    return best ? [...best] : toPoint(latlng);
  }

  function handle(point, className) {
    return L.marker(toLatLng(point), {
      icon: L.divIcon({ className: `region-handle ${className}`, iconSize: [12, 12] }),
      draggable: true,
      keyboard: false,
      zIndexOffset: 2000,
      bubblingMouseEvents: false,
    }).addTo(editLayer);
  }

  function addHandles(region) {
    region.polygons.forEach((ring, ringIndex) => {
      ring.forEach((point, index) => {
        const vertex = handle(point, "region-handle--vertex");
        vertex.on("dragend", (e) => {
          const latlng = vertex.getLatLng();
          ring[index] = e.target._noSnap ? toPoint(latlng) : snap(latlng, ring);
          commit();
        });
        vertex.on("drag", (e) => {
          vertex._noSnap = Boolean(e.originalEvent?.altKey);
        });
        // Botão direito: remove o ponto (sobrando menos de 3, o contorno some).
        vertex.on("contextmenu", () => {
          ring.splice(index, 1);
          if (ring.length < 3) region.polygons.splice(ringIndex, 1);
          if (!region.polygons.length) items = items.filter((item) => item !== region);
          commit();
        });

        // Ponto no meio da aresta: arrastar cria um vértice novo.
        const next = ring[(index + 1) % ring.length];
        const middle = handle([(point[0] + next[0]) / 2, (point[1] + next[1]) / 2], "region-handle--mid");
        middle.on("dragend", () => {
          ring.splice(index + 1, 0, snap(middle.getLatLng(), ring));
          commit();
        });
      });
    });
  }

  function renderDraft() {
    draftLine?.remove();
    draftLine = null;
    if (!drawing?.length) return;
    const points = cursor ? [...drawing, cursor] : drawing;
    draftLine = L.polyline(points.map(toLatLng), {
      pane: PANE,
      interactive: false,
      color: "#fff",
      weight: 2,
      dashArray: "6 6",
    }).addTo(editLayer);
  }

  function renderEditing() {
    editLayer.clearLayers();
    draftLine = null;
    if (!editing) return;
    const kinds = new Map(labels.getItems().map((item) => [item.id, item.kind]));
    for (const region of items) {
      drawOutline(editLayer, region, kinds.get(region.id), { weight: region.id === selectedId ? 2.5 : 1.5 });
    }
    if (imported) {
      addImportControls();
    } else if (drawing) {
      for (const point of drawing) {
        L.circleMarker(toLatLng(point), { pane: PANE, interactive: false, radius: 4, color: "#fff" }).addTo(editLayer);
      }
      renderDraft();
    } else {
      const region = getRegion(selectedId);
      if (region) addHandles(region);
    }
  }

  // --- Forma importada: mover / redimensionar / girar ------------------------
  function addImportControls() {
    const shapes = imported.map((ring) =>
      L.polygon(ring.map(toLatLng), {
        pane: PANE,
        interactive: false,
        color: "#fff",
        weight: 2,
        dashArray: "6 6",
        fillOpacity: 0.2,
      }).addTo(editLayer),
    );
    const box = boundsOf(imported);
    const { center } = box;
    const controls = [
      {
        kind: "move",
        at: center,
        title: "Arraste para mover",
        change: (point) => ({ to: point }),
      },
      {
        kind: "scale",
        at: [box.maxX, box.minY],
        title: "Arraste para redimensionar",
        change: (point, start) => ({
          scale: Math.max(
            0.05,
            Math.hypot(point[0] - center[0], point[1] - center[1]) /
              Math.hypot(start[0] - center[0], start[1] - center[1] || 1),
          ),
        }),
      },
      {
        kind: "rotate",
        at: [center[0], box.maxY],
        title: "Arraste para girar",
        change: (point, start) => ({
          angle:
            Math.atan2(point[1] - center[1], point[0] - center[0]) -
            Math.atan2(start[1] - center[1], start[0] - center[0]),
        }),
      },
    ];

    for (const control of controls) {
      const marker = handle(control.at, `region-handle--${control.kind}`);
      marker.getElement().title = control.title;
      let next = null;
      marker.on("drag", () => {
        const point = toPoint(marker.getLatLng());
        next = transformRings(imported, { center, ...control.change(point, control.at) });
        next.forEach((ring, i) => shapes[i].setLatLngs(ring.map(toLatLng)));
      });
      marker.on("dragend", () => {
        if (next) imported = next;
        renderEditing();
      });
    }
  }

  /** Coloca a forma no centro da tela, ocupando cerca de metade dela. */
  function startImport(rings) {
    if (!editing || !selectedId) return;
    cancelDrawing();
    const view = map.getBounds();
    const box = boundsOf(rings);
    const size = Math.max(box.maxX - box.minX, box.maxY - box.minY) || 1;
    const room =
      Math.min(view.getEast() - view.getWest(), view.getNorth() - view.getSouth()) * 0.5;
    imported = transformRings(rings, {
      center: box.center,
      to: toPoint(map.getCenter()),
      scale: room / size,
    });
    renderEditing();
    emit();
  }

  function cancelImport() {
    if (!imported) return;
    imported = null;
    renderEditing();
    emit();
  }

  function confirmImport() {
    if (!imported) return;
    let region = getRegion(selectedId);
    if (!region) {
      region = { id: selectedId, polygons: [] };
      items.push(region);
    }
    region.polygons.push(...imported.map((ring) => ring.map(([x, y]) => [round(x), round(y)])));
    imported = null;
    commit();
  }

  function persist() {
    dirty = true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }

  function commit() {
    persist();
    renderEditing();
    emit();
  }

  function select(id) {
    if (id !== selectedId) {
      cancelDrawing();
      cancelImport();
    }
    selectedId = id || null;
    renderEditing();
    emit();
  }

  function startDrawing() {
    if (!editing || !selectedId) return;
    drawing = [];
    cursor = null;
    map.doubleClickZoom.disable();
    renderEditing();
    emit();
  }

  function stopDrawing() {
    drawing = null;
    cursor = null;
    // Reativa só depois do evento atual, senão o duplo clique que fecha também dá zoom.
    setTimeout(() => {
      if (!drawing) map.doubleClickZoom.enable();
    }, 0);
  }

  function cancelDrawing() {
    if (!drawing) return;
    stopDrawing();
    renderEditing();
    emit();
  }

  function finishDrawing() {
    if (!drawing || drawing.length < 3) return false;
    let region = getRegion(selectedId);
    if (!region) {
      region = { id: selectedId, polygons: [] };
      items.push(region);
    }
    region.polygons.push(drawing);
    stopDrawing();
    commit();
    return true;
  }

  function undoPoint() {
    if (!drawing?.length) return;
    drawing.pop();
    renderEditing();
    emit();
  }

  function removeSelected() {
    cancelDrawing();
    items = items.filter((item) => item.id !== selectedId);
    commit();
  }

  function relink(newId) {
    const region = getRegion(selectedId);
    if (!region || !newId || newId === region.id) return;
    cancelDrawing();
    cancelImport();
    const target = getRegion(newId);
    if (target) {
      target.polygons.push(...region.polygons);
      items = items.filter((item) => item !== region);
    } else {
      region.id = newId;
    }
    selectedId = newId;
    commit();
  }

  function setEditing(next) {
    editing = Boolean(next);
    if (!editing) {
      imported = null;
      if (drawing) stopDrawing();
      selectedId = null;
    }
    document.body.classList.toggle("is-region-editing", editing);
    clearHover();
    clearFocus();
    renderEditing();
    emit();
  }

  function addPoint(latlng, noSnap) {
    const target = map.latLngToContainerPoint(latlng);
    const near = (point) => target.distanceTo(map.latLngToContainerPoint(toLatLng(point)));
    if (drawing.length >= 3 && near(drawing[0]) <= SNAP_PX) return finishDrawing();
    // Ignora o segundo clique de um duplo clique.
    if (drawing.length && near(drawing.at(-1)) <= 4) return;
    drawing.push(noSnap ? toPoint(latlng) : snap(latlng));
    renderEditing();
    emit();
  }

  map.on("click", (e) => {
    if (!editing) {
      // Telas de toque não têm hover: o toque destaca.
      lastLatLng = e.latlng;
      updateHover();
      return;
    }
    if (imported) return; // posicionando: clique no mapa não troca a seleção
    if (drawing) {
      addPoint(e.latlng, e.originalEvent?.altKey);
      return;
    }
    const point = toPoint(e.latlng);
    const sizeOf = (region) => region.polygons.reduce((sum, ring) => sum + polygonArea(ring), 0);
    const hit = items
      .filter((region) => region.polygons.some((ring) => pointInPolygon(point, ring)))
      .sort((a, b) => sizeOf(a) - sizeOf(b))[0];
    if (hit) select(hit.id);
  });
  map.on("dblclick", () => finishDrawing());
  map.on("mousemove", (e) => {
    lastLatLng = e.latlng;
    if (drawing) {
      cursor = toPoint(e.latlng);
      renderDraft();
    }
    updateHover();
  });
  map.on("mouseout", () => {
    lastLatLng = null;
    clearHover();
  });
  map.on("zoomend", () => updateHover());
  layer.on("remove", () => clearHover());
  map.on("click", clearFocus);

  // --- Persistência ----------------------------------------------------------
  /** Descarta o rascunho do navegador e volta ao que está no regions.json. */
  function resetToSeed() {
    cancelDrawing();
    imported = null;
    localStorage.removeItem(STORAGE_KEY);
    items = normalizeAll(seed);
    dirty = false;
    clearHover();
    renderEditing();
    emit();
  }

  function downloadJSON() {
    const blob = new Blob([JSON.stringify(items, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "regions.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Grava src/data/regions.json via servidor de desenvolvimento do Vite. */
  async function saveToProject() {
    let response;
    try {
      response = await fetch(SAVE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(items),
      });
    } catch {
      return { ok: false, message: "Servidor de desenvolvimento indisponível." };
    }
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return {
        ok: false,
        message:
          response.status === 404
            ? "Salvar no projeto só funciona com `npm run dev`."
            : text || `Erro ${response.status} ao salvar.`,
      };
    }
    dirty = false;
    localStorage.removeItem(STORAGE_KEY);
    emit();
    return { ok: true, message: `${items.length} contornos salvos em regions.json.` };
  }

  if (import.meta.hot) {
    import.meta.hot.accept("./data/regions.json", (mod) => {
      if (!mod?.default) return;
      seed = mod.default;
      if (dirty || drawing || imported) return;
      items = normalizeAll(seed);
      clearHover();
      renderEditing();
      emit();
    });
  }

  return {
    layer,
    getLabels: () => labels.getItems(),
    getLabel,
    getRegion,
    labelsAt,
    getSelectedId: () => selectedId,
    getDraftSize: () => (drawing ? drawing.length : null),
    select,
    focus,
    clearFocus,
    setEditing,
    isEditing: () => editing,
    startDrawing,
    finishDrawing,
    cancelDrawing,
    undoPoint,
    removeSelected,
    relink,
    getOrphanIds: () => items.filter((item) => !getLabel(item.id)).map((item) => item.id),
    startImport,
    confirmImport,
    cancelImport,
    isImporting: () => imported !== null,
    isDirty: () => dirty,
    resetToSeed,
    downloadJSON,
    saveToProject,
    onChange(cb) {
      listeners.push(cb);
    },
  };
}
