# @figlets/study

A study-wide trial analysis: a batch job that summarises every session of a dataset in the browser into the shared cache (resumable; a dry run without an upload key), a study page that explores the summaries (how many units pass each test, per region and per session, pooled PSTHs, units in the brain) with links back to the sessions, and the banner that opens a session from it.

## Use

```tsx
const STUDY: StudyConfig = { key: "tones", title: "Auditory cortex", dandiset: "000986", designVersion: 1, spikeSet: "spikes-by-time", listSessions };

// batch.html: open a session and read what the design needs; the package does the rest
const prepare: Prepare = async (ctx, t) => {
  const S = new MySession(ctx.job.meta.id); t.onClose(() => S.h5?.close());
  const st = ctx.stage("open", "Open the NWB file"); await t.abortable(S.open()); st.done();
  await t.follow(S.trials, ctx.stage("trials", "Read the trials"));
  return { ephys: S.ephys, design: myDesign(S), info: { id: S.sessionId, nTrials: S.trials.length } };
};
<StudyBatchPage config={STUDY} prepare={prepare} reads="the trials and the spike times" />

// study.html
<StudyPage config={STUDY} atlas={atlas /* optional: the brain view */} about="what the tests are" />

// the session page
const link = readStudyLink();   // at load
const fromStudy = useStudyLink(link, { ephys, view, psth, analysisOn });
{fromStudy.banner && <StudyLinkBanner link={link} design={design} onOpen={...} onDismiss={fromStudy.dismiss} />}
```

Seen in: examples/ibl-session, examples/auditory-cortex. Every export: [docs/catalog.md](../../docs/catalog.md#study-every-session-at-once). The steps: [docs/recipes.md](../../docs/recipes.md), "Every session at once".
