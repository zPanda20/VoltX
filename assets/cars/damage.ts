/**
 * What is broken on a car, on screen. After Parc Ferme's assets/cars/damage.ts.
 *
 *   const parts = await loadCarParts(partsUrl);     // once for each chassis: url of <chassis>-parts.glb
 *   const damage = new DamageView(raceCar, parts);  // once for each car
 *   damage.show({ nose: 1, coverRL: 2 });           // or damageFrom(the rules' channel); may be called every frame: does nothing until something changes
 *   damage.show({});                                // repaired
 *
 * A whole car is drawn from its own file, as if this didn't exist. A damaged one shows the same car in pieces:
 * a broken piece is left out, and a bent one is tilted as a whole. The points of a piece never change, and paint
 * follows those, so the livery stays on.
 */
import type { RaceCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** What can break, by the names the race rules use. Left is the car's own left. */
export const PARTS = ['nose', 'coverFL', 'coverFR', 'coverRL', 'coverRR', 'tail'] as const;
export type Part = (typeof PARTS)[number];
/** 0 whole, 1 bent, 2 broken off. A part that isn't mentioned is whole. */
export type Damage = Partial<Record<Part, 0 | 1 | 2>>;

/** Read the rules' `damage` channel: two bits for each part, in the order of PARTS, the nose lowest. */
export const damageFrom = (bits: number): Damage => Object.fromEntries(PARTS.map((part, i) => [part, (bits >> (2 * i)) & 3]));

/** Geometry by material. */
type Piece = ReadonlyMap<string, THREE.BufferGeometry>;

/** A turn around a point of the car: radians and meters. */
interface Bend {
  about: readonly [number, number, number];
  turn: readonly [number, number, number];
}
/** On the right side of the car a bend is the mirror image of the left one. */
const mirrored = ({ about: [x, y, z], turn: [a, b, c] }: Bend): Bend => ({ about: [-x, y, z], turn: [a, -b, -c] });

/** Every way a part hangs when it is bent: from the edge it is fixed to. */
const FRONT_COVER: Bend = { about: [0.3, 0.55, 0.9], turn: [-0.05, 0.07, 0.1] };
const REAR_COVER: Bend = { about: [0.53, 0.6, -0.94], turn: [0.05, -0.1, 0.1] };
const BENT: Record<Part, Bend> = {
  nose: { about: [0, 0.3, 1.86], turn: [0.07, 0.09, 0.07] },
  coverFL: FRONT_COVER,
  coverFR: mirrored(FRONT_COVER),
  coverRL: REAR_COVER,
  coverRR: mirrored(REAR_COVER),
  tail: { about: [0, 0.4, -1.95], turn: [-0.12, 0.04, 0.08] },
};

/** Meters that a bent part stays above the road. */
const CLEARANCE = 0.003;

const materialOf = (mesh: THREE.Mesh) => (mesh.material as THREE.Material).name;
function meshesOf(object: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  object.traverse((o) => {
    if (o instanceof THREE.Mesh) found.push(o);
  });
  return found;
}

/** What shows where a part is damaged, if the chassis has something there: a node of its own. */
const under = (part: Part) => `under_${part}`;

/** One chassis in pieces, shared by all its cars. */
export class CarParts {
  readonly pieces: ReadonlyMap<string, Piece>;
  private readonly joined = new Map<string, Piece>();

  constructor(scene: THREE.Object3D) {
    const pieces = new Map<string, Piece>();
    for (const name of ['Core', ...PARTS, ...PARTS.map(under)]) {
      const piece = scene.getObjectByName(name);
      if (piece) pieces.set(name, new Map(meshesOf(piece).map((mesh) => [materialOf(mesh), mesh.geometry])));
      else if (!name.startsWith('under_')) throw new Error(`car parts: ${name} not found`);
    }
    this.pieces = pieces;
  }

  /** The car with only these parts in place, in one piece, so that it costs no more to draw than a whole car. Made once for each combination: there are 64. */
  body(on: readonly Part[]): Piece {
    const key = on.join();
    let body = this.joined.get(key);
    if (!body) {
      const names = ['Core', ...on, ...PARTS.filter((part) => !on.includes(part)).map(under)];
      const pieces = names.flatMap((name) => this.pieces.get(name) ?? []);
      const materials = new Set(pieces.flatMap((piece) => [...piece.keys()]));
      body = new Map([...materials].map((m) => [m, mergeGeometries(pieces.flatMap((piece) => piece.get(m) ?? []))]));
      this.joined.set(key, body);
    }
    return body;
  }
}

/** `data` is the .glb file itself, or where to fetch it. */
export async function loadCarParts(data: string | ArrayBuffer): Promise<CarParts> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  return new CarParts((typeof data === 'string' ? await loader.loadAsync(data) : await loader.parseAsync(data, '')).scene);
}

export class DamageView {
  private shown = '';
  /** The body's own meshes, and what they draw while the car is whole. */
  private readonly body: { mesh: THREE.Mesh; whole: THREE.BufferGeometry }[];
  /** Made the first time a part is bent. */
  private readonly bent = new Map<Part, THREE.Group>();

  constructor(
    private readonly car: Pick<RaceCar, 'object'>,
    private readonly parts: CarParts,
  ) {
    this.body = meshesOf(car.object.getObjectByName('Body')!).map((mesh) => ({ mesh, whole: mesh.geometry }));
    // Without this, such a piece would be missing from a damaged car without a word.
    const known = this.body.map(({ mesh }) => materialOf(mesh));
    for (const [name, piece] of parts.pieces) for (const material of piece.keys()) if (!known.includes(material)) throw new Error(`car parts: ${name} has ${material}, which the whole body has not`);
  }

  show(damage: Damage): void {
    const damaged = PARTS.filter((part) => damage[part]);
    const key = damaged.map((part) => `${part}${damage[part]}`).join();
    if (key === this.shown) return;
    this.shown = key;
    const body = damaged.length ? this.parts.body(PARTS.filter((part) => !damage[part])) : undefined;
    for (const { mesh, whole } of this.body) {
      const geometry = body ? body.get(materialOf(mesh)) : whole;
      // Nothing of this material is left when the only piece that has it is gone.
      mesh.visible = geometry !== undefined;
      if (geometry) mesh.geometry = geometry;
    }
    for (const part of PARTS) {
      if (damage[part] === 1) this.bend(part).visible = true;
      else if (this.bent.has(part)) this.bent.get(part)!.visible = false;
    }
  }

  private bend(part: Part): THREE.Group {
    let group = this.bent.get(part);
    if (!group) {
      group = new THREE.Group();
      group.name = `Bent_${part}`;
      for (const [material, geometry] of this.parts.pieces.get(part)!) {
        // The car's own material, with its livery.
        const { mesh: like } = this.body.find(({ mesh }) => materialOf(mesh) === material)!;
        const mesh = new THREE.Mesh(geometry, like.material);
        mesh.castShadow = like.castShadow;
        mesh.receiveShadow = like.receiveShadow;
        group.add(mesh);
      }
      const { about, turn } = BENT[part];
      group.rotation.set(...turn);
      const pivot = new THREE.Vector3(...about);
      group.position.copy(pivot).sub(pivot.clone().applyEuler(group.rotation));
      // A low front wing would hang through the road.
      group.position.y += Math.max(0, CLEARANCE - new THREE.Box3().setFromObject(group, true).min.y);
      this.car.object.getObjectByName('Body')!.parent!.add(group);
      this.bent.set(part, group);
    }
    return group;
  }
}
