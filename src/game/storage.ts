import type { PlayerSave } from './types';

const SAVE_KEY = 'arrow_escape_maze_v2';

export function createDefaultSave(): PlayerSave {
  return {
    currentLevel: 1,
    highestUnlockedLevel: 1,
    coins: 60,
    hints: 3,
    completedLevels: {},
    unlockedThemes: ['classic', 'sky', 'slate', 'midnight'],
    settings: {
      soundEnabled: true,
      hapticsEnabled: true,
      showGridDots: true,
      themeId: 'classic',
      boldStrokes: false,
    },
    totalArrowsEscaped: 0,
  };
}

export function loadPlayerSave(): PlayerSave {
  const defaults = createDefaultSave();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PlayerSave>;
    return {
      ...defaults,
      ...parsed,
      completedLevels: parsed.completedLevels ?? {},
      unlockedThemes: defaults.unlockedThemes,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function persistPlayerSave(save: PlayerSave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage limits
  }
}

export function clearPlayerSave(): PlayerSave {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore
    }
  }
  return createDefaultSave();
}
