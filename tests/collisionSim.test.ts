import { describe, expect, it } from 'vitest';
import { resolveCircleCollisions, type CircleObstacle } from '../src/sim/collisionSim';

describe('collisionSim', () => {
  const obstacles: CircleObstacle[] = [
    { id: 'cliff-1', x: 100, z: 0, radius: 20 },
    { id: 'statue-1', x: 0, z: -60, radius: 6 },
  ];

  it('leaves position untouched outside obstacle radii', () => {
    const res = resolveCircleCollisions(0, 0, 2.2, obstacles);
    expect(res.collided).toBe(false);
    expect(res.hitIds).toEqual([]);
    expect(res.x).toBe(0);
    expect(res.z).toBe(0);
  });

  it('pushes boat outside overlapping cliff or landmark radius', () => {
    const res = resolveCircleCollisions(84, 0, 2.2, obstacles);
    expect(res.collided).toBe(true);
    expect(res.hitIds).toContain('cliff-1');
    const dist = Math.hypot(res.x - 100, res.z);
    expect(dist).toBeCloseTo(22.2, 5);
  });

  it('handles exact center overlap deterministically', () => {
    const res = resolveCircleCollisions(0, -60, 2.2, obstacles);
    expect(res.collided).toBe(true);
    expect(res.x).toBeCloseTo(8.2, 5);
    expect(res.z).toBeCloseTo(-60, 5);
  });
});