// Build every example and assemble the static site: the gallery is the landing page (site/), and
// each full example is in site/<example>/ (the gallery links to them). site/gallery/ redirects to
// the root for old links. Used by the Pages workflow; run it locally with `npm run build:site`,
// then serve site/ to check.
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const site = join(root, "site");
const LANDING = "gallery";
const examples = readdirSync(join(root, "examples")).filter((d) => existsSync(join(root, "examples", d, "package.json"))).sort();
if (!examples.includes(LANDING)) throw new Error(`examples/${LANDING} is missing`);

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
for (const name of examples) {
  console.log(`building ${name}`);
  execSync(`npm run build -w examples/${name}`, { cwd: root, stdio: "inherit" });
  const dist = join(root, "examples", name, "dist");
  if (name === LANDING) cpSync(dist, site, { recursive: true });
  else {
    if (existsSync(join(site, name))) throw new Error(`site/${name} would overwrite part of the ${LANDING}`);
    cpSync(dist, join(site, name), { recursive: true });
  }
}
// the gallery used to live at /gallery/: send those links to the root (keeping the #/view)
mkdirSync(join(site, LANDING), { recursive: true });
writeFileSync(join(site, LANDING, "index.html"), `<!doctype html>
<meta charset="utf-8">
<title>figlets gallery</title>
<script>location.replace("../" + location.hash);</script>
<a href="../">The gallery has moved to the site's front page.</a>
`);
writeFileSync(join(site, ".nojekyll"), "");
console.log(`site/ ready: ${LANDING} at the root; ${examples.filter((e) => e !== LANDING).join(", ")} in subfolders`);
