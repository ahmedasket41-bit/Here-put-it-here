// Game state manager: MENU → LOADING → PLAYING ⇄ PAUSED / MAP, plus ERROR.
// Guards against invalid transitions and duplicate overlays.

export const GameState = {
  MENU: 'menu',
  LOADING: 'loading',
  PLAYING: 'playing',
  PAUSED: 'paused',
  MAP: 'map',
  ERROR: 'error',
};

const VALID = {
  [GameState.MENU]: [GameState.LOADING],
  [GameState.LOADING]: [GameState.PLAYING, GameState.ERROR],
  [GameState.PLAYING]: [GameState.PAUSED, GameState.MAP, GameState.MENU],
  [GameState.PAUSED]: [GameState.PLAYING, GameState.MENU],
  [GameState.MAP]: [GameState.PLAYING],
  [GameState.ERROR]: [],
};

export class StateManager {
  constructor() {
    this.state = GameState.MENU;
    this.listeners = new Set();
  }

  is(...states) { return states.includes(this.state); }

  onChange(fn) { this.listeners.add(fn); }

  set(next) {
    if (next === this.state) return false;
    if (!VALID[this.state]?.includes(next)) {
      console.warn(`[AHMED-6] invalid state transition ${this.state} → ${next}`);
      return false;
    }
    const prev = this.state;
    this.state = next;
    document.body.dataset.state = next;
    this.listeners.forEach((fn) => fn(next, prev));
    return true;
  }

  forceError() {
    this.state = GameState.ERROR;
    document.body.dataset.state = 'error';
    this.listeners.forEach((fn) => fn(GameState.ERROR, 'unknown'));
  }
}
