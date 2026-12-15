// Canvas 2D plots. <CanvasPlot> handles sizing (its container's width, a fixed height), device pixel
// ratio and redraws; the plots below are built on it and take plain arrays, so they work with any
// data. `live` plots redraw every frame from the shared clock (e.g. to move a playhead).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useClockFrame, type FrameContext } from "@figlets/core";
import { correlogram, psth, alignedRows, histogram, quantileRange } from "./stats";

export const PLOT = { text: "#6f7b8c", grid: "rgba(255,255,255,0.08)", now: "#ffd36b", font: "10px Inter, system-ui, sans-serif", color: "#7fb2ff" };
export type Draw = (g: CanvasRenderingContext2D, w: number, h: number, f?: FrameContext) => void;

/**
 * A canvas `height` px tall spanning its container. `draw` runs when `deps` change, on resize, and
 * (if `live`) every frame with the clock's FrameContext.
 */
export function CanvasPlot({ draw, height = 80, deps = [], live = false, className, style, onClick, title }: {
  draw: Draw; height?: number; deps?: unknown[]; live?: boolean; className?: string; style?: CSSProperties;
  onClick?: (x: number, y: number, w: number, h: number) => void; title?: string;
}) {
  const cv = useRef<HTMLCanvasElement>(null), [w, setW] = useState(0), drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const el = cv.current!.parentElement!;
    const ro = new ResizeObserver(() => setW(Math.max(10, Math.floor(el.clientWidth))));
    ro.observe(el); setW(Math.max(10, Math.floor(el.clientWidth)));
    return () => ro.disconnect();
  }, []);
  const paint = (f?: FrameContext) => {
    const c = cv.current; if (!c || !w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(height * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(height * dpr); }
    const g = c.getContext("2d")!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, height);
    drawRef.current(g, w, height, f);
  };
  useEffect(() => { paint(); }, [w, height, ...deps]);
  useClockFrame((f) => { if (live) paint(f); }, 60);
  return <canvas ref={cv} className={className} title={title} style={{ display: "block", width: "100%", height, ...style }}
    onClick={onClick ? (e) => { const r = e.currentTarget.getBoundingClientRect(); onClick(e.clientX - r.left, e.clientY - r.top, r.width, r.height); } : undefined} />;
}

/** small corner label */
export function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, align: CanvasTextAlign = "left", color = PLOT.text) {
  g.fillStyle = color; g.font = PLOT.font; g.textAlign = align; g.textBaseline = "top"; g.fillText(text, x, y);
}
/** "loading…" / "no data" in the middle-left */
export function note(g: CanvasRenderingContext2D, text: string, h: number) {
  g.fillStyle = "#5d6878"; g.font = "10.5px Inter, system-ui"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(text, 6, h / 2);
}

/** Bars (e.g. a histogram or a PSTH); `marks` draws vertical lines at fractions of the width (0.5 = centre). */
export function Bars({ values, height = 70, color = PLOT.color, marks = [], shade, left, right, empty = "no data" }: {
  values: ArrayLike<number> | null; height?: number; color?: string; marks?: number[]; shade?: [number, number]; left?: string; right?: string; empty?: string;
}) {
  return <CanvasPlot height={height} deps={[values, color, left, right, marks.join(), shade?.join()]} draw={(g, w, h) => {
    if (!values || !values.length) { note(g, empty, h); return; }
    const n = values.length, bw = w / n; let mx = 1e-12; for (let i = 0; i < n; i++) mx = Math.max(mx, values[i]);
    if (shade) { g.fillStyle = "rgba(255,107,107,0.12)"; g.fillRect(shade[0] * w, 0, (shade[1] - shade[0]) * w, h); }
    g.fillStyle = color; g.globalAlpha = 0.85;
    for (let k = 0; k < n; k++) { const hh = (values[k] / mx) * (h - 14); g.fillRect(k * bw + 0.25, h - hh, Math.max(1, bw - 0.5), hh); }
    g.globalAlpha = 1; g.fillStyle = "rgba(255,255,255,0.35)";
    for (const m of marks) g.fillRect(Math.round(m * w), 0, 1, h);
    if (left) label(g, left, 2, 1); if (right) label(g, right, w - 2, 1, "right");
  }} />;
}

