import { describe, expect, it } from "vitest";
import { Clock, Ticker, fmtTime, type FrameContext } from "./clock";
import { Events, Intervals, Series, ChunkedSeries, ChunkedChannels, bisectLeft, bisectRight } from "./data/tracks";
import { createStore, createSelection } from "./store";
import { Settings } from "./settings";

describe("bisect", () => {
  const a = [1, 2, 2, 3];
  it("finds insertion points", () => {
    expect(bisectLeft(a, 2)).toBe(1);
    expect(bisectRight(a, 2)).toBe(2);   // index of the last element <= x
    expect(bisectRight(a, 0)).toBe(-1);
    expect(bisectLeft(a, 9)).toBe(4);
  });
});

describe("Clock and Ticker", () => {
  it("advances while playing, scaled by rate, and stops at the end", () => {
    const c = new Clock(); c.setRange(0, 10); c.setRate(2); c.play();
    c.tick(0); c.tick(1000);
    expect(c.t).toBeCloseTo(0.5);   // a tick is capped at 0.25 s of wall time
    c.seek(9.9); c.tick(1100); c.tick(1300);
    expect(c.t).toBe(10); expect(c.playing).toBe(false);
  });
  it("reports jumps after a seek, and events crossed while playing", () => {
    const c = new Clock(), tk = new Ticker(c), frames: FrameContext[] = [];
    c.setRange(0, 100); tk.subscribe((f) => frames.push(f));
    tk.step(0); c.play(); tk.step(100); c.seek(50); tk.step(200); tk.step(300);
    expect(frames[1].jumped).toBe(false);
    expect(frames[1].t).toBeCloseTo(0.1);
    expect(frames[2].jumped).toBe(true);
    expect(frames[2].prevT).toBe(frames[2].t);
    expect(frames[3].prevT).toBeCloseTo(frames[2].t);
  });
  it("formats times", () => {
    expect(fmtTime(65.25)).toBe("1:05.3");
    expect(fmtTime(3725, 0)).toBe("1:02:05");
  });
});

describe("data primitives", () => {
  it("Events: crossed and since", async () => {
    const e = new Events("e", "E", async () => Float64Array.from([1, 2, 3]));
    await e.load();
    expect(e.crossed(1, 3)).toEqual([1, 3]);   // events at 2 and 3
    expect(e.since(2.5)).toBeCloseTo(0.5);
  });
  it("Intervals: at and last; absent when the loader finds nothing", async () => {
    const i = new Intervals("i", "I", async () => ({ start: Float64Array.from([0, 10]), stop: Float64Array.from([5, 12]), cols: {} }));
    await i.load();
    expect(i.at(3)).toBe(0); expect(i.at(7)).toBe(-1); expect(i.last(7)).toBe(0);
    const none = new Intervals("n", "N", async () => undefined); await none.load();
    expect(none.state.status).toBe("absent");
  });
  it("Series: interpolates regular and timestamped samples", async () => {
    const r = new Series("r", "R", async () => ({ data: Float32Array.from([0, 10, 20]), t0: 1, fs: 2 }));
    await r.load();
    expect(r.value(1.25)).toBeCloseTo(5);
    const ts = new Series("t", "T", async () => ({ data: Float32Array.from([0, 10]), timestamps: Float64Array.from([0, 4]) }));
    await ts.load();
    expect(ts.value(1)).toBeCloseTo(2.5);
    expect(ts.value(9)).toBeNaN();
  });
  it("ChunkedSeries: fetches the chunks a window needs", async () => {
    const asked: number[] = [];
    const s = new ChunkedSeries("c", "C", async () => ({ t0: 0, fs: 10, n: 100, chunk: 20 }),
      async (k, s0, s1) => { asked.push(k); return Float32Array.from({ length: s1 - s0 }, (_, i) => s0 + i); });
    await s.load();
    s.want(2.5, 4.5);
    await new Promise((r) => setTimeout(r, 0));
    expect(asked).toEqual([1, 2]);
    expect(s.value(3)).toBeCloseTo(30);
  });
  it("ChunkedChannels: reads only the chosen channels", async () => {
    const calls: number[][] = [];
    const m = new ChunkedChannels("m", "M", async () => ({ t0: 0, fs: 1, n: 10, chunk: 5, nChannels: 4 }),
      async (s0, s1, cols) => { calls.push(cols); return new Float32Array((s1 - s0) * cols.length).fill(1); });
    await m.load(); m.setChannels([1, 3]); m.want(0, 2);
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toEqual([[1, 3]]);
    expect(m.get(0)?.length).toBe(2);
  });
});

describe("stores", () => {
  it("store notifies on change only", () => {
    const s = createStore(1); let n = 0; s.subscribe(() => n++);
    s.set(1); s.set(2); s.set((x) => x + 1);
    expect(s.get()).toBe(3); expect(n).toBe(2);
  });
  it("selection keeps the focus and up to max", () => {
    const sel = createSelection<number>(2);
    sel.focus(5); sel.toggle(7, true); sel.toggle(9, true);
    expect(sel.get()).toEqual([5, 9]);
    sel.toggle(4);
    expect(sel.get()).toEqual([4]);
  });
  it("settings take defaults and announce changes", () => {
    const st = new Settings<{ a: number; b: boolean }>("t", "T", [
      { key: "a", label: "A", type: "range", min: 0, max: 10, step: 1, default: 3 },
      { key: "b", label: "B", type: "toggle", default: false },
    ]);
    const seen: string[] = []; st.onChange((k) => seen.push(k));
    st.set("a", 4); st.set("a", 4);
    expect(st.v.a).toBe(4); expect(seen).toEqual(["a"]);
  });
});
