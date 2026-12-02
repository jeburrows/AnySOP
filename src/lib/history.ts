/** Small undo/redo stack. Entries are immutable snapshots, so sharing references is safe. */
export interface History<T> { past: T[]; future: T[] }

export const emptyHistory = <T,>(): History<T> => ({ past: [], future: [] });

export function record<T>(h: History<T>, current: T, limit = 100): History<T> {
  const past = [...h.past, current];
  if (past.length > limit) past.shift();
  return { past, future: [] };
}

export function undo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  if (h.past.length === 0) return null;
  const value = h.past[h.past.length - 1];
  return { value, history: { past: h.past.slice(0, -1), future: [current, ...h.future] } };
}

export function redo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  if (h.future.length === 0) return null;
  const [value, ...future] = h.future;
  return { value, history: { past: [...h.past, current], future } };
}
