// Build every example and assemble a static site: site/<example>/ for each, plus a landing page
// listing them (title and description from each example's package.json). Used by the Pages
// workflow; run it locally with `npm run build:site`, then serve site/ to check.
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const site = join(root, "site");
// the gallery first (it shows every feature), then the full examples
const examples = readdirSync(join(root, "examples")).filter((d) => existsSync(join(root, "examples", d, "package.json")))
  .sort((a, b) => (a === "gallery" ? -1 : b === "gallery" ? 1 : a.localeCompare(b)));

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
const cards = [];
for (const name of examples) {
  const dir = join(root, "examples", name);
  console.log(`building ${name}`);
  execSync(`npm run build -w examples/${name}`, { cwd: root, stdio: "inherit" });
  cpSync(join(dir, "dist"), join(site, name), { recursive: true });
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const title = (readFileSync(join(dir, "index.html"), "utf8").match(/<title>(.*?)<\/title>/) ?? [, name])[1];
  cards.push({ name, title, description: pkg.description ?? "" });
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
writeFileSync(join(site, "index.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>figlets examples</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  body { margin: 0; background: #07090d; color: #d6dee8; font: 14px/1.5 Inter, system-ui, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 40px 16px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  p.lead { color: #8a97a8; margin: 0 0 24px; }
  a.card { display: block; padding: 14px 16px; margin-bottom: 10px; border: 1px solid #263040; border-radius: 10px; background: #0d1118; color: inherit; text-decoration: none; }
  a.card:hover { border-color: rgba(127,178,255,0.6); }
  a.card b { color: #7fb2ff; font-weight: 600; }
  a.card.featured { border-color: rgba(127,178,255,0.45); background: #0f1622; padding: 18px 16px; }
  a.card.featured b { font-size: 16px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #7f9ab8; font-weight: 600; margin: 22px 0 8px; }
  a.card span { display: block; color: #8a97a8; font-size: 13px; margin-top: 2px; }
  footer { color: #8a97a8; font-size: 12px; margin-top: 24px; }
</style>
</head>
<body>
<main>
  <h1>figlets examples</h1>
  <p class="lead">Interactive, synchronized views of neuroscience sessions, read straight from DANDI in your browser. Sound is off until you turn it on.</p>
${cards.map((c, i) => `${c.name !== "gallery" && i === 1 ? "  <h2>Full examples</h2>\n" : ""}  <a class="card${c.name === "gallery" ? " featured" : ""}" href="./${c.name}/"><b>${esc(c.title)}</b><span>${esc(c.description)}</span></a>`).join("\n")}
  <footer>Built from the <code>examples/</code> directory of figlets.</footer>
</main>
</body>
</html>
`);
writeFileSync(join(site, ".nojekyll"), "");
console.log(`site/ ready: ${cards.map((c) => c.name).join(", ")}`);
