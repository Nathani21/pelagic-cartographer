import * as THREE from 'three';
import { createAudio } from './audio';
import { createInput } from './input';
import { createGulls, createMist } from './scene/ambience';
import { createBoat } from './scene/boat';
import { createChartMap } from './scene/chartMap';
import { createCoast } from './scene/coast';
import { createFollowCamera } from './scene/followCamera';
import { createLandmarkVisuals, landmarkObstacles } from './scene/landmarks';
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
import { createInitialSirenZones, stepSirenSim } from './sim/sirenSim';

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

let landmarks: Landmark[] = createInitialLandmarks();
try {
  const loadedChart = loadChartStateFromStorage(window.localStorage);
  landmarks = applyPersistedChartState(landmarks, loadedChart);
} catch {
  // Ignore storage access errors in restricted contexts
}
const sirenZones = createInitialSirenZones();

const sky = createSky();
const water = createWater();
const mist = createMist();
const gulls = createGulls();
const landmarkVisuals = createLandmarkVisuals(landmarks);
const sirenRings = createSirenRings(sirenZones);
const boat = createBoat();
const chartMap = createChartMap();
boat.object.add(chartMap.object);
const coast = createCoast();
scene.add(
  sky,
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
  renderer.setSize(window.innerWidth, window.innerHeight, false);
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
  const dt = clampDt((now - lastTime) / 1000);
  lastTime = now;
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
  sky.position.set(boatState.x, 0, boatState.z);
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
