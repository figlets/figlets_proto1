# @figlets/apparatus

Procedural apparatus for behaving animals, driven by the app (centimetres). A driver says, for each moment, where things are and which events happened; every method is optional, so a missing one leaves that part still.

```
<HeadFixedRig driver hide>   mouse on a wheel; screen (Gabor), spout, speaker, cameras
<LinearTrack driver>          track with reward wells, sleep box and the animal
RigLayer / TrackLayer         the same as imperative layers (mount with <StageLayer>)
buildRodent                   the shared mouse/rat model
```

## Use

```tsx
<HeadFixedRig hide={["screen", "spout"]} driver={{
  wheelVelocity: (t) => S.running.value(t) / 3.1,
  events: (t0, t1, fx) => { for (const i of tonesIn(t0, t1)) fx.cue(freq[i] / 8, 0.1); },
  tips: { wheel: ({ frame }) => ({ title: "Wheel", rows: [["speed", `${S.running.value(frame.t)} cm/s`]] }) },
}} />
```

Seen in: examples/auditory-cortex, examples/amygdala-sleep. Every export, with props: [docs/catalog.md](../../docs/catalog.md).
