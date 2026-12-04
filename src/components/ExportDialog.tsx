import { useEffect, useMemo, useRef, useState } from "react";
import Dropdown from "./Dropdown";
import HexInput from "./HexInput";
import { toPng } from "../lib/files";
import { previewExport, runExport, type Format } from "../lib/export/run";
import { analyzeFontFiles, fontKey, styleLabel, type LoadedFont } from "../lib/export/fonts";
import { listFonts, removeFont, saveFont } from "../lib/fontLibrary";
import {
  FONT_ROLES, IMAGE_ALIGNS, IMAGE_RADII, LAYOUTS, TEMPLATES, customName, resolveColors, templateInfo,
  type ColorSet, type ExportOptions, type FontChoice, type FontRole, type ImageAlign, type ImageRadius, type Layout, type TemplateId,
} from "../lib/export/options";
import {
  cleanName, fromSettings, loadLast, loadPresets, nameTaken, saveLast, savePresets, settingsKey, toSettings, type Preset,
} from "../lib/export/presets";
import { loadAccent } from "../lib/theme";
import { useStore } from "../lib/store";

function useObjectUrl(bytes: Uint8Array | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes) return setUrl(null);
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bytes]);
  return url;
}

const COLOR_ROWS: { key: keyof ColorSet; label: string; hint: string }[] = [
  { key: "headline", label: "Headline", hint: "Top-level step headings" },
  { key: "subHeadline", label: "Sub-headline", hint: "Headings of sub-steps (levels 2 and deeper)" },
  { key: "body", label: "Body", hint: "Instructions, description and footer" },
];

type Note = { ok: boolean; text: string };

