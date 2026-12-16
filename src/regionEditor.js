import { LABEL_KINDS, flatName } from "./labels.js";
import { readShapeFile } from "./shapeImport.js";
import { createLabelImageSlot } from "./imageField.js";

/** Painel de contornos: escolhe o nome, desenha a área no mapa e salva no projeto. */
export function initRegionEditor({ regions, labels }) {
  const $ = (selector) => document.querySelector(selector);
  const panel = $("[data-region-panel]");
  const select = $("[data-region-select]");
  const drawBtn = $("[data-region-draw]");
  const finishBtn = $("[data-region-finish]");
  const undoBtn = $("[data-region-undo]");
  const cancelBtn = $("[data-region-cancel]");
  const deleteBtn = $("[data-region-delete]");
  const saveBtn = $("[data-region-save]");
  const downloadBtn = $("[data-region-download]");
  const saveStatus = $("[data-region-save-status]");
  const status = $("[data-region-status]");
  const importBtn = $("[data-region-import]");
  const fileInput = $("[data-region-file]");
  const placeBtn = $("[data-region-place]");
  const discardBtn = $("[data-region-discard]");
  const relinkField = $("[data-region-relink-field]");
  const relinkSelect = $("[data-region-relink]");


  /** A imagem de algum nome foi alterada por este editor e ainda não foi salva. */
  let imageChanged = false;
  /** Já havia rascunho de nomes antes de abrir o editor? */
  let labelsWereDirty = false;

  const showImage = createLabelImageSlot($("[data-region-image]"), {
    getItems: labels.getItems,
    setImage(id, path) {
      imageChanged = true;
      labels.setImage(id, path);
    },
  });

  const session = {
    isDirty: () => regions.isDirty() || (imageChanged && labels.isDirty()),
    async saveToProject() {
      if (imageChanged && labels.isDirty()) {
        const result = await labels.saveToProject();
        if (!result.ok) return result;
      }
      return regions.saveToProject();
    },
    resetToSeed() {
      // Se já havia rascunho de nomes, não reseta: apagaria esse trabalho junto.
      if (imageChanged && !labelsWereDirty) labels.resetToSeed();
      imageChanged = false;
      regions.resetToSeed();
    },
  };

  /** Lista de nomes por tipo; ✓ marca os que já têm contorno. */
  function fillOptions() {
    const items = regions.getLabels();
    select.replaceChildren(new Option("— escolha um nome —", ""));
    for (const kind of LABEL_KINDS) {
      const group = document.createElement("optgroup");
      group.label = kind.label;
      items
        .filter((item) => item.kind === kind.id)
        .sort((a, b) => flatName(a.name).localeCompare(flatName(b.name)))
        .forEach((item) => {
          const mark = regions.getRegion(item.id) ? "✓ " : "";
          group.append(new Option(mark + flatName(item.name), item.id));
        });
      if (group.children.length) select.append(group);
    }
    const orphans = regions.getOrphanIds();
    if (orphans.length) {
      const group = document.createElement("optgroup");
      group.label = "⚠ Sem vínculo";
      for (const id of orphans) group.append(new Option(id, id));
      select.append(group);
    }
    select.value = regions.getSelectedId() || "";
  }

  function fillRelinkOptions(currentId) {
    relinkSelect.replaceChildren(new Option("— escolha o novo nome —", ""));
    for (const kind of LABEL_KINDS) {
      const group = document.createElement("optgroup");
      group.label = kind.label;
      regions
        .getLabels()
        .filter((item) => item.kind === kind.id && item.id !== currentId)
        .sort((a, b) => flatName(a.name).localeCompare(flatName(b.name)))
        .forEach((item) => {
          const mark = regions.getRegion(item.id) ? "✓ " : "";
          group.append(new Option(mark + flatName(item.name), item.id));
        });
      if (group.children.length) relinkSelect.append(group);
    }
  }

  function updateSaveUi(message, isError = false) {
    const dirty = session.isDirty();
    saveBtn.classList.toggle("is-dirty", dirty);
    saveStatus.classList.toggle("is-error", isError);
    saveStatus.textContent =
      message || (dirty ? "Alterações ainda não salvas no projeto." : "Tudo salvo no projeto.");
  }

  function render() {
    if (!regions.isEditing()) return;
    fillOptions();
    const id = regions.getSelectedId();
    const region = id ? regions.getRegion(id) : null;
    const points = regions.getDraftSize();
    const drawing = points !== null;

    drawBtn.hidden = drawing;
    drawBtn.disabled = !id;
    drawBtn.textContent = region ? "Desenhar outra parte" : "Desenhar contorno";
    finishBtn.hidden = undoBtn.hidden = cancelBtn.hidden = !drawing;
    finishBtn.disabled = points < 3;
    undoBtn.disabled = !points;
    deleteBtn.hidden = drawing || !region;

    const importing = regions.isImporting();
    importBtn.hidden = drawing || importing;
    importBtn.disabled = !id;
    placeBtn.hidden = discardBtn.hidden = !importing;
    if (importing) drawBtn.hidden = deleteBtn.hidden = true;
    const orphan = Boolean(region) && !regions.getLabel(id);
    relinkField.hidden = !region || drawing || importing;
    if (!relinkField.hidden) fillRelinkOptions(id);

    if (importing) {
      status.textContent =
        "Ajuste a forma: ponto do centro move, o do canto redimensiona e o de cima gira. Depois confirme.";
    } else if (drawing) {
      status.textContent = `Desenhando: ${points} ponto(s). Clique no mapa para adicionar.`;
    } else if (!id) {
      status.textContent = "Escolha um nome na lista ou clique num contorno existente.";
    } else if (orphan) {
      status.textContent = "Contorno sem vínculo. Escolhe um nome em 'Vincular contorno a'.";
    } else if (region) {
      status.textContent = `Contorno com ${region.polygons.length} parte(s). Arraste os pontos para ajustar.`;
    } else {
      status.textContent = "Sem contorno ainda. Clique em Desenhar contorno.";
    }
    showImage(id);
    updateSaveUi();
  }

  select.addEventListener("change", () => {
    regions.select(select.value);
    select.blur();
  });

  relinkSelect.addEventListener("change", () => {
    const newId = relinkSelect.value;
    relinkSelect.blur();
    if (!newId) return;
    const name = flatName(regions.getLabel(newId).name);
    if (
      regions.getRegion(newId) &&
      !confirm(`"${name}" já tem contorno. Juntar os dois? Separar depois não é simples.`)
    ) {
      relinkSelect.value = "";
      return;
    }
    regions.relink(newId);
  });

  const actions = [
    [drawBtn, regions.startDrawing],
    [finishBtn, regions.finishDrawing],
    [undoBtn, regions.undoPoint],
    [cancelBtn, regions.cancelDrawing],
    [placeBtn, regions.confirmImport],
    [discardBtn, regions.cancelImport],
  ];
  for (const [button, action] of actions) {
    button.addEventListener("click", () => {
      button.blur(); // senão Enter reativaria o botão em vez de concluir o desenho
      action();
    });
  }
  importBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = ""; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    try {
      regions.startImport(await readShapeFile(file));
    } catch (error) {
      status.textContent = error.message || "Não foi possível ler o arquivo.";
    }
  });
  deleteBtn.addEventListener("click", () => {
    const id = regions.getSelectedId();
    const label = regions.getLabel(id);
    const name = label ? flatName(label.name) : id;
    if (confirm(`Apagar o contorno de "${name}"?`)) {
      regions.removeSelected();
    }
  });
  downloadBtn.addEventListener("click", () => regions.downloadJSON());
  $("[data-region-reset]").addEventListener("click", () => {
    if (
      confirm(
        "Voltar ao que está salvo no projeto? Contornos ainda não salvos serão apagados.",
      )
    ) {
      session.resetToSeed();
    }
  });
  saveBtn.addEventListener("click", async () => {
    const orphans = regions.getOrphanIds();
    if (
      orphans.length &&
      !confirm(
        `${orphans.length} contorno(s) sem nome vinculado: ${orphans.join(", ")}.\n\nSalvar mesmo assim?`,
      )
    ) {
      return;
    }
    saveBtn.disabled = true;
    updateSaveUi("Salvando...");
    const result = await session.saveToProject();
    saveBtn.disabled = false;
    updateSaveUi(result.message, !result.ok);
  });

  window.addEventListener(
    "keydown",
    (event) => {
      const importing = regions.isImporting();
      if (!importing && regions.getDraftSize() === null) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(event.target?.tagName)) return;
      const action = (
        importing
          ? { Enter: regions.confirmImport, Escape: regions.cancelImport }
          : {
              Enter: regions.finishDrawing,
              Backspace: regions.undoPoint,
              Escape: regions.cancelDrawing,
            }
      )[event.key];
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      action();
    },
    true,
  );

    regions.onChange(render);
  labels.onChange(() => {
    if (!labels.isDirty()) imageChanged = false;
    render();
  });

  return {
    open() {
      if (!imageChanged) labelsWereDirty = labels.isDirty();
      panel.removeAttribute("hidden");
      regions.setEditing(true);
    },
    close() {
      panel.setAttribute("hidden", "");
      regions.setEditing(false);
    },
    panel,
    session,
  };
}
