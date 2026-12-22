import * as THREE from 'three';
import { createGradientMap } from './textures';

let gradient: THREE.DataTexture | null = null;
export function gradientMap(): THREE.DataTexture {
  if (!gradient) gradient = createGradientMap();
  return gradient;
}

export function toonMaterial(color: number, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: gradientMap(),
    emissive,
    emissiveIntensity,
  });
}

// Ink outline: inverted-hull shell, slightly larger, back faces only.
// Sibling of `mesh` inside the same group, so it tracks the group transform.
const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0x14100c, side: THREE.BackSide });
export function outlineChild(mesh: THREE.Mesh, thickness = 0.04): THREE.Mesh {
  const shell = new THREE.Mesh(mesh.geometry, outlineMaterial);
  shell.scale.setScalar(1 + thickness * 2);
  shell.position.copy(mesh.position);
  shell.rotation.copy(mesh.rotation);
  shell.castShadow = false;
  shell.receiveShadow = false;
  return shell;
}

// Small deterministic vertex jitter: breaks perfect CG smoothness, tactile feel.
export function jitterGeometry(geometry: THREE.BufferGeometry, amount = 0.02, seed = 1): THREE.BufferGeometry {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + (rand() - 0.5) * amount,
      pos.getY(i) + (rand() - 0.5) * amount,
      pos.getZ(i) + (rand() - 0.5) * amount,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function softShadowBlob(size = 1.4): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  const m = new THREE.Mesh(new THREE.CircleGeometry(size, 20), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}
