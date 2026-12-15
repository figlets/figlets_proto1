// Spike-train correlograms. Times in seconds, sorted ascending.

/**
 * Counts of (b − a) time differences in bins of `binS` over [−winS, +winS] (2·n+1 bins, centre bin
 * straddles zero). With `b` omitted it's the autocorrelogram (each spike's pairing with itself is
 * excluded). O(N · spikes per window).
 */
export function correlogram(a: ArrayLike<number>, b: ArrayLike<number> | null, binS: number, winS: number): Float64Array {
  const auto = !b, B = b ?? a, nb = Math.round(winS / binS), out = new Float64Array(2 * nb + 1);
  let j0 = 0;
  for (let i = 0; i < a.length; i++) {
    const t = a[i];
    while (j0 < B.length && B[j0] < t - winS) j0++;
    for (let j = j0; j < B.length; j++) {
      const d = B[j] - t;
      if (d > winS) break;
      if (auto && j === i) continue;
      const k = Math.round(d / binS) + nb;
      if (k >= 0 && k < out.length) out[k]++;
    }
  }
  return out;
}

/** Fraction of inter-spike intervals shorter than `refractoryS` (a simple contamination estimate). */
export function isiViolationFraction(t: ArrayLike<number>, refractoryS = 0.0015): number {
  if (t.length < 2) return 0;
  let n = 0; for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] < refractoryS) n++;
  return n / (t.length - 1);
}

/** Index of the first element >= x in a sorted array. */
const lb = (a: ArrayLike<number>, x: number) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; };

/**
 * Peri-event time histogram: the mean rate (Hz) of `spikes` around each of `events`, in `nBins` bins
 * over [−window, +window] s. Both arrays sorted ascending.
 */
export function psth(spikes: ArrayLike<number>, events: ArrayLike<number>, window: number, nBins = 50): { rate: Float64Array; binS: number } {
  const counts = new Float64Array(nBins), binS = (2 * window) / nBins;
  for (let k = 0; k < events.length; k++) {
    const e = events[k];
    for (let i = lb(spikes, e - window); i < spikes.length && spikes[i] < e + window; i++) counts[Math.min(nBins - 1, Math.floor((spikes[i] - e + window) / binS))]++;
  }
  const rate = counts.map((c) => (events.length ? c / events.length / binS : 0));
  return { rate, binS };
}

/** Spike times relative to each event, for a raster: rows[k] = spikes in [e−window, e+window] minus e. */
export function alignedRows(spikes: ArrayLike<number>, events: ArrayLike<number>, window: number): Float64Array[] {
  return Array.from(events, (e) => { const out: number[] = []; for (let i = lb(spikes, e - window); i < spikes.length && spikes[i] < e + window; i++) out.push(spikes[i] - e); return Float64Array.from(out); });
}

/** Counts in equal bins over [lo, hi] (values outside are dropped). */
export function histogram(values: ArrayLike<number>, nBins: number, lo: number, hi: number): Float64Array {
  const out = new Float64Array(nBins), w = (hi - lo) / nBins || 1;
  for (let i = 0; i < values.length; i++) { const v = values[i]; if (v >= lo && v <= hi) out[Math.min(nBins - 1, Math.floor((v - lo) / w))]++; }
  return out;
}

/** Robust (p, 1−p) quantile range of a sample, ignoring NaN. */
export function quantileRange(values: ArrayLike<number>, p = 0.01): [number, number] {
  const s = Array.from(values).filter((x) => x === x).sort((a, b) => a - b);
  return s.length ? [s[Math.floor(s.length * p)], s[Math.min(s.length - 1, Math.floor(s.length * (1 - p)))]] : [0, 1];
}
