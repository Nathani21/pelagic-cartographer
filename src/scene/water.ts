import * as THREE from 'three';
import { WAVES } from '../sim/boatSim';
import { HAZE_DENSITY } from './light';
import { SKY_GLSL, skyUniforms } from './sky';
import { buildSwellGlsl } from './waveShader';

export interface Water {
  object: THREE.Object3D;
  /** Keeps the sheet under the boat and moves its waves. */
  update(boatX: number, boatZ: number, elapsed: number): void;
}

const REACH = 500;
const SEGMENTS = 96;

/** A flat sheet with small squares near the middle and large ones far away. */
function createSheet(): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(2, 2, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const spread = (u: number): number => Math.sign(u) * Math.abs(u) ** 2.4 * REACH;
  for (let i = 0; i < position.count; i += 1) {
    position.setXYZ(i, spread(position.getX(i)), 0, spread(position.getZ(i)));
  }
  return geometry;
}

export function createWater(noise: THREE.Texture): Water {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...skyUniforms(noise),
      uTime: { value: 0 },
      uHazeDensity: { value: HAZE_DENSITY },
    },
    vertexShader: /* glsl */ `
      ${buildSwellGlsl(WAVES)}
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        // Far squares are too large to follow the swell, so it flattens out there
        float near = 1.0 - smoothstep(60.0, 160.0, length(position.xz));
        world.y += swell(world.xz, uTime).z * near;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      ${buildSwellGlsl(WAVES)}
      uniform float uTime;
      uniform float uHazeDensity;
      varying vec3 vWorld;

      vec2 ripple(vec2 uv) {
        return texture2D(uNoise, uv).rg - 0.5;
      }

      void main() {
        vec2 p = vWorld.xz;
        vec3 toCamera = cameraPosition - vWorld;
        float distance = length(toCamera);
        vec3 view = toCamera / distance;

        // Layers of different sizes, drifting apart, keep the ripples from repeating visibly
        vec2 slope = swell(p, uTime).xy;
        slope += ripple(p * 0.027 + vec2(0.012, 0.008) * uTime) * 0.2;
        slope += ripple(p.yx * 0.091 + vec2(-0.021, 0.024) * uTime) * 0.26;
        slope += ripple(p * 0.29 + vec2(0.05, -0.04) * uTime) * 0.3;
        vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

        // Colour of the water itself: deep green with paler shallows, brighter through wave faces
        float shallow = smoothstep(0.52, 0.8, texture2D(uNoise, p * 0.0042 + 0.13).b);
        vec3 deep = vec3(0.006, 0.036, 0.018);
        vec3 pale = vec3(0.022, 0.078, 0.036);
        vec3 body = mix(deep, pale, shallow);
        body *= 0.75 + 0.9 * clamp(dot(normal.xz, -view.xz) + 0.35, 0.0, 1.0);

        // Reflection of the sky, stronger at a low angle
        vec3 bounced = reflect(-view, normal);
        bounced.y = abs(bounced.y);
        float facing = max(dot(normal, view), 0.0);
        float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        vec3 mirrored = skyBase(bounced) * vec3(0.8, 0.92, 0.82);
        vec3 colour = mix(body, mirrored, fresnel * 0.8);

        // Sun glitter: only the facets that point just right flash
        float glint = max(dot(bounced, uSun), 0.0);
        colour += vec3(1.0, 0.92, 0.76) * (pow(glint, 600.0) * 14.0 + pow(glint, 60.0) * 0.1);

        // Fade into the sky behind, so there is no hard line at the horizon
        vec3 horizon = skyBase(normalize(vec3(-view.x, 0.0, -view.z)));
        float haze = 1.0 - exp(-pow(distance * uHazeDensity, 2.0));
        gl_FragColor = vec4(mix(colour, horizon, haze), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const water = new THREE.Mesh(createSheet(), material);
  water.frustumCulled = false;

  return {
    object: water,
    update(boatX, boatZ, elapsed) {
      water.position.set(boatX, 0, boatZ);
      material.uniforms.uTime.value = elapsed;
    },
  };
}
