# figlets

Building blocks for interactive, synchronized visualizations of scientific experiments and datasets.

An app shows, for example, an animal's behaviour in 3D, its neurons' spikes on a timeline, and plots that follow the playhead, with sound and a description of the experiment. figlets provides the widgets and utilities for such apps as small React packages. An app, often written by an AI agent asked to visualize a dataset, composes them with its own code and layout.

Work in progress: packages are being ported from [session-stage](https://vault1.magland.org/magland/session-stage) and redesigned to be modular.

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
| `@figlets/about` | "About this experiment" panels, DANDI/NWB metadata, Encore Science records |

## Develop
```
npm install
npm run typecheck
npm test
```
Examples live in `examples/` (each is a Vite app: `npm run dev -w examples/<name>`).
