/** The garage in 3D: a floor with two marked bays, and a camera to walk around the cars with. Draws only when something moves. */
import { castShadows, type RaceCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SIZE } from '../../assets/cars/cars.ts';

const BACKDROP = '#39424f';
/** Meters between the middles of the two bays. */
const BAY = 3;
/** Where the camera stands, seen from the cars, by button. */
export const VIEWS = { Front: [0.62, 0.36, 1], Side: [1, 0.16, 0.001], Rear: [-0.62, 0.4, -1], Top: [0.001, 1, 0.12] } as const;
export type View = keyof typeof VIEWS;

/** A bay: thin lines on both sides and across the front. */
function bay(): THREE.Group {
  const group = new THREE.Group();
  const paint = new THREE.MeshBasicMaterial({ color: '#1fd9ff' });
  const line = (width: number, length: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), paint);
    mesh.position.set(x, 0.004, z);
    group.add(mesh);
  };
  const [half, end] = [1.22, SIZE.length / 2 + 0.35];
  for (const x of [-half, half]) line(0.05, 2 * end, x, 0);
  line(2 * half + 0.05, 0.05, 0, end);
  return group;
}

export class Room {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly haze = new THREE.Fog(BACKDROP);
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
  private readonly controls: OrbitControls;
  private readonly bays = [bay(), bay()];
  private cars: RaceCar[] = [];
  private dirty = true;
  private view: View = 'Front';
  /** Has the visitor moved the camera since the last button? Then a new window size leaves it where it is. */
  private moved = false;

  /** @param covered what lies over the picture at the top and at the bottom (px): the cars are framed between the two */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly covered: () => [top: number, bottom: number],
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(BACKDROP);
    this.scene.fog = this.haze;
    this.scene.add(new THREE.HemisphereLight('#eef4ff', '#6d727a', 1.9));
    const lamp = new THREE.DirectionalLight('#fff6e6', 2.4);
    lamp.position.set(5, 9, 6);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.normalBias = 0.02;
    Object.assign(lamp.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 25 });
    // So that a car's tail is not in the dark.
    const back = new THREE.DirectionalLight('#dfe9f5', 1.1);
    back.position.set(-6, 5, -8);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7b838e', roughness: 0.95 }));
    floor.receiveShadow = true;
    this.scene.add(lamp, back, floor, ...this.bays);

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enablePan: false, enableDamping: true, minDistance: 3.2, maxDistance: 24, maxPolarAngle: 1.52 });
    this.controls.addEventListener('change', () => (this.dirty = true));
    this.controls.addEventListener('start', () => (this.moved = true));
    // The browser took the picture away for a while, for example on a phone.
    canvas.addEventListener('webglcontextrestored', () => (this.dirty = true));
    const frame = () => {
      requestAnimationFrame(frame);
      this.resize();
      this.controls.update();
      if (!this.dirty) return;
      this.dirty = false;
      // The haze starts behind the cars, however far back the camera stands.
      const away = this.camera.position.distanceTo(this.controls.target);
      Object.assign(this.haze, { near: away + 5, far: away + 32 });
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(frame);
  }

  /** Put these cars in the bays, one or two, in place of those before. */
  show(cars: RaceCar[]): void {
    for (const car of this.cars) {
      this.scene.remove(car.object);
      car.dispose();
    }
    const alone = cars.length === 1;
    const changed = cars.length !== this.cars.length;
    this.cars = cars;
    this.bays.forEach((bay, i) => {
      bay.visible = i < cars.length;
      // The first car stands on the left, seen from the front: +X is the cars' own left.
      bay.position.x = alone ? 0 : i === 0 ? -BAY / 2 : BAY / 2;
    });
    cars.forEach((car, i) => {
      car.object.position.x = this.bays[i]!.position.x;
      castShadows(car.object);
      this.scene.add(car.object);
    });
    // Going from team to team keeps the point of view, to compare them.
    if (changed) this.look(this.view);
    this.dirty = true;
  }

  look(view: View): void {
    this.view = view;
    this.moved = false;
    const direction = new THREE.Vector3(...VIEWS[view]).normalize();
    this.controls.target.set(0, 0.45, 0);
    this.camera.position.copy(this.controls.target).add(direction);
    this.camera.lookAt(this.controls.target);
    this.camera.updateMatrixWorld();
    // As close as it can be with every corner of the cars in the picture.
    const [halfWidth, halfLength] = [(this.cars.length > 1 ? BAY / 2 : 0) + SIZE.width / 2, SIZE.length / 2];
    const [right, up, back] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.camera.matrixWorld.extractBasis(right, up, back);
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const height = Math.max(1, this.canvas.clientHeight);
    const [top, bottom] = this.covered();
    // The share of the height that is left for the cars, and their middle in the middle of that.
    const free = Math.max(0.4, 1 - (top + bottom) / height);
    this.camera.setViewOffset(this.canvas.clientWidth, height, 0, (bottom - top) / 2, this.canvas.clientWidth, height);
    let distance = 0;
    for (const x of [-halfWidth, halfWidth]) for (const y of [0, SIZE.height]) for (const z of [-halfLength, halfLength]) {
      const corner = new THREE.Vector3(x, y, z).sub(this.controls.target);
      distance = Math.max(distance, corner.dot(back) + (1.08 * Math.max(Math.abs(corner.dot(up)) / free, Math.abs(corner.dot(right)) / this.camera.aspect)) / tan);
    }
    this.camera.position.copy(this.controls.target).addScaledVector(direction, Math.min(distance, this.controls.maxDistance));
    this.controls.update();
    this.dirty = true;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const ratio = Math.min(devicePixelRatio, 2);
    if (!width || !height || (this.canvas.width === Math.floor(width * ratio) && this.canvas.height === Math.floor(height * ratio))) return;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (!this.moved) this.look(this.view);
    this.dirty = true;
  }

  /** For checks: what the last picture cost. */
  info() {
    const { triangles, calls } = this.renderer.info.render;
    return { triangles, calls, cars: this.cars.length, textures: this.renderer.info.memory.textures };
  }
}
