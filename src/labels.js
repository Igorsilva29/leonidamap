import L from "leaflet";
import seedLabels from "./data/labels.json";
import { isMarkerImagePath } from "./markerImages";

const STORAGE_KEY = "leonidamap.labels.v2";
const LEGACY_STORAGE_KEY = "leonidamap.labels.v1";
const SAVE_ENDPOINT = "/__save-labels";

export const LABEL_KINDS = [
  { id: "county", label: "Condados" },
  { id: "city", label: "Cidades" },
  { id: "district", label: "Bairros" },
  { id: "area", label: "Áreas" },
  { id: "key", label: "Ilhas" },
  { id: "water", label: "Águas" },
];

/** Zoom mínimo padrão por tipo (usado quando o nome não tem `minZoom` próprio). */
const MIN_ZOOM = {
  county: -1, // sempre presente na visão geral
  city: 0.75,
  area: 1.5,
  key: 1.75,
  water: 2,
  district: 2.25,
};

/** Um filho nunca aparece antes do pai: zoom do pai + este passo. */
const PARENT_STEP = 0.25;

/**
 * Camadas: um nome que CONTÉM outros (condado → cidades, cidade → bairros) some
 * quando você "entra" nele e os filhos assumem. Nomes sem filhos nunca somem.
 * Zoom em que o nome começa a sumir, por tipo (some por completo FADE_OUT_WIDTH depois):
 */
const FADE_OUT_START = {
  county: 0.75, // ~metade da ilha na tela: já está "dentro" do condado
  city: 3.5,
  area: 3.75,
  district: 5,
  key: 5,
  water: 5,
};
const FADE_IN_WIDTH = 0.5;
const FADE_OUT_WIDTH = 0.75;

function smoothstep(from, to, value) {
  if (value <= from) return 0;
  if (value >= to) return 1;
  const t = (value - from) / (to - from);
  return t * t * (3 - 2 * t);
}

const Z_INDEX = {
  county: 500,
  city: 400,
  area: 300,
  district: 250,
  key: 200,
  water: 150,
};

/** Normaliza quebras (\r\n → \n), apara cada linha e descarta linhas vazias. */
export function cleanName(raw) {
  return String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

/** Nome sem quebras de linha (para listas, busca e mensagens). */
export function flatName(name) {
  return String(name).replace(/\s*\n\s*/g, " ");
}

export function listName(name) {
  return flatName(name)
    .toLocaleLowerCase("pt-BR")
    .replace(
      /(^|[\s\-(])(\p{L})/gu,
      (_, sep, letter) => sep + letter.toLocaleUpperCase("pt-BR"),
    );
}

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
    // "region" foi unificado com "city"; rascunhos antigos ainda podem trazê-lo.
    kind: raw.kind === "region" ? "city" : raw.kind || "city",
    parent: raw.parent || null,
    county: raw.county || null,
    x: Number(raw.x),
    y: Number(raw.y),
  };
  if (Number.isFinite(Number(raw.minZoom)) && raw.minZoom !== null) {
    item.minZoom = Number(raw.minZoom);
  }
  if (raw.maxZoom != null && Number.isFinite(Number(raw.maxZoom))) {
    item.maxZoom = Number(raw.maxZoom);
  }
  if (raw.n != null) item.n = raw.n;
  if (raw.source) item.source = raw.source;
  if (raw.inferred) item.inferred = true;
  if (isMarkerImagePath(raw.image)) item.image = raw.image;
  return item;
}

