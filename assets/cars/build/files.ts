/** Every model file, made from the numbers. main.ts writes them; the test checks that the ones in the repository are these. */
import type { Chassis } from '../cars.ts';
import { arrow, arrowParts } from './arrow.ts';
import { bruiser, bruiserParts } from './bruiser.ts';
import { type Detail, MATERIALS } from './chassis.ts';
import { delta, deltaParts } from './delta.ts';
import { type CarNode, writeGlb } from './mesh.ts';

/** The same shapes in pieces, for damage. */
const PIECES: Record<Chassis, () => CarNode[]> = { arrow: arrowParts, bruiser: bruiserParts, delta: deltaParts };

const SHAPES: Record<Chassis, (detail: Detail) => CarNode[]> = { arrow, bruiser, delta };

export const carFiles = () =>
  Object.entries(SHAPES).flatMap(([chassis, shape]) =>
    (['near', 'far'] as const).map((detail) => {
      const nodes = shape(detail);
      return {
        chassis: chassis as Chassis,
        detail,
        file: `${chassis}${detail === 'far' ? '-far' : ''}.glb`,
        nodes,
        bytes: writeGlb('Car', nodes, MATERIALS),
        triangles: nodes.reduce((n, { part }) => n + part.triangles, 0),
      };
    }),
  );

/** The same cars in pieces, for damage.ts: `<chassis>-parts.glb`. */
export const partFiles = () =>
  Object.entries(PIECES).map(([chassis, pieces]) => {
    const nodes = pieces();
    return { chassis: chassis as Chassis, file: `${chassis}-parts.glb`, bytes: writeGlb('Car', nodes, MATERIALS), nodes, triangles: nodes.reduce((n, { part }) => n + part.triangles, 0) };
  });
