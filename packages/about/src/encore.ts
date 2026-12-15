// @session-stage/encore: what Encore Science (https://encorescience.org) found when it tested a
// paper's claims on a dataset. Encore's agents write each paper's key findings as claims, test them
// on the deposited data, and have an independent agent verify the outcome; they also record what is
// wrong with or missing from the data. Its registry is public (records CC0); this reads the
// per-dataset JSON and turns it into "About this experiment" sections.
//
//   const rec = await encoreDataset("dandi", "000061");   // null when the dataset isn't in the registry
//   app.setAbout({ ..., sections: [...mine, ...encoreAboutSections(rec), ...metadata] });
import type { AboutSection } from "./types";

export const ENCORE = "https://encorescience.org";
/**
 * The site's JSON isn't readable from other origins (no CORS header), but the site is published from
 * the registry's gh-pages branch, whose raw files are: read that copy, then the site as a fallback.
 */
const SOURCES = ["https://raw.githubusercontent.com/encorescience/encore-registry/gh-pages", ENCORE];
export type Outcome = "reproduced" | "partially_reproduced" | "not_reproduced" | "blocked";

export type EncoreClaim = {
  claim: string; statement: string; outcome: Outcome; blocked_by?: string | null; notes?: string; source?: string;
};
export type EncoreAttempt = {
  id: string; paper?: string; paper_title?: string; date?: string; tier?: string; summary?: string; description?: string;
  dataset_version?: string; entry?: string; deprecated?: string;
  outcomes?: EncoreClaim[];
  /** what the attempt found wrong with or missing from the data */
  findings?: EncoreFinding[];
  notebooks?: { path: string; title?: string; executed?: string }[];
};
export type EncoreFinding = { kind?: string; statement?: string; status?: string };
export type EncoreDataset = {
  dataset: { archive: string; id: string; label: string };
  page: string;
  outcome_counts?: Partial<Record<Outcome, number>>;
  attempts?: EncoreAttempt[];
  caution?: string;
};

const records = new Map<string, Promise<EncoreDataset | null>>();
/** The registry's record for a dataset (e.g. ("dandi", "000061")), or null if it has none or can't be read. */
export function encoreDataset(archive: string, id: string): Promise<EncoreDataset | null> {
  const key = `${archive}/${id}`;
  let p = records.get(key);
  if (!p) {
    p = (async () => {
      for (const base of SOURCES) {
        const r = await fetch(`${base}/api/datasets/${key}.json`).catch(() => null);
        if (r?.ok) return (await r.json()) as EncoreDataset;
        if (r?.status === 404) return null;   // not in the registry
      }
      return null;
    })();
    records.set(key, p);
  }
  return p;
}

export const OUTCOME: Record<Outcome, { mark: string; label: string; color: string }> = {
  reproduced: { mark: "✓", label: "reproduced", color: "#57e389" },
  partially_reproduced: { mark: "◐", label: "partially", color: "#ffd36b" },
  not_reproduced: { mark: "✕", label: "not reproduced", color: "#ff7a7a" },
  blocked: { mark: "⊘", label: "blocked", color: "#8b97a8" },
};
const BLOCKED: Record<string, string> = {
  dataset_missing: "data missing from the dataset", data_missing: "data missing from the dataset", methods_underspecified: "methods underspecified",
  metadata_insufficient: "metadata insufficient", too_large: "too large to analyse", method_unavailable: "method cannot be run here",
};
const human = (s: string) => s.replace(/_/g, " ");

/**
 * Sections for the About panel: what Encore concluded (summary and counts), each claim with its
 * outcome (click for the reasoning), and the findings about the data. Empty when there is no record.
 */
export function encoreAboutSections(rec: EncoreDataset | null): AboutSection[] {
  if (!rec?.attempts?.length) return [];
  const live = rec.attempts.filter((a) => !a.deprecated);
  const A = (live.length ? live : rec.attempts).slice().sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0];
  const claims = A.outcomes ?? [];
  const count = (o: Outcome) => claims.filter((c) => c.outcome === o).length;
  const order: Outcome[] = ["reproduced", "partially_reproduced", "not_reproduced", "blocked"];
  const page = `${ENCORE}/${rec.page}`;
  const out: AboutSection[] = [{
    heading: "Do the data support the paper? (Encore Science)",
    text: [
      `Encore Science tested ${A.paper_title ? `the claims of “${A.paper_title}”` : "the paper's claims"} on this dataset${A.dataset_version ? ` (version ${A.dataset_version})` : ""}${A.date ? `, ${A.date}` : ""}${A.tier === "agent_verified" ? ", checked by an independent verifier agent" : ""}.`,
      ...(A.summary ? [A.summary] : []),
      rec.caution ?? "A failure to reproduce is not a finding that the paper is wrong. It may be a failure of the attempt.",
    ],
    tags: order.filter((o) => count(o)).map((o) => `${OUTCOME[o].mark} ${count(o)} ${OUTCOME[o].label}`),
    more: { label: "The full record on encorescience.org (notebook, reasoning, transcripts)", href: page },
  }];
  if (claims.length) out.push({
    heading: `The claims tested (${claims.length})`,
    items: claims.slice().sort((a, b) => order.indexOf(a.outcome) - order.indexOf(b.outcome)).map((c) => ({
      mark: `${OUTCOME[c.outcome]?.mark ?? "?"} ${OUTCOME[c.outcome]?.label ?? human(c.outcome)}`, markColor: OUTCOME[c.outcome]?.color,
      text: c.statement,
      detail: [c.blocked_by ? `Blocked: ${BLOCKED[c.blocked_by] ?? human(c.blocked_by)}.` : "", c.notes ?? "", c.source ? `(Paper: ${c.source})` : ""].filter(Boolean).join(" "),
    })),
  });
  const F = (A.findings ?? []).filter((f) => f.statement);
  if (F.length) out.push({
    heading: `Findings about the data (${F.length})`,
    items: F.map((f) => {
      const text = f.statement!.replace(/^New in this attempt\.\s*/, "").replace(/#\s*$/, "");
      const first = text.match(/^.*?[.!?](\s|$)/)?.[0]?.trim() ?? text;   // the first sentence; the rest opens on click
      return { mark: human(f.kind ?? "finding"), markColor: "#7fb2ff", text: first, detail: text.length > first.length + 2 ? text : undefined };
    }),
  });
  return out;
}
