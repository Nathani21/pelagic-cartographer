import * as THREE from 'three';
import type { BoatState } from '../sim/boatSim';
import type { Landmark } from '../sim/mapChart';

export interface ChartMap {
  /** The parchment sheet, held in the boat. */
  object: THREE.Object3D;
  update(state: BoatState, landmarks: readonly Landmark[], elapsed: number): void;
}

function drawCompassRose(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(59, 45, 34, 0.65)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#9e2a2b';
  ctx.beginPath();
  ctx.moveTo(0, -r + 2);
  ctx.lineTo(4.5, 0);
  ctx.lineTo(0, -3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3b2d22';
  ctx.beginPath();
  ctx.moveTo(0, r - 2);
  ctx.lineTo(-4.5, 0);
  ctx.lineTo(0, 3);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 11px sans-serif';
  ctx.fillStyle = '#3b2d22';
  ctx.fillText('N', -4, -r - 4);
  ctx.restore();
}

export function createChartMap(): ChartMap {
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 512;
  mapCanvas.height = 384;
  const mapCtx = mapCanvas.getContext('2d');
  const mapTex = new THREE.CanvasTexture(mapCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;

  const mapSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.65),
    new THREE.MeshBasicMaterial({ map: mapTex, side: THREE.DoubleSide, toneMapped: false }),
  );
  mapSheet.rotation.x = -Math.PI * 0.35;
  mapSheet.position.set(0, 1.35, -0.55);
  mapSheet.visible = false;

  const trail: Array<{ x: number; z: number }> = [];
  let lastTrailSample = -1;
  let lastMapRedraw = -1;

  function redrawMap(state: BoatState, landmarks: readonly Landmark[], nowSec: number): void {
    if (!mapCtx || nowSec - lastMapRedraw < 0.15) {
      return;
    }
    lastMapRedraw = nowSec;

    mapCtx.fillStyle = '#e7d7b7';
    mapCtx.fillRect(0, 0, mapCanvas.width, mapCanvas.height);

    mapCtx.strokeStyle = 'rgba(72, 56, 36, 0.22)';
    mapCtx.lineWidth = 1;
    for (let g = 24; g <= mapCanvas.width - 24; g += 32) {
      mapCtx.beginPath();
      mapCtx.moveTo(g, 16);
      mapCtx.lineTo(g, mapCanvas.height - 16);
      mapCtx.stroke();
    }
    for (let g = 24; g <= mapCanvas.height - 24; g += 32) {
      mapCtx.beginPath();
      mapCtx.moveTo(16, g);
      mapCtx.lineTo(mapCanvas.width - 16, g);
      mapCtx.stroke();
    }

    mapCtx.strokeStyle = '#5c4632';
    mapCtx.lineWidth = 3;
    mapCtx.strokeRect(12, 12, mapCanvas.width - 24, mapCanvas.height - 24);
    mapCtx.strokeStyle = 'rgba(92, 70, 50, 0.45)';
    mapCtx.lineWidth = 1;
    mapCtx.strokeRect(18, 18, mapCanvas.width - 36, mapCanvas.height - 36);

    const scale = 1.45;
    const cx = mapCanvas.width / 2;
    const cy = mapCanvas.height / 2;

    if (trail.length > 1) {
      mapCtx.strokeStyle = '#2d5364';
      mapCtx.lineWidth = 2;
      mapCtx.beginPath();
      trail.forEach((pt, idx) => {
        const px = cx + (pt.x - state.x) * scale;
        const py = cy + (pt.z - state.z) * scale;
        if (idx === 0) mapCtx.moveTo(px, py);
        else mapCtx.lineTo(px, py);
      });
      mapCtx.stroke();
    }

    for (const lm of landmarks) {
      const px = cx + (lm.x - state.x) * scale;
      const py = cy + (lm.z - state.z) * scale;
      mapCtx.fillStyle = lm.charted ? '#1f6f5c' : lm.progress > 0 ? '#b86b24' : '#7a6855';
      mapCtx.beginPath();
      mapCtx.arc(px, py, lm.kind === 'statue' ? 7 : 5, 0, Math.PI * 2);
      mapCtx.fill();

      mapCtx.fillStyle = '#2b2118';
      mapCtx.font = '13px sans-serif';
      const label = lm.charted ? lm.name : `${lm.name} (${Math.round(lm.progress * 100)}%)`;
      mapCtx.fillText(label, px + 10, py + 4);
    }

    mapCtx.save();
    mapCtx.translate(cx, cy);
    mapCtx.rotate(-state.heading);
    mapCtx.fillStyle = '#9e2a2b';
    mapCtx.beginPath();
    mapCtx.moveTo(0, -11);
    mapCtx.lineTo(7, 9);
    mapCtx.lineTo(0, 5);
    mapCtx.lineTo(-7, 9);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.restore();

    drawCompassRose(mapCtx, mapCanvas.width - 54, 58, 18);

    mapTex.needsUpdate = true;
  }

  return {
    object: mapSheet,
    update(state, landmarks, elapsed) {
      if (elapsed - lastTrailSample >= 0.5) {
        lastTrailSample = elapsed;
        trail.push({ x: state.x, z: state.z });
        if (trail.length > 180) {
          trail.shift();
        }
      }
      redrawMap(state, landmarks, elapsed);
      mapSheet.visible = state.mapMode;
    },
  };
}
