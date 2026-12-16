// The trial analysis of a DANDI:000986 session: every unit's response to the tones, split by frequency
// and by the mouse's state just before each tone (pupil-linked arousal in thirds, running or still),
// with per-unit tests for the questions of the paper behind the dataset (Papadopoulos et al. 2024:
// tone discriminability in auditory cortex peaks at intermediate arousal). The mechanics (computing,
// caching, the panel, the study) are in @figlets/ephys and @figlets/study.
import type { TrialDesign, TrialGroup } from "@figlets/ephys";
import type { ToneSession, ToneStates } from "./data";

/** bump whenever toneDesign() changes what it computes (the study's summaries are keyed by it) */
export const TONE_DESIGN_VERSION = 1;
export const FREQS = [2000, 4000, 8000, 16000, 32000];
/** tone colour: low (2 kHz) blue → high (32 kHz) red, on a log scale */
export const toneColor = (f: number) => `hsl(${220 - 220 * Math.max(0, Math.min(1, Math.log2(f / 2000) / 4))}, 75%, 60%)`;
export const kHz = (f: number) => `${(f / 1000).toFixed(f < 10000 ? 1 : 0)} kHz`;
/** running: at least this fast (cm/s) on average in the half second before the tone; still: at most STILL */
export const RUNNING = 2, STILL = 0.5;
export const AROUSAL_COLORS = { low: "#6c8cff", mid: "#b8c2d4", high: "#ffb44c" };

export function toneDesign(S: ToneSession, st: ToneStates): TrialDesign {
  const T = S.tones, c = T.cols, n = T.length, all = Array.from({ length: n }, (_, k) => k);
  const grp = (id: string, label: string, color: string, trials: number[]): TrialGroup => ({ id, label, color, trials });
  const where = (f: (k: number) => boolean) => all.filter(f);
  const freqs = FREQS.filter((f) => all.some((k) => c.freq[k] === f));
  const freqG = freqs.map((f) => grp(`f${f}`, kHz(f), toneColor(f), where((k) => c.freq[k] === f)));
  // pupil in thirds, by this session's own distribution of the pupil before each tone
  const pv = all.map((k) => st.pupil[k]).filter((x) => x === x).sort((a, b) => a - b);
  const q = (f: number) => pv[Math.min(pv.length - 1, Math.floor(f * pv.length))] ?? NaN;
  const [q1, q2] = [q(1 / 3), q(2 / 3)], p = (k: number) => st.pupil[k];
  const pupilG = [
    grp("low", "low arousal", AROUSAL_COLORS.low, where((k) => p(k) < q1)),
    grp("mid", "middle arousal", AROUSAL_COLORS.mid, where((k) => p(k) >= q1 && p(k) < q2)),
    grp("high", "high arousal", AROUSAL_COLORS.high, where((k) => p(k) >= q2)),
  ];
  const runG = [grp("running", "running", "#5fd08a", where((k) => st.speed[k] >= RUNNING)), grp("still", "still", "#9aa7b8", where((k) => st.speed[k] <= STILL))];
  const across = (within?: TrialGroup) => ({ kind: "across" as const, window: "resp", groups: freqG, within });
  return {
    id: "tones", nTrials: n, binS: 0.005, bounds: { start: T.start, stop: T.stop },
    alignments: [{ id: "tone", label: "Tone onset", times: T.start, window: [-0.2, 0.4] }],
    splits: [
      { id: "all", label: "All tones", align: "tone", groups: [grp("all", "all tones", "#c9d4e0", all)] },
      { id: "freq", label: "Frequency", align: "tone", groups: freqG, description: "Each tone frequency (60 dB, 25 ms)" },
      { id: "pupil", label: "Arousal (pupil)", align: "tone", groups: pupilG, description: "Pupil diameter in the half second before the tone, in thirds of this session's values: a measure of arousal" },
      { id: "running", label: "Running", align: "tone", groups: runG, description: `Running speed in the half second before the tone: running ≥ ${RUNNING} cm/s, still ≤ ${STILL} cm/s (tones in between are left out)` },
    ],
    windows: [
      { id: "pre", label: "before the tone", align: "tone", range: [-0.2, 0] },
      { id: "resp", label: "after the tone", align: "tone", range: [0, 0.05] },
    ],
    baseline: "pre",
    contrasts: [
      { id: "evoked", label: "Tone-evoked", kind: "baseline", window: "resp", baseline: "pre", description: "Is the unit driven by tones at all: each tone's rate 0–50 ms after it against the 200 ms before it." },
      { id: "tuning", label: "Frequency tuning", ...across(), description: "Does the unit respond differently to the five frequencies (0–50 ms after the tone)? The effect, ε², is how much of the variation the frequency explains." },
      { id: "tuning-low", label: "Tuning, low arousal", ...across(pupilG[0]), description: "Frequency tuning on the tones heard at low arousal only (the lowest third of the pupil)." },
      { id: "tuning-mid", label: "Tuning, middle arousal", ...across(pupilG[1]), description: "Frequency tuning on the tones heard at middle arousal only. The paper finds tones best told apart here (an inverted U); it measures that with population decoding, not per-unit tests." },
      { id: "tuning-high", label: "Tuning, high arousal", ...across(pupilG[2]), description: "Frequency tuning on the tones heard at high arousal only (the highest third of the pupil)." },
      { id: "arousal", label: "Arousal: response", window: "resp", a: pupilG[2], b: pupilG[0], description: "High against low arousal, on the response to the tone. Running dilates the pupil, so part of this can be locomotion." },
      { id: "arousal-spont", label: "Arousal: spontaneous", window: "pre", a: pupilG[2], b: pupilG[0], description: "High against low arousal, on the firing in the 200 ms before the tone." },
      { id: "running", label: "Running: response", window: "resp", a: runG[0], b: runG[1], description: "Running against still, on the response to the tone. Running and arousal go together, so the two aren't separated here." },
      { id: "running-spont", label: "Running: spontaneous", window: "pre", a: runG[0], b: runG[1], description: "Running against still, on the firing in the 200 ms before the tone." },
    ],
  };
}
