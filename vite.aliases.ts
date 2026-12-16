// The workspace packages, resolved straight to their sources (shared by every example's vite.config.ts
// and by vitest.config.ts). Add a package here and in tsconfig.base.json "paths".
import { fileURLToPath } from "node:url";

export const PACKAGES = ["core", "nwb", "derived-cache", "layout", "timeline", "plots", "scene3d", "audio", "ephys", "apparatus", "about", "study"];
const src = (name: string) => fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url));
export const aliases = Object.fromEntries(PACKAGES.map((n) => [`@figlets/${n}`, src(n)]));
/** packages Vite must not pre-bundle (h5wasm ships its own wasm; ours are sources) */
export const excludeFromPrebundle = ["h5wasm", ...Object.keys(aliases)];
