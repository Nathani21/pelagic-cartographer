import * as THREE from 'three';
import { HAZE_COLOUR, SUN_DIRECTION } from './light';

/**
 * GLSL shared by the sky and the water, so reflections and the horizon always match.
 * `skyBase` is the clear sky; `addClouds` lays soft clouds over it.
 */
export const SKY_GLSL = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uHaze;
  uniform sampler2D uNoise;

  vec3 skyBase(vec3 dir) {
    float up = max(dir.y, 0.0);
    vec3 zenith = vec3(0.075, 0.23, 0.46);
    vec3 middle = vec3(0.24, 0.46, 0.66);
    vec3 colour = mix(middle, zenith, smoothstep(0.12, 0.75, up));
    colour = mix(uHaze, colour, smoothstep(0.0, 0.22, up));

    float towardsSun = max(dot(dir, uSun), 0.0);
    colour += vec3(1.0, 0.86, 0.66) * (0.3 * pow(towardsSun, 9.0) + 0.9 * pow(towardsSun, 80.0));
    return colour;
  }

  vec3 addClouds(vec3 colour, vec3 dir, float time) {
    vec2 uv = dir.xz / (max(dir.y, 0.0) + 0.22) * 0.13 + time * 0.0006;
    float shape = texture2D(uNoise, uv).b * 0.65 + texture2D(uNoise, uv * 2.7 + 0.4).b * 0.35;
    float cover = smoothstep(0.54, 0.74, shape) * smoothstep(0.03, 0.2, dir.y);
    float towardsSun = max(dot(dir, uSun), 0.0);
    vec3 cloud = vec3(0.78, 0.79, 0.82) + vec3(0.7, 0.55, 0.4) * pow(towardsSun, 5.0);
    return mix(colour, cloud, cover * 0.75);
  }
`;

export function skyUniforms(noise: THREE.Texture) {
  return {
    uSun: { value: SUN_DIRECTION },
    uHaze: { value: HAZE_COLOUR },
    uNoise: { value: noise },
  };
}

export interface Sky {
  object: THREE.Object3D;
  update(cameraPosition: THREE.Vector3, elapsed: number): void;
}

/** A dome around the camera, always drawn behind everything else. */
export function createSky(noise: THREE.Texture): Sky {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...skyUniforms(noise), uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w; // as far away as possible
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      uniform float uTime;
      varying vec3 vDirection;
      void main() {
        vec3 dir = normalize(vDirection);
        vec3 colour = addClouds(skyBase(dir), dir, uTime);
        colour += vec3(1.0, 0.93, 0.8) * 14.0 * smoothstep(0.9993, 0.9998, dot(dir, uSun));
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material);
  dome.frustumCulled = false;

  return {
    object: dome,
    update(cameraPosition, elapsed) {
      dome.position.copy(cameraPosition);
      material.uniforms.uTime.value = elapsed;
    },
  };
}
