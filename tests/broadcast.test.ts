import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, standingsAt, step, Track, type DriverDef, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import { street } from '../rules/street/index.ts';
import { lapsOf, nextSession, qualifying, type EventSetup, type QualifyingLap } from '../shared/street.ts';
import { LiveRace } from '../src/race/live.ts';
import { COAST_SHOWN, doingWords, holdCoast, resultRows, timedResultRows, timedRows, towerRows } from '../src/race/rows.ts';
import { CAPTION, CaptionQueue, captionFor, gapWords, lapWords, raceWords, timedCaptionFor } from '../src/race/story.ts';
import { standInSetup, standInTrack } from '../src/viewer/standIn.ts';

let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(standInTrack), street);
});

const drivers = standInSetup(1, 3).entries.map((entry) => entry.driver) as DriverDef[];
const event = (type: string, cars: number[], value?: number, note?: string, t = 10): RaceEvent => ({ t, tick: Math.round(t * 60), type, cars, ...(value !== undefined && { value }), ...(note !== undefined && { note }) });

test('times read as on television', () => {
  assert.equal(gapWords(1.34), '+1.3');
  assert.equal(gapWords(62.44), '+1:02.4');
  assert.equal(gapWords(-0.2), '+0.0');
  assert.equal(lapWords(76.5), '1:16.500');
  assert.equal(lapWords(59.9994), '0:59.999');
  assert.equal(raceWords(484.61), '8:04.6');
});

test('the events that matter get a caption, and everyday ones none', () => {
  const words = (e: RaceEvent, before: RaceEvent[] = []) => {
    const caption = captionFor(e, drivers, 5, [...before, e]);
    return caption && `${caption.label}: ${caption.text}`;
  };
  assert.equal(words(event('lead', [3, 0])), 'New leader: Car 51');
  assert.equal(words(event('lead', [3, 0], 2, 'pit')), 'New leader: Car 51, as Car 8 stops');
  assert.equal(words(event('lean-over', [5, 4], 0.2, 'gained')), 'Hip check: Car 66 shoulders past Car 33');
  assert.equal(words(event('lean-over', [5, 4], 0.2, 'cost')), 'Hip check: Car 66 loses out to Car 33');
  assert.equal(words(event('lean-over', [5, 4], 0, 'held')), null);
  assert.equal(words(event('lean', [5, 4], 2)), null);
  assert.equal(words(event('dive', [5, 4], 2)), 'Dive: Car 66 goes for Car 33');
  const [dive, over] = [event('dive', [5, 4], 2), event('dive-over', [5, 4], 2, 'gained')];
  assert.equal(words(over, [dive]), 'Dive: Car 66 gets past Car 33');
  assert.equal(words(over), null, 'it got past, but never dived');
  assert.equal(words(over, [dive, event('dive-over', [5, 4], 1, 'held')]), null, 'that dive was an earlier one');
  assert.equal(words(over, [event('dive', [6, 5], 2)]), null, "another car's dive");
  assert.equal(words(event('dive-over', [5, 4], 2, 'cost')), null);
  assert.equal(words(event('swap-over', [5, 4], 2, 'done')), 'Team order: Car 66 lets Car 33 past');
  assert.equal(words(event('swap-over', [5, 4], 2, 'off')), null);
  assert.equal(words(event('damage', [7], 2, 'coverFL')), 'Damage: Car 2 loses the front left wheel cover');
  assert.equal(words(event('damage', [7], 1, 'nose')), null, 'a bent part is seen, not announced');
  assert.equal(words(event('contact', [1, 2], 9, 'side')), null, 'side knocks are normal');
  assert.equal(words(event('contact', [1, 2], 2, 'punt')), null);
  assert.equal(words(event('contact', [1, 2], 9, 'punt')), 'Contact: Car 9 and Car 20');
  assert.equal(words(event('empty', [9], 5)), 'Out of energy: Car 10');
  assert.equal(words(event('pit-in', [9], 2)), 'In the pits: Car 10');
  assert.equal(words(event('pit-out', [9], 20)), null);
  assert.equal(words(event('lap', [0], 5)), 'Final lap: ');
  assert.equal(words(event('lap', [0], 4)), null);
  assert.equal(words(event('finish', [2], 1)), 'Winner: Car 20');
  assert.equal(words(event('finish', [4], 2)), null);
  assert.equal(words(event('fastest-lap', [2], 76.5)), 'Fastest lap: Car 20, 1:16.500');
  assert.equal(words(event('overtake', [2, 3], 4)), null);
  assert.equal(words(event('something-new', [2])), null);
});

