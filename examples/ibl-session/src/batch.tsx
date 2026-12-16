// The study-wide batch job, run in this browser: for every session of the Brain-Wide Map, read its
// spike times (from the shared cache, or computed from the NWB file), compute the trial PSTHs and
// tests, summarise them and upload the summary to the shared cache; every few sessions, and at the
// end, publish a new generation of the study index that the study page reads. Sessions whose
// summary is already in the cache are skipped, so a run can be stopped and picked up again later
// (here or in another browser). Without an upload key it's a dry run: nothing is uploaded, and the
// index is kept in this browser as a preview of the study page.
import { useEffect, useMemo, useRef, useState } from "react";
import { BatchRun, SkipJob, errText, fmtBytes, type JobContext, type JobOutcome, type Resource, type StageHandle } from "@figlets/core";
import { BatchView, batchCsv, saveText, useBatch } from "@figlets/layout";
import { cache, getStoredUploadKey, readSet, UploadKeyLink, useUploadKey, UploadTask, latestGeneration } from "@figlets/derived-cache";
import { dandisetVersion } from "@figlets/nwb";
import { TrialPsth, summarizeTrialPsth, parseSummary, buildStudyIndex, StudyIndex, type StudyAddition } from "@figlets/ephys";
import { IblSession, DANDISET } from "./data";
import { iblDesign } from "./analysis";
import { listStudySessions, summaryPrefix, indexPrefix, SUMMARY_FILES, INDEX_FILES, localIndex, loadCachedIndex, type StudyEntry } from "./study";

type Meta = StudyEntry & { prefix: string };
/** the lifetime asked for summaries and the index (the cache service caps it at its maximum) */
const TTL_DAYS = 365;
type Options = { shareSpikes: boolean; sharePsth: boolean; indexEvery: number };

/** wait for p, or throw when the run is stopped */
function abortable<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((res, rej) => {
    const off = () => rej(signal.reason);
    signal.addEventListener("abort", off, { once: true });
    p.then((v) => { signal.removeEventListener("abort", off); res(v); }, (e) => { signal.removeEventListener("abort", off); rej(e); });
  });
}
/** load a resource, mirroring its progress and detail on a stage; throws if it fails */
async function follow(r: Resource, st: StageHandle, signal: AbortSignal, load: () => Promise<void> = () => r.load()) {
  const off = r.onChange(() => st.progress(r.state.progress ?? 0, r.detail ?? undefined));
  try { await abortable(load(), signal); } finally { off(); }
  if (r.state.status === "error") throw new Error(`${r.label}: ${r.state.error}`);
}

class StudyBatch {
  readonly run: BatchRun<Meta>;
  opts: Options = { shareSpikes: false, sharePsth: true, indexEvery: 10 };
  version = "";
  /** summaries in memory (computed in this run, or fetched for the index) */
  private summaries = new Map<string, StudyAddition>();
  /** the newest index (from the cache, or built in this run) */
  index: { index: StudyIndex; generation: number; source: "cache" | "local" | "built" } | null = null;
  private sinceIndex = 0;
  sessionsListed = 0;
  constructor() {
    this.run = new BatchRun<Meta>((ctx) => this.work(ctx), {
      afterJob: async (job) => { if (job.status === "done" && ++this.sinceIndex >= this.opts.indexEvery) await this.updateIndex(); },
      onFinish: async () => { await this.updateIndex(); },
    });
  }
  get dryRun() { return !getStoredUploadKey(); }

