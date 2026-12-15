# @figlets/core

Shared time (clock), selection and settings stores with React hooks, and lazy data Resources (events, intervals, series, chunked series, multi-channel signals).

## Use

```tsx
<FigletsProvider><App /></FigletsProvider>

const clock = useClock();
useEffect(() => { clock.setRange(0, duration); clock.seek(t0); }, []);
useClockFrame((f) => { if (!f.jumped) /* events crossed in (f.prevT, f.t] */; draw(f.t); });
const st = useResource(session.trials);   // {status, ready, progress}
```

Seen in: all examples. Every export, with props: [docs/catalog.md](../../docs/catalog.md#core-time-stores-data).
