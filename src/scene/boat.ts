import * as THREE from 'three';
import { computeWaveSample, type BoatState } from '../sim/boatSim';

export interface Boat {
  object: THREE.Group;
  /** Floats the boat on the waves and animates its motor, lantern and wake. */
  update(state: BoatState, elapsed: number): void;
}

export function createBoat(): Boat {
  const boat = new THREE.Group();

  // Procedural skiff hull
  const skiffGroup = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.58 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.72 });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x242c32,
    roughness: 0.4,
    metalness: 0.65,
  });

  const hullLower = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.55, 4.1), hullMat);
  hullLower.position.set(0, 0.22, 0);
  skiffGroup.add(hullLower);

  const bowGeo = new THREE.ConeGeometry(1.45, 1.9, 4);
  bowGeo.rotateY(Math.PI / 4);
  bowGeo.scale(0.92, 1.0, 0.34);
  bowGeo.rotateX(-Math.PI / 2);
  bowGeo.computeBoundingBox();
  const bowBox = bowGeo.boundingBox!;
  const bowDeck = new THREE.Mesh(bowGeo, hullMat);
  bowDeck.position.set(0, 0.78 - bowBox.max.y, -2.05 - bowBox.max.z);
  skiffGroup.add(bowDeck);

  const gunwaleSideGeo = new THREE.BoxGeometry(0.22, 0.36, 4.1);
  const portGunwale = new THREE.Mesh(gunwaleSideGeo, trimMat);
  portGunwale.position.set(-1.22, 0.62, 0);
  const starboardGunwale = new THREE.Mesh(gunwaleSideGeo, trimMat);
  starboardGunwale.position.set(1.22, 0.62, 0);
  const transom = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.55, 0.24), trimMat);
  transom.position.set(0, 0.58, 2.02);
  skiffGroup.add(portGunwale, starboardGunwale, transom);

  const benchGeo = new THREE.BoxGeometry(2.15, 0.14, 0.46);
  const midBench = new THREE.Mesh(benchGeo, trimMat);
  midBench.position.set(0, 0.56, -0.35);
  const aftBench = new THREE.Mesh(benchGeo, trimMat);
  aftBench.position.set(0, 0.56, 1.25);
  skiffGroup.add(midBench, aftBench);

  // Seated cartographer silhouette with oilskin coat, scarf, & wide-brim hat
  const cartographerGroup = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x2f3e46, roughness: 0.85 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.82 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0x8a3d34, roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.78, 8), coatMat);
  torso.position.set(0, 1.0, 0.35);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 1.38, 0.35);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), coatMat);
  head.position.set(0, 1.54, 0.35);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 12), hatMat);
  brim.position.set(0, 1.65, 0.35);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.16, 10), hatMat);
  crown.position.set(0, 1.74, 0.35);
  cartographerGroup.add(torso, scarf, head, brim, crown);
  skiffGroup.add(cartographerGroup);

  const outboardGroup = new THREE.Group();
  const outboardMount = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.45), darkMetalMat);
  outboardMount.position.set(0, 0.38, 2.28);
  const outboardCowling = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.72), darkMetalMat);
  outboardCowling.position.set(0, 0.92, 2.38);
  outboardGroup.add(outboardMount, outboardCowling);
  skiffGroup.add(outboardGroup);

  const lanternBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffdfa0 }),
  );
  lanternBulb.position.set(0, 1.05, -2.15);
  const lanternGlow = new THREE.PointLight(0xffcf86, 1.4, 9, 2);
  lanternGlow.position.set(0, 1.25, -2.05);
  skiffGroup.add(lanternBulb, lanternGlow);

  // Subtle V-wake ribbons trailing the hull
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xdcebf0,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const portWake = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 6.2), wakeMat);
  portWake.rotation.x = -Math.PI / 2;
  portWake.rotation.z = -0.26;
  portWake.position.set(-1.35, 0.08, 4.9);
  const starboardWake = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 6.2), wakeMat);
  starboardWake.rotation.x = -Math.PI / 2;
  starboardWake.rotation.z = 0.26;
  starboardWake.position.set(1.35, 0.08, 4.9);
  skiffGroup.add(portWake, starboardWake);

  boat.add(skiffGroup);

  const waveQuat = new THREE.Quaternion();
  const yawQuat = new THREE.Quaternion();
  const tiltEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const upVec = new THREE.Vector3(0, 1, 0);

  return {
    object: boat,
    update(state, elapsed) {
      const boatWave = computeWaveSample(state.x, state.z, elapsed);
      boat.position.set(state.x, boatWave.height, state.z);
      tiltEuler.set(boatWave.pitch, 0, boatWave.roll, 'YXZ');
      waveQuat.setFromEuler(tiltEuler);
      yawQuat.setFromAxisAngle(upVec, state.heading);
      boat.quaternion.copy(waveQuat).multiply(yawQuat);

      outboardGroup.position.y =
        Math.sin(elapsed * 55) * 0.012 * Math.min(1, Math.abs(state.speed) * 0.25);
      lanternGlow.intensity = 1.25 + Math.sin(elapsed * 6.5) * 0.15;
      const wakeFactor = Math.min(1, Math.max(0, state.speed / 8));
      wakeMat.opacity = 0.06 + wakeFactor * 0.24;

      // The first-person map view sits where the cartographer's head is
      cartographerGroup.visible = !state.mapMode;
    },
  };
}
