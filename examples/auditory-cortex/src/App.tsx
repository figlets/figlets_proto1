// DANDI:000986 in 3D: a head-fixed mouse running on a wheel while it hears tones from a speaker, its
// pupil following arousal, and its auditory-cortex units on the timeline. The tones sound from the
// speaker, transposed three octaves down (2–32 kHz becomes 250 Hz–4 kHz) so every one is audible.
import { useEffect, useMemo, useState } from "react";
import { useClock, useTime, useResource, fmtTime } from "@figlets/core";
import { Panel, SplitPane, StageWithOverlays, LoadingList, ShowMore, SettingsButton, InfoButton, useDomTips, createElements, useElement } from "@figlets/layout";
import { Timeline, Transport, intervalsLane, chunkedSeriesLane, nearest, secondsPerPixel, type Lane } from "@figlets/timeline";
import { Scene3D, ViewButtons, view, type Stage } from "@figlets/scene3d";
import { AudioBus, SoundButton } from "@figlets/audio";
import { HeadFixedRig, type RigDriver } from "@figlets/apparatus";
import { UnitView, UnitsTable, UnitDetails, makeEphysLanes, useUnitView, type AlignEvents } from "@figlets/ephys";
import { assetLinks } from "@figlets/nwb";
import { UploadKeyLink } from "@figlets/derived-cache";
import { ToneSession, DANDISET, DEFAULT_SESSION, listSessions } from "./data";

const TRANSPOSE = 8;                       // tones are played 3 octaves lower
const WHEEL_R = 3.1;                       // the rig's wheel radius (cm): running speed → angular speed
const sessionId = new URL(location.href).searchParams.get("session") ?? DEFAULT_SESSION;
/** tone colour: low (2 kHz) blue → high (32 kHz) red, on a log scale */
const toneColor = (f: number) => `hsl(${220 - 220 * Math.max(0, Math.min(1, Math.log2(f / 2000) / 4))}, 75%, 60%)`;
const kHz = (f: number) => `${(f / 1000).toFixed(f < 10000 ? 1 : 0)} kHz`;

const VIEWS = [
  view([26, 12, 26], [0, -2, -2], "Mouse, wheel and speaker"),
  view([6, 1.5, -6.5], [0, -0.3, -0.8], "Face and eye"),
];
// one audio bus for the page; the rig plays its speaker on "task" and the wheel on "wheel"
const bus = new AudioBus();
bus.channel("task", "Tones (3 octaves down)");
bus.channel("wheel", "Running wheel");
// optional parts, off until the person switches them on (spikes: ~40 MB read the first time)
const elements = createElements({ running: true, pupil: true, spikes: false });

export function App() {
  useDomTips();
  const S = useMemo(() => new ToneSession(sessionId), []);
  const clock = useClock();
  (window as any).fg = { S, clock, bus };
  const [open, setOpen] = useState<"opening" | "ready" | string>("opening");
  useEffect(() => {
    S.open().then(async () => {
      clock.setRange(0, S.meta.duration);
      await S.tones.load();
      clock.seek(S.tones.length ? S.tones.start[0] - 2 : 0);
      setOpen("ready");
    }, (e) => setOpen(String(e?.message ?? e)));
  }, [S]);
  if (open !== "ready") return <div style={{ padding: 20 }}>{open === "opening" ? "Opening the session…" : `Could not open this session: ${open}`}</div>;
  return <Main S={S} />;
}

