import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Hash,
  Heart,
  Lightbulb,
  MoveUpRight,
  RotateCcw,
  Settings,
  Undo2,
} from 'lucide-react';
import { soundEngine } from './game/audio';
import {
  checkMazeArrowMove,
  findMovableMazeArrow,
  generateMazeLevel,
} from './game/mazeGenerator';
import { clearPlayerSave, loadPlayerSave, persistPlayerSave } from './game/storage';
import { getBoardTheme } from './game/themes';
import type {
  GameSettings,
  MazeArrow,
  MazeLevel,
  PlayerSave,
} from './game/types';
import {
  MazeArrowBoard,
  type ActiveBumpAnim,
  type ActiveEscapeAnim,
} from './components/MazeArrowBoard';
import {
  LevelCompleteOverlay,
  LevelsSheet,
  OutOfHeartsOverlay,
  SettingsSheet,
} from './components/MazeModals';

const HINT_COST = 25;
const HEART_COST = 30;

interface UndoEntry {
  arrows: MazeArrow[];
  moves: number;
  hintsUsed: number;
}

export default function App() {
  const [save, setSave] = useState<PlayerSave>(() => loadPlayerSave());
  const [level, setLevel] = useState<MazeLevel>(() => generateMazeLevel(loadPlayerSave().currentLevel));
  const [arrows, setArrows] = useState<MazeArrow[]>(() =>
    level.arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) }))
  );

  const [lives, setLives] = useState(3);
  const [moves, setMoves] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [combo, setCombo] = useState(0);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);

  const [hintArrowId, setHintArrowId] = useState<string | null>(null);
  const [escapingAnims, setEscapingAnims] = useState<ActiveEscapeAnim[]>([]);
  const [bumpAnim, setBumpAnim] = useState<ActiveBumpAnim | null>(null);

  const [showLevels, setShowLevels] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [completedInfo, setCompletedInfo] = useState<{ stars: number; coins: number } | null>(null);
  const [outOfHearts, setOutOfHearts] = useState(false);

  const timersRef = useRef<number[]>([]);
  const theme = useMemo(() => getBoardTheme(save.settings.themeId), [save.settings.themeId]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  // Persist save changes
  useEffect(() => {
    persistPlayerSave(save);
  }, [save]);

  // Sync audio/haptics and dark mode theme class
  useEffect(() => {
    soundEngine.soundEnabled = save.settings.soundEnabled;
    soundEngine.hapticsEnabled = save.settings.hapticsEnabled;
    document.documentElement.classList.toggle('dark', theme.isDark);
    document.body.style.backgroundColor = theme.bg;
  }, [save.settings, theme]);

  const loadLevelNumber = useCallback((lvlNum: number) => {
    clearTimers();
    const safeLevel = Math.max(1, Math.floor(lvlNum));
    const nextLvl = generateMazeLevel(safeLevel);
    setLevel(nextLvl);
    setArrows(nextLvl.arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) })));
    setLives(3);
    setMoves(0);
    setHintsUsed(0);
    setCombo(0);
    setUndoStack([]);
    setHintArrowId(null);
    setEscapingAnims([]);
    setBumpAnim(null);
    setCompletedInfo(null);
    setOutOfHearts(false);
    setShowLevels(false);
    setSave((prev) => ({
      ...prev,
      currentLevel: safeLevel,
      highestUnlockedLevel: Math.max(prev.highestUnlockedLevel, safeLevel),
    }));
  }, []);

  const restartCurrentLevel = useCallback(() => {
    clearTimers();
    setArrows(level.arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) })));
    setLives(3);
    setMoves(0);
    setHintsUsed(0);
    setCombo(0);
    setUndoStack([]);
    setHintArrowId(null);
    setEscapingAnims([]);
    setBumpAnim(null);
    setCompletedInfo(null);
    setOutOfHearts(false);
  }, [level]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const handleArrowTap = useCallback(
    (arrow: MazeArrow) => {
      if (completedInfo || outOfHearts) return;
      soundEngine.unlockAudio();

      const check = checkMazeArrowMove(arrow, arrows, level.rows, level.cols);

      if (!check.canMove) {
        soundEngine.playBlocked();
        setCombo(0);
        setMoves((m) => m + 1);
        setBumpAnim({
          arrowId: arrow.id,
          blockerArrowId: check.blockerArrowId,
          blockerCell: check.blockerCell,
          startTime: performance.now(),
          durationMs: 420,
          gapCells: check.exitRayCells.length,
        });

        const tClear = window.setTimeout(() => setBumpAnim(null), 440);
        timersRef.current.push(tClear);

        setLives((prev) => {
          const next = prev - 1;
          if (next <= 0) {
            soundEngine.playGameOver();
            const tOver = window.setTimeout(() => setOutOfHearts(true), 280);
            timersRef.current.push(tOver);
            return 0;
          }
          return next;
        });
        return;
      }

      // Clear escape! Smooth winding slither off the board
      const nextCombo = combo + 1;
      const nextMoves = moves + 1;
      soundEngine.playEscape(nextCombo);

      setUndoStack((prev) => [
        ...prev,
        {
          arrows: arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) })),
          moves,
          hintsUsed,
        },
      ]);

      setCombo(nextCombo);
      setMoves(nextMoves);
      if (hintArrowId === arrow.id) setHintArrowId(null);

      const durationMs = Math.min(520, Math.max(320, 260 + arrow.path.length * 16));
      const exitAnim: ActiveEscapeAnim = {
        arrow,
        startTime: performance.now(),
        durationMs,
        exitDistanceCells: check.exitRayCells.length + 1,
      };
      setEscapingAnims((prev) => [...prev, exitAnim]);
      const tEsc = window.setTimeout(() => {
        setEscapingAnims((prev) => prev.filter((item) => item.arrow.id !== arrow.id));
      }, durationMs + 40);
      timersRef.current.push(tEsc);

      const remaining = arrows.filter((a) => a.id !== arrow.id);
      setArrows(remaining);

      if (remaining.length === 0) {
        const stars = lives === 3 && hintsUsed === 0 ? 3 : lives >= 2 ? 2 : 1;
        const coinsEarned = level.coinReward + (stars === 3 ? 10 : 0);

        const tWin = window.setTimeout(() => {
          soundEngine.playVictory();
          setCompletedInfo({ stars, coins: coinsEarned });
          setSave((prev) => {
            const existing = prev.completedLevels[level.levelNumber];
            return {
              ...prev,
              coins: prev.coins + coinsEarned,
              highestUnlockedLevel: Math.max(prev.highestUnlockedLevel, level.levelNumber + 1),
              currentLevel: level.levelNumber + 1,
              completedLevels: {
                ...prev.completedLevels,
                [level.levelNumber]: {
                  stars: Math.max(existing?.stars ?? 0, stars),
                  bestMoves: existing ? Math.min(existing.bestMoves, nextMoves) : nextMoves,
                  completedAt: new Date().toISOString(),
                },
              },
              totalArrowsEscaped: prev.totalArrowsEscaped + level.arrows.length,
            };
          });
        }, durationMs + 20);
        timersRef.current.push(tWin);
      }
    },
    [arrows, combo, completedInfo, hintArrowId, hintsUsed, level, lives, moves, outOfHearts]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || completedInfo || outOfHearts) return;
    soundEngine.playTap();
    const last = undoStack[undoStack.length - 1];
    setArrows(last.arrows.map((a) => ({ ...a, path: a.path.map((p) => ({ ...p })) })));
    setMoves(last.moves);
    setHintsUsed(last.hintsUsed);
    setHintArrowId(null);
    setUndoStack((prev) => prev.slice(0, -1));
  }, [completedInfo, outOfHearts, undoStack]);

  const handleHint = useCallback(() => {
    if (completedInfo || outOfHearts || arrows.length === 0) return;

    const movable = findMovableMazeArrow(arrows, level.rows, level.cols);
    if (!movable) return;

    if (save.hints > 0) {
      soundEngine.playHint();
      setHintArrowId(movable.id);
      setHintsUsed((h) => h + 1);
      setSave((prev) => ({ ...prev, hints: Math.max(0, prev.hints - 1) }));
      return;
    }

    if (save.coins >= HINT_COST) {
      soundEngine.playHint();
      setHintArrowId(movable.id);
      setHintsUsed((h) => h + 1);
      setSave((prev) => ({ ...prev, coins: prev.coins - HINT_COST }));
    } else {
      soundEngine.playBlocked();
    }
  }, [arrows, completedInfo, level.cols, level.rows, outOfHearts, save.coins, save.hints]);

  const handleNextLevel = () => {
    loadLevelNumber(level.levelNumber + 1);
  };

  const handleUseCoinsForHeart = () => {
    if (save.coins < HEART_COST) return;
    soundEngine.playCoin();
    setSave((prev) => ({ ...prev, coins: prev.coins - HEART_COST }));
    setLives(1);
    setOutOfHearts(false);
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    setSave((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleResetProgress = () => {
    const fresh = clearPlayerSave();
    setSave(fresh);
    loadLevelNumber(1);
  };

  // Keyboard shortcuts on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showLevels || showSettings) return;
      if (e.key.toLowerCase() === 'h') handleHint();
      if (e.key.toLowerCase() === 'z') handleUndo();
      if (e.key.toLowerCase() === 'r') restartCurrentLevel();
      if (e.key.toLowerCase() === 'g') {
        handleUpdateSettings({ showGridDots: !save.settings.showGridDots });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleHint, handleUndo, restartCurrentLevel, save.settings.showGridDots, showLevels, showSettings]);

  return (
    <div
      className="h-dvh w-full flex flex-col justify-between overflow-hidden select-none"
      style={{ backgroundColor: theme.bg, color: theme.textPrimary }}
    >
      {/* Ultra-clean top HUD (ZERO navigation bar!) */}
      <header className="w-full max-w-[680px] mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-start justify-between shrink-0">
        {/* Left: Levels button + remaining arrows count */}
        <div className="flex flex-col items-start gap-1.5 min-w-[76px]">
          <button
            type="button"
            onClick={() => setShowLevels(true)}
            className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
            style={{ color: theme.textSecondary }}
            aria-label="Choose level"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-1 text-xs font-mono-tab font-semibold" style={{ color: theme.textPrimary }}>
            <MoveUpRight className="w-3.5 h-3.5" style={{ color: theme.textSecondary }} />
            <span>{arrows.length}</span>
          </div>
        </div>

        {/* Center: Level label + 3 Hearts */}
        <div className="flex flex-col items-center pt-1.5">
          <div className="font-display font-bold text-base sm:text-lg leading-none mb-2.5">
            Level {level.levelNumber}
          </div>
          <div className="flex items-center gap-1.5" aria-label={`${lives} of 3 hearts remaining`}>
            {[1, 2, 3].map((i) => (
              <Heart
                key={i}
                className={`w-5 h-5 sm:w-6 sm:h-6 transition-all duration-200 ${
                  i <= lives
                    ? 'text-rose-500 fill-rose-500 scale-100'
                    : 'scale-90 opacity-25'
                }`}
                style={i > lives ? { color: theme.textSecondary } : undefined}
              />
            ))}
          </div>
        </div>

        {/* Right: Settings gear + difficulty label */}
        <div className="flex flex-col items-end gap-1.5 min-w-[76px]">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
            style={{ color: theme.textSecondary }}
            aria-label="Settings and themes"
          >
            <Settings className="w-5 h-5" />
          </button>
          <div className="text-xs font-semibold" style={{ color: theme.textSecondary }}>
            {level.difficulty}
          </div>
        </div>
      </header>

      {/* Main full-bleed winding arrow maze board */}
      <main className="flex-1 w-full px-3 sm:px-6 flex items-center justify-center min-h-0">
        <MazeArrowBoard
          rows={level.rows}
          cols={level.cols}
          arrows={arrows}
          theme={theme}
          showGridDots={save.settings.showGridDots}
          boldStrokes={save.settings.boldStrokes}
          hintArrowId={hintArrowId}
          escapingAnims={escapingAnims}
          bumpAnim={bumpAnim}
          onArrowTap={handleArrowTap}
        />
      </main>

      {/* Minimal Floating Circular Bottom Controls (NO nav bar — matches screenshot!) */}
      <footer className="w-full max-w-[420px] mx-auto px-6 pt-2 pb-6 sm:pb-8 flex items-center justify-center gap-4 sm:gap-5 shrink-0 pb-safe">
        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          className="w-12 h-12 rounded-full flex items-center justify-center border shadow-xs cursor-pointer active:scale-90 transition-all disabled:opacity-35 disabled:cursor-not-allowed"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
            color: theme.textSecondary,
          }}
          aria-label="Undo last move"
        >
          <Undo2 className="w-5 h-5" />
        </button>

        {/* Primary Hint button with tiny blue count badge */}
        <button
          type="button"
          onClick={handleHint}
          disabled={save.hints <= 0 && save.coins < HINT_COST}
          className="relative w-14 h-14 rounded-full flex items-center justify-center border shadow-sm cursor-pointer active:scale-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
            color: theme.textPrimary,
          }}
          aria-label={
            save.hints > 0
              ? `Use hint (${save.hints} remaining)`
              : `Use hint (${HINT_COST} coins)`
          }
        >
          <Lightbulb className="w-6 h-6" />
          <span
            className="absolute -top-0.5 -right-0.5 min-w-[20px] h-5 px-1 rounded-full text-[11px] font-bold font-mono-tab flex items-center justify-center shadow-xs"
            style={{ backgroundColor: theme.accent, color: theme.accentText }}
          >
            {save.hints > 0 ? save.hints : `${HINT_COST}c`}
          </span>
        </button>

        {/* Grid Dots toggle button (#) */}
        <button
          type="button"
          onClick={() => handleUpdateSettings({ showGridDots: !save.settings.showGridDots })}
          className="w-14 h-14 rounded-full flex items-center justify-center border shadow-sm cursor-pointer active:scale-90 transition-all"
          style={{
            backgroundColor: save.settings.showGridDots ? theme.surfaceAlt : theme.surface,
            borderColor: save.settings.showGridDots ? theme.accent : theme.border,
            color: save.settings.showGridDots ? theme.accent : theme.textSecondary,
          }}
          aria-label="Toggle grid dots"
          aria-pressed={save.settings.showGridDots}
        >
          <Hash className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={restartCurrentLevel}
          className="w-12 h-12 rounded-full flex items-center justify-center border shadow-xs cursor-pointer active:scale-90 transition-all"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
            color: theme.textSecondary,
          }}
          aria-label="Restart level"
        >
          <RotateCcw className="w-5 h-5" />
        </button>
      </footer>

      {/* Sheets & Overlays (open on demand only) */}
      {showLevels && (
        <LevelsSheet
          save={save}
          theme={theme}
          onSelectLevel={loadLevelNumber}
          onClose={() => setShowLevels(false)}
        />
      )}

      {showSettings && (
        <SettingsSheet
          save={save}
          theme={theme}
          onUpdateSettings={handleUpdateSettings}
          onResetProgress={handleResetProgress}
          onClose={() => setShowSettings(false)}
        />
      )}

      {completedInfo && (
        <LevelCompleteOverlay
          level={level}
          stars={completedInfo.stars}
          coinsEarned={completedInfo.coins}
          theme={theme}
          hasNext={true}
          onNext={handleNextLevel}
          onReplay={restartCurrentLevel}
        />
      )}

      {outOfHearts && (
        <OutOfHeartsOverlay
          coins={save.coins}
          heartCost={HEART_COST}
          theme={theme}
          onUseCoinsForHeart={handleUseCoinsForHeart}
          onRestart={restartCurrentLevel}
        />
      )}
    </div>
  );
}
