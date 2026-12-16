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
import { PsthLines } from "@figlets/plots";
import { AllenAtlas, AtlasMapLayer, type StudyIndex, type RegionRow } from "@figlets/ephys";
import { DANDISET } from "./data";
import "./study.css";
import { loadCachedIndex, localIndex, cosmosOf, NOT_REGIONS, sessionUrl, type LoadedIndex } from "./study";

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

function Study({ L, atlas }: { L: LoadedIndex; atlas: AllenAtlas }) {
  const I = L.index, M = I.meta, C = M.contrasts;
  const [test, setTest] = useState(C[0]?.id ?? "");
  const [level, setLevel] = useState<Level>("beryl");
  const [alpha, setAlpha] = useState(0.01);
  const [minUnits, setMinUnits] = useState(20);
  const [region, setRegion] = useState<string | null>(null);
  const [sort, setSort] = useState<string>("units");
  const group = useMemo(() => (level === "cosmos" ? (b: string) => cosmosOf(atlas, b) : (b: string) => b), [level, atlas]);
  const berylIdx = I.cols.beryl, regionOfUnit = useMemo(() => M.strings.beryl.map((b) => group(b)), [M, group]);
  const inBrain = useMemo(() => M.strings.beryl.map((b) => !NOT_REGIONS.has(b)), [M]);
  const rows = useMemo(() => I.regionRows({ alpha, group, keep: (i) => inBrain[berylIdx[i]] }), [I, alpha, group, inBrain, berylIdx]);
  const tested = rows.filter((r) => r.units >= minUnits && !NOT_REGIONS.has(r.region));
  const bonf = 0.01 / Math.max(1, tested.length);
  const sorted = useMemo(() => [...tested].sort((a, b) => sort === "units" ? b.units - a.units : sort === "region" ? a.region.localeCompare(b.region) : sort === "sessions" ? b.sessions - a.sessions : (b.tests[sort]?.frac ?? 0) - (a.tests[sort]?.frac ?? 0)), [tested, sort]);
  const sel = region ? rows.find((r) => r.region === region) ?? null : null;
  useEffect(() => { setRegion(null); }, [level]);
  const listed = Number(M.extra?.sessionsListed ?? 0);
  const contrast = C.find((c) => c.id === test);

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
          <Panel title="Regions" flush actions={<span className="fg-dim" style={{ fontSize: 11 }}>{tested.length} with ≥ {minUnits} units</span>}>
            <div className="fg-units">
              <div className="fg-units-filters">
                <label title="Allen Beryl regions (fine) or the IBL's ten coarse divisions">
                  <select value={level} onChange={(e) => setLevel(e.target.value as Level)}><option value="beryl">Regions (Beryl)</option><option value="cosmos">Divisions (Cosmos)</option></select>
                </label>
                <label title="A unit counts as selective if its test's p is below this">p &lt; <select value={alpha} onChange={(e) => setAlpha(Number(e.target.value))}>{[0.05, 0.01, 0.001].map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
                <label title="Regions with fewer units are left out">≥ <select value={minUnits} onChange={(e) => setMinUnits(Number(e.target.value))}>{[5, 10, 20, 50, 100].map((a) => <option key={a}>{a}</option>)}</select> units</label>
              </div>
              <RegionTable rows={sorted} C={C} test={test} alpha={alpha} bonf={bonf} sort={sort} setSort={setSort} selected={region} onSelect={(r) => setRegion(r === region ? null : r)} atlas={atlas} level={level} />
            </div>
          </Panel>
          <SplitPane direction="column" sizes={[0.5, 0.5]} storageKey="ibl-study-right">
            <Panel title={<>Units in the brain <span className="fg-dim" style={{ fontWeight: 400 }}>· {contrast?.label}</span></>} flush>
              <StudyBrain I={I} atlas={atlas} test={test} alpha={alpha} rows={rows} minUnits={minUnits} regionOfUnit={regionOfUnit} selected={region} onRegion={setRegion} />
            </Panel>
            <Panel title={sel ? <>Region: {sel.region}</> : "Region"} flush>
              {sel ? <RegionDetail I={I} row={sel} atlas={atlas} test={test} alpha={alpha} bonf={bonf} level={level} />
                : <div className="fg-dim" style={{ padding: 12, lineHeight: 1.6 }}>Click a region in the table, or a unit in the brain, to see its pooled PSTHs, its sessions and its most selective units, each a link to its session's page.</div>}
            </Panel>
          </SplitPane>
        </SplitPane>
      </div>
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
function StudyBrain({ I, atlas, test, alpha, rows, minUnits, regionOfUnit, selected, onRegion }: {
  I: StudyIndex; atlas: AllenAtlas; test: string; alpha: number; rows: RegionRow[]; minUnits: number; regionOfUnit: string[]; selected: string | null; onRegion: (r: string) => void;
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
      const dim = selected && reg !== selected ? 0.35 : 1;
      col[3 * i] = rgb[0] * dim; col[3 * i + 1] = rgb[1] * dim; col[3 * i + 2] = rgb[2] * dim;
    }
    layer.setColors(col);
  }, [layer, I, test, alpha, mode, rows, minUnits, regionOfUnit, selected]);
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
        ],
      };
    };
  }, [layer, I, atlas, test, alpha, regionOfUnit, onRegion]);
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

