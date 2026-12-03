import { useEffect, useState } from "react";
import { normalizeHex } from "../lib/hex";

/** Type or paste a hex color (#rgb or #rrggbb). Applies as soon as it is valid; reverts on blur if not. */
export default function HexInput({ value, onChange, className = "" }: { value: string; onChange(hex: string): void; className?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const bad = text.trim() !== "" && normalizeHex(text) === null;
  return (
    <input
      className={`hex ${bad ? "bad " : ""}${className}`}
      value={text}
      spellCheck={false}
      maxLength={7}
      placeholder="#rrggbb"
      aria-label="Hex color"
      aria-invalid={bad}
      onChange={(e) => {
        setText(e.target.value);
        const hex = normalizeHex(e.target.value);
        if (hex) onChange(hex);
      }}
      onBlur={() => setText(value)}
      onKeyDown={(e) => { if (e.key === "Enter") { const hex = normalizeHex(text); if (hex) onChange(hex); (e.target as HTMLInputElement).blur(); } e.stopPropagation(); }}
    />
  );
}
