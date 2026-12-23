import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcMainPath = path.join(root, 'src', 'main.js');
const featuresEntry = path.join(root, 'src', 'features', 'index.js');
const outfile = path.join(root, 'main.js');

let mainSrc = fs.readFileSync(srcMainPath, 'utf8');

if (fs.existsSync(featuresEntry) && mainSrc.includes('// @fork-features')) {
  const result = await esbuild.build({
    entryPoints: [featuresEntry],
    bundle: true,
    write: false,
    platform: 'neutral',
    format: 'iife',
    globalName: 'FORK_FEATURES',
    target: 'es2020',
    external: ['obsidian'],
    charset: 'ascii',
    logLevel: 'silent',
  });
  const bundled = result.outputFiles[0].text.trim();
  mainSrc = mainSrc.replace('// @fork-features', bundled);
}

fs.writeFileSync(outfile, mainSrc, 'utf8');

for (const required of ['main.js', 'manifest.json', 'styles.css']) {
  const full = path.join(root, required);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    throw new Error(`Build verification failed: missing or empty ${required}`);
  }
}
console.log('Build verified: main.js, manifest.json, styles.css');
