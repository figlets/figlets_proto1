# @figlets/about

"About this experiment" panels.

```
<AboutButton about>          a link (and key A) that opens the panel; `about` may be a promise
<AboutPanel about open>      the modal itself
AboutSection / About         text, rows, links, tags, marked items with details
dataNotes([[kind, text]])    "Notes about this data": corrected / assumed / inferred / not shown / read
nwbAboutSections(session)    "This session", "The dataset", "Papers and resources", "Cite" (DANDI + NWB metadata)
encoreDataset / encoreLink / encoreAboutSections   a link to Encore Science's record for the dataset (nothing copied)
```

## Use

```tsx
<AboutButton about={(async () => ({ title: "About this experiment", sections: [
  { heading: "The experiment", text: ["…"] },
  ...encoreAboutSections(await encoreDataset("dandi", S.dandiset)),
  dataNotes([["corrected", "The epochs table stores milliseconds; converted to seconds."]]),
  ...await nwbAboutSections(S),
] }))()} />
```

Seen in: examples/amygdala-sleep, examples/ibl-session. Every export, with props: [docs/catalog.md](../../docs/catalog.md#about).
