import MarkdownIt from "markdown-it";
import { useEffect, useMemo, useState } from "react";
import { toPng } from "../lib/files";
import { useStore } from "../lib/store";
import { numberSteps } from "../lib/steps";
import AnnotationCanvas from "./AnnotationCanvas";
import MarkdownEditor from "./MarkdownEditor";
import { Icons } from "./icons";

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
  const html = useMemo(() => md.render(step?.instructions ?? ""), [step?.instructions]);

  if (!step) return <div className="empty">Add a step to get started.</div>;

  const loadImage = async (blob: Blob) => {
    const { png, width, height } = await toPng(blob);
    setImage(step.id, png, width, height);
  };
  const onDrop = (e: React.DragEvent) => {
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
          <div className="seg" role="group" aria-label="Position of the instructions in the exported manual">
            <button className={pos === "above" ? "on" : ""} onClick={() => updateStep(step.id, { instructionsPosition: "above" })}>Text above screenshot</button>
            <button className={pos === "below" ? "on" : ""} onClick={() => updateStep(step.id, { instructionsPosition: "below" })}>Text below screenshot</button>
          </div>
        </div>
        <div className="split">
          <MarkdownEditor value={step.instructions} onChange={(v) => updateStep(step.id, { instructions: v })} />
          <div className="pane">
            <div className="pane-head"><span className="pane-label">Preview</span></div>
            {step.instructions.trim() ? (
              <div className="preview" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <div className="preview dim">Formatted text appears here.</div>
            )}
          </div>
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
              <button className="mini-btn danger" title="Remove the screenshot from this step (the step itself is kept)" onClick={() => removeImage(step.id)}>Remove</button>
            </div>
          )}
        </div>
        <div className="shot" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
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
