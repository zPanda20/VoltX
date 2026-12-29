/** The 3D picture: the track's world, the cars with their damage, and the cameras the director chooses. */
import { sampleCar, sampleChannel, type RaceSetup, type TimelineView } from 'race-manager-3d-engine';
import { DIRECTOR, LiveDirector, type CameraSpot, type DirectorConfig, type Shot } from 'race-manager-3d-engine/director';
import { AdaptiveResolution, CameraRig, CarField, createStage, Effects, RaceCar, type CarTemplate, type Stage } from 'race-manager-3d-engine/render';
import { DamageView, type CarParts } from '../../assets/cars/damage.ts';
import { makeOf } from '../../data/makes.ts';
import { outfit } from '../../liveries/outfit.ts';
import type { Scene } from '../../tracks/scenery/monaco.ts';
import type { Chassis } from '../../assets/cars/cars.ts';
import { loadChassis, loadPieces } from '../../shared/cars.ts';
import { unpackParts, type ModeZone } from '../../shared/street.ts';
import { TRACKS, type TrackId } from '../../shared/tracks.ts';
import { DAMP_FROM, flagAt, weatherAt } from './conditions.ts';
import { SafetyCarView } from './safetyCar.ts';
import { Weather } from './weather.ts';
import { paintZone } from './zone.ts';

/**
 * What the director looks for besides the engine's own moments: the things only these rules have.
 * Leaning on a car is worth more than plain contact, because it is the move the series is about.
 */
export const STREET_DIRECTOR: DirectorConfig = {
  ...DIRECTOR,
  moments: {
    ...DIRECTOR.moments,
    lean: { score: 7, lead: 1.6, tail: 2.6, cams: { trackside: 1, heli: 0.9, rear: 0.85, chase: 0.8 } },
    dive: { score: 7, lead: 1.6, tail: 3.5, cams: { trackside: 1, heli: 0.9, rear: 0.85, chase: 0.8 } },
    damage: { score: 8, lead: 1.2, tail: 2.8, cams: { trackside: 1, chase: 0.85, heli: 0.7 } },
    'pit-stop': { score: 4.5, lead: 0.5, tail: 4, cams: { pit: 1, heli: 0.6, chase: 0.5 } },
    'timed-lap': { score: 9, lead: 4, tail: 1.5, cams: { trackside: 1, heli: 0.7, chase: 0.6 } },
    empty: { score: 6, lead: 0.5, tail: 3, cams: { trackside: 1, chase: 0.8, heli: 0.6 } },
  },
  samePlace: ['pit-stop'],
  events: {
    lean: (event, add) => add('lean', event.t, event.cars[0]!, { rival: event.cars[1] }),
    dive: (event, add) => add('dive', event.t, event.cars[0]!, { rival: event.cars[1] }),
    damage: (event, add) => {
      if (event.value === 2) add('damage', event.t, event.cars[0]!);
    },
    'pit-in': (event, add) => add('pit-stop', event.t, event.cars[0]!),
    empty: (event, add) => add('empty', event.t, event.cars[0]!),
    // Qualifying: a car crossing the line at the end of its timed lap.
    'lap-time': (event, add) => add('timed-lap', event.t, event.cars[0]!),
  },
};

/** The cars that have been taken away by time `t`: those that had stopped before a yellow ended. */
function clearedAt(view: TimelineView, t: number): Set<number> {
  const green = Math.max(-1, ...view.events.filter((e) => e.type === 'yellow-ends' && e.t <= t).map((e) => e.t));
  return new Set(green < 0 ? [] : view.events.filter((e) => e.type === 'failure' && e.note === 'retired' && e.t < green).flatMap((e) => e.cars));
}

/** The water from which the engine's full spray is up. It is made for fields half this size: more of it and nothing can be seen. */
const SPRAY_FROM = 0.85;
/** How bright smoke and spray are under a grey sky. */
const GREY_LIGHT = 0.72;

/** Seconds the cameras move on in a frame in which the race didn't. */
const STILL = 1 / 240;

export class Picture {
  /** The shot on air. */
  shot!: Shot;
  private readonly resolution: AdaptiveResolution;
  private readonly field: CarField;
  private readonly spots: CameraSpot[];
  /** Each chassis is loaded once, for every session. */
  private readonly templates = new Map<Chassis, CarTemplate>();
  private readonly pieces = new Map<Chassis, CarParts | null>();
  private damage: (DamageView | null)[] = [];
  private cars: RaceCar[] = [];
  /** Has there been a word about the weather in this session? A wet race is wet from its first frame. */
  private heard = false;
  private rig!: CameraRig;
  private director!: LiveDirector;

  /**
   * The track's world, without cars: `show` brings a session's.
   * @param bodyOf a team's chassis
   */
  constructor(canvas: HTMLCanvasElement, id: TrackId, world: Scene, private readonly bodyOf: (team: string) => Chassis = (team) => makeOf(team).chassis) {
    this.world = world;
    const track = this.world.track;
    this.stage = createStage(canvas, track, this.world.stage);
    this.world.setUp(this.stage);
    this.stage.scene.add(this.world.group);
    this.stage.scene.add(this.effects.object);
    this.field = new CarField(this.stage.scene, this.effects, track);
    this.safetyCar = new SafetyCarView(track);
    this.stage.scene.add(this.safetyCar.object);
    this.weather = new Weather(this.stage, this.world.group);
    this.spots = TRACKS[id].spots(this.world);
    this.resolution = new AdaptiveResolution(this.stage.renderer);
  }
  private readonly world: Scene;
  private readonly stage: Stage;
  private readonly effects = new Effects();
  private readonly weather: Weather;
  private readonly safetyCar: SafetyCarView;

