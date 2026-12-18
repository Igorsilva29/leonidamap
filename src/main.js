import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
import "./explorer.css";

import {
  DEFAULT_CENTER,
  DEFAULT_TILE_SET,
  DEFAULT_ZOOM,
  LANDMASS_BOUNDS,
  LABEL_REF_ZOOM,
  LABEL_SCALE_MAX,
  LABEL_SCALE_MIN,
  LABEL_ZOOM_EXPONENT,
  MARKER_REF_ZOOM,
  MARKER_SCALE_MAX,
  MAX_ZOOM,
  MIN_ZOOM,
} from "./config.js";
import { GtaCRS } from "./crs.js";
import { initExplorer } from "./explorer.js";
import { createLabelImageSlot } from "./imageField.js";
import { cleanName, createLabelManager, flatName } from "./labels.js";
import { initMarkerEditor } from "./markerEditor.js";
import { createMarkerManager } from "./markers.js";
import { createPlaceResolver } from "./markerPlace.js";
import { initRegionEditor } from "./regionEditor.js";
import { createRegionManager } from "./regions.js";
import { createGtaTileLayer } from "./tiles.js";

const map = L.map("map", {
  crs: GtaCRS,
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  zoomSnap: 0.25,
  zoomDelta: 0.5,
  attributionControl: false,
  zoomControl: true,
});

window.map = map;

map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);

createGtaTileLayer(DEFAULT_TILE_SET).addTo(map);

/** Escala dos nomes conforme o zoom (ver LABEL_* em config.js). */
function applyLabelScale(zoom = map.getZoom()) {
  const raw = 2 ** ((zoom - LABEL_REF_ZOOM) * LABEL_ZOOM_EXPONENT);
  const scale = Math.min(LABEL_SCALE_MAX, Math.max(LABEL_SCALE_MIN, raw));
  map.getContainer().style.setProperty("--zoom-scale", scale.toFixed(3));

  // Ícones: proporcionais ao mapa, sem piso (afastar nunca os faz crescer em relação a ele).
  const markerScale = Math.min(MARKER_SCALE_MAX, 2 ** (zoom - MARKER_REF_ZOOM));
  map
    .getContainer()
    .style.setProperty("--marker-scale", markerScale.toFixed(4));
}
map.on("zoomanim", (e) => applyLabelScale(e.zoom));
map.on("zoom", () => applyLabelScale());
map.on("zoomend", () => applyLabelScale());
applyLabelScale();

// Zoom atual, abaixo dos botões + / −.
// Controle separado: não fica dentro do container dos botões, que continuam intactos.
const zoomBadge = document.createElement("div");
zoomBadge.className = "zoom-badge";
const ZoomBadgeControl = L.Control.extend({
  onAdd: () => zoomBadge,
});
new ZoomBadgeControl({ position: map.zoomControl.getPosition() }).addTo(map);
function updateZoomBadge() {
  zoomBadge.textContent = Number(map.getZoom().toFixed(2));
}
map.on("zoom", updateZoomBadge);
updateZoomBadge();

const labels = createLabelManager(map);
window.labels = labels;

const markers = createMarkerManager(map);
window.markers = markers;

const regions = createRegionManager(map, { labels });
window.regions = regions;
markers.setPlaceResolver(createPlaceResolver({ labels, regions }));
const markerEditor = initMarkerEditor({ markers, labels, regions });
const regionEditor = initRegionEditor({ regions, labels });

const [[xMin, yMin], [xMax, yMax]] = LANDMASS_BOUNDS;
map.fitBounds(
  [
    [yMin, xMin],
    [yMax, xMax],
  ],
  { padding: [40, 40], maxZoom: 3 },
);

