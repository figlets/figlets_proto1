# @figlets/layout

Theme and layout primitives (panels, split panes, tabs, a stage with overlays and a dock, cards), info and settings buttons, a loading list, and "Show more" opt-in elements. Importing this package loads theme.css; put class="fg-root" on the app's root for the base look.

## Use

```tsx
<SplitPane direction="row" sizes={[0.6, 0.4]} storageKey="main">
  <StageWithOverlays stage={<Scene3D>…</Scene3D>} topRight={<ShowMore elements={els} items={[…]} />} />
  <Panel title="Units" flush actions={<SettingsButton settings={view.settings} />}>…</Panel>
</SplitPane>

<BatchView run={run} link={(job) => `./?session=${job.id}`} />   // a BatchRun's progress
```

Seen in: all examples. Every export, with props: [docs/catalog.md](../../docs/catalog.md#layout-theme-and-primitives).
