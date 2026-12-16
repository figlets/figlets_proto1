# @figlets/ephys

Extracellular electrophysiology. An EphysSchema says where a dataset keeps its probes and units and what its columns mean; EphysData reads probes, units and time-sorted spikes (shared cache, or computed in the browser); UnitView is the shared model of which units are shown, in what order and colour, and which are selected; the UI shows it (UnitsTable, UnitDetails, raster lane). A TrialDesign + TrialPsth give trial-aligned PSTHs and selectivity of every unit (TrialAnalysisPanel).

## Use

```tsx
const ephys = new EphysData(session, SCHEMA);
const view = useMemo(() => new UnitView(ephys.units, categoricalColor, () => session.h5, ephys.schema), []);
useUnitView(view);
<UnitsTable view={view} ephys={ephys} />
<UnitDetails view={view} ephys={ephys} alignTo={[{ id: "stim", label: "Stimulus", times: () => stim.times, load: () => stim.load() }]} />
// in <Scene3D>: <ProbeView ephys={ephys} view={view} />

// trial-aligned PSTHs and selectivity of every unit (cached; see docs/recipes.md §8)
const psth = useMemo(() => new TrialPsth(ephys, async () => design), [design]);
<TrialAnalysisPanel psth={psth} view={view} />

// study-wide: summarise each session, pool them into an index (see docs/recipes.md, "Every session at once")
const { files } = summarizeTrialPsth(psth, ephys.units.list, { session: { id, nTrials } });
const index = StudyIndex.fromFiles(buildStudyIndex({ base, add, generation }).files);
index.regionRows({ alpha: 0.01 });   // per region: units passing each test, binomial test against α
```

Seen in: examples/units-dashboard, examples/amygdala-sleep, examples/ibl-session. Every export, with props: [docs/catalog.md](../../docs/catalog.md#ephys).
