import { describe, expect, it } from "vitest";
import { correlogram, psth, alignedRows, histogram, isiViolationFraction } from "./stats";

describe("plot statistics", () => {
  it("psth: rate around events", () => {
    // one spike 10 ms after each of 4 events → 1 spike per event in that 20 ms bin = 50 Hz
    const ev = [1, 2, 3, 4], sp = ev.map((e) => e + 0.01);
    const { rate, binS } = psth(sp, ev, 0.5, 50);
    expect(binS).toBeCloseTo(0.02);
    expect(rate[25]).toBeCloseTo(50);
    expect(rate.reduce((a, b) => a + b, 0)).toBeCloseTo(50);
  });
  it("aligned rows and histogram", () => {
    expect(Array.from(alignedRows([0.9, 1.05, 2.2], [1], 0.2)[0]).map((x) => +x.toFixed(2))).toEqual([-0.1, 0.05]);
    expect(Array.from(histogram([0, 0.5, 1, 2], 2, 0, 1))).toEqual([1, 2]);
  });
  it("correlogram and ISI violations", () => {
    const t = [0, 0.01, 0.02];
    const cg = correlogram(t, null, 0.01, 0.02);   // bins −20..+20 ms
    expect(Array.from(cg)).toEqual([1, 2, 0, 2, 1]);
    expect(isiViolationFraction([0, 0.001, 0.1])).toBeCloseTo(0.5);
  });
});
