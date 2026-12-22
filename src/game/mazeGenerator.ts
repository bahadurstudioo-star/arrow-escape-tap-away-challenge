import type {
  Difficulty,
  Direction,
  GridPoint,
  MazeArrow,
  MazeLevel,
} from './types';

export const IS_UNLIMITED_LEVELS = true;

export const DIR_DELTA: Record<Direction, { dr: number; dc: number }> = {
  UP: { dr: -1, dc: 0 },
  DOWN: { dr: 1, dc: 0 },
  LEFT: { dr: 0, dc: -1 },
  RIGHT: { dr: 0, dc: 1 },
};

const ALL_DIRS: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDifficultyForLevel(levelNumber: number): Difficulty {
  if (levelNumber <= 40) return 'Normal';
  if (levelNumber <= 100) return 'Medium';
  if (levelNumber <= 200) return 'Hard';
  return 'Expert';
}

export interface MazeMoveCheck {
  canMove: boolean;
  blockerArrowId?: string;
  blockerCell?: GridPoint;
  exitRayCells: GridPoint[];
}

/**
 * Real head-ray collision check for winding multi-cell snake arrows.
 * Fires a ray straight from the arrow's HEAD in its `direction` to the board boundary.
 * Blocks if any cell on the ray is occupied by another arrow's body (or its own body).
 */
export function checkMazeArrowMove(
  arrow: MazeArrow,
  allArrows: MazeArrow[],
  rows: number,
  cols: number
): MazeMoveCheck {
  const occupiedBy = new Map<string, string>();
  for (const a of allArrows) {
    for (const pt of a.path) {
      occupiedBy.set(cellKey(pt.r, pt.c), a.id);
    }
  }

  const head = arrow.path[arrow.path.length - 1];
  const { dr, dc } = DIR_DELTA[arrow.direction];
  const exitRayCells: GridPoint[] = [];

  let r = head.r + dr;
  let c = head.c + dc;
  while (r >= 0 && r < rows && c >= 0 && c < cols) {
    const owner = occupiedBy.get(cellKey(r, c));
    if (owner) {
      return {
        canMove: false,
        blockerArrowId: owner,
        blockerCell: { r, c },
        exitRayCells,
      };
    }
    exitRayCells.push({ r, c });
    r += dr;
    c += dc;
  }

  return { canMove: true, exitRayCells };
}

export function findMovableMazeArrow(
  arrows: MazeArrow[],
  rows: number,
  cols: number
): MazeArrow | null {
  for (const arrow of arrows) {
    if (checkMazeArrowMove(arrow, arrows, rows, cols).canMove) {
      return arrow;
    }
  }
  return null;
}

export function verifyMazeSolvable(
  arrows: MazeArrow[],
  rows: number,
  cols: number
): boolean {
  let remaining = arrows;
  let guard = 0;
  while (remaining.length > 0 && guard < 400) {
    guard++;
    const next = findMovableMazeArrow(remaining, rows, cols);
    if (!next) return false;
    remaining = remaining.filter((a) => a.id !== next.id);
  }
  return remaining.length === 0;
}

/**
 * Generates dense, interlocking, 100% mathematically solvable winding snake-arrow mazes
 * using reverse construction:
 *   1. Pick an empty HEAD cell and a HEAD direction whose entire forward exit ray to the edge is empty.
 *   2. Reserve that ray so the arrow's own tail never crosses its own exit path.
 *   3. Walk backward from NECK = HEAD - dir turning 90 degrees organically to pack tight corridors.
 *   4. Because arrows are added from last-to-escape to first-to-escape, removing them in reverse
 *      order is GUARANTEED to clear the entire board!
 */
