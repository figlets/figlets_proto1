// The study view: every summarised session of the Brain-Wide Map at once, from the study index in
// the shared cache (built by the batch job, batch.html). Which regions have more units selective
// for the stimulus side, the choice, the feedback or the block prior than chance; every unit in
// the brain; and per region the pooled PSTHs, the sessions and the most selective units, each a
// link to that session's page (trial analysis open, the unit focused).
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { divergingRgb, sequentialRgb, rgbCss, fmtBytes, errText } from "@figlets/core";
import { Panel, SplitPane, useDomTips, type TipContent } from "@figlets/layout";
import { Scene3D, StageLayer, type CameraView } from "@figlets/scene3d";
import { PsthLines, DotStrip } from "@figlets/plots";
import { AllenAtlas, AtlasMapLayer, parseSummary, summaryTrace, type StudyIndex, type RegionRow, type SessionRow } from "@figlets/ephys";
import { DANDISET } from "./data";
import "./study.css";
import { loadCachedIndex, localIndex, fetchSummary, cosmosOf, NOT_REGIONS, sessionUrl, type LoadedIndex } from "./study";

const local = new URLSearchParams(location.search).has("local");
const TEST_COLORS: Record<string, string> = { stim: "#7fb2ff", choice: "#c792ea", feedback: "#5fd08a", block: "#ff9e64" };
const testColor = (id: string) => TEST_COLORS[id] ?? "#ffd36b";
const pctTxt = (x: number) => `${(100 * x).toFixed(x < 0.1 ? 1 : 0)}%`;
const pTxt = (p: number) => (p < 1e-4 ? p.toExponential(0) : p < 0.01 ? p.toFixed(4) : p.toFixed(2));

export function StudyApp() {
  useDomTips();
  const [L, setL] = useState<LoadedIndex | null>(null);
  const [status, setStatus] = useState<string>(local ? "loading the preview kept in this browser" : "finding the newest study index");
  const [failed, setFailed] = useState<string | null>(null);
  const atlas = useMemo(() => new AllenAtlas("./atlas"), []);
  const [atlasReady, setAtlasReady] = useState(false);
  useEffect(() => { atlas.ready().then(() => setAtlasReady(true)); }, [atlas]);
  useEffect(() => {
    document.title = "Study view · IBL Brain-Wide Map";
    (local ? localIndex.load() : loadCachedIndex(setStatus)).then(async (r) => {
      if (r) { setL(r); return; }
      if (local) { setFailed("There's no preview in this browser: run the batch job without an upload key first."); return; }
      const preview = await localIndex.load().catch(() => null);
      setFailed(`There's no study index in the shared cache yet: run the batch job to build it.${preview ? ` This browser keeps a preview from a dry run (${preview.index.meta.sessions.length} sessions): add ?local=1 to the address to see it.` : ""}`);
    }, (e) => setFailed(errText(e)));
  }, []);
  if (failed) return <Shell><div className="fg-card" style={{ lineHeight: 1.6 }}>{failed} <a href="./batch.html">Open the batch job</a>.</div></Shell>;
  if (!L || !atlasReady) return <Shell><div className="fg-card">{L ? "loading the atlas" : status}…</div></Shell>;
  return <Study L={L} atlas={atlas} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
    <div className="fg-card fg-row" style={{ gap: 12 }}><b>IBL Brain-Wide Map · study view</b><span style={{ flex: 1 }} /><a href="./">A session</a><a href="./batch.html">Batch job</a></div>
    {children}
  </div>;
}

type Level = "beryl" | "cosmos";

type Focus = { type: "region"; id: string } | { type: "session"; id: number } | null;

