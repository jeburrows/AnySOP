import type { Annotation } from "./annotations";

export const FORMAT_VERSION = 1;
export const MAX_LEVEL = 5;

export type InstructionsPosition = "above" | "below";


export interface StepImage {
  mediaId: string; // key into Project media; stored as media/<mediaId>.png
  width: number;
  height: number;
  alt: string;
}

export interface Step {
  id: string;
  level: number; // 1 = top level, 2 = sub-step (1.1) ...
  title: string; // Markdown (inline)
  instructions: string; // Markdown
  instructionsPosition: InstructionsPosition;
  image: StepImage | null;
  annotations: Annotation[];
}

export interface Project {
  version: number;
  id: string;
  title: string;
  description: string; // Markdown
  steps: Step[];
}

/** Binary media kept alongside the project (original, un-annotated screenshots). */
export type MediaMap = Record<string, Uint8Array>;

export function newId(): string {
  return crypto.randomUUID();
}

export function newStep(level = 1): Step {
  return {
    id: newId(),
    level,
    title: "",
    instructions: "",
    instructionsPosition: "above",
    image: null,
    annotations: [],
  };
}

export function newProject(): Project {
  return {
    version: FORMAT_VERSION,
    id: newId(),
    title: "Untitled manual",
    description: "",
    steps: [newStep()],
  };
}
