// Lantern Tide hand-in program (Node 22).
// Copies game/ and screenshots/ from this repository to the output
// directory and writes dossier.json with the kit's buildDossier, exactly
// as the competition requires. MAKEFUN_OUTPUT_DIR stands in for /output
// when running outside the grader.

import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

for (const part of ["game", "screenshots"]) {
  const src = join(root, part);
  if (!existsSync(src)) {
    throw new Error(`main.ts: missing ${part}/ beside main.ts`);
  }
}

mkdirSync(out, { recursive: true });
for (const part of ["game", "screenshots"]) {
  const dest = join(out, part);
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(root, part), dest, { recursive: true });
}

const dossier = buildDossier(root, {
  text_max_bytes: 900_000,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, "dossier.json"), dossier);
if (dossier.length > 1_572_864) {
  throw new Error(`main.ts: dossier.json is ${dossier.length} bytes, over the 1.5 MiB cap`);
}
console.log(`Lantern Tide: game/, screenshots/ and dossier.json (${dossier.length} bytes) written to ${out}`);
