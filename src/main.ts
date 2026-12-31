import * as THREE from 'three';
import {
  clampDt,
  computeWaveSample,
  createInitialBoatState,
  stepBoatSim,
  type BoatState,
} from './sim/boatSim';
import {
  createInitialLandmarks,
  updateChartProgress,
  type Landmark,
} from './sim/mapChart';
import {
  createInitialSirenZones,
  stepSirenSim,
  type SirenZone,
} from './sim/sirenSim';
import {
  applyPersistedChartState,
  CHART_STORAGE_KEY,
  loadChartStateFromStorage,
  parseChartState,
  serializeChartState,
} from './sim/chartStorage';
import {
  resolveCircleCollisions,
  type CircleObstacle,
} from './sim/collisionSim';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const hud = document.querySelector<HTMLDivElement>('#hud');
const notice = document.querySelector<HTMLDivElement>('#notice');
if (!canvas || !hud || !notice) {
  throw new Error('Missing #scene canvas, #hud or #notice element');
}

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (error) {
  // Without WebGL nothing below can run: explain it, then stop the script
  hud.hidden = true;
  notice.hidden = false;
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;

const scene = new THREE.Scene();
const horizonHex = 0x8ea3ad;
scene.background = new THREE.Color(horizonHex);
scene.fog = new THREE.FogExp2(horizonHex, 0.0082);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  520,
);

scene.add(new THREE.HemisphereLight(0xd9e8ef, 0x1b303b, 1.18));
const sun = new THREE.DirectionalLight(0xffdfb8, 1.35);
sun.position.set(140, 48, -160);
scene.add(sun);

// Sky dome with moody horizon band, soft sun glow, and layered cloud banks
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
scene.add(skyDome);

const waterGeo = new THREE.PlaneGeometry(560, 560, 104, 104);
waterGeo.rotateX(-Math.PI / 2);

const waterMat = new THREE.MeshStandardMaterial({
  color: 0x163f50,
  roughness: 0.44,
  metalness: 0.2,
});

const water = new THREE.Mesh(waterGeo, waterMat);
scene.add(water);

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

// Soft radial-gradient mist puffs on a square canvas so edges fade cleanly to zero
const mistCanvas = document.createElement('canvas');
mistCanvas.width = 128;
mistCanvas.height = 128;
const mCtx = mistCanvas.getContext('2d');
if (mCtx) {
  const mg = mCtx.createRadialGradient(64, 64, 4, 64, 64, 58);
  mg.addColorStop(0.0, 'rgba(206, 218, 224, 0.34)');
  mg.addColorStop(0.55, 'rgba(182, 198, 206, 0.16)');
  mg.addColorStop(1.0, 'rgba(182, 198, 206, 0)');
  mCtx.fillStyle = mg;
  mCtx.fillRect(0, 0, 128, 128);
}
const mistTex = new THREE.CanvasTexture(mistCanvas);
mistTex.colorSpace = THREE.SRGBColorSpace;
const mistBankMat = new THREE.MeshBasicMaterial({
  map: mistTex,
  transparent: true,
  opacity: 0.72,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const mistBanks = Array.from({ length: 16 }, (_, idx) => {
  const angle = (idx / 16) * Math.PI * 2;
  const dist = 68 + (idx % 3) * 34;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(52 + (idx % 4) * 14, 24 + (idx % 2) * 6),
    mistBankMat,
  );
  mesh.position.set(Math.cos(angle) * dist, 5.2, Math.sin(angle) * dist);
  mesh.rotation.y = -angle + Math.PI / 2;
  scene.add(mesh);
  return { mesh, angle, dist, phase: idx * 0.7 };
});

const gullMat = new THREE.MeshBasicMaterial({ color: 0xd9e1e4, side: THREE.DoubleSide });
const gulls = Array.from({ length: 10 }, (_, idx) => {
  const g = new THREE.Group();
  const wingGeo = new THREE.BoxGeometry(1.3, 0.08, 0.28);
  const left = new THREE.Mesh(wingGeo, gullMat);
  left.position.set(-0.62, 0.08, 0);
  left.rotation.z = 0.18;
  const right = new THREE.Mesh(wingGeo, gullMat);
  right.position.set(0.62, 0.08, 0);
  right.rotation.z = -0.18;
  g.add(left, right);
  const radius = 55 + (idx % 4) * 28;
  const height = 14 + (idx % 3) * 6;
  scene.add(g);
  return { group: g, left, right, radius, height, speed: 0.12 + (idx % 3) * 0.04, phase: idx * 1.1 };
});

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

const mapSheet = new THREE.Mesh(
  new THREE.PlaneGeometry(0.9, 0.65),
  new THREE.MeshBasicMaterial({ color: 0xe6d5b8, side: THREE.DoubleSide }),
);
mapSheet.rotation.x = -Math.PI * 0.35;
mapSheet.position.set(0, 1.35, -0.55);
mapSheet.visible = false;

const mapCanvas = document.createElement('canvas');
mapCanvas.width = 512;
mapCanvas.height = 384;
const mapCtx = mapCanvas.getContext('2d');
const mapTex = new THREE.CanvasTexture(mapCanvas);
mapTex.colorSpace = THREE.SRGBColorSpace;
mapSheet.material = new THREE.MeshBasicMaterial({
  map: mapTex,
  side: THREE.DoubleSide,
  toneMapped: false,
});

let landmarks: Landmark[] = createInitialLandmarks();
try {
  const loadedChart = loadChartStateFromStorage(window.localStorage);
  landmarks = applyPersistedChartState(landmarks, loadedChart);
} catch {
  // Ignore storage access errors in restricted contexts
}

const sirenZones: SirenZone[] = createInitialSirenZones();
let sirenResistance = 1;
let resistingSiren = false;

const trail: Array<{ x: number; z: number }> = [];
let lastTrailSample = -1;
let lastMapRedraw = -1;
let bannerText = '';
let bannerUntilSec = 0;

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

function redrawMap(state: BoatState, nowSec: number): void {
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

function getLandmarkCollisionRadius(lm: Landmark): number {
  if (lm.kind === 'statue') {
    const scale = lm.id === 'colossus-shoal' ? 1.25 : 1.0;
    return 3.8 * scale;
  }
  return 5.2;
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

  scene.add(silhouette);
  return { id: lm.id, baseMat, accentMat, ringMat, beaconMat, chartedGlowApplied: false };
});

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
  scene.add(hazardMesh);
  return { mesh: hazardMesh, mat: hazardMat, phase: idx * 1.4 };
});

