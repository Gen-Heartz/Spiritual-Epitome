import type { GridPoint } from '../../engine/geometry';

const deltas: Record<string, GridPoint> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export function gridPointForKey(key: string, point: GridPoint, width: number, height: number): GridPoint | null {
  const step = deltas[key];
  if (!step) return null;
  return {
    x: Math.max(0, Math.min(width - 1, point.x + step.x)),
    y: Math.max(0, Math.min(height - 1, point.y + step.y)),
  };
}
