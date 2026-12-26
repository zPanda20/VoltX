/**
 * Copies Parc Fermé's ePrix circuits into this folder: each track and its TV cameras, and the code and data that draw it.
 *
 *   npx tsx tracks/parc/sync.ts ../parc-ferme
 *
 * The folders under tracks/parc/ keep Parc Fermé's layout, so the copied files import each other as they do there.
 * Never edit them by hand: change the circuit in Parc Fermé and run this again. The one change made on the way is that
 * data belonging to circuits VoltX doesn't take is left out, so that the page doesn't carry it.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const IDS = ['hong-kong', 'london', 'marrakesh', 'montreal-street', 'new-york', 'paris', 'punta-del-este', 'rome', 'santiago', 'sao-paulo', 'seoul'];
/** Where the drawing starts: what tracks/scenery/parc.ts imports. */
const ENTRIES = ['scenery', 'ground', 'land', 'trackside/boards', 'trackside/horizon', 'trackside/looks', 'trackside/sunset'].map((n) => `client/src/race/${n}.ts`);

const here = import.meta.dirname;
const from = resolve(process.argv[2] ?? join(here, '../../../parc-ferme'));
const commit = execFileSync('git', ['-C', from, 'rev-parse', '--short', 'HEAD']).toString().trim();

for (const folder of ['client', 'rules', 'shared', 'tracks']) rmSync(join(here, folder), { recursive: true, force: true });

const write = (path: string, text: string) => {
  mkdirSync(dirname(join(here, path)), { recursive: true });
  writeFileSync(join(here, path), text);
};
const read = (path: string) => readFileSync(join(from, path), 'utf8');

/** A data file of a circuit, such as tracks/city/rome.json, that isn't one of IDS. */
const unwanted = (path: string) => {
  const id = /^tracks\/(?:\w+\/)?([\w-]+)\.json$/.exec(path)?.[1];
  return id !== undefined && !IDS.includes(id);
};

const seen = new Set<string>();
function copy(path: string): void {
  if (seen.has(path)) return;
  seen.add(path);
  let text = read(path);
  if (path.endsWith('.ts')) {
    text = text.replace(/^(import\s+(?:[^'";]*?\sfrom\s+)?)'(\.[^']*)';/gm, (line, head: string, spec: string) => {
      let target = relative(from, resolve(from, dirname(path), spec));
      if (!existsSync(join(from, target)) || !/\.\w+$/.test(target)) target += '.ts';
      if (unwanted(target)) return `const ${/import\s+(\w+)/.exec(head)![1]} = undefined as any; // ${spec}: not copied`;
      copy(target);
      return line;
    });
  }
  write(path, text);
}

ENTRIES.forEach(copy);
for (const id of IDS) {
  copy(`tracks/${id}.json`);
  copy(`tracks/cameras/${id}.json`);
}
write('COMMIT', `${commit}\n`);
console.log(`${seen.size} files from Parc Fermé ${commit}`);
