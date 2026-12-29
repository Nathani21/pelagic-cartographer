export interface CircleObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface CollisionResolution {
  x: number;
  z: number;
  collided: boolean;
  hitIds: string[];
}

export function resolveCircleCollisions(
  x: number,
  z: number,
  boatRadius: number,
  obstacles: readonly CircleObstacle[],
): CollisionResolution {
  let resolvedX = x;
  let resolvedZ = z;
  const hitIds: string[] = [];

  for (const obs of obstacles) {
    const minDist = boatRadius + obs.radius;
    const dx = resolvedX - obs.x;
    const dz = resolvedZ - obs.z;
    const distSq = dx * dx + dz * dz;

    if (distSq >= minDist * minDist) {
      continue;
    }

    hitIds.push(obs.id);
    const dist = Math.sqrt(distSq);
    if (dist > 1e-6) {
      const push = minDist / dist;
      resolvedX = obs.x + dx * push;
      resolvedZ = obs.z + dz * push;
    } else {
      resolvedX = obs.x + minDist;
    }
  }

  return {
    x: resolvedX,
    z: resolvedZ,
    collided: hitIds.length > 0,
    hitIds,
  };
}