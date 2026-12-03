import { fontKey, type LoadedFont } from "./export/fonts";

/** Fonts the user added from files, kept in the app's own storage (IndexedDB) so they survive restarts. */
const DB = "anysop-fonts";
const STORE = "fonts";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the font library"));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Font library error"));
    });
  } finally {
    db.close();
  }
}

export async function listFonts(): Promise<LoadedFont[]> {
  const all = await run("readonly", (s) => s.getAll() as IDBRequest<(LoadedFont & { key: string })[]>);
  return all.map(({ name, faces }) => ({ name, faces })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getFont(name: string): Promise<LoadedFont | null> {
  const r = await run("readonly", (s) => s.get(fontKey(name)) as IDBRequest<(LoadedFont & { key: string }) | undefined>);
  return r ? { name: r.name, faces: r.faces } : null;
}

/** Adds the family, replacing one with the same name. */
export async function saveFont(font: LoadedFont): Promise<void> {
  await run("readwrite", (s) => s.put({ key: fontKey(font.name), name: font.name, faces: font.faces }));
}

export async function removeFont(name: string): Promise<void> {
  await run("readwrite", (s) => s.delete(fontKey(name)));
}
