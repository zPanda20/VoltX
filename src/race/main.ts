/**
 * The broadcast: a race in the page as television would show it. The race is simulated here while it is watched,
 * and the picture runs a moment behind, so that the director can cut to something just before it happens.
 *
 * ?track=bern&seed=7&laps=5 picks the race. Space pauses, 1, 2 and 4 set the speed, Escape gives the picture back to the director.
 */
import './race.css';
import { createRaceContext, initPhysics, leaderLap, standingsAt, Track } from 'race-manager-3d-engine';
import { street } from '../../rules/street/index.ts';
import { standInSetup } from '../viewer/standIn.ts';
import { Captions } from './graphics/captions.ts';
import { el, setClass, setText } from './graphics/dom.ts';
import { Lights } from './graphics/lights.ts';
import { NameCard } from './graphics/nameCard.ts';
import { showResults } from './graphics/results.ts';
import { Tower } from './graphics/tower.ts';
import { TrackMap } from './graphics/trackMap.ts';
import { LiveRace } from './live.ts';
import { Picture } from './picture.ts';
import { holdCoast, towerRows } from './rows.ts';
import { TRACKS, trackId } from '../../shared/tracks.ts';
import { TRACK_NAMES, type Session } from './session.ts';
import { CaptionQueue } from './story.ts';

/** How far the picture runs behind the race (s the viewer sees). */
const DELAY = 1.5;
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

/** Another race is another page: the same address with these changed. */
function goTo(change: Record<string, string | number>): void {
  const address = new URL(location.href);
  for (const [name, value] of Object.entries(change)) address.searchParams.set(name, String(value));
  location.href = address.href;
}

/** Until qualifying sets the grid and the season says who drives: a race on its own, from the address. */
function sessionFromAddress(): Session {
  return { kind: 'race', label: 'Race', track: trackId(params.get('track')), setup: standInSetup(wholeNumber('seed', 7, 0, 2 ** 31 - 1), wholeNumber('laps', 5, 1, 50)) };
}

const clockWords = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

