import * as THREE from 'three';
import { ARENA_SIZE, WALL_HEIGHT } from './constants';
import { createFloorTexture, createFloorBumpTexture, createWallTexture, createSkyTexture, createSignTexture, createScorchTexture, createChalkTexture, createCrateTexture } from './textures';
import { toonMaterial, outlineChild, jitterGeometry } from './Art';

interface Scorch {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Ring {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

export class Arena {
  readonly group = new THREE.Group();
  private readonly scorches: Scorch[] = [];
  private readonly rings: Ring[] = [];
  private readonly floaters: Array<{ obj: THREE.Object3D; baseY: number; phase: number; spin: number }> = [];
  private readonly dust: THREE.Points;
  private dustPos: Float32Array = new Float32Array(0);
  private elapsed = 0;

  constructor() {
    this.buildFloor();
    this.buildWalls();
    this.buildSky();
    this.buildProps();
    this.dust = this.buildDust();
    this.group.add(this.dust);
  }

  /** Explosion FX: fading scorch decal + expanding shockwave ring. */
  explodeFx(origin: { x: number; y: number; z: number }) {
    const tex = createScorchTexture();
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, 0.03, origin.z);
    mesh.renderOrder = 2;
    this.group.add(mesh);
    this.scorches.push({ mesh, life: 4, maxLife: 4 });

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(origin.x, 0.06, origin.z);
    ring.renderOrder = 3;
    this.group.add(ring);
    this.rings.push({ mesh: ring, life: 0.45, maxLife: 0.45, maxRadius: 5.5 });
  }

  update(dt: number) {
    this.elapsed += dt;
    for (const f of this.floaters) {
      f.obj.position.y = f.baseY + Math.sin(this.elapsed * 1.4 + f.phase) * 0.35;
      f.obj.rotation.y += f.spin * dt;
    }
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const s = this.scorches[i];
      s.life -= dt;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (s.life / s.maxLife) * 0.9);
      if (s.life <= 0) {
        this.group.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.MeshBasicMaterial).map?.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.scorches.splice(i, 1);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life) / r.maxLife;
      const scale = 0.4 + (r.maxRadius - 0.4) * (1 - Math.pow(1 - t, 2));
      r.mesh.scale.setScalar(scale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
      if (r.life <= 0) {
        this.group.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }
    // Drift dust motes.
    const p = this.dustPos;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += Math.sin(this.elapsed * 0.4 + i) * dt * 0.3;
      p[i + 1] += Math.cos(this.elapsed * 0.3 + i * 0.7) * dt * 0.15;
      p[i + 2] += Math.cos(this.elapsed * 0.35 + i * 0.5) * dt * 0.3;
      if (p[i + 1] > 12) p[i + 1] = 0.5;
      if (p[i + 1] < 0.3) p[i + 1] = 11;
    }
    (this.dust.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private buildFloor() {
    const map = createFloorTexture();
    const bump = createFloorBumpTexture();
    const material = new THREE.MeshStandardMaterial({
      map,
      bumpMap: bump,
      bumpScale: 0.6,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(jitterGeometry(new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, 24, 24), 0.015, 11), material);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Scattered 2D chalk / paint decals — hand-painted floor dressing.
    const chalkColors = ['rgba(255,227,92,0.5)', 'rgba(120,200,255,0.45)', 'rgba(255,120,90,0.45)'];
    let seed = 7;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
    for (let i = 0; i < 14; i++) {
      const tex = createChalkTexture(chalkColors[i % chalkColors.length]);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.6 + rand() * 1.6, 1.6 + rand() * 1.6), mat);
      d.rotation.x = -Math.PI / 2;
      d.rotation.z = rand() * Math.PI * 2;
      d.position.set((rand() - 0.5) * (ARENA_SIZE - 6), 0.015, (rand() - 0.5) * (ARENA_SIZE - 6));
      d.renderOrder = 1;
      this.group.add(d);
    }
  }

