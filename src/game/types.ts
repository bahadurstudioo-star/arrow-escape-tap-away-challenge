export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type Difficulty = 'Normal' | 'Medium' | 'Hard' | 'Expert';

export type BoardThemeId = 'classic' | 'sky' | 'slate' | 'midnight';

export interface GridPoint {
  r: number;
  c: number;
}

/**
 * A winding multi-cell path arrow ("snake arrow").
 * `path` is ordered from TAIL -> ... -> NECK -> HEAD.
 * The head points along `direction` (matching neck -> head vector).
 */
export interface MazeArrow {
  id: string;
  /** Ordered cells from tail (index 0) to head (last index). Length >= 2. */
  path: GridPoint[];
  direction: Direction;
  /** 0 = deep midnight navy, 1 = vibrant sky/azure blue */
  tone: 0 | 1;
}

export interface MazeLevel {
  levelNumber: number;
  difficulty: Difficulty;
  rows: number;
  cols: number;
  arrows: MazeArrow[];
  coinReward: number;
}

export interface LevelRecord {
  stars: number;
  bestMoves: number;
  completedAt: string;
}

export interface GameSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showGridDots: boolean;
  themeId: BoardThemeId;
  boldStrokes: boolean;
}

export interface PlayerSave {
  currentLevel: number;
  highestUnlockedLevel: number;
  coins: number;
  hints: number;
  completedLevels: Record<number, LevelRecord>;
  unlockedThemes: BoardThemeId[];
  settings: GameSettings;
  totalArrowsEscaped: number;
}

export interface BoardThemeSpec {
  id: BoardThemeId;
  name: string;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  arrowNavy: string;
  arrowBlue: string;
  arrowHighlight: string;
  arrowBlocked: string;
  gridDot: string;
  accent: string;
  accentText: string;
}
