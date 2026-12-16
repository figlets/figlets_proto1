// The study-wide trial analysis of the IBL Brain-Wide Map: where each session's summary and the
// study index live in the shared cache, how to list the sessions, load the index (or a preview kept
// in this browser), group regions into the coarse divisions, and link to a session's page.
import { setPrefix, latestGeneration, readSet, type DerivedFiles } from "@figlets/derived-cache";
import { dandisetVersion, listAssets } from "@figlets/nwb";
import { StudyIndex, TRIAL_SUMMARY_VERSION, type AllenAtlas } from "@figlets/ephys";
import { DANDISET, IBL_EPHYS } from "./data";
import { IBL_DESIGN_VERSION } from "./analysis";

export const STUDY_DESIGN = "ibl-task";
/** summary format × design version: a change starts new summaries and a new index */
const VERSION = `s${TRIAL_SUMMARY_VERSION}-d${IBL_DESIGN_VERSION}`;
export const SUMMARY_FILES = ["summary.json", "regions.bin"];
export const INDEX_FILES = ["index.json", "units.bin", "regions.bin"];

/** a session's summary, next to its spike set and trial PSTHs */
export const summaryPrefix = (dandisetVersion: string, asset: string) =>
  setPrefix({ namespace: "dandi", source: [DANDISET, dandisetVersion, asset, IBL_EPHYS.sets.main.transform], transform: `trial-summary.${STUDY_DESIGN}`, version: VERSION });
/** generation `gen` of the study index */
export const indexPrefix = (dandisetVersion: string, gen: number) =>
  setPrefix({ namespace: "dandi", source: [DANDISET, dandisetVersion], transform: `study-index.${STUDY_DESIGN}`, version: `${VERSION}-g${gen}` });

export type StudyEntry = { id: string; subject: string; asset: string; size: number };
/** Every session with a processed NWB file, with its asset (sorted by subject, then session). */
export async function listStudySessions(): Promise<StudyEntry[]> {
  const list = await listAssets(DANDISET, "*desc-processed_behavior+ecephys.nwb");
  return list.map((a) => {
    const m = a.path.match(/^sub-([^/]+)\/sub-[^_]+_ses-([0-9a-f-]+)_/);
    return m ? { id: m[2], subject: m[1], asset: a.asset_id, size: a.size } : null;
  }).filter((x): x is StudyEntry => !!x).sort((a, b) => a.subject.localeCompare(b.subject) || a.id.localeCompare(b.id));
}

export type LoadedIndex = { index: StudyIndex; generation: number; source: "cache" | "local"; bytes: number };
/** The newest study index in the shared cache (null if there is none yet). */
export async function loadCachedIndex(onStep?: (what: string) => void): Promise<LoadedIndex | null> {
  const v = await dandisetVersion(DANDISET);
  onStep?.("finding the newest study index");
  const gen = await latestGeneration((g) => indexPrefix(v, g));
  if (!gen) return null;
  onStep?.(`loading generation ${gen}`);
  const r = await readSet(indexPrefix(v, gen), INDEX_FILES);
  if (!r) return null;
  return { index: StudyIndex.fromFiles(r.files), generation: gen, source: "cache", bytes: r.bytes };
}

// ---- a preview kept in this browser (IndexedDB), for a batch run without an upload key
const DB = "figlets-study", STORE = "index", KEY = `${DANDISET}/${STUDY_DESIGN}/${VERSION}`;
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export const localIndex = {
  async save(files: DerivedFiles, generation: number) {
    const d = await db();
    await new Promise<void>((res, rej) => { const t = d.transaction(STORE, "readwrite"); t.objectStore(STORE).put({ generation, savedAt: Date.now(), files: [...files] }, KEY); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
    d.close();
  },
  async load(): Promise<LoadedIndex | null> {
    const d = await db();
    const v = await new Promise<any>((res, rej) => { const r = d.transaction(STORE).objectStore(STORE).get(KEY); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    d.close();
    if (!v) return null;
    const files: DerivedFiles = new Map(v.files);
    return { index: StudyIndex.fromFiles(files), generation: v.generation, source: "local", bytes: [...files.values()].reduce((s, b) => s + b.byteLength, 0) };
  },
  async clear() { const d = await db(); await new Promise<void>((res) => { const t = d.transaction(STORE, "readwrite"); t.objectStore(STORE).delete(KEY); t.oncomplete = () => res(); }); d.close(); },
  /** a session's summary files, kept with the preview (a dry run uploads nothing) */
  async saveSummary(id: string, files: DerivedFiles) {
    const d = await db();
    await new Promise<void>((res, rej) => { const t = d.transaction(STORE, "readwrite"); t.objectStore(STORE).put([...files], `${KEY}/summary/${id}`); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
    d.close();
  },
  async summary(id: string): Promise<DerivedFiles | null> {
    const d = await db();
    const v = await new Promise<any>((res, rej) => { const r = d.transaction(STORE).objectStore(STORE).get(`${KEY}/summary/${id}`); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    d.close();
    return v ? new Map(v) : null;
  },
};

/** A session's summary: from the shared cache, or (for the preview) from this browser first. Kept in memory once read. */
const summaries = new Map<string, Promise<{ files: DerivedFiles; bytes: number } | null>>();
export function fetchSummary(s: { id: string; summary: string }, source: "cache" | "local") {
  const k = `${source}:${s.id}`;
  let p = summaries.get(k);
  if (!p) {
    const fromCache = () => readSet(s.summary, SUMMARY_FILES).then((r) => (r ? { files: r.files, bytes: r.bytes } : null));
    // the preview keeps the summaries it computed; the rest are in the shared cache
    p = source === "local" ? localIndex.summary(s.id).then((f) => (f ? { files: f, bytes: 0 } : fromCache())) : fromCache();
    p.catch(() => summaries.delete(k));
    summaries.set(k, p);
  }
  return p;
}

/** The IBL's coarse brain divisions ("Cosmos"): each Beryl region's ancestor among these. */
export const COSMOS = ["Isocortex", "OLF", "HPF", "CTXsp", "CNU", "TH", "HY", "MB", "HB", "CB"];
export function cosmosOf(atlas: AllenAtlas, beryl: string): string {
  const s = atlas.get(beryl); if (!s) return "other";
  return atlas.path(s).map((x) => x.acronym).find((a) => COSMOS.includes(a)) ?? "other";
}
/** labels that aren't brain regions (outside the brain, fibre tracts, unlocalised) */
export const NOT_REGIONS = new Set(["root", "void", "unknown", "", "fiber tracts", "VS"]);

/**
 * A session's page, opened on the trial analysis: optionally with a unit (NWB row) focused and its
 * trial raster open, and the units coloured by a test.
 */
export function sessionUrl(id: string, o: { unit?: number; test?: string; tab?: string } = {}) {
  const q = new URLSearchParams({ session: id, analysis: "1" });
  if (o.unit != null) q.set("unit", String(o.unit));
  if (o.test) q.set("test", o.test);
  if (o.tab) q.set("tab", o.tab);
  return `./?${q}`;
}
