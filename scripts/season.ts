/**
 * Whole seasons without a picture, qualifying and race of every round, to see how the championships go.
 *   npx tsx scripts/season.ts            one season, on four cores about a minute and a half
 *   npx tsx scripts/season.ts --seeds 4  four of them
 *   npx tsx scripts/season.ts --plain    without the rules a season starts with
 *   npx tsx scripts/season.ts --winters 10  the season after ten winters, with the drivers of that time
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRace, createRaceContext, initPhysics, raceResults, step, Track, type TrackDef } from 'race-manager-3d-engine';
import { makeOf } from '../data/makes.ts';
import { street } from '../rules/street/index.ts';
import { qualify, type StreetSetup } from '../shared/street.ts';
import { TRACKS, trackId } from '../shared/tracks.ts';
import { decided, driverIn, driverTable, eventOf, newSeason, resultOf, ROUNDS, teamTable, type RoundResult, type Season } from '../src/season/season.ts';
import { later } from './market.ts';

const args = process.argv.slice(2);
const number = (name: string, fallback: number) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
const plain = args.includes('--plain');
const empty: RoundResult = { classified: [], out: [], pole: '', fastest: null };
const winters = number('--winters', 0);
const begin = (seed: number): Season => later(plain ? newSeason(seed, null, {}, {}) : newSeason(seed, null, { attackMode: true }, { yellows: true, safetyCar: true, rain: 'any', wear: true }), winters);

if (args.includes('--round')) {
  await initPhysics();
  const at = number('--round', 0);
  const season = { ...begin(number('--seed', 1)), rounds: Array.from({ length: at }, () => empty) };
  const track = new Track(TRACKS[trackId(ROUNDS[at]!.track)].def as TrackDef);
  const { race: session } = qualify(track, eventOf(season));
  (session.setup as StreetSetup).series = season.series;
  const race = createRace(createRaceContext(track, street), session.setup, { frames: 'none' });
  while (!race.finished) step(race);
  console.log(JSON.stringify(resultOf(session.setup.entries.map((e) => e.driver.id), raceResults(race))));
} else {
  const seeds = Array.from({ length: number('--seeds', 1) }, (_, i) => 1 + i * 1000);
  const jobs = seeds.flatMap((seed) => ROUNDS.map((_, round) => ({ seed, round })));
  const found = new Map<string, RoundResult>();
  const work = async (): Promise<void> => {
    for (let job; (job = jobs.shift()); ) {
      const { seed, round } = job;
      const child = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--round', String(round), '--seed', String(seed), ...(plain ? ['--plain'] : []), '--winters', String(winters)], { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      child.stdout.on('data', (part) => (out += part));
      const code = await new Promise((done) => child.on('close', done));
      if (code !== 0) throw new Error(`Round ${round + 1} of season ${seed} failed`);
      found.set(`${seed}/${round}`, JSON.parse(out) as RoundResult);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, work));
  for (const seed of seeds) {
    const season = { ...begin(seed), rounds: ROUNDS.map((_, round) => found.get(`${seed}/${round}`)!) };
    const table = driverTable(season);
    const after = (n: number) => ({ ...season, rounds: season.rounds.slice(0, n) });
    const settled = ROUNDS.findIndex((_, i) => decided(after(i + 1), driverTable(after(i + 1)), 1)) + 1;
    const leaders = ROUNDS.map((_, i) => driverTable(after(i + 1))[0]!.id);
    console.log(`\nSeason ${seed}: ${new Set(season.rounds.map((r) => r.classified[0])).size} winners, ${leaders.filter((id, i) => i > 0 && id !== leaders[i - 1]).length} changes at the top, decided in round ${settled}, ${table.filter((l) => l.points > 0).length} drivers with points, ${(season.rounds.reduce((n, r) => n + r.out.length, 0) / 12).toFixed(1)} cars out a race`);
    console.log(table.slice(0, 8).map((l) => `${driverIn(season, l.id).code} ${l.points} (pace ${driverIn(season, l.id).ratings.pace}, ${l.places[0]} won)`).join(', '));
    console.log(teamTable(season).map((l) => `${makeOf(l.id).name} ${l.points}`).join(', '));
  }
}
