import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_STYLE, OPPOSITE, annotationsToSvg, cropAnnotations, normBox, boundsOf, cornerPoints, isDegenerate, isRectLike, makeAnnotation,
  pick, spanCorners, translate, type Annotation, type Corner, type Style, type Tool,
} from "../lib/annotations";
import { cropPng } from "../lib/files";
import { emptyHistory, record, redo, undo, type History } from "../lib/history";
import { newId } from "../lib/model";
import AnnotationToolbar, { TOOL_KEYS } from "./AnnotationToolbar";

// Undo stacks live per step so they survive switching between steps.
const histories = new Map<string, History<Annotation[]>>();

/** What a step looked like before each crop, so a crop can be undone. */
interface CropState { png: Uint8Array; width: number; height: number; annotations: Annotation[]; history: History<Annotation[]> }
const cropStacks = new Map<string, CropState[]>();
/** Forget a step's crop history (its screenshot was replaced or removed). */
export const clearCropUndo = (stepId: string) => { cropStacks.delete(stepId); };

type Drag =
  | { type: "draw"; id: string; ax: number; ay: number }
  | { type: "move"; id: string; lastX: number; lastY: number }
  | { type: "corner"; id: string; ax: number; ay: number }
  | { type: "endpoint"; id: string; which: 1 | 2 }
  | { type: "crop" };

interface Props {
  imageUrl: string;
  width: number;
  height: number;
  annotations: Annotation[];
  onChange(next: Annotation[]): void;
  /** Called with the cropped image and annotations shifted into its coordinates. */
  onCrop(png: Uint8Array, width: number, height: number, annotations: Annotation[]): void;
  imageBytes: Uint8Array;
  stepId: string;
}

