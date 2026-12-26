/**
 * The plain viewer: runs a race in the page and shows it 1.5 s behind, through
 * the engine's director. ?seed=7&laps=5 picks the race.
 */
import { createRace, createRaceContext, initPhysics, raceResults, sampleCar, standingsAt, step, TICK, TimelineBuffer, Track, writeFrame } from 'race-manager-3d-engine';
import { buildCameraSpots, LiveDirector, trackWorld } from 'race-manager-3d-engine/director';
import { AdaptiveResolution, CameraRig, CarField, createStage, Effects, prepareCar, RaceCar } from 'race-manager-3d-engine/render';
import { street } from '../../rules/street/index.ts';
import { BOX_CAR, buildBoxCar, COLORS, standInSetup } from './standIn.ts';
import { CREDITS, monaco } from '../../tracks/index.ts';
import { buildMonaco } from '../../tracks/scenery/monaco.ts';

/** How far the picture runs behind the race, so the director can look ahead (s). */
const DELAY = 1.5;
/** Ticks between two frames of the picture. */
const FRAME_EVERY = 4;
const colorsOf = (car: number) => COLORS[(car >> 1) % COLORS.length]!;

function wholeNumber(name: string, fallback: number, min: number, max: number) {
  const value = Number(new URLSearchParams(location.search).get(name) ?? fallback);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

async function start() {
  await initPhysics();
  const world = buildMonaco();
  const track = world.track;
  const setup = standInSetup(wholeNumber('seed', 7, 0, 2 ** 31 - 1), wholeNumber('laps', 5, 1, 50));
  const race = createRace(createRaceContext(new Track(monaco), street), setup, { frames: 'latest' });
  const buffer = new TimelineBuffer(race.info(), FRAME_EVERY);
  buffer.addFrame(0, writeFrame(race));

  const stage = createStage(document.querySelector<HTMLCanvasElement>('#view')!, track, world.stage);
  world.setUp(stage);
  stage.scene.add(world.group);
  const credits = document.body.appendChild(document.createElement('p'));
  credits.textContent = CREDITS.join(' ');
  credits.style.cssText = 'position:fixed;right:8px;bottom:4px;margin:0;max-width:60vw;font:10px sans-serif;color:#fff;text-shadow:0 0 3px #000;text-align:right';
  const effects = new Effects();
  stage.scene.add(effects.object);
  const template = prepareCar(buildBoxCar(), BOX_CAR);
  const field = new CarField(stage.scene, effects, track);
  field.setCars(
    await Promise.all(
      setup.entries.map(async ({ driver }, i) => {
        const car = new RaceCar(template);
        const [paint, paint2] = colorsOf(i);
        await car.applyLivery({ paint, paint2 });
        car.setNumber(driver.number);
        return car;
      }),
    ),
  );
  const spots = buildCameraSpots(track, trackWorld(track, world.solids));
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
      bar.style.background = colorsOf(s.car)[0];
      name.textContent = setup.entries[s.car]!.driver.code;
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

  // For checks and screenshots: stop the clock and move on to a time.
  Object.assign(window, {
    voltx: {
      goTo(t: number) {
        paused = true;
        stage.resize();
        while (time < Math.min(t, buffer.endTime) - 1e-6) advance(Math.min(1 / 30, t - time));
        draw();
        return { time, finished: race.finished, camera: shot.cam, triangles: stage.renderer.info.render.triangles };
      },
    },
  });
}

start().catch((error: unknown) => {
  console.error(error);
  document.querySelector('#lap')!.textContent = 'The race could not start. Reload the page to try again.';
});