  /**
   * The cars of a session, and a director for it. The cars of the session before are thrown away.
   * @param view needs its first frame
   * @param favour cars the director shows a little more often: the player's
   */
  async show(setup: RaceSetup, view: TimelineView, favour: number[] = []): Promise<void> {
    const chassisOf = (i: number) => this.bodyOf(setup.entries[i]!.driver.team);
    for (const chassis of new Set(setup.entries.map((_, i) => chassisOf(i)))) {
      if (this.templates.has(chassis)) continue;
      this.templates.set(chassis, (await loadChassis(chassis))[1]);
      this.pieces.set(chassis, (await loadPieces(chassis))[1]);
    }
    const cars = await Promise.all(
      setup.entries.map(async ({ driver }, i) => {
        const car = new RaceCar(this.templates.get(chassisOf(i))!);
        await car.applyLivery(outfit(driver.team, driver.number, chassisOf(i)));
        car.setNumber(driver.number);
        return car;
      }),
    );
    this.field.setCars(cars);
    this.cars = cars;
    this.weather.snap(0, 0);
    this.heard = false;
    this.damage = cars.map((car, i) => {
      const parts = this.pieces.get(chassisOf(i));
      return parts ? new DamageView(car, parts) : null;
    });
    const track = this.world.track;
    this.rig = new CameraRig(this.stage, track, this.spots, this.effects);
    this.director = new LiveDirector(view, track, this.spots, favour, STREET_DIRECTOR);
    this.shot = this.director.shot;
    this.rig.cutTo(this.shot.cam, this.shot.spot);
    this.rig.snap();
  }

  /**
   * Draw the race at time t.
   * @param passed race seconds since the last frame
   * @param real seconds the viewer waited for this one
   * @param only stay with this car
   * @param safetyCar where it is, in metres into the race, or null
   * @param draw false to move everything on without drawing, on the way to a frame that is
   */
  frame(view: TimelineView, t: number, passed: number, real: number, only: number | null = null, draw = true, safetyCar: number | null = null): Shot {
    const { stage, world, rig } = this;
    this.resolution.frame(real * 1000);
    stage.resize();
    const next = this.director.update(t, real, only);
    const cut = next !== this.shot;
    if (cut) rig.cutTo(next.cam, next.spot);
    this.shot = next;
    const sky = weatherAt(view.events, t);
    if (sky && !this.heard) this.weather.snap(sky.rain, sky.water);
    this.heard = sky !== null;
    this.field.wetness = !sky || sky.water < DAMP_FROM ? 'dry' : sky.water < SPRAY_FROM ? 'damp' : 'wet';
    this.effects.light = 1 - (1 - GREY_LIGHT) * Math.min(1, (sky?.water ?? 0) * 2);
    this.field.update(view, t, passed);
    this.safetyCar.update(safetyCar, flagAt(view.events, t)?.phase !== 'ending', t);
    // Marshals clear the road under a yellow: what stood there is gone when it goes green.
    const cleared = clearedAt(view, t);
    this.cars.forEach((car, i) => (car.object.visible = !cleared.has(i)));
    this.damage.forEach((shown, i) => shown?.show(unpackParts(sampleChannel(view, t, i, 'damage'))));
    const frame = { car: sampleCar(view, t, next.car), flying: next.cam === 'heli', cut, seconds: passed };
    world.beforeCamera(stage, frame);
    // The rig divides by the time that passed. While the race stands still it glides on gently, so a picked car still comes into view.
    // The director says which car, also for the helicopter: left free, the rig would film a fight of its own choosing
    // while the card and the tower name the director's car.
    rig.update(view, t, next.car, Math.max(passed, STILL));
    world.afterCamera(stage, frame);
    this.weather.update(sky?.rain ?? 0, sky?.water ?? 0, passed, cut);
    if (draw) stage.renderer.render(stage.scene, stage.camera);
    return next;
  }

  /** Paint the Attack Mode zone on the road. */
  markZone(zone: ModeZone): void {
    this.stage.scene.add(paintZone(this.world.track, zone));
  }

  /** Playback jumped: no gliding there, and no smoke from before. */
  jumped(view: TimelineView, t: number): void {
    this.rig.snap();
    const sky = weatherAt(view.events, t);
    this.weather.snap(sky?.rain ?? 0, sky?.water ?? 0);
    this.field.preroll(view, t);
  }

  /** For checks: what the last frame cost. */
  info() {
    const { triangles, calls } = this.stage.renderer.info.render;
    return { triangles, calls, camera: this.shot.cam, car: this.shot.car, moment: this.shot.moment.kind, at: this.stage.camera.position.toArray().map(Math.round) };
  }
}
