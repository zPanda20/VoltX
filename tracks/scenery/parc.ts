/**
 * A circuit from tracks/parc/ as it is seen: Parc Fermé's own drawing code, put together as its client does it
 * (client/src/race/world.ts and broadcast.ts). One function serves all of them.
 *
 * The walls stand where Parc Fermé has them. VoltX has no run-off yet, so cars stop at the road's edge
 * (docs/requests/tracks.md).
 */
import { Track, type TrackDef } from 'race-manager-3d-engine';
import { buildCameraSpots, trackWorld, type CameraSpot, type Solid } from 'race-manager-3d-engine/director';
import { buildTrackModel, type Stage } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { buildGround } from '../parc/client/src/race/ground.ts';
import { buildLand, OVER_TOWN } from '../parc/client/src/race/land.ts';
import { buildScenery } from '../parc/client/src/race/scenery.ts';
import { paintBoards } from '../parc/client/src/race/trackside/boards.ts';
import { buildHorizon } from '../parc/client/src/race/trackside/horizon.ts';
import { lookOf } from '../parc/client/src/race/trackside/looks.ts';
import { OWN_PITS } from '../parc/client/src/race/trackside/ownPits.ts';
import type { Scene } from './monaco.ts';

/** No debris fence this near a TV camera (m), or its posts and wires would be in the picture. As at Bern. */
const LENS = 9;
/** Seconds in which a roof over the lap fades, and how much of it is left then. */
const ROOF_FADE = 0.35;
const ROOF_LEFT = 0.12;
export function buildParc(def: TrackDef): Scene {
  // The picture has a Track of its own: real land changes `heightAt` beside the road.
  const track = new Track(def);
  const look = lookOf(def.id);
  const { palette, haze } = look;
  const land = buildLand(track);
  const scenery = buildScenery(track, land);
  // The boards are painted on a canvas, which a test has none of.
  if (typeof document !== 'undefined') paintBoards(scenery.group, look.towns, look.banners);

  const roads = buildTrackModel(track);
  roads.traverse((o) => {
    if (!look.road || !o.name.startsWith('Road_')) return;
    const { material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (o.name.startsWith('Road_main_')) material.color.set(look.road);
    // Where the pit lane leaves and joins, two colours lie in the same place: the lap's is on top.
    else Object.assign(material, { polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 120 });
  });
  const plain = roads.getObjectByName('Ground') as THREE.Mesh;
  plain.removeFromParent();
  plain.geometry.dispose();

  const horizon = buildHorizon(look);
  horizon.position.y = scenery.group.getObjectByName('Land')!.position.y;
  const group = new THREE.Group();
  group.name = def.id;
  group.add(...(land ? [land.ground, ...(land.roof ? [land.roof] : [])] : [buildGround(track, palette.grass, scenery.ground)]), roads, scenery.group, horizon);
  const solids = [...scenery.solids, ...(land?.solids ?? []), ...(look.garages !== false && !OWN_PITS[def.id] ? inGarages(track) : [])];
  // The director will find the cameras in the same places: the fence is not among the solids.
  clearFence(group, buildCameraSpots(track, trackWorld(track, solids)));

  const roof = land ? { over: land.over, covers: land.inTunnel, indoors: undefined } : scenery.roof;
  const heightAt = track.heightAt.bind(track);
  const floors = land ?? (look.over ? { floorAt: heightAt, floorUnderHelicopter: (x: number, z: number, y: number) => Math.max(heightAt(x, z), y + OVER_TOWN) } : null);

  return {
    track,
    group,
    solids,
    stage: { sky: palette.sky, ground: palette.bounce },
    setUp(stage) {
      stage.camera.far = 12_000;
      stage.camera.updateProjectionMatrix();
      if (haze) stage.scene.fog = new THREE.Fog(palette.sky, ...haze);
      else stage.scene.fog?.color.set(palette.sky);
      // The engine's bias comes to a third of a metre, which makes low cars seem to float.
      stage.scene.traverse((o) => {
        if (o instanceof THREE.DirectionalLight) o.shadow.bias = -0.00005;
      });
    },
    beforeCamera(stage: Stage, { car, flying }) {
      if (floors) stage.groundAt = flying ? (x, z) => floors.floorUnderHelicopter(x, z, car.y) : floors.floorAt;
    },
    afterCamera(stage, { car, cut, seconds }) {
      // The horizon is too far away to get nearer to, so it moves with the camera.
      const { x, y, z } = stage.camera.position;
      horizon.position.x = x;
      horizon.position.z = z;
      if (!roof) return;
      // From above, the roof of a tunnel or a road over the lap would hide the car the picture is about.
      const hidden = y > car.y + 5 && roof.covers(car.x, car.z) && !roof.indoors?.(x, y, z);
      const share = cut ? 1 : 1 - Math.exp(-seconds / ROOF_FADE);
      for (const { material } of roof.over) {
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

/** Takes out every piece of the fence, posts and wire, that comes within LENS of a camera. */
function clearFence(group: THREE.Group, cameras: readonly CameraSpot[]): void {
  group.traverse((o) => {
    if (o.name !== 'Fence' || !(o instanceof THREE.Mesh)) return;
    const geometry = o.geometry as THREE.BufferGeometry;
    const at = geometry.attributes.position!;
    const index = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: at.count }, (_, i) => i);
    const kept: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
      const near = cameras.some((camera) =>
        corners.some((from, k) => {
          // How far the camera is from this edge, seen from above.
          const to = corners[(k + 1) % 3]!;
          const [ax, az] = [at.getX(from), at.getZ(from)];
          const [dx, dz] = [at.getX(to) - ax, at.getZ(to) - az];
          const t = Math.min(1, Math.max(0, ((camera.x - ax) * dx + (camera.z - az) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(ax + dx * t - camera.x, az + dz * t - camera.z) < LENS;
        }),
      );
      if (!near) kept.push(...corners);
    }
    geometry.setIndex(kept);
  });
}

/**
 * The engine adds cameras of its own where a stretch is unseen. It sees only the walls of the garages, so it would
 * stand one inside them and film a blank wall. These fill the garages' floor plan, for the cameras only: they are
 * never drawn. The sizes are those of GARAGE in Parc Fermé's pitLane.ts.
 */
function inGarages(track: Track): Solid[] {
  const lane = track.paths.pit;
  const boxes = track.def.data?.pitBoxes as { from: number; spacing: number; side: number; count: number } | undefined;
  if (!lane || !boxes) return [];
  const positions: number[] = [];
  for (let s = boxes.from - boxes.spacing / 2; s < boxes.from + (boxes.count - 0.5) * boxes.spacing; s += 2) {
    const front = lane.halfAt(s) + 3;
    for (let out = front; out <= front + 11.5; out += 1.5) {
      const at = (along: number, up: number) => {
        const [x, z] = lane.pointAt(along, Math.sign(boxes.side) * out);
        return [x, track.heightAt(x, z) + up, z];
      };
      const [a, b, c, d] = [at(s, -1), at(s + 2, -1), at(s + 2, 12), at(s, 12)];
      positions.push(...a!, ...b!, ...c!, ...a!, ...c!, ...d!);
    }
  }
  return [{ positions: new Float32Array(positions), index: null }];
}
