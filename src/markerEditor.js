import { prepareImage, uploadMarkerImage } from "./markerImages.js";
import { coerceField, defaultsFor, getMarkerType } from "./markerTypes.js";

/**
 * Painel de marcadores: escolhe o tipo, pede os campos do tipo e a localização
 * (clique no mapa), cria / edita / apaga e salva no projeto.
 */
export function initMarkerEditor({ markers }) {
  const $ = (selector) => document.querySelector(selector);
  const panel = $("[data-marker-panel]");
  if (!panel) return { open() {}, close() {}, isOpen: () => false };

  const hint = $("[data-marker-hint]");
  const typeSelect = $("[data-marker-type]");
  const form = $("[data-marker-form]");
  const fieldsBox = $("[data-marker-fields]");
  const submitBtn = $("[data-marker-submit]");
  const cancelBtn = $("[data-marker-cancel]");
  const doneBtn = $("[data-marker-done]");
  const deleteBtn = $("[data-marker-delete]");
  const saveBtn = $("[data-marker-save]");
  const downloadBtn = $("[data-marker-download]");
  const saveStatus = $("[data-marker-save-status]");
  const status = $("[data-marker-status]");

  /** "idle" (só lista/ajuda) · "new" (criando) · "edit" (marcador selecionado). */
  let mode = "idle";
  let open = false;

  for (const type of markers.types) typeSelect.add(new Option(type.label, type.id));

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("is-error", isError);
  }

  function updateSaveUi(message, isError = false) {
    const dirty = markers.isDirty();
    saveBtn.classList.toggle("is-dirty", dirty);
    saveStatus.classList.toggle("is-error", isError);
    saveStatus.textContent =
      message ||
      (dirty ? "Alterações ainda não salvas no projeto." : "Tudo salvo no projeto.");
  }

  // --- Formulário gerado a partir do tipo ---------------------------------
  function renderFields(type, values) {
    fieldsBox.replaceChildren();
    for (const field of type.fields) {
      if (field.input === "image") {
        fieldsBox.append(renderImageField(field, values[field.key]));
        continue;
      }
      const label = document.createElement("label");
      label.append(field.label);

      let control;
      if (field.input === "text") {
        control = document.createElement("input");
        control.type = "text";
        control.placeholder = field.placeholder || "";
        control.autocomplete = "off";
      } else {
        control = document.createElement("select");
        const options =
          field.input === "bool"
            ? [
                { value: "false", label: "Não" },
                { value: "true", label: "Sim" },
              ]
            : field.options;
        for (const option of options) control.add(new Option(option.label, option.value));
      }
      control.name = field.key;
      const value = values[field.key];
      control.value = field.input === "bool" ? String(Boolean(value)) : (value ?? "");
      label.append(control);
      fieldsBox.append(label);
    }
  }

  /**
   * Campo de imagem: escolher arquivo → reduz → envia ao servidor de desenvolvimento
   * (public/marker-images/) → guarda só o caminho em um input oculto (name = key).
   */
  function renderImageField(field, value) {
    const wrap = document.createElement("div");
    wrap.className = "image-field";

    const title = document.createElement("span");
    title.className = "image-field__title";
    title.textContent = field.label;

    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = field.key;
    hidden.value = value || "";

    const preview = document.createElement("img");
    preview.className = "image-field__preview";
    preview.alt = "";

    const file = document.createElement("input");
    file.type = "file";
    file.accept = "image/*";

    const note = document.createElement("span");
    note.className = "image-field__note";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "danger";
    remove.textContent = "Remover imagem";

    function refresh(message = "", isError = false) {
      const has = Boolean(hidden.value);
      preview.hidden = !has;
      remove.hidden = !has;
      if (has) preview.src = hidden.value;
      note.textContent = message;
      note.classList.toggle("is-error", isError);
    }

    function commit() {
      // Faz o editor tratar como digitação (atualiza o marcador selecionado, se houver).
      form.dispatchEvent(new Event("input", { bubbles: true }));
    }

    file.addEventListener("change", async () => {
      const chosen = file.files?.[0];
      if (!chosen) return;
      refresh("Enviando…");
      try {
        hidden.value = await uploadMarkerImage(await prepareImage(chosen));
        refresh("Imagem enviada.");
        commit();
      } catch (error) {
        refresh(error.message || "Falha ao enviar a imagem.", true);
      } finally {
        file.value = "";
      }
    });

    remove.addEventListener("click", () => {
      hidden.value = "";
      refresh("Imagem removida.");
      commit();
    });

    wrap.append(title, preview, file, remove, note, hidden);
    refresh();
    return wrap;
  }

  function currentType() {
    return getMarkerType(typeSelect.value);
  }

  function readValues(type) {
    const values = {};
    for (const field of type.fields) {
      values[field.key] = coerceField(field, form.elements[field.key]?.value);
    }
    return values;
  }

  function readPosition() {
    const x = form.elements.x.value === "" ? NaN : Number(form.elements.x.value);
    const y = form.elements.y.value === "" ? NaN : Number(form.elements.y.value);
    return { x, y, valid: Number.isFinite(x) && Number.isFinite(y) };
  }

  function writePosition(x, y) {
    form.elements.x.value = Number.isFinite(x) ? x : "";
    form.elements.y.value = Number.isFinite(y) ? y : "";
  }

  function showButtons() {
    const isNew = mode === "new";
    const isEdit = mode === "edit";
    submitBtn.hidden = !isNew;
    cancelBtn.hidden = !isNew;
    doneBtn.hidden = !isEdit;
    deleteBtn.hidden = !isEdit;
    typeSelect.disabled = isEdit;
  }

  function setMode(next) {
    mode = next;
    form.hidden = mode === "idle";
    showButtons();
  }

  // --- Criar ---------------------------------------------------------------
  /** Marca o local no mapa: o pin já aparece com o ícone do tipo escolhido. */
  function moveDraft(pos) {
    writePosition(pos.x, pos.y);
    markers.setDraft(currentType().id, pos, moveDraft);
    setStatus(
      `Local marcado (${Math.round(pos.x)}, ${Math.round(pos.y)}). Preencha as informações e clique em Adicionar. Para mudar o local, arraste o pin ou clique em outro ponto.`,
    );
  }

  /** Começa um novo marcador no ponto clicado (campos em branco). */
  function startNewAt(pos) {
    markers.select(null);
    renderFields(currentType(), defaultsFor(currentType()));
    setMode("new");
    moveDraft(pos);
    form.elements.name?.focus();
  }

  // Clicar no mapa vazio: marca o local (ou move o pin, se já está criando um).
  markers.onMapClick((pos) => {
    if (!open) return;
    if (mode === "new") moveDraft(pos);
    else startNewAt(pos);
  });

  function submitNew() {
    const type = currentType();
    const values = readValues(type);
    const pos = readPosition();
    const required = type.fields.filter((field) => field.required && !values[field.key]);
    if (required.length) {
      setStatus(`Preencha: ${required.map((field) => field.label).join(", ")}.`, true);
      form.elements[required[0].key]?.focus();
      return;
    }
    if (!pos.valid) {
      setStatus("Marque o local: clique no mapa ou digite X e Y.", true);
      return;
    }
    markers.clearDraft();
    const item = markers.add(type.id, { ...values, x: pos.x, y: pos.y });
    setStatus(item ? `“${item.name}” adicionado.` : "Não foi possível criar o marcador.", !item);
  }

  function cancelNew() {
    markers.clearDraft();
    setMode("idle");
    setStatus("Criação cancelada. Clique no mapa para marcar outro local.");
  }

  // --- Editar --------------------------------------------------------------
  markers.onSelect((item) => {
    if (!open) return;
    if (!item) {
      if (mode === "edit") {
        setMode("idle");
        setStatus("Nenhum marcador selecionado.");
      }
      return;
    }
    markers.clearDraft();
    const type = getMarkerType(item.type);
    typeSelect.value = type.id;
    renderFields(type, item);
    writePosition(item.x, item.y);
    setMode("edit");
    setStatus(`Editando: ${item.name || type.label} · arraste o pin para mover.`);
  });

  markers.onChange(() => {
    updateSaveUi();
    // Arrastar o pin no mapa atualiza X e Y no formulário.
    const item = markers.getSelected();
    if (item && mode === "edit" && !form.contains(document.activeElement)) {
      writePosition(item.x, item.y);
    }
  });

  form.addEventListener("input", () => {
    if (mode === "new") {
      const pos = readPosition();
      if (pos.valid) markers.setDraft(currentType().id, pos, moveDraft);
      return;
    }
    if (mode !== "edit") return;
    const item = markers.getSelected();
    if (!item) return;
    const type = getMarkerType(item.type);
    const values = readValues(type);
    const missing = type.fields.some((field) => field.required && !values[field.key]);
    if (missing) return;
    const pos = readPosition();
    markers.updateSelected(pos.valid ? { ...values, x: pos.x, y: pos.y } : values);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (mode === "new") submitNew();
  });

  // Trocar o tipo durante a criação: mesmo local, campos e ícone do novo tipo.
  typeSelect.addEventListener("change", () => {
    if (mode !== "new") return;
    const pos = readPosition();
    renderFields(currentType(), defaultsFor(currentType()));
    if (pos.valid) moveDraft(pos);
  });
  cancelBtn.addEventListener("click", cancelNew);
  doneBtn.addEventListener("click", () => markers.select(null));
  deleteBtn.addEventListener("click", () => {
    const item = markers.getSelected();
    if (!item) return;
    if (confirm(`Apagar “${item.name || getMarkerType(item.type).label}”?`)) {
      markers.removeSelected();
    }
  });
  downloadBtn.addEventListener("click", () => markers.downloadJSON());
  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    updateSaveUi("Salvando…");
    const result = await markers.saveToProject();
    saveBtn.disabled = false;
    updateSaveUi(result.message, !result.ok);
  });

  // --- Abrir / fechar ------------------------------------------------------
  function openPanel() {
    open = true;
    markers.setEditing(true);
    panel.removeAttribute("hidden");
    setMode("idle");
    hint.textContent =
      "Escolha o tipo de marcador e clique no mapa: o pin já aparece no local. Depois é só preencher as informações e adicionar. Clique num marcador existente para editar; arraste para mover.";
    setStatus("Clique no mapa para marcar o local.");
    updateSaveUi();
  }

  function closePanel() {
    open = false;
    markers.setEditing(false);
    panel.setAttribute("hidden", "");
    setMode("idle");
  }

  updateSaveUi();

  return {
    open: openPanel,
    close: closePanel,
    isOpen: () => open,
  };
}
