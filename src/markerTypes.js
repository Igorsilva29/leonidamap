import carLuxuryIcon from "./assets/carluxury.svg";

/**
 * Registro dos tipos de marcador.
 * Para criar um novo tipo (ex.: "Propriedade"), basta adicionar uma entrada aqui:
 * o formulário, o popup, o filtro e o salvamento são gerados a partir de `fields`.
 *
 * Campos (`fields`):
 *  - key       nome da propriedade no markers.json
 *  - label     rótulo no formulário e no popup
 *  - input     "text" | "select" | "bool" | "image" (envia arquivo; grava o caminho)
 *  - options   (select) lista { value, label }; "" = não informado
 *  - required  (text) obrigatório para criar
 * A localização (x, y) é comum a todos os tipos e escolhida no mapa.
 */

const NOT_INFORMED = { value: "", label: "— não informado —" };

export const MARKER_TYPES = [
  {
    id: "car",
    label: "Carro",
    plural: "Carros",
    icon: carLuxuryIcon,
    /** Largura do ícone (px) no zoom de referência; cresce/diminui com --zoom-scale. */
    iconWidth: 24,
    /**
     * Zoom a partir do qual o ícone aparece (some ao afastar mais que isso).
     * 1,5 = depois da camada dos condados; os nomes de cidade entram no mesmo zoom.
     */
    minZoom: 1.5,
    fields: [
      {
        key: "name",
        label: "Nome do carro",
        input: "text",
        required: true,
        placeholder: "Ex.: Cheetah Classic",
      },
      {
        key: "carType",
        label: "Tipo",
        input: "select",
        options: [
          NOT_INFORMED,
          { value: "luxury", label: "Luxo" },
          { value: "sports", label: "Esportivo" },
          { value: "muscle", label: "Muscle" },
          { value: "classic", label: "Clássico" },
          { value: "sedan", label: "Sedã" },
          { value: "suv", label: "SUV" },
          { value: "truck", label: "Caminhonete" },
          { value: "motorcycle", label: "Moto" },
          { value: "other", label: "Outro" },
        ],
      },
      {
        key: "access",
        label: "Acesso",
        input: "select",
        options: [
          NOT_INFORMED,
          { value: "purchase", label: "Compra" },
          { value: "steal", label: "Roubo" },
          { value: "mission", label: "Missão" },
          { value: "exclusive", label: "Exclusivo" },
          { value: "spawn", label: "Aparece na rua" },
          { value: "other", label: "Outro" },
        ],
      },
      { key: "insurance", label: "Seguro", input: "bool" },
      { key: "tracker", label: "Rastreador", input: "bool" },
      {
        key: "storage",
        label: "Armazenamento",
        input: "select",
        options: [
          NOT_INFORMED,
          { value: "own-garage", label: "Garagem própria" },
          { value: "public-garage", label: "Garagem pública" },
          { value: "any-garage", label: "Qualquer garagem" },
          { value: "not-storable", label: "Não armazenável" },
        ],
      },
      { key: "image", label: "Imagem", input: "image" },
    ],
  },
];

export function getMarkerType(id) {
  return MARKER_TYPES.find((type) => type.id === id) || null;
}

/** Valor inicial de cada campo de um tipo. */
export function defaultsFor(type) {
  const values = {};
  for (const field of type.fields) {
    values[field.key] = field.input === "bool" ? false : "";
  }
  return values;
}

/** Converte um valor bruto (JSON, formulário) para o formato do campo. */
export function coerceField(field, raw) {
  if (field.input === "bool") return raw === true || raw === "true";
  return String(raw ?? "").trim();
}

/** Texto legível de um valor (popup). */
export function displayValue(field, value) {
  if (field.input === "image") return value ? "Sim" : "";
  if (field.input === "bool") return value ? "Sim" : "Não";
  if (field.input === "select") {
    const option = field.options.find((entry) => entry.value === value);
    return option && option.value !== "" ? option.label : "";
  }
  return String(value ?? "");
}
