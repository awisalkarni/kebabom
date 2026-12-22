import * as THREE from 'three';

const MAX_PARTICLES = 2048;

const vertexShader = /* glsl */ `attribute float aAlpha;
attribute vec3 aColor;
attribute float aSize;
attribute float aSeed;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vSeed = aSeed;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (0.6 + 0.4 * vAlpha) * (320.0 / -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const fragmentShader = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
void main() {
  if (vAlpha < 0.02) discard;
  vec2 uv = gl_PointCoord - vec2(0.5);
  float ang = atan(uv.y, uv.x);
  // Irregular hand-painted edge: wobble the radius by angle + seed.
  float wobble = 0.86 + 0.14 * sin(ang * 3.0 + vSeed * 6.28) + 0.06 * sin(ang * 7.0 - vSeed * 3.0);
  float d = length(uv) / wobble;
  if (d > 0.5) discard;
  float alpha = smoothstep(0.5, 0.12, d) * vAlpha;
  gl_FragColor = vec4(vColor, alpha);
}
`;

export class Particles {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly lives: Float32Array;
  private readonly maxLives: Float32Array;
  private readonly alphas: Float32Array;
  private readonly seeds: Float32Array;
  private readonly velocities = new Float32Array(MAX_PARTICLES * 3);
  private readonly gravity: Float32Array;
  private readonly cursor = 0;

  constructor() {
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.sizes = new Float32Array(MAX_PARTICLES);
    this.lives = new Float32Array(MAX_PARTICLES);
    this.maxLives = new Float32Array(MAX_PARTICLES);
    this.alphas = new Float32Array(MAX_PARTICLES);
    this.seeds = new Float32Array(MAX_PARTICLES);
    this.gravity = new Float32Array(MAX_PARTICLES);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(this.seeds, 1));
    geometry.setDrawRange(0, MAX_PARTICLES);

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.lives[i] = 0;
      this.sizes[i] = 0;
    }
  }

  burst(
    origin: THREE.Vector3,
    count: number,
    colors: Array<[number, number, number]>,
    speedMin: number,
    speedMax: number,
    lifeMin: number,
    lifeMax: number,
    gravity: number,
    sizeMin: number,
    sizeMax: number,
  ) {
    for (let i = 0; i < count; i++) {
      const index = this.nextIndex();
      if (index === -1) break;
      const color = colors[Math.floor(Math.random() * colors.length)];
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      this.positions[index * 3] = origin.x;
      this.positions[index * 3 + 1] = origin.y;
      this.positions[index * 3 + 2] = origin.z;
      this.velocities[index * 3] = speed * Math.sin(phi) * Math.cos(theta);
      this.velocities[index * 3 + 1] = Math.abs(speed * Math.cos(phi)) * 0.6 + 2;
      this.velocities[index * 3 + 2] = speed * Math.sin(phi) * Math.sin(theta);
      this.colors[index * 3] = color[0];
      this.colors[index * 3 + 1] = color[1];
      this.colors[index * 3 + 2] = color[2];
      this.lives[index] = lifeMin + Math.random() * (lifeMax - lifeMin);
      this.maxLives[index] = this.lives[index];
      this.alphas[index] = 1;
      this.seeds[index] = Math.random();
      this.gravity[index] = gravity;
      this.sizes[index] = sizeMin + Math.random() * (sizeMax - sizeMin);
    }
  }

  update(dt: number) {
    const pos = this.positions;
    const vel = this.velocities;
    const lives = this.lives;
    const drag = Math.max(0, 1 - 1.8 * dt);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (lives[i] <= 0) continue;
      lives[i] -= dt;
      if (lives[i] <= 0) {
        pos[i * 3 + 1] = -1000;
        lives[i] = 0;
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }
      // Fade fast at the tail, hold through the first half.
      const t = lives[i] / this.maxLives[i];
      this.alphas[i] = t < 0.35 ? t / 0.35 : 1;
      vel[i * 3] *= drag;
      vel[i * 3 + 1] = vel[i * 3 + 1] * drag + this.gravity[i] * dt;
      vel[i * 3 + 2] *= drag;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }

  private nextIndex(): number {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const index = (this.cursor + i) % MAX_PARTICLES;
      if (this.lives[index] <= 0) return index;
    }
    return -1;
  }
}
