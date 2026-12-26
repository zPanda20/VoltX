/** Flat-shaded parts, sorted by material, and a writer that turns them into a .glb file. After Parc Ferme's assets/cars/build/mesh.ts. */

/** Meters: +X the car's left, +Y up, +Z the front. */
export type Vec3 = readonly [number, number, number];

export interface MaterialDef {
  /** Below 1 it is see-through. */
  opacity?: number;
  /** Seen from both sides. */
  doubleSided?: boolean;
  /** sRGB hex color. */
  color: string;
  roughness: number;
  metalness?: number;
}

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const middle = (points: readonly Vec3[]): Vec3 => {
  const mean = (i: 0 | 1 | 2) => points.reduce((s, p) => s + p[i], 0) / points.length;
  return [mean(0), mean(1), mean(2)];
};

/** A material, or one for each place on a skin: `row` counts along it, `side` across it. null leaves a gap. */
type Pick = string | ((row: number, side: number) => string | null);

/** One node's triangles, by material. Each has its own corners, for flat shading. */
export class Part {
  readonly faces = new Map<string, Vec3[]>();

  /** Seen from outside, the corners run counterclockwise. */
  wound(material: string, a: Vec3, b: Vec3, c: Vec3): void {
    const n = cross(sub(b, a), sub(c, a));
    if (dot(n, n) < 1e-12) return; // Two corners in one place.
    const list = this.faces.get(material);
    if (list) list.push(a, b, c);
    else this.faces.set(material, [a, b, c]);
  }

  /** `out` is any direction on the visible side. */
  triangle(material: string, a: Vec3, b: Vec3, c: Vec3, out: Vec3): void {
    if (dot(cross(sub(b, a), sub(c, a)), out) < 0) this.wound(material, a, c, b);
    else this.wound(material, a, b, c);
  }

  /** A flat, convex outline. */
  cap(material: string, ring: readonly Vec3[], out: Vec3): void {
    for (let i = 1; i < ring.length - 1; i++) this.triangle(material, ring[0]!, ring[i]!, ring[i + 1]!, out);
  }

  /**
   * Skin over rows of points. The rows go from front to rear, and the points of a row from the outside
   * of the car's left half up and over to the middle. `inwards` shows the other side.
   */
  skin(material: Pick, rows: readonly (readonly Vec3[])[], inwards = false): void {
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1]!, rows[i]!];
      for (let k = 1; k < a.length; k++) {
        const m = typeof material === 'string' ? material : material(i - 1, k - 1);
        if (!m) continue;
        const [p, q, r, s] = [a[k - 1]!, b[k - 1]!, b[k]!, a[k]!];
        const corners = inwards ? ([s, r, q, p] as const) : ([p, q, r, s] as const);
        // Across the shorter diagonal, for even facets.
        const across = (c: Vec3, d: Vec3) => dot(sub(c, d), sub(c, d));
        const [e, f, g, h] = across(corners[0], corners[2]) <= across(corners[1], corners[3]) + 1e-9 ? corners : ([corners[1], corners[2], corners[3], corners[0]] as const);
        this.wound(m, e, f, g);
        this.wound(m, e, g, h);
      }
    }
  }

  /** Skin between two closed outlines with the same number of points, facing away from their middle. */
  band(material: string | ((side: number) => string), a: readonly Vec3[], b: readonly Vec3[], inwards = false): void {
    const center = middle([...a, ...b]);
    a.forEach((p, i) => {
      const j = (i + 1) % a.length;
      const corners = [p, a[j]!, b[j]!, b[i]!];
      const at = middle(corners);
      this.cap(typeof material === 'string' ? material : material(i), corners, inwards ? sub(center, at) : sub(at, center));
    });
  }

  /** Two outlines and the skin between them: wings, plates, boxes. */
  slab(material: string, a: readonly Vec3[], b: readonly Vec3[]): void {
    const across = sub(middle(b), middle(a));
    this.band(material, a, b);
    this.cap(material, a, [-across[0], -across[1], -across[2]]);
    this.cap(material, b, across);
  }

  /** An upright plate along the car: its outline as [z, y], `thick` around x. */
  plate(material: string, x: number, thick: number, outline: readonly (readonly [number, number])[]): void {
    const at = (dx: number) => outline.map(([z, y]): Vec3 => [x + dx, y, z]);
    this.slab(material, at(-thick / 2), at(thick / 2));
  }

  box(material: string, [x, y, z]: Vec3, [w, h, l]: Vec3): void {
    this.plate(material, x, w, [[z - l / 2, y - h / 2], [z - l / 2, y + h / 2], [z + l / 2, y + h / 2], [z + l / 2, y - h / 2]]);
  }

  /** A thin bar. `flat` is its size along the car, `thick` its size up and down. */
  bar(material: string, from: Vec3, to: Vec3, flat: number, thick: number): void {
    const ring = ([x, y, z]: Vec3): Vec3[] => [[x, y, z + flat / 2], [x, y + thick / 2, z], [x, y, z - flat / 2], [x, y - thick / 2, z]];
    this.band(material, ring(from), ring(to));
  }

  /** The same part on the other side of the car. */
  flipped(): Part {
    const other = new Part();
    const flip = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
    for (const [material, points] of this.faces) for (let i = 0; i < points.length; i += 3) other.wound(material, flip(points[i]!), flip(points[i + 2]!), flip(points[i + 1]!));
    return other;
  }

  add(other: Part): this {
    for (const [material, points] of other.faces) for (let i = 0; i < points.length; i += 3) this.wound(material, points[i]!, points[i + 1]!, points[i + 2]!);
    return this;
  }

  /** Cut straight through, across x (0), y (1) or z (2): what lies beyond `at`, and what lies before it. The cut stays open. */
  cut(axis: 0 | 1 | 2, at: number): [beyond: Part, before: Part] {
    const sides = [new Part(), new Part()] as const;
    for (const [material, points] of this.faces) {
      for (let i = 0; i < points.length; i += 3) {
        const corners = points.slice(i, i + 3);
        sides.forEach((side, k) => {
          const inside = (p: Vec3) => (k ? at - p[axis] : p[axis] - at);
          // A triangle lying in the cut itself belongs to the side it is the end of: the one it faces away from.
          if (corners.every((p) => Math.abs(inside(p)) < 1e-9)) {
            const facing = cross(sub(corners[1]!, corners[0]!), sub(corners[2]!, corners[0]!))[axis];
            if (facing < 0 !== (k === 1)) side.wound(material, corners[0]!, corners[1]!, corners[2]!);
            return;
          }
          const kept: Vec3[] = [];
          corners.forEach((p, j) => {
            const q = corners[(j + 1) % 3]!;
            const [a, b] = [inside(p), inside(q)];
            if (a >= 0) kept.push(p);
            if (a * b < 0) kept.push(p.map((v, n) => (n === axis ? at : v + ((q[n]! - v) * a) / (a - b))) as unknown as Vec3);
          });
          for (let j = 2; j < kept.length; j++) side.wound(material, kept[0]!, kept[j - 1]!, kept[j]!);
        });
      }
    }
    return [sides[0], sides[1]];
  }

  /** The corners that lie in the plane `at`: the outline a cut left, in no order. */
  cornersAt(axis: 0 | 1 | 2, at: number): Vec3[] {
    return [...this.faces.values()].flat().filter((p) => Math.abs(p[axis] - at) < 1e-6);
  }

  /** Both halves of a part built as its left half. */
  mirrored(): Part {
    const whole = new Part();
    for (const [material, points] of this.faces) {
      const flip = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
      for (let i = 0; i < points.length; i += 3) {
        const [a, b, c] = [points[i]!, points[i + 1]!, points[i + 2]!];
        whole.wound(material, a, b, c);
        whole.wound(material, flip(a), flip(c), flip(b));
      }
    }
    return whole;
  }

  get triangles(): number {
    return [...this.faces.values()].reduce((n, points) => n + points.length / 3, 0);
  }
}

