import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { FORMAT_VERSION, type MediaMap, type Project } from "./model";

/** .anysop = zip { project.json, media/<mediaId>.png } */
export function serializeProject(project: Project, media: MediaMap): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "project.json": strToU8(JSON.stringify(project, null, 2)),
  };
  const used = new Set(project.steps.flatMap((s) => (s.image ? [s.image.mediaId] : [])));
  for (const [id, bytes] of Object.entries(media)) {
    if (used.has(id)) files[`media/${id}.png`] = bytes;
  }
  // PNG is already compressed: store media, deflate the JSON.
  return zipSync(files, { level: 6, mem: 8 });
}

export function deserializeProject(data: Uint8Array): { project: Project; media: MediaMap } {
  const files = unzipSync(data);
  const raw = files["project.json"];
  if (!raw) throw new Error("Not an AnySOP file: project.json is missing");
  const project = JSON.parse(strFromU8(raw)) as Project;
  if (typeof project.version !== "number" || project.version > FORMAT_VERSION) {
    throw new Error(`Unsupported project version: ${project.version}`);
  }
  const media: MediaMap = {};
  for (const [name, bytes] of Object.entries(files)) {
    const m = /^media\/(.+)\.png$/.exec(name);
    if (m) media[m[1]] = bytes;
  }
  return { project, media };
}
