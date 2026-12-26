/** Every model file, made from the numbers. main.ts writes them; the test checks that the ones in the repository are these. */
import type { Chassis } from '../cars.ts';
import { arrow } from './arrow.ts';
import { bruiser } from './bruiser.ts';
import { type Detail, MATERIALS } from './chassis.ts';
import { delta } from './delta.ts';
import { type CarNode, writeGlb } from './mesh.ts';

const SHAPES: Record<Chassis, (detail: Detail) => CarNode[]> = { arrow, bruiser, delta };

export const carFiles = () =>
  Object.entries(SHAPES).flatMap(([chassis, shape]) =>
    (['near', 'far'] as const).map((detail) => {
      const nodes = shape(detail);
      return {
        chassis: chassis as Chassis,
        detail,
        file: `${chassis}${detail === 'far' ? '-far' : ''}.glb`,
        bytes: writeGlb('Car', nodes, MATERIALS),
        triangles: nodes.reduce((n, { part }) => n + part.triangles, 0),
      };
    }),
  );