const labelsToggle = document.querySelector("[data-toggle-labels]");
const editToggle = document.querySelector("[data-toggle-edit]");
const legendEl = document.querySelector(".legend-labels");
const editorPanel = document.querySelector("[data-label-panel]");
const editorForm = document.querySelector("[data-editor-form]");
const editorHint = document.querySelector("[data-editor-hint]");
const editorStatus = document.querySelector("[data-editor-status]");
const addBtn = document.querySelector("[data-add-label]");
const downloadBtn = document.querySelector("[data-download-labels]");
const resetBtn = document.querySelector("[data-reset-labels]");
const deleteBtn = document.querySelector("[data-delete-label]");
const saveBtn = document.querySelector("[data-save-labels]");
const saveStatus = document.querySelector("[data-save-status]");
const zoomInfo = document.querySelector("[data-zoom-info]");
const showLabelImage = createLabelImageSlot(
  document.querySelector("[data-label-image]"),
  labels,
)
const breakBtn = document.querySelector("[data-toggle-break]");
const KIND_LABEL = {
  county: "Condado",
  city: "Cidade",
  area: "Área",
  district: "Bairro",
  key: "Ilha",
  water: "Água",
};

function updateSaveUi(message, isError = false) {
  if (!saveStatus || !saveBtn) return;
  const dirty = labels.isDirty();
  saveBtn.classList.toggle("is-dirty", dirty);
  saveStatus.classList.toggle("is-error", isError);
  if (message) {
    saveStatus.textContent = message;
  } else {
    saveStatus.textContent = dirty
      ? "Alterações ainda não salvas no projeto."
      : "Tudo salvo no projeto.";
  }
}

function fillParentOptions(item) {
  const select = editorForm?.elements?.parent;
  if (!select) return;
  if (document.activeElement === select) return;
  select.replaceChildren(new Option("— nenhum —", ""));
  for (const option of labels.getParentOptions(item?.id)) {
    const kind = KIND_LABEL[option.kind] || option.kind;
    select.add(new Option(`${option.name} (${kind})`, option.id));
  }
  select.value = item?.parent || "";
}

function fillCountyOptions(item) {
  const select = editorForm?.elements?.county;
  if (!select) return;
  if (document.activeElement === select) return;
  select.replaceChildren(new Option("— nenhum —", ""));
  for (const option of labels.getCountyOptions()) {
    select.add(new Option(option.name, option.id));
  }
  select.value = item?.county || "";
}

/** Atualiza só o texto de zoom/pai, sem mexer nos campos que o usuário digita. */
function fillInfo(item) {
  if (!item) {
    if (zoomInfo) zoomInfo.textContent = "";
    return;
  }
  const { min, max } = labels.getZoomRange(item);
  const parentName = labels.getParentName(item);
  const countyName = labels.getCountyName(item);
  const manualMin = typeof item.minZoom === "number";
  const manualMax = typeof item.maxZoom === "number";
  if (zoomInfo) {
    const appears = `Aparece no zoom ${min}${manualMin ? " (manual)" : ""}`;
    const fades =
      max === null
        ? "nunca some (não tem filhos)"
        : `começa a sumir no zoom ${max}${manualMax ? " (manual)" : " (contém outros nomes)"}`;
    zoomInfo.textContent = `${appears} · ${fades}.`;
  }
  if (editorStatus) {
    editorStatus.textContent =
      `Selecionado: ${flatName(item.name)}` +
      (countyName ? ` · em ${countyName}` : "") +
      (parentName ? ` · pai: ${parentName}` : " · sem pai") +
      (item.inferred ? " · associação inferida, confira" : "") +
      " · arraste no mapa para mover";
  }
}

if (editorPanel) {
  L.DomEvent.disableClickPropagation(editorPanel);
  L.DomEvent.disableScrollPropagation(editorPanel);
}
if (legendEl) {
  L.DomEvent.disableClickPropagation(legendEl);
  L.DomEvent.disableScrollPropagation(legendEl);
}

const markersToggle = document.querySelector("[data-toggle-markers]");
const markerEditToggle = document.querySelector("[data-toggle-marker-edit]");
const markerPanel = document.querySelector("[data-marker-panel]");
const legendLabelsSection = document.querySelector("[data-legend-labels]");
const legendMarkersSection = document.querySelector("[data-legend-markers]");
const markerFilters = document.querySelector("[data-marker-filters]");
if (markerPanel) {
  L.DomEvent.disableClickPropagation(markerPanel);
  L.DomEvent.disableScrollPropagation(markerPanel);
}

