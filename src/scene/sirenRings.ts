import * as THREE from 'three';
import type { SirenZone } from '../sim/sirenSim';

export interface SirenRings {
  object: THREE.Object3D;
  update(elapsed: number): void;
}

/** Pulsing red rings that mark where the sirens can be heard. */
export function createSirenRings(sirenZones: readonly SirenZone[]): SirenRings {
  const object = new THREE.Group();
  const sirenVisuals = sirenZones.map((zone, idx) => {
    const hazardGeo = new THREE.RingGeometry(zone.radius * 0.92, zone.radius, 48);
    hazardGeo.rotateX(-Math.PI / 2);
    const hazardMat = new THREE.MeshBasicMaterial({
      color: 0x9e2a2b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.22,
    });
    const hazardMesh = new THREE.Mesh(hazardGeo, hazardMat);
    hazardMesh.position.set(zone.x, 0.2, zone.z);
    object.add(hazardMesh);
    return { mesh: hazardMesh, mat: hazardMat, phase: idx * 1.4 };
  });

  return {
    object,
    update(elapsed) {
      for (const sv of sirenVisuals) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4 + sv.phase);
        sv.mat.opacity = 0.14 + pulse * 0.16;
        const scale = 0.985 + pulse * 0.025;
        sv.mesh.scale.set(scale, 1, scale);
      }
    },
  };
}
