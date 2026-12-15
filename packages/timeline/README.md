# @figlets/timeline

A synchronized timeline (whole-session overview + zoomable detail that follows the playhead), transport controls, and ready-made lanes (series, chunked series, events, intervals, multi-channel signals). Write a custom Lane (draw + tooltip) for task-specific pictures.

## Use

```tsx
<Transport><SoundButton bus={bus} /></Transport>
<Timeline span={20} lanes={[
  intervalsLane("trials", "Trials", S.trials, { color: (i) => (S.trials.cols.correct[i] ? "#57e389" : "#ff6b6b") }),
  eventsLane("licks", "Licks", S.licks, { color: "#ff7fa0" }),
  chunkedSeriesLane("wheel", "Wheel", S.wheel, { color: "#9cc2ff" }),
]} />
```

Seen in: all examples. Every export, with props: [docs/catalog.md](../../docs/catalog.md#timeline).
