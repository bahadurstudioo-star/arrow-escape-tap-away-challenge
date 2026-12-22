import { useEffect, useMemo, useRef, useState } from 'react';
import { DIR_DELTA } from '../game/mazeGenerator';
import type {
  BoardThemeSpec,
  Direction,
  GridPoint,
  MazeArrow,
} from '../game/types';

export interface ActiveEscapeAnim {
  arrow: MazeArrow;
  startTime: number;
  durationMs: number;
  exitDistanceCells: number;
}

export interface ActiveBumpAnim {
  arrowId: string;
  blockerArrowId?: string;
  blockerCell?: GridPoint;
  startTime: number;
  durationMs: number;
  gapCells: number;
}

interface MazeArrowBoardProps {
  rows: number;
  cols: number;
  arrows: MazeArrow[];
  theme: BoardThemeSpec;
  showGridDots: boolean;
  boldStrokes: boolean;
  hintArrowId: string | null;
  escapingAnims: ActiveEscapeAnim[];
  bumpAnim: ActiveBumpAnim | null;
  onArrowTap: (arrow: MazeArrow) => void;
}

const CELL = 44; // Virtual SVG unit per grid cell

function ptToSvg(pt: GridPoint): { x: number; y: number } {
  return { x: pt.c * CELL + CELL / 2, y: pt.r * CELL + CELL / 2 };
}

function buildPolylinePoints(pts: Array<{ x: number; y: number }>): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

function getArrowheadRotation(dir: Direction): number {
  switch (dir) {
    case 'UP':
      return -90;
    case 'DOWN':
      return 90;
    case 'LEFT':
      return 180;
    case 'RIGHT':
    default:
      return 0;
  }
}