const regionsToggle = document.querySelector("[data-toggle-regions]");
const regionEditToggle = document.querySelector("[data-toggle-region-edit]");
if (regionEditor.panel) {
  L.DomEvent.disableClickPropagation(regionEditor.panel);
  L.DomEvent.disableScrollPropagation(regionEditor.panel);
}

/** Desliga um botão da barra (se ligado), disparando o mesmo fluxo do clique. */
function turnOff(toggle) {
  if (!toggle?.checked) return;
  toggle.checked = false;
  toggle.dispatchEvent(new Event("change"));
}

function confirmLeave(what, manager) {
  if (!manager.isDirty()) return;
  if (
    confirm(
      `Há alterações não salvas em ${what}.\n\nOk = Salvar no projeto · Cancelar = outras opções`,
    )
  ) {
    manager.saveToProject().then((result) => {
      if (!result.ok) {
        alert(
          `Não foi possível salvar ${what}: ${result.message}\nO rascunho continua neste navegador.`,
        );
      }
    });
  } else if (
    confirm(
      `Descartar as alterações em ${what} e voltar ao que está salvo?\n\nOk = descartar · Cancelar = manter o rascunho`,
    )
  ) {
    manager.resetToSeed();
  }
}

/** Legenda: some enquanto um painel de edição está aberto e mostra só o que está ligado. */
function syncLegend() {
  const labelsOn = Boolean(labelsToggle?.checked);
  const markersOn = Boolean(markersToggle?.checked);
  const editingAny = Boolean(
    editToggle?.checked ||
    markerEditToggle?.checked ||
    regionEditToggle?.checked,
  );
  legendLabelsSection?.toggleAttribute("hidden", !labelsOn);
  legendMarkersSection?.toggleAttribute("hidden", !markersOn);
  legendEl?.toggleAttribute("hidden", editingAny || (!labelsOn && !markersOn));
}

/** Filtro por tipo de marcador (legenda). */
function renderMarkerFilters() {
  if (!markerFilters) return;
  markerFilters.replaceChildren();
  for (const type of markers.types) {
    const label = document.createElement("label");
    label.className = "marker-filter";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = true;
    input.addEventListener("change", () =>
      markers.setTypeVisible(type.id, input.checked),
    );
    const icon = document.createElement("img");
    icon.src = type.icon;
    icon.alt = "";
    const text = document.createElement("span");
    text.dataset.markerCount = type.id;
    label.append(input, icon, text);
    markerFilters.append(label);
  }
  updateMarkerCounts();
}

function updateMarkerCounts() {
  for (const type of markers.types) {
    const el = markerFilters?.querySelector(`[data-marker-count="${type.id}"]`);
    if (el) el.textContent = `${type.plural} (${markers.countByType(type.id)})`;
  }
}

renderMarkerFilters();
markers.onChange(updateMarkerCounts);

/** Escreve no campo, exceto se o usuário está digitando nele agora. */
function setField(field, value) {
  if (document.activeElement !== field) field.value = value;
}

function fillForm(item) {
  if (!editorForm) return;
  const fields = editorForm.elements;
  if (!item) {
    fields.name.value = "";
    fields.kind.value = "city";
    fields.x.value = "";
    fields.y.value = "";
    fields.minZoom.value = "";
    fields.maxZoom.value = "";
    fillCountyOptions(null);
    fillParentOptions(null);
    fillInfo(null);
    showLabelImage(null);
    editorForm.setAttribute("data-empty", "true");
    if (editorStatus) editorStatus.textContent = "Nenhum nome selecionado.";
    return;
  }
  editorForm.removeAttribute("data-empty");
  setField(fields.name, item.name);
  setField(fields.kind, item.kind);
  setField(fields.x, item.x);
  setField(fields.y, item.y);
  setField(
    fields.minZoom,
    typeof item.minZoom === "number" ? item.minZoom : "",
  );
  setField(
    fields.maxZoom,
    typeof item.maxZoom === "number" ? item.maxZoom : "",
  );
  fillCountyOptions(item);
  fillParentOptions(item);
  fillInfo(item);
  showLabelImage(item.id);
}