function Study({ L, atlas }: { L: LoadedIndex; atlas: AllenAtlas }) {
  const I = L.index, M = I.meta, C = M.contrasts;
  const [test, setTest] = useState(C[0]?.id ?? "");
  const [level, setLevel] = useState<Level>("beryl");
  const [alpha, setAlpha] = useState(0.01);
  const [minUnits, setMinUnits] = useState(20);
  const [left, setLeft] = useState<"regions" | "sessions">("regions");
  // what the detail panel shows (a region or a session), and what it showed before (for "back")
  const [focus, setFocusRaw] = useState<Focus>(null);
  const [back, setBack] = useState<Focus>(null);
  const setFocus = (f: Focus) => { setBack(f && focus && (f.type !== focus.type || f.id !== focus.id) ? focus : null); setFocusRaw(f); };
  const region = focus?.type === "region" ? focus.id : null, session = focus?.type === "session" ? focus.id : null;
  const setRegion = (r: string | null) => setFocus(r ? { type: "region", id: r } : null);
  const openSession = (si: number) => setFocus({ type: "session", id: si });
  const [sort, setSort] = useState<string>("units");
  const group = useMemo(() => (level === "cosmos" ? (b: string) => cosmosOf(atlas, b) : (b: string) => b), [level, atlas]);
  const berylIdx = I.cols.beryl, regionOfUnit = useMemo(() => M.strings.beryl.map((b) => group(b)), [M, group]);
  const inBrain = useMemo(() => M.strings.beryl.map((b) => !NOT_REGIONS.has(b)), [M]);
  const rows = useMemo(() => I.regionRows({ alpha, group, keep: (i) => inBrain[berylIdx[i]] }), [I, alpha, group, inBrain, berylIdx]);
  const tested = rows.filter((r) => r.units >= minUnits && !NOT_REGIONS.has(r.region));
  const bonf = 0.01 / Math.max(1, tested.length);
  const sorted = useMemo(() => [...tested].sort((a, b) => sort === "units" ? b.units - a.units : sort === "region" ? a.region.localeCompare(b.region) : sort === "sessions" ? b.sessions - a.sessions : (b.tests[sort]?.frac ?? 0) - (a.tests[sort]?.frac ?? 0)), [tested, sort]);
  const sel = region ? rows.find((r) => r.region === region) ?? null : null;
  const sessionRows = useMemo(() => I.sessionRows({ alpha, keep: (i) => inBrain[berylIdx[i]] }), [I, alpha, inBrain, berylIdx]);
  useEffect(() => { if (focus?.type === "region") setFocusRaw(null); setBack(null); }, [level]);
  const listed = Number(M.extra?.sessionsListed ?? 0);
  const contrast = C.find((c) => c.id === test);
  // the units the brain brings forward: the focused region's or session's
  const focusUnit = useMemo(() => region ? (i: number) => regionOfUnit[I.cols.beryl[i]] === region : session != null ? (i: number) => I.cols.session[i] === session : null, [region, session, regionOfUnit, I]);
  const backLink = back && <button className="fg-chip" onClick={() => { setFocusRaw(back); setBack(null); }}>‹ {back.type === "region" ? back.id : `sub-${M.sessions[back.id]?.subject}`}</button>;

  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", padding: 8, gap: 8 }}>
      <div className="fg-card fg-row" style={{ flexWrap: "wrap", gap: 12 }}>
        <b>IBL Brain-Wide Map · study view</b>
        <span className="fg-dim" title="Sessions summarised in the study index, of the sessions with a processed NWB file">
          {M.sessions.length}{listed ? ` of ${listed}` : ""} sessions · {I.nUnits.toLocaleString()} units · {M.regions.length} regions · index generation {L.generation}, built {new Date(M.builtAt).toLocaleString()} · {fmtBytes(L.bytes)}
          {L.source === "local" && <b style={{ color: "#ffd36b" }}> · preview kept in this browser (not shared)</b>}
        </span>
        <span style={{ flex: 1 }} />
        <a href="./batch.html" title="The batch job that summarises every session and builds this index">Batch job</a>
        <a href={`https://dandiarchive.org/dandiset/${DANDISET}`} target="_blank" rel="noopener">DANDI</a>
      </div>
      <Claim rows={tested} C={C} alpha={alpha} bonf={bonf} test={test} setTest={setTest} level={level} />
      <div style={{ flex: 1, minHeight: 0 }}>
        <SplitPane direction="row" sizes={[0.47, 0.53]} storageKey="ibl-study-main">
          <Panel title={<span className="fg-row" style={{ gap: 4 }}>
              <button className={`fg-chip${left === "regions" ? " on" : ""}`} onClick={() => setLeft("regions")} title="Pooled over sessions, per region">Regions</button>
              <button className={`fg-chip${left === "sessions" ? " on" : ""}`} onClick={() => setLeft("sessions")} title="Per session: how much the results vary">Sessions</button>
            </span>} flush actions={<span className="fg-dim" style={{ fontSize: 11 }}>{left === "regions" ? `${tested.length} with ≥ ${minUnits} units` : `${sessionRows.length} sessions`}</span>}>
            <div className="fg-units">
              <div className="fg-units-filters">
                {left === "regions" && <label title="Allen Beryl regions (fine) or the IBL's ten coarse divisions">
                  <select value={level} onChange={(e) => setLevel(e.target.value as Level)}><option value="beryl">Regions (Beryl)</option><option value="cosmos">Divisions (Cosmos)</option></select>
                </label>}
                <label title="A unit counts as selective if its test's p is below this">p &lt; <select value={alpha} onChange={(e) => setAlpha(Number(e.target.value))}>{[0.05, 0.01, 0.001].map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
                {left === "regions" && <label title="Regions with fewer units are left out">≥ <select value={minUnits} onChange={(e) => setMinUnits(Number(e.target.value))}>{[5, 10, 20, 50, 100].map((a) => <option key={a}>{a}</option>)}</select> units</label>}
              </div>
              {left === "regions"
                ? <RegionTable rows={sorted} C={C} test={test} alpha={alpha} bonf={bonf} sort={sort} setSort={setSort} selected={region} onSelect={(r) => setRegion(r === region ? null : r)} atlas={atlas} level={level} />
                : <SessionsTab I={I} rows={sessionRows} test={test} alpha={alpha} selected={session} onSelect={(si) => (si === session ? setFocus(null) : openSession(si))} />}
            </div>
          </Panel>
          <SplitPane direction="column" sizes={[0.5, 0.5]} storageKey="ibl-study-right">
            <Panel title={<>Units in the brain <span className="fg-dim" style={{ fontWeight: 400 }}>· {contrast?.label}</span></>} flush>
              <StudyBrain I={I} atlas={atlas} test={test} alpha={alpha} rows={rows} minUnits={minUnits} regionOfUnit={regionOfUnit} focusUnit={focusUnit} onRegion={setRegion} onSession={openSession} />
            </Panel>
            <Panel title={sel ? <>Region: {sel.region}</> : session != null ? <>Session: sub-{M.sessions[session]?.subject}</> : "Details"} flush actions={backLink}>
              {sel ? <RegionDetail I={I} row={sel} atlas={atlas} test={test} alpha={alpha} bonf={bonf} level={level} source={L.source} onSession={openSession} />
                : session != null ? <SessionDetail I={I} si={session} row={sessionRows.find((r) => r.index === session)} all={sessionRows} atlas={atlas} test={test} alpha={alpha} group={group} level={level} inBrain={inBrain} onRegion={setRegion} />
                : <div className="fg-dim" style={{ padding: 12, lineHeight: 1.6 }}>Click a region or a session (left), or a unit in the brain, to see its details: for a region its pooled PSTHs, how it varies across sessions, its sessions and its most selective units; for a session its regions. Everything links to the session pages.</div>}
            </Panel>
          </SplitPane>
        </SplitPane>
      </div>
    </div>
  );
}

