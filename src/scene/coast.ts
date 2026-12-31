import * as THREE from 'three';
import type { CircleObstacle } from '../sim/collisionSim';

export interface Coast {
  object: THREE.Object3D;
  obstacles: CircleObstacle[];
}

/** Stepped headlands and sea stacks, with the circles the boat bumps into. */
export function createCoast(): Coast {
  const cliffs = new THREE.Group();
  const cliffMainMat = new THREE.MeshStandardMaterial({ color: 0x425660, roughness: 0.95 });
  const cliffShoulderMat = new THREE.MeshStandardMaterial({ color: 0x33454e, roughness: 0.96 });
  const cliffLedgeMat = new THREE.MeshStandardMaterial({ color: 0x566870, roughness: 0.92 });
  const cliffAngles = [0.4, 1.3, 2.2, 3.1, 4.0, 4.9, 5.7];
  const collisionObstacles: CircleObstacle[] = [];

  cliffAngles.forEach((angle, idx) => {
    const cluster = new THREE.Group();
    const radius = 152 + (idx % 3) * 24;
    const height = 18 + (idx % 4) * 7;
    const width = 28 + (idx % 2) * 14;

    const baseShelf = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.88, width * 1.18, height * 0.45, 7),
      cliffShoulderMat,
    );
    baseShelf.position.set(0, height * 0.16, 0);
    cluster.add(baseShelf);

    const ridgeCap = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.42, width * 0.72, height * 0.58, 6),
      cliffMainMat,
    );
    ridgeCap.position.set(-width * 0.12, height * 0.52, 0);
    ridgeCap.rotation.z = 0.08;
    cluster.add(ridgeCap);

    const westLedge = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.75, height * 0.34, width * 0.52),
      cliffLedgeMat,
    );
    westLedge.position.set(-width * 0.72, height * 0.18, width * 0.18);
    westLedge.rotation.y = 0.32;
    cluster.add(westLedge);

    const stackLocalX = width * 0.96;
    const stackLocalZ = -width * 0.28;
    const seaStack = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.14, width * 0.26, height * 0.48, 5),
      cliffShoulderMat,
    );
    seaStack.position.set(stackLocalX, height * 0.14, stackLocalZ);
    cluster.add(seaStack);

    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const rotY = -angle + Math.PI / 2;
    cluster.position.set(cx, 0, cz);
    cluster.rotation.y = rotY;
    cliffs.add(cluster);

    collisionObstacles.push({
      id: `cliff-${idx}`,
      x: cx,
      z: cz,
      radius: width * 0.92,
    });

    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const stackWorldX = cx + stackLocalX * cosR + stackLocalZ * sinR;
    const stackWorldZ = cz - stackLocalX * sinR + stackLocalZ * cosR;
    collisionObstacles.push({
      id: `sea-stack-${idx}`,
      x: stackWorldX,
      z: stackWorldZ,
      radius: width * 0.32,
    });
  });

  return { object: cliffs, obstacles: collisionObstacles };
}
