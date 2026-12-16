# figlets

Building blocks for interactive, synchronized visualizations of scientific experiments and datasets.

A recording session is more than its numbers. It's an animal doing a task, a stimulus on a screen, a wheel turning, neurons firing in particular places in the brain, all at once. figlets is for apps that let you watch and hear a session as it happened, then dig into it: the behaviour in 3D, the spikes on a timeline, the probes in the brain, plots that follow the playhead, sound, and a plain description of the experiment. Beyond one session, the same pieces summarise every session of a study and link the overview back to the sessions behind it.

figlets isn't one app with a configuration file. It's a set of small React packages, widgets and utilities, that an app composes with its own code and layout. Often an AI agent asked to visualize a dataset writes the app. The packages are made to be picked up without much context: each does one thing, takes plain data, and is described with its props in the catalog. What belongs to one dataset (where things are in the file, what a column means, what a task's conditions are) lives in the app, in a few short files, not in the library.

A few ideas run through it:

- **Everything plays on one clock.** A session has one time, and every view shows it: seek in the timeline and the 3D scene, the video, the rasters and the plots follow. Selections (the focused unit, say) are shared the same way, so a click in one view shows in all of them.
- **Data streams from where it lives, when it's needed.** Apps read NWB files straight from DANDI in the browser, without a server or a download step. Nothing loads until it's switched on, and every piece of data says whether it's loading, ready, not in this dataset, or failed, so the app can show it honestly. That keeps a first visit light, even on a slow connection.
- **Heavy work is done once and shared.** Re-sorting a session's spikes, computing every unit's trial-aligned responses, summarising a whole study: someone with an upload key computes them once, in their browser, and shares the result through a public cache; everyone after loads it from there instead of recomputing.
- **The data is shown as it is.** Apps say what was corrected, inferred or assumed (an assumed probe layout, a unit conversion, a simple test that doesn't control for a confound), next to the result, not in a footnote somewhere else.
- **It should look and sound like science, and be fun to explore.** A calm dark theme, real units and axes, and sound that follows what's on screen (off until you turn it on).

**Building an app?** Read [docs/recipes.md](docs/recipes.md) (the steps, in order) and [docs/catalog.md](docs/catalog.md) (every widget and utility, with props), then copy the example closest to your dataset.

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
| `@figlets/study` | a study-wide trial analysis: a batch job that summarises every session in the browser into the shared cache, and a study page with links back to the sessions |

## Examples
Each is a Vite app in `examples/`, reading its data straight from DANDI. They are deployed on every push to `main`: the gallery is the front page, **https://magland.github.io/figlets/**, and each full example is at `/figlets/<example>/` (`.github/workflows/pages.yml`; `npm run build:site` builds the same site locally into `site/`).

| Example | Dataset | Shows |
|---|---|---|
| `gallery` | synthetic, plus small live reads from DANDI | every feature in its own view, with the code that makes it |
| `units-dashboard` | DANDI:000232 (cross-modal selection task, ALM) | a 2D dashboard: trials, licks and raster on the timeline, units table, per-unit plots, population heatmap |
| `auditory-cortex` | DANDI:000986 (passive tones, auditory cortex) | a head-fixed rig on a wheel; tones sound from the speaker; pupil, running, units; trial analysis of the tones by frequency and by arousal and running state; a study view of every session (`study.html`: tone-evoked, tuned and state-modulated units, frequency tuning at each arousal level) and its batch job (`batch.html`) |
| `amygdala-sleep` | DANDI:000061 (Girardeau et al. 2017) | track and sleep box, phases, sleep states, ripples, LFP, hippocampal shanks flown in by ripple power, a link to Encore Science |
| `ibl-session` | DANDI:000409 (IBL Brain-Wide Map) | the IBL task on the rig, brain with probes and units, probe view with raw voltage, video, Units panel, trial analysis (PSTHs per region and condition, selectivity in the brain); a study view of every summarised session (`study.html`: which regions are selective for the stimulus, choice, feedback and block, every unit in the brain, links back to the sessions) and the in-browser batch job that builds it (`batch.html`), both from `@figlets/study` |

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
