/**
 * How the cars get away from the grid, and how much they race side by side after that.
 *
 *   npx tsx scripts/starts.ts --track marrakesh --races 40
 *
 * A pair is side by side when the two overlap along the road and are in different lanes across it.
 */
import { createRace, createRaceContext, initPhysics, step, Track, type Race } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
import { PARC } from '../tracks/parc.ts';

const TRACKS = { monaco, bern, tempelhof, 'tempelhof-clockwise': tempelhofClockwise, ...Object.fromEntries(Object.entries(PARC).map(([id, { def }]) => [id, def])) };
const arg = (name: string, usual: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1]! : usual);
const track = TRACKS[arg('--track', 'monaco') as keyof typeof TRACKS];
const races = Number(arg('--races', '40'));
const from = Number(arg('--from', '1'));
const laps = Number(arg('--laps', '3'));

const { length } = config.vehicle;
/** Different lanes: at least this far apart across the road (m). */
const ACROSS = 1.4;

/** Cars that have another one beside them right now. */
function beside(race: Race<StreetCar, StreetRace>): number {
  const on = race.cars.filter((c) => c.path !== 'pit' && c.state === 'drive' && !c.finished);
  let n = 0;
  for (const a of on) if (on.some((b) => b !== a && b.path === a.path && Math.abs(b.progress - a.progress) < length && Math.abs(b.d - a.d) >= ACROSS)) n++;
  return n;
}

// Try other numbers without editing the file: --set energy.yieldSpare=0.02,battle.beaten=5
for (const pair of arg('--set', '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  const [block, name] = key!.split('.');
  (config as unknown as Record<string, Record<string, number>>)[block!]![name!] = Number(value);
}
await initPhysics();
const ctx = createRaceContext(new Track(track), street);
const MARKS = [3, 6, 10, 15, 20, 30];
const sums = { at: MARKS.map(() => 0), moved10: 0, movedLap: 0, best: 0, worst: 0, lap1Contacts: 0, lap1Out: 0, lap1Spins: 0, later: 0, laterSamples: 0, spells: [] as number[], lap1Overtakes: 0, laterOvertakes: 0, ms20: 0 };
for (let seed = from; seed < from + races; seed++) {
  const race: Race<StreetCar, StreetRace> = createRace(ctx, standInSetup(seed, laps), { frames: 'none' });
  const n = race.cars.length;
  let lapOne = true;
  const since = race.cars.map(() => 0);
  let got10 = false;
  while (!race.finished && race.tick < 60 * 60 * 10) {
    for (const e of step(race).events) {
      if (e.type === 'lap' && e.value === 2 && lapOne) {
        lapOne = false;
        const gains = race.cars.map((c) => c.idx - race.positionOf(c.idx));
        sums.movedLap += gains.filter((g) => g !== 0).length;
        sums.best += Math.max(...gains);
        sums.worst += Math.min(...gains);
      }
      if (e.type === 'overtake') sums[lapOne ? 'lap1Overtakes' : 'laterOvertakes']++;
      if (lapOne && e.type === 'contact') sums.lap1Contacts++;
      if (lapOne && e.type === 'spin') sums.lap1Spins++;
      if (lapOne && e.type === 'failure' && e.note === 'retired') sums.lap1Out++;
    }
    const t = race.t - race.startTime;
    MARKS.forEach((m, i) => {
      if (Math.abs(t - m) < 1 / 120) sums.at[i]! += beside(race);
    });
    if (!got10 && t >= 10) {
      got10 = true;
      sums.moved10 += race.cars.filter((c) => race.positionOf(c.idx) !== c.idx).length;
    }
    if (race.tick % 6 === 0 && t > 0) {
      if (!lapOne) {
        sums.later += beside(race);
        sums.laterSamples++;
      }
      // How long one car stays beside another.
      const on = race.cars.filter((c) => c.path !== 'pit' && c.state === 'drive' && !c.finished);
      for (const a of race.cars) {
        const now = on.includes(a) && on.some((b) => b !== a && Math.abs(b.progress - a.progress) < length && Math.abs(b.d - a.d) >= ACROSS);
        if (now) since[a.idx]! += 0.1;
        else if (since[a.idx]! > 0) {
          if (since[a.idx]! >= 0.3) sums.spells.push(since[a.idx]!);
          since[a.idx] = 0;
        }
      }
    }
  }
  void n;
}
const per = (x: number) => (x / races).toFixed(1);
const spells = sums.spells.sort((a, b) => a - b);
console.log(`\n${races} races of ${laps} laps at ${track.name}, ${street.id} ${street.version}\n`);
console.log('| Measure | Result |\n|---|---|');
MARKS.forEach((m, i) => console.log(`| Cars side by side ${m} s after the lights | ${per(sums.at[i]!)} |`));
console.log(`| Cars not in their grid place after 10 s | ${per(sums.moved10)} |`);
console.log(`| Cars not in their grid place after lap 1 | ${per(sums.movedLap)} |`);
console.log(`| Most places gained on lap 1 | ${per(sums.best)} |`);
console.log(`| Most places lost on lap 1 | ${per(-sums.worst)} |`);
console.log(`| Overtakes on lap 1 | ${per(sums.lap1Overtakes)} |`);
console.log(`| Contacts on lap 1 | ${per(sums.lap1Contacts)} |`);
console.log(`| Spins on lap 1 | ${per(sums.lap1Spins)} |`);
console.log(`| Retired on lap 1 | ${(sums.lap1Out / races).toFixed(2)} |`);
console.log(`| Cars side by side after lap 1, on average | ${(sums.later / Math.max(1, sums.laterSamples)).toFixed(2)} |`);
console.log(`| Overtakes a lap after lap 1 | ${(sums.laterOvertakes / races / (laps - 1)).toFixed(1)} |`);
console.log(`| Time side by side: median, 90% (s) | ${(spells[spells.length >> 1] ?? 0).toFixed(1)}, ${(spells[Math.floor(spells.length * 0.9)] ?? 0).toFixed(1)} |`);
console.log(`| Side-by-side spells a race | ${per(spells.length)} |`);