function normalizeAll(list) {
  const taken = new Set();
  const items = list.map((raw) => normalize(raw, taken));
  // Pai que não existe mais vira "sem pai".
  const ids = new Set(items.map((item) => item.id));
  for (const item of items) {
    if (item.parent && !ids.has(item.parent)) item.parent = null;
    if (item.county && !ids.has(item.county)) item.county = null;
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
  if (current) {
    // Rascunho criado antes do campo `county`: completa a partir do arquivo.
    const seedById = new Map(seed.map((item) => [item.id, item]));
    return normalizeAll(
      current.map((item) =>
        item.county === undefined && seedById.get(item.id)?.county
          ? { ...item, county: seedById.get(item.id).county }
          : item,
      ),
    );
  }

  // Migra rascunho antigo (sem id/parent): reaproveita id/parent do arquivo pelo nome.
  const legacy = readJSON(LEGACY_STORAGE_KEY);
  if (!legacy) return null;
  const seedByName = new Map(seed.map((item) => [item.name, item]));
  const merged = legacy.map((item) => {
    const base = seedByName.get(item.name) || {};
    return {
      ...base,
      ...item,
      id: base.id,
      parent: base.parent,
      county: base.county,
    };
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
  const text = escapeHtml(item.name).replaceAll("\n", "<br>");
  return L.divIcon({
    className: `map-label map-label--${item.kind}${selectedClass}${editingClass}`,
    html: `<span class="map-label__text">${text}</span>`,
    // Mesmo tamanho/âncora com ou sem edição: senão o nome "pula" ao ligar/desligar Editar.
    // O clique/arraste usa o próprio texto (pointer-events no modo edição).
    iconSize: [0, 0],
    iconAnchor: [0, 0],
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
  const changeListeners = [];

  function emitChange() {
    for (const cb of changeListeners) cb();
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

  /** Condados (para o campo "Localizado em"). */
  function getCountyOptions() {
    return items
      .filter((item) => item.kind === "county")
      .map(({ id, name }) => ({ id, name: listName(name) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Candidatos a pai para um item (exclui ele mesmo e seus descendentes). */
  function getParentOptions(id) {
    const blocked = id ? descendantIds(id) : new Set();
    if (id) blocked.add(id);
    return items
      .filter((item) => !blocked.has(item.id))
      .map(({ id: value, name, kind }) => ({
        id: value,
        name: listName(name),
        kind,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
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
      if (selectedId !== item.id) select(item.id);
    });

    // Duplo clique no texto: edita o nome direto no mapa.
    marker.on("dblclick", (e) => {
      if (!editing) return;
      L.DomEvent.stopPropagation(e);
      startInlineEdit(item.id);
    });

    marker.on("dragend", () => {
      const { lat: y, lng: x } = marker.getLatLng();
      item.x = +x.toFixed(1);
      item.y = +y.toFixed(1);
      persist();
      emitChange();
      emitSelect();
    });

    // Marcador recriado / camada reativada: aplica logo o fade atual (sem "piscar").
    marker.on("add", () => applyFade(marker, fades.get(item.id) ?? 1));

    markers.set(item.id, marker);
    return marker;
  }

  /** Opacidade atual (0–1) de cada nome, definida pelo zoom. */
  const fades = new Map();

  function applyFade(marker, value) {
    marker.getElement()?.style.setProperty("--fade", value.toFixed(3));
  }

  /** Nomes que contêm outros: condado → o que está nele; qualquer item com filhos (parent). */
  function containerIds() {
    const containers = new Set();
    for (const item of items) {
      if (item.parent) containers.add(item.parent);
      else if (item.county) containers.add(item.county);
    }
    return containers;
  }

  /** Zoom em que o nome começa a sumir (null = nunca some). */
  function fadeOutStart(item, containers, minZoom) {
    if (typeof item.maxZoom === "number") return item.maxZoom;
    if (!containers.has(item.id)) return null; // sem filhos: nada "dentro" para entrar
    return Math.max(FADE_OUT_START[item.kind] ?? 4, minZoom + 1);
  }

  /** 0–1: aparece com fade a partir do minZoom e some quando o zoom "entra" nos filhos. */
  function fadeAt(z, item, index, containers) {
    const minZoom = effectiveMinZoom(item, index);
    const fadeIn = smoothstep(
      minZoom - FADE_IN_WIDTH / 2,
      minZoom + FADE_IN_WIDTH / 2,
      z,
    );
    const outStart = fadeOutStart(item, containers, minZoom);
    const fadeOut =
      outStart === null
        ? 1
        : 1 - smoothstep(outStart, outStart + FADE_OUT_WIDTH, z);
    return fadeIn * fadeOut;
  }

  /** Faixa de zoom em que o nome aparece: { min, max } (max null = não some). */
  function getZoomRange(item) {
    const index = byId();
    const min = effectiveMinZoom(item, index);
    return { min, max: fadeOutStart(item, containerIds(), min) };
  }

  function refreshVisibility(z = map.getZoom()) {
    const index = byId();
    const containers = containerIds();
    for (const item of items) {
      const marker = markers.get(item.id) || rebuildMarker(item);
      if (!layer.hasLayer(marker)) layer.addLayer(marker);
      // Na edição todos aparecem; fora dela, só o que o zoom atual permite.
      const value = editing ? 1 : fadeAt(z, item, index, containers);
      fades.set(item.id, value);
      applyFade(marker, value);
    }
  }

  function rebuildAll() {
    layer.clearLayers();
    markers.clear();
    for (const item of items) rebuildMarker(item);
    refreshVisibility();
  }

  function select(id) {
    if (inlineEditId && inlineEditId !== id) finishInlineEdit(true);
    selectedId = id;
    // Só troca a classe: recriar os marcadores aqui quebraria o duplo clique.
    for (const [markerId, marker] of markers) {
      marker.getElement()?.classList.toggle("is-selected", markerId === id);
    }
    emitSelect();
  }

  function focus(id) {
    const item = items.find((entry) => entry.id === id);
    if (!item) return;

    const { min, max } = getZoomRange(item);
    const lowest = min + 0.75;
    const highest = max ?? map.getMaxZoom();
    const zoom = Math.min(Math.max(map.getZoom(), lowest), highest);

    if (editing) select(id);
    map.flyTo([item.y, item.x], zoom, { duration: 0.8 });
  }

  // ── Edição direto no texto (duplo clique / F2) ──────────────────────────
  let inlineEditId = null;
  let inlineCleanup = null;

  /** Lê o texto do elemento editável preservando as quebras de linha. */
  function readEditableText(root) {
    let out = "";
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        out += node.textContent;
      } else if (node.nodeName === "BR") {
        out += "\n";
      } else {
        const block = node.nodeName === "DIV" || node.nodeName === "P";
        if (block && out && !out.endsWith("\n")) out += "\n";
        node.childNodes.forEach(walk);
      }
    };
    root.childNodes.forEach(walk);
    return out;
  }

  function startInlineEdit(id = selectedId) {
    if (!editing || !id || inlineEditId === id) return;
    if (inlineEditId) finishInlineEdit(true);
    if (selectedId !== id) select(id);

    const item = getSelected();
    const marker = markers.get(id);
    const el = marker?.getElement()?.querySelector(".map-label__text");
    if (!item || !marker || !el) return;

    inlineEditId = id;
    marker.dragging?.disable();
    const keyboardWasOn = map.keyboard.enabled();
    map.keyboard.disable();

    el.classList.add("is-inline-editing");
    el.textContent = item.name;
    el.contentEditable = "plaintext-only";
    if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
    // Cliques/arrasto dentro do texto não podem mover o mapa nem o marcador.
    L.DomEvent.disableClickPropagation(el);

    const onKeyDown = (event) => {
      event.stopPropagation();
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        finishInlineEdit(true);
      } else if (event.key === "Enter") {
        event.preventDefault();
        document.execCommand("insertText", false, "\n");
      } else if (event.key === "Escape") {
        event.preventDefault();
        finishInlineEdit(false);
      }
    };
    const onBlur = () => finishInlineEdit(true);
    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("blur", onBlur);
    inlineCleanup = () => {
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("blur", onBlur);
      if (keyboardWasOn) map.keyboard.enable();
    };

    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false); // cursor no fim do texto
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function finishInlineEdit(commit = true) {
    const id = inlineEditId;
    if (!id) return;
    inlineEditId = null;

    const el = markers.get(id)?.getElement()?.querySelector(".map-label__text");
    const text = el ? cleanName(readEditableText(el)) : "";
    inlineCleanup?.();
    inlineCleanup = null;

    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    if (commit && text && text !== item.name && selectedId === id) {
      updateSelected({ name: text }); // recria o marcador com o novo texto
    } else {
      rebuildMarker(item); // descarta o que foi digitado
      refreshVisibility();
    }
  }

  function updateSelected(patch) {
    const item = getSelected();
    if (!item) return null;
    // fontScale é ignorado: o tamanho é padrão por hierarquia (CSS).
    const {
      parent,
      county,
      minZoom,
      maxZoom,
      fontScale: _ignored,
      ...rest
    } = patch;
    Object.assign(item, rest);
    if ("x" in rest) item.x = +Number(rest.x).toFixed(1);
    if ("y" in rest) item.y = +Number(rest.y).toFixed(1);
    if ("county" in patch) {
      const next = county || null;
      if (next !== item.county) delete item.inferred;
      item.county = next;
    }
    if ("parent" in patch) {
      const next = parent || null;
      if (next !== item.parent) {
        delete item.inferred;
        // Quem tem pai herda o condado do pai (o condado segue a hierarquia).
        const parentItem = next
          ? items.find((entry) => entry.id === next)
          : null;
        if (parentItem) {
          item.county =
            parentItem.kind === "county"
              ? parentItem.id
              : parentItem.county || item.county;
        }
      }
      item.parent = next;
    }
    if ("minZoom" in patch) {
      if (minZoom === null || minZoom === "" || Number.isNaN(Number(minZoom))) {
        delete item.minZoom;
      } else {
        item.minZoom = Number(minZoom);
      }
    }
    if ("maxZoom" in patch) {
      if (maxZoom === null || maxZoom === "" || Number.isNaN(Number(maxZoom))) {
        delete item.maxZoom;
      } else {
        item.maxZoom = Number(maxZoom);
      }
    }
    delete item.fontScale;
    rebuildMarker(item);
    refreshVisibility();
    persist();
    emitChange();
    emitSelect();
    return item;
  }

  /** Alterna o nome selecionado entre 1 e 2 linhas (quebra no espaço mais central). */
  function toggleLineBreak() {
    const item = getSelected();
    if (!item) return null;
    if (item.name.includes("\n")) {
      return updateSelected({ name: flatName(item.name) });
    }
    const name = item.name.trim();
    const middle = name.length / 2;
    let best = -1;
    for (let i = 0; i < name.length; i++) {
      if (
        name[i] === " " &&
        (best < 0 || Math.abs(i - middle) < Math.abs(best - middle))
      ) {
        best = i;
      }
    }
    if (best < 0) return item; // palavra única: nada para quebrar
    return updateSelected({
      name: `${name.slice(0, best).trim()}\n${name.slice(best + 1).trim()}`,
    });
  }

  function setImage(id, path) {
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    if (path) item.image = path;
    else delete item.image;
    persist();
    emitChange();
  }

  function addLabel({
    name = "Novo lugar",
    kind = "city",
    parent = null,
    county = null,
    x,
    y,
  } = {}) {
    const taken = new Set(items.map((entry) => entry.id));
    const parentItem = parent
      ? items.find((entry) => entry.id === parent)
      : null;
    const item = {
      id: uniqueId(slugify(name), taken),
      name,
      kind,
      parent,
      county:
        county ||
        (parentItem
          ? parentItem.kind === "county"
            ? parentItem.id
            : parentItem.county || null
          : null),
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
    finishInlineEdit(false);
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
    finishInlineEdit(true);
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
    return serialize(items);
  }

  function serialize(list) {
    return list.map((item) => ({
      id: item.id,
      name: item.name,
      kind: item.kind,
      parent: item.parent || undefined,
      county: item.county || undefined,
      x: item.x,
      y: item.y,
      minZoom: typeof item.minZoom === "number" ? item.minZoom : undefined,
      maxZoom: typeof item.maxZoom === "number" ? item.maxZoom : undefined,
      n: item.n,
      source: item.source,
      inferred: item.inferred ? true : undefined,
      image: item.image || undefined,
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
  async function saveToProject({ force = false } = {}) {
    let response;
    try {
      response = await fetch(
        force ? `${SAVE_ENDPOINT}?force=1` : SAVE_ENDPOINT,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(toJSON()),
        },
      );
    } catch {
      return {
        ok: false,
        message: "Servidor de desenvolvimento indisponível.",
      };
    }
    if (response.status === 409 && !force) {
      // O servidor achou que isto apagaria a hierarquia: pede confirmação.
      const reason = await response.text().catch(() => "");
      const proceed = confirm(
        `${reason}\n\nSalvar mesmo assim? (OK = salvar · Cancelar = manter o arquivo como está; use "Resetar" para recarregar o arquivo no editor)`,
      );
      if (!proceed)
        return { ok: false, message: "Salvamento cancelado: arquivo mantido." };
      return saveToProject({ force: true });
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
      message: `${items.length} nomes salvos em labels.json.`,
    };
  }

  function resetToSeed() {
    finishInlineEdit(false);
    localStorage.removeItem(STORAGE_KEY);
    items = cloneSeed();
    dirty = false;
    selectedId = null;
    rebuildAll();
    emitChange();
    emitSelect();
  }

  // `zoomanim` começa o fade junto com a animação do zoom; `zoom`/`zoomend` ajustam o final.
  map.on("zoomanim", (e) => refreshVisibility(e.zoom));
  map.on("zoom", () => refreshVisibility());
  map.on("zoomend", () => refreshVisibility());
  // Clicar no mapa (fora do texto) confirma a edição direto no texto.
  map.on("mousedown", () => finishInlineEdit(true));

  map.on("click", (e) => {
    if (!editing || !placing) return;
    const { lat: y, lng: x } = e.latlng;
    setPlacing(false);
    const form = document.querySelector("[data-editor-form]");
    const name = form?.elements?.name?.value?.trim() || "Novo lugar";
    const kind = form?.elements?.kind?.value || "city";
    const parent = form?.elements?.parent?.value || null;
    const county = form?.elements?.county?.value || null;
    addLabel({ name, kind, parent, county, x, y });
  });

  rebuildAll();

  // Depois de "Salvar no projeto" o Vite avisa que o JSON mudou: só atualiza a
  // base usada por "Resetar", sem recarregar a página (preserva zoom e seleção).
  if (import.meta.hot) {
    import.meta.hot.accept("./data/labels.json", (mod) => {
      if (!mod?.default) return;
      seed = mod.default;
      // Arquivo alterado por fora (script, edição manual, outra aba) e sem edições
      // pendentes aqui: recarrega, senão o próximo "Salvar" sobrescreveria o arquivo
      // com dados antigos.
      if (dirty || inlineEditId) return;
      const fresh = cloneSeed();
      if (JSON.stringify(serialize(fresh)) === JSON.stringify(toJSON())) return;
      items = fresh;
      if (selectedId && !items.some((item) => item.id === selectedId))
        selectedId = null;
      rebuildAll();
      emitChange();
      emitSelect();
    });
  }

  return {
    layer,
    getItems: () => items.slice(),
    getSelected,
    getParentOptions,
    getCountyOptions,
    getEffectiveMinZoom: (item) => effectiveMinZoom(item),
    getZoomRange,
    getParentName: (item) => {
      const parent =
        item.parent && items.find((entry) => entry.id === item.parent);
      return parent ? flatName(parent.name) : null;
    },
    getCountyName: (item) => {
      const county =
        item.county && items.find((entry) => entry.id === item.county);
      return county ? flatName(county.name) : null;
    },
    select,
    focus,
    updateSelected,
    setImage,
    toggleLineBreak,
    startInlineEdit,
    finishInlineEdit,
    isInlineEditing: () => inlineEditId !== null,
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
      changeListeners.push(cb);
    },
  };
}
