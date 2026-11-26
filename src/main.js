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
import { cleanName, createLabelManager, flatName } from "./labels.js";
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
const saveBtn = document.querySelector("[data-save-labels]");
const saveStatus = document.querySelector("[data-save-status]");
const zoomInfo = document.querySelector("[data-zoom-info]");
const breakBtn = document.querySelector("[data-toggle-break]");
const fontValue = document.querySelector("[data-font-value]");

function showFontValue(scale) {
  if (fontValue) fontValue.textContent = `${Math.round(scale * 100)}%`;
}

const KIND_LABEL = {
  county: "Condado",
  region: "Região",
  city: "Cidade",
  area: "Área",
  district: "Bairro",
  key: "Key",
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
    fields.fontScale.value = 1;
    showFontValue(1);
    fillCountyOptions(null);
    fillParentOptions(null);
    fillInfo(null);
    editorForm.setAttribute("data-empty", "true");
    if (editorStatus) editorStatus.textContent = "Nenhum nome selecionado.";
    return;
  }
  editorForm.removeAttribute("data-empty");
  setField(fields.name, item.name);
  setField(fields.kind, item.kind);
  setField(fields.x, item.x);
  setField(fields.y, item.y);
  setField(fields.minZoom, typeof item.minZoom === "number" ? item.minZoom : "");
  setField(fields.maxZoom, typeof item.maxZoom === "number" ? item.maxZoom : "");
  setField(fields.fontScale, item.fontScale ?? 1);
  showFontValue(item.fontScale ?? 1);
  fillCountyOptions(item);
  fillParentOptions(item);
  fillInfo(item);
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
        "Clique num nome para selecionar e arraste para reposicionar. <strong>Duplo clique</strong> (ou <kbd>F2</kbd>) edita o texto direto no mapa: <kbd>Enter</kbd> quebra a linha, clicar fora confirma, <kbd>Esc</kbd> cancela. Com o nome selecionado, <kbd>Enter</kbd> alterna 1 / 2 linhas e <kbd>+</kbd> / <kbd>−</kbd> mudam o tamanho. Use <strong>Novo nome</strong> e clique no mapa.";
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
    fontScale: Number(data.get("fontScale")) || 1,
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
 *   Enter → alterna 1 / 2 linhas   ·   + / − → tamanho do texto
 *   F2 (ou duplo clique no nome) → editar o texto direto no mapa
 * Em fase de captura para o Leaflet não usar +/− como zoom do mapa.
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
    else if (event.key === "+" || event.key === "=") labels.adjustFontScale(0.1);
    else if (event.key === "-" || event.key === "_") labels.adjustFontScale(-0.1);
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
