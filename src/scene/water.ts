import * as THREE from 'three';
import { computeWaveSample } from '../sim/boatSim';

export interface Water {
  object: THREE.Object3D;
  /** Keeps the sheet under the boat and moves its waves. */
  update(boatX: number, boatZ: number, elapsed: number): void;
}

export function createWater(): Water {
  const waterGeo = new THREE.PlaneGeometry(560, 560, 104, 104);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x163f50,
    roughness: 0.44,
    metalness: 0.2,
  });

  const water = new THREE.Mesh(waterGeo, waterMat);

  const waterPosAttr = waterGeo.attributes.position as THREE.BufferAttribute;
  const waterBasePos = new Float32Array(waterPosAttr.array.length);
  waterBasePos.set(waterPosAttr.array);

  const shimmerCanvas = document.createElement('canvas');
  shimmerCanvas.width = 256;
  shimmerCanvas.height = 256;
  const sCtx = shimmerCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#194152';
    sCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 640; i += 1) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      const w = 14 + (i % 4) * 10;
      sCtx.fillStyle =
        i % 7 === 0
          ? 'rgba(220, 238, 244, 0.22)'
          : i % 3 === 0
            ? 'rgba(42, 88, 106, 0.24)'
            : 'rgba(8, 24, 32, 0.22)';
      sCtx.fillRect(x, y, w, 2);
    }
  }
  const shimmerTex = new THREE.CanvasTexture(shimmerCanvas);
  shimmerTex.colorSpace = THREE.SRGBColorSpace;
  shimmerTex.wrapS = THREE.RepeatWrapping;
  shimmerTex.wrapT = THREE.RepeatWrapping;
  shimmerTex.repeat.set(30, 30);
  waterMat.map = shimmerTex;
  waterMat.needsUpdate = true;

  return {
    object: water,
    update(boatX, boatZ, elapsed) {
      water.position.set(boatX, 0, boatZ);

      shimmerTex.offset.x = (elapsed * 0.025) % 1;
      shimmerTex.offset.y = (elapsed * 0.018) % 1;

      for (let i = 0; i < waterPosAttr.count; i += 1) {
        const bx = waterBasePos[i * 3];
        const bz = waterBasePos[i * 3 + 2];
        const sample = computeWaveSample(boatX + bx, boatZ + bz, elapsed);
        waterPosAttr.setY(i, sample.height);
      }
      waterPosAttr.needsUpdate = true;
      waterGeo.computeVertexNormals();
    },
  };
}
