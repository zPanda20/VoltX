/**
 * Monaco as it is seen: the engine's road, the real land and sea, the town with its landmarks and boats, the walls,
 * the pit lane and the tunnel. Put together as Parc Fermé does it (client/src/race/world.ts and broadcast.ts).
 *
 * The picture has a Track of its own, because the land changes `heightAt` beside the road. Keep the race's Track
 * apart, or the page and a headless run could differ.
 */
import { barriersOf, Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import { buildTrackModel, type Stage } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { monaco } from '../index.ts';
import { buildLand } from './land.ts';
import { buildPitLane } from './pitLane.ts';
import { buildRoadside } from './roadside.ts';
import { Room } from './room.ts';
import { buildSea } from './sea.ts';
import { buildTown } from './town.ts';

const SKY = '#c9dbe8';
/** The pit lane's stands and boards. */
const COLOURS = ['#26477a', '#c8262c', '#f4f3ee'];
const PIT_FLOORS = 2;
/** Where the haze starts and ends (m): the mountains behind the town have to show. */
const HAZE: [near: number, far: number] = [700, 5600];
/** How far off the town keeps from the road's edge (m), as in Parc Fermé. */
const TOWN_GAP = 1.5;
/** Seconds in which the roof of the tunnel fades, and how much of it is left then. */
const ROOF_FADE = 0.25;
const ROOF_LEFT = 0.08;

export interface Frame {
  /** The car the picture is about. */
  car: { x: number; y: number; z: number };
  /** Is this a view from the helicopter? It stays above the town. */
  flying: boolean;
  /** Has the camera just cut? Then the roof doesn't fade, it changes at once. */
  cut: boolean;
  /** Seconds since the last picture. */
  seconds: number;
}

export interface Scene {
  /** For everything that draws or films: the camera rig, the spots and the director. Not for the race. */
  track: Track;
  group: THREE.Group;
  /** What cameras can't see through. */
  solids: Solid[];
  /** The colours for createStage. */
  stage: { sky: string; ground: string };
  /** Once, on a new stage: how far the camera sees. */
  setUp(stage: Stage): void;
  /** Every frame, before the camera rig moves. */
  beforeCamera(stage: Stage, frame: Frame): void;
  /** Every frame, after it: from above, the roof of the tunnel would hide the car. */
  afterCamera(stage: Stage, frame: Frame): void;
}

export function buildMonaco(): Scene {
  const track = new Track(monaco);
  const land = buildLand(track)!;
  const barriers = barriersOf(track, () => TOWN_GAP);
  const town = buildTown(track, land, new Room(track, barriers))!;
  land.over.push(...town.over);
  const pits = buildPitLane(track, COLOURS, PIT_FLOORS);
  const roads = buildTrackModel(track);
  const plain = roads.getObjectByName('Ground') as THREE.Mesh;
  plain.removeFromParent();
  plain.geometry.dispose();
  const sea = buildSea(land.sea!, SKY);
  sea.name = 'Sea';
  const group = new THREE.Group();
  group.name = 'Monaco';
  group.add(sea, land.ground, land.roof!, roads, ...buildRoadside(track), ...town.meshes, pits.group);

  return {
    track,
    group,
    solids: [...land.solids, ...town.solids, ...pits.solids],
    stage: { sky: SKY, ground: '#8d877c' },
    setUp(stage) {
      stage.camera.far = 12_000;
      stage.camera.updateProjectionMatrix();
      stage.scene.fog = new THREE.Fog(SKY, ...HAZE);
      // The engine's bias comes to a third of a metre, which makes low cars seem to float.
      stage.scene.traverse((o) => {
        if (o instanceof THREE.DirectionalLight) o.shadow.bias = -0.00005;
      });
    },
    beforeCamera(stage, { car, flying }) {
      stage.groundAt = flying ? (x, z) => land.floorUnderHelicopter(x, z, car.y) : land.floorAt;
    },
    afterCamera(stage, { car, cut, seconds }) {
      const hidden = stage.camera.position.y > car.y + 5 && land.inTunnel(car.x, car.z);
      const share = cut ? 1 : 1 - Math.exp(-seconds / ROOF_FADE);
      for (const { material } of land.over) {
        material.opacity += ((hidden ? ROOF_LEFT : 1) - material.opacity) * share;
        const solid = material.opacity > 0.99;
        if (material.transparent !== solid) continue;
        material.transparent = !solid;
        material.depthWrite = solid;
        material.needsUpdate = true;
      }
    },
  };
}
