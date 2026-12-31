import * as THREE from 'three';
import { createAudio } from './audio';
import { createInput } from './input';
import { createGulls, createMist } from './scene/ambience';
import { createBoat } from './scene/boat';
import { createChartMap } from './scene/chartMap';
import { createCoast } from './scene/coast';
import { createFollowCamera } from './scene/followCamera';
import { createLandmarkVisuals, landmarkObstacles } from './scene/landmarks';
import { createLights, HAZE_COLOUR, HAZE_DENSITY } from './scene/light';
import { createNoiseTexture } from './scene/noise';
import { createSirenRings } from './scene/sirenRings';
import { createSky } from './scene/sky';
import { createWater } from './scene/water';
import { clampDt, createInitialBoatState, stepBoatSim, type BoatState } from './sim/boatSim';
import {
  applyPersistedChartState,
  CHART_STORAGE_KEY,
  loadChartStateFromStorage,
  parseChartState,
  serializeChartState,
} from './sim/chartStorage';
import { resolveCircleCollisions } from './sim/collisionSim';
import { buildHudText } from './sim/hudText';
import { createInitialLandmarks, updateChartProgress, type Landmark } from './sim/mapChart';
import {
  createResolutionScaler,
  parseQuality,
  QUALITY_LEVELS,
  QUALITY_STORAGE_KEY,
  type QualityName,
} from './sim/quality';
import { createInitialSirenZones, stepSirenSim } from './sim/sirenSim';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const hud = document.querySelector<HTMLDivElement>('#hud');
const notice = document.querySelector<HTMLDivElement>('#notice');
const settings = document.querySelector<HTMLDivElement>('#settings');
const qualityMenu = document.querySelector<HTMLSelectElement>('#quality');
const fpsLabel = document.querySelector<HTMLSpanElement>('#fps');
if (!canvas || !hud || !notice || !settings || !qualityMenu || !fpsLabel) {
  throw new Error('index.html is missing an element that main.ts needs');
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
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HAZE_COLOUR, HAZE_DENSITY);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  520,
);

scene.add(...createLights());

let landmarks: Landmark[] = createInitialLandmarks();
try {
  const loadedChart = loadChartStateFromStorage(window.localStorage);
  landmarks = applyPersistedChartState(landmarks, loadedChart);
} catch {
  // Ignore storage access errors in restricted contexts
}
const sirenZones = createInitialSirenZones();

const noise = createNoiseTexture();
const sky = createSky(noise);
const water = createWater(noise);
const mist = createMist();
const gulls = createGulls();
const landmarkVisuals = createLandmarkVisuals(landmarks);
const sirenRings = createSirenRings(sirenZones);
const boat = createBoat();
const chartMap = createChartMap();
boat.object.add(chartMap.object);
const coast = createCoast();
scene.add(
  sky.object,
  water.object,
  mist.object,
  gulls.object,
  landmarkVisuals.object,
  sirenRings.object,
  boat.object,
  coast.object,
);

const obstacles = [...landmarkObstacles(landmarks), ...coast.obstacles];
const followBoat = createFollowCamera(camera);
const audio = createAudio();
const input = createInput(audio.unlock);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyResolution();
});

let quality: QualityName = parseQuality(null);
let scaler = createResolutionScaler();

function applyResolution(): void {
  const full = Math.min(window.devicePixelRatio || 1, QUALITY_LEVELS[quality].maxPixelRatio);
  renderer.setPixelRatio(full * scaler.scale);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}

function applyQuality(name: QualityName): void {
  quality = name;
  scaler = createResolutionScaler();
  mist.object.visible = QUALITY_LEVELS[name].mist;
  applyResolution();
}

try {
  quality = parseQuality(window.localStorage.getItem(QUALITY_STORAGE_KEY));
} catch {
  // Ignore storage access errors in restricted contexts
}
qualityMenu.value = quality;
settings.hidden = false;
applyQuality(quality);

qualityMenu.addEventListener('change', () => {
  applyQuality(parseQuality(qualityMenu.value));
  qualityMenu.blur(); // so the next key steers the boat again
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, quality);
  } catch {
    // Ignore storage quota/private-mode errors
  }
});

let boatState: BoatState = createInitialBoatState();
let sirenResistance = 1;
let bannerText = '';
let bannerUntilSec = 0;
let lastTime = performance.now();

/** Saves the chart, keeping anything another tab has charted since. */
function saveChart(): void {
  try {
    const latestPersisted = parseChartState(window.localStorage.getItem(CHART_STORAGE_KEY));
    landmarks = applyPersistedChartState(landmarks, latestPersisted);
    window.localStorage.setItem(CHART_STORAGE_KEY, serializeChartState(landmarks));
  } catch {
    // Ignore storage quota/private-mode errors
  }
}

function animate(now: number): void {
  const frameSeconds = (now - lastTime) / 1000;
  const dt = clampDt(frameSeconds);
  lastTime = now;

  const scaleBefore = scaler.scale;
  if (scaler.addFrame(frameSeconds)) {
    fpsLabel!.textContent = `${Math.round(scaler.fps ?? 0)} fps`;
    if (scaler.scale !== scaleBefore) {
      applyResolution();
    }
  }
  const elapsed = now * 0.001;
  const { boat: boatInput, resisting } = input.read();

  // Game rules
  boatState = stepBoatSim(boatState, boatInput, dt);

  const chartUpdate = updateChartProgress(landmarks, boatState.x, boatState.z, dt);
  landmarks = chartUpdate.landmarks;
  if (chartUpdate.newlyChartedIds.length > 0) {
    const names = landmarks
      .filter((l) => chartUpdate.newlyChartedIds.includes(l.id))
      .map((l) => l.name)
      .join(', ');
    bannerText = `Charted: ${names}`;
    bannerUntilSec = elapsed + 4;
    saveChart();
  }

  const siren = stepSirenSim(sirenResistance, {
    boatX: boatState.x,
    boatZ: boatState.z,
    resisting,
    rawDt: dt,
    zones: sirenZones,
  });
  sirenResistance = siren.resistance;
  boatState.x += siren.pullX * dt;
  boatState.z += siren.pullZ * dt;

  const resolvedPos = resolveCircleCollisions(boatState.x, boatState.z, 3.95, obstacles);
  if (resolvedPos.collided) {
    boatState.x = resolvedPos.x;
    boatState.z = resolvedPos.z;
    boatState.speed *= 0.35;
  }

  // Picture and sound
  const sirenActive = siren.activeZoneId !== null;
  water.update(boatState.x, boatState.z, elapsed);
  mist.update(boatState.x, boatState.z, camera.position, elapsed);
  gulls.update(boatState.x, boatState.z, elapsed);
  landmarkVisuals.update(landmarks, elapsed);
  sirenRings.update(elapsed);
  boat.update(boatState, elapsed);
  chartMap.update(boatState, landmarks, elapsed);
  audio.update({
    speed: boatState.speed,
    sirenActive,
    sirenIntensity: siren.intensity,
    resisting,
  });
  followBoat(boatState, boat.object.position, dt);
  sky.update(camera.position, elapsed);

  hud!.textContent = buildHudText({
    boat: boatState,
    landmarks,
    sirenActive,
    resistance: siren.resistance,
    banner: elapsed < bannerUntilSec ? bannerText : '',
  });

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
