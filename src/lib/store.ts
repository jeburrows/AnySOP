import { create } from "zustand";
import type { Annotation } from "./annotations";
import { newProject, newStep, newId, type MediaMap, type Project, type Step, type StepImage } from "./model";
import { indentStep, moveStep, moveSubtree, normalizeLevels, outdentStep } from "./steps";

interface State {
  project: Project;
  media: MediaMap;
  selectedId: string | null;
  dirty: boolean;
  filePath: string | null;
  /** Most recently removed screenshot, kept so it can be restored. */
  removed: { stepId: string; image: StepImage; annotations: Annotation[] } | null;
  load(project: Project, media: MediaMap, filePath: string | null): void;
  markSaved(filePath: string): void;
  select(id: string): void;
  setTitle(title: string): void;
  setDescription(md: string): void;
  updateStep(id: string, patch: Partial<Step>): void;
  addStep(): void;
  deleteStep(id: string): void;
  reorder(activeId: string, overId: string): void;
  moveBlock(id: string, dir: -1 | 1): void;
  indent(id: string): void;
  outdent(id: string): void;
  setAnnotations(id: string, annotations: Annotation[]): void;
  removeImage(id: string): void;
  restoreImage(id: string): void;
  setImage(id: string, png: Uint8Array, width: number, height: number): void;
  /** Put an image into the selected step if it has none yet, otherwise into a new step after it. */
  addImageStep(png: Uint8Array, width: number, height: number): void;
  /** Swap a step's image (e.g. after cropping) and set its annotations. */
  replaceImage(id: string, png: Uint8Array, width: number, height: number, annotations: Annotation[]): void;
}

const edit = (s: State, steps: Step[]) => ({ project: { ...s.project, steps }, dirty: true });

export const useStore = create<State>((set) => ({
  project: newProject(),
  media: {},
  selectedId: null,
  dirty: false,
  filePath: null,
  removed: null,
  load: (project, media, filePath) =>
    set({ project, media, filePath, dirty: false, removed: null, selectedId: project.steps[0]?.id ?? null }),
  markSaved: (filePath) => set({ filePath, dirty: false }),
  select: (id) => set({ selectedId: id }),
  setTitle: (title) => set((s) => ({ project: { ...s.project, title }, dirty: true })),
  setDescription: (description) => set((s) => ({ project: { ...s.project, description }, dirty: true })),
  updateStep: (id, patch) =>
    set((s) => edit(s, s.project.steps.map((st) => (st.id === id ? { ...st, ...patch } : st)))),
  addStep: () =>
    set((s) => {
      const i = s.project.steps.findIndex((x) => x.id === s.selectedId);
      const level = i >= 0 ? s.project.steps[i].level : 1;
      const step = newStep(level);
      const steps = s.project.steps.slice();
      steps.splice(i >= 0 ? i + 1 : steps.length, 0, step);
      return { ...edit(s, normalizeLevels(steps)), selectedId: step.id };
    }),
  deleteStep: (id) =>
    set((s) => {
      const i = s.project.steps.findIndex((x) => x.id === id);
      const steps = normalizeLevels(s.project.steps.filter((x) => x.id !== id));
      const selectedId = steps[Math.min(i, steps.length - 1)]?.id ?? null;
      return { ...edit(s, steps), selectedId };
    }),
  reorder: (a, o) => set((s) => edit(s, moveStep(s.project.steps, a, o))),
  moveBlock: (id, dir) => set((s) => edit(s, moveSubtree(s.project.steps, id, dir))),
  indent: (id) => set((s) => edit(s, indentStep(s.project.steps, id))),
  outdent: (id) => set((s) => edit(s, outdentStep(s.project.steps, id))),
  removeImage: (id) =>
    set((s) => {
      const st = s.project.steps.find((x) => x.id === id);
      if (!st?.image) return {};
      const steps = s.project.steps.map((x) => (x.id === id ? { ...x, image: null, annotations: [] } : x));
      return { ...edit(s, steps), removed: { stepId: id, image: st.image, annotations: st.annotations } };
    }),
  restoreImage: (id) =>
    set((s) => {
      const r = s.removed;
      if (!r || r.stepId !== id) return {};
      const steps = s.project.steps.map((x) => (x.id === id ? { ...x, image: r.image, annotations: r.annotations } : x));
      return { ...edit(s, steps), removed: null };
    }),
  setAnnotations: (id, annotations) =>
    set((s) => edit(s, s.project.steps.map((st) => (st.id === id ? { ...st, annotations } : st)))),
  setImage: (id, png, width, height) =>
    set((s) => {
      const mediaId = newId();
      const steps = s.project.steps.map((st) =>
        st.id === id ? { ...st, image: { mediaId, width, height, alt: st.image?.alt ?? "" }, annotations: [] } : st,
      );
      return { ...edit(s, steps), media: { ...s.media, [mediaId]: png } };
    }),
  replaceImage: (id, png, width, height, annotations) =>
    set((s) => {
      const mediaId = newId();
      const steps = s.project.steps.map((st) =>
        st.id === id ? { ...st, image: { mediaId, width, height, alt: st.image?.alt ?? "" }, annotations } : st,
      );
      return { ...edit(s, steps), media: { ...s.media, [mediaId]: png } };
    }),
  addImageStep: (png, width, height) =>
    set((s) => {
      const mediaId = newId();
      const image = { mediaId, width, height, alt: "" };
      const i = s.project.steps.findIndex((x) => x.id === s.selectedId);
      const cur = i >= 0 ? s.project.steps[i] : null;
      const media = { ...s.media, [mediaId]: png };
      if (cur && !cur.image) {
        const steps = s.project.steps.map((st) => (st.id === cur.id ? { ...st, image, annotations: [] } : st));
        return { ...edit(s, steps), media };
      }
      const step = { ...newStep(cur?.level ?? 1), image };
      const steps = s.project.steps.slice();
      steps.splice(i >= 0 ? i + 1 : steps.length, 0, step);
      return { ...edit(s, normalizeLevels(steps)), media, selectedId: step.id };
    }),
}));
