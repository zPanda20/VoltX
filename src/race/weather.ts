/** Rain in the picture: a grey sky, a dark shiny road and falling drops. The spray behind the cars is the engine's own. */
import type { Stage } from 'race-manager-3d-engine/render';
import * as THREE from 'three';

/** The drops fall in a box round the camera (m), so there are as many of them wherever it looks. */
const BOX = 36;
const DROPS = 5000;
/** How fast they fall and the wind along x and z (m/s), and the length of a streak (s). */
const FALL = 19;
const WIND = [2.5, 1.2];
const STREAK = 0.032;
/** The sky in the heaviest rain. */
const GREY = new THREE.Color('#7d8790');
/** What is left of the sun then, and the brightness of a soaked road and how rough it is. */
const SUN_LEFT = 0.3;
const WET = { bright: 0.52, rough: 0.28 };
/** Seconds in which the light follows the rain. */
const TURNS = 4;
/** Seconds between two looks for a roof over the camera. */
const LOOKS = 0.15;

interface Lamp {
  light: THREE.DirectionalLight | THREE.HemisphereLight;
  usual: number;
}

export class Weather {
  private readonly drops: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly lamps: Lamp[] = [];
  private readonly sky: THREE.Color;
  private readonly haze: { color: THREE.Color; near: number; far: number } | null;
  private readonly roads: { material: THREE.MeshStandardMaterial; colour: THREE.Color; rough: number }[] = [];
  private readonly roofs: THREE.Object3D[] = [];
  private readonly ray = new THREE.Raycaster(undefined, new THREE.Vector3(0, 1, 0), 0, 60);
  private rain = 0;
  private water = 0;
  private clock = 0;
  private lookIn = 0;
  private covered = false;

  /** @param world the track's group, on the stage already */
  constructor(
    private readonly stage: Stage,
    world: THREE.Object3D,
  ) {
    const { scene } = stage;
    this.sky = (scene.background as THREE.Color).clone();
    const fog = scene.fog as THREE.Fog | null;
    this.haze = fog && { color: fog.color.clone(), near: fog.near, far: fog.far };
    scene.traverse((o) => {
      if (o instanceof THREE.DirectionalLight || o instanceof THREE.HemisphereLight) this.lamps.push({ light: o, usual: o.intensity });
    });
    // The engine's road is a group with this name. The land beside it stays as it is.
    world.getObjectByName('Track')?.traverse((o) => {
      const material = (o as THREE.Mesh).material;
      if (material instanceof THREE.MeshStandardMaterial && o.name !== 'Ground') this.roads.push({ material, colour: material.color.clone(), rough: material.roughness });
    });
    world.traverse((o) => {
      if (o.name === 'Roof' || o.name === 'Bridge') this.roofs.push(o);
    });
    this.drops = buildDrops();
    scene.add(this.drops);
  }

  /** At once, for a new session or after a jump. */
  snap(rain: number, water: number): void {
    this.rain = rain;
    this.water = water;
    this.lookIn = 0;
    this.paint();
  }

  /**
   * Every frame, after the camera has moved.
   * @param passed race seconds since the last frame
   * @param cut has the camera just cut?
   */
  update(rain: number, water: number, passed: number, cut: boolean): void {
    if (rain === 0 && water === 0 && this.rain === 0 && this.water === 0) return;
    const share = 1 - Math.exp(-passed / TURNS);
    const near = (from: number, to: number) => (Math.abs(to - from) < 0.002 ? to : from + (to - from) * share);
    this.rain = near(this.rain, rain);
    this.water = near(this.water, water);
    this.clock += passed;
    this.lookIn -= passed;
    if (cut || this.lookIn <= 0) {
      this.lookIn = LOOKS;
      this.ray.ray.origin.copy(this.stage.camera.position);
      this.covered = this.roofs.length > 0 && this.ray.intersectObjects(this.roofs, false).length > 0;
    }
    this.paint();
  }

  private paint(): void {
    const { scene, camera } = this.stage;
    // It is grey before the first drop and for as long as the road is wet.
    const grey = Math.min(1, Math.max(this.rain * 1.6, this.water * 0.8));
    (scene.background as THREE.Color).copy(this.sky).lerp(GREY, grey);
    if (this.haze) {
      const fog = scene.fog as THREE.Fog;
      fog.color.copy(this.haze.color).lerp(GREY, grey);
      fog.near = this.haze.near * (1 - 0.7 * this.rain);
      fog.far = this.haze.far * (1 - 0.6 * this.rain);
    }
    for (const { light, usual } of this.lamps) light.intensity = usual * (light instanceof THREE.DirectionalLight ? 1 - (1 - SUN_LEFT) * grey : 1 - 0.12 * grey);
    for (const { material, colour, rough } of this.roads) {
      // A little water already darkens it.
      const wet = Math.sqrt(this.water);
      material.color.copy(colour).multiplyScalar(1 - (1 - WET.bright) * wet);
      material.roughness = rough + (WET.rough - rough) * wet;
    }
    const { uniforms } = this.drops.material;
    this.drops.visible = this.rain > 0.02 && !this.covered;
    this.drops.position.copy(camera.position);
    uniforms.eye!.value.copy(camera.position);
    uniforms.time!.value = this.clock;
    uniforms.amount!.value = this.rain;
  }
}

/** Streaks at fixed places in a box that repeats in every direction. The shader keeps the box round the camera and lets them fall. */
function buildDrops() {
  const places = new Float32Array(DROPS * 6);
  const ends = new Float32Array(DROPS * 2);
  const ranks = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    const at = [Math.random() * BOX, Math.random() * BOX, Math.random() * BOX];
    places.set([...at, ...at], i * 6);
    ends.set([0, 1], i * 2);
    ranks.set([i / DROPS, i / DROPS], i * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
  geometry.setAttribute('end', new THREE.BufferAttribute(ends, 1));
  geometry.setAttribute('rank', new THREE.BufferAttribute(ranks, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { eye: { value: new THREE.Vector3() }, time: { value: 0 }, amount: { value: 0 } },
    vertexShader: `
      attribute float end; attribute float rank;
      uniform vec3 eye; uniform float time; uniform float amount;
      varying float seen;
      const vec3 speed = vec3(${WIND[0]!.toFixed(2)}, -${FALL.toFixed(2)}, ${WIND[1]!.toFixed(2)});
      void main() {
        vec3 at = mod(position + speed * time - eye, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
        float far = length(at);
        // Fewer of them in light rain, and none right on the lens or at the edge of the box.
        seen = step(rank, 0.25 + 0.75 * amount) * smoothstep(1.0, 3.0, far) * (1.0 - smoothstep(${(BOX * 0.38).toFixed(1)}, ${(BOX * 0.5).toFixed(1)}, far));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at - speed * end * ${STREAK}, 1.0);
      }`,
    fragmentShader: `
      varying float seen;
      void main() { gl_FragColor = vec4(0.82, 0.87, 0.92, 0.34 * seen); }`,
  });
  const drops = new THREE.LineSegments(geometry, material);
  drops.name = 'Rain';
  drops.frustumCulled = false;
  drops.visible = false;
  return drops;
}