async function start(loading: HTMLElement, note: HTMLElement) {
  const session = sessionFromAddress();
  const entry = { ...TRACKS[session.track], name: TRACK_NAMES[session.track] };
  const { setup } = session;
  const entries = setup.entries;
  setText(note, `Loading ${entry.name}`);

  const body = document.body;
  const canvas = el(body, 'canvas', 'view');
  const timing = el(body, 'div', 'timing', '<div id="header"><div id="brand">VOLTX</div><div id="titles"><span id="session"></span><strong id="track-name"></strong></div></div><div id="status"><span id="lap"></span><span id="clock"></span><button id="gap-mode" title="Gaps to the leader, or to the car ahead">Gap</button></div><ol id="tower"></ol>');
  const lightsBox = el(body, 'div', 'lights');
  const captionBox = el(body, 'div', 'caption');
  const cardBox = el(body, 'div', 'card');
  const mapBox = el(body, 'div', 'map');
  const controls = el(body, 'div', 'controls', `<button id="pause" title="Pause (space)">Pause</button><span class="sep"></span>${SPEEDS.map((s) => `<button data-speed="${s}" title="Speed (${s})">${s}×</button>`).join('')}<span class="sep"></span><button id="skip" title="Go straight to the result">Skip</button><span class="sep"></span><button id="director" title="Let the director choose the pictures (Esc)">Director</button><span class="sep"></span><select id="track" aria-label="Track"></select><button id="full" title="Full screen">Full screen</button>`);
  const resultsBox = el(body, 'div', 'results');
  resultsBox.hidden = true;
  setText(el(body, 'p', 'credits'), entry.credits.join(' '));
  timing.hidden = mapBox.hidden = controls.hidden = true;
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  setText($('session'), session.label);
  setText($('track-name'), entry.name);

  await initPhysics();
  // Working out the racing lines takes a second or two: let the page say so first.
  await new Promise(requestAnimationFrame);
  const live = new LiveRace(createRaceContext(new Track(entry.def), street), setup);
  const view = live.buffer;
  const picture = await Picture.create(canvas, session.track, setup, view);

  let picked: number | null = null;
  const pick = (car: number | null) => {
    picked = car === picked ? null : car;
    setClass($('director'), 'active', picked === null);
  };
  const tower = new Tower($('tower'), entries, pick);
  const map = new TrackMap(mapBox, new Track(entry.def), entries);
  const captions = new Captions(captionBox, entries);
  const queue = new CaptionQueue(entries.map((e) => e.driver), setup.laps);
  const card = new NameCard(cardBox, entries);
  const lights = new Lights(lightsBox);

  let time = 0;
  let speed = 1;
  let paused = false;
  let skipping = false;
  /** Seconds seen since the last car was home. */
  let over = 0;
  let resultsUp = false;
  /** Until when each car's lift and coast mark stays up. */
  const coasting: number[] = [];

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
  pick(null);
  $('pause').onclick = () => setPaused(!paused);
  for (const button of controls.querySelectorAll<HTMLElement>('[data-speed]')) button.onclick = () => setSpeed(Number(button.dataset.speed));
  $('skip').onclick = () => {
    // After a look around, the same button brings the results back.
    if (resultsUp) return void (resultsBox.hidden = false);
    skipping = true;
    setPaused(false);
  };
  $('director').onclick = () => {
    if (picked !== null) pick(picked);
  };
  $('gap-mode').onclick = () => {
    tower.interval = !tower.interval;
    setText($('gap-mode'), tower.interval ? 'Interval' : 'Gap');
  };
  const menu = $<HTMLSelectElement>('track');
  menu.append(...Object.entries(TRACKS).map(([id, { label }]) => new Option(label, id, id === session.track, id === session.track)));
  menu.onchange = () => goTo({ track: menu.value });
  const full = $('full');
  full.hidden = !document.fullscreenEnabled;
  full.onclick = () => void (document.fullscreenElement ? document.exitFullscreen() : body.requestFullscreen());
  addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === ' ') {
      event.preventDefault();
      setPaused(!paused);
    } else if (SPEEDS.includes(Number(event.key))) setSpeed(Number(event.key));
    else if (event.key === 'Escape' && picked !== null) pick(picked);
  });
  let idleFor = 0;
  for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) addEventListener(type, () => (idleFor = 0));

  function results() {
    resultsUp = true;
    setText($('skip'), 'Results');
    card.hide();
    const winner = entries[view.results[0]!.car]!.driver.name;
    showResults(resultsBox, `${winner} wins at ${entry.name}`, `${session.label}, ${setup.laps} laps`, entries, view.results, {
      'Next race': () => goTo({ seed: setup.seed + 1, track: session.track }),
      'Watch it again': () => goTo({ seed: setup.seed, track: session.track }),
      'Look around': () => {
        resultsBox.hidden = true;
      },
    });
  }

  /** Move the race and the picture on by `real` seconds of the viewer's time, and draw. */
  function frame(real: number, draw = true) {
    const before = time;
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
        loading.hidden = false;
        loading.className = 'over';
        // A lap takes about as long as the first one did; before that, guess.
        setText(note, `Racing to the flag: lap ${Math.min(setup.laps, Math.max(1, live.race.cars[live.race.order[0]!]!.lap))} of ${setup.laps}`);
        return;
      }
    } else if (!paused) {
      const target = time + real * speed;
      live.runTo(target + DELAY * speed, BUDGET.live);
      // A slow machine falls behind the race rather than ahead of what is simulated.
      time = Math.max(time, Math.min(target, live.finished ? view.endTime : view.newest - 0.25));
    }
    const passed = time - before;
    const shot = picture.frame(view, time, passed, real, picked, draw);
    const order = standingsAt(view, time);
    const rows = towerRows(view, time, order, tower.interval);
    holdCoast(rows, time, coasting);
    tower.update(rows, time > view.startTime, shot.car, picked);
    map.update(view, time, shot.car);
    lights.update(time, view.startTime);
    // The start lights have that place until they are gone.
    captions.show(time < view.startTime + 0.6 ? null : queue.update(view.events, time, paused ? 0 : real, speed));

    const onAir = rows.find((row) => row.car === shot.car);
    // A moment about two cars names both: the rival is the one the picture is not on.
    const other = shot.moment.rival === undefined ? -1 : shot.moment.rival === shot.car ? shot.moment.car : shot.moment.rival;
    const rival = rows.find((row) => row.car === other && row.car !== shot.car) ?? null;
    if (onAir && time > view.startTime && !resultsUp) card.update(onAir, rival, real, picked !== null);

    const lap = leaderLap(view, time);
    const flag = order[0]!.finished;
    setText($('lap'), time < view.startTime ? 'Grid' : flag ? 'Finish' : `Lap ${lap}/${view.laps}`);
    setClass($('lap'), 'final', !flag && lap === view.laps && view.laps > 1);
    setClass($('lap'), 'flag', flag);
    setText($('clock'), clockWords(Math.max(0, time - view.startTime)));

    if (live.finished && time >= view.endTime - 1e-6 && !resultsUp) {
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

  let frozen = false;
  let last = performance.now();
  requestAnimationFrame(function tick(now) {
    requestAnimationFrame(tick);
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!frozen) frame(real);
  });

  // For checks and screenshots: stop the page's own clock and move on to a time, and stay with one car if asked.
  Object.assign(window, {
    voltx: {
      goTo(t: number, car?: number) {
        frozen = true;
        if (car !== undefined && car !== picked) pick(car);
        const step = (1 / 30) * speed;
        while (time < Math.min(t, live.finished ? view.endTime : Infinity) - 1e-6) {
          const was = time;
          live.runTo(time + step + DELAY * speed);
          frame(Math.min(1 / 30, (t - time) / speed), false);
          if (time === was) break;
        }
        // Rows that are still sliding to their places would be in the picture.
        tower.settle();
        frame(0);
        return { time, finished: live.finished, caption: captionBox.classList.contains('show') ? captionBox.textContent : '', ...picture.info() };
      },
      /** Let `seconds` of the viewer's time pass, in frames of 1/30 s. */
      run(seconds: number) {
        frozen = true;
        for (let left = seconds; left > 1e-6; left -= 1 / 30) frame(Math.min(1 / 30, left), left <= 1 / 30);
        return { time, finished: live.finished, results: resultsUp, ...picture.info() };
      },
      skip() {
        frozen = true;
        live.runTo(Infinity);
        skipping = true;
        frame(0);
        frame(0);
        return { time, finished: live.finished, results: resultsUp };
      },
    },
  });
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