test('captions come one at a time, the bigger first, and a late event still gets its turn', () => {
  const queue = new CaptionQueue((e) => captionFor(e, drivers, 5, []));
  const events: RaceEvent[] = [event('pit-in', [1], 2, undefined, 10), event('lead', [3, 0], 2, undefined, 10.2)];
  assert.equal(queue.update(events, 9.9, 0.1), null, 'nothing before it happens');
  assert.equal(queue.update(events, 10.1, 0.2)?.label, 'In the pits');
  // The bigger one interrupts at once.
  assert.equal(queue.update(events, 10.3, 0.2)?.label, 'New leader');
  // An overtake-like event the race only knew about later: its time has passed already.
  events.push(event('empty', [6], 2, undefined, 9));
  assert.equal(queue.update(events, 10.5, 0.2)?.label, 'New leader', 'the smaller one waits until this has been read');
  assert.equal(queue.update(events, 12, CAPTION.least)?.label, 'Out of energy');
  assert.equal(queue.update(events, 12 + CAPTION.show, CAPTION.show), null);
  // Only the last of a run of quickest laps is news.
  events.push(event('fastest-lap', [1], 80, undefined, 100), event('fastest-lap', [2], 79, undefined, 100.1), event('fastest-lap', [3], 78, undefined, 100.2));
  assert.equal(queue.update(events, 101, 1)?.text, 'Car 51, 1:18.000');
  assert.equal(queue.update(events, 101 + CAPTION.show, CAPTION.show), null);
  // After a jump nothing old comes up.
  events.push(event('lead', [5, 3], 3, undefined, 150));
  queue.skip(events);
  assert.equal(queue.update(events, 151, 1), null);
});

test('in a live race every event is read once, also one that is sorted in late', () => {
  const live = new LiveRace(ctx, standInSetup(6, 3));
  const view = live.buffer;
  const queue = new CaptionQueue((e) => captionFor(e, drivers, 3, view.events));
  const shown: string[] = [];
  let last: unknown = null;
  let late = 0;
  let known = 0;
  let newest: unknown;
  for (let t = 0; !live.finished || t < view.endTime; t += 1 / 30) {
    live.runTo(t + 1.5);
    // Events the race only knew of after their own time land before ones already read.
    if (known && view.events[known - 1] !== newest) late++;
    known = view.events.length;
    newest = view.events[known - 1];
    // One frame is long enough here for each caption to be replaced by the next that waits.
    const caption = queue.update(view.events, t, 1.5);
    if (caption && caption !== last) shown.push(`${caption.label}: ${caption.text}`);
    last = caption;
  }
  assert.ok(late > 0, 'the race had events that were sorted in late');
  const due = (type: string, label: string) => [view.events.filter((e) => e.type === type && captionFor(e, drivers, 3, view.events)).length, shown.filter((words) => words.startsWith(label)).length];
  for (const [type, label] of [['lead', 'New leader'], ['spin', 'Spin'], ['finish', 'Winner'], ['lap', 'Final lap'], ['lights-out', 'Lights out']] as const) {
    const [events, captions] = due(type, label);
    assert.ok(captions! <= events!, `${label}: ${captions} captions for ${events} events`);
  }
  assert.deepEqual(due('lead', 'New leader')[0], due('lead', 'New leader')[1], 'every change of the lead is told');
  assert.equal(shown.filter((words) => words.startsWith('Winner')).length, 1);
  assert.equal(shown.filter((words) => words.startsWith('Final lap')).length, 1);
});