function Main({ S }: { S: ToneSession }) {
  const [stage, setStage] = useState<Stage | null>(null);
  const spikesOn = useElement(elements, "spikes"), runningOn = useElement(elements, "running"), pupilOn = useElement(elements, "pupil");
  useEffect(() => { if (spikesOn) S.ephys.units.load(); }, [spikesOn]);
  const view_ = useMemo(() => new UnitView(S.ephys.units, () => "#9aa7b8", () => S.h5, S.ephys.schema), [S]);
  useUnitView(view_);
  const spikes = useResource(S.ephys.spikes, false);
  const lanes = useMemo(() => makeLanes(S, view_, { spikes: spikesOn && spikes.ready, running: runningOn, pupil: pupilOn }), [S, view_, spikesOn, spikes.ready, runningOn, pupilOn]);
  const alignTo: AlignEvents[] = useMemo(() => [
    { id: "tone", label: "Tone onset (all)", times: () => (S.tones.ready ? S.tones.start : null), load: () => S.tones.load() },
    ...[2000, 4000, 8000, 16000, 32000].map((f) => ({ id: `tone${f}`, label: `Tone onset, ${kHz(f)}`, load: () => S.tones.load(),
      times: () => (S.tones.ready ? Float64Array.from(Array.from(S.tones.start).filter((_, i) => S.tones.cols.freq[i] === f)) : null) })),
  ], [S]);
  const loading = [S.tones, S.silence, ...(runningOn ? [S.running] : []), ...(pupilOn ? [S.pupil] : []), ...(spikesOn ? [S.ephys.units, S.ephys.spikes] : [])];

  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", padding: 8, gap: 8 }}>
      <Header S={S} />
      <div style={{ flex: 1, minHeight: 0 }}>
        <SplitPane direction="row" sizes={[0.62, 0.38]} storageKey="ac-main">
          <SplitPane direction="column" sizes={[0.64, 0.36]} storageKey="ac-left">
            <StageWithOverlays
              stage={<Scene3D audio={bus} views={VIEWS} onStage={setStage}><Rig S={S} running={runningOn} pupil={pupilOn} /></Scene3D>}
              topLeft={<div className="fg-card"><NowLine S={S} /><div style={{ marginTop: 6 }}><ViewButtons stage={stage} views={VIEWS} /></div></div>}
              topRight={<>
                <ShowMore elements={elements} items={[
                  { id: "running", label: "Running", size: "≈ 1 MB / 2 min", resources: [S.running], description: "Running speed: turns the wheel in the scene and plays its rolling sound, plus a timeline lane." },
                  { id: "pupil", label: "Pupil diameter", size: "≈ 1 MB / 2 min", resources: [S.pupil], description: "Pupil diameter (arousal): scales the pupil on the model's eye, plus a timeline lane." },
                  { id: "spikes", label: "Spikes", size: "≈ 40 MB", resources: [S.ephys.spikes], description: "Spike times of every sorted unit: a raster lane on the timeline and the Units panel. Sorted by time in your browser from the NWB file the first time, unless someone has shared them to the cache." },
                ]} />
                <LoadingList resources={loading} />
              </>}
            />
            <Panel title="Session" flush>
              <Transport><SoundButton bus={bus} channels={["task", "wheel"]} /></Transport>
              <Timeline lanes={lanes} span={20} />
            </Panel>
          </SplitPane>
          {spikesOn ? (
            <SplitPane direction="column" sizes={[0.45, 0.55]} storageKey="ac-right">
              <Panel title="Units" flush actions={<SettingsButton settings={view_.settings} />}><UnitsTable view={view_} ephys={S.ephys} /></Panel>
              <Panel title="Focused unit" flush><UnitDetails view={view_} ephys={S.ephys} alignTo={alignTo} /></Panel>
            </SplitPane>
          ) : (
            <Panel title="Units">
              <div className="fg-dim" style={{ padding: 12, lineHeight: 1.5 }}>
                Switch on <b>Spikes</b> (top right of the scene) to list the units of auditory cortex, see their tuning to each tone frequency and add their raster to the timeline.
                It reads about 40 MB from the NWB file the first time.
              </div>
            </Panel>
          )}
        </SplitPane>
      </div>
    </div>
  );
}

