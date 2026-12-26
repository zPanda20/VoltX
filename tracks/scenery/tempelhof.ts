/**
 * Berlin Tempelhof as it is seen, either way round: the engine's road, the old airport with its apron, terminal and
 * radar tower, the race's paddock and stands, the walls, and the city around. Put together as Parc Fermé does it
 * (client/src/race/world.ts, scenery.ts and broadcast.ts, commit 9cfa374). tempelhof/ holds the parts.
 *
 * The walls stand where Parc Fermé has them: half a metre off the road along most of the lap, further out on the
 * outside of corners. VoltX has no run-off yet, so cars stop at the road's edge (docs/requests/tracks.md).
 */
import { barriersOf, Track, type RunoffWidth, type TrackDef } from 'race-manager-3d-engine';
import { buildTrackModel } from 'race-manager-3d-engine/render';
import { buildCameraSpots, trackWorld } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import type { Scene } from './monaco.ts';
import { buildPitLane } from './pitLane.ts';
import { buildRoadside } from './roadside.ts';
import { Room } from './room.ts';
import { apronGround, CONCRETE_SLABS } from './tempelhof/apron.ts';
import { paintBoards } from './tempelhof/boards.ts';
import { buildGround, plainGrass } from './tempelhof/ground.ts';
import { buildHorizon } from './tempelhof/horizon.ts';
import { BERLIN } from './tempelhof/look.ts';
import { TEMPELHOF, tempelhof } from './tempelhof/paddock.ts';
import { buildStreet } from './tempelhof/street.ts';
import { buildTrackside, tyreWalls } from './tempelhof/trackside.ts';

/** The length of the pieces that tyre walls are chosen in (m), as long as the walls' colours. */
const PIECE = 3;

/** Metres from the road's edge to the wall: `data.walls` in the track's file, as [distance, metres] pairs. */
export const wallRoom: RunoffWidth = (track, s, side) => {
  const walls = track.def.data!.walls as Record<'left' | 'right', [number, number][]>;
  const pairs = side > 0 ? walls.right : walls.left;
  const i = Math.max(1, pairs.findIndex(([at], k) => at >= s || k === pairs.length - 1));
  const [[a, from], [b, to]] = [pairs[i - 1]!, pairs[i]!];
  return from + (to - from) * Math.min(1, Math.max(0, (s - a) / (b - a)));
};

export function buildTempelhof(def: TrackDef): Scene {
  const track = new Track(def);
  const { palette } = BERLIN;
  const barriers = barriersOf(track, wallRoom);
  const room = new Room(track, barriers);
  const tyres = tyreWalls(track, room, barriers, PIECE);
  const around = buildTrackside(track, room, barriers, tyres, TEMPELHOF);
  const own = tempelhof(track);
  const pits = buildPitLane(track, BERLIN.colours, 0, false);
  const roadside = buildRoadside(track, {
    barriers,
    wall: BERLIN.wall,
    kerbsOut: BERLIN.kerbs,
    pavement: CONCRETE_SLABS,
    gap: (s, side) => tyres(s, side) !== null,
  });
  const roads = buildTrackModel(track);
  const plain = roads.getObjectByName('Ground') as THREE.Mesh;
  plain.removeFromParent();
  plain.geometry.dispose();
  const shape = apronGround(track, plainGrass(palette.grass))!;
  // Grass to the horizon, under everything else: from high up, the edge of the ground would show.
  const land = new THREE.Mesh(
    new THREE.PlaneGeometry(40_000, 40_000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: plainGrass(palette.grass), roughness: 1 }),
  );
  land.name = 'Land';
  land.renderOrder = -2;
  land.position.y = shape.plain! - 0.3;
  const horizon = buildHorizon(BERLIN);
  horizon.position.y = land.position.y;
  const group = new THREE.Group();
  group.name = 'Tempelhof';
  group.add(land, buildGround(track, palette.grass, shape), roads, ...roadside, ...around.meshes, own.group, pits.group, horizon);
  const solids = [...around.solids, ...pits.solids, ...own.solids];
  // The fence goes in last: it leaves room round the cameras, and they stand where these solids let them.
  const cameras = buildCameraSpots(track, trackWorld(track, solids));
  group.add(...buildStreet(track, barriers, tyres, around.watched, cameras));
  if (typeof document !== 'undefined') paintBoards(group, BERLIN.towns);

  return {
    track,
    group,
    solids,
    stage: { sky: palette.sky, ground: '#92938a' },
    setUp(stage) {
      stage.camera.far = 12_000;
      stage.camera.updateProjectionMatrix();
      stage.scene.fog = new THREE.Fog(palette.sky, ...BERLIN.haze);
      // The engine's bias comes to a third of a metre, which makes low cars seem to float.
      stage.scene.traverse((o) => {
        if (o instanceof THREE.DirectionalLight) o.shadow.bias = -0.00005;
      });
    },
    beforeCamera() {},
    // The horizon is too far away to get nearer to, so it moves with the camera.
    afterCamera(stage) {
      horizon.position.x = stage.camera.position.x;
      horizon.position.z = stage.camera.position.z;
    },
  };
}
