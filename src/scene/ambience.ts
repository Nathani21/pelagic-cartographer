import * as THREE from 'three';

export interface Mist {
  object: THREE.Object3D;
  update(boatX: number, boatZ: number, cameraPosition: THREE.Vector3, elapsed: number): void;
}

/** Soft mist puffs that circle the boat and always face the camera. */
export function createMist(): Mist {
  const object = new THREE.Group();

  // A square canvas lets the radial gradient fade cleanly to zero at the edges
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
    object.add(mesh);
    return { mesh, angle, dist, phase: idx * 0.7 };
  });

  return {
    object,
    update(boatX, boatZ, cameraPosition, elapsed) {
      for (const mb of mistBanks) {
        const a = mb.angle + elapsed * 0.008;
        mb.mesh.position.x = boatX + Math.cos(a) * mb.dist;
        mb.mesh.position.z = boatZ + Math.sin(a) * mb.dist;
        mb.mesh.lookAt(cameraPosition.x, mb.mesh.position.y, cameraPosition.z);
      }
    },
  };
}

export interface Gulls {
  object: THREE.Object3D;
  update(boatX: number, boatZ: number, elapsed: number): void;
}

/** Gulls circling and flapping above the boat. */
export function createGulls(): Gulls {
  const object = new THREE.Group();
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
    object.add(g);
    return { group: g, left, right, radius, height, speed: 0.12 + (idx % 3) * 0.04, phase: idx * 1.1 };
  });

  return {
    object,
    update(boatX, boatZ, elapsed) {
      for (const g of gulls) {
        const a = elapsed * g.speed + g.phase;
        g.group.position.set(
          boatX + Math.cos(a) * g.radius,
          g.height + Math.sin(elapsed * 1.5 + g.phase) * 1.2,
          boatZ + Math.sin(a) * g.radius,
        );
        g.group.rotation.y = -a;
        const flap = Math.sin(elapsed * 6.5 + g.phase) * 0.35;
        g.left.rotation.z = flap;
        g.right.rotation.z = -flap;
      }
    },
  };
}
