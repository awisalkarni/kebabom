import * as THREE from 'three';
import type { SimBomb } from '../sim/bomb';
import { toonMaterial, outlineChild, jitterGeometry } from '../Art';

export class BombView {
  readonly mesh: THREE.Group;
  private readonly shellMat: THREE.MeshToonMaterial;
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly light: THREE.PointLight;

  constructor() {
    this.shellMat = toonMaterial(0x23232e, 0xff3b30, 0.15);
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xffdd55 });
    const shell = new THREE.Mesh(jitterGeometry(new THREE.IcosahedronGeometry(0.32, 1), 0.02, 6), this.shellMat);
    shell.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 8), toonMaterial(0xffe35c));
    cap.position.y = 0.34;
    const fuse = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 5, 12), toonMaterial(0x8a7f6e));
    fuse.position.y = 0.42;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this.coreMat);
    this.light = new THREE.PointLight(0xff5533, 0.6, 6, 1.6);

    this.mesh = new THREE.Group();
    this.mesh.add(shell, cap, fuse, core, this.light, outlineChild(shell, 0.08));
  }

  sync(bomb: SimBomb) {
    const t = bomb.body.translation();
    this.mesh.position.set(t.x, t.y, t.z);
    const r = bomb.body.rotation();
    this.mesh.quaternion.set(r.x, r.y, r.z, r.w);

    const progress = bomb.fuseRatio;
    if (progress > 0.55) {
      const pulse = 0.5 + 0.5 * Math.sin(progress * 34);
      this.shellMat.emissiveIntensity = 0.15 + 2.6 * pulse;
      this.light.intensity = 0.6 + 4.5 * pulse;
      this.mesh.scale.setScalar(1 + 0.14 * pulse);
    } else {
      this.shellMat.emissiveIntensity = 0.15;
      this.light.intensity = 0.6;
      this.mesh.scale.setScalar(1);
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
