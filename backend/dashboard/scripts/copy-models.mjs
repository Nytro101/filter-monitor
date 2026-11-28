// Copies the model report, figures and score tables from ../../models into public/models
// so the website's Models page always shows what is in the repository. Runs before every build.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));

const src = join(here, "..", "..", "..", "models");
const out = join(here, "..", "public", "models");
if (!existsSync(src)) { console.warn("models/ folder not found, skipping"); process.exit(0); }
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "figures"), { recursive: true });
cpSync(join(src, "Model_Report.md"), join(out, "Model_Report.md"));
for (const f of readdirSync(join(src, "figures"))) if (f.endsWith(".png")) cpSync(join(src, "figures", f), join(out, "figures", f));
for (const f of ["real_scores.csv", "sim_scores.csv", "detect_scores.csv", "diagnose_scores.csv", "diagnose_group_importance.csv"])
  cpSync(join(src, "results", f), join(out, f));
console.log("copied model report, figures and scores into public/models");
