import { describe, expect, it } from 'vitest';
import { createInitialBoatState } from '../src/sim/boatSim';
import { buildHudText, describeNextLandmark } from '../src/sim/hudText';
import { createInitialLandmarks, type Landmark } from '../src/sim/mapChart';

function landmarkAt(name: string, x: number, z: number, charted = false): Landmark {
  return { ...createInitialLandmarks()[0], id: name, name, x, z, charted };
}

// Heading 0 looks towards -z, and a positive heading turns left
const boat = { x: 0, z: 0, heading: 0 };

describe('describeNextLandmark', () => {
  it('says ahead, left or right of the bow', () => {
    expect(describeNextLandmark([landmarkAt('Rock', 0, -50)], boat)).toBe('Rock ahead');
    expect(describeNextLandmark([landmarkAt('Rock', -50, 0)], boat)).toBe('Rock 90°L');
    expect(describeNextLandmark([landmarkAt('Rock', 50, 0)], boat)).toBe('Rock 90°R');
  });

  it('follows the boat as it turns', () => {
    const left = { ...boat, heading: Math.PI / 2 };
    expect(describeNextLandmark([landmarkAt('Rock', -50, 0)], left)).toBe('Rock ahead');
  });

  it('picks the nearest landmark that is not charted yet', () => {
    const landmarks = [
      landmarkAt('Done', 0, -10, true),
      landmarkAt('Far', 0, -90),
      landmarkAt('Near', 0, -40),
    ];
    expect(describeNextLandmark(landmarks, boat)).toBe('Near ahead');
  });

  it('says when everything is charted', () => {
    expect(describeNextLandmark([landmarkAt('Done', 0, -10, true)], boat)).toBe('All charted');
  });
});

describe('buildHudText', () => {
  const info = {
    boat: createInitialBoatState(),
    landmarks: [landmarkAt('Rock', 0, -50), landmarkAt('Done', 0, -10, true)],
    sirenActive: false,
    resistance: 1,
    banner: '',
  };

  it('shows the view, progress, next landmark and keys', () => {
    expect(buildHudText(info)).toBe(
      'Deck (3rd-person) | 1/2 charted | Next: Rock ahead | WASD/Arrows: move & steer | Q/E: deck | M: map',
    );
  });

  it('adds the siren and the banner only when they apply', () => {
    const text = buildHudText({ ...info, sirenActive: true, resistance: 0.456, banner: 'Charted: Done' });
    expect(text).toContain(' | Siren: 46% (Space) | Charted: Done | ');
  });
});
