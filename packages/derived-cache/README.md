# @figlets/derived-cache

The shared derived-data cache (https://derived-data.neurosift.app). Precomputed sets (e.g. spike times sorted by time) are read from a public bucket; a person with an upload key can compute a missing set once and share it for everyone.

## Use

```tsx
<UploadKeyLink onSaved={() => session.ephys.retryDerived()} />
```

Seen in: all examples (header). Every export, with props: [docs/catalog.md](../../docs/catalog.md#derived-cache-precomputed-data).