export default function ExportDialog({ onClose }: { onClose(): void }) {
  const accent = useMemo(() => loadAccent(), []); // the export always uses the app's theme color
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const [presetId, setPresetId] = useState(() => {
    const last = loadLast().presetId;
    return loadPresets().some((p) => p.id === last) ? last : "";
  });
  const [o, setO] = useState<ExportOptions>(() => fromSettings(loadLast().settings, accent));
  const [format, setFormat] = useState<Format>("pdf");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Note | null>(null);
  const [library, setLibrary] = useState<LoadedFont[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);
  const [fontNote, setFontNote] = useState<Note | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<FontRole | null>(null);
  useEffect(() => { listFonts().then((l) => { setLibrary(l); setLibraryReady(true); }).catch(() => setFontNote({ ok: false, text: "The font library could not be opened, so added fonts are unavailable." })); }, []);
  const [logoError, setLogoError] = useState("");
  const [naming, setNaming] = useState(false);
  const [newName, setNewName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [presetNote, setPresetNote] = useState<Note | null>(null);
  const [preview, setPreview] = useState<{ url?: string; html?: string; text?: string } | null>(null);
  useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url); }, [preview]);

  const set = (p: Partial<ExportOptions>) => setO((cur) => ({ ...cur, ...p }));
  const logoUrl = useObjectUrl(o.logo?.png);
  const colors = resolveColors(o);
  const selected = presets.find((p) => p.id === presetId);
  const currentKey = useMemo(() => settingsKey(toSettings(o)), [o]);
  const dirty = !!selected && settingsKey(selected.settings) !== currentKey;

  const commitPresets = (next: Preset[], okText: string): boolean => {
    if (!savePresets(next)) {
      setPresetNote({ ok: false, text: "Could not save: browser storage is full or unavailable. A smaller logo may help." });
      return false;
    }
    setPresets(next);
    setPresetNote({ ok: true, text: okText });
    return true;
  };
  const choosePreset = (id: string) => {
    setPresetId(id);
    setConfirmDelete(false);
    setNaming(false);
    setPresetNote(null);
    setFontNote(null);
    setLogoError("");
    const p = presets.find((x) => x.id === id);
    if (p) setO(fromSettings(p.settings, accent));
  };
  const saveNew = () => {
    const name = cleanName(newName);
    if (!name) return setPresetNote({ ok: false, text: "Give the preset a name." });
    if (nameTaken(presets, name)) return setPresetNote({ ok: false, text: "A preset with that name already exists." });
    const id = crypto.randomUUID?.() ?? `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    if (commitPresets([...presets, { id, name, settings: toSettings(o) }], `Saved “${name}”.`)) {
      setPresetId(id);
      setNaming(false);
      setNewName("");
    }
  };
  const updateSelected = () => {
    if (selected) commitPresets(presets.map((p) => (p.id === selected.id ? { ...p, settings: toSettings(o) } : p)), `Updated “${selected.name}”.`);
  };
  const deleteSelected = () => {
    if (!selected) return;
    if (commitPresets(presets.filter((p) => p.id !== selected.id), `Deleted “${selected.name}”.`)) {
      setPresetId("");
      setConfirmDelete(false);
    }
  };

  const pickLogo = async (f: File | undefined) => {
    setLogoError("");
    if (!f) return;
    try {
      const { png, width, height } = await toPng(f);
      set({ logo: { png, width, height } });
    } catch (e) {
      setLogoError(e instanceof Error ? e.message : "That image could not be loaded.");
    }
  };
  const setColor = (k: keyof ColorSet, v: string) => set({ colors: { ...o.colors, [k]: v } });
  const resetColor = (k: keyof ColorSet) => { const c = { ...o.colors }; delete c[k]; set({ colors: c }); };

  const setFont = (role: FontRole, c: FontChoice) => {
    set({ fonts: { ...o.fonts, [role]: c } });
    setConfirmRemove(null);
  };
  const addFontFiles = async (role: FontRole, list: FileList | null) => {
    if (!list || list.length === 0) return;
    setFontNote(null);
    try {
      const files = await Promise.all(Array.from(list).map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
      const { fonts, errors } = analyzeFontFiles(files);
      for (const f of fonts) await saveFont(f);
      if (fonts.length) {
        setLibrary(await listFonts());
        setFont(role, { family: "custom", custom: fonts[0].name });
      }
      const added = fonts.map((f) => `“${f.name}” (${f.faces.map(styleLabel).join(", ")})`).join("; ");
      setFontNote({ ok: errors.length === 0, text: [fonts.length ? `Added ${added}.` : "", ...errors].filter(Boolean).join(" ") });
    } catch (e) {
      setFontNote({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  };
  const removeCustom = async (role: FontRole) => {
    const name = customName(o.fonts[role]);
    if (!name) return;
    await removeFont(name);
    setLibrary(await listFonts());
    const fonts = { ...o.fonts };
    for (const r of FONT_ROLES) if (customName(fonts[r.id])?.toLowerCase() === name.toLowerCase()) fonts[r.id] = { family: "sans", custom: "" };
    set({ fonts });
    setConfirmRemove(null);
    setFontNote({ ok: true, text: `Removed “${name}” from your font library.` });
  };

  const showPreview = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { project, media } = useStore.getState();
      const r = await previewExport(format, project, media, { ...o, accent });
      if (r.kind === "pdf") setPreview({ url: URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: "application/pdf" })) });
      else if (r.kind === "html") setPreview({ html: r.text });
      else setPreview({ text: r.text });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const fontSummary = FONT_ROLES.map(({ id, label }) => {
    const c = o.fonts[id];
    const n = customName(c);
    const lib = n ? library.find((f) => fontKey(f.name) === fontKey(n)) : undefined;
    const styles = lib ? ` (${lib.faces.map(styleLabel).join(", ")})` : "";
    return `${label}: ${n ?? ({ sans: "Sans-serif", serif: "Serif", mono: "Monospace", custom: "Sans-serif" } as const)[c.family]}${styles}`;
  }).join("; ");

  // Remember the working state as it changes (not only on export), so reopening shows the preset together with the settings it was last used with.
  const latest = useRef({ presetId, o });
  latest.current = { presetId, o };
  useEffect(() => {
    const t = setTimeout(() => saveLast(presetId, toSettings(o)), 300);
    return () => clearTimeout(t);
  }, [presetId, o]);
  useEffect(() => () => saveLast(latest.current.presetId, toSettings(latest.current.o)), []); // flush when the dialog closes

  const go = async () => {
    setBusy(true);
    setMsg(null);
    try {
      saveLast(presetId, toSettings(o));
      const { project, media } = useStore.getState();
      const path = await runExport(format, project, media, { ...o, accent });
      if (path) setMsg({ ok: true, text: `Saved ${path}${format === "markdown" ? "" : `. Fonts used: ${fontSummary}.`}` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const styled = format !== "markdown";
  const inLibrary = (n: string) => library.some((f) => fontKey(f.name) === fontKey(n));
  const missingFonts = !libraryReady ? [] : FONT_ROLES.map(({ id }) => customName(o.fonts[id])).filter((n): n is string => !!n && !inLibrary(n));
  const fontsBad = missingFonts.length > 0;
  const layoutHint = LAYOUTS.find((l) => l.id === o.layout)?.hint;
  const anyCustom = FONT_ROLES.some(({ id }) => o.fonts[id].family === "custom");

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog wide" onClick={(e) => e.stopPropagation()}>
        <h3>Export manual</h3>
        <div className="dialog-body">
          <label>Format
            <Dropdown value={format} onChange={(v) => setFormat(v as Format)} options={[
              { value: "pdf", label: "PDF" }, { value: "html", label: "HTML (single file)" }, { value: "markdown", label: "Markdown (zip with images)" },
            ]} />
          </label>
          <label className="chk"><input type="checkbox" checked={o.showStepNumbers} onChange={(e) => set({ showStepNumbers: e.target.checked })} /> Show step numbers</label>

          {styled && (
            <>
            <div className="cols">
              <div className="col">
              <details className="sec" open>
                <summary>Saved settings</summary>
              <label>Preset
                <Dropdown value={presetId} onChange={choosePreset} options={[{ value: "", label: "Custom (not saved)" }, ...presets.map((p) => ({ value: p.id, label: p.name }))]} />
              </label>
              <div className="preset-actions">
                {selected && dirty && <button onClick={updateSelected}>Update “{selected.name}”</button>}
                {!naming && <button onClick={() => { setNaming(true); setPresetNote(null); }}>Save as new preset…</button>}
                {selected && !confirmDelete && <button onClick={() => setConfirmDelete(true)}>Delete</button>}
                {selected && confirmDelete && (
                  <>
                    <button className="danger" onClick={deleteSelected}>Delete “{selected.name}”?</button>
                    <button onClick={() => setConfirmDelete(false)}>Keep</button>
                  </>
                )}
              </div>
              {naming && (
                <span className="inline">
                  <input autoFocus value={newName} maxLength={60} placeholder="Preset name" onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveNew(); }} />
                  <button className="primary" onClick={saveNew}>Save</button>
                  <button onClick={() => { setNaming(false); setPresetNote(null); }}>Cancel</button>
                </span>
              )}
              {selected && dirty && !presetNote && <p className="hint">Changed since “{selected.name}” was saved.</p>}
              {presetNote && <p className={`hint${presetNote.ok ? "" : " err"}`}>{presetNote.text}</p>}
              <p className="hint">Presets keep the template, layout, fonts, colors, footer and logo. The accent always follows your app theme color.</p>
              </details>
              <details className="sec" open>
                <summary>Layout</summary>
              <label>Template
                <Dropdown value={o.template} onChange={(v) => set({ template: v as TemplateId })} options={TEMPLATES.map((t) => ({ value: t.id, label: t.name }))} />
              </label>
              <label>Steps
                <Dropdown value={o.layout} onChange={(v) => set({ layout: v as Layout })} options={LAYOUTS.map((l) => ({ value: l.id, label: l.name }))} />
              </label>
              <p className="hint">{layoutHint}{format === "html" ? " (HTML applies page breaks when printed.)" : ""}</p>
              <label>Screenshot corners
                <Dropdown value={o.imageRadius} onChange={(v) => set({ imageRadius: v as ImageRadius })} options={IMAGE_RADII.map((r) => ({ value: r.id, label: r.name }))} />
              </label>
              <label>Screenshot alignment
                <Dropdown value={o.imageAlign} onChange={(v) => set({ imageAlign: v as ImageAlign })} options={IMAGE_ALIGNS.map((a) => ({ value: a.id, label: a.name }))} />
              </label>
              {format === "pdf" && (
                <label>Page size
                  <Dropdown value={o.pageSize} onChange={(v) => set({ pageSize: v as ExportOptions["pageSize"] })} options={[{ value: "letter", label: "US Letter" }, { value: "a4", label: "A4" }]} />
                </label>
              )}
              </details>
              <details className="sec" open>
                <summary>Branding</summary>
              <label>Footer text <input value={o.footerText} placeholder="Company name, confidentiality notice…" onChange={(e) => set({ footerText: e.target.value })} /></label>
              <label>Logo
                <span className="inline logo-pick">
                  {logoUrl && <img className="logo-preview" src={logoUrl} alt="Logo preview" />}
                  <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif" onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
                  {o.logo && <button onClick={() => set({ logo: null })}>Remove</button>}
                </span>
              </label>
              {logoError && <p className="hint err">{logoError}</p>}
              </details>
              </div>
              <div className="col">
              <details className="sec" open>
                <summary>Fonts</summary>
              {FONT_ROLES.map(({ id, label, hint }) => {
                const c = o.fonts[id];
                const name = customName(c);
                const missing = libraryReady && !!name && !inLibrary(name);
                return (
                  <div key={id} className="font-role">
                    <label title={hint}>{label}
                      <Dropdown
                        value={c.family === "custom" ? `c:${c.custom}` : c.family}
                        onChange={(v) => setFont(id, v.startsWith("c:") ? { family: "custom", custom: v.slice(2) } : { family: v as "sans" | "serif" | "mono", custom: "" })}
                        options={[
                          { value: "sans", label: "Sans-serif" }, { value: "serif", label: "Serif" }, { value: "mono", label: "Monospace" },
                          ...library.map((f) => ({ value: `c:${f.name}`, label: f.name, group: "Your fonts" })),
                          ...(missing ? [{ value: `c:${c.custom}`, label: `${c.custom} (not installed)`, group: "Your fonts" }] : []),
                        ]}
                      />
                    </label>
                    <span className="inline">
                      <label className="mini-btn" title="Add .ttf or .otf files; select the Regular, Bold and Italic files of one family together">
                        Add font files…
                        <input type="file" multiple accept=".ttf,.otf,font/ttf,font/otf" hidden onChange={(e) => { const l = e.target.files; void addFontFiles(id, l).then(() => { e.target.value = ""; }); }} />
                      </label>
                      {name && !missing && !confirmRemove && <button onClick={() => setConfirmRemove(id)}>Remove from library</button>}
                      {confirmRemove === id && (
                        <>
                          <button className="danger" onClick={() => void removeCustom(id)}>Remove “{name}”?</button>
                          <button onClick={() => setConfirmRemove(null)}>Keep</button>
                        </>
                      )}
                    </span>
                    {missing && <p className="hint err">“{c.custom}” isn’t in this copy of AnySOP. Add its font files or choose another font.</p>}
                    <p className="hint">{hint}</p>
                  </div>
                );
              })}
              {fontNote && <p className={`hint${fontNote.ok ? "" : " err"}`}>{fontNote.text}</p>}
              <p className="hint">Add TrueType or OpenType files (.ttf, .otf); pick the Regular, Bold and Italic files of a family together. Fonts stay on this computer. {anyCustom ? "They are embedded in PDF and HTML exports, so check your font license allows that." : ""}{anyCustom && format === "pdf" ? " In PDFs, characters the font doesn’t contain print as “?”." : ""}</p>
              </details>
              <details className="sec" open>
                <summary>Colors</summary>
              {[...COLOR_ROWS, ...(templateInfo(o.template).band ? [{ key: "title" as const, label: "Title", hint: "Document title on the header band" }] : [])].map(({ key, label, hint }) => (
                <label key={key} title={hint}>{label}
                  <span className="inline">
                    <span className="reset-slot">{o.colors[key] && <button className="link" onClick={() => resetColor(key)}>Reset</button>}</span>
                    <HexInput value={colors[key]} onChange={(v) => setColor(key, v)} />
                    <input type="color" className="swatch-in" value={colors[key]} onChange={(e) => setColor(key, e.target.value)} />
                  </span>
                </label>
              ))}
              <p className="hint">Headline and Sub-headline also color the document title unless the template has a header band. Colors you haven’t changed follow your app theme color; Reset returns one to that.</p>
              </details>
              </div>
            </div>
            </>
          )}
        </div>
        {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
        {preview && (
          <div className="preview-modal" role="dialog" aria-label="Export preview">
            <div className="modal-bar">
              <strong>Preview</strong>
              <span className="dim">Nothing has been saved. Close to adjust the settings.</span>
              <button onClick={() => setPreview(null)}>Close preview</button>
            </div>
            {preview.url && <iframe title="PDF preview" src={preview.url} />}
            {preview.html !== undefined && <iframe title="HTML preview" sandbox="" srcDoc={preview.html} />}
            {preview.text !== undefined && <pre>{preview.text}</pre>}
          </div>
        )}
        <div className="actions">
          <button onClick={onClose}>Close</button>
          <button disabled={busy || (styled && fontsBad)} onClick={() => void showPreview()}>Preview</button>
          <button className="primary" disabled={busy || (styled && fontsBad)} onClick={() => void go()}>{busy ? "Exporting…" : "Export…"}</button>
        </div>
      </div>
    </div>
  );
}
