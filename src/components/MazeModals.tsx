import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Heart,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
  Smartphone,
  Grid3X3,
  X,
} from 'lucide-react';
import { BOARD_THEMES } from '../game/themes';
import type {
  BoardThemeId,
  BoardThemeSpec,
  Difficulty,
  GameSettings,
  MazeLevel,
  PlayerSave,
} from '../game/types';

/* ------------------- Levels Drawer Sheet ------------------- */
interface LevelsSheetProps {
  save: PlayerSave;
  theme: BoardThemeSpec;
  onSelectLevel: (levelNumber: number) => void;
  onClose: () => void;
}

const RANGES: Record<Difficulty, { start: number; end: number | null }> = {
  Normal: { start: 1, end: 40 },
  Medium: { start: 41, end: 100 },
  Hard: { start: 101, end: 200 },
  Expert: { start: 201, end: null }, // Unlimited!
};

const PAGE_SIZE = 35;

export function LevelsSheet({ save, theme, onSelectLevel, onClose }: LevelsSheetProps) {
  const initialTab: Difficulty =
    save.currentLevel <= 40
      ? 'Normal'
      : save.currentLevel <= 100
        ? 'Medium'
        : save.currentLevel <= 200
          ? 'Hard'
          : 'Expert';

  const [tab, setTab] = useState<Difficulty>(initialTab);
  const [page, setPage] = useState(() => {
    const r = RANGES[initialTab];
    return Math.floor(Math.max(0, save.currentLevel - r.start) / PAGE_SIZE);
  });
  const [jumpInput, setJumpInput] = useState('');

  const range = RANGES[tab];
  const isUnlimitedTab = range.end === null;
  const totalPages = range.end === null ? null : Math.ceil((range.end - range.start + 1) / PAGE_SIZE);
  const canGoNext = isUnlimitedTab || (totalPages !== null && page < totalPages - 1);

  const list = useMemo(() => {
    const s = range.start + page * PAGE_SIZE;
    const e = range.end === null ? s + PAGE_SIZE - 1 : Math.min(range.end, s + PAGE_SIZE - 1);
    const out: number[] = [];
    for (let i = s; i <= e; i++) out.push(i);
    return out;
  }, [range, page]);

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.floor(Number(jumpInput));
    if (Number.isFinite(num) && num >= 1) {
      onSelectLevel(num);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Levels"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 border shadow-2xl max-h-[85vh] flex flex-col anim-modal-enter"
        style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.textPrimary }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-xl font-bold">Unlimited Levels</h2>
            <p className="text-xs" style={{ color: theme.textSecondary }}>
              {Object.keys(save.completedLevels).length} cleared · ∞ endless levels
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: theme.surfaceAlt, color: theme.textPrimary }}
            aria-label="Close levels"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Jump directly to any level number */}
        <form onSubmit={handleJump} className="flex items-center gap-2 mb-3.5">
          <input
            type="number"
            min={1}
            inputMode="numeric"
            placeholder="Jump to any level (e.g. 500, 1000...)"
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            className="flex-1 min-h-[40px] px-3 rounded-xl border text-xs sm:text-sm outline-none font-mono-tab"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.textPrimary,
            }}
          />
          <button
            type="submit"
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: theme.accent, color: theme.accentText }}
          >
            Play
          </button>
        </form>

        {/* Difficulty tabs */}
        <div
          className="grid grid-cols-4 gap-1 p-1 rounded-xl mb-4"
          style={{ backgroundColor: theme.surfaceAlt }}
        >
          {(['Normal', 'Medium', 'Hard', 'Expert'] as Difficulty[]).map((d) => {
            const active = tab === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setTab(d);
                  setPage(0);
                }}
                className="min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? theme.bg : 'transparent',
                  color: active ? theme.textPrimary : theme.textSecondary,
                  boxShadow: active ? '0 1px 4px rgba(15,23,42,0.08)' : 'none',
                }}
              >
                {d === 'Expert' ? 'Expert ∞' : d}
              </button>
            );
          })}
        </div>

        {/* Level grid — every level is freely playable in unlimited mode */}
        <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 overflow-y-auto py-1">
          {list.map((lvl) => {
            const rec = save.completedLevels[lvl];
            const isCurrent = lvl === save.currentLevel;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onSelectLevel(lvl)}
                className="aspect-square rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-transform"
                style={{
                  backgroundColor: isCurrent ? theme.accent : rec ? theme.surface : theme.surfaceAlt,
                  borderColor: isCurrent ? theme.accent : theme.border,
                  color: isCurrent ? theme.accentText : theme.textPrimary,
                }}
              >
                <span className="font-display font-bold text-xs sm:text-sm font-mono-tab leading-none">
                  {lvl}
                </span>
                {rec && (
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        className={`w-2 h-2 ${
                          s <= rec.stars
                            ? isCurrent
                              ? 'text-amber-300 fill-amber-300'
                              : 'text-amber-500 fill-amber-500'
                            : 'opacity-25'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-4 mt-3 border-t" style={{ borderColor: theme.border }}>
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
            style={{ borderColor: theme.border }}
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <span className="text-xs font-mono-tab" style={{ color: theme.textSecondary }}>
            {list[0]}–{list[list.length - 1]}{isUnlimitedTab ? ' · ∞' : ` · ${page + 1}/${totalPages}`}
          </span>
          <button
            type="button"
            disabled={!canGoNext}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
            style={{ borderColor: theme.border }}
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------- Settings & Theme Sheet ------------------- */
interface SettingsSheetProps {
  save: PlayerSave;
  theme: BoardThemeSpec;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function SettingsSheet({
  save,
  theme,
  onUpdateSettings,
  onResetProgress,
  onClose,
}: SettingsSheetProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const { settings } = save;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 border shadow-2xl max-h-[88vh] overflow-y-auto anim-modal-enter space-y-5"
        style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.textPrimary }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold">Settings</h2>
            <p className="text-xs font-mono-tab inline-flex items-center gap-1 mt-0.5" style={{ color: theme.textSecondary }}>
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              <span>{save.coins} coins · {save.hints} hints</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: theme.surfaceAlt, color: theme.textPrimary }}
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toggles */}
        <div className="rounded-2xl border divide-y overflow-hidden" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
          {[
            {
              key: 'soundEnabled' as const,
              label: 'Sound Effects',
              icon: settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />,
            },
            {
              key: 'hapticsEnabled' as const,
              label: 'Vibration',
              icon: <Smartphone className="w-4 h-4" />,
            },
            {
              key: 'showGridDots' as const,
              label: 'Grid Dots',
              icon: <Grid3X3 className="w-4 h-4" />,
            },
            {
              key: 'boldStrokes' as const,
              label: 'Bold Arrow Lines',
              icon: <ArrowRight className="w-4 h-4" />,
            },
          ].map((item) => {
            const on = settings[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onUpdateSettings({ [item.key]: !on })}
                className="w-full px-4 py-3.5 flex items-center justify-between cursor-pointer"
                style={{ borderColor: theme.border }}
                role="switch"
                aria-checked={on}
              >
                <div className="flex items-center gap-3 text-sm font-semibold">
                  <span style={{ color: theme.accent }}>{item.icon}</span>
                  <span>{item.label}</span>
                </div>
                <div
                  className="w-11 h-6 rounded-full p-0.5 flex items-center transition-colors"
                  style={{
                    backgroundColor: on ? theme.accent : theme.surfaceAlt,
                    justifyContent: on ? 'flex-end' : 'flex-start',
                    border: on ? 'none' : `1px solid ${theme.border}`,
                  }}
                >
                  <div className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Color Themes */}
        <div>
          <div className="text-xs font-semibold mb-2.5" style={{ color: theme.textSecondary }}>
            Board Theme
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {BOARD_THEMES.map((t) => {
              const selected = settings.themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateSettings({ themeId: t.id as BoardThemeId })}
                  className="rounded-xl border p-3 flex items-center justify-between cursor-pointer transition-all"
                  style={{
                    backgroundColor: t.bg,
                    borderColor: selected ? theme.accent : t.border,
                    color: t.textPrimary,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-0.5">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.arrowNavy }} />
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.arrowBlue }} />
                    </span>
                    <span className="text-xs font-semibold">{t.name}</span>
                  </div>
                  {selected && <Check className="w-3.5 h-3.5" style={{ color: theme.accent }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reset */}
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[44px] rounded-xl border text-xs font-semibold text-rose-600 border-rose-200 dark:border-rose-900/70 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="flex-1 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onResetProgress();
                setConfirmReset(false);
                onClose();
              }}
              className="flex-1 min-h-[42px] rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
            >
              Confirm Reset
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------- Level Complete Overlay ------------------- */
interface LevelCompleteProps {
  level: MazeLevel;
  stars: number;
  coinsEarned: number;
  theme: BoardThemeSpec;
  hasNext: boolean;
  onNext: () => void;
  onReplay: () => void;
}

const CONFETTI = ['#1898F0', '#0B1638', '#F59E0B', '#10B981', '#6366F1'];

export function LevelCompleteOverlay({
  level,
  stars,
  coinsEarned,
  theme,
  hasNext,
  onNext,
  onReplay,
}: LevelCompleteProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs overflow-hidden"
      role="dialog"
      aria-modal="true"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            className="absolute top-0 w-2.5 h-2.5 rounded-xs"
            style={{
              left: `${8 + (i * 84) / 17}%`,
              backgroundColor: CONFETTI[i % CONFETTI.length],
              ['--tx-start' as string]: '0px',
              ['--tx-end' as string]: `${(i % 2 === 0 ? 1 : -1) * (16 + (i % 4) * 14)}px`,
              animation: `confetti-fall 1700ms ease-out ${(i % 6) * 70}ms forwards`,
            }}
          />
        ))}
      </div>

      <div
        className="relative w-full max-w-xs rounded-3xl p-6 border shadow-2xl text-center anim-modal-enter"
        style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.textPrimary }}
      >
        <div className="text-xs font-medium mb-1" style={{ color: theme.textSecondary }}>
          Level {level.levelNumber} · {level.difficulty}
        </div>
        <h2 className="font-display text-2xl font-extrabold mb-4">Cleared!</h2>

        <div className="flex items-center justify-center gap-2.5 mb-5">
          {[1, 2, 3].map((s) => (
            <Star
              key={s}
              className={`w-9 h-9 ${s === 2 ? '-translate-y-1.5 scale-110' : ''} ${
                s <= stars ? 'text-amber-400 fill-amber-400' : 'opacity-20'
              }`}
            />
          ))}
        </div>

        <div className="inline-flex items-center gap-1.5 text-sm font-mono-tab font-bold mb-6" style={{ color: theme.textPrimary }}>
          <Coins className="w-4 h-4 text-amber-500" />
          <span>+{coinsEarned} coins</span>
        </div>

        <button
          type="button"
          onClick={onNext}
          className="w-full min-h-[48px] rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform mb-2.5"
          style={{ backgroundColor: theme.accent, color: theme.accentText }}
        >
          <span>{hasNext ? 'Next Level' : 'Levels'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onReplay}
          className="w-full min-h-[42px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          style={{ borderColor: theme.border, color: theme.textSecondary }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Replay</span>
        </button>
      </div>
    </div>
  );
}

/* ------------------- Out of Hearts Overlay ------------------- */
interface OutOfHeartsProps {
  coins: number;
  heartCost: number;
  theme: BoardThemeSpec;
  onUseCoinsForHeart: () => void;
  onRestart: () => void;
}

export function OutOfHeartsOverlay({
  coins,
  heartCost,
  theme,
  onUseCoinsForHeart,
  onRestart,
}: OutOfHeartsProps) {
  const canAfford = coins >= heartCost;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-xs rounded-3xl p-6 border shadow-2xl text-center anim-modal-enter"
        style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.textPrimary }}
      >
        <div className="w-12 h-12 rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center mx-auto mb-3">
          <Heart className="w-6 h-6" />
        </div>
        <h2 className="font-display text-2xl font-extrabold mb-1">Out of Hearts</h2>
        <p className="text-xs mb-5" style={{ color: theme.textSecondary }}>
          {canAfford
            ? 'Continue with +1 heart using coins or restart this level.'
            : 'No hearts left. Restart the level and try a new order.'}
        </p>

        {canAfford && (
          <button
            type="button"
            onClick={onUseCoinsForHeart}
            className="w-full min-h-[48px] rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer mb-2.5 font-mono-tab"
            style={{ backgroundColor: theme.accent, color: theme.accentText }}
          >
            <Coins className="w-4 h-4" />
            <span>+1 Heart · {heartCost} Coins</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRestart}
          className="w-full min-h-[46px] rounded-2xl border text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          style={
            canAfford
              ? { borderColor: theme.border, color: theme.textPrimary }
              : { backgroundColor: theme.accent, color: theme.accentText, borderColor: theme.accent }
          }
        >
          <RotateCcw className="w-4 h-4" />
          <span>Restart Level</span>
        </button>
      </div>
    </div>
  );
}
