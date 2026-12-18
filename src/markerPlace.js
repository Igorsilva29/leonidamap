import { listName } from "./labels.js";

/**
 * Descobre em que bairro / cidade / condado um marcador está.
 * Com `place` (escolha manual) vale o nome escolhido; sem ele, os contornos que
 * contêm o ponto. Nada disso é gravado: é recalculado a cada leitura.
 */
export function createPlaceResolver({ labels, regions }) {
  return function resolve(item) {
    const byId = new Map(labels.getItems().map((label) => [label.id, label]));
    const chosen = item.place ? byId.get(item.place) : null;

    const chain = [];
    if (chosen) {
      for (
        let label = chosen;
        label && !chain.includes(label);
        label = byId.get(label.parent)
      ) {
        chain.push(label);
      }
    } else if (Number.isFinite(item.x) && Number.isFinite(item.y)) {
      chain.push(...regions.labelsAt(item.x, item.y));
    }

    const county = byId.get(chain[0]?.county);
    if (county && !chain.includes(county)) chain.push(county);

    return {
      manual: Boolean(chosen),
      text: [...new Set(chain.map((label) => listName(label.name)))].join(
        " · ",
      ),
    };
  };
}