/** Crisp sculpted arrowhead centered near (0,0) pointing RIGHT (+X). */
function ArrowheadTriangle({
  x,
  y,
  dir,
  size,
  color,
}: {
  x: number;
  y: number;
  dir: Direction;
  size: number;
  color: string;
}) {
  const rot = getArrowheadRotation(dir);
  const tip = size * 0.72;
  const back = -size * 0.48;
  const wing = size * 0.56;
  const d = `M ${tip} 0 L ${back} ${-wing} L ${back * 0.62} 0 L ${back} ${wing} Z`;
  return (
    <path
      d={d}
      fill={color}
      stroke={color}
      strokeWidth={size * 0.1}
      strokeLinejoin="round"
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot})`}
    />
  );
}

/** Sample a polyline at distance `s` from its start (clamped). */
function samplePolylineAt(pts: Array<{ x: number; y: number }>, s: number): { x: number; y: number } {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (s <= 0) return pts[0];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + segLen >= s && segLen > 0) {
      const t = (s - acc) / segLen;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    acc += segLen;
  }
  return pts[pts.length - 1];
}

export function MazeArrowBoard({
  rows,
  cols,
  arrows,
  theme,
  showGridDots,
  boldStrokes,
  hintArrowId,
  escapingAnims,
  bumpAnim,
  onArrowTap,
}: MazeArrowBoardProps) {
  const [now, setNow] = useState(() => performance.now());
  const hasActiveAnim = escapingAnims.length > 0 || bumpAnim !== null;

  // Run rAF only while an arrow is actively sliding/bumping (zero idle CPU drain!)
  useEffect(() => {
    if (!hasActiveAnim) return;
    let raf = 0;
    const tick = (t: number) => {
      setNow(t);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [hasActiveAnim]);

  // Compute crisp visual stroke width proportional to cell size
  const strokeWidth = useMemo(() => {
    const base = boldStrokes ? CELL * 0.24 : CELL * 0.175;
    if (rows >= 14) return base * 0.92;
    if (rows <= 7) return base * 1.08;
    return base;
  }, [boldStrokes, rows]);

  const headSize = strokeWidth * 2.15;

  const pad = CELL * 0.55;
  const viewW = cols * CELL + pad * 2;
  const viewH = rows * CELL + pad * 2;

  // Precompute grid dots
  const gridDots = useMemo(() => {
    const dots: Array<{ x: number; y: number; key: string }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        dots.push({
          x: c * CELL + CELL / 2,
          y: r * CELL + CELL / 2,
          key: `${r},${c}`,
        });
      }
    }
    return dots;
  }, [rows, cols]);

  // Keep a ref for quick lookup of latest now during mount
  const nowRef = useRef(now);
  nowRef.current = now;

  const getArrowColor = (arrow: MazeArrow) => {
    if (bumpAnim?.arrowId === arrow.id) return theme.arrowBlocked;
    if (bumpAnim?.blockerArrowId === arrow.id) return theme.arrowBlocked;
    if (hintArrowId === arrow.id) return theme.arrowHighlight;
    return arrow.tone === 1 ? theme.arrowBlue : theme.arrowNavy;
  };

  return (
    <div className="w-full h-full flex items-center justify-center overflow-hidden">
      <svg
        viewBox={`${-pad} ${-pad} ${viewW} ${viewH}`}
        className="w-full h-full max-w-[680px] max-h-[76vh] select-none touch-manipulation overflow-visible"
        role="group"
        aria-label={`Arrow maze puzzle, ${arrows.length} arrows remaining`}
      >
        {/* Crisp light-gray grid dots */}
        {showGridDots && (
          <g opacity={0.95} pointerEvents="none">
            {gridDots.map((d) => (
              <circle
                key={d.key}
                cx={d.x}
                cy={d.y}
                r={rows >= 14 ? 2.1 : 2.6}
                fill={theme.gridDot}
              />
            ))}
          </g>
        )}

        {/* Hint animated exit lane guide */}
        {hintArrowId && (() => {
          const hArrow = arrows.find((a) => a.id === hintArrowId);
          if (!hArrow) return null;
          const head = hArrow.path[hArrow.path.length - 1];
          const p0 = ptToSvg(head);
          const { dr, dc } = DIR_DELTA[hArrow.direction];
          const pEnd = {
            x: p0.x + dc * CELL * (Math.max(rows, cols) + 1),
            y: p0.y + dr * CELL * (Math.max(rows, cols) + 1),
          };
          return (
            <line
              x1={p0.x}
              y1={p0.y}
              x2={pEnd.x}
              y2={pEnd.y}
              stroke={theme.arrowHighlight}
              strokeWidth={strokeWidth * 0.45}
              strokeDasharray="6 8"
              strokeLinecap="round"
              opacity={0.45}
              className="anim-hint-line"
              pointerEvents="none"
            />
          );
        })()}

        {/* Active static & bumping arrows */}
        {arrows.map((arrow) => {
          const svgPts = arrow.path.map(ptToSvg);
          const color = getArrowColor(arrow);
          const isHint = hintArrowId === arrow.id;
          const isBumping = bumpAnim?.arrowId === arrow.id;
          const isBlocker = bumpAnim?.blockerArrowId === arrow.id;
          const { dr, dc } = DIR_DELTA[arrow.direction];

          // Compute live forward recoil offset if this arrow is bumping a blocker
          let shift = 0;
          if (isBumping && bumpAnim) {
            const t = Math.max(0, Math.min(1, (now - bumpAnim.startTime) / bumpAnim.durationMs));
            // Smooth forward lunge & spring shake back
            const maxLunge = Math.min(CELL * 0.48, Math.max(CELL * 0.18, (bumpAnim.gapCells + 0.35) * CELL * 0.55));
            const pulse = t < 0.32 ? t / 0.32 : Math.max(0, 1 - (t - 0.32) / 0.68);
            const wiggle = Math.sin(t * Math.PI * 5) * (1 - t) * CELL * 0.08;
            shift = pulse * maxLunge + wiggle;
          }

          // Extend tip along head direction so bump lunge draws cleanly forward
          const headPt = svgPts[svgPts.length - 1];
          const shiftedHead = { x: headPt.x + dc * shift, y: headPt.y + dr * shift };
          const drawPts = isBumping ? [...svgPts.slice(0, -1), shiftedHead] : svgPts;

          // Build subtle extended track for smooth bump shortening from tail
          const bodyLen = (svgPts.length - 1) * CELL;
          const extPt = { x: headPt.x + dc * CELL * 1.2, y: headPt.y + dr * CELL * 1.2 };
          const fullTrack = [...svgPts, extPt];
          const trackPointsStr = buildPolylinePoints(fullTrack);
          const staticPointsStr = buildPolylinePoints(drawPts);

          return (
            <g
              key={arrow.id}
              onClick={() => onArrowTap(arrow)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onArrowTap(arrow);
                }
              }}
              aria-label={`Arrow pointing ${arrow.direction.toLowerCase()}, length ${arrow.path.length}`}
            >
              {/* Soft glow halo for hint or blocker highlight */}
              {(isHint || isBlocker) && (
                <polyline
                  points={staticPointsStr}
                  fill="none"
                  stroke={isBlocker ? theme.arrowBlocked : theme.arrowHighlight}
                  strokeWidth={strokeWidth * 2.15}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isHint ? 0.24 : 0.16}
                  pointerEvents="none"
                />
              )}

              {/* Visible snake path */}
              {isBumping ? (
                <polyline
                  points={trackPointsStr}
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={`${bodyLen} ${bodyLen + CELL * 4}`}
                  strokeDashoffset={-shift}
                />
              ) : (
                <polyline
                  points={staticPointsStr}
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Crisp directional arrowhead at tip */}
              <ArrowheadTriangle
                x={isBumping ? shiftedHead.x : headPt.x}
                y={isBumping ? shiftedHead.y : headPt.y}
                dir={arrow.direction}
                size={headSize}
                color={color}
              />

              {/* Generous invisible hitbox so mobile taps feel effortless */}
              <polyline
                points={buildPolylinePoints(svgPts)}
                fill="none"
                stroke="transparent"
                strokeWidth={CELL * 0.88}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* Collision ripple ring when a blocked tap hits another arrow */}
        {bumpAnim?.blockerCell && (() => {
          const bp = ptToSvg(bumpAnim.blockerCell);
          const t = Math.max(0, Math.min(1, (now - bumpAnim.startTime) / bumpAnim.durationMs));
          return (
            <circle
              cx={bp.x}
              cy={bp.y}
              r={CELL * (0.28 + t * 0.42)}
              fill="none"
              stroke={theme.arrowBlocked}
              strokeWidth={3.5}
              opacity={Math.max(0, 0.85 * (1 - t))}
              pointerEvents="none"
            />
          );
        })()}

        {/* Smooth slithering escape animations! */}
        {escapingAnims.map((anim) => {
          const rawT = Math.max(0, Math.min(1, (now - anim.startTime) / anim.durationMs));
          // Fast crisp ease-in acceleration so the arrow whips cleanly off the board
          const eased = rawT * rawT * (1.2 - 0.2 * rawT);

          const svgPts = anim.arrow.path.map(ptToSvg);
          const headPt = svgPts[svgPts.length - 1];
          const { dr, dc } = DIR_DELTA[anim.arrow.direction];
          const bodyLen = (svgPts.length - 1) * CELL;
          const totalTravelPx = (anim.exitDistanceCells + anim.arrow.path.length + 1.5) * CELL;
          const dist = eased * totalTravelPx;

          const extPt = {
            x: headPt.x + dc * totalTravelPx,
            y: headPt.y + dr * totalTravelPx,
          };
          const fullTrack = [...svgPts, extPt];
          const tip = samplePolylineAt(fullTrack, bodyLen + dist);
          const fadeOut = rawT > 0.72 ? Math.max(0, 1 - (rawT - 0.72) / 0.28) : 1;
          const color = theme.arrowBlue;

          return (
            <g key={`esc-${anim.arrow.id}`} opacity={fadeOut} pointerEvents="none">
              <polyline
                points={buildPolylinePoints(fullTrack)}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={`${bodyLen} ${totalTravelPx + bodyLen + 40}`}
                strokeDashoffset={-dist}
              />
              <ArrowheadTriangle
                x={tip.x}
                y={tip.y}
                dir={anim.arrow.direction}
                size={headSize}
                color={color}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
