import { LABEL_KINDS, flatName, listName } from "./labels.js";
import { REGION_COLORS } from "./regions.js";
import { isMarkerImagePath } from "./markerImages.js";

function normalizeText(text) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function initExplorer({ markers, labels, regions }) {
  const root = document.querySelector("[data-explorer]");
  if (!root) return;

  const toggle = root.querySelector("[data-explorer-toggle]");
  const tabs = root.querySelectorAll("[data-explorer-tab]");
  const list = root.querySelector("[data-explorer-list]");
  const search = root.querySelector("[data-explorer-search]");
  const filters = root.querySelector("[data-explorer-filters]");
  const countySelect = root.querySelector("[data-explorer-county]");

  let activeTab = "places";
  let query = "";
  let countyId = "";
  const openKinds = new Set();

  const matches = (text) => normalizeText(text).includes(query);

  function setCollapsed(collapsed) {
    root.classList.toggle("is-collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.setAttribute(
      "aria-label",
      collapsed ? "Expandir painel Explorar" : "Minimizar painel Explorar",
    );
  }

  function emptyMessage(text) {
    const p = document.createElement("p");
    p.className = "explorer-empty";
    p.textContent = text;
    return p;
  }

  function itemButton(text, icon) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "explorer-item";
    button.title = text;

    const name = document.createElement("span");
    name.textContent = text;

    button.append(icon, name);
    return button;
  }

  function dot(kindId) {
    const el = document.createElement("i");
    el.className = "explorer-dot";
    el.style.background = REGION_COLORS[kindId] || "#fff";
    return el;
  }

  const preview = document.createElement("div");
  preview.className = "explorer-preview";
  preview.hidden = true;

  const previewImage = document.createElement("img");
  previewImage.alt = "";

  const previewEmpty = document.createElement("p");
  previewEmpty.textContent = "Imagem não enviada";

  preview.append(previewImage, previewEmpty);
  document.body.append(preview);

  function setPreviewEmpty(empty) {
    previewImage.hidden = empty;
    previewEmpty.hidden = !empty;
  }

  previewImage.addEventListener("error", () => setPreviewEmpty(true));

  function showPreview(button) {
    const path = button.dataset.markerImage;
    if (path) previewImage.src = path;
    else previewImage.removeAttribute("src");
    setPreviewEmpty(!path);

    preview.hidden = false;

    const panel = root.getBoundingClientRect();
    const item = button.getBoundingClientRect();
    const gap = 8;
    const maxLeft = window.innerWidth - preview.offsetWidth - gap;
    const maxTop = window.innerHeight - preview.offsetHeight - gap;
    const top = item.top + item.height / 2 - preview.offsetHeight / 2;

    preview.style.left = `${Math.min(panel.right + gap, maxLeft)}px`;
    preview.style.top = `${Math.max(gap, Math.min(top, maxTop))}px`;
  }

  function hidePreview() {
    preview.hidden = true;
  }

  function markerButton(item) {
    const type = markers.types.find((entry) => entry.id === item.type);
    const icon = document.createElement("img");
    icon.src = type.icon;
    icon.alt = "";

    const button = itemButton(item.name || type.label, icon);
    button.removeAttribute("title");
    const place = markers.getPlace(item).text;
    if (place) {
      const text = document.createElement("span");
      text.className = "explorer-item-text";
      const name = button.querySelector("span");
      const sub = document.createElement("small");
      sub.textContent = place;
      name.replaceWith(text);
      text.append(name, sub);
    }
    button.dataset.markerId = item.id;
    button.dataset.markerType = item.type;

    const imageField = type.fields.find((field) => field.input === "image");
    const imagePath = imageField ? item[imageField.key] : "";
    if (isMarkerImagePath(imagePath)) button.dataset.markerImage = imagePath;

    return button;
  }

  function placeButton(place) {
    const name = listName(place.name);
    const icon = dot(place.kind);
    const button = itemButton(name, icon);
    button.dataset.labelId = place.id;
    button.removeAttribute("title");
    if (isMarkerImagePath(place.image))
      button.dataset.markerImage = place.image;
    return button;
  }

  function renderCountyOptions() {
    const counties = labels.getCountyOptions();
    if (!counties.some((county) => county.id === countyId)) countyId = "";
    countySelect.replaceChildren(
      new Option("Todos os condados", ""),
      ...counties.map((county) => new Option(county.name, county.id)),
    );
    countySelect.value = countyId;
  }

  function kindGroup(kind, places) {
    const details = document.createElement("details");
    details.className = "explorer-group";
    // Com busca, os grupos abrem sozinhos para mostrar o resultado.
    details.open = Boolean(query) || openKinds.has(kind.id);

    const summary = document.createElement("summary");
    const title = document.createElement("span");
    title.textContent = kind.label;
    const count = document.createElement("small");
    count.textContent = places.length;
    summary.append(dot(kind.id), title, count);

    // No clique o `open` ainda é o valor antigo. Abertura automática (busca) não é gravada.
    summary.addEventListener("click", () => {
      if (query) return;
      if (details.open) openKinds.delete(kind.id);
      else openKinds.add(kind.id);
    });

    details.append(summary, ...places.map(placeButton));
    return details;
  }

  function renderPlaces() {
    renderCountyOptions();

    const places = labels
      .getItems()
      .filter(
        (item) =>
          (!countyId || item.county === countyId) &&
          matches(flatName(item.name)),
      )
      .sort((a, b) => flatName(a.name).localeCompare(flatName(b.name)));

    const groups = [];
    for (const kind of LABEL_KINDS) {
      if (kind.id === "county") continue;
      const inside = places.filter((place) => place.kind === kind.id);
      if (inside.length) groups.push(kindGroup(kind, inside));
    }

    if (!groups.length) {
      list.replaceChildren(
        emptyMessage(
          query || countyId ? "Nada encontrado." : "Nenhum local ainda.",
        ),
      );
      return;
    }
    list.replaceChildren(...groups);
  }

  function renderMarkers() {
    const items = markers
      .getItems()
      .filter((item) =>
        matches(`${item.name || ""} ${markers.getPlace(item).text}`),
      )
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));

    if (!items.length) {
      list.replaceChildren(
        emptyMessage(query ? "Nada encontrado." : "Nenhum marcador ainda."),
      );
      return;
    }
    list.replaceChildren(...items.map(markerButton));
  }

  function render() {
    hidePreview();
    if (activeTab === "markers") renderMarkers();
    else renderPlaces();
  }

  function setTab(id) {
    activeTab = id;
    for (const tab of tabs) {
      const active = tab.dataset.explorerTab === activeTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    }
    filters.hidden = activeTab !== "places";
    render();
  }

  function goToLabel(id) {
    regions.clearFocus();

    const canShowRegion =
      regions.getRegion(id) && !regions.isEditing() && !labels.isEditing();
    if (canShowRegion) {
      const regionsToggle = document.querySelector("[data-toggle-regions]");
      if (regionsToggle && !regionsToggle.checked) regionsToggle.click();
      if (regions.focus(id)) return;
    }

    const labelsToggle = document.querySelector("[data-toggle-labels]");
    if (labelsToggle && !labelsToggle.checked) labelsToggle.click();
    labels.focus(id);
  }

  function goToMarker(id, typeId) {
    regions.clearFocus();
    // Se os marcadores ou o tipo estiverem desligados, liga antes de ir até lá.
    const layerToggle = document.querySelector("[data-toggle-markers]");
    if (layerToggle && !layerToggle.checked) layerToggle.click();

    const typeToggle = document
      .querySelector(`[data-marker-count="${typeId}"]`)
      ?.closest("label")
      ?.querySelector("input");
    if (typeToggle && !typeToggle.checked) typeToggle.click();

    markers.focus(id);
  }

  toggle.addEventListener("click", () => {
    setCollapsed(!root.classList.contains("is-collapsed"));
  });

  for (const tab of tabs) {
    tab.addEventListener("click", () => setTab(tab.dataset.explorerTab));
  }

  search.addEventListener("input", () => {
    query = normalizeText(search.value.trim());
    render();
  });

  countySelect.addEventListener("change", () => {
    countyId = countySelect.value;
    render();
    if (countyId) goToLabel(countyId);
  });

  list.addEventListener("click", (event) => {
    const button = event.target.closest(".explorer-item");
    if (!button) return;
    const { labelId, markerId, markerType } = button.dataset;
    if (labelId) goToLabel(labelId);
    else if (markerId) goToMarker(markerId, markerType);
  });

  list.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    const button = event.target.closest(".explorer-item");
    if (button) showPreview(button);
  });

  list.addEventListener("pointerout", (event) => {
    const button = event.target.closest(".explorer-item");
    if (button && !button.contains(event.relatedTarget)) hidePreview();
  });

  list.addEventListener("focusin", (event) => {
    const button = event.target.closest(".explorer-item");
    if (button?.matches(":focus-visible")) showPreview(button);
  });

  list.addEventListener("focusout", hidePreview);
  list.addEventListener("scroll", hidePreview);
  toggle.addEventListener("click", hidePreview);

  markers.onChange(render);
  labels.onChange(render);
  regions.onChange(render);
  setTab(activeTab);
}
