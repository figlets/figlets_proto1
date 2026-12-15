# figlets catalog

Every widget and utility, what it takes, and what it does when its data is missing. Import from
`@figlets/<package>`. The examples in `examples/` show each one in use; the column "seen in" names
one.

Conventions that hold everywhere:

- **Time** is session seconds (the NWB file's time base). There is one clock per app (`<FigletsProvider>`).
- **Resources** (`Events`, `Intervals`, `Series`, `ChunkedSeries`, `ChunkedChannels`, `ChunkedSpikes`, …)
  load lazily. Their state is `idle` → `loading` → `ready`, or `absent` (not in this dataset, not an
  error) or `error`. Widgets that take a Resource draw a placeholder until it is ready, and say
  "not available" when it is absent.
- **Fast time never goes through React state.** Canvas, 3D and audio code reads the clock in
  `useClockFrame` (or a layer's `update`). Components re-render for coarse changes only.
- **Colours** are on a dark theme; `categoricalColor(name)` gives stable distinct colours.
- **Sound** is off until the person turns it on. Nothing downloads until it's needed or switched on.

## core: time, stores, data

| Export | What | Notes |
|---|---|---|
| `<FigletsProvider clock?>` | holds the shared `Clock` and its `Ticker` | wrap the app once |
| `useClock()` | the `Clock`: `t, rate, playing, t0, t1, stalled`; `seek(t)`, `play()`, `pause()`, `toggle()`, `setRate(r)`, `setRange(t0, t1)`, `setStalled(b)`, `onSeek(f)`, `onState(f)` | call `setRange(0, duration)` once the session is open |
| `useClockState()` | `{playing, rate, t0, t1, stalled, seekGen}` | re-renders only on these |
| `useTime(hz = 10)` | the time, throttled | for text readouts |
| `useClockFrame(fn, order = 0)` | `fn(f)` every frame with `{t, prevT, dt, rate, playing, jumped}` | trigger events crossed in `(prevT, t]` unless `jumped` |
| `useResource(r, load = true)` | a Resource's state (+ `ready`) | starts loading unless `load` is false |
| `createStore(v)` / `useStore(store, select?)` | a tiny shared store | e.g. app-level modes |
| `createSelection(max)` | focused/selected items (`focus`, `toggle`, `has`, `clear`) | selections don't persist across reloads |
| `Settings(id, title, specs)` / `useSettings(s)` | typed settings with select / toggle / range / button / heading specs, `showIf`, `persist` | persisted in localStorage unless `persist: false` |
| `Events(id, label, load)` | sorted times; `crossed(t0, t1)`, `range(t0, t1)` | |
| `Intervals<C>(id, label, load)` | `start`, `stop`, `cols`; `at(t)`, `last(t)`, `length` | |
| `Series(id, label, load)` | `value(t)` (NaN outside), `timestamps` | |
| `ChunkedSeries` | streamed 1-D signal: `want(t0, t1)`, `has(t)`, `value(t)` | call `want` each frame around the playhead |
| `ChunkedChannels` | streamed multi-channel signal: `setChannels`, `labels`, `fs`, `chunkAt(t)` | |
| `bisectLeft/Right`, `fmtTime(s, digits)` | helpers | |
| `categoricalColor(name)`, `PALETTE` | colours | |

## nwb: NWB on DANDI

| Export | What | Missing data |
|---|---|---|
| `NwbSession(id, {dandiset, glob, assets, duration})` | finds the session's assets, opens `main`; `meta` (subject, lab, start, duration…), `h5`, `assets`, `openAsset(kind)`, `assetUrl(kind)`, `links()` | `open()` rejects with a message: show it |
| `listSessions(dandiset, glob, parse)` | session picker entries | |
| `RemoteH5` | `read`, `tryRead` (undefined if absent), `info`, `keys`, `refs` (object references → paths), `readColumns` | reads are range requests via workers |
| `nwbIntervals(id, label, h5, path, {columns, map, timeScale})` | a TimeIntervals table → `Intervals` | `absent` if the path doesn't exist; `timeScale` fixes tables stored in ms |
| `nwbEvents`, `nwbAnnotationEvents`, `nwbAnnotationIntervals` | timestamps / AnnotationSeries → `Events` / `Intervals` | |
| `nwbTimeSeries(…, {timesFrom})` | small TimeSeries → `Series` | |
| `nwbChunkedSeries(…, {chunk})` | long TimeSeries, streamed → `ChunkedSeries` | |
| `nwbChannels(…, {maxChunks})` | ElectricalSeries (LFP), streamed → `ChunkedChannels` | |
| `nwbFrameTimes(id, label, sources)` | first source that works (e.g. pose timestamps, then the raw file) | |
| `endOfIntervals`, `endOfTimeSeries` | for `duration` | |
| `bandpass`, `butterHighpass`, `butterLowpass`, `filtfilt` | zero-phase Butterworth filters | |
| `assetLinks(dandiset, assetId)`, `dandisetInfo` | DANDI and Neurosift links; dataset metadata | |

## derived-cache: precomputed data

| Export | What |
|---|---|
| `cache`, `UploadTask` | read precomputed sets (e.g. spikes sorted by time) from the shared public bucket; compute-and-upload with a key |
| `useUploadKey()`, `<UploadKeyLink onSaved>` | "Add an upload key" link and dialog (the person types their own key) |

## layout: theme and primitives

Importing `@figlets/layout` loads the theme; put `class="fg-root"` on `<body>`.

| Export | Props | Seen in |
|---|---|---|
| `<Panel title actions flush>` | a titled box (`flush`: no padding) | all |
| `<SplitPane direction sizes min storageKey>` | draggable split of its children (sizes remembered under `storageKey`) | all |
| `<Tabs tabs={[{id, label, content}]}>` | tabs | units-dashboard |
| `<StageWithOverlays stage topLeft topRight bottomLeft bottomRight dock fullscreen>` | a stage (3D or anything) with corner overlays; the top-right one scrolls | auditory-cortex |
| `<Card>`, `className="fg-card"` | a card | all |
| `<InfoButton info>` | "?" that opens a tooltip (`TipContent`) | units-dashboard |
| `<SettingsButton settings>` | ⚙ that opens a `Settings` panel | all |
| `<LoadingList resources>` | progress of what is loading; fades when done | all |
| `<ShowMore elements items>` + `createElements`, `useElement`, `setElement` | opt-in parts with sizes; switching one on loads its `resources`; `settings`, `quick` toggles (array or function), `note`, `unavailable` | auditory-cortex |
| `useDomTips()` | enables `data-tip` tooltips on any element | all |
| `tooltip`, `TipContent` (`{title, rows, note, color, actions}` or a string) | the shared tooltip | |

## timeline

| Export | What | Seen in |
|---|---|---|
| `<Timeline lanes span>` | overview of the whole session + a zoomable detail strip that follows the playhead; click/drag to seek, wheel to zoom; a lane's label opens its description, value now and settings | all |
| `<Transport>{children}</Transport>` | play/pause (Space), time, speed (`[` `]`); children on the right (sound button, ◀ ▶ buttons) | all |
| `intervalsLane(id, label, I, {color(i), name(i), height, overviewHeight})` | coloured bars | all |
| `eventsLane(id, label, E, {color})` | ticks; overview shows the rate | all |
| `seriesLane`, `chunkedSeriesLane(…, {minSpan, keepResident})` | line / envelope; chunked streams around the view | auditory-cortex |
| `channelsLane(id, label, M, {maxSpan, transform, gain, unit})` | stacked traces (LFP), only when zoomed in to `maxSpan` | amygdala-sleep |
| `Lane` | custom: `{id, label, height, overviewHeight, resources, order, description, settings, draw(g, v), tooltip(t, v)}` | ibl-session (`lanes.ts`) |
| `nearest`, `secondsPerPixel`, `visibleRange` | for tooltips and drawing | |

A lane spread over `{...intervalsLane(...), tooltip}` is the usual way to add a task-specific tooltip.

## plots: canvas 2D

All take plain arrays and size to their container's width.

| Export | What |
|---|---|
| `<TimePlot v t0 dt range playhead>` | a signal with a live playhead |
| `<EventAligned spikes events window nBins>` | raster + PSTH around events |
| `<Correlogram a b binS windowS>` | auto- (b omitted) or cross-correlogram, refractory shading |
| `<Bars>`, `<Histogram values nBins>`, `<Scatter x y colors onPick>`, `<Heatmap data rows cols>` | |
| `<CanvasPlot draw height live>` | your own drawing (`live`: redrawn every frame) |
| `psth`, `alignedRows`, `correlogram`, `isiViolationFraction`, `histogram`, `quantileRange` | the statistics |

## scene3d: 3D with react-three-fiber

| Export | What | Seen in |
|---|---|---|
| `<Scene3D audio views background fov near far lights onStage>` | an r3f `<Canvas>` whose loop steps the shared clock; pan (left), orbit (right), zoom to the pointer, double-click to focus; keys 1–9 fly to `views` | all 3D examples |
| `view([x,y,z], [tx,ty,tz], label)` | a `CameraView` (a view may also use getters, computed when used) | |
| `<ViewButtons stage views>` | buttons for the views (place in an overlay; get `stage` from `onStage`) | |
| `useStage()` | inside the scene: `flyTo`, `setView`, `hoverable`, `audio`, `clock`, `camera` | |
| `useHoverInfo(ref, fn, {highlight, priority, marker})` | info for a JSX object; `fn({hit, frame})` runs every frame while pinned | |
| `<StageLayer layer>` | mount an imperative `Layer` (`object`, `resources` + `anchor` spinner, `update(f)`, `onSeek`, `attach(stage)`) | |
| `VideoLayer(id, label, url(), frameTimes, camPos, panelPos, width)` | a video screen locked to per-frame timestamps | ibl-session |
| `textSprite(text, color, h)` | a label | |

Write ordinary r3f JSX for anything new (meshes, lines, `useClockFrame` to animate). Use a `Layer`
for big procedural builds.

## audio

| Export | What |
|---|---|
| `AudioBus` | `channel(id, label)` (mixer channel), `source(pos, gain, channel)` → `SpatialSource`, `toggle()`, `on` |
| `SpatialSource` | `tone(freq, dur, level)`, `noise(dur, level, {type, freq})`, `click(freq, level)`, `setPosition` |
| `ToneVoice`, `NoiseVoice` | continuous voices; `set(level, freq)` every frame |
| `GrainSynth` | many short grains (spikes) |
| `shown(obj)`, `ViewTest` | only what is visible should sound |
| `<SoundButton bus channels>` | on/off (M) + mixer; put it in `<Transport>` |

Register channels with readable labels at startup; pass `channels` to list only the ones the app uses.

## ephys

| Export | What | Missing data |
|---|---|---|
| `EphysSchema` | where a dataset keeps probes and units and what columns mean: `key`, `columns` (`probe`, `probeRef`, `region`, `depth`, `rate`…), `sets.main` (+ `other`), `layout` (site positions when the file has none, with `layoutNote`), `computeWithoutKey`, `defaults`, `text`, `metrics` | |
| `EphysData(session, schema)` | `probes`, `units`, `spikes` (time-sorted, from the shared cache or computed in the browser), `checkSpikesCached`, `retryDerived` | spikes `absent` with a note when not cached and not computable |
| `UnitView(units, regionColor, h5, schema)` / `useUnitView` | which units are shown, order, colours, filter, focus/selection; `settings` | |
| `<UnitsTable view ephys>` | filter, columns, sort, show checkboxes (Shift-range), focus | "units load with the spikes" |
| `<UnitDetails view ephys alignTo onShowInScene>` | metrics, auto/cross-correlogram, event-aligned raster + PSTH, rate over the session (click to seek) | |
| `makeEphysLanes(ephys, view, showUnit)` | raster/heatmap lane | |
| `spikeTrain(ephys, row)`, `useSpikeTrain` | one unit's spike times | |
| `AlignEvents` | `{id, label, times(), load()}` for `UnitDetails` | |
| `<Brain>` or `BrainLayer(probes, atlasBase, placement)` | probes in the Allen atlas with their regions; `regionColor`, `rasToWorld`, `center()` | needs channel coordinates; serve the atlas (tools/build_atlas.py) |
| `<Spikes3D ephys view brain>` | units in the brain flashing and clicking as they spike | |
| `<ProbeView ephys view signal placement probeLabel initialShown visible onLayer>` + `probeViewFrame(pv)` | probes upright, spikes and/or a signal flying in; `pv.settings`, `pv.probeToggles()` for `ShowMore` | site positions from the file or `schema.layout` |
| `SignalSpec` / `rawApSpec` | what streams onto the sites (raw AP band by default; LFP: see amygdala-sleep `lfp.ts`) | |

## apparatus (centimetres)

| Export | What |
|---|---|
| `<HeadFixedRig driver hide onLayer>` | mouse on a wheel, screen with a Gabor, spout, speaker, two cameras. `RigDriver`: `wheel`/`wheelVelocity`, `stimulus`, `pupil`, `licks`, `events(t0, t1, fx)` with `fx.cue/reward/error`, `tips`, `prepare`, `busy`. `hide` parts the setup lacks |
| `<LinearTrack driver scale>` | track with wells, sleep box and the animal. `TrackDriver`: `where(t)` (`track` x / `pot` / `away`, `inferred`), `events` with `fx.reward/puff/chirp`, `tips` |
| `POS`, `TRACK`, `buildRodent` | positions and the model |

The driver may be a new object each render (it's read through a ref).

## about

| Export | What |
|---|---|
| `<AboutButton about>` | "About this experiment" link + key A; `about` may be a promise |
| `About`, `AboutSection` | `{heading, text, rows, links, tags, items: [{mark, markColor, text, detail}], more, small}` |
| `dataNotes([[kind, text]])` | "Notes about this data": `corrected`, `assumed`, `inferred`, `notShown`, `read` |
| `nwbAboutSections(session)` | this session, the dataset, papers and resources, cite |
| `encoreDataset(archive, id)` + `encoreAboutSections(rec)` / `encoreLink(rec)` | whether Encore Science has a record for the dataset, and a short section or a `{label, href}` linking to it. Encore's content isn't copied: link to it. `null` → nothing |
