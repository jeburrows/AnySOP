import type { Project } from "../model";
import { planSteps, stripMarkdown } from "./common";

/** Markdown manual. Images are referenced as `images/step-NN.png` (the caller supplies the files). */
export function exportMarkdown(project: Project, opts: { stepNumbers?: boolean } = {}): string {
  const stepNumbers = opts.stepNumbers ?? true;
  const lines: string[] = [];
  lines.push(`# ${stripMarkdown(project.title) || "Untitled manual"}`, "");
  if (project.description.trim()) lines.push(project.description.trim(), "");

  for (const { step, heading, label: makeLabel, imageName } of planSteps(project)) {
    const hashes = "#".repeat(Math.min(6, step.level + 1));
    const label = makeLabel(stepNumbers);
    lines.push(`${hashes} ${label}`, "");
    const text = step.instructions.trim();
    const image = imageName ? `![${(step.image?.alt || stripMarkdown(heading)).replace(/[\[\]]/g, "")}](images/${imageName})` : "";
    const parts = step.instructionsPosition === "above" ? [text, image] : [image, text];
    for (const part of parts) if (part) lines.push(part, "");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