/** Autocorrelogram (`b` omitted) or cross-correlogram of spike trains, with the refractory period shaded. */
export function Correlogram({ a, b, binS = 0.001, windowS = 0.05, refractoryS = 0.0015, color, height = 90 }: {
  a: ArrayLike<number> | null; b?: ArrayLike<number> | null; binS?: number; windowS?: number; refractoryS?: number; color?: string; height?: number;
}) {
  const cg = useMemo(() => (a && (b === undefined || b) ? correlogram(a, b ?? null, binS, windowS) : null), [a, b, binS, windowS]);
  const half = refractoryS / (2 * windowS);
  return <Bars values={cg} height={height} color={color} marks={[0.5]} shade={b ? undefined : [0.5 - half, 0.5 + half]}
    left={`−${windowS * 1000} ms`} right={`+${windowS * 1000} ms`} empty="reading spike times…" />;
}

/**
 * Spikes around events: a raster (a sample of up to `maxRows` events, spread through the list) over
 * a PSTH from all events, with peak and baseline rates. Both arrays sorted, in seconds.
 */
export function EventAligned({ spikes, events, window = 0.5, nBins = 50, maxRows = 150, color = PLOT.color, height = 110 }: {
  spikes: ArrayLike<number> | null; events: ArrayLike<number> | null; window?: number; nBins?: number; maxRows?: number; color?: string; height?: number;
}) {
  const { R, P, base, peak } = useMemo(() => {
    const ok = !!spikes && !!events && events.length > 0;
    if (!ok) return { R: null, P: null, base: 0, peak: 0 };
    const rows = Math.min(maxRows, events!.length), step = events!.length / Math.max(1, rows);
    const sample = Float64Array.from({ length: rows }, (_, r) => events![Math.floor(r * step)]);
    const P = psth(spikes!, events!, window, nBins), nb = Math.max(1, Math.floor(nBins / 5));
    return { R: alignedRows(spikes!, sample, window), P, base: P.rate.slice(0, nb).reduce((a, b) => a + b, 0) / nb, peak: Math.max(...P.rate) };
  }, [spikes, events, window, nBins, maxRows]);
  return (
    <div>
      <CanvasPlot height={height} deps={[R, color]} draw={(g, w, h) => {
        if (!R) { note(g, !spikes ? "reading spikes…" : events && !events.length ? "no events" : "loading events…", h); return; }
        const rh = h / R.length; g.fillStyle = color;
        R.forEach((row, r) => { for (const d of row) g.fillRect(((d + window) / (2 * window)) * w, r * rh, 1.2, Math.max(1, rh)); });
        g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(w / 2, 0, 1, h);
        label(g, `${R.length < events!.length ? `${R.length} of ` : ""}${events!.length.toLocaleString()} events`, w - 3, 2, "right");
      }} />
      <Bars values={P?.rate ?? null} height={Math.round(height * 0.6)} color={color} marks={[0.5]} empty=""
        left={`−${window * 1000} ms`} right={P ? `peak ${peak.toFixed(1)} Hz · baseline ${base.toFixed(1)} Hz · +${window * 1000} ms` : ""} />
    </div>
  );
}

/**
 * Values over time with an optional moving playhead: `t` (sorted) and `v` arrays, or regular samples
 * `v` from `t0` every `dt`. `range` fixes the time span (default: the data's).
 */
export function TimePlot({ v, t, t0 = 0, dt = 1, range, color = PLOT.color, height = 60, playhead = true, fill = true, unit = "" }: {
  v: ArrayLike<number> | null; t?: ArrayLike<number>; t0?: number; dt?: number; range?: [number, number]; color?: string; height?: number; playhead?: boolean; fill?: boolean; unit?: string;
}) {
  return <CanvasPlot height={height} live={playhead} deps={[v, t, color, range]} draw={(g, w, h, f) => {
    if (!v || !v.length) { note(g, "no data", h); return; }
    const n = v.length, T = (i: number) => (t ? t[i] : t0 + i * dt);
    const [a, b] = range ?? [T(0), T(n - 1)], [lo, hi] = quantileRange(v, 0.001), span = hi - lo || 1;
    const X = (x: number) => ((x - a) / (b - a || 1)) * w, Y = (y: number) => h - 2 - ((y - lo) / span) * (h - 14);
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 1;
    const bins = Math.max(1, Math.floor(w)), mn = new Float32Array(bins).fill(Infinity), mxv = new Float32Array(bins).fill(-Infinity);
    for (let i = 0; i < n; i++) { const k = Math.floor((X(T(i)) / w) * bins); if (k < 0 || k >= bins || v[i] !== v[i]) continue; if (v[i] < mn[k]) mn[k] = v[i]; if (v[i] > mxv[k]) mxv[k] = v[i]; }
    for (let k = 0; k < bins; k++) {
      if (mn[k] === Infinity) continue;
      if (fill) { g.globalAlpha = 0.85; g.fillRect(k, Y(mxv[k]), 1, Math.max(1, h - 2 - Y(mxv[k]))); g.globalAlpha = 1; }
      else g.fillRect(k, Y(mxv[k]), 1, Math.max(1, Y(mn[k]) - Y(mxv[k])));
    }
    label(g, `${hi.toPrecision(3)}${unit}`, w - 3, 1, "right");
    if (playhead && f && f.t >= a && f.t <= b) { g.fillStyle = PLOT.now; g.fillRect(Math.round(X(f.t)), 0, 1, h); }
  }} />;
}

