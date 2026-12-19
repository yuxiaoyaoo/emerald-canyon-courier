// Emerald Canyon Courier — entry hand-in program (Node 22, standard library
// only). The game itself is the static site under game/ (open
// game/index.html in a desktop browser, or run `node serve.ts`). This
// program copies game/ and screenshots/ to /output — or to
// $MAKEFUN_OUTPUT_DIR outside the grader — and writes dossier.json with
// the kit's vendored buildDossier, byte for byte as the gate rebuilds it.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier text, screenshot count/size, and the game tree's
// file count, total bytes and path length.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Emerald Canyon Courier handed in: dossier.json ${dossier.length} bytes`);
} catch (err) {
  console.error('dossier refused:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
