// LANTERN TIDE — entry program (Node 22, erasable TypeScript, no dependencies).
// Copies this repository's game/ and screenshots/ into the output directory
// (default /output, or argv[2]) byte for byte in sorted order, then writes
// dossier.json with the make.fun kit's buildDossier. Deterministic: two runs
// over the same repository produce identical output trees.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot: string = dirname(fileURLToPath(import.meta.url));
const outputDir: string = process.argv[2] || '/output';

function copyTreeSorted(sourceDir: string, targetDir: string): number {
  let copied = 0;
  const entries = readdirSync(sourceDir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  mkdirSync(targetDir, { recursive: true });
  for (const entry of entries) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copied += copyTreeSorted(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      copied += 1;
    } else {
      throw new Error('refusing to copy non-file entry: ' + relative(repoRoot, from));
    }
  }
  return copied;
}

function main(): void {
  for (const required of ['game/index.html', 'screenshots']) {
    if (!existsSync(join(repoRoot, required))) {
      throw new Error('missing required entry file: ' + required);
    }
  }
  if (statSync(outputDir, { throwIfNoEntry: false })?.isDirectory()) {
    for (const stale of ['game', 'screenshots', 'dossier.json']) {
      rmSync(join(outputDir, stale), { recursive: true, force: true });
    }
  }
  mkdirSync(outputDir, { recursive: true });
  const gameFiles = copyTreeSorted(join(repoRoot, 'game'), join(outputDir, 'game'));
  const shots = copyTreeSorted(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));
  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log('LANTERN TIDE: wrote ' + gameFiles + ' game files, ' + shots +
    ' screenshots and dossier.json (' + dossier.length + ' bytes) to ' + outputDir);
}

main();
