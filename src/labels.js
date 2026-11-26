import L from "leaflet";
import seedLabels from "./data/labels.json";

const STORAGE_KEY = "leonidamap.labels.v2";
const LEGACY_STORAGE_KEY = "leonidamap.labels.v1";
const SAVE_ENDPOINT = "/__save-labels";

export const LABEL_KINDS = [
  { id: "county", label: "Condado" },
  { id: "region", label: "Região / cidade grande" },
  { id: "city", label: "Cidade / vila" },
  { id: "area", label: "Área / parque" },
  { id: "district", label: "Bairro" },
  { id: "key", label: "Key / ilha" },
  { id: "water", label: "Água" },
];

/** Zoom mínimo padrão por tipo (usado quando o nome não tem `minZoom` próprio). */
const MIN_ZOOM = {
  county: 0.25,
  region: 0.75,
  city: 1.5,
  area: 1.75,
  key: 2,
  water: 2.25,
  district: 2.75,
};

/** Um filho nunca aparece antes do pai: zoom do pai + este passo. */
const PARENT_STEP = 0.25;

const Z_INDEX = {
  county: 500,
  region: 400,
  city: 300,
  area: 250,
  district: 200,
  key: 150,
  water: 100,
};

/** Última versão do labels.json (atualizada via HMR depois de "Salvar no projeto"). */
let seed = seedLabels;

function slugify(name) {
  return (
    String(name)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "nome"
  );
}

function uniqueId(base, taken) {
  let id = base;
  let n = 2;
  while (taken.has(id)) id = `${base}-${n++}`;
  taken.add(id);
  return id;
}

/** Normaliza um item vindo do JSON/localStorage. */
function normalize(raw, taken) {
  const name = String(raw.name || "Sem nome");
  const item = {
    id: uniqueId(raw.id ? String(raw.id) : slugify(name), taken),
    name,
    kind: raw.kind || "city",
    parent: raw.parent || null,
    x: Number(raw.x),
    y: Number(raw.y),
  };
  if (Number.isFinite(Number(raw.minZoom)) && raw.minZoom !== null) {
    item.minZoom = Number(raw.minZoom);
  }
  if (raw.n != null) item.n = raw.n;
  if (raw.source) item.source = raw.source;
  if (raw.inferred) item.inferred = true;
  return item;
}

function normalizeAll(list) {
  const taken = new Set();
  const items = list.map((raw) => normalize(raw, taken));
  // Pai que não existe mais vira "sem pai".
  const ids = new Set(items.map((item) => item.id));
  for (const item of items) {
    if (item.parent && !ids.has(item.parent)) item.parent = null;
  }
  return items;
}

