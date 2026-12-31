import type { Wave } from '../sim/boatSim';

/** GLSL needs a decimal point: 1 must be written 1.0. */
function glslFloat(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/**
 * Writes the swell as GLSL. `swell(p, time)` returns the slope along x and z, then the height,
 * the same as `computeWaveSample` in the game rules.
 */
export function buildSwellGlsl(waves: readonly Wave[]): string {
  const lines = waves.map((wave) => {
    const [kx, kz, speed, offset, amplitude] = [
      wave.kx,
      wave.kz,
      wave.speed,
      wave.offset,
      wave.amplitude,
    ].map(glslFloat);
    return `
    phase = p.x * (${kx}) + p.y * (${kz}) + time * (${speed}) + (${offset});
    result += vec3(cos(phase) * vec2(${kx}, ${kz}), sin(phase)) * (${amplitude});`;
  });
  return `
  vec3 swell(vec2 p, float time) {
    vec3 result = vec3(0.0);
    float phase;${lines.join('')}
    return result;
  }`;
}