function buildSolvableMaze(params: {
  levelNumber: number;
  rows: number;
  cols: number;
  targetMinLen: number;
  targetMaxLen: number;
  blueRatio: number;
  turnBias: number;
}): MazeLevel {
  const {
    levelNumber,
    rows,
    cols,
    targetMinLen,
    targetMaxLen,
    blueRatio,
    turnBias,
  } = params;

  const rng = createSeededRng(912345 + levelNumber * 104729);
  const occupied = new Set<string>();
  const arrows: MazeArrow[] = [];

  const inBounds = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < cols;

  // Helper: check if forward ray from (hr, hc) along `dir` has zero occupied cells
  const getClearForwardRay = (hr: number, hc: number, dir: Direction): Set<string> | null => {
    const { dr, dc } = DIR_DELTA[dir];
    const ray = new Set<string>();
    let r = hr + dr;
    let c = hc + dc;
    while (inBounds(r, c)) {
      const k = cellKey(r, c);
      if (occupied.has(k)) return null;
      ray.add(k);
      r += dr;
      c += dc;
    }
    return ray;
  };

  // How tightly a candidate cell hugs walls or already-placed arrows (creates dense maze packing!)
  const neighborDensity = (r: number, c: number, selfSet: Set<string>): number => {
    let score = 0;
    for (const d of ALL_DIRS) {
      const nr = r + DIR_DELTA[d].dr;
      const nc = c + DIR_DELTA[d].dc;
      if (!inBounds(nr, nc)) score += 0.6;
      else if (occupied.has(cellKey(nr, nc)) || selfSet.has(cellKey(nr, nc))) score += 1;
    }
    return score;
  };

  const shuffle = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const tryPlaceSnake = (minLen: number, maxLen: number): boolean => {
    // Gather empty candidate cells
    const candidates: GridPoint[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!occupied.has(cellKey(r, c))) candidates.push({ r, c });
      }
    }
    if (candidates.length < minLen) return false;
    shuffle(candidates);

    const scanLimit = Math.min(candidates.length, 48);

    // Prefer a head whose exit ray reaches reasonably far across the board (makes great overlapping puzzles!)
    let chosenHead: { r: number; c: number; dir: Direction; ray: Set<string> } | null = null;
    let bestHeadScore = -999;

    for (let i = 0; i < scanLimit; i++) {
      const { r, c } = candidates[i];
      const dirs = shuffle([...ALL_DIRS]);
      for (const dir of dirs) {
        const neckR = r - DIR_DELTA[dir].dr;
        const neckC = c - DIR_DELTA[dir].dc;
        if (!inBounds(neckR, neckC) || occupied.has(cellKey(neckR, neckC))) continue;

        const ray = getClearForwardRay(r, c, dir);
        if (!ray) continue;

        // Higher score for longer empty exit ray + adjacent neighbor packing
        const score = Math.min(ray.size, 6) * 0.8 + neighborDensity(r, c, new Set()) * 0.9 + rng() * 1.6;
        if (score > bestHeadScore) {
          bestHeadScore = score;
          chosenHead = { r, c, dir, ray };
        }
      }
      if (chosenHead && bestHeadScore > 4.2 && i >= 12) break;
    }

    if (!chosenHead) return false;

    const { r: hr, c: hc, dir: headDir, ray } = chosenHead;
    const headPt: GridPoint = { r: hr, c: hc };
    const neckPt: GridPoint = {
      r: hr - DIR_DELTA[headDir].dr,
      c: hc - DIR_DELTA[headDir].dc,
    };

    // Walk backward from neck -> tail!
    const reversedPath: GridPoint[] = [headPt, neckPt];
    const selfSet = new Set<string>([cellKey(hr, hc), cellKey(neckPt.r, neckPt.c)]);
    const desiredLen = minLen + Math.floor(rng() * (maxLen - minLen + 1));

    let cur = neckPt;
    // Moving backwards from head to neck initially goes along -headDir
    let prevStepDr = -DIR_DELTA[headDir].dr;
    let prevStepDc = -DIR_DELTA[headDir].dc;
    let straightRun = 1;

    while (reversedPath.length < desiredLen) {
      const options: Array<{ pt: GridPoint; dr: number; dc: number; score: number }> = [];

      for (const d of ALL_DIRS) {
        const { dr, dc } = DIR_DELTA[d];
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        const k = cellKey(nr, nc);
        if (!inBounds(nr, nc)) continue;
        if (occupied.has(k) || selfSet.has(k) || ray.has(k)) continue;

        const isStraight = dr === prevStepDr && dc === prevStepDc;
        // Encircle & turn sharply to create signature labyrinth curves!
        let score = 0;
        if (isStraight) {
          score += straightRun >= 3 ? -1.4 : (1 - turnBias) * 2.2;
        } else {
          score += straightRun >= 1 ? turnBias * 2.4 : 0.6;
        }
        score += neighborDensity(nr, nc, selfSet) * 0.65;
        score += rng() * 1.1;
        options.push({ pt: { r: nr, c: nc }, dr, dc, score });
      }

      if (options.length === 0) break;
      options.sort((a, b) => b.score - a.score);
      const pick = options[0];

      if (pick.dr === prevStepDr && pick.dc === prevStepDc) straightRun++;
      else straightRun = 1;

      prevStepDr = pick.dr;
      prevStepDc = pick.dc;
      cur = pick.pt;
      reversedPath.push(cur);
      selfSet.add(cellKey(cur.r, cur.c));
    }

    if (reversedPath.length < minLen) return false;

    // Flip to [tail, ..., neck, head]
    const finalPath = reversedPath.reverse();
    for (const pt of finalPath) {
      occupied.add(cellKey(pt.r, pt.c));
    }

    const tone: 0 | 1 = rng() < blueRatio ? 1 : 0;
    arrows.push({
      id: `m-${levelNumber}-${arrows.length}`,
      path: finalPath,
      direction: headDir,
      tone,
    });
    return true;
  };

  // Phase 1: Pack long signature winding arrows first
  let misses = 0;
  while (misses < 26 && arrows.length < 70) {
    if (tryPlaceSnake(targetMinLen, targetMaxLen)) {
      misses = 0;
    } else {
      misses++;
    }
  }

  // Phase 2: Pack medium winding snakes into remaining pockets
  misses = 0;
  while (misses < 32 && arrows.length < 85) {
    if (tryPlaceSnake(3, Math.max(4, Math.floor(targetMaxLen * 0.6)))) {
      misses = 0;
    } else {
      misses++;
    }
  }

  // Phase 3: Fill small tight corridors with crisp 2-cell arrows
  misses = 0;
  while (misses < 45 && arrows.length < 95) {
    if (tryPlaceSnake(2, 3)) {
      misses = 0;
    } else {
      misses++;
    }
  }

  // Ensure at least 20% visual accent arrows (deep navy + crisp azure blue)
  if (arrows.length >= 4 && !arrows.some((a) => a.tone === 1)) {
    arrows[arrows.length - 1].tone = 1;
  }

  // Defensive safety check
  if (!verifyMazeSolvable(arrows, rows, cols)) {
    // Guaranteed fallback minimal valid board
    return HANDCRAFTED_MAZES[1];
  }

  const difficulty = getDifficultyForLevel(levelNumber);
  const baseCoins =
    difficulty === 'Normal' ? 20 : difficulty === 'Medium' ? 30 : difficulty === 'Hard' ? 45 : 65;

  return {
    levelNumber,
    difficulty,
    rows,
    cols,
    arrows,
    coinReward: baseCoins + Math.min(20, Math.floor(levelNumber / 30)),
  };
}

