import { useEffect } from "react";
import { useGuard } from "../lib/guard";
import { useStore } from "../lib/store";

export default function UnsavedDialog() {
  const resolve = useGuard((s) => s.resolve);
  const name = useStore((s) => (s.filePath ? s.filePath.split(/[\\/]/).pop() : s.project.title.trim() || "this manual"));
  useEffect(() => {
    if (!resolve) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") resolve("cancel"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resolve]);
  if (!resolve) return null;
  return (
    <div className="backdrop" onClick={() => resolve("cancel")}>
      <div className="dialog" role="alertdialog" aria-labelledby="unsaved-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="unsaved-title">Save changes to “{name}”?</h3>
        <p className="hint">Your changes will be lost if you don’t save them.</p>
        <div className="actions">
          <button onClick={() => resolve("discard")}>Don’t save</button>
          <button onClick={() => resolve("cancel")}>Cancel</button>
          <button className="primary" autoFocus onClick={() => resolve("save")}>Save</button>
        </div>
      </div>
    </div>
  );
}
