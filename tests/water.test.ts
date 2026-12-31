import { describe, expect, it } from 'vitest';
import { buildNoisePixels } from '../src/scene/noise';
import { buildSwellGlsl } from '../src/scene/waveShader';
import { computeWaveSample, WAVES } from '../src/sim/boatSim';

describe('swell', () => {
  it('keeps the height and tilt the boat had before the waves became a list', () => {
    const [x, z, t] = [12, -7, 3.5];
    const a = x * 0.14 + z * 0.09 + t * 1.35;
    const b = x * -0.07 + z * 0.19 + t * 0.95;
    const slopeX = Math.cos(a) * 0.14 * 0.18 + Math.sin(b) * 0.07 * 0.11;
    const slopeZ = Math.cos(a) * 0.09 * 0.18 - Math.sin(b) * 0.19 * 0.11;

    const sample = computeWaveSample(x, z, t);
    expect(sample.height).toBeCloseTo(Math.sin(a) * 0.18 + Math.cos(b) * 0.11, 10);
    expect(sample.roll).toBeCloseTo(Math.atan(slopeX) * 1.4, 10);
    expect(sample.pitch).toBeCloseTo(-Math.atan(slopeZ) * 1.4, 10);
  });

  it('writes every wave into the shader', () => {
    const glsl = buildSwellGlsl(WAVES);
    for (const wave of WAVES) {
      expect(glsl).toContain(`vec2(${wave.kx}, ${wave.kz})`);
      expect(glsl).toContain(`* (${wave.amplitude})`);
    }
  });

  it('gives whole numbers a decimal point, because GLSL rejects them otherwise', () => {
    const glsl = buildSwellGlsl([{ kx: 1, kz: 0, speed: 2, offset: 0, amplitude: 3 }]);
    expect(glsl).toContain('vec2(1.0, 0.0)');
    expect(glsl).toContain('time * (2.0)');
  });
});

describe('noise texture', () => {
  const size = 64;
  const pixels = buildNoisePixels(size);
  const at = (x: number, y: number, channel: number): number => pixels[(y * size + x) * 4 + channel];

  it('is the same every time', () => {
    expect(buildNoisePixels(size)).toEqual(pixels);
  });

  it('has ripples that are flat on average, so the water does not lean', () => {
    for (const channel of [0, 1]) {
      let sum = 0;
      for (let i = channel; i < pixels.length; i += 4) sum += pixels[i];
      expect(Math.abs(sum / (size * size) - 127.5)).toBeLessThan(2);
    }
  });

  it('repeats without a seam', () => {
    const largestStep = (channel: number, seam: boolean): number => {
      let largest = 0;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size - 1; x += 1) {
          if (!seam) largest = Math.max(largest, Math.abs(at(x + 1, y, channel) - at(x, y, channel)));
        }
        if (seam) largest = Math.max(largest, Math.abs(at(0, y, channel) - at(size - 1, y, channel)));
      }
      return largest;
    };
    for (const channel of [0, 1, 2]) {
      expect(largestStep(channel, true)).toBeLessThanOrEqual(largestStep(channel, false));
    }
  });
});
