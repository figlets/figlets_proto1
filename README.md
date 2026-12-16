# figlets

Building blocks for interactive, synchronized visualizations of scientific experiments and datasets.

An app shows, for example, an animal's behaviour in 3D, its neurons' spikes on a timeline, and plots that follow the playhead, with sound and a description of the experiment. figlets provides the widgets and utilities for such apps as small React packages. An app, often written by an AI agent asked to visualize a dataset, composes them with its own code and layout.

The packages grew out of [session-stage](https://vault1.magland.org/magland/session-stage), rebuilt as small React packages.

**Building an app?** Read [docs/recipes.md](docs/recipes.md) (the steps, in order) and [docs/catalog.md](docs/catalog.md) (every widget and utility, with props), then copy the example closest to your dataset.

## Principles
- **One shared clock and selection.** A `<FigletsProvider>` holds the session time and selections. Widgets subscribe through hooks. Fast-changing time is read inside animation loops, not through React state.
- **Lazy data with honest states.** Every stream is a Resource that loads only when needed. It reports idle, loading, ready, absent (not in this dataset) or error, and widgets show that.
- **Each widget stands alone.** Widgets take plain data or Resources as props and assume no particular dataset. A dataset's specifics (paths, column meanings) live in the app.
- **Say what was corrected, inferred or assumed** about the data, in the app.

## Packages
| Package | What it provides |
|---|---|
| `@figlets/core` | clock, selection and settings stores with hooks; lazy data Resources |
| `@figlets/nwb` | NWB on DANDI in the browser: remote HDF5, DANDI API, session model, NWB mappers, filters |
| `@figlets/derived-cache` | the shared derived-data cache (precomputed sets, uploads with a key) |
| `@figlets/layout` | theme, panels, split panes, tabs, docks, stage with overlays, popovers, opt-in elements |
| `@figlets/timeline` | overview + detail timeline, transport, lanes |
| `@figlets/plots` | canvas 2D plots: lines, aligned rasters/PSTHs, correlograms, histograms, scatter, heatmaps |
| `@figlets/scene3d` | react-three-fiber stage, controls, camera views, hover info, video screens |
| `@figlets/audio` | spatial audio bus, mixer, event voices, grains |
| `@figlets/ephys` | units and spikes, units table/panel, brain atlas and probes, probe flythrough |
| `@figlets/apparatus` | rodent, head-fixed rig, linear track |
| `@figlets/about` | "About this experiment" panels, DANDI/NWB metadata, links to Encore Science |

## Examples
Each is a Vite app in `examples/`, reading its data straight from DANDI. They are deployed on every push to `main`: the gallery is the front page, **https://magland.github.io/figlets/**, and each full example is at `/figlets/<example>/` (`.github/workflows/pages.yml`; `npm run build:site` builds the same site locally into `site/`).

| Example | Dataset | Shows |
|---|---|---|
| `gallery` | synthetic, plus small live reads from DANDI | every feature in its own view, with the code that makes it |
| `units-dashboard` | DANDI:000232 (cross-modal selection task, ALM) | a 2D dashboard: trials, licks and raster on the timeline, units table, per-unit plots, population heatmap |
| `auditory-cortex` | DANDI:000986 (passive tones, auditory cortex) | a head-fixed rig on a wheel; tones sound from the speaker; pupil, running, units |
| `amygdala-sleep` | DANDI:000061 (Girardeau et al. 2017) | track and sleep box, phases, sleep states, ripples, LFP, hippocampal shanks flown in by ripple power, a link to Encore Science |
| `ibl-session` | DANDI:000409 (IBL Brain-Wide Map) | the IBL task on the rig, brain with probes and units, probe view with raw voltage, video, Units panel, trial analysis (PSTHs per region and condition, selectivity in the brain); a study view of every summarised session (`study.html`: which regions are selective for the stimulus, choice, feedback and block, every unit in the brain, links back to the sessions) and the in-browser batch job that builds it (`batch.html`) |

```
npm run dev:gallery      # or dev:dashboard, dev:auditory, dev:amygdala, dev:ibl
```

## Tools
`tools/nwb_tree.py` prints a remote NWB file's structure (metadata only): start here with a new dataset. `tools/survey_sessions.py` is a template for checking every session of a dataset. `tools/build_atlas.py` builds the Allen atlas assets the brain view loads. Install with `pip install -r tools/requirements.txt`.

## Develop
```
npm install
npm run typecheck
npm test
```
Examples live in `examples/` (each is a Vite app: `npm run dev -w examples/<name>`).
