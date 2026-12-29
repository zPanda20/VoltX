/**
 * Many winters in a row with made-up results, to see how the driver market behaves. A few seconds.
 *   npx tsx scripts/market.ts              40 careers of 20 seasons
 *   npx tsx scripts/market.ts --seasons 8
 */
import { fileURLToPath } from 'node:url';
import { DRIVERS, SEATS, type Driver } from '../data/drivers.ts';
import { makeOf, MAKES } from '../data/makes.ts';
import { chance, strength } from '../src/season/careers.ts';
import { seasonAfter, winterOf } from '../src/season/market.ts';
import { driverIn, newSeason, ROUNDS, teamTable, type RoundResult, type Season } from '../src/season/season.ts';

/** A season's results without racing: speed counts, and luck counts about twice as much, as in the real races. */
export function madeUp(season: Season): RoundResult[] {
  return ROUNDS.map((_, round) => {
    const score = new Map(season.seats.map((id) => {
      const luck = [1, 2, 3].reduce((sum, n) => sum + chance(season.seed, `made-up/${round}/${id}/${n}`), 0) - 1.5;
      return [id, strength(driverIn(season, id)) + 9 * luck];
    }));
    const classified = [...season.seats].sort((a, b) => score.get(b)! - score.get(a)!);
    return { classified, out: [], pole: classified[Math.floor(chance(season.seed, `pole/${round}`) * 6)]!, fastest: classified[0]! };
  });
}

/** The season that comes after this many winters. */
export function later(season: Season, winters: number): Season {
  for (let i = 0; i < winters; i++) season = seasonAfter(winterOf({ ...season, rounds: madeUp(season) }));
  return season;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--seasons');
  const seasons = at < 0 ? 20 : Number(process.argv[at + 1]);
  const careers = 40;
  const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const show = (drivers: readonly Driver[]) => {
    const pace = drivers.map((d) => d.ratings.pace);
    return `pace ${mean(pace).toFixed(1)} +- ${Math.sqrt(mean(pace.map((p) => (p - mean(pace)) ** 2))).toFixed(1)}, from ${Math.min(...pace)} to ${Math.max(...pace)}, consistency ${mean(drivers.map((d) => d.ratings.consistency)).toFixed(1)}, aggression ${mean(drivers.map((d) => d.ratings.aggression)).toFixed(1)}, age ${mean(drivers.map((d) => d.age)).toFixed(1)}`;
  };
  console.log(`At the start: ${show(SEATS.map((s) => DRIVERS.find((d) => d.id === s.driver)!))}`);
  const moved: number[][] = Array.from({ length: seasons }, () => []);
  const lost: number[] = [];
  const retired: number[] = [];
  const fields: Driver[][] = Array.from({ length: seasons }, () => []);
  const titles = new Map(MAKES.map(({ id }) => [id, 0]));
  const again: number[] = [];
  for (let career = 0; career < careers; career++) {
    let season = newSeason(1 + career * 1000, null, {}, {});
    let last = '';
    for (let year = 0; year < seasons; year++) {
      const done = { ...season, rounds: madeUp(season) };
      const team = teamTable(done)[0]!.id;
      titles.set(team, titles.get(team)! + 1);
      again.push(Number(team === last));
      last = team;
      season = seasonAfter(winterOf(done));
      moved[year]!.push(season.moves.filter((m) => m.how === 'moved' && m.from && m.to).length);
      lost.push(season.moves.filter((m) => m.how === 'moved' && !m.to).length);
      retired.push(season.moves.filter((m) => m.how === 'retired').length);
      fields[year]!.push(...season.seats.map((id) => driverIn(season, id)));
    }
  }
  for (const year of [0, 1, 4, 9, 19, 49].filter((y) => y < seasons)) console.log(`After ${year + 1} winters: ${show(fields[year]!)}; ${mean(moved[year]!).toFixed(1)} of 24 changed team`);
  console.log(`In a winter: ${mean(moved.flat()).toFixed(1)} change team, ${mean(lost).toFixed(1)} lose their seat, ${mean(retired).toFixed(1)} with a seat retire`);
  console.log(`The teams' champion wins again: ${(100 * mean(again)).toFixed(0)}%`);
  console.log(`Titles: ${[...titles].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${makeOf(id).name} ${n}`).join(', ')}`);
}