  /** list the sessions and look up which already have a summary in the cache */
  async survey(onProgress: (done: number, total: number, what: string) => void) {
    const R = this.run;
    onProgress(0, 0, "listing the sessions on DANDI");
    this.version = await dandisetVersion(DANDISET);
    const list = await listStudySessions();
    this.sessionsListed = list.length;
    R.addLog(`DANDI:${DANDISET} version ${this.version}: ${list.length} sessions with a processed NWB file`);
    const metas = list.map((e) => ({ ...e, prefix: summaryPrefix(this.version, e.asset) }));
    R.setJobs(metas.map((m) => ({ id: m.id, label: `sub-${m.subject} ${m.id.slice(0, 8)}`, meta: m })));
    let done = 0, next = 0, cached = 0;
    const worker = async () => {
      while (next < metas.length) {
        const m = metas[next++];
        const ok = await cache.exists(m.prefix).catch(() => false);
        if (ok) { const j = R.get(m.id)!; j.status = "cached"; j.note = "summary already in the shared cache"; cached++; }
        onProgress(++done, metas.length, "checking the shared cache");
        R.changed();
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    R.addLog(`${cached} of ${metas.length} sessions already have a summary in the shared cache`);
    onProgress(done, metas.length, "loading the study index");
    try {
      const L = await loadCachedIndex();
      if (L) { this.index = { index: L.index, generation: L.generation, source: "cache" }; R.addLog(`study index: generation ${L.generation} with ${L.index.meta.sessions.length} sessions, ${L.index.nUnits} units (${fmtBytes(L.bytes)})`); }
      else R.addLog("no study index in the shared cache yet");
    } catch (e) { R.addLog(`couldn't load the study index: ${errText(e)}`, "warn"); }
    R.changed(true);
  }

  private async work(ctx: JobContext<Meta>): Promise<JobOutcome> {
    const { job, signal } = ctx, m = job.meta, share = !this.dryRun;
    // somebody else may have done it since the survey
    if (await cache.exists(m.prefix).catch(() => false)) return { status: "cached", note: "summary appeared in the shared cache meanwhile" };
    const S = new IblSession(m.id);
    let P: TrialPsth | null = null;
    const uploads: UploadTask[] = [];
    let summaryUp = 0;
    const tally = () => ctx.bytes(
      (S.h5?.bytes ?? 0) + S.ephys.spikes.bytesFetched + (P?.bytesFetched ?? 0),
      uploads.reduce((s, t) => s + t.bytesUploaded, 0) + summaryUp,
    );
    const ticker = setInterval(tally, 1000);
    try {
      let st = ctx.stage("open", "Open the NWB file");
      st.detail(`${(m.size / 1e9).toFixed(2)} GB file, read in parts`);
      await abortable(S.open(), signal);
      st.done(`sub-${S.meta.subject} · ${S.meta.lab} · ${Math.round(S.meta.duration / 60)} min`);

      st = ctx.stage("trials", "Read the trials");
      await follow(S.trials, st, signal);
      if (!S.trials.ready || S.trials.length < 40) throw new SkipJob(S.trials.ready ? `only ${S.trials.length} trials` : "no trials table");
      const nCorrect = Array.from(S.trials.cols.rewarded).filter(Boolean).length;
      st.done(`${S.trials.length} trials · ${Math.round((100 * nCorrect) / S.trials.length)}% correct`);

      st = ctx.stage("spikes", "Spike times");
      S.ephys.spikesPolicy = share && this.opts.shareSpikes ? "share" : "memory";
      S.ephys.onUpload = (t) => uploads.push(t);
      await follow(S.ephys.spikes, st, signal);
      if (!S.ephys.spikes.ready) throw new SkipJob(`no spike times (${S.ephys.spikes.absentNote ?? "absent"})`);
      const sp = S.ephys.spikes;
      st.done(`${sp.manifest.units.length} units, ${(sp.nSpikes / 1e6).toFixed(1)} M spikes · ${sp.detail ?? ""}`);
      if (!sp.manifest.units.length) throw new SkipJob("no units pass IBL quality control");

      st = ctx.stage("units", "Units and brain regions");
      await follow(S.ephys.units, st, signal, async () => { await S.ephys.probes.load(); await S.ephys.units.load(); });
      const units = S.ephys.units.list;
      const regions = new Set(units.map((u) => u.beryl || "unknown"));
      st.done(`${units.length} units in ${regions.size} regions${S.ephys.probes.located ? "" : " (probes not localised)"}`);

      st = ctx.stage("psth", "Trial PSTHs and tests");
      const design = iblDesign(S);
      P = new TrialPsth(S.ephys, async () => design);
      P.opts.computeWithoutKey = true; P.opts.share = share && this.opts.sharePsth;
      P.onUpload = (t) => uploads.push(t);
      await follow(P, st, signal);
      if (!P.ready) throw new Error(`trial PSTHs: ${P.state.status}${P.absentNote ? ` (${P.absentNote})` : ""}`);
      st.done(P.origin === "cache" ? "from the shared cache" : P.origin === "computed-shared" ? "computed here (sharing it)" : "computed here");

      // wait for the spike and PSTH uploads (not fatal if they fail: the summary is what counts)
      const warn: string[] = [];
      for (const t of uploads) {
        st = ctx.stage(`up-${t.id}`, t.label.replace(/ to the cache$/, ""));
        await follow(t, st, signal).catch((e) => { if (signal.aborted) throw e; });
        if (t.state.status === "error") { warn.push(`${t.label} failed: ${t.state.error}`); st.skip(t.state.error); }
        else st.done(t.alreadyThere ? "already in the cache" : `${fmtBytes(t.totalBytes)} shared`);
      }
      for (const w of warn) ctx.log(w, "warn");

      st = ctx.stage("summary", share ? "Summarise and share" : "Summarise");
      const nUnits = units.filter((u) => u.index < P!.nUnits).length;
      const { summary, files } = summarizeTrialPsth(P, units, {
        session: { id: m.id, subject: S.meta.subject, lab: S.meta.lab, date: S.meta.start.slice(0, 10), nTrials: S.trials.length, pCorrect: nCorrect / S.trials.length, duration: S.meta.duration, asset: m.asset },
      });
      const sigs = summary.contrasts.map((c) => `${c.label.toLowerCase()} ${summary.units.p[c.id].filter((p) => p != null && p < 0.01).length}`).join(", ");
      if (share) {
        const t = new UploadTask(`summary-${m.id}`, "Share the summary", m.prefix, files, TTL_DAYS);
        const off = t.onChange(() => { summaryUp = t.bytesUploaded; st.progress(t.state.progress ?? 0, t.detail); });
        await abortable(t.load(), signal).finally(off);
        if (t.state.status === "error") throw new Error(`uploading the summary: ${t.state.error}`);
      }
      this.summaries.set(m.id, { prefix: m.prefix, ...parseSummary(files) });
      if (!share) await localIndex.saveSummary(m.id, files).catch((e) => ctx.log(`couldn't keep the summary in this browser: ${errText(e)}`, "warn"));
      st.done(`${nUnits} units · p < 0.01: ${sigs}`);
      tally();
      return { status: "done", note: `${nUnits} units in ${summary.regions.length} regions · ${sigs}${warn.length ? ` · ${warn.length} upload warning${warn.length > 1 ? "s" : ""}` : ""}` };
    } finally {
      clearInterval(ticker); tally();
      try { S.h5?.close(); } catch { /* not open */ }
    }
  }

  /**
   * Publish a new generation of the study index: the newest one plus the sessions summarised since
   * (computed in this run, or found in the cache but not yet indexed). Without an upload key it's
   * kept in this browser only.
   */
  async updateIndex(): Promise<void> {
    const R = this.run;
    this.sinceIndex = 0;
    R.activity = "updating the study index"; R.changed(true);
    try {
      // someone else may have published a newer one
      const latest = await latestGeneration((g) => indexPrefix(this.version, g));
      if (latest && (!this.index || (this.index.source !== "built" && latest > this.index.generation))) {
        R.activity = `loading study index generation ${latest}`; R.changed(true);
        const r = await readSet(indexPrefix(this.version, latest), INDEX_FILES);
        if (r) this.index = { index: StudyIndex.fromFiles(r.files), generation: latest, source: "cache" };
      }
      const base = this.index?.index ?? null, have = new Set(base?.meta.sessions.map((s) => s.id) ?? []);
      const todo = R.jobs.filter((j) => (j.status === "done" || j.status === "cached") && !have.has(j.id));
      if (!todo.length) { R.addLog("study index: nothing new to add"); return; }
      // fetch the summaries that aren't in memory (sessions summarised before this run)
      const fetch = todo.filter((j) => !this.summaries.has(j.id));
      let got = 0, bytes = 0;
      for (const j of fetch) {
        R.activity = `fetching summaries for the index (${got + 1} of ${fetch.length})`; R.changed();
        try {
          const r = await readSet(j.meta.prefix, SUMMARY_FILES);
          if (r) { this.summaries.set(j.id, { prefix: j.meta.prefix, ...parseSummary(r.files) }); bytes += r.bytes; }
        } catch (e) { R.addLog(`couldn't fetch the summary of ${j.label}: ${errText(e)}`, "warn"); }
        got++;
      }
      if (fetch.length) R.addLog(`fetched ${fetch.length} summaries (${fmtBytes(bytes)}) for the index`);
      const add = todo.map((j) => this.summaries.get(j.id)).filter((x): x is StudyAddition => !!x);
      if (!add.length) return;
      const gen = Math.max(latest, this.index?.generation ?? 0) + 1;
      R.activity = `building study index generation ${gen}`; R.changed(true);
      const built = buildStudyIndex({ base, add, generation: gen, extra: { sessionsListed: this.sessionsListed, dandisetVersion: this.version } });
      for (const w of built.warnings) R.addLog(w, "warn");
      const size = [...built.files.values()].reduce((s, b) => s + b.byteLength, 0);
      const what = `generation ${gen}: ${built.meta.sessions.length} session${built.meta.sessions.length === 1 ? "" : "s"}, ${built.meta.units.n} units, ${built.meta.regions.length} regions (${fmtBytes(size)})`;
      if (!this.dryRun) {
        R.activity = `uploading study index ${what}`; R.changed(true);
        const t = new UploadTask(`index-${gen}`, "Share the study index", indexPrefix(this.version, gen), built.files, TTL_DAYS);
        await t.load();
        if (t.state.status === "error") throw new Error(`uploading the study index: ${t.state.error}`);
        if (t.alreadyThere) { R.addLog(`study index generation ${gen} was published by someone else meanwhile; trying again on top of it`, "warn"); this.index = null; return this.updateIndex(); }
        R.addLog(`study index published: ${what}${t.expiresAt ? `; kept until ${t.expiresAt.slice(0, 10)}` : ""}`);
      } else R.addLog(`study index built (dry run, kept in this browser): ${what}`);
      this.index = { index: StudyIndex.fromFiles(built.files), generation: gen, source: "built" };
      await localIndex.save(built.files, gen).catch((e) => R.addLog(`couldn't keep the preview in this browser: ${errText(e)}`, "warn"));
    } catch (e) {
      R.addLog(`study index: ${errText(e)}`, "error");
    } finally { R.activity = null; R.changed(true); }
  }
}

export function BatchApp() {
  const B = useMemo(() => new StudyBatch(), []);
  (window as any).fg = { batch: B };
  useBatch(B.run);
  const { key, who } = useUploadKey();
  const [survey, setSurvey] = useState<{ done: number; total: number; what: string } | null>({ done: 0, total: 0, what: "starting" });
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<Options>(B.opts);
  useEffect(() => { B.opts = opts; }, [opts]);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    B.survey((done, total, what) => setSurvey({ done, total, what })).then(() => setSurvey(null), (e) => setError(errText(e)));
  }, [B]);
  useEffect(() => { document.title = "Study batch · IBL Brain-Wide Map"; }, []);
  const R = B.run, busy = R.status === "running" || R.status === "pausing" || R.status === "stopping";
  const c = R.counts();
  const I = B.index;
  const dry = !key;
  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="fg-card fg-row" style={{ flexWrap: "wrap", gap: 12 }}>
        <b>IBL Brain-Wide Map · study batch job</b>
        <span className="fg-dim">every session's trial analysis, summarised into the shared cache for the study view</span>
        <span style={{ flex: 1 }} />
        <a href={I?.source === "built" && dry ? "./study.html?local=1" : "./study.html"} target="_blank" rel="noopener">Study view ↗</a>
        <span style={{ fontSize: 11 }}><UploadKeyLink /></span>
      </div>

