// Copies public-safe docs from the repository into public/ so the website's Docs page shows what is in the repo.
// The 3D build guide goes to /guide/, markdown docs to /docs/. Runs before every build.
// The reference PDFs (docs/reference) are NOT copied: they have names and older plans, so they stay in the private repo.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const pub = join(here, "..", "public");

rmSync(join(pub, "guide"), { recursive: true, force: true });
rmSync(join(pub, "docs"), { recursive: true, force: true });
mkdirSync(join(pub, "guide"), { recursive: true });
mkdirSync(join(pub, "docs"), { recursive: true });

const guide = join(repo, "prototype", "Dual-Angle Turbidity Prototype.html");
if (existsSync(guide)) cpSync(guide, join(pub, "guide", "index.html"));

const docs = {
  "roadmap.md": join(repo, "docs", "3D_Explorer_Roadmap.md"),
  "simulator.md": join(repo, "simulator", "README.md"),
  "prototype.md": join(repo, "prototype", "README.md"),
};
for (const [name, src] of Object.entries(docs)) if (existsSync(src)) cpSync(src, join(pub, "docs", name));
console.log("copied guide and docs into public/");
