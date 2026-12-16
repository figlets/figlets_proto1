# @figlets/derived-cache

The shared derived-data cache (https://derived-data.neurosift.app). Precomputed sets (e.g. spike times sorted by time) are read from a public bucket; a person with an upload key can compute a missing set once and share it for everyone.

## Use

```tsx
<UploadKeyLink onSaved={() => session.ephys.retryDerived()} />

// any heavy result: from the cache, or computed here (and shared with an upload key)
const set = new DerivedSet("my-result", "My result", { prefix: async () => setPrefix({ namespace: "dandi", source: [dandiset, version, asset], transform: "my-result", version: 1 }), compute: async (progress) => new Map([["data.bin", bytes]]), cost: "reads ~40 MB" });
await set.load(); const bytes = set.ready ? await set.file("data.bin") : null;   // absent → set.computeHere()

// a set re-published as it grows (sets can't be replaced): generation 1, 2, 3, …
const gen = await latestGeneration((g) => setPrefix({ namespace: "dandi", source: [dandiset, version], transform: "study-index.x", version: `1-g${g}` }));
```

Seen in: all examples (header). Every export, with props: [docs/catalog.md](../../docs/catalog.md#derived-cache-precomputed-data).
