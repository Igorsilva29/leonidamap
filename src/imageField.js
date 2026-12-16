import { prepareImage, uploadMarkerImage } from "./markerImages.js"

export function createImageField({ label, name = "", value = "", onChange }) {
    const wrap = document.createElement("div");
    wrap.className = "image-field";

    const title = document.createElement("span");
    title.className = "image-field__title";
    title.textContent = label;

    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = name;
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

    file.addEventListener("change", async () => {
        const chosen = file.files?.[0];
        if (!chosen) return;
        refresh("Enviando...");
        try {
            hidden.value = await uploadMarkerImage(await prepareImage(chosen));
            refresh("Imagem enviada.");
            onChange(hidden.value);
        } catch (error) {
            refresh(error.message || "Falha ao enviar a imagem.", true);
        }   finally {
            file.value = "";
        }
    });

    remove.addEventListener("click", () => {
        hidden.value = "";
        refresh("Imagem removida.");
        onChange("");
    });

    wrap.append(title, preview, file, remove, note, hidden);
    refresh();

    return {
        el: wrap,
        setValue(next) {
            if ((next || "") === hidden.value) return;
            hidden.value = next || "";
            refresh();
        },
    };
}

export function createLabelImageSlot(container, { getItems, setImage }) {
    let currentId = null;
    let field = null;

    return function show(id) {
        const label = id ? getItems().find((item) => item.id === id) : null;
        if (!label) {
            currentId = field = null;
            container.replaceChildren();
            return;
        }
        if (id === currentId) {
            field.setValue(label.image);
            return;
        }
        currentId = id;
        field = createImageField({
            label: "Imagem (opcional)",
            value: label.image,
            onChange: (path) => setImage(id, path),
        });
        container.replaceChildren(field.el);
    };
}