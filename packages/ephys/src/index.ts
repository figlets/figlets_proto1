// @figlets/ephys: extracellular electrophysiology. An EphysSchema says where a dataset keeps its
// probes and units and what its columns mean; EphysData reads probes, units and time-sorted spikes
// (shared cache, or computed in the browser); UnitView is the shared model of which units are shown,
// in what order and colour, and which are selected; the UI shows it (UnitsTable, UnitDetails, raster lane).
export { EphysData } from "./ephys-data";
export { resolveSchema, COMMON_METRICS, f0, f2, f3, pct, type EphysSchema, type Schema, type UnitSet, type MetricInfo, type Fmt } from "./schema";
export { Probes, Units, type Probe, type Unit, type Channel, type Trajectory } from "./ephys";
export { ChunkedSpikes, type SpikeManifest, type SpikeChunk, type SpikeSource, type SpikeLocator } from "./spikes";
export { computeSpikesByTime, VERSION as SPIKES_BY_TIME_VERSION } from "./spikes-by-time";
export { UnitView, unitColor, type SortKey } from "./unit-view";
export { makeEphysLanes } from "./ephys-lanes";
export { UnitsTable, UnitDetails, useUnitView, spikeTrain, useSpikeTrain, type AlignEvents } from "./units-ui";
