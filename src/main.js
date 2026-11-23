import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";

import {
  DEFAULT_CENTER,
  DEFAULT_TILE_SET,
  DEFAULT_ZOOM,
  LANDMASS_BOUNDS,
  MAX_ZOOM,
  MIN_ZOOM,
} from "./config.js";
import { GtaCRS } from "./crs.js";
import { createLabelManager } from "./labels.js";
import { createGtaTileLayer } from "./tiles.js";

const map = L.map("map", {
  crs: GtaCRS,
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  zoomSnap: 0.25,
  zoomDelta: 0.5,
  attributionControl: true,
  zoomControl: true,
});

window.map = map;

map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);

createGtaTileLayer(DEFAULT_TILE_SET).addTo(map);

const labels = createLabelManager(map);
window.labels = labels;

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
const editorPanel = document.querySelector(".editor-panel");
const editorForm = document.querySelector("[data-editor-form]");
const editorHint = document.querySelector("[data-editor-hint]");
const editorStatus = document.querySelector("[data-editor-status]");
const addBtn = document.querySelector("[data-add-label]");
const downloadBtn = document.querySelector("[data-download-labels]");
const resetBtn = document.querySelector("[data-reset-labels]");
const deleteBtn = document.querySelector("[data-delete-label]");

if (editorPanel) {
  L.DomEvent.disableClickPropagation(editorPanel);
  L.DomEvent.disableScrollPropagation(editorPanel);
}
if (legendEl) {
  L.DomEvent.disableClickPropagation(legendEl);
  L.DomEvent.disableScrollPropagation(legendEl);
}

function fillForm(item) {
  if (!editorForm) return;
  const fields = editorForm.elements;
  if (!item) {
    fields.name.value = "";
    fields.kind.value = "city";
    fields.x.value = "";
    fields.y.value = "";
    editorForm.setAttribute("data-empty", "true");
    if (editorStatus) editorStatus.textContent = "Nenhum nome selecionado.";
    return;
  }
  editorForm.removeAttribute("data-empty");
  fields.name.value = item.name;
  fields.kind.value = item.kind;
  fields.x.value = item.x;
  fields.y.value = item.y;
  if (editorStatus) {
    editorStatus.textContent = `Selecionado: ${item.name} · arraste no mapa para mover`;
  }
}

labels.onSelect(fillForm);
labels.onChange(() => {
  if (editorForm?.contains(document.activeElement)) return;
  const selected = labels.getSelected();
  if (selected) fillForm(selected);
});

labelsToggle?.addEventListener("change", () => {
  if (labelsToggle.checked) {
    map.addLayer(labels.layer);
    legendEl?.removeAttribute("hidden");
  } else {
    map.removeLayer(labels.layer);
    legendEl?.setAttribute("hidden", "");
    if (editToggle?.checked) {
      editToggle.checked = false;
      editToggle.dispatchEvent(new Event("change"));
    }
  }
});

editToggle?.addEventListener("change", () => {
  const on = editToggle.checked;
  labels.setEditing(on);
  if (on) {
    if (labelsToggle && !labelsToggle.checked) {
      labelsToggle.checked = true;
      labelsToggle.dispatchEvent(new Event("change"));
    }
    editorPanel?.removeAttribute("hidden");
    legendEl?.setAttribute("hidden", "");
    if (editorHint) {
      editorHint.innerHTML =
        "Clique num nome para editar. Arraste para reposicionar. Use <strong>Novo nome</strong> e clique no mapa.";
    }
  } else {
    labels.setPlacing(false);
    editorPanel?.setAttribute("hidden", "");
    if (labelsToggle?.checked) legendEl?.removeAttribute("hidden");
    fillForm(null);
  }
});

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
  const name = String(data.get("name") || "").trim();
  const kind = String(data.get("kind") || "city");
  const x = Number(data.get("x"));
  const y = Number(data.get("y"));
  if (!name || Number.isNaN(x) || Number.isNaN(y)) return;
  labels.updateSelected({ name, kind, x, y });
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
  if (confirm(`Apagar “${labels.getSelected().name}”?`)) {
    labels.removeSelected();
    fillForm(null);
  }
});

editorForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!labels.getSelected()) return;
  const data = new FormData(editorForm);
  labels.updateSelected({
    name: String(data.get("name") || "").trim() || "Sem nome",
    kind: String(data.get("kind") || "city"),
    x: Number(data.get("x")),
    y: Number(data.get("y")),
  });
});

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
