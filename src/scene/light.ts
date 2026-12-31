import * as THREE from 'three';

/** Points from the scene towards the sun: low and ahead of the boat at the start. */
export const SUN_DIRECTION = new THREE.Vector3(0.42, 0.34, -0.84).normalize();

/** Distant things fade into this colour. It matches the sky at the horizon. */
export const HAZE_COLOUR = new THREE.Color(0xb4c8cd);
export const HAZE_DENSITY = 0.006;

export function createLights(): THREE.Object3D[] {
  const sun = new THREE.DirectionalLight(0xfff0d6, 3.2);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(200);
  // Blue light from the sky, green light bounced off the water
  const skyLight = new THREE.HemisphereLight(0xc4dcea, 0x2c4a34, 1.9);
  return [sun, skyLight];
}