export default function AnnotationCanvas({ imageUrl, width, height, annotations, onChange, onCrop, imageBytes, stepId }: Props) {
  const [, bump] = useState(0);
  const lastPatch = useRef({ id: "", at: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<Tool>("rect");
  const [style, setStyle] = useState<Style>(DEFAULT_STYLE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Annotation[] | null>(null);
  const drag = useRef<Drag | null>(null);
  const [crop, setCrop] = useState<{ ax: number; ay: number; bx: number; by: number } | null>(null);
  const [cropping, setCropping] = useState(false);

  const anns = draft ?? annotations;
  const selected = anns.find((a) => a.id === selectedId) ?? null;
  const markup = useMemo(() => annotationsToSvg(anns, imageUrl, width, height), [anns, imageUrl, width, height]);

  useEffect(() => {
    setSelectedId(null);
    setCrop(null);
    setCropping(false);
  }, [imageUrl]);

  const cropRect = () => {
    if (!crop) return null;
    const b = normBox({ x: crop.ax, y: crop.ay, w: crop.bx - crop.ax, h: crop.by - crop.ay });
    const x = Math.max(0, Math.round(b.x)), y = Math.max(0, Math.round(b.y));
    const w = Math.min(width, Math.round(b.x + b.w)) - x, h = Math.min(height, Math.round(b.y + b.h)) - y;
    return w >= 8 && h >= 8 ? { x, y, w, h } : null;
  };
  const applyCrop = async () => {
    const r = cropRect();
    if (!r) return;
    const out = await cropPng(imageBytes, r);
    cropStacks.set(stepId, [...(cropStacks.get(stepId) ?? []), { png: imageBytes, width, height, annotations, history: hist() }]);
    histories.delete(stepId);
    onCrop(out.png, out.width, out.height, cropAnnotations(annotations, r));
  };

  const toImage = (e: React.PointerEvent): [number, number] => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const handleScale = () => {
    const svg = svgRef.current;
    return svg ? width / Math.max(1, svg.getBoundingClientRect().width) : 1; // image px per screen px
  };

  const hist = () => histories.get(stepId) ?? emptyHistory<Annotation[]>();
  /** Apply a change and remember the previous state. Rapid patches to one item (slider drags) merge into one undo step. */
  const commit = (next: Annotation[], mergeKey = "") => {
    const now = Date.now();
    const merge = mergeKey !== "" && lastPatch.current.id === mergeKey && now - lastPatch.current.at < 600;
    lastPatch.current = { id: mergeKey, at: now };
    if (!merge) histories.set(stepId, record(hist(), annotations));
    bump((n) => n + 1);
    onChange(next);
  };
  const cropDepth = () => cropStacks.get(stepId)?.length ?? 0;
  const undoCrop = () => {
    const stack = cropStacks.get(stepId);
    const prev = stack?.[stack.length - 1];
    if (!stack || !prev) return;
    cropStacks.set(stepId, stack.slice(0, -1));
    histories.set(stepId, prev.history);
    lastPatch.current = { id: "", at: 0 };
    onCrop(prev.png, prev.width, prev.height, prev.annotations);
  };
  const doUndo = () => {
    const r = undo(hist(), annotations);
    if (!r) return undoCrop(); // nothing left to undo on the annotations: step back through crops

    histories.set(stepId, r.history);
    lastPatch.current = { id: "", at: 0 };
    setSelectedId(null);
    bump((n) => n + 1);
    onChange(r.value);
  };
  const doRedo = () => {
    const r = redo(hist(), annotations);
    if (!r) return;
    histories.set(stepId, r.history);
    lastPatch.current = { id: "", at: 0 };
    setSelectedId(null);
    bump((n) => n + 1);
    onChange(r.value);
  };

  const update = (id: string, fn: (a: Annotation) => Annotation) =>
    setDraft((cur) => (cur ?? annotations).map((a) => (a.id === id ? fn(a) : a)));

  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const [x, y] = toImage(e);
    if (cropping) {
      setCrop({ ax: x, ay: y, bx: x, by: y });
      drag.current = { type: "crop" };
      return;
    }
    const target = e.target as SVGElement;
    const handle = target.dataset?.handle;
    if (handle && selected) {
      if (handle === "p1" || handle === "p2") drag.current = { type: "endpoint", id: selected.id, which: handle === "p1" ? 1 : 2 };
      else {
        const [ax, ay] = cornerPoints(boundsOf(selected))[OPPOSITE[handle as Corner]];
        drag.current = { type: "corner", id: selected.id, ax, ay };
      }
      return;
    }
    if (tool === "select") {
      const hit = pick(anns, x, y);
      setSelectedId(hit?.id ?? null);
      if (hit) drag.current = { type: "move", id: hit.id, lastX: x, lastY: y };
      return;
    }
    const a = makeAnnotation(tool, newId(), x, y, style);
    setDraft([...annotations, a]);
    setSelectedId(a.id);
    drag.current = { type: "draw", id: a.id, ax: x, ay: y };
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = toImage(e);
    if (d.type === "crop") {
      setCrop((c) => (c ? { ...c, bx: x, by: y } : c));
      return;
    }
    if (d.type === "move") {
      const dx = x - d.lastX, dy = y - d.lastY;
      d.lastX = x;
      d.lastY = y;
      update(d.id, (a) => translate(a, dx, dy));
    } else if (d.type === "draw" || d.type === "corner") {
      update(d.id, (a) => {
        if (isRectLike(a)) return spanCorners(a, d.ax, d.ay, x, y);
        if (a.kind === "line") return { ...a, x2: x, y2: y };
        return a;
      });
    } else {
      update(d.id, (a) => (a.kind === "line" ? (d.which === 1 ? { ...a, x1: x, y1: y } : { ...a, x2: x, y2: y }) : a));
    }
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.type === "crop") return;
    if (!d || !draft) return;
    let next = draft;
    if (d.type === "draw") {
      const created = next.find((a) => a.id === d.id);
      if (created && isDegenerate(created)) {
        next = next.filter((a) => a.id !== d.id);
        setSelectedId(null);
      }
    }
    setDraft(null);
    if (next !== annotations) commit(next);
  };

  const patch = (p: Record<string, unknown>) => {
    if (!selected) return;
    commit(annotations.map((a) => (a.id === selected.id ? ({ ...a, ...p } as Annotation) : a)), selected.id + Object.keys(p).join());
  };
  const remove = () => {
    if (!selected) return;
    commit(annotations.filter((a) => a.id !== selected.id));
    setSelectedId(null);
  };
  const reorder = (dir: 1 | -1) => {
    if (!selected) return;
    const i = annotations.findIndex((a) => a.id === selected.id);
    const j = i + dir;
    if (j < 0 || j >= annotations.length) return;
    const next = annotations.slice();
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ((e.target as HTMLElement).closest?.('[role="combobox"]')) return; // dropdowns handle their own keys
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) doRedo();
      else doUndo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      doRedo();
      return;
    }
    if (!mod && !e.altKey && TOOL_KEYS[e.key.toLowerCase()]) {
      setTool(TOOL_KEYS[e.key.toLowerCase()]);
      return;
    }
    if (e.key === "Escape") {
      if (cropping) { setCropping(false); setCrop(null); } else setSelectedId(null);
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selected) {
      e.preventDefault();
      remove();
    }
  };

  // selection overlay
  const hs = 5 * handleScale();
  let overlay: React.ReactNode = null;
  if (selected) {
    const b = boundsOf(selected);
    overlay = (
      <g>
        <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#2563eb" strokeWidth={handleScale()} strokeDasharray={`${4 * handleScale()}`} pointerEvents="none" />
        {selected.kind === "line" ? (
          <>
            <circle data-handle="p1" cx={selected.x1} cy={selected.y1} r={hs} fill="#fff" stroke="#2563eb" strokeWidth={handleScale()} />
            <circle data-handle="p2" cx={selected.x2} cy={selected.y2} r={hs} fill="#fff" stroke="#2563eb" strokeWidth={handleScale()} />
          </>
        ) : isRectLike(selected) ? (
          (Object.entries(cornerPoints(b)) as [Corner, [number, number]][]).map(([c, [cx, cy]]) => (
            <rect key={c} data-handle={c} x={cx - hs} y={cy - hs} width={hs * 2} height={hs * 2} fill="#fff" stroke="#2563eb" strokeWidth={handleScale()} />
          ))
        ) : null}
      </g>
    );
  }

  return (
    <div className="annot" tabIndex={0} onKeyDown={onKeyDown}>
      <AnnotationToolbar
        tool={tool}
        setTool={(t) => { setTool(t); if (t !== "select") setSelectedId(null); }}
        style={style}
        setStyle={setStyle}
        selected={selected}
        patch={patch}
        cropping={cropping}
        canApplyCrop={!!cropRect()}
        startCrop={() => { setCropping(true); setSelectedId(null); }}
        applyCrop={() => void applyCrop()}
        cancelCrop={() => { setCropping(false); setCrop(null); }}
        canUndo={hist().past.length > 0 || cropDepth() > 0}
        canRedo={hist().future.length > 0}
        undo={doUndo}
        redo={doRedo}
        remove={remove}
        clearAll={() => { setSelectedId(null); commit([]); }}
        hasAnnotations={annotations.length > 0}
        reorder={reorder}
      />
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="canvas"
        style={{ cursor: tool === "select" && !cropping ? "default" : "crosshair", touchAction: "none" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
      >
        <image href={imageUrl} x={0} y={0} width={width} height={height} />
        <g dangerouslySetInnerHTML={{ __html: markup }} />
        {overlay}
        {cropping && crop && (() => {
          const b = normBox({ x: crop.ax, y: crop.ay, w: crop.bx - crop.ax, h: crop.by - crop.ay });
          return (
            <g pointerEvents="none">
              <path fillRule="evenodd" fill="#0008" d={`M0 0H${width}V${height}H0Z M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}Z`} />
              <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#fff" strokeWidth={2 * handleScale()} strokeDasharray={`${6 * handleScale()}`} />
            </g>
          );
        })()}
      </svg>
    </div>
  );
}
