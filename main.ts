// Lantern Bay Kart Grand Prix — entry builder.
//
// Copies the static game and its screenshots into the output directory the
// grader hands us, then asks the vendored make.fun library to describe
// that output as a dossier. Paths are resolved from this file's own
// location because the grader may run us from any working directory, and
// the output directory is never wiped: we only add our own files to it.
import { chmodSync, copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// Copy a directory tree in sorted order so repeated runs produce the
// same bytes, and relax permissions on everything we write: the source
// tree may be mounted read-only, but the output must stay readable.
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  chmodSync(to, 0o755);
  for (const name of readdirSync(from).sort()) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      copyTree(src, dst);
    } else {
      copyFileSync(src, dst);
      chmodSync(dst, 0o644);
    }
  }
}

mkdirSync(outDir, { recursive: true });
chmodSync(outDir, 0o755);
copyTree(join(here, "game"), join(outDir, "game"));
copyTree(join(here, "screenshots"), join(outDir, "screenshots"));

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
const dossierPath = join(outDir, "dossier.json");
writeFileSync(dossierPath, dossier);
chmodSync(dossierPath, 0o644);
console.log(`lantern-bay: wrote ${dossier.length} dossier bytes to ${dossierPath}`);
