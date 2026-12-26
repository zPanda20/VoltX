/**
 * Bern's street circuit as it is seen: the engine's road, the real hills and the Aare, the old town with its landmarks,
 * the race's stands, footbridges and guests' hall, the walls and the pit lane. Put together as Parc Fermé does it
 * (client/src/race/world.ts, scenery.ts and broadcast.ts, commit 13e6e62). bern/ holds the parts.
 *
 * The walls stand where Parc Fermé has them: about 2 m off the road, further out at turns 3, 4 and 7. VoltX has no
 * run-off yet, so cars stop at the road's edge (docs/requests/tracks.md).
 *
 * The picture has a Track of its own, because the land changes `heightAt` beside the road. Keep the race's Track
 * apart, or the page and a headless run could differ.
 */
import { barriersOf, Track } from 'race-manager-3d-engine';
import { buildCameraSpots, trackWorld } from 'race-manager-3d-engine/director';
import { buildTrackModel } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { bern } from '../index.ts';
import { BERN } from './bern/look.ts';
import { buildBernTown } from './bern/town.ts';
import { buildTrackside } from './bern/trackside.ts';
import { buildLand } from './land.ts';
import type { Scene } from './monaco.ts';
import { buildPitLane } from './pitLane.ts';
import { buildRoadside } from './roadside.ts';
import { Room } from './room.ts';
import { paintBoards } from './tempelhof/boards.ts';
import { plainGrass } from './tempelhof/ground.ts';
import { wallRoom } from './tempelhof.ts';
import { buildStreet } from './tempelhof/street.ts';
import { tyreWalls } from './tempelhof/trackside.ts';

/** The length of the pieces that tyre walls are chosen in (m), as long as the walls' colours. */
const PIECE = 3;
/** The tarmac between the road and the walls. */
const TARMAC = '#5b5e62';

export function buildBern(): Scene {
  const track = new Track(bern);
  const land = buildLand(track)!;
  const { palette } = BERN;
  const barriers = barriersOf(track, wallRoom);
  const room = new Room(track, barriers);
  const town = buildBernTown(track, room, palette);
  // Stands, people and trees also keep off the buildings.
  const left = new Room(track, barriers, town.closed);
  const tyres = tyreWalls(track, room, barriers, PIECE);
  const around = buildTrackside(track, left, barriers, tyres);
  const trees = town.plant(left);
  const pits = buildPitLane(track, BERN.colours);
  const roadside = buildRoadside(track, {
    barriers,
    wall: BERN.wall,
    kerbsOut: BERN.kerbs,
    pavement: TARMAC,
    gap: (s, side) => tyres(s, side) !== null,
  });
  const roads = buildTrackModel(track);
  const plain = roads.getObjectByName('Ground') as THREE.Mesh;
  plain.removeFromParent();
  plain.geometry.dispose();
  // Grass to the horizon, under the real land, which ends a few kilometres out.
  const beyond = new THREE.Mesh(
    new THREE.PlaneGeometry(40_000, 40_000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: plainGrass(palette.grass), roughness: 1 }),
  );
  beyond.name = 'Land';
  beyond.renderOrder = -2;
  beyond.position.y = land.lowest - 1;
  const group = new THREE.Group();
  group.name = 'Bern';
  group.add(beyond, land.ground, roads, ...roadside, ...town.meshes, ...around.meshes, ...trees.meshes, pits.group);
  const solids = [...around.solids, ...pits.solids, ...trees.solids, ...town.solids, ...land.solids];
  // The fence goes in last: it leaves room round the cameras, and they stand where these solids let them.
  const cameras = buildCameraSpots(track, trackWorld(track, solids));
  group.add(...buildStreet(track, barriers, tyres, around.watched, cameras));
  if (typeof document !== 'undefined') paintBoards(group, BERN.towns);

  return {
    track,
    group,
    solids,
    stage: { sky: palette.sky, ground: '#8d877c' },
    setUp(stage) {
      stage.camera.far = 12_000;
      stage.camera.updateProjectionMatrix();
      // Parc Fermé leaves the engine's haze here.
      stage.scene.fog?.color.set(palette.sky);
      // The engine's bias comes to a third of a metre, which makes low cars seem to float.
      stage.scene.traverse((o) => {
        if (o instanceof THREE.DirectionalLight) o.shadow.bias = -0.00005;
      });
    },
    beforeCamera(stage, { car, flying }) {
      stage.groundAt = flying ? (x, z) => land.floorUnderHelicopter(x, z, car.y) : land.floorAt;
    },
    afterCamera() {},
  };
}
