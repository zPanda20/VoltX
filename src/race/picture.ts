/** The 3D picture: the track's world, the cars with their damage, and the cameras the director chooses. */
import { sampleCar, sampleChannel, type RaceSetup, type TimelineView } from 'race-manager-3d-engine';
import { DIRECTOR, LiveDirector, type DirectorConfig, type Shot } from 'race-manager-3d-engine/director';
import { AdaptiveResolution, CameraRig, CarField, createStage, Effects, RaceCar, type Stage } from 'race-manager-3d-engine/render';
import { DamageView } from '../../assets/cars/damage.ts';
import { makeOf } from '../../data/makes.ts';
import type { Scene } from '../../tracks/scenery/monaco.ts';
import { loadChassis, loadPieces } from '../../shared/cars.ts';
import { unpackParts } from '../../shared/street.ts';
import { TRACKS, type TrackId } from '../../shared/tracks.ts';

/**
 * What the director looks for besides the engine's own moments: the things only these rules have.
 * A hip check is worth more than plain contact, because it is the move the series is about.
 */
export const STREET_DIRECTOR: DirectorConfig = {
  ...DIRECTOR,
  moments: {
    ...DIRECTOR.moments,
    'hip-check': { score: 7, lead: 1.6, tail: 2.6, cams: { trackside: 1, heli: 0.9, rear: 0.85, chase: 0.8 } },
    damage: { score: 8, lead: 1.2, tail: 2.8, cams: { trackside: 1, chase: 0.85, heli: 0.7 } },
    'pit-stop': { score: 4.5, lead: 0.5, tail: 4, cams: { pit: 1, heli: 0.6, chase: 0.5 } },
    empty: { score: 6, lead: 0.5, tail: 3, cams: { trackside: 1, chase: 0.8, heli: 0.6 } },
  },
  samePlace: ['pit-stop'],
  events: {
    lean: (event, add) => add('hip-check', event.t, event.cars[0]!, { rival: event.cars[1] }),
    damage: (event, add) => {
      if (event.value === 2) add('damage', event.t, event.cars[0]!);
    },
    'pit-in': (event, add) => add('pit-stop', event.t, event.cars[0]!),
    empty: (event, add) => add('empty', event.t, event.cars[0]!),
  },
};

/** Seconds the cameras move on in a frame in which the race didn't. */
const STILL = 1 / 240;

export class Picture {
  /** The shot on air. */
  shot: Shot;
  private readonly resolution: AdaptiveResolution;

  private constructor(
    private readonly world: Scene,
    private readonly stage: Stage,
    private readonly field: CarField,
    private readonly damage: (DamageView | null)[],
    private readonly rig: CameraRig,
    private readonly director: LiveDirector,
  ) {
    this.resolution = new AdaptiveResolution(stage.renderer);
    this.shot = director.shot;
    rig.cutTo(this.shot.cam, this.shot.spot);
  }

  /** @param view needs its first frame */
  static async create(canvas: HTMLCanvasElement, id: TrackId, setup: RaceSetup, view: TimelineView): Promise<Picture> {
    const world = TRACKS[id].build();
    const track = world.track;
    const stage = createStage(canvas, track, world.stage);
    world.setUp(stage);
    stage.scene.add(world.group);
    const effects = new Effects();
    stage.scene.add(effects.object);
    // Each chassis in the race is loaded once and shared by its teams.
    const chassis = [...new Set(setup.entries.map(({ driver }) => makeOf(driver.team).chassis))];
    const templates = new Map(await Promise.all(chassis.map(loadChassis)));
    const pieces = new Map(await Promise.all(chassis.map(loadPieces)));
    const field = new CarField(stage.scene, effects, track);
    const cars = await Promise.all(
      setup.entries.map(async ({ driver }) => {
        const { chassis, colors } = makeOf(driver.team);
        const car = new RaceCar(templates.get(chassis)!);
        await car.applyLivery({ paint: colors[0], paint2: colors[1] });
        car.setNumber(driver.number);
        return car;
      }),
    );
    field.setCars(cars);
    const damage = cars.map((car, i) => {
      const parts = pieces.get(makeOf(setup.entries[i]!.driver.team).chassis);
      return parts ? new DamageView(car, parts) : null;
    });
    const spots = TRACKS[id].spots(world);
    const rig = new CameraRig(stage, track, spots, effects);
    return new Picture(world, stage, field, damage, rig, new LiveDirector(view, track, spots, [], STREET_DIRECTOR));
  }

  /**
   * Draw the race at time t.
   * @param passed race seconds since the last frame
   * @param real seconds the viewer waited for this one
   * @param only stay with this car
   * @param draw false to move everything on without drawing, on the way to a frame that is
   */
  frame(view: TimelineView, t: number, passed: number, real: number, only: number | null = null, draw = true): Shot {
    const { stage, world, rig } = this;
    this.resolution.frame(real * 1000);
    stage.resize();
    const next = this.director.update(t, real, only);
    const cut = next !== this.shot;
    if (cut) rig.cutTo(next.cam, next.spot);
    this.shot = next;
    this.field.update(view, t, passed);
    this.damage.forEach((shown, i) => shown?.show(unpackParts(sampleChannel(view, t, i, 'damage'))));
    const frame = { car: sampleCar(view, t, next.car), flying: next.cam === 'heli', cut, seconds: passed };
    world.beforeCamera(stage, frame);
    // The rig divides by the time that passed. While the race stands still it glides on gently, so a picked car still comes into view.
    // The director says which car, also for the helicopter: left free, the rig would film a fight of its own choosing
    // while the card and the tower name the director's car.
    rig.update(view, t, next.car, Math.max(passed, STILL));
    world.afterCamera(stage, frame);
    if (draw) stage.renderer.render(stage.scene, stage.camera);
    return next;
  }

  /** Playback jumped: no gliding there, and no smoke from before. */
  jumped(view: TimelineView, t: number): void {
    this.rig.snap();
    this.field.preroll(view, t);
  }

  /** For checks: what the last frame cost. */
  info() {
    const { triangles, calls } = this.stage.renderer.info.render;
    return { triangles, calls, camera: this.shot.cam, car: this.shot.car, moment: this.shot.moment.kind, at: this.stage.camera.position.toArray().map(Math.round) };
  }
}
