import * as THREE from 'three';
import type { CircleObstacle } from '../sim/collisionSim';
import type { Landmark } from '../sim/mapChart';

function getLandmarkCollisionRadius(lm: Landmark): number {
  if (lm.kind === 'statue') {
    const scale = lm.id === 'colossus-shoal' ? 1.25 : 1.0;
    return 3.8 * scale;
  }
  return 5.2;
}

export function landmarkObstacles(landmarks: readonly Landmark[]): CircleObstacle[] {
  return landmarks.map((lm) => ({
    id: `lm-${lm.id}`,
    x: lm.x,
    z: lm.z,
    radius: getLandmarkCollisionRadius(lm),
  }));
}

function buildStatueSilhouette(
  lm: Landmark,
  baseMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const isColossus = lm.id === 'colossus-shoal';
  const scale = isColossus ? 1.25 : 1.0;

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2 * scale, 3.8 * scale, 1.8, 8),
    baseMat,
  );
  plinth.position.y = 0.9;
  group.add(plinth);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1 * scale, 2.75 * scale, 6.2 * scale, 7),
    baseMat,
  );
  torso.position.y = 1.8 + 3.1 * scale;
  group.add(torso);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(3.3 * scale, 3.6 * scale, 2.9 * scale),
    accentMat,
  );
  head.position.set(0, 1.8 + 6.2 * scale + 1.5 * scale, 0.25);
  group.add(head);

  const brow = new THREE.Mesh(
    new THREE.BoxGeometry(3.65 * scale, 0.75 * scale, 1.2 * scale),
    baseMat,
  );
  brow.position.set(0, 1.8 + 6.2 * scale + 2.2 * scale, 1.35);
  group.add(brow);

  if (isColossus) {
    const shoulder = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.4, 2.6),
      baseMat,
    );
    shoulder.position.y = 8.4;
    group.add(shoulder);
  }

  return group;
}

function buildRuinSilhouette(
  lm: Landmark,
  stoneMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const isPharos = lm.id === 'pharos-ruin';

  const step1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.1, 7.2), stoneMat);
  step1.position.y = 0.55;
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 5.6), trimMat);
  step2.position.y = 1.55;
  group.add(step1, step2);

  if (isPharos) {
    const lowerShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.9, 6.2, 6),
      stoneMat,
    );
    lowerShaft.position.y = 5.1;
    const upperShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.85, 3.6, 6),
      trimMat,
    );
    upperShaft.position.y = 9.8;
    const brokenSpire = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 2.3, 1.1),
      stoneMat,
    );
    brokenSpire.position.set(-0.6, 12.2, 0.2);
    brokenSpire.rotation.z = 0.14;
    group.add(lowerShaft, upperShaft, brokenSpire);
  } else {
    const pillarOffsets: Array<[number, number, number]> = [
      [-2.1, 3.4, -1.7],
      [2.1, 2.8, -1.7],
      [-2.1, 2.3, 1.7],
      [2.1, 3.8, 1.7],
    ];
    for (const [px, ph, pz] of pillarOffsets) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, ph, 8),
        stoneMat,
      );
      col.position.set(px, 2.0 + ph / 2, pz);
      group.add(col);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.75, 1.1), trimMat);
    lintel.position.set(0, 5.6, -1.7);
    lintel.rotation.z = -0.09;
    group.add(lintel);
  }

  return group;
}

export interface LandmarkVisuals {
  object: THREE.Object3D;
  /** Shows charting progress on the rings, beacons and stone. */
  update(landmarks: readonly Landmark[], elapsed: number): void;
}

export function createLandmarkVisuals(landmarks: readonly Landmark[]): LandmarkVisuals {
  const object = new THREE.Group();
  const landmarkVisuals = landmarks.map((lm) => {
    const baseColor = lm.kind === 'statue' ? 0x677278 : 0x897a63;
    const accentColor = lm.kind === 'statue' ? 0x566167 : 0x706350;
    const baseMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.9 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.92 });

    const silhouette =
      lm.kind === 'statue'
        ? buildStatueSilhouette(lm, baseMat, accentMat)
        : buildRuinSilhouette(lm, baseMat, accentMat);
    silhouette.position.set(lm.x, 0, lm.z);
    silhouette.rotation.y = lm.id === 'moai-ridge' ? 0.35 : lm.id === 'colossus-shoal' ? -0.5 : 0.15;

    const ringGeo = new THREE.RingGeometry(lm.radius * 0.85, lm.radius * 0.9, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd9a05b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.25;
    silhouette.add(ring);

    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xe6c88a,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.4, 24, 12, 1, true),
      beaconMat,
    );
    beacon.position.y = 12;
    silhouette.add(beacon);

    object.add(silhouette);
    return { id: lm.id, baseMat, accentMat, ringMat, beaconMat, chartedGlowApplied: false };
  });

  return {
    object,
    update(current, elapsed) {
      for (const visual of landmarkVisuals) {
        const lm = current.find((item) => item.id === visual.id);
        if (!lm) continue;
        visual.ringMat.opacity = lm.charted ? 0.55 : 0.18 + lm.progress * 0.35;
        visual.ringMat.color.setHex(lm.charted ? 0x1f6f5c : 0xd9a05b);
        visual.beaconMat.opacity = lm.charted ? 0.03 : 0.12 + 0.05 * Math.sin(elapsed * 1.8);
        if (lm.charted && !visual.chartedGlowApplied) {
          visual.baseMat.emissive.setHex(0x133830);
          visual.accentMat.emissive.setHex(0x0f2c26);
          visual.chartedGlowApplied = true;
        }
      }
    },
  };
}
