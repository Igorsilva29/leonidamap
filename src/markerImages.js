const UPLOAD_ENDPOINT = "/__upload-marker-image";
const MAX_SIDE = 1280;

/** Só aceita caminhos gravados pelo próprio editor (evita `javascript:` e URLs externas no popup). */
export function isMarkerImagePath(value) {
  return typeof value === "string" && /^\/marker-images\/[\w.-]+$/.test(value);
}

/** Reduz a imagem (lado maior ≤ 1280 px) e converte para WebP (ou JPEG), mantendo o arquivo pequeno. */
export async function prepareImage(file) {
  if (!file.type.startsWith("image/")) throw new Error("O arquivo escolhido não é uma imagem.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (blob && blob.type === "image/webp") return blob;
  const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!jpeg) throw new Error("Não foi possível processar a imagem.");
  return jpeg;
}

/** Envia ao servidor de desenvolvimento, que grava em public/marker-images/. Devolve o caminho. */
export async function uploadMarkerImage(blob) {
  let response;
  try {
    response = await fetch(UPLOAD_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": blob.type },
      body: blob,
    });
  } catch {
    throw new Error("Servidor de desenvolvimento indisponível.");
  }
  if (response.status === 404) {
    throw new Error("Enviar imagem só funciona com `npm run dev`.");
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(text || `Erro ${response.status} ao enviar a imagem.`);
  }
  const { path } = await response.json();
  if (!isMarkerImagePath(path)) throw new Error("Resposta inesperada do servidor.");
  return path;
}
