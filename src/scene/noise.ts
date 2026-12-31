import * as THREE from 'three';

/** Small seeded random generator, so the texture is the same on every visit. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toByte(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 255);
}

/**
 * Pixels for a square texture that repeats without a seam.
 * Red and green: slope of small ripples along x and z (0.5 is flat).
 * Blue: soft cloudy noise. Alpha: always full.
 */
export function buildNoisePixels(size: number, seed = 7): Uint8Array {
  const random = createRandom(seed);

  // Whole numbers of waves across the texture are what make it repeat
  const ripples = Array.from({ length: 36 }, () => {
    const angle = random() * Math.PI * 2;
    const count = 3 + random() * 17;
    const u = Math.round(Math.cos(angle) * count);
    const v = Math.round(Math.sin(angle) * count);
    return { u, v, phase: random() * Math.PI * 2, strength: 1 / Math.sqrt(Math.hypot(u, v) || 1) };
  });

  const octaves = [4, 8, 16, 32].map((cells, i) => ({
    cells,
    weight: 0.5 ** (i + 1),
    values: Array.from({ length: cells * cells }, random),
  }));
  const totalWeight = octaves.reduce((sum, o) => sum + o.weight, 0);
  const smooth = (t: number): number => t * t * (3 - 2 * t);

  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let slopeX = 0;
      let slopeZ = 0;
      for (const r of ripples) {
        const length = Math.hypot(r.u, r.v) || 1;
        const wave = Math.cos(((r.u * x + r.v * y) / size) * Math.PI * 2 + r.phase) * r.strength;
        slopeX += (wave * r.u) / length;
        slopeZ += (wave * r.v) / length;
      }

      let cloud = 0;
      for (const { cells, weight, values } of octaves) {
        const gx = (x / size) * cells;
        const gy = (y / size) * cells;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const x1 = (x0 + 1) % cells;
        const y1 = (y0 + 1) % cells;
        const fx = smooth(gx - x0);
        const fy = smooth(gy - y0);
        const top = values[y0 * cells + x0] * (1 - fx) + values[y0 * cells + x1] * fx;
        const bottom = values[y1 * cells + x0] * (1 - fx) + values[y1 * cells + x1] * fx;
        cloud += (top * (1 - fy) + bottom * fy) * weight;
      }

      const i = (y * size + x) * 4;
      pixels[i] = toByte(0.5 + slopeX * 0.16);
      pixels[i + 1] = toByte(0.5 + slopeZ * 0.16);
      pixels[i + 2] = toByte(cloud / totalWeight);
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}

/** Shared by the water ripples, the shallows and the clouds. */
export function createNoiseTexture(size = 256): THREE.DataTexture {
  const texture = new THREE.DataTexture(buildNoisePixels(size), size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