function RegionDetail({ I, row, atlas, test, alpha, bonf, level }: { I: StudyIndex; row: RegionRow; atlas: AllenAtlas; test: string; alpha: number; bonf: number; level: Level }) {
  const M = I.meta, C = I.cols, st = atlas.get(row.region);
  const splits = useMemo(() => { const seen = new Map<string, { id: string; label: string; align: string }>(); for (const c of M.conditions) if (!seen.has(c.split)) seen.set(c.split, { id: c.split, label: c.splitLabel, align: c.align }); return [...seen.values()]; }, [M]);
  const defaultSplit = (t: string) => ({ stim: "stim-side", choice: "move-choice", feedback: "fb-outcome", block: "block" } as Record<string, string>)[t] ?? splits[0]?.id;
  const [split, setSplit] = useState(defaultSplit(test));
  useEffect(() => { setSplit(defaultSplit(test)); }, [test]);
  const S = splits.find((s) => s.id === split) ?? splits[0], A = M.alignments.find((a) => a.id === S?.align);
  const traces = useMemo(() => M.conditions.filter((c) => c.split === S?.id).map((c) => { const t = I.trace(row.members, c.key); return t ? { label: c.label, color: c.color, mean: t.mean, sem: t.sem } : null; }).filter((x): x is NonNullable<typeof x> => !!x), [I, row, S]);
  const members = useMemo(() => new Set(row.members.map((m) => M.strings.beryl.indexOf(m))), [row, M]);
  const { sessions, top } = useMemo(() => {
    const p = C[`p_${test}`], by = new Map<number, { units: number; sig: number }>(), units: number[] = [];
    for (let i = 0; i < I.nUnits; i++) {
      if (!members.has(C.beryl[i])) continue;
      const s = by.get(C.session[i]) ?? { units: 0, sig: 0 }; s.units++; if (p[i] < alpha) s.sig++; by.set(C.session[i], s);
      units.push(i);
    }
    units.sort((a, b) => p[a] - p[b] || Math.abs(C[`auc_${test}`][b] - 0.5) - Math.abs(C[`auc_${test}`][a] - 0.5));
    return { sessions: [...by].sort((a, b) => b[1].units - a[1].units), top: units.slice(0, 20) };
  }, [I, members, test, alpha]);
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
      <div className="fg-row" style={{ gap: 6, marginTop: 10 }}>
        <b style={{ fontSize: 12 }}>Pooled PSTH</b>
        <select value={S?.id} onChange={(e) => setSplit(e.target.value)}>{splits.map((s) => <option key={s.id} value={s.id}>{M.alignments.find((a) => a.id === s.align)?.label}: {s.label}</option>)}</select>
      </div>
      {A && traces.length ? <div style={{ marginTop: 8 }}><PsthLines traces={traces} t0={A.window[0]} binS={M.binS} unit="z" height={150} title={`mean ± SEM over ${row.units} units, aligned to ${A.label.toLowerCase()}`} /></div>
        : <div className="fg-dim">No trials in this condition.</div>}
      <div className="fg-dim" style={{ fontSize: 11 }}>z-score: each unit's rate minus its mean rate before the stimulus, divided by that rate's SD across trials + 1 Hz; then averaged over the region's units of every session.</div>

      <div style={{ marginTop: 10 }}><b style={{ fontSize: 12 }}>Most selective units</b> <span className="fg-dim">· {c?.label}, lowest p first · opens the session with the unit's trial raster</span></div>
      <table className="fg-study-mini"><tbody>{top.map((i) => { const u = I.unit(i); return (
        <tr key={i}>
          <td><a href={sessionUrl(u.session.id, { unit: u.row, test, tab: "unit" })} target="_blank" rel="noopener">sub-{u.session.subject} · unit {u.row}</a></td>
          <td className="fg-dim">{u.beryl}</td>
          <td className="num">AUC {u.auc[test].toFixed(2)}</td><td className="num">p {pTxt(u.p[test])}</td><td className="num fg-dim">{u.rate.toFixed(1)} Hz</td>
        </tr>); })}</tbody></table>

      <div style={{ marginTop: 10 }}><b style={{ fontSize: 12 }}>Sessions</b> <span className="fg-dim">· units here, and how many pass the {c?.label.toLowerCase()} test · opens the session coloured by it</span></div>
      <table className="fg-study-mini"><tbody>{sessions.map(([si, s]) => { const x = M.sessions[si]; return (
        <tr key={si}>
          <td><a href={sessionUrl(x.id, { test, tab: "selectivity" })} target="_blank" rel="noopener">sub-{x.subject}</a></td>
          <td className="fg-dim">{x.date} · {x.lab}</td>
          <td className="num">{s.units} units</td><td className="num">{s.sig} selective</td>
          <td className="num fg-dim">{x.nTrials} trials{x.pCorrect != null ? ` · ${Math.round(100 * Number(x.pCorrect))}% correct` : ""}</td>
        </tr>); })}</tbody></table>
    </div>
  );
}
