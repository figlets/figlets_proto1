# @figlets/plots

Canvas 2D plots for scientific data that take plain arrays: bars/histograms, time plots with a live playhead, event-aligned rasters + PSTHs, correlograms, scatter, heatmaps; plus the statistics behind them and <CanvasPlot> for custom drawings.

## Use

```tsx
<EventAligned spikes={train} events={stimOnsets} window={0.5} />
<Correlogram a={train} />
<TimePlot v={rate} t0={0} dt={1} />
<SplitAligned spikes={train} events={stimOnPerTrial} window={[-0.5, 1]} groups={[{ label: "left", color: "#5ec2ff", trials: leftTrials }, { label: "right", color: "#ff9a5e", trials: rightTrials }]} />
<PsthLines traces={[{ label: "VISp", color, mean, sem }]} t0={-0.5} binS={0.02} unit="z" zero />
binomialSf(sig, n, 0.01);   // are more than 1% of n units selective, beyond chance?
```

Seen in: examples/units-dashboard, examples/ibl-session (trial analysis), the gallery's "Trial analysis" view. Every export, with props: [docs/catalog.md](../../docs/catalog.md#plots-canvas-2d).
