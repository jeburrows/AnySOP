import { create } from "zustand";
import { useStore } from "./store";

export type Choice = "save" | "discard" | "cancel";

/** State for the "unsaved changes" dialog: `resolve` is set while it is showing. */
export const useGuard = create<{ resolve: ((c: Choice) => void) | null }>(() => ({ resolve: null }));

let pending: Promise<boolean> | null = null;

/**
 * Call before anything that would throw away the open manual (New, Open, closing the window).
 * Resolves true when it is fine to go on: nothing unsaved, "Don't save", or "Save" succeeded.
 * Resolves false when the user cancelled or cancelled the save dialog.
 * `save` must resolve true only if the file was actually written.
 */
export function confirmUnsaved(save: () => Promise<boolean>): Promise<boolean> {
  if (!useStore.getState().dirty) return Promise.resolve(true);
  if (pending) return pending; // e.g. close clicked twice while the dialog is open
  pending = (async () => {
    const choice = await new Promise<Choice>((resolve) => useGuard.setState({ resolve }));
    useGuard.setState({ resolve: null });
    if (choice === "cancel") return false;
    if (choice === "discard") return true;
    try { return await save(); } catch { return false; }
  })().finally(() => { pending = null; });
  return pending;
}