labels.onSelect(fillForm);
labels.onChange(() => {
  updateSaveUi();
  const selected = labels.getSelected();
  if (selected) fillForm(selected);
});

saveBtn?.addEventListener("click", async () => {
  saveBtn.disabled = true;
  updateSaveUi("Salvando…");
  const result = await labels.saveToProject();
  saveBtn.disabled = false;
  updateSaveUi(result.message, !result.ok);
});

updateSaveUi();

labelsToggle?.addEventListener("change", () => {
  if (labelsToggle.checked) {
    map.addLayer(labels.layer);
  } else {
    map.removeLayer(labels.layer);
    if (editToggle?.checked) {
      editToggle.checked = false;
      editToggle.dispatchEvent(new Event("change"));
    }
  }
  syncLegend();
});

markersToggle?.addEventListener("change", () => {
  if (markersToggle.checked) {
    map.addLayer(markers.layer);
  } else {
    map.removeLayer(markers.layer);
    if (markerEditToggle?.checked) {
      markerEditToggle.checked = false;
      markerEditToggle.dispatchEvent(new Event("change"));
    }
  }
  syncLegend();
});

/** Editar marcadores: abre o painel; é exclusivo com "Editar" (nomes). */
markerEditToggle?.addEventListener("change", () => {
  if (markerEditToggle.checked) {
    turnOff(regionEditToggle);
    if (editToggle?.checked) {
      editToggle.checked = false;
      editToggle.dispatchEvent(new Event("change"));
    }
    if (markersToggle && !markersToggle.checked) {
      markersToggle.checked = true;
      markersToggle.dispatchEvent(new Event("change"));
    }
    markerEditor.open();
  } else {
    confirmLeave("os marcadores", markers);
    markerEditor.close();
  }
  syncLegend();
});

editToggle?.addEventListener("change", () => {
  const on = editToggle.checked;
  if (on) turnOff(regionEditToggle);
  if (on && markerEditToggle?.checked) {
    markerEditToggle.checked = false;
    markerEditToggle.dispatchEvent(new Event("change"));
  }
  labels.setEditing(on);
  if (on) {
    if (labelsToggle && !labelsToggle.checked) {
      labelsToggle.checked = true;
      labelsToggle.dispatchEvent(new Event("change"));
    }
    editorPanel?.removeAttribute("hidden");
    if (editorHint) {
      editorHint.innerHTML =
        "Clique num nome para selecionar e arraste para reposicionar. <strong>Duplo clique</strong> (ou <kbd>F2</kbd>) edita o texto direto no mapa: <kbd>Enter</kbd> quebra a linha, clicar fora confirma, <kbd>Esc</kbd> cancela. Com o nome selecionado, <kbd>Enter</kbd> alterna 1 / 2 linhas. Use <strong>Novo nome</strong> e clique no mapa.";
    }
  } else {
    confirmLeave("os nomes", labels);
    labels.setPlacing(false);
    editorPanel?.setAttribute("hidden", "");
    fillForm(null);
  }
  syncLegend();
});

regionsToggle?.addEventListener("change", () => {
  if (regionsToggle.checked) {
    map.addLayer(regions.layer);
  } else {
    map.removeLayer(regions.layer);
    turnOff(regionEditToggle);
  }
});

/** Editar regiões: abre o painel; é exclusivo com os outros dois editores. */
regionEditToggle?.addEventListener("change", () => {
  if (regionEditToggle.checked) {
    turnOff(editToggle);
    turnOff(markerEditToggle);
    if (regionsToggle && !regionsToggle.checked) {
      regionsToggle.checked = true;
      regionsToggle.dispatchEvent(new Event("change"));
    }
    regionEditor.open();
  } else {
    confirmLeave("as regiões", regionEditor.session);
    regionEditor.close();
  }
  syncLegend();
});