boat.add(mapSheet);
scene.add(boat);

// Stepped coastal headland clusters & sea stacks + collision obstacles
const cliffs = new THREE.Group();
const cliffMainMat = new THREE.MeshStandardMaterial({ color: 0x425660, roughness: 0.95 });
const cliffShoulderMat = new THREE.MeshStandardMaterial({ color: 0x33454e, roughness: 0.96 });
const cliffLedgeMat = new THREE.MeshStandardMaterial({ color: 0x566870, roughness: 0.92 });
const cliffAngles = [0.4, 1.3, 2.2, 3.1, 4.0, 4.9, 5.7];
const collisionObstacles: CircleObstacle[] = landmarks.map((lm) => ({
  id: `lm-${lm.id}`,
  x: lm.x,
  z: lm.z,
  radius: getLandmarkCollisionRadius(lm),
}));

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
scene.add(cliffs);

// Minimal Web Audio engine hum + siren cue (unlocked on first gesture)
let audioCtx: AudioContext | null = null;
let engineOsc: OscillatorNode | null = null;
let engineGain: GainNode | null = null;
let sirenOsc: OscillatorNode | null = null;
let sirenGain: GainNode | null = null;

function unlockAudio(): void {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return;
  }
  const AudioCtor = window.AudioContext;
  if (!AudioCtor) {
    return;
  }
  audioCtx = new AudioCtor();
  engineOsc = audioCtx.createOscillator();
  engineGain = audioCtx.createGain();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 52;
  engineGain.gain.value = 0.02;
  engineOsc.connect(engineGain);
  engineGain.connect(audioCtx.destination);
  engineOsc.start();

  sirenOsc = audioCtx.createOscillator();
  sirenGain = audioCtx.createGain();
  sirenOsc.type = 'sine';
  sirenOsc.frequency.value = 440;
  sirenGain.gain.value = 0;
  sirenOsc.connect(sirenGain);
  sirenGain.connect(audioCtx.destination);
  sirenOsc.start();
}

const keys = new Set<string>();
let mapToggleCount = 0;

window.addEventListener('pointerdown', unlockAudio, { once: false });
window.addEventListener('keydown', (event) => {
  unlockAudio();
  const code = event.code;
  if (code === 'Space') {
    event.preventDefault();
    resistingSiren = true;
  }
  if (code === 'KeyM' && !event.repeat) {
    mapToggleCount += 1;
  }
  keys.add(code);
});
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space') {
    resistingSiren = false;
  }
  keys.delete(event.code);
});

