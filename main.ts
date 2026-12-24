/*
 * Bot Arena entry runner.
 *
 * The grader runs `node main.ts` from an arbitrary working directory, so
 * every input path is resolved relative to this file, never to the cwd.
 * The output directory comes from MAKEFUN_OUTPUT_DIR (falling back to
 * /output); the playable game, its screenshots, and a dossier describing
 * both are written there.
 */
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });

for (const name of ['game', 'screenshots']) {
  const from = join(root, name);
  const to = join(outDir, name);
  cpSync(from, to, { recursive: true });
  console.log(`copied ${name}/ -> ${to}`);
}

const dossier = buildDossier(root, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);
console.log(`wrote ${dossierPath} (${dossier.length} bytes)`);
/* Validate what landed in the output dir before claiming success: the
 * copied game must be playable (index.html present), all four
 * screenshots must have arrived, and the dossier must parse as JSON. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';

if (!existsSync(join(outDir, 'game', 'index.html'))) {
  throw new Error('validation failed: game/index.html missing from output');
}
const shots = readdirSync(join(outDir, 'screenshots')).filter((n) => n.endsWith('.png'));
if (shots.length !== 4) {
  throw new Error(`validation failed: expected 4 screenshots, found ${shots.length}`);
}
const parsed = JSON.parse(readFileSync(dossierPath, 'utf8'));
if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.images)) {
  throw new Error('validation failed: dossier.json has no images array');
}
console.log(
  `validated: game/index.html present, ${shots.length} screenshots, ` +
    `dossier.json parses with ${parsed.images.length} images`,
);
console.log(`done: game, screenshots and dossier.json are in ${outDir}`);