export interface CarNode {
  name: string;
  part: Part;
  at?: Vec3;
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearColor = (hex: string) => [1, 3, 5].map((i) => Number(linear(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)));

/** Rounded to a tenth of a millimeter, so that every machine writes the same file. */
const round = (v: number) => Math.round(v * 1e4) / 1e4 + 0;

/** The nodes inside one parent called `name`, as a binary glTF file. No textures, no UVs. */
export function writeGlb(name: string, nodes: readonly CarNode[], materials: Record<string, MaterialDef>): Uint8Array {
  const used = Object.keys(materials).filter((m) => nodes.some((n) => n.part.faces.has(m)));
  const chunks: Float32Array[] = [];
  let bytes = 0;
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const accessor = (points: readonly Vec3[], withBounds: boolean) => {
    const data = Float32Array.from(points.flat(), round);
    const bound = (pick: (a: number, b: number) => number) => [0, 1, 2].map((axis) => data.filter((_, i) => i % 3 === axis).reduce(pick));
    bufferViews.push({ buffer: 0, byteOffset: bytes, byteLength: data.byteLength, target: 34962 });
    accessors.push({
      bufferView: bufferViews.length - 1,
      componentType: 5126,
      count: points.length,
      type: 'VEC3',
      ...(withBounds && { min: bound((a, b) => Math.min(a, b)), max: bound((a, b) => Math.max(a, b)) }),
    });
    chunks.push(data);
    bytes += data.byteLength;
    return accessors.length - 1;
  };
  const normals = (points: readonly Vec3[]) =>
    points.map((_, i): Vec3 => {
      const at = i - (i % 3);
      const n = cross(sub(points[at + 1]!, points[at]!), sub(points[at + 2]!, points[at]!));
      const l = Math.sqrt(dot(n, n));
      return [n[0] / l, n[1] / l, n[2] / l];
    });
  const meshes = nodes.map(({ name: node, part }) => ({
    name: node,
    primitives: used.flatMap((m, material) => {
      const points = part.faces.get(m);
      return points ? [{ attributes: { POSITION: accessor(points, true), NORMAL: accessor(normals(points), false) }, material }] : [];
    }),
  }));
  const gltf = {
    asset: { version: '2.0', generator: 'VoltX assets/cars/build' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name, children: nodes.map((_, i) => i + 1) },
      ...nodes.map((n, i) => ({ name: n.name, mesh: i, ...(n.at && { translation: n.at }) })),
    ],
    meshes,
    materials: used.map((m) => ({
      name: m,
      ...(materials[m]!.opacity !== undefined && { alphaMode: 'BLEND' }),
      ...(materials[m]!.doubleSided && { doubleSided: true }),
      pbrMetallicRoughness: { baseColorFactor: [...linearColor(materials[m]!.color), materials[m]!.opacity ?? 1], metallicFactor: materials[m]!.metalness ?? 0, roughnessFactor: materials[m]!.roughness },
    })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: bytes }],
  };

  const text = JSON.stringify(gltf);
  const json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const out = Buffer.alloc(28 + json.length + bytes);
  out.write('glTF', 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12);
  out.write('JSON', 16);
  json.copy(out, 20);
  let at = 20 + json.length;
  out.writeUInt32LE(bytes, at);
  out.write('BIN\0', at + 4);
  at += 8;
  for (const chunk of chunks) for (const value of chunk) at = out.writeFloatLE(value, at);
  return new Uint8Array(out);
}