/** The rig without its screen, spout and cameras (no task here, and no video in this dataset). */
function Rig({ S, running, pupil }: { S: ToneSession; running: boolean; pupil: boolean }) {
  const M = S.meta, T = S.tones;
  const driver: RigDriver = {
    resources: [S.tones, S.running, S.pupil],
    prepare: (f) => {
      if (running) S.running.want(f.t - 2, f.t + 3 + (f.playing ? 30 * f.rate : 0));
      if (pupil) S.pupil.want(f.t - 2, f.t + 3 + (f.playing ? 30 * f.rate : 0));
    },
    busy: (t) => running && (S.running.state.status === "loading" || (S.running.ready && !S.running.has(t) && t >= S.running.t0 && t <= S.running.t1)),
    wheelVelocity: (t) => (running ? S.running.value(t) / WHEEL_R : 0),
    pupil: (t) => (pupil ? S.pupil.value(t) : NaN),
    events: (t0, t1, fx) => {
      if (!T.ready) return;
      for (let i = Math.max(0, T.last(t0)); i <= T.last(t1); i++) if (t0 < T.start[i] && T.start[i] <= t1) fx.cue(T.cols.freq[i] / TRANSPOSE, T.cols.dur[i]);
    },
    tips: {
      mouse: () => ({ title: `Mouse sub-${M.subject}`, rows: [["sex", M.sex || "?"], ["lab", M.lab]], note: "Head-fixed on a wheel it can run on, hearing tones passively (no task)." }),
      wheel: ({ frame: { t } }) => { const v = S.running.value(t); return { title: "Running wheel", rows: [["speed", v === v ? `${v.toFixed(1)} cm/s` : running ? "loading…" : "switch on Running"]], note: "Running speed from a rotary encoder on the wheel (pre-processed and smoothed by the authors)." }; },
      eye: ({ frame: { t } }) => { const p = S.pupil.value(t); return { title: "Pupil", rows: [["diameter", p === p ? `${(p * 100).toFixed(0)}% of its maximum` : pupil ? "loading…" : "switch on Pupil diameter"]], note: "Pupil diameter, normalized to its maximum over the session; the disc on the model scales with it." }; },
      speaker: ({ frame: { t } }) => {
        if (!T.ready) return { title: "Speaker" };
        const i = T.last(t);
        return { title: "Speaker", rows: i >= 0 ? [["last tone", `${kHz(T.cols.freq[i])} · ${T.cols.level[i]} dB · ${(T.cols.dur[i] * 1000).toFixed(0)} ms, ${(t - T.start[i]).toFixed(1)} s ago`]] : [],
          note: "Pure tones (2–32 kHz). You hear them three octaves lower, so 32 kHz is audible." };
      },
    },
  };
  return <HeadFixedRig driver={driver} hide={["screen", "spout", "leftCam", "rightCam"]} />;
}

/** What is happening now: a silent block, or the last tone. */
function NowLine({ S }: { S: ToneSession }) {
  const t = useTime(8), T = S.tones;
  let line: React.ReactNode = "";
  if (S.silence.ready && S.silence.at(t) >= 0) line = <><b>Silence</b> <span className="fg-dim">spontaneous block</span></>;
  else if (T.ready) {
    const i = T.last(t);
    line = i < 0 ? <span className="fg-dim">Tones start at {fmtTime(T.start[0], 1)}</span>
      : <><b>Tone {i + 1}/{T.length}</b> <b style={{ color: toneColor(T.cols.freq[i]) }}>{kHz(T.cols.freq[i])}</b> <span className="fg-dim">· {T.cols.level[i]} dB</span></>;
  }
  return <div style={{ fontSize: 12.5 }}>{line}</div>;
}