function clearHeldInputs(): void {
  keys.clear();
  resistingSiren = false;
}

window.addEventListener('blur', clearHeldInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearHeldInputs();
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

let boatState: BoatState = createInitialBoatState();
let lastTime = performance.now();
const waveQuat = new THREE.Quaternion();
const yawQuat = new THREE.Quaternion();
const tiltEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const upVec = new THREE.Vector3(0, 1, 0);
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();

function getNearestUnchartedBearing(state: BoatState): string {
  const remaining = landmarks.filter((l) => !l.charted);
  if (remaining.length === 0) {
    return 'All charted';
  }
  let nearest = remaining[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const lm of remaining) {
    const dx = lm.x - state.x;
    const dz = lm.z - state.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      nearest = lm;
    }
  }
  const dx = nearest.x - state.x;
  const dz = nearest.z - state.z;
  const worldAngle = Math.atan2(dx, -dz);
  const rel = Math.atan2(
    Math.sin(worldAngle + state.heading),
    Math.cos(worldAngle + state.heading),
  );
  const deg = Math.round((rel * 180) / Math.PI);
  const dir = Math.abs(deg) <= 18 ? 'ahead' : deg < 0 ? `${Math.abs(deg)}°L` : `${deg}°R`;
  return `${nearest.name} ${dir}`;
}

function renderHud(
  state: BoatState,
  activeZoneId: string | null,
  resistance: number,
  nowSec: number,
): void {
  const modeLabel = state.mapMode ? 'Map (1st-person)' : 'Deck (3rd-person)';
  const chartedCount = landmarks.filter((l) => l.charted).length;
  const bearing = getNearestUnchartedBearing(state);
  const sirenStatus = activeZoneId
    ? ` | Siren: ${Math.round(resistance * 100)}% (Space)`
    : '';
  const banner = bannerText && nowSec < bannerUntilSec ? ` | ${bannerText}` : '';
  hud!.textContent = `${modeLabel} | ${chartedCount}/${landmarks.length} charted | Next: ${bearing}${sirenStatus}${banner} | WASD/Arrows: move & steer | Q/E: deck | M: map`;
}

