import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface DropdownOption { value: string; label: string; group?: string }

interface Props {
  value: string;
  options: DropdownOption[];
  onChange(value: string): void;
  className?: string;
  title?: string;
}

/**
 * A select that looks the same open and closed. Native <select> menus are drawn by the OS and can't be styled,
 * so this renders its own listbox (keyboard: arrows, Home/End, Enter/Space, Esc, type to jump).
 */
export default function Dropdown({ value, options, onChange, className = "", title }: Props) {
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0, maxH: 280, up: false });
  const typed = useRef({ text: "", at: 0 });

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const current = options.find((o) => o.value === value) ?? options[0];

  const show = () => {
    const r = btn.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
    const up = below < 180 && above > below;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: r.left, width: r.width, maxH: Math.min(320, Math.max(120, up ? above : below)), up });
    setActive(selectedIndex);
    setOpen(true);
  };
  const choose = (i: number) => {
    const o = options[i];
    setOpen(false);
    btn.current?.focus();
    if (o && o.value !== value) onChange(o.value);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !list.current?.contains(t)) setOpen(false);
    };
    const close = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", away);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (e.key === "Tab") { setOpen(false); return; }
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      if (!open) { if (e.key !== "Home" && e.key !== "End") show(); return; }
      if (e.key === "ArrowDown") setActive((a) => Math.min(last, a + 1));
      else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
      else if (e.key === "Home") setActive(0);
      else if (e.key === "End") setActive(last);
      else choose(active);
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? "" : typed.current.text) + e.key.toLowerCase(), at: now };
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) { if (open) setActive(i); else if (options[i].value !== value) onChange(options[i].value); }
    }
  };

  let lastGroup: string | undefined;
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`dd${open ? " open" : ""} ${className}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={title}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        <span className="dd-label">{current?.label ?? ""}</span>
        <svg className="dd-caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && createPortal(
        <ul
          ref={list}
          id={id}
          role="listbox"
          className="dd-pop"
          style={{ left: pos.left, minWidth: pos.width, maxHeight: pos.maxH, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
        >
          {options.map((o, i) => {
            const head = o.group && o.group !== lastGroup ? <li key={`g-${o.group}`} role="presentation" className="dd-group">{o.group}</li> : null;
            lastGroup = o.group;
            return [
              head,
              <li
                key={o.value}
                data-i={i}
                role="option"
                aria-selected={o.value === value}
                className={`dd-opt${i === active ? " active" : ""}${o.value === value ? " sel" : ""}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault() /* keep focus on the button */}
                onClick={() => choose(i)}
              >
                <span className="dd-tick">{o.value === value ? "✓" : ""}</span>{o.label}
              </li>,
            ];
          })}
        </ul>,
        document.body,
      )}
    </>
  );
}