test('watching a race live, at any speed, is the same race, and its tower and results add up', () => {
  const setup = standInSetup(5, 2);
  const plain = createRace(ctx, setup, { frames: 'none' });
  while (!plain.finished) step(plain);

  const live = new LiveRace(ctx, setup);
  // In uneven steps, as a page at changing speeds would ask.
  for (let t = 0.7; !live.finished; t += t % 3 < 1 ? 0.05 : 1.3) live.runTo(t);
  assert.equal(raceChecksum(live.race), raceChecksum(plain));
  const view = live.buffer;
  assert.equal(view.results.length, setup.entries.length);

  const at = view.startTime + 30;
  const rows = towerRows(view, at, standingsAt(view, at), false);
  assert.deepEqual(rows.map((row) => row.position), setup.entries.map((_, i) => i + 1));
  assert.equal(rows[0]!.gap, 'Leader');
  assert.ok(rows.slice(1).every((row) => row.out || row.inPit || /^\+\d/.test(row.gap)), 'every car behind has a gap');
  assert.ok(rows.every((row) => row.energy > 0.3 && row.energy < 1), 'the battery is going down');
  // Interval never exceeds the gap to the leader.
  const intervals = towerRows(view, at, standingsAt(view, at), true);
  rows.forEach((row, i) => {
    if (i > 0 && row.gap.startsWith('+') && !row.gap.includes('lap')) assert.ok(parseFloat(intervals[i]!.gap) <= parseFloat(row.gap) + 1e-9);
  });

  // Lift and coast is in the frames, and its mark stays up long enough to be seen.
  let coasted = 0;
  const until: number[] = [];
  const upFor = new Map<number, number>();
  const spells: number[] = [];
  for (let t = view.startTime + 5; t < view.startTime + 45; t += 1 / 30) {
    const now = towerRows(view, t, standingsAt(view, t), false);
    holdCoast(now, t, until);
    for (const row of now) {
      if (row.doing.rolling) {
        coasted++;
        upFor.set(row.car, (upFor.get(row.car) ?? 0) + 1 / 30);
        assert.equal(doingWords({ ...row, inPit: false, doing: { ...row.doing, attacking: false, leaning: false, inBox: false } }), 'Lift and coast');
      } else if (upFor.has(row.car)) {
        spells.push(upFor.get(row.car)!);
        upFor.delete(row.car);
      }
    }
  }
  assert.ok(coasted > 100, `cars lift and coast (${coasted} car-frames)`);
  assert.ok(Math.min(...spells) >= COAST_SHOWN - 2 / 30, `no mark shorter than it can be read (${Math.min(...spells).toFixed(2)} s)`);

  const table = resultRows(view.results);
  assert.equal(table[0]!.position, 1);
  assert.match(table[0]!.time, /^\d+:\d\d\.\d$/);
  assert.ok(table.some((row) => row.fastest));
  for (const row of table) {
    if (row.out) assert.equal(row.time, 'Out');
    else assert.equal(row.moved, row.grid - row.position);
    assert.ok(row.energy >= 0 && row.energy <= 100);
  }
  // Every car is in the table once.
  assert.equal(new Set(table.map((row) => row.car)).size, setup.entries.length);
});