      <div className="fg-card" style={{ lineHeight: 1.55, fontSize: 12.5 }}>
        <div>For each session it opens the NWB file on DANDI, reads the trials, gets the spike times of the units that pass IBL quality control (from the shared cache, or by reading them from the file: about 100–400 MB per session), computes the trial PSTHs and the four selectivity tests, and {dry ? "summarises them" : "uploads a summary (≈ 150 kB) to the shared cache"}. Every {opts.indexEvery} sessions, and at the end, it {dry ? "rebuilds" : "publishes a new generation of"} the study index the study view reads. Sessions already summarised in the cache are skipped, so you can stop and resume later, here or in another browser.</div>
        {dry
          ? <div style={{ marginTop: 6, color: "#ffd36b" }}>No upload key: this is a <b>dry run</b>. Nothing is uploaded; the study index is kept in this browser, and the study view can preview it (<a href="./study.html?local=1" target="_blank" rel="noopener">study view, preview</a>). Add an upload key (top right) to share the results.</div>
          : <div style={{ marginTop: 6 }} className="fg-dim">Uploading as <b style={{ color: "var(--fg-text)" }}>{who?.name}</b>.</div>}
        <div style={{ marginTop: 6 }} className="fg-dim">Keep this tab visible while it runs (in its own window, say): browsers slow down background tabs. It keeps the screen awake where the browser allows.</div>
      </div>