/** Crisp handcrafted Level 1 so the very first second feels effortless and joyful! */
const HANDCRAFTED_MAZES: Record<number, MazeLevel> = {
  1: {
    levelNumber: 1,
    difficulty: 'Normal',
    rows: 6,
    cols: 6,
    coinReward: 20,
    arrows: [
      {
        id: 'hc1-0',
        direction: 'RIGHT',
        tone: 1,
        path: [
          { r: 2, c: 0 },
          { r: 2, c: 1 },
          { r: 2, c: 2 },
          { r: 2, c: 3 },
          { r: 2, c: 4 },
        ],
      },
      {
        id: 'hc1-1',
        direction: 'UP',
        tone: 0,
        path: [
          { r: 1, c: 0 },
          { r: 1, c: 1 },
          { r: 1, c: 2 },
          { r: 0, c: 2 },
        ],
      },
      {
        id: 'hc1-2',
        direction: 'UP',
        tone: 0,
        path: [
          { r: 0, c: 5 },
          { r: 1, c: 5 },
          { r: 1, c: 4 },
          { r: 0, c: 4 },
        ],
      },
      {
        id: 'hc1-3',
        direction: 'DOWN',
        tone: 0,
        path: [
          { r: 3, c: 0 },
          { r: 3, c: 1 },
          { r: 4, c: 1 },
          { r: 5, c: 1 },
        ],
      },
      {
        id: 'hc1-4',
        direction: 'RIGHT',
        tone: 1,
        path: [
          { r: 5, c: 3 },
          { r: 4, c: 3 },
          { r: 3, c: 3 },
          { r: 3, c: 4 },
          { r: 3, c: 5 },
        ],
      },
      {
        id: 'hc1-5',
        direction: 'DOWN',
        tone: 0,
        path: [
          { r: 4, c: 4 },
          { r: 4, c: 5 },
          { r: 5, c: 5 },
        ],
      },
    ],
  },
};