function Header({ S }: { S: ToneSession }) {
  const M = S.meta;
  const [links, setLinks] = useState<{ dandiset: string; neurosift: string } | null>(null);
  const [sessions, setSessions] = useState<{ id: string; label: string; detail?: string }[]>([]);
  useEffect(() => { assetLinks(DANDISET, S.mainAsset.asset_id).then(setLinks); listSessions().then(setSessions); }, [S]);
  useEffect(() => { document.title = `sub-${M.subject} · auditory cortex`; }, [M]);
  return (
    <div className="fg-card fg-row" style={{ flexWrap: "wrap", gap: 12 }}>
      <b>sub-{M.subject}</b>
      <span className="fg-dim">{[M.lab, M.institution, M.start.slice(0, 10), `${Math.round(M.duration / 60)} min`].filter(Boolean).join(" · ")}</span>
      <span style={{ flex: 1 }} />
      <select value={sessionId} onChange={(e) => { location.search = `?session=${e.target.value}`; }} title="Choose another session">
        {(sessions.length ? sessions : [{ id: sessionId, label: sessionId }]).map((s) => <option key={s.id} value={s.id}>{s.label} {s.detail ?? ""}</option>)}
      </select>
      <InfoButton title="About this experiment" info={() => ({
        title: "About this experiment",
        note: `A mouse is head-fixed above a wheel it can run on. While neurons in its auditory cortex are recorded with a Neuropixels 1.0 probe, it hears brief pure tones (25 ms; 2, 4, 8, 16 or 32 kHz; 60 dB) from a speaker, passively: no task, no reward${S.tones.ready ? ` (${S.tones.length.toLocaleString()} tones in this session)` : ""}. Blocks of tones alternate with blocks of silence (about 5 minutes each). Arousal is tracked through pupil diameter, locomotion through running speed.`,
        rows: [
          ["speaker", "each tone plays from it, three octaves down; sound is off until you turn it on"],
          ["wheel / eye", "turn with running speed; the pupil scales with pupil diameter"],
          ["units", "spike times only (no probe geometry in the files), so no brain or probe view"],
        ],
      })} />
      {links && <a href={links.dandiset} target="_blank" rel="noopener">DANDI</a>}
      {links && <a href={links.neurosift} target="_blank" rel="noopener">Neurosift</a>}
      <span style={{ fontSize: 11 }}><UploadKeyLink onSaved={() => S.ephys.retryDerived()} /></span>
    </div>
  );
}

/** Silent blocks, tones coloured by frequency, running, pupil, and the raster once spikes are on. */
function makeLanes(S: ToneSession, view: UnitView, on: { spikes: boolean; running: boolean; pupil: boolean }): Lane[] {
  const T = S.tones;
  const lanes: Lane[] = [
    intervalsLane("silence", "Silent blocks", S.silence, { height: 10, overviewHeight: 10, color: () => "#5a4b96", name: () => "spontaneous", order: 0,
      description: "Blocks without tones (spontaneous activity), between the blocks of tone presentations." }),
    { ...intervalsLane("tones", "Tones", T, { height: 16, overviewHeight: 12, color: (i) => toneColor(T.cols.freq[i]), order: 10,
        description: "Each tone presentation, coloured by frequency (blue 2 kHz → red 32 kHz)." }),
      tooltip: (t, v) => {
        const i = nearest(T.start, t, Math.max(4 * secondsPerPixel(v), 0.05)); if (i < 0) return null;
        return { title: `Tone ${i + 1} of ${T.length}`, color: toneColor(T.cols.freq[i]), rows: [["frequency", kHz(T.cols.freq[i])], ["level", `${T.cols.level[i]} dB`], ["duration", `${(T.cols.dur[i] * 1000).toFixed(0)} ms`], ["at", fmtTime(T.start[i], 2)]] };
      } },
  ];
  if (on.running) lanes.push(chunkedSeriesLane("running", "Running", S.running, { color: "#9cc2ff", height: 40, overviewHeight: 14, minSpan: 5, keepResident: true, order: 20,
    description: "Running speed on the wheel (cm/s). Turns the wheel in the scene. Streams around the playhead." }));
  if (on.pupil) lanes.push(chunkedSeriesLane("pupil", "Pupil", S.pupil, { color: "#7fd8ff", height: 30, overviewHeight: 12, minSpan: 0.2, keepResident: true, order: 30,
    description: "Pupil diameter, normalized to its maximum. Scales the pupil on the model's eye." }));
  for (const r of [T, S.silence]) r.load();
  if (on.spikes) { const ls = makeEphysLanes(S.ephys, view); ls.forEach((l) => (l.order = 15)); lanes.push(...ls); }
  return lanes;
}