window.addEventListener("beforeunload", (event) => {
  if (labels.isDirty() || markers.isDirty() || regions.isDirty()) {
    event.preventDefault();
    event.returnValue = "";
  }
});

syncLegend();
initExplorer({ map, markers, labels, regions });

addBtn?.addEventListener("click", () => {
  if (!labels.isEditing()) {
    if (editToggle) {
      editToggle.checked = true;
      editToggle.dispatchEvent(new Event("change"));
    }
  }
  labels.setPlacing(true);
  if (editorStatus) {
    editorStatus.textContent = "Clique no mapa para posicionar o novo nome…";
  }
  if (editorHint) {
    editorHint.textContent =
      "Modo inserção: clique em qualquer ponto do mapa para criar o rótulo.";
  }
});

editorForm?.addEventListener("input", () => {
  if (!labels.getSelected() || !editorForm) return;
  const data = new FormData(editorForm);
  const name = cleanName(data.get("name"));
  const kind = String(data.get("kind") || "city");
  const x = Number(data.get("x"));
  const y = Number(data.get("y"));
  if (!name || Number.isNaN(x) || Number.isNaN(y)) return;
  const rawZoom = String(data.get("minZoom") ?? "").trim();
  const rawMaxZoom = String(data.get("maxZoom") ?? "").trim();
  labels.updateSelected({
    maxZoom: rawMaxZoom === "" ? null : Number(rawMaxZoom),
    name,
    kind,
    x,
    y,
    parent: String(data.get("parent") || "") || null,
    county: String(data.get("county") || "") || null,
    minZoom: rawZoom === "" ? null : Number(rawZoom),
  });
});

downloadBtn?.addEventListener("click", () => labels.downloadJSON());

resetBtn?.addEventListener("click", () => {
  if (
    confirm(
      "Resetar todos os nomes para o arquivo original? Suas edições locais serão apagadas.",
    )
  ) {
    labels.resetToSeed();
    fillForm(null);
  }
});

deleteBtn?.addEventListener("click", () => {
  if (!labels.getSelected()) return;
  if (confirm(`Apagar “${flatName(labels.getSelected().name)}”?`)) {
    labels.removeSelected();
    fillForm(null);
  }
});

editorForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!labels.getSelected()) return;
  const data = new FormData(editorForm);
  labels.updateSelected({
    name: cleanName(data.get("name")) || "Sem nome",
    kind: String(data.get("kind") || "city"),
    x: Number(data.get("x")),
    y: Number(data.get("y")),
    parent: String(data.get("parent") || "") || null,
    county: String(data.get("county") || "") || null,
  });
});

breakBtn?.addEventListener("click", () => labels.toggleLineBreak());

/**
 * Atalhos com um nome selecionado (modo edição), fora de campos de texto:
 *   Enter → alterna 1 / 2 linhas
 *   F2 (ou duplo clique no nome) → editar o texto direto no mapa
 * Em fase de captura para o Leaflet não interpretar Enter/F2 no mapa.
 */
window.addEventListener(
  "keydown",
  (event) => {
    if (!labels.isEditing() || !labels.getSelected()) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const target = event.target;
    const tag = target?.tagName;
    const typing =
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      tag === "BUTTON" ||
      target?.isContentEditable;
    if (typing) return;

    let handled = true;
    if (event.key === "Enter") labels.toggleLineBreak();
    else if (event.key === "F2") labels.startInlineEdit();
    else handled = false;

    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  true,
);

const coordHud = L.control({ position: "bottomleft" });
coordHud.onAdd = () => {
  const el = L.DomUtil.create("div", "coord-hud");
  el.textContent = "x: —  y: —";
  map.on("mousemove", (e) => {
    const { lat: y, lng: x } = e.latlng;
    el.textContent = `x: ${x.toFixed(0)}  y: ${y.toFixed(0)}`;
  });
  return el;
};
coordHud.addTo(map);
