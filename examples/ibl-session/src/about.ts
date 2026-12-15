// "About this experiment" for an IBL session: the task in plain words (with numbers from this
// session where they're loaded) and what the stage shows and plays. The dataset and session
// metadata sections come from nwbAboutSections() after these.
import type { AboutSection } from "@figlets/about";
import type { IblSession } from "./data";

export function aboutIbl(S: IblSession): AboutSection[] {
  const T = S.trials, c = T.cols;
  const contrasts = T.ready ? [...new Set(Array.from(c.contrast, (x) => Math.round(x * 10000) / 100))].sort((a, b) => b - a) : [];
  const correct = T.ready ? Array.from(c.rewarded).filter(Boolean).length : 0;
  return [
    {
      heading: "The experiment",
      text: [
        "The International Brain Laboratory's decision-making task. A head-fixed mouse rests its front paws on a small wheel in front of a screen. On each trial, after the wheel has been held still for a moment, a Gabor patch (a striped grating) appears on the left or the right of the screen together with a 5 kHz go-cue tone. The mouse turns the wheel to move the patch to the centre of the screen.",
        "A correct choice brings the patch to the centre and earns a drop of water from the spout. A wrong choice moves the patch outward, away from the centre, and is followed by a burst of white noise and a time-out.",
        `The patch varies in contrast${contrasts.length ? ` (in this session: ${contrasts.map((x) => `${x}%`).join(", ")})` : ""}; at 0% there is nothing to see and the mouse can only guess. The side is drawn from a prior that changes in blocks: the first 90 trials are unbiased, after which blocks alternate in which the stimulus appears on the left 80% or 20% of the time. Mice learn to use this prior, especially on low-contrast trials.`,
        "After the task, most sessions end with a passive phase: spontaneous activity in front of a grey screen, then a replay of the task's stimuli (Gabor patches, tones, noise and valve clicks) without any reward contingency.",
        "Neural activity is recorded with one or two Neuropixels probes, whose channels are placed in the Allen mouse brain atlas from histology. Video of the face and paws gives pose, licks, pupil diameter and face motion.",
      ],
      rows: T.ready ? [["this session", `${T.length} trials · ${correct} correct (${Math.round((100 * correct) / Math.max(1, T.length))}%)`]] : undefined,
    },
    {
      heading: "What you see and hear",
      rows: [
        ["rig", "a stylized mouse on the wheel; the wheel turns with the measured wheel angle, and the patch moves on the screen in closed loop with it, at its real contrast"],
        ["task sounds", "the go cue (5 kHz) and error noise from the speaker, the valve click and drip at the spout, a tick at the mouth on each lick, the wheel's rolling, and a soft tone that follows the patch"],
        ["face", "the tongue flicks on each lick and the pupil scales with the measured pupil diameter"],
        ["timeline", "session phases, the block prior, trials (side, contrast, go cue, choice, outcome), wheel, licks, pupil, face motion and passive stimuli; ← → step through trials"],
        ["Show more", "the left-camera video, the brain with the probes and their regions, every unit's spikes (raster, brain, sound), and the probe view with raw voltage; each loads only when switched on"],
        ["sound", "off until you turn it on (the sound button or M); the ▾ beside it opens the mixer"],
      ],
    },
  ];
}
