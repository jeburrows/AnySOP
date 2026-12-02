import { MAX_LEVEL, type Step } from "./model";

/** Clamp levels so the first step is level 1 and no step jumps more than one level deeper than its predecessor. */
export function normalizeLevels(steps: Step[]): Step[] {
  let prev = 0;
  return steps.map((s) => {
    const level = Math.max(1, Math.min(s.level, prev + 1, MAX_LEVEL));
    prev = level;
    return level === s.level ? s : { ...s, level };
  });
}

/** Outline numbers such as "1", "1.1", "1.2", "2" for each step. */
export function numberSteps(steps: Step[]): string[] {
  const counters: number[] = [];
  return steps.map((s) => {
    counters.length = s.level; // drop deeper counters
    for (let i = 0; i < s.level; i++) counters[i] = counters[i] ?? 0;
    counters[s.level - 1] += 1;
    return counters.slice(0, s.level).join(".");
  });
}

export function indentStep(steps: Step[], id: string): Step[] {
  return normalizeLevels(steps.map((s) => (s.id === id ? { ...s, level: s.level + 1 } : s)));
}

export function outdentStep(steps: Step[], id: string): Step[] {
  return normalizeLevels(steps.map((s) => (s.id === id ? { ...s, level: Math.max(1, s.level - 1) } : s)));
}

/** Move one step to the position of another (dnd-kit semantic), then repair levels. */
export function moveStep(steps: Step[], activeId: string, overId: string): Step[] {
  const from = steps.findIndex((s) => s.id === activeId);
  const to = steps.findIndex((s) => s.id === overId);
  if (from < 0 || to < 0 || from === to) return steps;
  const next = steps.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return normalizeLevels(next);
}

/** Index range [start, end) of a step and all of its descendants. */
export function subtreeRange(steps: Step[], index: number): [number, number] {
  const level = steps[index].level;
  let end = index + 1;
  while (end < steps.length && steps[end].level > level) end++;
  return [index, end];
}

/** Move a step together with its sub-steps up/down by one sibling-or-parent slot. */
export function moveSubtree(steps: Step[], id: string, direction: -1 | 1): Step[] {
  const i = steps.findIndex((s) => s.id === id);
  if (i < 0) return steps;
  const [start, end] = subtreeRange(steps, i);
  const block = steps.slice(start, end);
  const rest = [...steps.slice(0, start), ...steps.slice(end)];
  let target: number;
  if (direction === -1) {
    if (start === 0) return steps;
    // jump over the previous sibling's whole subtree (or one step if it is a deeper leaf)
    let j = start - 1;
    while (j > 0 && steps[j].level > block[0].level) j--;
    target = j;
  } else {
    if (end >= steps.length) return steps;
    const [, nextEnd] = subtreeRange(steps, end);
    target = nextEnd - block.length;
  }
  rest.splice(target, 0, ...block);
  return normalizeLevels(rest);
}