function animate(now: number): void {
  const dt = clampDt((now - lastTime) / 1000);
  lastTime = now;

  const throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  const deckMoveX = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);

  boatState = stepBoatSim(
    boatState,
    { throttle, steer, deckMoveX, deckMoveZ: 0, toggleMap: mapToggleCount % 2 === 1 },
    dt,
  );
  const elapsed = now * 0.001;
  const chartUpdate = updateChartProgress(landmarks, boatState.x, boatState.z, dt);
  landmarks = chartUpdate.landmarks;

  if (chartUpdate.newlyChartedIds.length > 0) {
    const names = landmarks
      .filter((l) => chartUpdate.newlyChartedIds.includes(l.id))
      .map((l) => l.name)
      .join(', ');
    bannerText = `Charted: ${names}`;
    bannerUntilSec = elapsed + 4;

    try {
      const latestRaw = window.localStorage.getItem(CHART_STORAGE_KEY);
      const latestPersisted = parseChartState(latestRaw);
      const mergedLandmarks = applyPersistedChartState(landmarks, latestPersisted);
      landmarks = mergedLandmarks;
      window.localStorage.setItem(
        CHART_STORAGE_KEY,
        serializeChartState(mergedLandmarks),
      );
    } catch {
      // Ignore storage quota/private-mode errors
    }
  }

  const siren = stepSirenSim(sirenResistance, {
    boatX: boatState.x,
    boatZ: boatState.z,
    resisting: resistingSiren,
    rawDt: dt,
    zones: sirenZones,
  });
  sirenResistance = siren.resistance;

  boatState.x += siren.pullX * dt;
  boatState.z += siren.pullZ * dt;

  const resolvedPos = resolveCircleCollisions(
    boatState.x,
    boatState.z,
    3.95,
    collisionObstacles,
  );
  if (resolvedPos.collided) {
    boatState.x = resolvedPos.x;
    boatState.z = resolvedPos.z;
    boatState.speed *= 0.35;
  }

  for (const visual of landmarkVisuals) {
    const lm = landmarks.find((item) => item.id === visual.id);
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

  for (const sv of sirenVisuals) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4 + sv.phase);
    sv.mat.opacity = 0.14 + pulse * 0.16;
    const scale = 0.985 + pulse * 0.025;
    sv.mesh.scale.set(scale, 1, scale);
  }

  for (const mb of mistBanks) {
    const a = mb.angle + elapsed * 0.008;
    mb.mesh.position.x = boatState.x + Math.cos(a) * mb.dist;
    mb.mesh.position.z = boatState.z + Math.sin(a) * mb.dist;
    mb.mesh.lookAt(camera.position.x, mb.mesh.position.y, camera.position.z);
  }

  for (const g of gulls) {
    const a = elapsed * g.speed + g.phase;
    g.group.position.set(
      boatState.x + Math.cos(a) * g.radius,
      g.height + Math.sin(elapsed * 1.5 + g.phase) * 1.2,
      boatState.z + Math.sin(a) * g.radius,
    );
    g.group.rotation.y = -a;
    const flap = Math.sin(elapsed * 6.5 + g.phase) * 0.35;
    g.left.rotation.z = flap;
    g.right.rotation.z = -flap;
  }

  if (elapsed - lastTrailSample >= 0.5) {
    lastTrailSample = elapsed;
    trail.push({ x: boatState.x, z: boatState.z });
    if (trail.length > 180) {
      trail.shift();
    }
  }
  redrawMap(boatState, elapsed);

  mapToggleCount = 0;

  water.position.set(boatState.x, 0, boatState.z);
  skyDome.position.set(boatState.x, 0, boatState.z);

  shimmerTex.offset.x = (elapsed * 0.025) % 1;
  shimmerTex.offset.y = (elapsed * 0.018) % 1;

  for (let i = 0; i < waterPosAttr.count; i += 1) {
    const bx = waterBasePos[i * 3];
    const bz = waterBasePos[i * 3 + 2];
    const sample = computeWaveSample(boatState.x + bx, boatState.z + bz, elapsed);
    waterPosAttr.setY(i, sample.height);
  }
  waterPosAttr.needsUpdate = true;
  waterGeo.computeVertexNormals();

  const boatWave = computeWaveSample(boatState.x, boatState.z, elapsed);
  boat.position.set(boatState.x, boatWave.height, boatState.z);
  tiltEuler.set(boatWave.pitch, 0, boatWave.roll, 'YXZ');
  waveQuat.setFromEuler(tiltEuler);
  yawQuat.setFromAxisAngle(upVec, boatState.heading);
  boat.quaternion.copy(waveQuat).multiply(yawQuat);

  outboardGroup.position.y = Math.sin(elapsed * 55) * 0.012 * Math.min(1, Math.abs(boatState.speed) * 0.25);
  lanternGlow.intensity = 1.25 + Math.sin(elapsed * 6.5) * 0.15;
  const wakeFactor = Math.min(1, Math.max(0, boatState.speed / 8));
  wakeMat.opacity = 0.06 + wakeFactor * 0.24;

  cartographerGroup.visible = !boatState.mapMode;
  mapSheet.visible = boatState.mapMode;

  if (engineOsc && engineGain && audioCtx) {
    engineOsc.frequency.setTargetAtTime(52 + Math.abs(boatState.speed) * 4, audioCtx.currentTime, 0.08);
  }
  if (sirenOsc && sirenGain && audioCtx) {
    const targetFreq = siren.activeZoneId
      ? 380 + siren.intensity * 260 - (resistingSiren ? 70 : 0)
      : 320;
    const targetGain = siren.activeZoneId
      ? siren.intensity * (resistingSiren ? 0.012 : 0.03)
      : 0;
    sirenOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.12);
    sirenGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.12);
  }

  if (boatState.mapMode) {
    camPos.set(boatState.deckX * 0.2, 1.85, 0.25).applyAxisAngle(
      upVec,
      boatState.heading,
    ).add(boat.position);
    camLook.set(0, 1.2, -1.2).applyAxisAngle(
      upVec,
      boatState.heading,
    ).add(boat.position);
  } else {
    camPos.set(boatState.deckX * 0.5, 3.6, 7.5).applyAxisAngle(
      upVec,
      boatState.heading,
    ).add(boat.position);
    camLook.set(0, 1.1, -4).applyAxisAngle(
      upVec,
      boatState.heading,
    ).add(boat.position);
  }

  camera.position.lerp(camPos, 1 - Math.exp(-8 * dt));
  camera.lookAt(camLook);

  renderHud(boatState, siren.activeZoneId, siren.resistance, elapsed);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);