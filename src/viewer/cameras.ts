/** The fixed cameras the director may use. */
import { buildCameraSpots, trackWorld } from 'race-manager-3d-engine/director';
import type { Scene } from '../../tracks/scenery/monaco.ts';

/**
 * These two at Monaco stand behind the wall of the tunnel and film only that. The engine doesn't notice: the wall is
 * part of the land. Without them the director rides along or flies there. tests/cameras.test.ts looks for others.
 */
const BLIND = ['corner-26', 'corner-27'];

export const cameraSpots = ({ track, solids }: Scene) => buildCameraSpots(track, trackWorld(track, solids)).filter((spot) => !BLIND.includes(spot.id));
