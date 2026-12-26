/** Loads the car models for a page. Browser only: the files come through Vite. */
import { loadCar } from 'race-manager-3d-engine/render';
import { carSpec, type Chassis } from '../assets/cars/cars.ts';
import { loadCarParts } from '../assets/cars/damage.ts';

/** Every near model in assets/cars, by file. A new chassis needs no change here. */
const MODELS = import.meta.glob<string>(['../assets/cars/*.glb', '!**/*-far.glb', '!**/*-parts.glb'], { query: '?url', import: 'default', eager: true });
/** The chassis that can break, in pieces. The others show no damage. */
const PIECES = import.meta.glob<string>('../assets/cars/*-parts.glb', { query: '?url', import: 'default', eager: true });

export async function loadChassis(chassis: Chassis) {
  const url = MODELS[`../assets/cars/${chassis}.glb`];
  if (!url) throw new Error(`assets/cars has no model for the ${chassis}`);
  return [chassis, await loadCar(url, carSpec(chassis))] as const;
}

/** Its pieces for showing damage, or null. */
export async function loadPieces(chassis: Chassis) {
  const url = PIECES[`../assets/cars/${chassis}-parts.glb`];
  return [chassis, url ? await loadCarParts(url) : null] as const;
}
