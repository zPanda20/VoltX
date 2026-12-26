/** The fixed cameras the director may use. */
import { buildCameraSpots, trackWorld } from 'race-manager-3d-engine/director';
import type { Scene } from '../../tracks/scenery/monaco.ts';

/**
 * These at Monaco stand behind a wall: 26 and 27 behind the tunnel's, which hides all, and 21 behind one that hides
 * nearly half of what it should film. The engine doesn't notice, because the walls are part of the land. Without them
 * the director rides along or flies there. tests/cameras.test.ts checks both the ones left out and the others.
 */
const BLIND = ['corner-21', 'corner-26', 'corner-27'];

export const allSpots = ({ track, solids }: Scene) => buildCameraSpots(track, trackWorld(track, solids));
export const cameraSpots = (scene: Scene) => allSpots(scene).filter((spot) => !BLIND.includes(spot.id));
