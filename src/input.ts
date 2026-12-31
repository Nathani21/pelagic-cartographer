import type { BoatInput } from './sim/boatSim';

export interface InputFrame {
  boat: BoatInput;
  resisting: boolean;
}

export interface Input {
  /** What is held right now. Reading it also uses up any press of the map key. */
  read(): InputFrame;
}

/** Listens to the keyboard. onGesture runs on every key press and tap. */
export function createInput(onGesture: () => void): Input {
  const keys = new Set<string>();
  let mapToggleCount = 0;
  let resisting = false;

  window.addEventListener('pointerdown', onGesture);
  window.addEventListener('keydown', (event) => {
    onGesture();
    if (event.target instanceof HTMLSelectElement) {
      return; // the menu needs its own keys
    }
    const code = event.code;
    if (code === 'Space') {
      event.preventDefault();
      resisting = true;
    }
    if (code === 'KeyM' && !event.repeat) {
      mapToggleCount += 1;
    }
    keys.add(code);
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') {
      resisting = false;
    }
    keys.delete(event.code);
  });

  function clearHeldInputs(): void {
    keys.clear();
    resisting = false;
  }

  window.addEventListener('blur', clearHeldInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearHeldInputs();
    }
  });

  const held = (...codes: string[]): number => (codes.some((code) => keys.has(code)) ? 1 : 0);

  return {
    read() {
      const toggleMap = mapToggleCount % 2 === 1;
      mapToggleCount = 0;
      return {
        boat: {
          throttle: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
          steer: held('KeyA', 'ArrowLeft') - held('KeyD', 'ArrowRight'),
          deckMoveX: held('KeyE') - held('KeyQ'),
          deckMoveZ: 0,
          toggleMap,
        },
        resisting,
      };
    },
  };
}