/** Per session: the spread of each test's fraction of selective units across sessions, and a sortable table. */
function SessionsTab({ I, rows, test, alpha, selected, onSelect }: { I: StudyIndex; rows: SessionRow[]; test: string; alpha: number; selected: number | null; onSelect: (si: number) => void }) {
  const C = I.meta.contrasts;
  const [minU, setMinU] = useState(10);
  const [sort, setSort] = useState("subject");
  const shown = rows.filter((r) => r.units >= minU);
  const strip = useMemo(() => C.map((c) => ({
    label: c.label, color: testColor(c.id),
    points: shown.map((r) => { const t = r.tests[c.id]; return { id: r.index, x: t.frac, lo: t.lo, hi: t.hi, title: `sub-${r.session.subject} ${r.session.date ?? ""}: ${t.sig} of ${t.n} units (${pctTxt(t.frac)}, 95% interval ${pctTxt(t.lo)}–${pctTxt(t.hi)})` }; }),
  })), [shown, C]);
  const sorted = useMemo(() => [...shown].sort((a, b) => sort === "subject" ? (a.session.subject ?? "").localeCompare(b.session.subject ?? "") || (a.session.date ?? "").localeCompare(b.session.date ?? "")
    : sort === "units" ? b.units - a.units : sort === "regions" ? b.regions.length - a.regions.length : sort === "trials" ? b.session.nTrials - a.session.nTrials
    : sort === "correct" ? Number(b.session.pCorrect ?? 0) - Number(a.session.pCorrect ?? 0) : (b.tests[sort]?.frac ?? 0) - (a.tests[sort]?.frac ?? 0)), [shown, sort]);
  const max = Math.max(0.2, ...shown.flatMap((r) => C.map((c) => r.tests[c.id].frac)));
  const th = (key: string, label: React.ReactNode, title: string, style?: React.CSSProperties) =>
    <th title={title} onClick={() => setSort(key)} style={{ cursor: "pointer", ...style }} className={sort === key ? "sorted" : ""}>{label}{sort === key ? " ▾" : ""}</th>;
  return (
    <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
      <div style={{ padding: "6px 8px" }}>
        <div className="fg-row" style={{ gap: 8, fontSize: 12 }}>
          <b>Spread across sessions</b>
          <span className="fg-dim">each dot a session's fraction of units with p &lt; {alpha} (line: 95% interval; white tick: median; bar: middle half)</span>
          <span style={{ flex: 1 }} />
          <label className="fg-dim" title="Sessions with fewer units (in the brain) are left out: their fractions are too noisy">≥ <select value={minU} onChange={(e) => setMinU(Number(e.target.value))}>{[1, 5, 10, 20, 50].map((a) => <option key={a}>{a}</option>)}</select> units</label>
        </div>
        <DotStrip rows={strip} range={[0, Math.min(1, Math.max(0.2, ...strip.flatMap((r) => r.points.map((p) => p.hi ?? p.x))))]} marks={[{ x: alpha, label: "chance" }]} fmt={(x) => `${Math.round(x * 100)}%`} highlight={selected} onPick={(id) => onSelect(Number(id))} empty={`no sessions with ≥ ${minU} units`} />
      </div>
      <table className="fg-study-table">
        <thead><tr>
          {th("subject", "session", "Subject and date (sort)")}
          {th("trials", "trials", "Trials (sort)", { textAlign: "right" })}
          {th("correct", "correct", "Fraction of trials correct (sort)", { textAlign: "right" })}
          {th("units", "units", "Units in the brain that pass IBL quality control (sort)", { textAlign: "right" })}
          {th("regions", "reg.", "Regions with units (sort)", { textAlign: "right" })}
          {C.map((c) => th(c.id, <span style={{ color: testColor(c.id), fontWeight: test === c.id ? 700 : 500 }}>{c.label}</span>, `Fraction of the session's units with p < ${alpha} (sort); the tick marks chance`))}
        </tr></thead>
        <tbody>{sorted.map((r) => (
          <tr key={r.index} className={selected === r.index ? "on" : ""} onClick={() => onSelect(r.index)}>
            <td title={`${r.session.lab ?? ""} · ${r.session.id}`}>sub-{r.session.subject} <span className="fg-dim">{r.session.date}</span></td>
            <td className="num">{r.session.nTrials}</td>
            <td className="num">{r.session.pCorrect != null ? `${Math.round(100 * Number(r.session.pCorrect))}%` : ""}</td>
            <td className="num">{r.units}</td>
            <td className="num">{r.regions.filter((x) => !NOT_REGIONS.has(x)).length}</td>
            {C.map((c) => { const t = r.tests[c.id]; return (
              <td key={c.id} className="bar" title={`${c.label}: ${t.sig} of ${t.n} units (${pctTxt(t.frac)}; 95% interval ${pctTxt(t.lo)}–${pctTxt(t.hi)})`}>
                <span className="track"><span className="fill" style={{ width: `${(100 * t.frac) / max}%`, background: testColor(c.id), borderColor: testColor(c.id) }} /><span className="chance" style={{ left: `${(100 * alpha) / max}%` }} /></span>
                <span className="v">{pctTxt(t.frac)}</span>
              </td>); })}
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}

/** One session: its numbers against the other sessions', and its regions; a link to its page. */
function SessionDetail({ I, si, row, all, atlas, test, alpha, group, level, inBrain, onRegion }: {
  I: StudyIndex; si: number; row?: SessionRow; all: SessionRow[]; atlas: AllenAtlas; test: string; alpha: number; group: (b: string) => string; level: Level; inBrain: boolean[]; onRegion: (r: string) => void;
}) {
  const M = I.meta, s = M.sessions[si], C = M.contrasts;
  const regions = useMemo(() => I.regionRows({ alpha, group, keep: (i) => I.cols.session[i] === si && inBrain[I.cols.beryl[i]] }), [I, si, alpha, group, inBrain]);
  const [sort, setSort] = useState("units");
  const sorted = useMemo(() => [...regions].sort((a, b) => sort === "units" ? b.units - a.units : sort === "region" ? a.region.localeCompare(b.region) : (b.tests[sort]?.frac ?? 0) - (a.tests[sort]?.frac ?? 0)), [regions, sort]);
  if (!s) return null;
  const rank = (c: string) => { const f = row?.tests[c].frac ?? 0, xs = all.map((r) => r.tests[c].frac); return xs.length > 1 ? Math.round((100 * xs.filter((x) => x < f).length) / (xs.length - 1)) : null; };
  return (
    <div style={{ height: "100%", overflow: "auto", fontSize: 12.5 }}>
      <div style={{ padding: "6px 10px" }}>
        <div className="fg-row" style={{ gap: 8, flexWrap: "wrap" }}>
          <b>sub-{s.subject}</b>
          <span className="fg-dim">{[s.date, s.lab, `${s.nTrials} trials`, s.pCorrect != null ? `${Math.round(100 * Number(s.pCorrect))}% correct` : "", s.duration ? `${Math.round(Number(s.duration) / 60)} min` : ""].filter(Boolean).join(" · ")}</span>
          <span style={{ flex: 1 }} />
          <a href={sessionUrl(s.id, { test, tab: "selectivity" })} target="_blank" rel="noopener" title="Its page, with the trial analysis open and the units coloured by this test">Open the session ↗</a>
        </div>
        {row && <table className="fg-study-mini" style={{ marginTop: 6 }}><tbody>{C.map((c) => { const t = row.tests[c.id], k = rank(c.id); return (
          <tr key={c.id} style={{ fontWeight: c.id === test ? 600 : 400 }}>
            <td style={{ color: testColor(c.id) }}>{c.label}</td>
            <td className="num">{t.sig} / {t.n}</td><td className="num">{pctTxt(t.frac)}</td>
            <td className="fg-dim">95% interval {pctTxt(t.lo)}–{pctTxt(t.hi)}</td>
            <td className="fg-dim">{k != null ? `higher than ${k}% of sessions` : ""}</td>
          </tr>); })}</tbody></table>}
      </div>
      <RegionTable rows={sorted} C={C} test={test} alpha={alpha} bonf={0.01 / Math.max(1, regions.length)} sort={sort} setSort={setSort} selected={null} onSelect={onRegion} atlas={atlas} level={level} />
      <div className="fg-dim" style={{ fontSize: 11, padding: "4px 10px" }}>This session's units only; click a region for it across every session.</div>
    </div>
  );
}

/** The study's central question in one table: in how many regions is each variable represented more often than chance? */
function Claim({ rows, C, alpha, bonf, test, setTest, level }: { rows: RegionRow[]; C: StudyIndex["meta"]["contrasts"]; alpha: number; bonf: number; test: string; setTest: (t: string) => void; level: Level }) {
  return (
    <div className="fg-card" style={{ fontSize: 12.5 }}>
      <div className="fg-row" style={{ gap: 18, flexWrap: "wrap" }}>
        {C.map((c) => {
          const above = rows.filter((r) => r.tests[c.id]?.p < bonf).length;
          let n = 0, s = 0; for (const r of rows) { n += r.tests[c.id]?.n ?? 0; s += r.tests[c.id]?.sig ?? 0; }
          return (
            <button key={c.id} className={`fg-claim${test === c.id ? " on" : ""}`} onClick={() => setTest(c.id)} title={`${c.description ?? ""}\n\nA region counts if its number of units with p < ${alpha} is above chance (one-sided binomial test against ${alpha}, Bonferroni-corrected over the ${rows.length} ${level === "cosmos" ? "divisions" : "regions"}).`}>
              <span className="t" style={{ color: testColor(c.id) }}>{c.label}</span>
              <span className="v"><b>{above}</b> of {rows.length} {level === "cosmos" ? "divisions" : "regions"}</span>
              <span className="bar"><span style={{ width: `${rows.length ? (100 * above) / rows.length : 0}%`, background: testColor(c.id) }} /></span>
              <span className="fg-dim">{pctTxt(n ? s / n : 0)} of units (chance {pctTxt(alpha)})</span>
            </button>
          );
        })}
      </div>
      <div className="fg-dim" style={{ marginTop: 6, fontSize: 11.5, lineHeight: 1.45 }}>
        Simple two-group Mann–Whitney tests per unit in the Brain-Wide Map's windows (stimulus 0–100 ms, choice −100–0 ms before movement, feedback 0–200 ms, block −400 to −100 ms before the stimulus). Unlike the paper, they don't control for correlated conditions (most trials are correct, so the stimulus side and the choice go together) or slow drifts (which can look like block selectivity), so these counts are an upper bound on what the paper's tests would find.
      </div>
    </div>
  );
}

function RegionTable({ rows, C, test, alpha, bonf, sort, setSort, selected, onSelect, atlas, level }: {
  rows: RegionRow[]; C: StudyIndex["meta"]["contrasts"]; test: string; alpha: number; bonf: number; sort: string; setSort: (s: string) => void;
  selected: string | null; onSelect: (r: string) => void; atlas: AllenAtlas; level: Level;
}) {
  const max = Math.max(0.2, ...rows.flatMap((r) => C.map((c) => r.tests[c.id]?.frac ?? 0)));
  const th = (key: string, label: React.ReactNode, title: string, style?: React.CSSProperties) =>
    <th title={title} onClick={() => setSort(key)} style={{ cursor: "pointer", ...style }} className={sort === key ? "sorted" : ""}>{label}{sort === key ? " ▾" : ""}</th>;
  return (
    <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
      <table className="fg-study-table">
        <thead><tr>
          {th("region", level === "cosmos" ? "division" : "region", "Sort by name")}
          {level === "beryl" && <th title="The coarse division it belongs to">in</th>}
          {th("sessions", "sess.", "Sessions with units here (sort)", { textAlign: "right" })}
          {th("units", "units", "Units that pass IBL quality control (sort)", { textAlign: "right" })}
          {C.map((c) => th(c.id, <span style={{ color: testColor(c.id), fontWeight: test === c.id ? 700 : 500 }}>{c.label}</span>, `Fraction of units with p < ${alpha} (sort). The tick marks chance (${alpha}); a filled bar is above chance (binomial test, Bonferroni-corrected).`))}
        </tr></thead>
        <tbody>
          {rows.map((r) => {
            const st = atlas.get(r.region);
            return (
              <tr key={r.region} className={selected === r.region ? "on" : ""} onClick={() => onSelect(r.region)}>
                <td title={st?.name ?? r.region}><span className="sw" style={{ background: st?.color ?? "#6b7480" }} />{r.region}</td>
                {level === "beryl" && <td className="fg-dim">{cosmosOf(atlas, r.region)}</td>}
                <td className="num">{r.sessions}</td>
                <td className="num">{r.units}</td>
                {C.map((c) => {
                  const t = r.tests[c.id], above = t.p < bonf;
                  return (
                    <td key={c.id} className="bar" title={`${c.label}: ${t.sig} of ${t.n} units with p < ${alpha} (${pctTxt(t.frac)}); binomial p = ${pTxt(t.p)}${above ? " (above chance)" : ""}; ${pctTxt(t.up)} of them prefer ${c.a}`}>
                      <span className="track"><span className="fill" style={{ width: `${(100 * t.frac) / max}%`, background: above ? testColor(c.id) : "transparent", borderColor: testColor(c.id) }} /><span className="chance" style={{ left: `${(100 * alpha) / max}%` }} /></span>
                      <span className="v">{pctTxt(t.frac)}</span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const GREY: [number, number, number] = [0.3, 0.33, 0.38];
function StudyBrain({ I, atlas, test, alpha, rows, minUnits, regionOfUnit, focusUnit, onRegion, onSession }: {
  I: StudyIndex; atlas: AllenAtlas; test: string; alpha: number; rows: RegionRow[]; minUnits: number; regionOfUnit: string[];
  /** the units to bring forward (the others are dimmed), or null for all */
  focusUnit: ((i: number) => boolean) | null; onRegion: (r: string) => void; onSession: (si: number) => void;
}) {
  const [mode, setMode] = useState<"unit" | "region">("unit");
  const layer = useMemo(() => new AtlasMapLayer(atlas, new THREE.Vector3(0, 0, 0), 10), [atlas]);
  const views = useMemo<CameraView[]>(() => {
    const c = layer.center();
    return [{ label: "Brain", pos: c.clone().add(new THREE.Vector3(9, 6, 9)), target: c }, { label: "From above", pos: c.clone().add(new THREE.Vector3(0, 15, 0.01)), target: c }, { label: "From the side", pos: c.clone().add(new THREE.Vector3(14, 0, 0)), target: c }];
  }, [layer]);
  const M = I.meta, C = I.cols, n = I.nUnits;
  useEffect(() => {
    const ras = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) { ras[3 * i] = C.x[i]; ras[3 * i + 1] = C.y[i]; ras[3 * i + 2] = C.z[i]; }
    layer.setPoints(ras, new Float32Array(3 * n));
  }, [layer, I]);
  // colours: each unit by its test (AUC, if selective), or by its region's fraction of selective units
  useEffect(() => {
    const col = new Float32Array(3 * n), p = C[`p_${test}`], a = C[`auc_${test}`];
    const frac = new Map(rows.filter((r) => r.units >= minUnits).map((r) => [r.region, r.tests[test]?.frac ?? 0]));
    const fmax = Math.max(0.05, ...frac.values());
    for (let i = 0; i < n; i++) {
      const reg = regionOfUnit[C.beryl[i]];
      let rgb: [number, number, number] = GREY;
      if (mode === "unit") { if (p[i] < alpha) { const d = divergingRgb(Math.max(-1, Math.min(1, (a[i] - 0.5) / 0.25))); rgb = [d[0] / 255, d[1] / 255, d[2] / 255]; } }
      else { const f = frac.get(reg); if (f != null) { const s = sequentialRgb(Math.min(1, f / fmax)); rgb = [s[0] / 255, s[1] / 255, s[2] / 255]; } }
      const dim = focusUnit && !focusUnit(i) ? 0.3 : 1;
      col[3 * i] = rgb[0] * dim; col[3 * i + 1] = rgb[1] * dim; col[3 * i + 2] = rgb[2] * dim;
    }
    layer.setColors(col);
  }, [layer, I, test, alpha, mode, rows, minUnits, regionOfUnit, focusUnit]);
  useEffect(() => {
    layer.pointTip = (i): TipContent => {
      const u = I.unit(i), st = atlas.get(u.beryl), s = u.session;
      return {
        title: `sub-${s.subject} · unit ${u.row}`, color: st?.color,
        rows: [
          ["region", `${st?.name ?? u.beryl} (${u.beryl})`],
          ["session", `${s.date ?? ""} · ${s.lab ?? ""} · ${s.nTrials} trials`],
          ["rate", `${u.rate.toFixed(1)} Hz (baseline ${u.base.toFixed(1)} Hz)`],
          ...M.contrasts.map((c): [string, string] => [c.label.toLowerCase(), `AUC ${u.auc[c.id].toFixed(2)} · p ${pTxt(u.p[c.id])}${u.p[c.id] < alpha ? " ✓" : ""}`]),
        ],
        note: "AUC > 0.5: more spikes for the first group of the test (right stimulus, right choice, correct, p(left) = 0.2 blocks).",
        actions: [
          { label: "Open in its session", run: () => window.open(sessionUrl(s.id, { unit: u.row, test, tab: "unit" }), "_blank") },
          { label: `Show ${regionOfUnit[C.beryl[i]]}`, run: () => onRegion(regionOfUnit[C.beryl[i]]) },
          { label: "Show its session", run: () => onSession(C.session[i]) },
        ],
      };
    };
  }, [layer, I, atlas, test, alpha, regionOfUnit, onRegion, onSession]);
  return (
    <div style={{ position: "relative", height: "100%" }}>
      <Scene3D views={views} lights><StageLayer layer={layer} /></Scene3D>
      <div className="fg-card" style={{ position: "absolute", left: 8, top: 8, fontSize: 11.5, padding: "6px 8px" }}>
        <div className="fg-row" style={{ gap: 4 }}>
          <button className={`fg-chip${mode === "unit" ? " on" : ""}`} onClick={() => setMode("unit")} title="Each selective unit by its ROC area; the others grey">units</button>
          <button className={`fg-chip${mode === "region" ? " on" : ""}`} onClick={() => setMode("region")} title="Each unit by its region's fraction of selective units">regions</button>
        </div>
        {mode === "unit"
          ? <div style={{ marginTop: 4 }}><Ramp f={(x) => rgbCss(divergingRgb(2 * x - 1))} /><div className="fg-row fg-dim" style={{ justifyContent: "space-between", width: 140 }}><span>AUC 0.25</span><span>0.5</span><span>0.75</span></div><div className="fg-dim">grey: p ≥ {alpha}</div></div>
          : <div style={{ marginTop: 4 }}><Ramp f={(x) => rgbCss(sequentialRgb(x))} /><div className="fg-row fg-dim" style={{ justifyContent: "space-between", width: 140 }}><span>0</span><span>fraction selective</span><span>max</span></div><div className="fg-dim">grey: fewer than {minUnits} units</div></div>}
        <div className="fg-dim" style={{ marginTop: 2 }}>hover a unit · drag to turn</div>
      </div>
    </div>
  );
}
const Ramp = ({ f }: { f: (x: number) => string }) => <div style={{ width: 140, height: 8, borderRadius: 4, background: `linear-gradient(to right, ${Array.from({ length: 9 }, (_, i) => f(i / 8)).join(",")})` }} />;

/** "#rrggbb" or "rgb(r,g,b)" with an alpha */
function withAlpha(c: string, a: number) {
  if (c.startsWith("#") && c.length === 7) { const n = parseInt(c.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
  const m = c.match(/^rgb\((.*)\)$/); return m ? `rgba(${m[1]},${a})` : c;
}

function RegionDetail({ I, row, atlas, test, alpha, bonf, level, source, onSession }: {
  I: StudyIndex; row: RegionRow; atlas: AllenAtlas; test: string; alpha: number; bonf: number; level: Level; source: "cache" | "local"; onSession: (si: number) => void;
}) {
  const M = I.meta, C = I.cols, st = atlas.get(row.region);
  const splits = useMemo(() => { const seen = new Map<string, { id: string; label: string; align: string }>(); for (const c of M.conditions) if (!seen.has(c.split)) seen.set(c.split, { id: c.split, label: c.splitLabel, align: c.align }); return [...seen.values()]; }, [M]);
  const defaultSplit = (t: string) => ({ stim: "stim-side", choice: "move-choice", feedback: "fb-outcome", block: "block" } as Record<string, string>)[t] ?? splits[0]?.id;
  const [split, setSplit] = useState(defaultSplit(test));
  useEffect(() => { setSplit(defaultSplit(test)); }, [test]);
  const S = splits.find((s) => s.id === split) ?? splits[0], A = M.alignments.find((a) => a.id === S?.align);
  const conds = M.conditions.filter((c) => c.split === S?.id);
  const pooled = useMemo(() => conds.map((c) => { const t = I.trace(row.members, c.key); return t ? { label: c.label, color: c.color, mean: t.mean, sem: t.sem } : null; }).filter((x): x is NonNullable<typeof x> => !!x), [I, row, S]);
  const members = useMemo(() => new Set(row.members.map((m) => M.strings.beryl.indexOf(m))), [row, M]);
  // per session, this region's units only
  const [minU, setMinU] = useState(5);
  const perSession = useMemo(() => I.sessionRows({ alpha, keep: (i) => members.has(C.beryl[i]) }), [I, alpha, members]);
  const strip = useMemo(() => M.contrasts.map((c) => ({
    label: c.label, color: testColor(c.id),
    points: perSession.filter((r) => r.units >= minU).map((r) => { const t = r.tests[c.id]; return { id: r.index, x: t.frac, lo: t.lo, hi: t.hi, title: `sub-${r.session.subject} ${r.session.date ?? ""}: ${t.sig} of ${t.n} units here (${pctTxt(t.frac)}, 95% interval ${pctTxt(t.lo)}–${pctTxt(t.hi)})` }; }),
  })), [perSession, minU, M]);
  const top = useMemo(() => {
    const p = C[`p_${test}`], a = C[`auc_${test}`], units: number[] = [];
    for (let i = 0; i < I.nUnits; i++) if (members.has(C.beryl[i])) units.push(i);
    return units.sort((x, y) => p[x] - p[y] || Math.abs(a[y] - 0.5) - Math.abs(a[x] - 0.5)).slice(0, 20);
  }, [I, members, test]);
  const [sessSort, setSessSort] = useState<"units" | "frac">("units");
  const sessions = useMemo(() => [...perSession].sort((x, y) => sessSort === "units" ? y.units - x.units : y.tests[test].frac - x.tests[test].frac), [perSession, sessSort, test]);

  // the PSTH of each session (from its summary, fetched on request)
  const [showSessions, setShowSessions] = useState(false);
  const [loaded, setLoaded] = useState<{ si: number; summary: ReturnType<typeof parseSummary> }[]>([]);
  const [loading, setLoading] = useState<{ done: number; total: number; bytes: number; missing: number } | null>(null);
  useEffect(() => { setLoaded([]); setLoading(null); }, [row]);
  useEffect(() => {
    if (!showSessions) return;
    let live = true;
    const list = perSession.map((r) => r.index), out: typeof loaded = [];
    let done = 0, bytes = 0, missing = 0, next = 0;
    setLoading({ done, total: list.length, bytes, missing });
    const worker = async () => {
      while (live && next < list.length) {
        const si = list[next++], x = M.sessions[si];
        const r = await fetchSummary(x, source).catch(() => null);
        if (r) { out.push({ si, summary: parseSummary(r.files) }); bytes += r.bytes; } else missing++;
        done++; if (live) setLoading({ done, total: list.length, bytes, missing });
      }
    };
    Promise.all([worker(), worker(), worker(), worker()]).then(() => { if (live) { setLoaded(out); } });
    return () => { live = false; };
  }, [showSessions, row, perSession, source]);
  const sessionTraces = useMemo(() => !showSessions ? [] : loaded.flatMap(({ si, summary }) => conds.map((c) => {
    const t = summaryTrace(summary.summary, summary.sums, row.members, c.key); return t ? { label: `sub-${M.sessions[si].subject} ${c.label}`, color: withAlpha(c.color, 0.28), mean: t.mean } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x)), [showSessions, loaded, S, row]);
  const c = M.contrasts.find((x) => x.id === test);
  return (
    <div style={{ height: "100%", overflow: "auto", padding: "6px 10px", fontSize: 12.5 }}>
      <div className="fg-row" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="sw" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: st?.color ?? "#6b7480" }} />
        <b>{level === "cosmos" ? row.region : st?.name ?? row.region}</b>
        <span className="fg-dim">{level === "beryl" ? `${row.region} · in ${cosmosOf(atlas, row.region)}` : `${row.members.length} regions`} · {row.units} units in {row.sessions} sessions</span>
      </div>
      <table className="fg-study-mini" style={{ marginTop: 6 }}>
        <tbody>{M.contrasts.map((x) => { const t = row.tests[x.id]; return (
          <tr key={x.id} style={{ fontWeight: x.id === test ? 600 : 400 }}>
            <td style={{ color: testColor(x.id) }}>{x.label}</td>
            <td className="num">{t.sig} / {t.n}</td><td className="num">{pctTxt(t.frac)}</td>
            <td className="fg-dim">binomial p {pTxt(t.p)}{t.p < bonf ? " · above chance" : ""}</td>
            <td className="fg-dim">{t.sig ? `${pctTxt(t.up)} prefer ${x.a}` : ""}</td>
          </tr>); })}</tbody>
      </table>

      <div className="fg-row" style={{ gap: 8, marginTop: 10 }}>
        <b style={{ fontSize: 12 }}>Across sessions</b>
        <span className="fg-dim">each dot a session's fraction of its units here with p &lt; {alpha}; click one for the session</span>
        <span style={{ flex: 1 }} />
        <label className="fg-dim" title="Sessions with fewer units in this region are left out: their fractions are too noisy">≥ <select value={minU} onChange={(e) => setMinU(Number(e.target.value))}>{[1, 3, 5, 10, 20].map((a) => <option key={a}>{a}</option>)}</select> units</label>
      </div>
      <DotStrip rows={strip} range={[0, Math.min(1, Math.max(0.2, ...strip.flatMap((r) => r.points.map((p) => p.hi ?? p.x))))]} marks={[{ x: alpha, label: "chance" }]} fmt={(x) => `${Math.round(x * 100)}%`} onPick={(id) => onSession(Number(id))} rowHeight={24} empty={`no session has ≥ ${minU} units here`} />

      <div className="fg-row" style={{ gap: 6, marginTop: 10 }}>
        <b style={{ fontSize: 12 }}>PSTH</b>
        <select value={S?.id} onChange={(e) => setSplit(e.target.value)}>{splits.map((s) => <option key={s.id} value={s.id}>{M.alignments.find((a) => a.id === s.align)?.label}: {s.label}</option>)}</select>
        <label title={`Draw each session's mean as a faint line under the pooled one (reads the ${perSession.length} sessions' summaries, ≈ 150 kB each${source === "local" ? ", here from this browser" : ""})`}>
          <input type="checkbox" checked={showSessions} onChange={(e) => setShowSessions(e.target.checked)} /> each session
        </label>
        {showSessions && loading && loading.done < loading.total && <span className="fg-dim">reading summaries {loading.done} of {loading.total}{loading.bytes ? ` · ${fmtBytes(loading.bytes)}` : ""}</span>}
        {showSessions && loading && loading.done === loading.total && loading.missing > 0 && <span className="fg-dim">{loading.missing} summar{loading.missing === 1 ? "y" : "ies"} not available</span>}
      </div>
      {A && pooled.length ? <div style={{ marginTop: 8 }}>
          <PsthLines traces={[...sessionTraces, ...pooled]} t0={A.window[0]} binS={M.binS} unit="z" height={showSessions ? 190 : 150} legend={!showSessions} bands={!showSessions && pooled.length <= 4}
            title={showSessions ? `bold: all ${row.units} units · faint: each session` : `mean ± SEM over ${row.units} units`} />
          {showSessions && <div className="fg-row" style={{ gap: 10, flexWrap: "wrap", fontSize: 11 }}>{pooled.map((t) => <span key={t.label}><span className="sw" style={{ display: "inline-block", width: 10, height: 3, background: t.color, verticalAlign: "middle", marginRight: 4 }} />{t.label}</span>)}<span className="fg-dim">· {loaded.length} sessions · aligned to {A.label.toLowerCase()}</span></div>}
          {!showSessions && <div className="fg-dim" style={{ fontSize: 11 }}>aligned to {A.label.toLowerCase()}</div>}
        </div>
        : <div className="fg-dim">No trials in this condition.</div>}
      <div className="fg-dim" style={{ fontSize: 11 }}>z-score: each unit's rate minus its mean rate before the stimulus, divided by that rate's SD across trials + 1 Hz; then averaged over the region's units (of every session, or of one).</div>

      <div className="fg-row" style={{ gap: 8, marginTop: 10 }}>
        <b style={{ fontSize: 12 }}>Sessions</b> <span className="fg-dim">· units here and the {c?.label.toLowerCase()} test · click for the session, ↗ for its page</span>
        <span style={{ flex: 1 }} />
        <select value={sessSort} onChange={(e) => setSessSort(e.target.value as "units" | "frac")}><option value="units">most units first</option><option value="frac">most selective first</option></select>
      </div>
      <table className="fg-study-mini"><tbody>{sessions.map((r) => { const x = r.session, t = r.tests[test]; return (
        <tr key={r.index}>
          <td><a href="#" onClick={(e) => { e.preventDefault(); onSession(r.index); }}>sub-{x.subject}</a> <a href={sessionUrl(x.id, { test, tab: "selectivity" })} target="_blank" rel="noopener" title="Its page, coloured by this test">↗</a></td>
          <td className="fg-dim">{x.date} · {x.lab}</td>
          <td className="num">{r.units} units</td><td className="num">{t.sig} selective</td>
          <td className="num">{pctTxt(t.frac)}</td><td className="fg-dim">({pctTxt(t.lo)}–{pctTxt(t.hi)})</td>
        </tr>); })}</tbody></table>

      <div style={{ marginTop: 10 }}><b style={{ fontSize: 12 }}>Most selective units</b> <span className="fg-dim">· {c?.label}, lowest p first · opens the session with the unit's trial raster</span></div>
      <table className="fg-study-mini"><tbody>{top.map((i) => { const u = I.unit(i); return (
        <tr key={i}>
          <td><a href={sessionUrl(u.session.id, { unit: u.row, test, tab: "unit" })} target="_blank" rel="noopener">sub-{u.session.subject} · unit {u.row}</a></td>
          <td className="fg-dim">{u.beryl}</td>
          <td className="num">AUC {u.auc[test].toFixed(2)}</td><td className="num">p {pTxt(u.p[test])}</td><td className="num fg-dim">{u.rate.toFixed(1)} Hz</td>
        </tr>); })}</tbody></table>
    </div>
  );
}
