// Ephys in the 3D scene, as r3f components inside <Scene3D>:
//   <ProbeView>   chosen probes stood upright, spikes and/or a signal (raw voltage, LFP) flying in
// The layer is built once; callbacks are read through a ref, so they may change every render.
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { StageLayer, type CameraView } from "@figlets/scene3d";
import type { EphysData } from "./ephys-data";
import type { UnitView } from "./unit-view";
import { ProbeViewLayer } from "./flythrough/probe-view";
import { rawApSpec, type SignalSpec } from "./flythrough/raw-source";

export type ProbeViewProps = {
  ephys: EphysData;
  view: UnitView;
  /** what streams onto the sites (default: the raw AP band from the session's raw file) */
  signal?: SignalSpec;
  /** a region's colour (default grey) */
  regionColor?: (acr: string) => string;
  /** where it stands and its size in the scene (default: beside the IBL rig, scale 1) */
  placement?: { pos: THREE.Vector3; scale?: number };
  /** a probe's name on its toggle and panel (e.g. with a measured value) */
  probeLabel?: (probe: string) => string;
  /** which probes to show at first (default: the first) */
  initialShown?: () => Promise<string[]>;
  /** hide it without losing its state */
  visible?: boolean;
  onLayer?: (pv: ProbeViewLayer | null) => void;
};

export function ProbeView(p: ProbeViewProps) {
  const ref = useRef(p); ref.current = p;
  const { ephys: S, view, signal } = p;
  const pv = useMemo(() => {
    const sig = signal ?? rawApSpec(async () => S.session.assets.raw?.asset_id, S.session.dandiset);
    const pv = new ProbeViewLayer(sig, S.probes, S.units, S.spikes, view, (acr) => ref.current.regionColor?.(acr) ?? "#9aa7b8", () => Promise.resolve(), S.schema.key);
    pv.probeLabel = (probe) => ref.current.probeLabel?.(probe) ?? probe;
    pv.initialShown = () => ref.current.initialShown?.() ?? Promise.resolve(null as unknown as string[]);
    // spikes are shown here only if they're precomputed; computing them is the Spikes element's job
    pv.wantSpikes = async () => {
      if (S.spikes.ready || S.spikes.state.status === "loading" || S.spikesCache === "checking") return;
      if (await S.checkSpikesCached()) { if (S.spikes.state.status === "absent") { await S.spikes.reload(); S.units.reload(); } else S.units.load(); }
    };
    pv.spikesStatus = () => S.spikesCache === "checking" ? "checking the shared cache for spikes…"
      : S.spikes.ready ? null : S.spikesCache === "missing" || S.spikes.state.status === "absent" ? "spikes aren't precomputed for this session yet" : null;
    return pv;
  }, [S, view, signal]);
  useEffect(() => { const pl = ref.current.placement; if (pl) pv.place(pl.pos, pl.scale); }, [pv, p.placement]);
  useEffect(() => { pv.visible = p.visible !== false; }, [pv, p.visible]);
  useEffect(() => { ref.current.onLayer?.(pv); return () => ref.current.onLayer?.(null); }, [pv]);
  return <StageLayer layer={pv} />;
}

/** A camera view that frames the shown probes (recompute it when the chosen probes change). */
export function probeViewFrame(pv: ProbeViewLayer): CameraView {
  // stand back in proportion to the shanks' length and the row of panels
  const k = pv.scale, c = pv.center(), n = Math.max(1, pv.shown.length), back = (pv.shankLength * 1.3 + (n - 1) * pv.gap * 0.5) * k;
  // more frontal with several panels, so one panel's incoming traces don't run behind the next
  const side = n > 1 ? 0.55 : 1;
  return {
    pos: c.clone().add(new THREE.Vector3(back * side, 8 * k, back * (n > 1 ? 1.25 : 1))),
    target: c.clone().add(new THREE.Vector3(-1 * k, 0, -9 * k * Math.min(1, Math.max(0.4, pv.shankLength / 23)))),
    label: "Probe view",
  };
}
