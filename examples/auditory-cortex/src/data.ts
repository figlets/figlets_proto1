// What a session of DANDI:000986 contains, and where (McCormick lab, University of Oregon): mouse
// auditory cortex recorded while the mouse hears pure tones passively, between blocks of silence,
// running on a wheel, with pupil tracking. Units are spike times only (no probe metadata).
import { NwbSession, listSessions as listNwbSessions, nwbIntervals, nwbChunkedSeries, endOfIntervals, f64 } from "@figlets/nwb";
import { EphysData, type EphysSchema } from "@figlets/ephys";

export const DANDISET = "000986";
export const DEFAULT_SESSION = "LA11_ses-2";
const B = "processing/behavior";

const EPHYS: EphysSchema = {
  key: "a1",
  columns: {},
  sets: { main: { transform: "spikes-by-time", text: "all units" } },
  // ~5 M spikes: small enough to compute in the browser when the shared cache doesn't have them
  computeWithoutKey: true,
  defaults: { sortBy: "rate", colorBy: "unit" },
  text: {
    mainUnits: "units",
    lane: "Spiking of every sorted unit in auditory cortex. Rows are the shown units (chosen in the Units panel), ordered and coloured as set in the spike settings. Overview: firing rate over the whole session. Detail: a raster or a rate heatmap. Shift-click a row to open that unit in the Units panel.",
  },
};

export class ToneSession extends NwbSession {
  readonly ephys: EphysData;
  constructor(sessionId: string) {
    super(sessionId, {
      dandiset: DANDISET,
      glob: (id) => `*sub-${id}_behavior.nwb`,
      assets: { main: (p) => p.endsWith(".nwb") },
      duration: async (s) => Math.max(await endOfIntervals(s.h5, "intervals/trials") ?? 0, await endOfIntervals(s.h5, "intervals/spontaneous_blocks") ?? 0),
    });
    this.ephys = new EphysData(this, EPHYS);
  }
  private h = () => this.h5;

  /** the tones (one row per presentation) */
  tones = nwbIntervals<{ freq: Float64Array; level: Float64Array; dur: Float64Array }>("tones", "Tones", this.h, "intervals/trials", {
    columns: ["stim_frequency", "stim_amplitude", "stim_duration"], priority: 0,
    map: (r) => ({ freq: f64(r.stim_frequency), level: f64(r.stim_amplitude), dur: f64(r.stim_duration) }),
  });
  /** blocks of silence between the tone blocks */
  silence = nwbIntervals("silence", "Spontaneous blocks", this.h, "intervals/spontaneous_blocks", { priority: 0 });
  /** running speed (cm/s) and pupil diameter (max-normalized): ~1 kHz with uniform timestamps, streamed in 2-minute chunks */
  running = nwbChunkedSeries("running", "Running speed", this.h, `${B}/running_speed`, { chunk: 120_000 });
  pupil = nwbChunkedSeries("pupil", "Pupil diameter", this.h, `${B}/PupilTracking/pupil_diameter`, { chunk: 120_000 });

  get resources() { return [this.tones, this.silence, this.running, this.pupil, ...this.ephys.resources]; }
}

export const listSessions = () => listNwbSessions(DANDISET, "*_behavior.nwb", (path) => {
  const m = path.match(/^sub-([^/]+)\/sub-[^_]+_ses-([^_]+)_behavior\.nwb$/);
  return m ? { id: `${m[1]}_ses-${m[2]}`, label: `sub-${m[1]}`, detail: `session ${m[2]}` } : null;
});
