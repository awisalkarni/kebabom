import * as THREE from 'three';
import type { SimPlayer } from '../sim/player';
import { toonMaterial, outlineChild } from '../Art';

export class PlayerView {
  readonly mesh: THREE.Group;
  private readonly bodyMat: THREE.MeshToonMaterial;
  private readonly headMat: THREE.MeshToonMaterial;
  private readonly visorMat: THREE.MeshBasicMaterial;
  private readonly torso: THREE.Group;
  private readonly armL: THREE.Mesh;
  private readonly armR: THREE.Mesh;
  private readonly legL: THREE.Mesh;
  private readonly legR: THREE.Mesh;
  private walkPhase = 0;

  constructor() {
    this.bodyMat = toonMaterial(0xff7a3c);
    this.headMat = toonMaterial(0xffcf6b);
    this.visorMat = new THREE.MeshBasicMaterial({ color: 0x123a5c });

    this.torso = new THREE.Group();
    this.torso.position.y = 1.0;

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.0, 8), this.bodyMat);
    chest.castShadow = true;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.07, 6, 12), toonMaterial(0x2c3136));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = -0.35;
    // Backpack bomb
    const pack = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), toonMaterial(0x1a1a22));
    pack.position.set(0, 0.1, -0.48);
    pack.castShadow = true;
    const packLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5533 }));
    packLight.position.set(0, 0.22, -0.66);
    this.torso.add(chest, belt, pack, packLight, outlineChild(chest, 0.05));

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), this.headMat);
    head.position.y = 0.78;
    head.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.14, 12), toonMaterial(0xffe35c));
    cap.position.y = 1.08;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.1), this.visorMat);
    visor.position.set(0, 0.82, 0.3);
    this.torso.add(head, cap, visor, outlineChild(head, 0.06));

    const limbMat = toonMaterial(0xe85d2e);
    const mkLimb = (x: number, y: number, len: number): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, len, 7), limbMat);
      m.position.set(x, y, 0);
      m.castShadow = true;
      return m;
    };
    this.armL = mkLimb(-0.55, 0.05, 0.7);
    this.armR = mkLimb(0.55, 0.05, 0.7);
    this.legL = mkLimb(-0.2, -0.75, 0.7);
    this.legR = mkLimb(0.2, -0.75, 0.7);
    this.torso.add(this.armL, this.armR, this.legL, this.legR);

    this.mesh = new THREE.Group();
    this.mesh.add(this.torso);
  }

  sync(player: SimPlayer, dt = 1 / 60) {
    const t = player.body.translation();
    const v = player.body.linvel();
    this.mesh.position.set(t.x, t.y, t.z);
    const r = player.body.rotation();
    this.mesh.quaternion.set(r.x, r.y, r.z, r.w);

    const speed = Math.hypot(v.x, v.z);
    this.walkPhase += dt * (4 + speed * 2.2);
    const swing = Math.min(1, speed / 5) * 0.55;
    this.armL.rotation.x = Math.sin(this.walkPhase) * swing;
    this.armR.rotation.x = -Math.sin(this.walkPhase) * swing;
    this.legL.rotation.x = -Math.sin(this.walkPhase) * swing;
    this.legR.rotation.x = Math.sin(this.walkPhase) * swing;
    // Lean into motion, bob while moving.
    this.torso.rotation.x = Math.min(0.25, speed * 0.03);
    this.torso.position.y = 1.0 + Math.abs(Math.sin(this.walkPhase)) * swing * 0.08;

    if (player.hitFlash > 0) {
      this.bodyMat.emissive.set(0xffffff);
      this.bodyMat.emissiveIntensity = 1;
      this.headMat.emissive.set(0xffffff);
      this.headMat.emissiveIntensity = 1;
    } else {
      this.bodyMat.emissive.set(0x000000);
      this.bodyMat.emissiveIntensity = 0;
      this.headMat.emissive.set(0x000000);
      this.headMat.emissiveIntensity = 0;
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
