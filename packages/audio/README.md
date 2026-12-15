# @figlets/audio

Sonification synced to the clock. Sound is off until the person turns it on.

```
AudioBus           context, master, named mixer channels (remembered), listener on the camera
SpatialSource      a positioned source with tone / noise / click one-shots
ToneVoice, NoiseVoice  continuous voices you modulate every frame
GrainSynth         thousands of short grains per second (spikes) in an AudioWorklet
shown, ViewTest    "only what you can see makes a sound"
<SoundButton bus>  the on/off button + mixer (put it in <Transport>)
```

## Use

```tsx
const bus = new AudioBus();
bus.channel("task", "Task sounds");
// in a layer or useClockFrame: src = bus.source(pos, 1, "task"); src.tone(5000, 0.1)
<Transport><SoundButton bus={bus} channels={["task"]} /></Transport>
```

Seen in: examples/auditory-cortex. Every export, with props: [docs/catalog.md](../../docs/catalog.md#audio).
