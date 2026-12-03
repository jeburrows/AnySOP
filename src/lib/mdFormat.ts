/** Pure text edits behind the Markdown toolbar. An Edit replaces text[from,to) and then selects [selStart,selEnd) of the new text. */
export interface Edit { from: number; to: number; insert: string; selStart: number; selEnd: number }
export type Format = "bold" | "italic" | "code" | "link" | "ul" | "ol" | "indent" | "outdent";

export const applyEdit = (text: string, e: Edit) => text.slice(0, e.from) + e.insert + text.slice(e.to);

/** Wrap the selection in a marker, or remove the marker when it is already there. */
function wrap(text: string, start: number, end: number, m: string, placeholder: string): Edit {
  // a double-click often selects a trailing space; keep it outside the markers
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  const sel = text.slice(start, end);
  const ml = m.length;
  // a lone "*" must not be mistaken for half of "**"
  const solo = m !== "*" || (text[start - ml - 1] !== "*" && text[end + ml] !== "*");
  if (start >= ml && text.slice(start - ml, start) === m && text.slice(end, end + ml) === m && solo) {
    return { from: start - ml, to: end + ml, insert: sel, selStart: start - ml, selEnd: start - ml + sel.length };
  }
  if (sel.length >= 2 * ml + 1 && sel.startsWith(m) && sel.endsWith(m) && !(m === "*" && sel.startsWith("**"))) {
    const inner = sel.slice(ml, sel.length - ml);
    return { from: start, to: end, insert: inner, selStart: start, selEnd: start + inner.length };
  }
  const body = sel || placeholder;
  return { from: start, to: end, insert: m + body + m, selStart: start + ml, selEnd: start + ml + body.length };
}

function link(text: string, start: number, end: number): Edit {
  const sel = text.slice(start, end);
  if (/^https?:\/\/\S+$/.test(sel)) {
    return { from: start, to: end, insert: `[link text](${sel})`, selStart: start + 1, selEnd: start + 10 };
  }
  const label = sel || "link text";
  const insert = `[${label}](https://)`;
  const urlStart = start + label.length + 3;
  return { from: start, to: end, insert, selStart: urlStart, selEnd: urlStart + "https://".length };
}

const UL = /^(\s*)[-*+] /;
const OL = /^(\s*)\d+\. /;

function list(text: string, start: number, end: number, kind: "ul" | "ol"): Edit {
  const lastIdx = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const ls = text.lastIndexOf("\n", start - 1) + 1;
  let le = text.indexOf("\n", lastIdx);
  if (le === -1) le = text.length;
  const lines = text.slice(ls, le).split("\n");
  const target = kind === "ul" ? UL : OL;
  const nonBlank = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
  const affected = new Set(nonBlank.length ? nonBlank : lines.map((_, i) => i));
  const allListed = nonBlank.length > 0 && nonBlank.every((i) => target.test(lines[i]));
  let n = 0;
  const out = lines.map((l, i) => {
    if (!affected.has(i)) return l;
    const stripped = l.replace(UL, "$1").replace(OL, "$1");
    if (allListed) return stripped;
    n++;
    const indent = /^\s*/.exec(stripped)![0];
    return `${indent}${kind === "ul" ? "-" : `${n}.`} ${stripped.slice(indent.length)}`;
  });
  const insert = out.join("\n");
  const collapsed = start === end;
  return { from: ls, to: le, insert, selStart: collapsed ? ls + insert.length : ls, selEnd: ls + insert.length };
}

const INDENT = "    "; // four spaces nest under both "- " and "1. " items

/** True when the caret is on a list item line or the selection covers several lines. */
export function wantsIndent(text: string, start: number, end: number): boolean {
  if (text.slice(start, end).includes("\n")) return true;
  const ls = text.lastIndexOf("\n", start - 1) + 1;
  return /^\s*([-*+]|\d+\.) /.test(text.slice(ls, text.indexOf("\n", start) === -1 ? text.length : text.indexOf("\n", start)));
}

/** Nest (dir 1) or un-nest (dir -1) every selected line. Returns null when there is nothing to un-nest. */
export function indentEdit(text: string, start: number, end: number, dir: 1 | -1): Edit | null {
  const lastIdx = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const ls = text.lastIndexOf("\n", start - 1) + 1;
  let le = text.indexOf("\n", lastIdx);
  if (le === -1) le = text.length;
  const lines = text.slice(ls, le).split("\n");
  const deltas: number[] = [];
  const out = lines.map((l) => {
    if (dir === 1) {
      if (!l.trim()) { deltas.push(0); return l; }
      deltas.push(INDENT.length);
      return INDENT + l;
    }
    const m = /^( {1,4}|\t)/.exec(l);
    deltas.push(m ? -m[0].length : 0);
    return m ? l.slice(m[0].length) : l;
  });
  if (dir === -1 && deltas.every((d) => d === 0)) return null;
  const insert = out.join("\n");
  if (lines.length === 1) {
    const caret = Math.max(ls, start + deltas[0]);
    return { from: ls, to: le, insert, selStart: caret, selEnd: Math.max(caret, end + deltas[0]) };
  }
  return { from: ls, to: le, insert, selStart: ls, selEnd: ls + insert.length };
}

export function formatEdit(format: Format, text: string, start: number, end: number): Edit {
  switch (format) {
    case "bold": return wrap(text, start, end, "**", "bold text");
    case "italic": return wrap(text, start, end, "*", "italic text");
    case "code": {
      const sel = text.slice(start, end);
      if (sel.includes("\n")) {
        const insert = "```\n" + sel.replace(/\n$/, "") + "\n```";
        return { from: start, to: end, insert, selStart: start, selEnd: start + insert.length };
      }
      return wrap(text, start, end, "`", "code");
    }
    case "link": return link(text, start, end);
    case "ul": return list(text, start, end, "ul");
    case "ol": return list(text, start, end, "ol");
    case "indent": return indentEdit(text, start, end, 1)!;
    case "outdent": return indentEdit(text, start, end, -1) ?? { from: start, to: end, insert: text.slice(start, end), selStart: start, selEnd: end };
  }
}

/** Enter inside a list item starts the next item; Enter on an empty item ends the list. Null = let the key behave normally. */
export function continueList(text: string, pos: number): Edit | null {
  const ls = text.lastIndexOf("\n", pos - 1) + 1;
  const m = /^(\s*)([-*+]|\d+\.) (.*)$/.exec(text.slice(ls, pos));
  if (!m) return null;
  const [, indent, marker, content] = m;
  const atEnd = text[pos] === undefined || text[pos] === "\n";
  if (!content.trim()) {
    if (!atEnd) return null;
    return { from: ls, to: pos, insert: "", selStart: ls, selEnd: ls };
  }
  const next = /^\d+\.$/.test(marker) ? `${parseInt(marker, 10) + 1}.` : marker;
  const insert = `\n${indent}${next} `;
  return { from: pos, to: pos, insert, selStart: pos + insert.length, selEnd: pos + insert.length };
}
