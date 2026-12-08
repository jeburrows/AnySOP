import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import SupportLink from "./components/SupportLink";
import { useEffect, useState } from "react";
import ExportDialog from "./components/ExportDialog";
import { Icons } from "./components/icons";
import ThemePicker from "./components/ThemePicker";
import StepEditor from "./components/StepEditor";
import StepList from "./components/StepList";
import UnsavedDialog from "./components/UnsavedDialog";
import { openFromOs, openProject, saveProject, toPng } from "./lib/files";
import { confirmUnsaved } from "./lib/guard";
import { newProject } from "./lib/model";
import { useStore } from "./lib/store";

/** True when it is OK to replace or close the open manual (asks about unsaved changes first). */
const okToLeave = () => confirmUnsaved(() => saveProject());

export default function App() {
  const title = useStore((s) => s.project.title);
  const description = useStore((s) => s.project.description);
  const dirty = useStore((s) => s.dirty);
  const stepCount = useStore((s) => s.project.steps.length);
  const filePath = useStore((s) => s.filePath);
  const { setTitle, setDescription, addStep, load } = useStore.getState();
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    const p = newProject();
    load(p, {}, null);
  }, [load]);

  // Paste an image anywhere (outside text fields) -> new step. Drop image files -> one step each.
  useEffect(() => {
    const addFiles = async (files: File[]) => {
      for (const f of files.filter((f) => f.type.startsWith("image/"))) {
        const { png, width, height } = await toPng(f);
        useStore.getState().addImageStep(png, width, height);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.some((f) => f.type.startsWith("image/"))) {
        e.preventDefault();
        void addFiles(files);
      }
    };
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      void addFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  // Closing the window with unsaved changes asks first.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    const inTauri = "__TAURI_INTERNALS__" in window;
    if (inTauri) {
      void getCurrentWindow().onCloseRequested(async (e) => {
        e.preventDefault();
        if (await okToLeave()) await getCurrentWindow().destroy();
      }).then((u) => { if (cancelled) u(); else unlisten = u; });
    }
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!inTauri && useStore.getState().dirty) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => { cancelled = true; unlisten?.(); window.removeEventListener("beforeunload", beforeUnload); };
  }, []);

  // A project opened from the OS (double-click, "Open with"): the shell queues the path; load it at launch and whenever another arrives.
  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    let busy = false;
    const pickUp = async () => {
      if (busy) return;
      busy = true;
      try {
        const paths = await invoke<string[]>("take_opened_files");
        const path = paths[paths.length - 1]; // one project is open at a time
        if (path) await openFromOs(path, okToLeave);
      } finally { busy = false; }
    };
    // listen first, then check what is already waiting, so a file arriving in between is not missed
    void listen("open-file", () => void pickUp()).then((u) => { if (cancelled) u(); else unlisten = u; void pickUp(); });
    return () => { cancelled = true; unlisten?.(); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveProject(e.shiftKey);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
        e.preventDefault();
        void openProject(okToLeave);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="app">
      <header>
        <button className="hbtn" onClick={() => void okToLeave().then((ok) => { if (ok) load(newProject(), {}, null); })} title="New document">{Icons.newDoc}<span>New</span></button>
        <button className="hbtn" onClick={() => void openProject(okToLeave)} title="Open (⌘/Ctrl+O)">{Icons.open}<span>Open</span></button>
        <button className={`hbtn${!dirty && filePath ? " quiet" : ""}`} onClick={() => void saveProject()} title="Save (⌘/Ctrl+S)">
          {Icons.save}<span>Save</span>{dirty && <i className="dirty" title="Unsaved changes" />}
        </button>
        <button className="hbtn" onClick={() => void saveProject(true)} title="Save as (⇧⌘/Ctrl+S)">{Icons.saveAs}<span>Save as</span></button>
        <button className="hbtn" onClick={() => setExporting(true)} title="Export to PDF, HTML or Markdown">{Icons.export}<span>Export</span></button>
        <span className="dim path" title={filePath ?? ""}>{filePath ? filePath.split(/[\\/]/).pop() : "Unsaved"}</span>
        <SupportLink />
        <ThemePicker />
      </header>
      <aside>
        <section className="side-section">
          <h4 className="side-head">Title</h4>
          <input className="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title" />
          <textarea className="doc-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional, Markdown supported)" />
        </section>
        <section className="side-section grow">
          <h4 className="side-head">Steps <span className="count">{stepCount}</span></h4>
          <StepList />
          <button className="add" onClick={addStep}>{Icons.plus}<span>Add step</span></button>
        </section>
      </aside>
      <main>
        <StepEditor />
      </main>
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      <UnsavedDialog />
    </div>
  );
}
