import L from "leaflet";
import seedMarkers from "./data/markers.json";
import {
  MARKER_TYPES,
  coerceField,
  defaultsFor,
  displayValue,
  getMarkerType,
} from "./markerTypes.js";
import { isMarkerImagePath } from "./markerImages.js";

const STORAGE_KEY = "leonidamap.markers.v1";
const SAVE_ENDPOINT = "/__save-markers";
const ICON_PANE = "markerIcons";
const HOVER_PANE = "markerIconsHover";

/** Última versão do markers.json (atualizada via HMR depois de salvar). */
let seed = seedMarkers;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function newId(typeId) {
  return `${typeId}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Normaliza um item vindo do JSON/localStorage; descarta o que não for válido. */
function normalize(raw, taken) {
  const type = getMarkerType(raw?.type);
  if (!type) return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  let id = raw.id ? String(raw.id) : newId(type.id);
  while (taken.has(id)) id = newId(type.id);
  taken.add(id);

  const item = { id, type: type.id, x, y };
  for (const field of type.fields)
    item[field.key] = coerceField(field, raw[field.key]);
  // Local escolhido à mão (id de um nome). Sem o campo, o local é automático.
  if (typeof raw.place === "string" && raw.place) item.place = raw.place;
  return item;
}

function normalizeAll(list) {
  const taken = new Set();
  return (Array.isArray(list) ? list : [])
    .map((raw) => normalize(raw, taken))
    .filter(Boolean);
}

function loadStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeAll(parsed) : null;
  } catch {
    return null;
  }
}

function markerIcon(item, { selected = false } = {}) {
  const type = getMarkerType(item.type);
  return L.divIcon({
    className: `map-marker map-marker--${item.type}${selected ? " is-selected" : ""}`,
    html: `<img class="map-marker__icon" src="${type.icon}" alt="" draggable="false" style="--marker-size:${type.iconWidth ?? 30}px" />`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function popupHtml(item, place) {
  const type = getMarkerType(item.type);
  const title = item.name || type.label;
  const imageField = type.fields.find((field) => field.input === "image");
  const imagePath = imageField ? item[imageField.key] : "";
  const image = isMarkerImagePath(imagePath)
    ? `<a class="marker-popup__image" href="${escapeHtml(imagePath)}" target="_blank" rel="noopener">` +
      `<img src="${escapeHtml(imagePath)}" alt="${escapeHtml(title)}" loading="lazy" /></a>`
    : "";
  const rows = type.fields
    .filter((field) => field.key !== "name" && field.input !== "image")
    .map((field) => {
      const text = displayValue(field, item[field.key]);
      return `<dt>${escapeHtml(field.label)}</dt><dd>${text ? escapeHtml(text) : "—"}</dd>`;
    });
  rows.push(
    `<dt>Local</dt><dd>${place?.text ? escapeHtml(place.text) : "—"}</dd>`,
    `<dt>Coordenadas</dt><dd>${Math.round(item.x)}, ${Math.round(item.y)}</dd>`,
  );
  return (
    `<div class="marker-popup">` +
    image +
    `<div class="marker-popup__type">${escapeHtml(type.label)}</div>` +
    `<div class="marker-popup__title">${escapeHtml(title)}</div>` +
    `<dl>${rows.join("")}</dl></div>`
  );
}

/**
 * Gerenciador de marcadores (carros etc.): camada no mapa, popup, edição
 * (arrastar / editar / criar), filtro por tipo e salvamento no markers.json.
 */
export function createMarkerManager(map) {
  // Painel próprio, acima do painel padrão de marcadores (600) onde ficam os nomes:
  // os ícones sempre ficam por cima de tudo (nomes e mapa), em qualquer zoom.
  const iconPane = map.createPane(ICON_PANE);
  iconPane.style.zIndex = "650";
  // Com o mouse em cima, o ícone passa para esta camada: acima dos demais ícones, abaixo do popup (700).
  const hoverPane = map.createPane(HOVER_PANE);
  hoverPane.style.zIndex = "660";

  const layer = L.layerGroup().addTo(map);
  const stored = loadStored();
  let items = stored || normalizeAll(seed);
  /** Há edições que ainda não foram salvas no projeto. */
  let dirty = Boolean(stored);
  /** @type {Map<string, L.Marker>} */
  const markers = new Map();
  const hiddenTypes = new Set();
  let editing = false;
  let selectedId = null;
  let currentZoom = map.getZoom();
  /** @type {(item: object) => {text: string}} */
  let resolvePlace = () => ({ text: "" });

  let placing = false;
  /** @type {((pos: {x:number,y:number}) => void) | null} */
  let onPlace = null;
  /** @type {L.Marker | null} */
  let draftMarker = null;

  /** @type {Array<(item: object|null) => void>} */
  const selectListeners = [];
  /** @type {Array<() => void>} */
  const changeListeners = [];

  const popup = L.popup({
    className: "marker-popup-wrap",
    offset: [0, -16],
    closeButton: true,
    autoPanPadding: [40, 40],
  });

  function emitChange() {
    for (const cb of changeListeners) cb();
  }

  function getSelected() {
    return items.find((item) => item.id === selectedId) || null;
  }

  function emitSelect() {
    for (const cb of selectListeners) cb(getSelected());
  }

  function persist() {
    dirty = true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toJSON()));
  }

  function rebuildMarker(item) {
    const existing = markers.get(item.id);
    if (existing) {
      layer.removeLayer(existing);
      markers.delete(item.id);
    }

    const marker = L.marker([item.y, item.x], {
      icon: markerIcon(item, { selected: item.id === selectedId }),
      pane: ICON_PANE,
      draggable: editing,
      keyboard: false,
      zIndexOffset: 1000,
      bubblingMouseEvents: false,
    });

    marker.on("click", () => {
      if (editing) {
        popup.close();
        select(item.id);
        return;
      }
      popup
        .setLatLng(marker.getLatLng())
        .setContent(popupHtml(item, resolvePlace(item)))
        .openOn(map);
    });

    marker.on("dragend", () => {
      const { lat: y, lng: x } = marker.getLatLng();
      item.x = +x.toFixed(1);
      item.y = +y.toFixed(1);
      persist();
      emitChange();
    });

    // O elemento do ícone é recriado a cada "add": reaplica o estado de zoom.
    marker.on("add", () => applyZoomState(marker, item));

    // Mouse em cima: o ícone vai para a camada mais alta (acima dos nomes); ao sair, volta.
    marker.on("mouseover", () => {
      const el = marker.getElement();
      if (el && el.parentNode !== hoverPane) hoverPane.appendChild(el);
    });
    marker.on("mouseout", () => {
      const el = marker.getElement();
      if (el && el.parentNode === hoverPane) iconPane.appendChild(el);
    });

    markers.set(item.id, marker);
    if (!hiddenTypes.has(item.type)) layer.addLayer(marker);
    return marker;
  }

  /** Zoom em que o ícone passa a aparecer (por tipo); sem valor = sempre. */
  function isTooFar(item, zoom) {
    if (editing) return false; // na edição aparecem sempre, para poder marcar/editar
    const minZoom = getMarkerType(item.type)?.minZoom;
    return typeof minZoom === "number" && zoom < minZoom;
  }

  function applyZoomState(marker, item, zoom = currentZoom) {
    const hidden = isTooFar(item, zoom);
    marker.getElement()?.classList.toggle("is-zoom-hidden", hidden);
    if (
      hidden &&
      popup.isOpen() &&
      popup.getLatLng()?.equals(marker.getLatLng())
    ) {
      popup.close();
    }
  }

  function refreshZoomState(zoom = map.getZoom()) {
    currentZoom = zoom;
    for (const item of items) {
      const marker = markers.get(item.id);
      if (marker) applyZoomState(marker, item, zoom);
    }
  }

  // `zoomanim` começa o fade junto com a animação do zoom.
  map.on("zoomanim", (e) => refreshZoomState(e.zoom));
  map.on("zoomend", () => refreshZoomState());

  function rebuildAll() {
    layer.clearLayers();
    markers.clear();
    for (const item of items) rebuildMarker(item);
  }

  function select(id) {
    const previous = selectedId;
    selectedId = id;
    for (const item of items) {
      if (item.id === previous || item.id === id) rebuildMarker(item);
    }
    emitSelect();
  }

  function add(typeId, values = {}) {
    const type = getMarkerType(typeId);
    if (!type) return null;
    const item = normalize(
      { ...defaultsFor(type), ...values, type: type.id, id: newId(type.id) },
      new Set(items.map((entry) => entry.id)),
    );
    if (!item) return null;
    items.push(item);
    rebuildMarker(item);
    persist();
    select(item.id);
    emitChange();
    return item;
  }

  function updateSelected(patch) {
    const item = getSelected();
    if (!item) return null;
    const type = getMarkerType(item.type);
    for (const field of type.fields) {
      if (field.key in patch)
        item[field.key] = coerceField(field, patch[field.key]);
    }
    if ("place" in patch) {
      if (patch.place) item.place = String(patch.place);
      else delete item.place;
    }
    if ("x" in patch && Number.isFinite(Number(patch.x)))
      item.x = +Number(patch.x).toFixed(1);
    if ("y" in patch && Number.isFinite(Number(patch.y)))
      item.y = +Number(patch.y).toFixed(1);
    rebuildMarker(item);
    persist();
    emitChange();
    return item;
  }

  function removeSelected() {
    const item = getSelected();
    if (!item) return;
    const marker = markers.get(item.id);
    if (marker) layer.removeLayer(marker);
    markers.delete(item.id);
    items = items.filter((entry) => entry.id !== item.id);
    selectedId = null;
    persist();
    emitChange();
    emitSelect();
  }

  function setEditing(next) {
    editing = Boolean(next);
    popup.close();
    document.body.classList.toggle("is-marker-editing", editing);
    if (!editing) {
      stopPlacing();
      clearDraft();
      selectedId = null;
    }
    for (const item of items) rebuildMarker(item);
    if (!editing) emitSelect();
  }

  function setTypeVisible(typeId, visible) {
    if (visible) hiddenTypes.delete(typeId);
    else hiddenTypes.add(typeId);
    for (const item of items) {
      if (item.type !== typeId) continue;
      const marker = markers.get(item.id);
      if (!marker) continue;
      if (visible) layer.addLayer(marker);
      else layer.removeLayer(marker);
    }
    if (!visible) popup.close();
  }

  function countByType(typeId) {
    return items.filter((item) => item.type === typeId).length;
  }

  let pendingFocus = null;

  function focus(id) {
    const target = items.find((item) => item.id === id);
    if (!target) return;

    map.stop();
    if (pendingFocus) map.off("moveend", pendingFocus);
    popup.close();

    pendingFocus = () => {
      pendingFocus = null;
      const item = items.find((entry) => entry.id === id);
      if (!item) return;
      if (editing) select(id);
      else
        popup
          .setLatLng([item.y, item.x])
          .setContent(popupHtml(item, resolvePlace(item)))
          .openOn(map);
    };

    map.once("moveend", pendingFocus);
    map.flyTo([target.y, target.x], Math.max(map.getZoom(), 4), {
      duration: 0.8,
    });
  }

  // --- Posicionar no mapa -------------------------------------------------
  function startPlacing(callback) {
    placing = true;
    onPlace = callback;
    document.body.classList.add("is-label-placing");
  }

  function stopPlacing() {
    placing = false;
    onPlace = null;
    document.body.classList.remove("is-label-placing");
  }

  /** Clique no mapa vazio (fora de marcadores) com o modo de edição ligado. */
  let mapClickListener = null;

  map.on("click", (e) => {
    const pos = { x: +e.latlng.lng.toFixed(1), y: +e.latlng.lat.toFixed(1) };
    if (placing) {
      const callback = onPlace;
      stopPlacing();
      callback?.(pos);
    } else if (editing) {
      mapClickListener?.(pos);
    }
  });

  /** Pré-visualização (arrastável) do marcador ainda não criado. */
  function setDraft(typeId, pos, onMove) {
    const type = getMarkerType(typeId);
    if (!type) return;
    // Trocou o tipo: recria o pin com o ícone do novo tipo.
    if (draftMarker && draftMarker._typeId !== typeId) clearDraft();
    if (!draftMarker) {
      draftMarker = L.marker([pos.y, pos.x], {
        icon: markerIcon({ type: typeId }),
        pane: ICON_PANE,
        draggable: true,
        keyboard: false,
        opacity: 0.75,
        zIndexOffset: 1100,
      }).addTo(map);
      draftMarker._typeId = typeId;
      draftMarker.on("dragend", () => {
        const { lat: y, lng: x } = draftMarker.getLatLng();
        onMove?.({ x: +x.toFixed(1), y: +y.toFixed(1) });
      });
    } else {
      draftMarker.setLatLng([pos.y, pos.x]);
    }
  }

  function clearDraft() {
    if (draftMarker) {
      draftMarker.remove();
      draftMarker = null;
    }
  }

  // --- Persistência -------------------------------------------------------
  function toJSON() {
    return items.map((item) => ({ ...item }));
  }

  function downloadJSON() {
    const blob = new Blob([JSON.stringify(toJSON(), null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "markers.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Grava src/data/markers.json via servidor de desenvolvimento do Vite. */
  async function saveToProject() {
    let response;
    try {
      response = await fetch(SAVE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toJSON()),
      });
    } catch {
      return {
        ok: false,
        message: "Servidor de desenvolvimento indisponível.",
      };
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
    emitChange();
    return {
      ok: true,
      message: `${items.length} marcadores salvos em markers.json.`,
    };
  }

  function resetToSeed() {
    localStorage.removeItem(STORAGE_KEY);
    items = normalizeAll(seed);
    dirty = false;
    selectedId = null;
    rebuildAll();
    emitChange();
    emitSelect();
  }

  rebuildAll();

  // Depois de salvar, o Vite avisa que o JSON mudou: só atualiza a base, sem recarregar a página.
  if (import.meta.hot) {
    import.meta.hot.accept("./data/markers.json", (mod) => {
      if (mod?.default) seed = mod.default;
    });
  }

  return {
    layer,
    types: MARKER_TYPES,
    getItems: () => items.slice(),
    getSelected,
    select,
    add,
    updateSelected,
    removeSelected,
    setEditing,
    isEditing: () => editing,
    resetToSeed,
    setTypeVisible,
    countByType,
    focus,
    setPlaceResolver(fn) {
      resolvePlace = fn;
    },
    getPlace: (item) => resolvePlace(item),
    startPlacing,
    stopPlacing,
    isPlacing: () => placing,
    setDraft,
    clearDraft,
    isDirty: () => dirty,
    downloadJSON,
    saveToProject,
    onMapClick(cb) {
      mapClickListener = cb;
    },
    onSelect(cb) {
      selectListeners.push(cb);
    },
    onChange(cb) {
      changeListeners.push(cb);
    },
  };
}
