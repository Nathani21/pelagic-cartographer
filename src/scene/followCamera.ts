import * as THREE from 'three';
import type { BoatState } from '../sim/boatSim';

/** Moves the camera behind the boat, or over the map in map mode. */
export function createFollowCamera(
  camera: THREE.PerspectiveCamera,
): (state: BoatState, boatPosition: THREE.Vector3, dt: number) => void {
  const upVec = new THREE.Vector3(0, 1, 0);
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();

  return (state, boatPosition, dt) => {
    if (state.mapMode) {
      camPos.set(state.deckX * 0.2, 1.85, 0.25);
      camLook.set(0, 1.2, -1.2);
    } else {
      camPos.set(state.deckX * 0.5, 3.6, 7.5);
      camLook.set(0, 1.1, -4);
    }
    camPos.applyAxisAngle(upVec, state.heading).add(boatPosition);
    camLook.applyAxisAngle(upVec, state.heading).add(boatPosition);

    camera.position.lerp(camPos, 1 - Math.exp(-8 * dt));
    camera.lookAt(camLook);
  };
}
