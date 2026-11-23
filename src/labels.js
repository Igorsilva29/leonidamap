import L from "leaflet";
import seedLabels from "./data/labels.json";

const STORAGE_KEY = "leonidamap.labels.v1";

export const LABEL_KINDS = [
  { id: "county", label: "Condado" },
  { id: "region", label: "Região / cidade grande" },
  { id: "city", label: "Cidade / vila" },
  { id: "area", label: "Área / parque" },
  { id: "district", label: "Bairro" },
  { id: "key", label: "Key / ilha" },
  { id: "water", label: "Água" },
];

const MIN_ZOOM = {
  county: 0.25,
  region: 0.75,
  city: 1.5,
  area: 1.75,
  key: 2,
  water: 2.25,
  district: 2.75,
};

const Z_INDEX = {
  county: 500,
  region: 400,
  city: 300,
  area: 250,
  district: 200,
  key: 150,
  water: 100,
};

function cloneSeed() {
  return seedLabels.map((item, index) => ({
    id: `seed-${index}`,
    name: item.name,
    kind: item.kind,
    x: item.x,
    y: item.y,
  }));
}

function loadStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map((item, index) => ({
      id: item.id || `local-${index}`,
      name: String(item.name || "Sem nome"),
      kind: item.kind || "city",
      x: Number(item.x),
      y: Number(item.y),
    }));
  } catch {
    return null;
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function labelIcon(item, { selected = false, editing = false } = {}) {
  const selectedClass = selected ? " is-selected" : "";
  const editingClass = editing ? " is-editing" : "";
  return L.divIcon({
    className: `map-label map-label--${item.kind}${selectedClass}${editingClass}`,
    html: `<span class="map-label__text">${escapeHtml(item.name)}</span>`,
    // Área mínima para hit-test no modo edição (o texto real é maior via CSS).
    iconSize: editing ? [48, 20] : [0, 0],
    iconAnchor: editing ? [24, 10] : [0, 0],
  });
}

/**
 * Gerenciador de rótulos com modo de edição (arrastar / editar / criar).
 */
export function createLabelManager(map) {
  const layer = L.layerGroup().addTo(map);
  /** @type {Array<{id:string,name:string,kind:string,x:number,y:number}>} */
  let items = loadStored() || cloneSeed();
  /** @type {Map<string, L.Marker>} */
  const markers = new Map();
  let editing = false;
  let selectedId = null;
  let placing = false;
  /** @type {((item: object|null) => void) | null} */
  let onSelect = null;
  /** @type {(() => void) | null} */
  let onChange = null;

  function emitChange() {
    onChange?.();
  }

  function emitSelect() {
    onSelect?.(getSelected());
  }

  function getSelected() {
    return items.find((item) => item.id === selectedId) || null;
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }

  function rebuildMarker(item) {
    const existing = markers.get(item.id);
    if (existing) {
      layer.removeLayer(existing);
      markers.delete(item.id);
    }

    const marker = L.marker([item.y, item.x], {
      icon: labelIcon(item, {
        selected: item.id === selectedId,
        editing,
      }),
      interactive: editing,
      keyboard: false,
      draggable: editing,
      zIndexOffset: Z_INDEX[item.kind] ?? 100,
      bubblingMouseEvents: false,
    });

    marker._labelId = item.id;
    marker._labelKind = item.kind;

    marker.on("click", (e) => {
      if (!editing) return;
      L.DomEvent.stopPropagation(e);
      select(item.id);
    });

    marker.on("dragend", () => {
      const { lat: y, lng: x } = marker.getLatLng();
      item.x = +x.toFixed(1);
      item.y = +y.toFixed(1);
      persist();
      emitChange();
      emitSelect();
    });

    markers.set(item.id, marker);
    return marker;
  }

  function refreshVisibility() {
    const z = map.getZoom();
    for (const item of items) {
      const marker = markers.get(item.id) || rebuildMarker(item);
      const visible = editing || z >= (MIN_ZOOM[item.kind] ?? 2);
      if (visible) {
        if (!layer.hasLayer(marker)) layer.addLayer(marker);
      } else if (layer.hasLayer(marker)) {
        layer.removeLayer(marker);
      }
    }
  }

  function rebuildAll() {
    layer.clearLayers();
    markers.clear();
    for (const item of items) rebuildMarker(item);
    refreshVisibility();
  }

  function select(id) {
    selectedId = id;
    for (const item of items) rebuildMarker(item);
    refreshVisibility();
    emitSelect();
  }

  function updateSelected(patch) {
    const item = getSelected();
    if (!item) return null;
    Object.assign(item, patch);
    if ("x" in patch) item.x = +Number(patch.x).toFixed(1);
    if ("y" in patch) item.y = +Number(patch.y).toFixed(1);
    rebuildMarker(item);
    refreshVisibility();
    persist();
    emitChange();
    emitSelect();
    return item;
  }

  function addLabel({ name = "Novo lugar", kind = "city", x, y } = {}) {
    const item = {
      id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      kind,
      x: +Number(x).toFixed(1),
      y: +Number(y).toFixed(1),
    };
    items.push(item);
    rebuildMarker(item);
    refreshVisibility();
    persist();
    select(item.id);
    emitChange();
    return item;
  }

  function removeSelected() {
    const item = getSelected();
    if (!item) return;
    const marker = markers.get(item.id);
    if (marker) {
      layer.removeLayer(marker);
      markers.delete(item.id);
    }
    items = items.filter((entry) => entry.id !== item.id);
    selectedId = null;
    persist();
    emitChange();
    emitSelect();
  }

  function setEditing(next) {
    editing = Boolean(next);
    placing = false;
    document.body.classList.toggle("is-label-editing", editing);
    for (const item of items) rebuildMarker(item);
    refreshVisibility();
    if (!editing) {
      selectedId = null;
      emitSelect();
    }
  }

  function setPlacing(next) {
    placing = Boolean(next) && editing;
    document.body.classList.toggle("is-label-placing", placing);
  }

  function toJSON() {
    return items.map(({ name, kind, x, y }) => ({ name, kind, x, y }));
  }

  function downloadJSON() {
    const blob = new Blob([JSON.stringify(toJSON(), null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "labels.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function resetToSeed() {
    localStorage.removeItem(STORAGE_KEY);
    items = cloneSeed();
    selectedId = null;
    rebuildAll();
    emitChange();
    emitSelect();
  }

  map.on("zoomend", refreshVisibility);

  map.on("click", (e) => {
    if (!editing || !placing) return;
    const { lat: y, lng: x } = e.latlng;
    setPlacing(false);
    const form = document.querySelector("[data-editor-form]");
    const name =
      form?.elements?.name?.value?.trim() || "Novo lugar";
    const kind = form?.elements?.kind?.value || "city";
    addLabel({ name, kind, x, y });
  });

  rebuildAll();

  return {
    layer,
    getItems: () => items.slice(),
    getSelected,
    select,
    updateSelected,
    addLabel,
    removeSelected,
    setEditing,
    isEditing: () => editing,
    setPlacing,
    isPlacing: () => placing,
    downloadJSON,
    resetToSeed,
    persist,
    onSelect(cb) {
      onSelect = cb;
    },
    onChange(cb) {
      onChange = cb;
    },
  };
}
