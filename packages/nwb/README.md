# @figlets/nwb

Read NWB files on DANDI in the browser. Remote HDF5 through a pool of h5wasm workers (range requests, column reads, object references, filtering), the DANDI API, a session model, and mappers from NWB paths to lazy Resources.

## Use

```tsx
class Session extends NwbSession {
  constructor(id: string) {
    super(id, { dandiset: "000986", glob: (id) => `*sub-${id}_behavior.nwb`, assets: { main: (p) => p.endsWith(".nwb") },
      duration: async (s) => (await endOfIntervals(s.h5, "intervals/trials")) ?? 0 });
  }
  private h = () => this.h5;
  tones = nwbIntervals("tones", "Tones", this.h, "intervals/trials", { columns: ["stim_frequency"], map: (r) => ({ freq: f64(r.stim_frequency) }) });
  running = nwbChunkedSeries("running", "Running speed", this.h, "processing/behavior/running_speed", { chunk: 120_000 });
}
```

Seen in: examples/*/src/data.ts. Every export, with props: [docs/catalog.md](../../docs/catalog.md#nwb-nwb-on-dandi).
