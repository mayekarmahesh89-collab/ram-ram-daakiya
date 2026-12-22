#!/usr/bin/env node
// B51 static shadow/draw audit (L8 T3 + L2 T6).
// Usage: node tools/shadow-audit.mjs <file.ts> [more files...]
// Fails (exit 1) on any `frustumCulled = false` site whose line does
// not carry a `justified global` reason -- a world-spanning unculled
// mesh is submitted in the main pass every frame and, if it casts,
// vertex-shaded whole in the +-44m shadow pass. Chunk it
// (splitMerged/splitInstanced), bound it (nameAndBound), or justify it.
// Also inventories castShadow=true sites and chunking call sites.
// Static text audit only; runtime numbers come from shadowCensus()
// in chunkMerged.ts via the L8 budget harness / ?debug HUD.
import { readFileSync } from 'node:fs';

let failures = 0;
for (const file of process.argv.slice(2)) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const unculled = [], casters = [], chunked = [], bounded = [];
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (/frustumCulled\s*=\s*false/.test(line) && !line.trimStart().startsWith('//')) {
      const justified = /justified global/.test(line);
      unculled.push(`${at} ${justified ? 'JUSTIFIED' : 'UNJUSTIFIED'} ${line.trim().slice(0, 100)}`);
      if (!justified) failures++;
    }
    if (/castShadow\s*=\s*true/.test(line) && !line.trimStart().startsWith('//'))
      casters.push(`${at} ${line.trim().slice(0, 100)}`);
    if (/splitMerged\(|splitInstanced\(/.test(line) && !/import/.test(line))
      chunked.push(`${at} ${line.trim().slice(0, 100)}`);
    if (/nameAndBound\(/.test(line) && !/import/.test(line))
      bounded.push(`${at} ${line.trim().slice(0, 100)}`);
  });
  console.log(`\n== ${file}`);
  console.log(`-- unculled sites (${unculled.length})`); unculled.forEach(l => console.log('  ' + l));
  console.log(`-- chunked sites (${chunked.length})`); chunked.forEach(l => console.log('  ' + l));
  console.log(`-- bounded sites (${bounded.length})`); bounded.forEach(l => console.log('  ' + l));
  console.log(`-- castShadow=true sites (${casters.length})`); casters.forEach(l => console.log('  ' + l));
}
console.log(failures
  ? `\nFAIL: ${failures} unjustified frustumCulled=false site(s)`
  : '\nPASS: every unculled site is justified');
process.exit(failures ? 1 : 0);
