import { annotationsToSvg, type Annotation } from "../annotations";

function toDataUrl(png: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < png.length; i += 0x8000) bin += String.fromCharCode(...png.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(bin)}`;
}

/** Burn annotations into the screenshot and return PNG bytes. Browser/webview only. */
export async function flattenStepImage(png: Uint8Array, annotations: Annotation[], width: number, height: number): Promise<Uint8Array> {
  if (annotations.length === 0) return png;
  const href = toDataUrl(png);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><image href="${href}" x="0" y="0" width="${width}" height="${height}"/>${annotationsToSvg(annotations, href, width, height)}</svg>`;
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("Could not render annotations"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}
