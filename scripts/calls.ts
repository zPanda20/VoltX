/**
 * What a team's energy calls are worth: the average place at the flag of cars that follow a recipe, against the same cars left alone.
 *
 *   npx tsx scripts/calls.ts                                       every recipe below, 40 races at Monaco
 *   npx tsx scripts/calls.ts --track bern --races 20 --from 1001
 *   npx tsx scripts/calls.ts --cars 7,16 --recipes "hold attack,save@4"
 *
 * `attack,save@4` attacks from the start and saves from the beginning of lap 4. One car's finish swings by six places from race to
 * race: under 100 cars a recipe the averages say little.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRace, createRaceContext, initPhysics, raceResults, step, Track, type Race, type RaceContext } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
import { PARC } from '../tracks/parc.ts';

const TRACKS = { monaco, bern, tempelhof, 'tempelhof-clockwise': tempelhofClockwise, ...Object.fromEntries(Object.entries(PARC).map(([id, { def }]) => [id, def])) };
const option = (name: string, usual: string): string => {
  const at = process.argv.indexOf(name);
  return at < 0 ? usual : process.argv[at + 1]!;
};
// Try other numbers without editing the file, as in drama.ts: --set dive.hits=0.4
for (const pair of option('--set', '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  const names = key!.split('.');
  const block = names.slice(0, -1).reduce((at, name) => at[name] as Record<string, unknown>, config as Record<string, unknown>);
  block[names.at(-1)!] = Number(value);
}
const track = option('--track', 'monaco');
if (!Object.hasOwn(TRACKS, track)) throw new Error(`no track ${track}: pick one of ${Object.keys(TRACKS).join(', ')}`);
const races = Number(option('--races', '40'));
const from = Number(option('--from', '1'));
/** Places on the grid, from 0. All of them follow the recipe in the same race. */
const cars = option('--cars', '4,10,16').split(',').map(Number);
const recipes = option('--recipes', 'hold attack,save@3 attack,save@4 attack,hold@4 save,attack@6 save attack').split(' ');
const laps = Number(option('--laps', String(config.race.laps)));

interface Job {
  recipe: string;
  seed: number;
}
interface Followed {
  place: number;
  /** Its place after each lap but the last. */
  places: number[];
  left: number;
  /** Laps done when the battery was empty, or null. */
  emptyAt: number | null;
}

function follow(ctx: RaceContext, { recipe, seed }: Job): Followed[] {
  const race: Race<StreetCar, StreetRace> = createRace(ctx, standInSetup(seed, laps), { frames: 'none' });
  const script = recipe.split(',').map((part) => part.split('@')).map(([call, lap]) => ({ call: call!, lap: Number(lap ?? 1) }));
  const followed = cars.map((idx) => ({ idx, todo: [...script], seen: { place: 0, places: [], left: 0, emptyAt: null } as Followed }));
  // Three minutes a lap is far longer than it takes.
  while (!race.finished && race.tick < 60 * 180 * (laps + 2)) {
    const due = race.t < race.startTime ? [] : followed.filter(({ idx, todo }) => todo[0] && race.cars[idx]!.progress >= (todo[0].lap - 1) * race.lapLength);
    step(race, due.map(({ idx, todo }) => ({ car: idx, type: 'energy', value: todo.shift()!.call })));
    for (const { idx, seen } of followed) {
      const car = race.cars[idx]!;
      if (seen.places.length < laps - 1 && car.progress >= (seen.places.length + 1) * race.lapLength) seen.places.push(race.positionOf(idx) + 1);
      if (car.ext.empty) seen.emptyAt ??= car.progress / race.lapLength;
    }
  }
  const results = raceResults(race);
  for (const { idx, seen } of followed) {
    seen.place = results.findIndex(({ car }) => car === idx) + 1;
    seen.left = race.cars[idx]!.ext.energy;
  }
  return followed.map(({ seen }) => seen);
}

function report(recipe: string, all: Followed[]): void {
  const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / Math.max(1, list.length);
  const place = mean(all.map((one) => one.place));
  const give = Math.sqrt(mean(all.map((one) => (one.place - place) ** 2)) / all.length);
  const empty = all.flatMap(({ emptyAt }) => emptyAt ?? []);
  // A car that is out has no place on a later lap: it counts as last.
  const byLap = Array.from({ length: laps - 1 }, (_, lap) => mean(all.map(({ places }) => places[lap] ?? 24)).toFixed(1)).join(' ');
  console.log(`| ${recipe} | ${place.toFixed(1)} ± ${give.toFixed(1)} | ${byLap} | ${(100 * mean(all.map((one) => one.left))).toFixed(1)}% | ${empty.length} of ${all.length}${empty.length ? `, at ${mean(empty).toFixed(2)} laps` : ''} |`);
}

if (process.send) {
  await initPhysics();
  const ctx = createRaceContext(new Track(TRACKS[track as keyof typeof TRACKS]), street);
  process.on('message', (job: Job) => process.send!({ recipe: job.recipe, cars: follow(ctx, job) }));
  process.send('ready');
} else {
  console.log(`${races} races of ${laps} laps at ${track}, ${street.id} ${street.version}, cars from places ${cars.map((car) => car + 1).join(', ')} on the grid\n`);
  console.log('| Calls | Place at the flag | After each lap | Battery left | Ran dry |\n|---|---|---|---|---|');
  const jobs: Job[] = recipes.flatMap((recipe) => Array.from({ length: races }, (_, i) => ({ recipe, seed: from + i })));
  const done = new Map(recipes.map((recipe) => [recipe, [] as Followed[]]));
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () =>
      new Promise<void>((finish) => {
        const worker = fork(fileURLToPath(import.meta.url), process.argv.slice(2));
        worker.on('message', (message: 'ready' | { recipe: string; cars: Followed[] }) => {
          if (message !== 'ready') {
            const all = done.get(message.recipe)!;
            all.push(...message.cars);
            if (all.length === races * cars.length) report(message.recipe, all);
          }
          if (next < jobs.length) worker.send(jobs[next++]!);
          else {
            worker.kill();
            finish();
          }
        });
        worker.on('exit', (code) => {
          if (code) process.exit(1);
        });
      }),
    ),
  );
}
