import { useEffect, useRef, useState } from "react";
import { DEFAULT_ACCENT, THEME_PRESETS, applyTheme, loadAccent, saveAccent } from "../lib/theme";
import HexInput from "./HexInput";
import { Icons } from "./icons";

export default function ThemePicker() {
  const [open, setOpen] = useState(false);
  const [accent, setAccent] = useState(loadAccent);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { applyTheme(accent); saveAccent(accent); }, [accent]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div className="theme" ref={ref}>
      <button className="hbtn" title="Theme color" onClick={() => setOpen((o) => !o)}>{Icons.palette}<span>Theme</span></button>
      {open && (
        <div className="theme-pop">
          <h4>Theme color</h4>
          <div className="theme-swatches">
            {THEME_PRESETS.map((p) => (
              <button key={p.color} className={`theme-swatch${p.color.toLowerCase() === accent.toLowerCase() ? " on" : ""}`} style={{ background: p.color }} title={p.name} aria-label={p.name} onClick={() => setAccent(p.color)} />
            ))}
          </div>
          <label className="theme-custom">Custom <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} /></label>
          <label className="theme-custom">Hex <HexInput value={accent} onChange={setAccent} /></label>
          <button className="mini-btn" onClick={() => setAccent(DEFAULT_ACCENT)}>Reset to orange</button>
        </div>
      )}
    </div>
  );
}
