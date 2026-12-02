import type { Project, Step } from "../model";
import { numberSteps } from "../steps";

/** Plain-text version of inline Markdown (for alt text, filenames, headings in PDF fallbacks). */
export function stripMarkdown(md: string): string {
  return md
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ExportStep {
  step: Step;
  number: string; // "1", "1.1"
  heading: string; // title or "Step N"
  label: (withNumber: boolean) => string; // "1.1. Title", or just "Step 3" for untitled steps
  imageName: string | null; // e.g. "step-03.png"
}

export function planSteps(project: Project): ExportStep[] {
  const numbers = numberSteps(project.steps);
  return project.steps.map((step, i) => ({
    step,
    number: numbers[i],
    heading: step.title.trim() || `Step ${numbers[i]}`,
    label: (withNumber: boolean) => (step.title.trim() ? (withNumber ? `${numbers[i]}. ${step.title.trim()}` : step.title.trim()) : `Step ${numbers[i]}`),
    imageName: step.image ? `step-${String(i + 1).padStart(2, "0")}.png` : null,
  }));
}

export function slugify(s: string): string {
  const out = s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return out || "manual";
}