      <div className="fg-card fg-row" style={{ flexWrap: "wrap", gap: 16, fontSize: 12.5 }}>
        <label title="Upload each session's spike-time set too, so its session page loads spikes from the cache (≈ 100–300 MB per session uploaded)">
          <input type="checkbox" checked={opts.shareSpikes} disabled={busy || dry} onChange={(e) => setOpts({ ...opts, shareSpikes: e.target.checked })} /> also share the spike-time sets <span className="fg-dim">(≈ 100–300 MB each)</span>
        </label>
        <label title="Upload each session's trial PSTHs too, so its session page's trial analysis loads at once (≈ 4 MB per session)">
          <input type="checkbox" checked={opts.sharePsth} disabled={busy || dry} onChange={(e) => setOpts({ ...opts, sharePsth: e.target.checked })} /> also share the trial PSTHs <span className="fg-dim">(≈ 4 MB each)</span>
        </label>
        <label>update the index every <input type="number" min={1} max={500} value={opts.indexEvery} disabled={busy} onChange={(e) => setOpts({ ...opts, indexEvery: Math.max(1, Number(e.target.value) || 10) })} style={{ width: 52 }} /> sessions</label>
      </div>

      <div className="fg-card fg-row" style={{ flexWrap: "wrap", gap: 12, fontSize: 12.5 }}>
        <b>Study index</b>
        {I ? <span>generation {I.generation} · {I.index.meta.sessions.length} session{I.index.meta.sessions.length === 1 ? "" : "s"} · {I.index.nUnits.toLocaleString()} units · {I.index.meta.regions.length} regions · built {new Date(I.index.meta.builtAt).toLocaleString()} <span className="fg-dim">({I.source === "cache" ? "from the shared cache" : dry ? "built in this run, kept in this browser" : "published in this run"})</span></span>
          : <span className="fg-dim">{survey ? "…" : "none yet"}</span>}
        <span style={{ flex: 1 }} />
        <button disabled={busy || !!survey || !!R.activity || !(c.done + c.cached)} onClick={() => B.updateIndex()} title="Add the sessions summarised so far to the index now">Update the index now</button>
        <button disabled={!R.jobs.length} onClick={() => saveText(`ibl-study-batch-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.csv`, batchCsv(R, (j) => ({ subject: j.meta.subject, asset: j.meta.asset })))} title="Every session's status, outcome, bytes and time, as CSV">Download report</button>
      </div>

      {error && <div className="fg-card err">Couldn't list the sessions: {error}</div>}
      {survey && !error && (
        <div className="fg-card">
          <div className="fg-row" style={{ gap: 8 }}><b>Preparing</b><span className="fg-dim">{survey.what}{survey.total ? ` · ${survey.done} of ${survey.total}` : ""}</span></div>
          <div className="fg-batch-bar" style={{ marginTop: 6 }}><span style={{ width: `${survey.total ? (100 * survey.done) / survey.total : 3}%`, background: "#5aa9e6" }} /></div>
        </div>
      )}
      {!survey && <BatchView run={R} link={(j) => `./?session=${j.id}`}
        controls={c.pending && !busy && !R.elapsed ? <span className="fg-dim">{c.pending} to do{c.cached ? `, ${c.cached} already done` : ""}</span> : null} />}
    </div>
  );
}
