// Colours for categories (regions, units, conditions) on the dark theme.
export const PALETTE = ["#5ec2ff", "#ff9a5e", "#57e389", "#c6a8ff", "#ffd36b", "#ff7fa0", "#7fd8ff", "#b5e27a", "#e8a3ff", "#9cc2ff"];
const assigned = new Map<string, string>();
/** a distinct colour per name, in order of first use ("" → grey); stable for the page's lifetime */
export function categoricalColor(name: string) {
  if (!name) return "#9aa7b8";
  let c = assigned.get(name);
  if (!c) { c = PALETTE[assigned.size % PALETTE.length]; assigned.set(name, c); }
  return c;
}
