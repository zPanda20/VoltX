/**
 * The plain viewer: runs a race in the page and shows it 1.5 s behind, through
 * the engine's director. ?seed=7&laps=8&track=tempelhof picks the race.
 */
import config from '../../config/street.json' with { type: 'json' };
import { createRace, createRaceContext, initPhysics, raceResults, sampleCar, sampleChannel, standingsAt, step, TICK, TimelineBuffer, Track, writeFrame } from 'race-manager-3d-engine';
import { LiveDirector } from 'race-manager-3d-engine/director';
import { AdaptiveResolution, CameraRig, CarField, createStage, Effects, RaceCar } from 'race-manager-3d-engine/render';
import { street } from '../../rules/street/index.ts';
import { qualify } from '../../rules/street/qualifying.ts';
import { standInSetup } from './standIn.ts';
import { loadChassis, loadPieces } from '../../shared/cars.ts';
import { TRACKS, trackId } from '../../shared/tracks.ts';
import { damageFrom, DamageView } from '../../assets/cars/damage.ts';
import { makeOf } from '../../data/makes.ts';

/** How far the picture runs behind the race, so the director can look ahead (s). */
const DELAY = 1.5;
/** Ticks between two frames of the picture. */
const FRAME_EVERY = 4;
function wholeNumber(name: string, fallback: number, min: number, max: number) {
  const value = Number(new URLSearchParams(location.search).get(name) ?? fallback);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

async function start() {
  await initPhysics();
  const chosen = trackId(new URLSearchParams(location.search).get('track'));
  const { def, build, credits: text } = TRACKS[chosen];
  const menu = document.querySelector<HTMLSelectElement>('#track')!;
  menu.append(...Object.entries(TRACKS).map(([id, { label }]) => new Option(label, id, id === chosen, id === chosen)));
  // Another track is another race: load the page again, with the same seed and laps.
  menu.addEventListener('change', () => {
    const address = new URL(location.href);
    address.searchParams.set('track', menu.value);
    location.href = address.href;
  });
  const world = await build();
  const track = world.track;
  const drawn = standInSetup(wholeNumber('seed', 7, 0, 2 ** 31 - 1), wholeNumber('laps', config.race.laps, 1, 50));
  const road = new Track(def);
  // Qualifying is run without a picture: this plain page only shows the race on the grid it made. ?grid=drawn skips it.
  const setup = new URLSearchParams(location.search).get('grid') === 'drawn' ? drawn : qualify(road, drawn).race.setup;
  const race = createRace(createRaceContext(road, street), setup, { frames: 'latest' });
  const buffer = new TimelineBuffer(race.info(), FRAME_EVERY);
  buffer.addFrame(0, writeFrame(race));

  const stage = createStage(document.querySelector<HTMLCanvasElement>('#view')!, track, world.stage);
  world.setUp(stage);
  stage.scene.add(world.group);
  const credits = document.body.appendChild(document.createElement('p'));
  credits.textContent = text.join(' ');
  credits.style.cssText = 'position:fixed;right:8px;bottom:4px;margin:0;max-width:60vw;font:10px sans-serif;color:#fff;text-shadow:0 0 3px #000;text-align:right';
  const effects = new Effects();
  stage.scene.add(effects.object);
  // Each chassis in the race is loaded once and shared by its teams.
  const chassis = new Set(setup.entries.map(({ driver }) => makeOf(driver.team).chassis));
  const templates = new Map(await Promise.all([...chassis].map(loadChassis)));
  const field = new CarField(stage.scene, effects, track);
  const cars = await Promise.all(
    setup.entries.map(async ({ driver }) => {
      const { chassis, colors } = makeOf(driver.team);
      const car = new RaceCar(templates.get(chassis)!);
      const [paint, paint2] = colors;
      await car.applyLivery({ paint, paint2 });
      car.setNumber(driver.number);
      return car;
    }),
  );
  field.setCars(cars);
  const pieces = new Map(await Promise.all([...chassis].map(loadPieces)));
  const damage = cars.map((car, i) => {
    const parts = pieces.get(makeOf(setup.entries[i]!.driver.team).chassis);
    return parts ? new DamageView(car, parts) : null;
  });
  // The cameras Core leaves out are Monaco's.
  const spots = TRACKS[chosen].spots(world);
  const rig = new CameraRig(stage, track, spots, effects);
  const director = new LiveDirector(buffer, track, spots);
  const resolution = new AdaptiveResolution(stage.renderer);

  const lap = document.querySelector<HTMLElement>('#lap')!;
  const rows = setup.entries.map(() => {
    const row = document.querySelector('#order')!.appendChild(document.createElement('li'));
    row.append(...['span', 'i', 'span', 'span'].map((tag) => document.createElement(tag)));
    return row;
  });

  let time = 0;
  let shot = director.shot;
  rig.cutTo(shot.cam, shot.spot);

  function advance(dt: number) {
    const target = time + dt;
    while (!race.finished && race.tick * TICK < target + DELAY) {
      buffer.addEvents(step(race).events);
      if (race.tick % FRAME_EVERY === 0) buffer.addFrame(race.tick, writeFrame(race));
      if (race.finished) buffer.finish(raceResults(race));
    }
    time = Math.min(target, buffer.endTime);
    const next = director.update(time, dt);
    const cut = next !== shot;
    if (cut) rig.cutTo(next.cam, next.spot);
    shot = next;
    field.update(buffer, time, dt);
    damage.forEach((view, i) => view?.show(damageFrom(sampleChannel(buffer, time, i, 'damage'))));
    const view = { car: sampleCar(buffer, time, shot.car), flying: shot.cam === 'heli', cut, seconds: dt };
    world.beforeCamera(stage, view);
    rig.update(buffer, time, shot.car, dt);
    world.afterCamera(stage, view);
  }

  function showOrder() {
    const order = standingsAt(buffer, time);
    lap.textContent = `Lap ${Math.min(buffer.laps, Math.max(1, order[0]!.lap))} of ${buffer.laps}`;
    order.forEach((s, i) => {
      const [place, bar, name, gap] = rows[i]!.children as unknown as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
      place.textContent = String(s.position);
      const { team, number } = setup.entries[s.car]!.driver;
      const make = makeOf(team);
      bar.style.background = `linear-gradient(${make.colors[0]} 60%, ${make.colors[1]} 60%)`;
      name.textContent = `${make.name} ${number}`;
      gap.textContent = s.retired ? 'Out' : s.gap ? `+${s.gap.toFixed(1)}` : '';
    });
  }

  function draw() {
    stage.renderer.render(stage.scene, stage.camera);
    showOrder();
  }

  let paused = false;
  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last;
    last = now;
    if (paused) return;
    resolution.frame(ms);
    stage.resize();
    advance(Math.min(0.1, ms / 1000));
    draw();
  });

  // For checks and screenshots: stop the clock and move on to a time, and look at one car if asked.
  Object.assign(window, {
    voltx: {
      goTo(t: number, car?: number) {
        paused = true;
        stage.resize();
        while (time < Math.min(t, buffer.endTime) - 1e-6) advance(Math.min(1 / 30, t - time));
        if (car !== undefined) {
          rig.cutTo('rear', null);
          rig.update(buffer, time, car, 1 / 30);
        }
        draw();
        return { time, finished: race.finished, camera: shot.cam, triangles: stage.renderer.info.render.triangles, calls: stage.renderer.info.render.calls };
      },
    },
  });
}

start().catch((error: unknown) => {
  console.error(error);
  document.querySelector('#lap')!.textContent = 'The race could not start. Reload the page to try again.';
});
