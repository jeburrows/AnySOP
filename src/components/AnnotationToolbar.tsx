import { useEffect, useRef, useState, type ReactNode } from "react";
import { PRESET_COLORS, nearestIndex, sizeScale, type Annotation, type Style, type Tool } from "../lib/annotations";
import Dropdown from "./Dropdown";
import HexInput from "./HexInput";
import { Icons } from "./icons";

const TOOLS: { id: Tool; icon: ReactNode; label: string; key: string }[] = [
  { id: "select", icon: Icons.select, label: "Select / move", key: "V" },
  { id: "rect", icon: Icons.rect, label: "Rectangle", key: "R" },
  { id: "oval", icon: Icons.oval, label: "Oval", key: "O" },
  { id: "highlight", icon: Icons.highlight, label: "Highlight", key: "H" },
  { id: "line", icon: Icons.line, label: "Line / arrow", key: "L" },
  { id: "text", icon: Icons.text, label: "Text", key: "T" },
  { id: "sequence", icon: Icons.badge, label: "Numbered badge", key: "N" },
  { id: "blur", icon: Icons.blur, label: "Blur (hide sensitive info)", key: "B" },
];
export const TOOL_KEYS: Record<string, Tool> = Object.fromEntries(TOOLS.map((t) => [t.key.toLowerCase(), t.id]));

interface Props {
  tool: Tool;
  setTool(t: Tool): void;
  style: Style;
  setStyle(s: Style): void;
  selected: Annotation | null;
  patch(p: Record<string, unknown>): void;
  cropping: boolean;
  canApplyCrop: boolean;
  startCrop(): void;
  applyCrop(): void;
  cancelCrop(): void;
  canUndo: boolean;
  canRedo: boolean;
  undo(): void;
  redo(): void;
  remove(): void;
  clearAll(): void;
  hasAnnotations: boolean;
  reorder(dir: 1 | -1): void;
}