function cloneSeed() {
  return normalizeAll(seed);
}

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Rascunho local (edições ainda não salvas no projeto). */
function loadStored() {
  const current = readJSON(STORAGE_KEY);
  if (current) return normalizeAll(current);

  // Migra rascunho antigo (sem id/parent): reaproveita id/parent do arquivo pelo nome.
  const legacy = readJSON(LEGACY_STORAGE_KEY);
  if (!legacy) return null;
  const seedByName = new Map(seed.map((item) => [item.name, item]));
  const merged = legacy.map((item) => {
    const base = seedByName.get(item.name) || {};
    return { ...base, ...item, id: base.id, parent: base.parent };
  });
  const items = normalizeAll(merged);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  localStorage.removeItem(LEGACY_STORAGE_KEY);
  return items;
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
 * Gerenciador de rótulos com hierarquia (parent), modo de edição
 * (arrastar / editar / criar) e salvamento no labels.json do projeto.
 */
export function createLabelManager(map) {
  const layer = L.layerGroup().addTo(map);
  const stored = loadStored();
  /** @type {Array<ReturnType<typeof normalize>>} */
  let items = stored || cloneSeed();
  /** Há edições que ainda não foram salvas no projeto. */
  let dirty = Boolean(stored);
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

  function byId() {
    return new Map(items.map((item) => [item.id, item]));
  }

  /**
   * Zoom a partir do qual o nome aparece:
   * `minZoom` manual → senão o padrão do tipo, nunca antes do pai.
   */
  function effectiveMinZoom(item, index = byId(), seen = new Set()) {
    if (typeof item.minZoom === "number") return item.minZoom;
    const base = MIN_ZOOM[item.kind] ?? 2;
    const parent = item.parent ? index.get(item.parent) : null;
    if (!parent || seen.has(item.id)) return base;
    seen.add(item.id);
    return Math.max(base, effectiveMinZoom(parent, index, seen) + PARENT_STEP);
  }

  function descendantIds(id) {
    const result = new Set();
    const queue = [id];
    while (queue.length) {
      const current = queue.pop();
      for (const item of items) {
        if (item.parent === current && !result.has(item.id)) {
          result.add(item.id);
          queue.push(item.id);
        }
      }
    }
    return result;
  }

  /** Candidatos a pai para um item (exclui ele mesmo e seus descendentes). */
  function getParentOptions(id) {
    const blocked = id ? descendantIds(id) : new Set();
    if (id) blocked.add(id);
    return items
      .filter((item) => !blocked.has(item.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id: value, name, kind }) => ({ id: value, name, kind }));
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
    const index = byId();
    for (const item of items) {
      const marker = markers.get(item.id) || rebuildMarker(item);
      const visible = editing || z >= effectiveMinZoom(item, index);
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
    const { parent, minZoom, ...rest } = patch;
    Object.assign(item, rest);
    if ("x" in rest) item.x = +Number(rest.x).toFixed(1);
    if ("y" in rest) item.y = +Number(rest.y).toFixed(1);
    if ("parent" in patch) {
      const next = parent || null;
      if (next !== item.parent) delete item.inferred;
      item.parent = next;
    }
    if ("minZoom" in patch) {
      if (minZoom === null || minZoom === "" || Number.isNaN(Number(minZoom))) {
        delete item.minZoom;
      } else {
        item.minZoom = Number(minZoom);
      }
    }
    rebuildMarker(item);
    refreshVisibility();
    persist();
    emitChange();
    emitSelect();
    return item;
  }

  function addLabel({ name = "Novo lugar", kind = "city", parent = null, x, y } = {}) {
    const taken = new Set(items.map((entry) => entry.id));
    const item = {
      id: uniqueId(slugify(name), taken),
      name,
      kind,
      parent,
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
    // Filhos sobem para o pai do item removido.
    for (const child of items) {
      if (child.parent === item.id) child.parent = item.parent || null;
    }
    items = items.filter((entry) => entry.id !== item.id);
    selectedId = null;
    persist();
    refreshVisibility();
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

  /** Formato gravado no labels.json. */
  function toJSON() {
    return items.map((item) => ({
      id: item.id,
      name: item.name,
      kind: item.kind,
      parent: item.parent || undefined,
      x: item.x,
      y: item.y,
      minZoom: typeof item.minZoom === "number" ? item.minZoom : undefined,
      n: item.n,
      source: item.source,
      inferred: item.inferred ? true : undefined,
    }));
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

  /** Grava src/data/labels.json via servidor de desenvolvimento do Vite. */
  async function saveToProject() {
    let response;
    try {
      response = await fetch(SAVE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toJSON()),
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
    emitChange();
    return { ok: true, message: `${items.length} nomes salvos em labels.json.` };
  }

  function resetToSeed() {
    localStorage.removeItem(STORAGE_KEY);
    items = cloneSeed();
    dirty = false;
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
    const parent = form?.elements?.parent?.value || null;
    addLabel({ name, kind, parent, x, y });
  });

  rebuildAll();

  // Depois de "Salvar no projeto" o Vite avisa que o JSON mudou: só atualiza a
  // base usada por "Resetar", sem recarregar a página (preserva zoom e seleção).
  if (import.meta.hot) {
    import.meta.hot.accept("./data/labels.json", (mod) => {
      if (mod?.default) seed = mod.default;
    });
  }

  return {
    layer,
    getItems: () => items.slice(),
    getSelected,
    getParentOptions,
    getEffectiveMinZoom: (item) => effectiveMinZoom(item),
    getParentName: (item) =>
      item.parent ? items.find((entry) => entry.id === item.parent)?.name ?? null : null,
    select,
    updateSelected,
    addLabel,
    removeSelected,
    setEditing,
    isEditing: () => editing,
    setPlacing,
    isPlacing: () => placing,
    isDirty: () => dirty,
    downloadJSON,
    saveToProject,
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
