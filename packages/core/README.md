# @figlets/core

Shared time (clock), selection and settings stores with React hooks, and lazy data Resources (events, intervals, series, chunked series, multi-channel signals).

## Use

```tsx
<FigletsProvider><App /></FigletsProvider>

const clock = useClock();
useEffect(() => { clock.setRange(0, duration); clock.seek(t0); }, []);
useClockFrame((f) => { if (!f.jumped) /* events crossed in (f.prevT, f.t] */; draw(f.t); });
const st = useResource(session.trials);   // {status, ready, progress}

// a batch job over many items, with stages, progress, pause/stop/retry (show it with <BatchView>)
const run = new BatchRun(async (ctx) => { const s = ctx.stage("read", "Read"); /* … */ s.done(); return { status: "done" }; });
run.setJobs(items.map((x) => ({ id: x.id, label: x.name, meta: x }))); run.start();
```

Seen in: all examples. Every export, with props: [docs/catalog.md](../../docs/catalog.md#core-time-stores-data).
