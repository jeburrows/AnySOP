import MarkdownIt from "markdown-it";
import { useEffect, useMemo, useState } from "react";
import { toPng } from "../lib/files";
import { useStore } from "../lib/store";
import { numberSteps } from "../lib/steps";
import AnnotationCanvas, { clearCropUndo } from "./AnnotationCanvas";
import MarkdownEditor from "./MarkdownEditor";
import { Icons } from "./icons";

type View = "write" | "both" | "preview";
const VIEW_KEY = "anysop.instructions-view";
const loadView = (): View => { try { const v = localStorage.getItem(VIEW_KEY); return v === "write" || v === "preview" ? v : "both"; } catch { return "both"; } };

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

function useImageUrl(bytes: Uint8Array | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes) return setUrl(null);
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bytes]);
  return url;
}

export default function StepEditor() {
  const step = useStore((s) => s.project.steps.find((x) => x.id === s.selectedId) ?? null);
  const media = useStore((s) => (step?.image ? s.media[step.image.mediaId] : undefined));
  const { updateStep, setImage, setAnnotations, replaceImage, removeImage, restoreImage } = useStore.getState();
  const removed = useStore((s) => (s.removed && s.removed.stepId === s.selectedId ? s.removed : null));
  const number = useStore((s) => {
    const i = s.project.steps.findIndex((x) => x.id === s.selectedId);
    return i < 0 ? "" : numberSteps(s.project.steps)[i];
  });
  const imgUrl = useImageUrl(media);
  const [over, setOver] = useState(false);
  const [view, setViewState] = useState<View>(loadView);
  const setView = (v: View) => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ } };
  const html = useMemo(() => md.render(step?.instructions ?? ""), [step?.instructions]);

  if (!step) return <div className="empty">Add a step to get started.</div>;

  const loadImage = async (blob: Blob) => {
    const { png, width, height } = await toPng(blob);
    clearCropUndo(step.id);
    setImage(step.id, png, width, height);
  };
  /** Files picked with Browse: the first fills this step, any others become new steps after it. */
  const browse = async (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name));
    if (!files.length) return;
    await loadImage(files[0]);
    for (const f of files.slice(1)) {
      const { png, width, height } = await toPng(f);
      useStore.getState().addImageStep(png, width, height);
    }
  };
  const onDrop = (e: React.DragEvent) => {
    setOver(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (file) {
      e.preventDefault();
      e.stopPropagation(); // replaces this step's image; the app-level drop would add new steps
      void loadImage(file);
    }
  };

  const pos = step.instructionsPosition;

  return (
    <div className="editor">
      <div className="title-row">
        <span className="step-badge" title="Step number">{number}</span>
        <input
          className="title"
          value={step.title}
          placeholder="Step title"
          onChange={(e) => updateStep(step.id, { title: e.target.value })}
        />
      </div>

      <section className="card">
        <div className="card-head">
          <h4>Instructions</h4>
          <div className="seg" role="group" aria-label="How the instructions are shown while editing">
            <button className={view === "write" ? "on" : ""} onClick={() => setView("write")}>Markdown</button>
            <button className={view === "both" ? "on" : ""} onClick={() => setView("both")}>Side by side</button>
            <button className={view === "preview" ? "on" : ""} onClick={() => setView("preview")}>Preview</button>
          </div>
          <div className="seg" role="group" aria-label="Position of the instructions in the exported manual">
            <button className={pos === "above" ? "on" : ""} onClick={() => updateStep(step.id, { instructionsPosition: "above" })}>Text above screenshot</button>
            <button className={pos === "below" ? "on" : ""} onClick={() => updateStep(step.id, { instructionsPosition: "below" })}>Text below screenshot</button>
          </div>
        </div>
        <div className={`split${view === "both" ? "" : " one"}`}>
          {view !== "preview" && <MarkdownEditor value={step.instructions} onChange={(v) => updateStep(step.id, { instructions: v })} />}
          {view !== "write" && <div className="pane">
            <div className="pane-head"><span className="pane-label">Preview</span></div>
            {step.instructions.trim() ? (
              <div className="preview" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <div className="preview dim">Formatted text appears here.</div>
            )}
          </div>}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h4>Screenshot</h4>
          {step.image && (
            <div className="alt-row">
              <input
                className="alt"
                placeholder="Alt text (describes the image for accessibility)"
                value={step.image.alt}
                onChange={(e) => updateStep(step.id, { image: { ...step.image!, alt: e.target.value } })}
              />
              <span className="dim size">{step.image.width} × {step.image.height}</span>
              <label className="mini-btn" title="Replace the screenshot (annotations are cleared)">
                Replace…
                <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void loadImage(f); }} />
              </label>
              <button className="mini-btn danger" title="Remove the screenshot from this step (the step itself is kept)" onClick={() => { clearCropUndo(step.id); removeImage(step.id); }}>Remove</button>
            </div>
          )}
        </div>
        <div className={`shot${over ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
          {imgUrl && step.image ? (
            <AnnotationCanvas
              imageUrl={imgUrl}
              imageBytes={media!}
              stepId={step.id}
              width={step.image.width}
              height={step.image.height}
              annotations={step.annotations}
              onChange={(next) => setAnnotations(step.id, next)}
              onCrop={(png, w, h, anns) => replaceImage(step.id, png, w, h, anns)}
            />
          ) : (
            <div className="drop">
              <span className="drop-icon">{Icons.image}</span>
              <strong>Paste a screenshot</strong>
              <span>⌘V / Ctrl+V — or drop image files anywhere in the window</span>
              <label className="mini-btn browse" title="Choose one or more image files from your computer">
                Browse…
                <input type="file" accept="image/*,.svg" multiple hidden onChange={(e) => { const l = e.target.files; void browse(l).then(() => { e.target.value = ""; }); }} />
              </label>
              {removed && (
                <span className="undo-note">Screenshot removed. <button className="link" onClick={() => restoreImage(step.id)}>Undo</button></span>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
