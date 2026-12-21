import * as THREE from 'three';
import {
  clampDt,
  computeWaveSample,
  createInitialBoatState,
  stepBoatSim,
  type BoatState,
} from './sim/boatSim';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const hud = document.querySelector<HTMLDivElement>('#hud');
if (!canvas || !hud) {
  throw new Error('Missing #scene canvas or #hud element');
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6d8796);
scene.fog = new THREE.FogExp2(0x6d8796, 0.012);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  400,
);

scene.add(new THREE.HemisphereLight(0xc8dce6, 0x263842, 0.9));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.4);
sun.position.set(24, 36, 18);
scene.add(sun);

const waterGeo = new THREE.PlaneGeometry(500, 500, 96, 96);
waterGeo.rotateX(-Math.PI / 2);

const waterMat = new THREE.MeshStandardMaterial({
  color: 0x1b4252,
  roughness: 0.25,
  metalness: 0.55,
});

const water = new THREE.Mesh(waterGeo, waterMat);
scene.add(water);

// <-- PASTE HERE (after waterMat & water exist) -->
const waterPosAttr = waterGeo.attributes.position as THREE.BufferAttribute;
const waterBasePos = new Float32Array(waterPosAttr.array.length);
waterBasePos.set(waterPosAttr.array);

const shimmerCanvas = document.createElement('canvas');
shimmerCanvas.width = 128;
shimmerCanvas.height = 128;
const sCtx = shimmerCanvas.getContext('2d');
if (sCtx) {
  sCtx.fillStyle = '#245264';
  sCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 240; i += 1) {
    const x = (i * 37) % 128;
    const y = (i * 73) % 128;
    sCtx.fillStyle = i % 3 === 0 ? 'rgba(215, 236, 242, 0.14)' : 'rgba(12, 32, 42, 0.16)';
    sCtx.fillRect(x, y, 14, 2);
  }
}
const shimmerTex = new THREE.CanvasTexture(shimmerCanvas);
shimmerTex.wrapS = THREE.RepeatWrapping;
shimmerTex.wrapT = THREE.RepeatWrapping;
shimmerTex.repeat.set(28, 28);
waterMat.map = shimmerTex;
waterMat.needsUpdate = true;

const boat = new THREE.Group();
const hull = new THREE.Mesh(
  new THREE.BoxGeometry(2.8, 0.9, 4.2),
  new THREE.MeshStandardMaterial({ color: 0xdce4e8, roughness: 0.6 }),
);
hull.position.y = 0.35;
boat.add(hull);

const mapSheet = new THREE.Mesh(
  new THREE.PlaneGeometry(0.9, 0.65),
  new THREE.MeshBasicMaterial({ color: 0xe6d5b8, side: THREE.DoubleSide }),
);
mapSheet.rotation.x = -Math.PI * 0.35;
mapSheet.position.set(0, 1.35, -0.55);
mapSheet.visible = false;
boat.add(mapSheet);

scene.add(boat);

const cliffs = new THREE.Group();
const cliffMat = new THREE.MeshStandardMaterial({ color: 0x3f545e, roughness: 0.95 });
const cliffAngles = [0.4, 1.3, 2.2, 3.1, 4.0, 4.9, 5.7];
cliffAngles.forEach((angle, idx) => {
  const radius = 145 + (idx % 3) * 26;
  const height = 22 + (idx % 4) * 11;
  const width = 28 + (idx % 2) * 18;
  const rock = new THREE.Mesh(new THREE.ConeGeometry(width, height, 6), cliffMat);
  rock.position.set(Math.cos(angle) * radius, height * 0.35 - 2, Math.sin(angle) * radius);
  rock.rotation.y = angle * 1.7;
  cliffs.add(rock);
});
scene.add(cliffs);

// Minimal Web Audio engine hum (unlocked on first gesture)
let audioCtx: AudioContext | null = null;
let engineOsc: OscillatorNode | null = null;
let engineGain: GainNode | null = null;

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
}

const keys = new Set<string>();
let mapToggleCount = 0;

window.addEventListener('pointerdown', unlockAudio, { once: false });
window.addEventListener('keydown', (event) => {
  unlockAudio();
  const code = event.code;
  if (code === 'KeyM' && !event.repeat) {
    mapToggleCount += 1;
  }
  keys.add(code);
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
});

function clearHeldInputs(): void {
  keys.clear();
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

function renderHud(state: BoatState): void {
  const modeLabel = state.mapMode ? 'Map (1st-person)' : 'Deck (3rd-person)';
  hud!.textContent = `${modeLabel} | WASD/Arrows: move & steer | Q/E: deck | M: map`;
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
  mapToggleCount = 0;

  water.position.set(boatState.x, 0, boatState.z);

  const elapsed = now * 0.001;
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
  water.position.set(boatState.x, 0, boatState.z);

  mapSheet.visible = boatState.mapMode;

  if (engineOsc && engineGain) {
    engineOsc.frequency.setTargetAtTime(52 + Math.abs(boatState.speed) * 4, audioCtx!.currentTime, 0.08);
  }

  if (boatState.mapMode) {
    camPos.set(boatState.deckX * 0.2, 1.85, 0.25).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      boatState.heading,
    ).add(boat.position);
    camLook.set(0, 1.2, -1.2).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      boatState.heading,
    ).add(boat.position);
  } else {
    camPos.set(boatState.deckX * 0.5, 3.6, 7.5).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      boatState.heading,
    ).add(boat.position);
    camLook.set(0, 1.1, -4).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      boatState.heading,
    ).add(boat.position);
  }

  camera.position.lerp(camPos, 1 - Math.exp(-8 * dt));
  camera.lookAt(camLook);

  renderHud(boatState);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);