test('a whole event runs through the screens: groups, shootout, then the race on that grid', () => {
  const track = new Track(standInTrack);
  const timedCtx = createRaceContext(track, qualifying);
  const event: EventSetup = { seed: 4, laps: 2, entries: standInSetup(0, 1).entries };
  const done: QualifyingLap[][] = [];
  const kinds: string[] = [];
  for (let session = nextSession(event, done); session; session = nextSession(event, done)) {
    kinds.push(session.kind);
    if (session.kind === 'race') {
      // The grid is the shootout's order, then the rest by their laps.
      const shootout = done.at(-1)!;
      assert.deepEqual(session.entries.slice(0, shootout.length), shootout.map((lap) => lap.entry));
      assert.equal(session.entries.length, event.entries.length);
      break;
    }
    const live = new LiveRace(timedCtx, session.setup);
    const view = live.buffer;
    const names = session.setup.entries.map((entry) => entry.driver);
    const queue = new CaptionQueue((e) => timedCaptionFor(e, names, view.events, session.kind === 'shootout'));
    const labels = new Set<string>();
    let sawWaiting = false;
    let sawRunning = false;
    for (let t = 0; !live.finished || t < view.endTime; t += 0.5) {
      live.runTo(t + 1.5);
      const rows = timedRows(view, t, track.lapLength);
      assert.deepEqual(rows.map((row) => row.position), rows.map((_, i) => i + 1));
      // Cars with a lap stand first, quickest first, and only the quickest shows its lap.
      const laps = rows.map((row) => row.timed!.lap);
      const timed = laps.filter((lap) => lap !== null);
      assert.deepEqual(laps.slice(0, timed.length), [...timed].sort((a, b) => a - b), `order at ${t}`);
      if (timed.length > 1) assert.match(rows[1]!.gap, /^\+\d+\.\d{3}$/);
      if (timed.length) assert.equal(rows[0]!.gap, lapWords(timed[0]!));
      sawWaiting ||= rows.some((row) => row.timed!.state === 'waiting' && doingWords(row) === 'Waiting');
      sawRunning ||= rows.some((row) => row.timed!.state === 'timed');
      const caption = queue.update(view.events, t, 5);
      if (caption) labels.add(caption.label);
    }
    assert.ok(sawRunning, 'cars were seen on their timed lap');
    assert.ok(sawWaiting, 'cars wait for their turn');
    assert.ok(labels.has(session.kind === 'shootout' ? 'Provisional pole' : 'Quickest'), [...labels].join());
    if (session.kind === 'shootout') assert.ok(labels.has('On track'));

    const laps = lapsOf(session, view.events);
    // The tower at the end and the result sheet agree.
    const end = timedRows(view, view.endTime, track.lapLength);
    const sheet = timedResultRows(session, laps, new Set(laps.slice(0, 2).map((lap) => lap.entry)));
    assert.deepEqual(end.map((row) => row.car), sheet.map((row) => row.car));
    assert.equal(sheet[0]!.gap, '');
    assert.equal(sheet[0]!.lap, lapWords(laps[0]!.time!));
    assert.deepEqual(sheet.map((row) => row.through), sheet.map((row, i) => i < 2 && row.lap !== 'No time'));
    if (session.kind === 'shootout') for (const row of sheet) assert.match(row.before, /^\d:\d\d\.\d{3}$/, 'the lap that got it there');
    else assert.ok(sheet.every((row) => row.before === ''));
    done.push(laps);
  }
  assert.deepEqual([...new Set(kinds)], ['group', 'shootout', 'race']);
});

test('a lap in qualifying is announced by its place at that moment', () => {
  const lap = (car: number, value: number, t: number) => event('lap-time', [car], value, undefined, t);
  const events = [lap(0, 80, 100), lap(1, 79, 110), lap(2, 79.5, 120)];
  const words = (e: RaceEvent, shootout = false) => {
    const caption = timedCaptionFor(e, drivers, events, shootout);
    return caption && `${caption.label}: ${caption.text}`;
  };
  assert.equal(words(events[0]!), 'Quickest: Car 8, 1:20.000');
  assert.equal(words(events[1]!), 'Quickest: Car 9, 1:19.000');
  assert.equal(words(events[2]!), 'P2: Car 20, 1:19.500');
  assert.equal(words(events[1]!, true), 'Provisional pole: Car 9, 1:19.000');
  assert.equal(words(event('out', [3])), null, 'in a group cars leave all the time');
  assert.equal(words(event('out', [3]), true), 'On track: Car 51');
  assert.equal(words(event('pit-in', [3])), null);
});
