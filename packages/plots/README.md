# @figlets/plots

Canvas 2D plots for scientific data that take plain arrays: bars/histograms, time plots with a live playhead, event-aligned rasters + PSTHs, correlograms, scatter, heatmaps; plus the statistics behind them and <CanvasPlot> for custom drawings.

## Use

```tsx
<EventAligned spikes={train} events={stimOnsets} window={0.5} />
<Correlogram a={train} />
<TimePlot v={rate} t0={0} dt={1} />
```

Seen in: examples/units-dashboard. Every export, with props: [docs/catalog.md](../../docs/catalog.md#plots-canvas-2d).
