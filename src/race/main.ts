/**
 * The broadcast: an event in the page as television would show it. Qualifying in groups, the shootout, then the race
 * on the grid they made. Each session is simulated here while it is watched, and the picture runs a moment behind,
 * so that the director can cut to something just before it happens.
 *
 * ?track=bern&seed=7&laps=8 picks the event. ?from=race runs qualifying without showing it.
 * ?rules=attackMode,pitBoost switches the series' rules on (carSwap is the third).
 * ?yellows=1 (or safety, for a safety car as well), ?rain=showers (or wet, any) and ?wear=1 switch these on for the race.
 * ?season=home is the season's screen, and ?season=race with the season's seed (of) and the round is
 * its next round: track, team and rules are then the season's (src/season/).
 * ?team=ashcombe runs that team (src/play/), ?team=none only watches. Without it the first screen asks.
 * Space pauses, 1, 2 and 4 set the speed, Escape gives the picture back to the director.
 *
 * Another game can show an event of its own with this page: see `Hosted` in hosted.ts.
 */
import './race.css';
import { createRace, createRaceContext, initPhysics, leaderLap, raceChecksum, raceRecord, raceResults, standingsAt, step, TICK, Track, type CarResult, type Race, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { street, type StreetCar, type StreetRace } from '../../rules/street/index.ts';
import { gridOf, lapsOf, nextSession, outOf, qualifying, type EnergyMap, type EventSetup, type QualifyingLap, type Session, type StreetSetup } from '../../shared/street.ts';
import { TRACKS, trackId } from '../../shared/tracks.ts';
import { field } from '../../data/drivers.ts';
import { MAKES } from '../../data/makes.ts';
import { decidesAt, entryCalls, seriesFrom, seriesWords, type CarPlan } from '../play/choices.ts';
import { PitWall } from '../play/panel.ts';
import { askPlan, showStart, type Start } from '../play/screens.ts';
import { addressOfRound, chassisOf, eventOf, isOver, isRoundAt, load, newSeason, nextRound, pointsOf, record, resultOf, ROUNDS, roundName, save, SEEDS } from '../season/season.ts';
import { keepDecisions, startNext, startWinter, winterOf, type Kept } from '../season/market.ts';
import { canChange, keepGrid } from '../season/grid.ts';
import { showGrid } from '../season/gridScreen.ts';
import { showSeason } from '../season/screens.ts';
import { showWinter } from '../season/winterScreen.ts';
import { Captions } from './graphics/captions.ts';
import { el, setClass, setText } from './graphics/dom.ts';
import { Lights } from './graphics/lights.ts';
import { NameCard } from './graphics/nameCard.ts';
import { showResults, showTimedResults, type ResultButtons } from './graphics/results.ts';
import { Tower } from './graphics/tower.ts';
import { TrackMap } from './graphics/trackMap.ts';
import { hosted } from './hosted.ts';
import { LiveRace } from './live.ts';
import { Picture } from './picture.ts';
import { holdCoast, timedRows, towerRows } from './rows.ts';
import { TRACK_NAMES } from './session.ts';
import { addressOf, conditionsIn, flagAt, flagWords, weatherAt, weatherWords } from './conditions.ts';
import { captionFor, CaptionQueue, timedCaptionFor } from './story.ts';

/** How far the picture runs behind the race (s the viewer sees). */
const DELAY = 1.5;
/** The same while the viewer runs a team: a call has to be seen to work at once. */
const DELAY_PLAYING = 0.4;
/** Milliseconds of a frame the race may take to keep ahead of the picture, and to hurry to the result. */
const BUDGET = { live: 10, skip: 24 };
const SPEEDS = [1, 2, 4];
/** Seconds the finish stays on screen before the results come up. */
const LINGER = 3;
/** Seconds without a move of the mouse until the controls go. */
const IDLE = 3.5;

const params = new URLSearchParams(location.search);
function wholeNumber(name: string, fallback: number, min: number, max: number): number {
  const value = Number(params.get(name) ?? fallback);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

/** Another event is another page: the same address with these changed, or taken out if empty. */
function goTo(change: Record<string, string | number>): void {
  const address = new URL(location.href);
  for (const [name, value] of Object.entries(change)) value === '' ? address.searchParams.delete(name) : address.searchParams.set(name, String(value));
  location.href = address.href;
}

/** Another page, with only this in its address. */
const visit = (address: Record<string, string>): void => location.assign(`?${new URLSearchParams(address)}`);

const clockWords = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const nextFrame = () => new Promise(requestAnimationFrame);

/** A session on screen: what the page's clock, its buttons and the checks in the console talk to. */
interface Show {
  frame(real: number, draw?: boolean): void;
  /** Go straight to its result, or bring the results back after a look around. */
  skip(): void;
  /** Stay with a car, or with none. */
  pick(car: number | null): void;
  toggleGaps(): void;
  /** Simulate to the end at once: for the checks. */
  finishNow(): void;
  info(): Record<string, unknown>;
}

/** Reading `localStorage` throws where the browser is told to keep nothing. */
const store: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
// A host keeps its own seasons: this browser's VoltX season is not looked at.
const kept = hosted ? null : load(store);
/** The season this page races a round of, or null for a single race. */
const season = kept && isRoundAt(kept, params) ? kept : null;
/** The team the viewer runs, or null for watching only. */
const team = hosted ? hosted.team : season ? season.team : (MAKES.find(({ id }) => id === params.get('team'))?.id ?? null);
const series = hosted ? hosted.series : season ? season.series : seriesFrom(params.get('rules'));

/** The season's screen, or the choices for a new one. */
function seasonScreen(): void {
  // If another tab has gone on already, nothing is saved and the screen shows that season.
  const home = () => visit({ season: 'home' });
  const onward = (result: Kept) => {
    if (result === 'saved' || result === 'gone') return home();
    const header = document.querySelector('#season header')!;
    const words = header.querySelector('.alert') ?? el(header, 'p');
    words.setAttribute('role', 'alert');
    words.className = 'alert problem';
    setText(words, result === 'full' ? 'This browser did not save that, so nothing has changed. Allow the page to save in the browser\'s settings, or free some space, and try again.' : 'The market did not take these offers. Change one and try again.');
  };
  if (kept?.winter && !params.has('new') && !params.has('standings')) {
    const winter = winterOf(kept);
    return showWinter(document.body, winter, {
      decide: (decisions) => onward(keepDecisions(store, winter, decisions)),
      next: () => onward(startNext(store, winter)),
      standings: () => visit({ season: 'home', standings: '1' }),
    });
  }
  if (kept && canChange(kept) && params.has('grid')) return showGrid(document.body, kept, { save: (changed) => onward(keepGrid(store, kept, changed)), back: home });
  if (kept && !params.has('new')) {
    return showSeason(document.body, kept, {
      race: (from) => visit({ ...addressOfRound(kept), ...(from && { from }) }),
      next: () => {
        if (kept.winter) home();
        else onward(startWinter(store, kept));
      },
      grid: () => visit({ season: 'home', grid: '1' }),
      restart: () => visit({ season: 'home', new: '1' }),
      leave: () => visit({}),
    });
  }
  showStart(document.body, field(), TRACKS, 'monaco', begin, {
    series: kept?.series ?? { attackMode: true },
    conditions: kept?.conditions ?? { yellows: true, safetyCar: true, rain: 'any', wear: true },
    newSeason: { rounds: ROUNDS.length, replaces: kept ? `Season ${kept.number} is deleted once you pick a team or follow it as a spectator.` : '' },
  });
}
function begin({ team, series, conditions }: Start): void {
  if (save(store, newSeason(Date.now() % SEEDS, team, series, conditions))) return visit({ season: 'home' });
  const words = document.querySelector('#start header p')!;
  words.setAttribute('role', 'alert');
  words.className = 'problem';
  setText(words, 'This browser does not let the page save anything, so a season cannot be kept. Allow it in the browser\'s settings and pick again. Single races work without it.');
}

async function start(loading: HTMLElement, note: HTMLElement) {
  if (params.has('season') && !season && !hosted) {
    loading.hidden = true;
    return seasonScreen();
  }
  const round = season && nextRound(season)!;
  const track = hosted ? hosted.track : trackId(round ? round.track : params.get('track'));
  if (!hosted && !season && team === null && params.get('team') !== 'none') {
    loading.hidden = true;
    const onStart = (chosen: Start) => goTo({ team: chosen.team ?? 'none', track: chosen.track, rules: seriesWords(chosen.series), from: chosen.qualifying ? '' : 'race', ...addressOf(chosen.conditions) });
    return showStart(document.body, field(), TRACKS, track, onStart, {
      series,
      conditions: conditionsIn(params),
      season: {
        label: kept ? `Go on with season ${kept.number}` : 'Start a season',
        hint: kept ? (kept.winter ? 'The off-season is on: contracts and drivers.' : isOver(kept) ? 'It is over: see the final standings.' : `Round ${kept.rounds.length + 1} of ${ROUNDS.length} is next: ${roundName(nextRound(kept)!)}.`) : `${ROUNDS.length} rounds on ${ROUNDS.length / 2} circuits, with points for drivers and teams.`,
        open: () => visit({ season: 'home' }),
      },
    });
  }
  const entry = { ...TRACKS[track], name: TRACK_NAMES[track] ?? TRACKS[track].label };
  const laps = wholeNumber('laps', config.race.laps, 1, 50);
  const event: EventSetup = hosted ? hosted.event : season ? eventOf(season, laps) : { seed: wholeNumber('seed', 7, 0, 2 ** 27), laps, entries: field(), conditions: conditionsIn(params) };
  setText(note, `Loading ${entry.name}`);

  const body = document.body;
  const canvas = el(body, 'canvas', 'view');
  const timing = el(body, 'div', 'timing', '<div id="header"><div id="brand">VOLTX</div><div id="titles"><span id="session"></span><strong id="track-name"></strong></div></div><div id="flag" role="status"></div><div id="status"><span id="lap"></span><span id="clock"></span><span id="weather"><span class="full"></span><span class="short"></span></span><button id="gap-mode" title="Gaps to the leader, or to the car ahead">Gap</button></div><ol id="tower"></ol>');
  const [weatherFull, weatherShort] = timing.querySelectorAll<HTMLElement>('#weather span') as unknown as [HTMLElement, HTMLElement];
  const lightsBox = el(body, 'div', 'lights');
  const captionBox = el(body, 'div', 'caption');
  const cardBox = el(body, 'div', 'card');
  const mapBox = el(body, 'div', 'map');
  const controls = el(body, 'div', 'controls', `<button id="pause" title="Pause (space)">Pause</button><span class="sep"></span>${SPEEDS.map((s) => `<button data-speed="${s}" title="Speed (${s})">${s}×</button>`).join('')}<span class="sep"></span><button id="skip" title="Go straight to the result">Skip</button><span class="sep"></span><button id="director" title="Let the director choose the pictures (Esc)">Director</button><span class="sep"></span><select id="track" aria-label="Track"></select><button id="menu" title="A new race: watch or run a team, and the rules">Setup</button><button id="full" title="Full screen">Full screen</button>`);
  const pitWallBox = el(body, 'div', 'pit-wall');
  const resultsBox = el(body, 'div', 'results');
  resultsBox.hidden = true;
  setText(el(body, 'p', 'credits'), entry.credits.join(' '));
  timing.hidden = mapBox.hidden = controls.hidden = pitWallBox.hidden = true;
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  setText($('track-name'), entry.name);

  // What stays from one session to the next: the speed, the pause, and the session that is on.
  let show: Show | null = null;
  let pitWall: PitWall | null = null;
  let speed = 1;
  let paused = false;
  let idleFor = 0;
  let resultsUp = false;
  const setSpeed = (next: number) => {
    speed = next;
    for (const button of controls.querySelectorAll<HTMLElement>('[data-speed]')) setClass(button, 'active', Number(button.dataset.speed) === speed);
  };
  const setPaused = (next: boolean) => {
    paused = next;
    setText($('pause'), paused ? 'Play' : 'Pause');
    setClass($('pause'), 'active', paused);
  };
  setSpeed(1);
  $('pause').onclick = () => setPaused(!paused);
  for (const button of controls.querySelectorAll<HTMLElement>('[data-speed]')) button.onclick = () => setSpeed(Number(button.dataset.speed));
  $('skip').onclick = () => show?.skip();
  $('director').onclick = () => show?.pick(null);
  $('gap-mode').onclick = () => show?.toggleGaps();
  const menu = $<HTMLSelectElement>('track');
  menu.append(...Object.entries(TRACKS).map(([id, { label }]) => new Option(label, id, id === track, id === track)));
  menu.onchange = () => goTo({ track: menu.value });
  // In a season the calendar picks the track.
  menu.hidden = season !== null || hosted !== null;
  $('menu').onclick = () => (season ? visit({ season: 'home' }) : goTo({ team: '', from: '' }));
  if (hosted) {
    setText($('menu'), 'Leave');
    $('menu').title = `Back to ${hosted.name}. The race is then run without a picture`;
    $('menu').onclick = () => hosted!.done(null);
  }
  if (season) {
    setText($('menu'), 'Season');
    $('menu').title = 'Back to the season. This round then starts again from the beginning';
  }
  const full = $('full');
  full.hidden = !document.fullscreenEnabled;
  full.onclick = () => void (document.fullscreenElement ? document.exitFullscreen() : body.requestFullscreen());
  addEventListener('keydown', (pressed) => {
    // The plan is a form: its keys are its own.
    if (document.getElementById('plan')) return;
    if (pressed.target instanceof HTMLSelectElement || pressed.ctrlKey || pressed.metaKey || pressed.altKey) return;
    if (!pressed.repeat && pitWall?.press(pressed.code)) return;
    if (pressed.key === ' ') {
      pressed.preventDefault();
      setPaused(!paused);
    } else if (SPEEDS.includes(Number(pressed.key))) setSpeed(Number(pressed.key));
    else if (pressed.key === 'Escape') show?.pick(null);
  });
  for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) addEventListener(type, () => (idleFor = 0));

  await initPhysics();
  // Building the town and working out the racing lines take a few seconds: let the page say so first.
  await nextFrame();
  const road = new Track(entry.def);
  const contexts: Partial<Record<Session['rules'], RaceContext>> = {};
  const contextFor = (rules: Session['rules']) => (contexts[rules] ??= createRaceContext(road, rules === 'street' ? street : qualifying));

  const waiting = (words: string, over: boolean) => {
    loading.hidden = false;
    loading.className = over ? 'over' : '';
    setText(note, words);
  };

  /** The viewer's cars, as places in a session's entries: the first car of the team first. */
  const placesOf = ({ entries }: Session): number[] => (team === null ? [] : event.entries.flatMap(({ driver }, i) => (driver.team === team && entries.includes(i) ? [entries.indexOf(i)] : [])));

  /** What the track takes from the battery, as the rules work it out in their first step, and how far round the lap the pit lane begins. */
  function energyMap({ setup }: Session): { map: EnergyMap; out: number; zone: number | undefined } {
    const race = createRace(contextFor('street'), setup, { frames: 'none' });
    step(race);
    const street = race as Race<StreetCar, StreetRace>;
    const zone = street.state.series?.zone;
    const found = { map: street.state.energy!, out: race.track.branch('pit') ? outOf(street) : 1, zone: zone ? decidesAt(zone, race.lapLength) : undefined };
    race.dispose();
    return found;
  }

  /** Where a race without a picture has got to. */
  const lapOf = (race: Race): string => `Racing to the flag: lap ${Math.min(race.setup.laps, Math.max(1, race.cars[race.order[0]!]!.lap))} of ${race.setup.laps}`;

  /** A session without a picture, in slices, so that the page stays alive. */
  async function runQuietly(session: Session): Promise<{ laps: QualifyingLap[]; results: CarResult[] }> {
    waiting(`${session.label}: on track`, true);
    await nextFrame();
    const race = createRace(contextFor(session.rules), session.setup, { frames: 'none' });
    const events: RaceEvent[] = [];
    while (!race.finished) {
      const until = performance.now() + BUDGET.skip;
      while (!race.finished && performance.now() < until) for (let i = 0; i < 32 && !race.finished; i++) events.push(...step(race).events);
      if (session.kind === 'race') setText(note, lapOf(race));
      await nextFrame();
    }
    const results = raceResults(race);
    race.dispose();
    return { laps: lapsOf(session, events), results };
  }

  /** The race of a round is over: into the season with it. */
  function recordRound({ setup }: Session, results: readonly CarResult[]): { kept: boolean; points: number[] } {
    const drivers = setup.entries.map(({ driver }) => driver.id);
    const result = resultOf(drivers, results);
    const points = pointsOf(result);
    return { kept: record(store, season!, result), points: drivers.map((id) => points.get(id) ?? 0) };
  }
  const NOT_KEPT = 'This result could not be saved in the season';

  // Only the result: no town, no picture.
  if (season && params.get('from') === 'result') {
    const done: QualifyingLap[][] = [];
    for (let session; (session = nextSession(event, done)); ) {
      if (session.kind === 'race') (session.setup as StreetSetup).series = series;
      const { laps, results } = await runQuietly(session);
      done.push(laps);
      if (session.kind === 'race' && !recordRound(session, results).kept) return waiting(NOT_KEPT, false);
    }
    // Not a page to come back to.
    return location.replace('?season=home');
  }

  // A big track's scenery may be fetched first.
  const picture = new Picture(canvas, track, await entry.build(), season ? (id) => chassisOf(season, id) : undefined);

  /**
   * Show one session. Comes back with its laps when the viewer moves on, and with `quiet` if the rest of qualifying
   * should be run without a picture. The race never comes back: its buttons load another page.
   */
  async function play(session: Session, done: QualifyingLap[][], plans: readonly CarPlan[] = []): Promise<{ laps: QualifyingLap[]; quiet: boolean }> {
    waiting(session.label, show !== null);
    await nextFrame();
    const { setup } = session;
    const entries = setup.entries;
    const timed = session.rules === 'qualifying';
    const mine = placesOf(session);
    const playing = mine.length > 0 && !timed;
    const delay = playing ? DELAY_PLAYING : DELAY;
    const live = new LiveRace(contextFor(session.rules), setup);
    const view = live.buffer;
    // Where the zone is, the rules know after their first step.
    if (!timed && series.attackMode) live.runTo(TICK);
    const zone = (live.race as Race<StreetCar, StreetRace>).state.series?.zone ?? null;
    if (zone) picture.markZone(zone);
    await picture.show(setup, view, mine);
    // "Shootout" stands right below it, in the status line.
    setText($('session'), session.kind === 'shootout' ? 'Qualifying' : session.label);
    setText($('skip'), 'Skip');
    $('gap-mode').hidden = timed;

    let picked: number | null = null;
    const pick = (car: number | null) => {
      picked = car === picked ? null : car;
      setClass($('director'), 'active', picked === null);
    };
    pick(null);
    const tower = new Tower($('tower'), entries, pick, mine);
    pitWall = playing ? new PitWall(pitWallBox, live, entries, mine, plans, road.lapLength, pick, series) : null;
    setClass(body, 'playing', playing);
    setText($('gap-mode'), 'Gap');
    const map = new TrackMap(mapBox, road, entries, zone);
    const captions = new Captions(captionBox, entries);
    const drivers = entries.map((e) => e.driver);
    const queue = new CaptionQueue(timed ? (e) => timedCaptionFor(e, drivers, view.events, session.kind === 'shootout') : (e) => captionFor(e, drivers, setup.laps));
    const card = new NameCard(cardBox, entries);
    const lights = new Lights(lightsBox);
    lights.hide();
    captions.show(null);

    let time = 0;
    let skipping = false;
    /** Seconds seen since the last car was home. */
    let over = 0;
    /** Until when each car's lift and coast mark stays up. */
    const coasting: number[] = [];
    resultsUp = false;

    return new Promise((resolve) => {
      const leave = (quiet: boolean) => {
        resultsBox.hidden = true;
        resolve({ laps: timed ? lapsOf(session, view.events) : [], quiet });
      };
      const look: ResultButtons = { 'Look around': () => void (resultsBox.hidden = true) };

      /** `cars` in the order of the sheet's lines. */
      const markMine = (cars: number[]) => resultsBox.querySelectorAll('tbody tr').forEach((line, i) => setClass(line, 'mine', mine.includes(cars[i]!)));

      function results() {
        resultsUp = true;
        setText($('skip'), 'Results');
        card.hide();
        if (!timed) {
          const winner = entries[view.results[0]!.car]!.driver.name;
          const scored = season && recordRound(session, view.results);
          const where = hosted?.title ? hosted.title : season ? `Round ${season.rounds.length + 1} of ${ROUNDS.length}, ${roundName(round!)}` : session.label;
          const buttons: ResultButtons = hosted
            ? { [`Back to ${hosted.name}`]: () => hosted!.done({ qualifying: done, grid: session.entries, calls: setup.entries.map((entry) => entry.calls), results: view.results, commands: raceRecord(live.race).commands, ticks: live.race.tick, checksum: raceChecksum(live.race) }) }
            : season
            ? { 'Season standings': () => visit({ season: 'home' }) }
            : {
                // The next one starts with its qualifying again.
                'Next event': () => goTo({ seed: event.seed + 1, from: '' }),
                'Race again': () => goTo({ from: 'race' }),
              };
          showResults(resultsBox, `${winner} wins at ${entry.name}`, `${where}, ${setup.laps} laps${scored && !scored.kept ? `. ${NOT_KEPT}` : ''}`, entries, view.results, { ...buttons, ...look }, scored?.points);
          return markMine(view.results.map((result) => result.car));
        }
        const laps = lapsOf(session, view.events);
        const soFar = [...done, laps];
        const after = nextSession(event, soFar)!;
        const quickest = laps[0]?.time == null ? null : event.entries[laps[0].entry]!.driver.name;
        const shootout = session.kind === 'shootout';
        const title = quickest === null ? 'Nobody set a time' : shootout ? `${quickest} takes pole at ${entry.name}` : `${quickest} is quickest in group ${session.number}`;
        // From the second group on: who would be in the shootout if it started now. After the first it is everyone.
        const through = new Set(shootout || soFar.length < 2 ? [] : gridOf(soFar, null).slice(0, config.qualifying.shootout).map((lap) => lap.entry));
        showTimedResults(resultsBox, title, `${session.label}, ${entry.name}`, session, laps, through, after.kind !== 'group', {
          [`Next: ${after.label.toLowerCase()}`]: () => leave(false),
          ...(after.kind === 'race' ? {} : { 'Skip to the race': () => leave(true) }),
          ...look,
        });
        markMine(laps.map((lap) => session.entries.indexOf(lap.entry)));
      }

      /** Move the session and the picture on by `real` seconds of the viewer's time, and draw. */
      function frame(real: number, draw = true) {
        const before = time;
        if (!paused) pitWall?.order();
        if (skipping) {
          // Simulate to the flag in slices, so the page stays alive, then show the finish.
          if (live.runTo(Infinity, BUDGET.skip)) {
            skipping = false;
            loading.hidden = true;
            time = view.endTime;
            picture.jumped(view, time);
            queue.skip(view.events);
            tower.settle();
            over = LINGER;
          } else {
            return waiting(timed ? `${session.label}: on track` : lapOf(live.race), true);
          }
        } else if (!paused) {
          const target = time + real * speed;
          live.runTo(target + delay * speed, BUDGET.live);
          // A slow machine falls behind the race rather than ahead of what is simulated.
          time = Math.max(time, Math.min(target, live.finished ? view.endTime : view.newest - delay / 6));
        }
        const shot = picture.frame(view, time, time - before, real, picked, draw, timed ? null : live.safetyCarAt(time));
        const ended = live.finished && time >= view.endTime - 1e-6;
        let rows;
        if (timed) {
          rows = timedRows(view, time, road.lapLength);
          setText($('lap'), ended ? 'Finish' : session.kind === 'shootout' ? 'Shootout' : `Group ${session.number}`);
          setClass($('lap'), 'final', false);
          setClass($('lap'), 'flag', ended);
          setText($('clock'), clockWords(time));
          captions.show(queue.update(view.events, time, paused ? 0 : real, speed));
        } else {
          const order = standingsAt(view, time);
          rows = towerRows(view, time, order, tower.interval);
          holdCoast(rows, time, coasting);
          pitWall?.update(rows, order, time, picked);
          const lap = leaderLap(view, time);
          const flag = order[0]!.finished;
          setText($('lap'), time < view.startTime ? 'Grid' : flag ? 'Finish' : `Lap ${lap}/${view.laps}`);
          setClass($('lap'), 'final', !flag && lap === view.laps && view.laps > 1);
          setClass($('lap'), 'flag', flag);
          const yellow = flag ? null : flagAt(view.events, time);
          if (yellow) setText($('flag'), flagWords(yellow));
          setClass($('flag'), 'show', yellow !== null);
          setClass($('flag'), 'ending', yellow?.phase === 'ending');
          const sky = weatherAt(view.events, time);
          setText(weatherFull, sky ? weatherWords(sky) : '');
          setText(weatherShort, sky ? weatherWords(sky, true) : '');
          setText($('clock'), clockWords(Math.max(0, time - view.startTime)));
          lights.update(time, view.startTime);
          // The start lights have that place until they are gone.
          captions.show(time < view.startTime + 0.6 ? null : queue.update(view.events, time, paused ? 0 : real, speed));
        }
        tower.update(rows, time > view.startTime, shot.car, picked);
        map.update(view, time, shot.car);

        const onAir = rows.find((row) => row.car === shot.car);
        // A moment about two cars names both: the rival is the one the picture is not on.
        const other = shot.moment.rival === undefined ? -1 : shot.moment.rival === shot.car ? shot.moment.car : shot.moment.rival;
        const rival = rows.find((row) => row.car === other && row.car !== shot.car) ?? null;
        // In qualifying a car that still waits for its turn is no news.
        if (onAir && time > view.startTime && !resultsUp && onAir.timed?.state !== 'waiting') card.update(onAir, rival, real, picked !== null);

        if (ended && !resultsUp) {
          over += real;
          if (over >= LINGER) results();
        }
        idleFor += real;
        setClass(body, 'idle', idleFor > IDLE && !paused && !resultsUp);
      }

      // The first frame builds the shaders, which can take a moment. Then the graphics come in.
      frame(0);
      loading.hidden = true;
      timing.hidden = mapBox.hidden = controls.hidden = false;
      pitWallBox.hidden = !playing;
      show = {
        frame,
        pick: (car) => {
          if (car !== picked && (car !== null || picked !== null)) pick(car ?? picked);
        },
        skip() {
          // After a look around, the same button brings the results back.
          if (resultsUp) return void (resultsBox.hidden = false);
          skipping = true;
          setPaused(false);
        },
        toggleGaps() {
          tower.interval = !tower.interval;
          setText($('gap-mode'), tower.interval ? 'Interval' : 'Gap');
        },
        finishNow() {
          live.runTo(Infinity);
          skipping = true;
        },
        info: () => ({
          session: session.label,
          time,
          finished: live.finished,
          results: resultsUp && !resultsBox.hidden,
          caption: captionBox.classList.contains('show') ? captionBox.textContent : '',
          first: $('tower').querySelector('li:not(.hidden)') && [...$('tower').querySelectorAll<HTMLElement>('li')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]!.textContent,
          ...picture.info(),
        }),
      };
    });
  }

  let frozen = false;
  let last = performance.now();
  requestAnimationFrame(function tick(now) {
    requestAnimationFrame(tick);
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!frozen) show?.frame(real);
  });

  // For checks and screenshots: stop the page's own clock and move on to a time, and stay with one car if asked.
  // They draw only the last frame: a machine without a graphics card would take minutes otherwise.
  Object.assign(window, {
    voltx: {
      goTo(t: number, car?: number) {
        frozen = true;
        if (!show) return null;
        if (car !== undefined) show.pick(car);
        for (let was = -1, now = show.info().time as number; now < t - 1e-6 && now !== was && !show.info().finished; was = now, now = show.info().time as number) show.frame(Math.min(1 / 30, (t - now) / speed), false);
        // The last stretch of a session that ended on the way.
        for (let was = -1, now = show.info().time as number; now < t - 1e-6 && now !== was; was = now, now = show.info().time as number) show.frame(Math.min(1 / 30, (t - now) / speed), false);
        $('tower').classList.add('still');
        show.frame(0);
        requestAnimationFrame(() => $('tower').classList.remove('still'));
        return show.info();
      },
      /** Let `seconds` of the viewer's time pass, in frames of 1/30 s. */
      run(seconds: number) {
        frozen = true;
        for (let left = seconds; left > 1e-6; left -= 1 / 30) show?.frame(Math.min(1 / 30, left), left <= 1 / 30);
        return show?.info();
      },
      skip() {
        frozen = true;
        show?.finishNow();
        show?.frame(0);
        show?.frame(0);
        return show?.info();
      },
      /** Press a button of the results by its place, 0 the main one. Wait for `voltx.ready()` after it. */
      press(button = 0) {
        resultsBox.querySelectorAll<HTMLElement>('footer button')[button]?.click();
      },
      /** True when a session is on and nothing is loading. */
      ready: () => show !== null && loading.hidden,
    },
  });

  // The event: qualifying session after session, then the race.
  const done: QualifyingLap[][] = [];
  let quiet = hosted ? !hosted.qualifying : params.get('from') === 'race';
  for (;;) {
    const session = nextSession(event, done);
    if (!session) break;
    if (session.kind === 'race') (session.setup as StreetSetup).series = series;
    if (quiet && session.kind !== 'race') {
      done.push((await runQuietly(session)).laps);
      continue;
    }
    const mine = placesOf(session);
    let plans: CarPlan[] = [];
    if (session.kind === 'race' && mine.length > 0) {
      waiting('The race plan', show !== null);
      await nextFrame();
      const { map, out, zone } = energyMap(session);
      loading.hidden = true;
      plans = await askPlan(body, hosted?.title ? hosted.title : round ? `Round ${season!.rounds.length + 1}: ${roundName(round)}` : `Race at ${entry.name}`, event.laps, map, mine.map((car) => ({ car, entry: session.setup.entries[car]! })), series, out, zone);
      plans.forEach((plan, i) => (session.setup.entries[mine[i]!]!.calls = { ...entryCalls(plan) }));
    }
    const played = await play(session, done, plans);
    loading.hidden = false;
    done.push(played.laps);
    quiet = played.quiet;
  }
}

const loading = el(document.body, 'div', 'loading');
const note = el(loading, 'div');
document.body.classList.add('race');
setText(note, 'Loading the race');
start(loading, note).catch((error: unknown) => {
  console.error(error);
  loading.hidden = false;
  loading.className = '';
  setText(note, 'The race could not start. Reload the page to try again.');
});