  private buildWalls() {
    const tex = createWallTexture();
    const material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.15 });
    const thickness = 1;
    const half = ARENA_SIZE / 2;
    const walls: Array<{ size: THREE.Vector3; position: THREE.Vector3; rotY: number }> = [
      { size: new THREE.Vector3(ARENA_SIZE + thickness * 2, WALL_HEIGHT, thickness), position: new THREE.Vector3(0, WALL_HEIGHT / 2, -half - thickness / 2), rotY: 0 },
      { size: new THREE.Vector3(ARENA_SIZE + thickness * 2, WALL_HEIGHT, thickness), position: new THREE.Vector3(0, WALL_HEIGHT / 2, half + thickness / 2), rotY: Math.PI },
      { size: new THREE.Vector3(thickness, WALL_HEIGHT, ARENA_SIZE), position: new THREE.Vector3(-half - thickness / 2, WALL_HEIGHT / 2, 0), rotY: Math.PI / 2 },
      { size: new THREE.Vector3(thickness, WALL_HEIGHT, ARENA_SIZE), position: new THREE.Vector3(half + thickness / 2, WALL_HEIGHT / 2, 0), rotY: -Math.PI / 2 },
    ];
    for (const wall of walls) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(wall.size.x, wall.size.y, wall.size.z), material);
      mesh.position.copy(wall.position);
      mesh.rotation.y = wall.rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    // Cap trim + corner pillars, painted accent.
    const trimMat = toonMaterial(0xffb03a);
    const pillarMat = toonMaterial(0x2f6f7e);
    for (const [x, z] of [[-half - 0.5, -half - 0.5], [half + 0.5, -half - 0.5], [-half - 0.5, half + 0.5], [half + 0.5, half + 0.5]] as const) {
      const pillar = new THREE.Mesh(jitterGeometry(new THREE.BoxGeometry(1.7, WALL_HEIGHT + 1.2, 1.7), 0.03, 5), pillarMat);
      pillar.position.set(x, (WALL_HEIGHT + 1.2) / 2, z);
      pillar.castShadow = true;
      this.group.add(pillar, outlineChild(pillar, 0.05));
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.4, 2.1), trimMat);
      cap.position.set(x, WALL_HEIGHT + 1.4, z);
      cap.castShadow = true;
      this.group.add(cap, outlineChild(cap, 0.05));
    }
    // Painted signs on the inner walls (2D billboards, flat on wall).
    const signs: Array<{ tex: THREE.Texture; pos: THREE.Vector3; rotY: number }> = [
      { tex: createSignTexture('BOOM!', '#e84c3d', '#ffe35c'), pos: new THREE.Vector3(0, 3.6, -half - 0.49), rotY: 0 },
      { tex: createSignTexture('WAVE 5 BOSS', '#2b4a6b', '#ffd98a'), pos: new THREE.Vector3(0, 3.6, half + 0.49), rotY: Math.PI },
      { tex: createSignTexture('NO KABOOM', '#3d7a4a', '#ffffff'), pos: new THREE.Vector3(-half - 0.49, 3.6, 0), rotY: Math.PI / 2 },
      { tex: createSignTexture('DANGER ZONE', '#f2a65a', '#2c1a08'), pos: new THREE.Vector3(half + 0.49, 3.6, 0), rotY: -Math.PI / 2 },
    ];
    for (const s of signs) {
      const mat = new THREE.MeshBasicMaterial({ map: s.tex });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), mat);
      plane.position.copy(s.pos);
      plane.rotation.y = s.rotY;
      this.group.add(plane);
    }
  }

  private buildSky() {
    const tex = createSkyTexture();
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 16), mat);
    dome.position.y = 10;
    this.group.add(dome);
    // Distant painted silhouettes: low-poly factory blocks outside the walls.
    const silMat = toonMaterial(0x3d5a80);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + 0.3;
      const dist = 40 + (i % 3) * 4;
      const h = 9 + (i % 4) * 2.5;
      const block = new THREE.Mesh(jitterGeometry(new THREE.BoxGeometry(7 + (i % 3) * 2, h, 7), 0.08, i + 2), silMat);
      block.position.set(Math.cos(angle) * dist, h / 2 - 0.5, Math.sin(angle) * dist);
      this.group.add(block);
    }
  }

  private buildProps() {
    // Crates & barrels near walls — visual only, outside play bounds' centre.
    const crateTex = createCrateTexture('#c98a3d', '#2c3136');
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.9 });
    const barrelMat = toonMaterial(0xd94f3d);
    const spots: Array<[number, number]> = [[-17, -14], [-16, -13], [16.5, 13], [-15, 15], [17, -15]];
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      if (i % 2 === 0) {
        const crate = new THREE.Mesh(jitterGeometry(new THREE.BoxGeometry(1.8, 1.8, 1.8), 0.03, i + 9), crateMat);
        crate.position.set(x, 0.9, z);
        crate.rotation.y = i * 0.4;
        crate.castShadow = true;
        this.group.add(crate, outlineChild(crate, 0.04));
      } else {
        const barrel = new THREE.Mesh(jitterGeometry(new THREE.CylinderGeometry(0.7, 0.7, 1.6, 10), 0.02, i + 4), barrelMat);
        barrel.position.set(x, 0.8, z);
        barrel.castShadow = true;
        this.group.add(barrel, outlineChild(barrel, 0.04));
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 6, 14), toonMaterial(0xffe35c));
        rim.rotation.x = Math.PI / 2;
        rim.position.set(x, 1.45, z);
        this.group.add(rim);
      }
    }
    // Floating painted paper signs — 2D props drifting above the arena.
    const papers: Array<[string, string, string, number, number]> = [
      ['BOOM', '#ffe35c', '#2c1a08', -10, -6],
      ['5!', '#ff6b6b', '#ffffff', 10, -9],
      ['★', '#7fd8ff', '#123', -12, 8],
    ];
    for (const [text, bg, fg, x, z] of papers) {
      const tex = createSignTexture(text, bg, fg);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sprite.scale.setScalar(2);
      sprite.position.set(x, 7.5, z);
      this.group.add(sprite);
      this.floaters.push({ obj: sprite, baseY: 7.5, phase: x * 0.7, spin: 0.3 });
    }
  }

  private buildDust(): THREE.Points {
    const count = 220;
    this.dustPos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.dustPos[i * 3] = (Math.random() - 0.5) * ARENA_SIZE;
      this.dustPos[i * 3 + 1] = 0.5 + Math.random() * 11;
      this.dustPos[i * 3 + 2] = (Math.random() - 0.5) * ARENA_SIZE;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffe0b0, size: 0.18, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  }
}
