import * as THREE from 'three';
import type { SimEnemy, EnemyKind } from '../sim/enemy';
import { toonMaterial, outlineChild, jitterGeometry } from '../Art';

const COLORS: Record<EnemyKind, number> = {
  runner: 0x4cd964,
  tank: 0xb48cff,
  boss: 0xff4d6d,
};
const ACCENTS: Record<EnemyKind, number> = {
  runner: 0xffe35c,
  tank: 0x2c3136,
  boss: 0xffd98a,
};

export class EnemyView {
  readonly mesh: THREE.Group;
  private readonly bodyMat: THREE.MeshToonMaterial;
  private readonly inner: THREE.Group;
  private wobble = Math.random() * Math.PI * 2;

  constructor(kind: EnemyKind, radius: number, halfHeight: number) {
    this.bodyMat = toonMaterial(COLORS[kind]);
    const accent = toonMaterial(ACCENTS[kind]);
    this.inner = new THREE.Group();
    this.inner.position.y = halfHeight;

    let body: THREE.Mesh;
    if (kind === 'runner') {
      body = new THREE.Mesh(jitterGeometry(new THREE.ConeGeometry(radius, halfHeight * 2, 7), 0.02, 3), this.bodyMat);
      // Antenna with glowing tip
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5), accent);
      stem.position.y = halfHeight + 0.2;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe35c }));
      tip.position.y = halfHeight + 0.48;
      this.inner.add(stem, tip);
    } else if (kind === 'tank') {
      body = new THREE.Mesh(jitterGeometry(new THREE.BoxGeometry(radius * 1.6, halfHeight * 2, radius * 1.6), 0.03, 5), this.bodyMat);
      const band = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.7, 0.16, radius * 1.7), accent);
      band.position.y = 0.1;
      this.inner.add(band);
    } else {
      body = new THREE.Mesh(jitterGeometry(new THREE.IcosahedronGeometry(radius * 1.3, 0), 0.05, 8), this.bodyMat);
      // Spikes
      for (let i = 0; i < 6; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 6), accent);
        const a = (i / 6) * Math.PI * 2;
        spike.position.set(Math.cos(a) * radius * 1.1, Math.sin(a * 2.3) * 0.3, Math.sin(a) * radius * 1.1);
        spike.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
        this.inner.add(spike);
      }
    }
    body.castShadow = true;
    this.inner.add(body, outlineChild(body, 0.06));
    // Painted eyes: white + dark pupil, front-facing billboard-ish plates.
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x14100c });
    for (const x of [-radius * 0.45, radius * 0.45]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.22, 8, 6), eyeMat);
      eye.position.set(x, halfHeight * 0.35, radius * 0.95);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.11, 6, 5), pupilMat);
      pupil.position.set(x, halfHeight * 0.35, radius * 1.12);
      this.inner.add(eye, pupil);
    }

    this.mesh = new THREE.Group();
    this.mesh.add(this.inner);
    // Exaggerate the silhouette a touch over the physics body.
    this.inner.scale.setScalar(1.25);
  }

  sync(enemy: SimEnemy, dt: number) {
    const t = enemy.body.translation();
    const v = enemy.body.linvel();
    this.mesh.position.set(t.x, t.y, t.z);
    const r = enemy.body.rotation();
    this.mesh.quaternion.set(r.x, r.y, r.z, r.w);

    this.wobble += dt * 10;
    const squash = 1 + Math.sin(this.wobble * 2) * 0.05;
    this.inner.scale.set(1.25 / Math.sqrt(squash), 1.25 * squash, 1.25 / Math.sqrt(squash));
    this.inner.rotation.y = Math.sin(this.wobble) * 0.25;
    // Tilt into velocity for a lurching, hand-animated feel.
    this.inner.rotation.x = Math.min(0.3, Math.hypot(v.x, v.z) * 0.05);

    if (enemy.hitFlash > 0) {
      this.bodyMat.emissive.set(0xffffff);
      this.bodyMat.emissiveIntensity = 1;
    } else {
      this.bodyMat.emissive.set(0x000000);
      this.bodyMat.emissiveIntensity = 0;
    }
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.mesh);
    this.mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else if (m !== undefined) m.dispose();
      }
    });
  }
}