export default function AnnotationToolbar(p: Props) {
  const [colorOpen, setColorOpen] = useState(false);
  const colorRef = useRef<HTMLDivElement>(null);
  const [popPos, setPopPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  useEffect(() => {
    if (!colorOpen) return;
    const close = (e: MouseEvent) => { if (!colorRef.current?.contains(e.target as Node)) setColorOpen(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [colorOpen]);

  const sel = p.selected;
  const hasColor = !sel || sel.kind !== "blur";
  const color = sel && "color" in sel ? sel.color : p.style.color;
  const scale = sizeScale(sel ? sel.kind : p.tool === "select" ? null : (p.tool as Annotation["kind"]));
  const activeDot = !scale ? -1 : sel ? nearestIndex(scale.values, (sel as unknown as Record<string, number>)[scale.key]) : p.style.level;
  const setColor = (c: string) => {
    p.setStyle({ ...p.style, color: c });
    if (sel && "color" in sel) p.patch({ color: c });
  };
  const setSize = (i: number) => {
    if (!scale) return;
    p.setStyle({ ...p.style, level: i }); // remembered across tools
    if (sel) p.patch({ [scale.key]: scale.values[i] });
  };

  // contextual options, shown only when they apply
  const strip: ReactNode[] = [];
  if (sel?.kind === "line") strip.push(
    <label key="arrow">Arrow
      <Dropdown value={sel.arrow} onChange={(v) => p.patch({ arrow: v })} options={[
        { value: "end", label: "End →" }, { value: "start", label: "Start ←" }, { value: "both", label: "Both ↔" }, { value: "none", label: "None" },
      ]} />
    </label>);
  if (sel && (sel.kind === "rect" || sel.kind === "oval")) strip.push(
    <label key="fill">Fill <input type="range" min={0} max={1} step={0.05} value={sel.fillOpacity} onChange={(e) => p.patch({ fillOpacity: +e.target.value })} /></label>);
  if (sel?.kind === "rect") strip.push(
    <label key="radius">Corners <input type="range" min={0} max={40} value={sel.radius} onChange={(e) => p.patch({ radius: +e.target.value })} /></label>);
  if (sel?.kind === "highlight") strip.push(
    <label key="op">Opacity <input type="range" min={0.1} max={1} step={0.05} value={sel.opacity} onChange={(e) => p.patch({ opacity: +e.target.value })} /></label>);
  if (sel?.kind === "blur") strip.push(
    <label key="blur">Strength <input type="range" min={2} max={30} value={sel.radius} onChange={(e) => p.patch({ radius: +e.target.value })} /></label>);
  if (sel?.kind === "text") strip.push(
    <label key="shadow" className="chk"><input type="checkbox" checked={!!sel.shadow} onChange={(e) => p.patch({ shadow: e.target.checked })} /> Shadow</label>);
  if (sel?.kind === "text") strip.push(
    <label key="text" className="grow">Text <input autoFocus value={sel.text} placeholder="Label text" onChange={(e) => p.patch({ text: e.target.value })} /></label>);
  if (sel) {
    strip.push(<button key="f" className="mini" title="Bring forward" onClick={() => p.reorder(1)}>{Icons.front} Forward</button>);
    strip.push(<button key="b" className="mini" title="Send backward" onClick={() => p.reorder(-1)}>{Icons.back} Back</button>);
  }
  if (p.hasAnnotations) strip.push(<button key="c" className="mini push" onClick={p.clearAll}>Clear all</button>);

  const tip = (label: string, key?: string) => (key ? `${label} (${key})` : label);

  return (
    <div className="tb-wrap">
      <div className="tb">
        {p.cropping ? (
          <>
            <span className="tb-note">Drag on the image to choose the area to keep</span>
            <button className="tb-text primary" disabled={!p.canApplyCrop} onClick={p.applyCrop}>{Icons.check} Apply crop</button>
            <button className="tb-text" onClick={p.cancelCrop}>{Icons.x} Cancel</button>
          </>
        ) : (
          <>
            <button className="tb-btn" title="Crop the screenshot" onClick={p.startCrop}>{Icons.crop}</button>
            <span className="tb-sep" />
            {TOOLS.map((t) => (
              <button key={t.id} className={`tb-btn${p.tool === t.id ? " on" : ""}`} title={tip(t.label, t.key)} aria-label={t.label} aria-pressed={p.tool === t.id} onClick={() => p.setTool(t.id)}>
                {t.icon}
              </button>
            ))}
            <span className="tb-sep" />
            <div className="tb-color" ref={colorRef}>
              <button className="tb-btn" disabled={!hasColor} title="Color" onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect(); // fixed position: the toolbar scrolls/clips its own overflow
                setPopPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 166)) });
                setColorOpen((o) => !o);
              }}>
                <span className="swatch" style={{ background: hasColor ? color : "transparent" }} />
              </button>
              {colorOpen && (
                <div className="tb-pop" style={{ top: popPos.top, left: popPos.left }}>
                  <div className="presets">
                    {PRESET_COLORS.map((c) => (
                      <button key={c} className={`preset${c.toLowerCase() === color.toLowerCase() ? " on" : ""}`} style={{ background: c }} aria-label={c} onClick={() => { setColor(c); setColorOpen(false); }} />
                    ))}
                  </div>
                  <label className="custom">Custom <input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>
                  <label className="custom">Hex <HexInput value={color} onChange={setColor} /></label>
                </div>
              )}
            </div>
            <div className={`tb-sizes${scale ? "" : " off"}`} title="Size">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <button key={i} disabled={!scale} className={`dot${activeDot === i ? " on" : ""}`} aria-label={`Size ${i + 1}`} onClick={() => setSize(i)}>
                  <span style={{ width: 3 + i * 2.5, height: 3 + i * 2.5 }} />
                </button>
              ))}
            </div>
            <span className="tb-sep" />
            <button className="tb-btn" disabled={!p.canUndo} title={tip("Undo", "⌘/Ctrl+Z")} onClick={p.undo}>{Icons.undo}</button>
            <button className="tb-btn" disabled={!p.canRedo} title={tip("Redo", "⇧⌘Z / Ctrl+Y")} onClick={p.redo}>{Icons.redo}</button>
            <span className="tb-sep" />
            <button className="tb-btn" disabled={!sel} title="Delete selected (Del)" onClick={p.remove}>{Icons.trash}</button>
          </>
        )}
      </div>
      {!p.cropping && strip.length > 0 && <div className="tb-strip">{strip}</div>}
    </div>
  );
}
