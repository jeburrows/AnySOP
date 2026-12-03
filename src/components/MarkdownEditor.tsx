import { useEffect, useRef, useState, type ReactNode } from "react";
import { continueList, formatEdit, indentEdit, wantsIndent, type Edit, type Format } from "../lib/mdFormat";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl+";

const ico = (children: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);
const BUTTONS: { id: Format; label: string; key?: string; icon: ReactNode }[] = [
  { id: "bold", label: "Bold", key: "B", icon: <span className="md-b">B</span> },
  { id: "italic", label: "Italic", key: "I", icon: <span className="md-i">I</span> },
  { id: "code", label: "Code", icon: ico(<><path d="M8 7l-5 5 5 5" /><path d="M16 7l5 5-5 5" /></>) },
  { id: "link", label: "Link", key: "K", icon: ico(<><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" /></>) },
  { id: "ul", label: "Bulleted list", icon: ico(<><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r=".6" fill="currentColor" /><circle cx="4.5" cy="12" r=".6" fill="currentColor" /><circle cx="4.5" cy="18" r=".6" fill="currentColor" /></>) },
  { id: "ol", label: "Numbered list", icon: ico(<><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 5l1.5-1v4M3.5 14.5c.5-1 2.5-1 2.5.3 0 1-2.5 2-2.5 3h2.7" strokeWidth="1.4" /></>) },
  { id: "outdent", label: "Outdent (Shift+Tab)", icon: ico(<><path d="M3 6h18M11 12h10M3 18h18" /><path d="M7 9l-3 3 3 3" /></>) },
  { id: "indent", label: "Indent under the list item above (Tab)", icon: ico(<><path d="M3 6h18M11 12h10M3 18h18" /><path d="M4 9l3 3-3 3" /></>) },
];

const TOOLBAR_KEY = "anysop.md-toolbar";
const loadShown = () => { try { return localStorage.getItem(TOOLBAR_KEY) !== "hidden"; } catch { return true; } };
const TOGGLE_TIP = `Show or hide the formatting toolbar (${MOD}${isMac ? "⇧" : "Shift+"}M)`;

/** Replace a range through the browser's editing command so the textarea's own undo/redo keeps working. */
function runEdit(ta: HTMLTextAreaElement, e: Edit) {
  ta.focus();
  ta.setSelectionRange(e.from, e.to);
  const ok = e.insert === "" ? document.execCommand("delete") : document.execCommand("insertText", false, e.insert);
  if (!ok) {
    ta.setRangeText(e.insert, e.from, e.to, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  ta.setSelectionRange(e.selStart, e.selEnd);
}

export default function MarkdownEditor({ value, onChange }: { value: string; onChange(v: string): void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [shown, setShown] = useState(loadShown);
  const toggle = () => setShown((v) => {
    try { localStorage.setItem(TOOLBAR_KEY, v ? "hidden" : "shown"); } catch { /* ignore */ }
    return !v;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.code === "KeyM") { e.preventDefault(); toggle(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const format = (f: Format) => {
    const ta = ref.current;
    if (ta) runEdit(ta, formatEdit(f, ta.value, ta.selectionStart, ta.selectionEnd));
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && !e.altKey && !e.shiftKey) {
      const f = ({ b: "bold", i: "italic", k: "link" } as Record<string, Format>)[e.key.toLowerCase()];
      if (f) { e.preventDefault(); format(f); return; }
    }
    // Tab nests list items / selected lines; elsewhere it still moves focus so keyboard users are not trapped
    if (e.key === "Tab" && !mod && !e.altKey && !e.nativeEvent.isComposing) {
      const dir = e.shiftKey ? -1 : 1;
      if (dir === 1 ? wantsIndent(ta.value, ta.selectionStart, ta.selectionEnd) : true) {
        const edit = indentEdit(ta.value, ta.selectionStart, ta.selectionEnd, dir);
        if (edit) { e.preventDefault(); runEdit(ta, edit); return; }
      }
    }
    if (e.key === "Enter" && !mod && !e.shiftKey && !e.altKey && !e.nativeEvent.isComposing && ta.selectionStart === ta.selectionEnd) {
      const edit = continueList(ta.value, ta.selectionStart);
      if (edit) { e.preventDefault(); runEdit(ta, edit); }
    }
  };
  return (
    <div className="pane">
      <div className="pane-head">
        <span className="pane-label">Markdown</span>
        <div className="md-bar" role="toolbar" aria-label="Formatting">
          {shown && BUTTONS.map((b) => (
            <button key={b.id} type="button" className="md-btn" title={b.key ? `${b.label} (${MOD}${b.key})` : b.label} aria-label={b.label}
              onMouseDown={(e) => e.preventDefault() /* keep the text selection */} onClick={() => format(b.id)}>
              {b.icon}
            </button>
          ))}
          <button type="button" className={`md-btn md-toggle${shown ? " on" : ""}`} title={TOGGLE_TIP} aria-label="Formatting toolbar" aria-pressed={shown}
            onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
            <span className="md-aa">Aa</span>
          </button>
        </div>
      </div>
      <textarea ref={ref} value={value} placeholder="Click **Settings**, then choose *Network*." onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />
    </div>
  );
}