/** A histogram of values (robust range by default). */
export function Histogram({ values, nBins = 40, range, color, height = 70, unit = "" }: { values: ArrayLike<number> | null; nBins?: number; range?: [number, number]; color?: string; height?: number; unit?: string }) {
  const [lo, hi] = range ?? (values ? quantileRange(values) : [0, 1]);
  return <Bars values={values ? histogram(values, nBins, lo, hi) : null} color={color} height={height} left={`${lo.toPrecision(3)}${unit}`} right={`${hi.toPrecision(3)}${unit}`} />;
}

/** Points (x, y), optionally coloured per point, with a highlighted subset. */
export function Scatter({ x, y, colors, highlight, height = 160, color = PLOT.color, xLabel = "", yLabel = "", onPick }: {
  x: ArrayLike<number>; y: ArrayLike<number>; colors?: string[]; highlight?: Set<number>; height?: number; color?: string; xLabel?: string; yLabel?: string; onPick?: (i: number) => void;
}) {
  const [xl, xh] = quantileRange(x, 0), [yl, yh] = quantileRange(y, 0);
  const X = (v: number, w: number) => 6 + ((v - xl) / (xh - xl || 1)) * (w - 12), Y = (v: number, h: number) => h - 14 - ((v - yl) / (yh - yl || 1)) * (h - 26);
  return <CanvasPlot height={height} deps={[x, y, colors, highlight]} draw={(g, w, h) => {
    for (let i = 0; i < x.length; i++) {
      const on = highlight?.has(i);
      g.fillStyle = colors?.[i] ?? color; g.globalAlpha = highlight && !on ? 0.35 : 0.9;
      const r = on ? 3.5 : 2; g.beginPath(); g.arc(X(x[i], w), Y(y[i], h), r, 0, Math.PI * 2); g.fill();
      if (on) { g.strokeStyle = "#fff"; g.globalAlpha = 1; g.stroke(); }
    }
    g.globalAlpha = 1; label(g, xLabel, w / 2, h - 11, "center"); label(g, yLabel, 4, 1);
  }} onClick={onPick ? (px, py, w, h) => {
    let best = -1, bd = 64;
    for (let i = 0; i < x.length; i++) { const d = (X(x[i], w) - px) ** 2 + (Y(y[i], h) - py) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best >= 0) onPick(best);
  } : undefined} />;
}

/** A matrix as an image (rows × cols, row-major), each row scaled to its own max unless `global`. */
export function Heatmap({ data, rows, cols, height = 120, global = false, color = [127, 178, 255] }: {
  data: ArrayLike<number> | null; rows: number; cols: number; height?: number; global?: boolean; color?: [number, number, number];
}) {
  return <CanvasPlot height={height} deps={[data, rows, cols, global]} draw={(g, w, h) => {
    if (!data || !rows || !cols) { note(g, "no data", h); return; }
    const img = g.createImageData(cols, rows); let gm = 1e-12; if (global) for (let i = 0; i < data.length; i++) gm = Math.max(gm, data[i]);
    for (let r = 0; r < rows; r++) {
      let m = gm; if (!global) { m = 1e-12; for (let c = 0; c < cols; c++) m = Math.max(m, data[r * cols + c]); }
      for (let c = 0; c < cols; c++) { const a = Math.min(1, data[r * cols + c] / m), o = 4 * (r * cols + c); img.data[o] = color[0] * a; img.data[o + 1] = color[1] * a; img.data[o + 2] = color[2] * a; img.data[o + 3] = 255; }
    }
    const tmp = document.createElement("canvas"); tmp.width = cols; tmp.height = rows; tmp.getContext("2d")!.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(tmp, 0, 0, w, h);
  }} />;
}
