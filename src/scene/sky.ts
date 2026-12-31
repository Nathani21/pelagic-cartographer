import * as THREE from 'three';

/** Sky dome with a moody horizon band, a soft sun glow and layered cloud banks. */
export function createSky(): THREE.Mesh {
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d');
  if (skyCtx) {
    const grad = skyCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#1e384a');
    grad.addColorStop(0.35, '#48687a');
    grad.addColorStop(0.56, '#849ca8');
    grad.addColorStop(0.7, '#cfc5b4');
    grad.addColorStop(0.84, '#8ea3ad');
    grad.addColorStop(1.0, '#4c626e');
    skyCtx.fillStyle = grad;
    skyCtx.fillRect(0, 0, 512, 256);

    const sunGlow = skyCtx.createRadialGradient(372, 138, 6, 372, 138, 95);
    sunGlow.addColorStop(0, 'rgba(255, 235, 198, 0.36)');
    sunGlow.addColorStop(1, 'rgba(255, 235, 198, 0)');
    skyCtx.fillStyle = sunGlow;
    skyCtx.fillRect(0, 0, 512, 256);

    for (let i = 0; i < 48; i += 1) {
      const y = 84 + ((i * 23) % 86);
      const x = (i * 61) % 512;
      const w = 54 + (i % 6) * 28;
      const h = 5 + (i % 3) * 4;
      skyCtx.fillStyle = i % 3 === 0 ? 'rgba(232, 226, 214, 0.14)' : 'rgba(52, 76, 90, 0.16)';
      skyCtx.fillRect(x, y, w, h);
      if (x + w > 512) {
        skyCtx.fillRect(x - 512, y, w, h);
      }
    }
  }
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.wrapS = THREE.RepeatWrapping;
  skyTex.wrapT = THREE.ClampToEdgeWrapping;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(380, 28, 18),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  return skyDome;
}
