# @figlets/scene3d

3D scenes with react-three-fiber, driven by the shared clock.

```
<Scene3D views audio>        an r3f Canvas that steps the clock; our pan/orbit/zoom-to-pointer controls
useStage / StageLayer         the stage's services; mount imperative three.js layers
useHoverInfo / hoverable      info tooltips with "?" markers, live with the clock when pinned
ViewButtons / view            camera presets (keys 1–9)
VideoLayer / VideoSync        a video screen locked to per-frame timestamps
textSprite                    a camera-facing text label
```

## Use

```tsx
<Scene3D audio={bus} views={[view([26, 12, 26], [0, -2, -2], "Overview")]} onStage={setStage}>
  <HeadFixedRig driver={driver} />
  <mesh ref={ref}><sphereGeometry args={[1]} /><meshStandardMaterial color="#7fb2ff" /></mesh>
</Scene3D>
// inside: useHoverInfo(ref, ({ frame }) => ({ title: "Ball", rows: [["t", fmtTime(frame.t)]] }));
```

Seen in: examples/auditory-cortex. Every export, with props: [docs/catalog.md](../../docs/catalog.md#scene3d-3d-with-react-three-fiber).
