import { message, open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { deserializeProject, serializeProject } from "./persist";
import { normalizeSvg, svgIntrinsicSize } from "./svg";
import { useStore } from "./store";

const filters = [{ name: "AnySOP project", extensions: ["anysop"] }];
// projects saved under the app's earlier name (.sopit) still open
const openFilters = [{ name: "AnySOP project", extensions: ["anysop", "sopit"] }];

/** `beforeLoad` runs after a file is chosen and can veto replacing the current manual (return false). */
export async function openProject(beforeLoad?: () => Promise<boolean>) {
  const path = await open({ multiple: false, filters: openFilters });
  if (typeof path !== "string") return;
  await openProjectAt(path, beforeLoad);
}

/** Open a specific project file (used for files opened from the OS, e.g. a double-click). */
export async function openProjectAt(path: string, beforeLoad?: () => Promise<boolean>) {
  if (beforeLoad && !(await beforeLoad())) return;
  const { project, media } = deserializeProject(await readFile(path));
  useStore.getState().load(project, media, path);
}

/** Open a file the OS handed us; problems are shown to the person instead of failing silently. */
export async function openFromOs(path: string, beforeLoad?: () => Promise<boolean>) {
  try {
    await openProjectAt(path, beforeLoad);
  } catch (e) {
    const name = path.split(/[\\/]/).pop();
    await message(`${name} could not be opened.\n\n${e instanceof Error ? e.message : String(e)}`, { title: "AnySOP", kind: "error" });
  }
}

/** Resolves true only if the file was written (false if the user cancelled the save dialog). */
export async function saveProject(saveAs = false): Promise<boolean> {
  const { project, media, filePath } = useStore.getState();
  let path = filePath;
  if (!path || saveAs) {
    path = await save({ filters, defaultPath: `${project.title || "manual"}.anysop` });
    if (!path) return false;
  }
  await writeFile(path, serializeProject(project, media));
  useStore.getState().markSaved(path);
  return true;
}

export async function imageSize(png: Uint8Array): Promise<{ width: number; height: number }> {
  const bmp = await createImageBitmap(new Blob([png as BlobPart], { type: "image/png" }));
  const size = { width: bmp.width, height: bmp.height };
  bmp.close();
  return size;
}

const isSvg = (b: Blob) => b.type === "image/svg+xml" || /\.svg$/i.test((b as File).name ?? "");

async function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const out = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode the image"))), "image/png"));
  return new Uint8Array(await out.arrayBuffer());
}

/** SVGs can't go through createImageBitmap in every webview, so draw them via an <img> at a fixed, crisp size. */
async function svgToPng(blob: Blob, longEdge = 1024): Promise<{ png: Uint8Array; width: number; height: number }> {
  const text = await blob.text();
  const { width: iw, height: ih } = svgIntrinsicSize(text);
  const k = longEdge / Math.max(iw, ih);
  const width = Math.max(1, Math.round(iw * k)), height = Math.max(1, Math.round(ih * k));
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("This SVG could not be read. Try exporting it as PNG."));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalizeSvg(text, width, height))}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  return { png: await canvasToPng(canvas), width, height };
}

/** Re-encode any browser-decodable image file/blob (including SVG) to PNG bytes. */
export async function toPng(blob: Blob): Promise<{ png: Uint8Array; width: number; height: number }> {
  if (isSvg(blob)) return svgToPng(blob);
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0);
  const size = { width: bmp.width, height: bmp.height };
  bmp.close();
  return { png: await canvasToPng(canvas), ...size };
}

/** Crop PNG bytes to a rect (image pixels) and re-encode as PNG. */
export async function cropPng(
  png: Uint8Array, r: { x: number; y: number; w: number; h: number },
): Promise<{ png: Uint8Array; width: number; height: number }> {
  const bmp = await createImageBitmap(new Blob([png as BlobPart], { type: "image/png" }));
  const canvas = document.createElement("canvas");
  canvas.width = r.w;
  canvas.height = r.h;
  canvas.getContext("2d")!.drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/png"));
  return { png: new Uint8Array(await blob.arrayBuffer()), width: r.w, height: r.h };
}