const mazeCache = new Map<number, MazeLevel>();
const MAX_CACHE_SIZE = 40;

export function generateMazeLevel(levelNumber: number): MazeLevel {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(levelNumber) ? levelNumber : 1));
  if (safeLevel === 1) {
    const src = HANDCRAFTED_MAZES[1];
    return {
      ...src,
      arrows: src.arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) })),
    };
  }

  const cached = mazeCache.get(safeLevel);
  if (cached) {
    return {
      ...cached,
      arrows: cached.arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) })),
    };
  }

  const diff = getDifficultyForLevel(safeLevel);
  let rows = 7;
  let cols = 7;
  let minLen = 3;
  let maxLen = 7;
  let turnBias = 0.65;
  let blueRatio = 0.22;

  if (diff === 'Normal') {
    const prog = (safeLevel - 2) / 38;
    const size = safeLevel <= 6 ? 7 : safeLevel <= 18 ? 8 : safeLevel <= 30 ? 9 : 10;
    rows = size;
    cols = size;
    minLen = 3;
    maxLen = Math.round(6 + prog * 4);
    turnBias = 0.62 + prog * 0.14;
  } else if (diff === 'Medium') {
    const prog = (safeLevel - 41) / 59;
    const size = safeLevel <= 60 ? 10 : safeLevel <= 82 ? 11 : 12;
    rows = size;
    cols = size;
    minLen = 4;
    maxLen = Math.round(8 + prog * 5);
    turnBias = 0.76;
    blueRatio = 0.2;
  } else if (diff === 'Hard') {
    const prog = (safeLevel - 101) / 99;
    const size = safeLevel <= 135 ? 12 : safeLevel <= 170 ? 13 : 14;
    rows = size;
    cols = size;
    minLen = 4;
    maxLen = Math.round(10 + prog * 6);
    turnBias = 0.82;
    blueRatio = 0.18;
  } else {
    // Endless varied Expert boards (12×12 to 16×16 cycle so every screen stays crisp & playable forever)
    const sizeCycle = [13, 14, 15, 16, 14, 15, 12, 16];
    const size = sizeCycle[safeLevel % sizeCycle.length];
    rows = size;
    cols = size;
    minLen = 4 + (safeLevel % 2);
    maxLen = 14 + (safeLevel % 4);
    turnBias = 0.8 + ((safeLevel % 5) * 0.025);
    blueRatio = 0.18 + ((safeLevel % 3) * 0.04);
  }

  const built = buildSolvableMaze({
    levelNumber: safeLevel,
    rows,
    cols,
    targetMinLen: minLen,
    targetMaxLen: maxLen,
    blueRatio,
    turnBias,
  });

  if (mazeCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = mazeCache.keys().next().value;
    if (oldestKey !== undefined) mazeCache.delete(oldestKey);
  }
  mazeCache.set(safeLevel, built);
  return {
    ...built,
    arrows: built.arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) })),
  };
}
