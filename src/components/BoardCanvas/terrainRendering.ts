import type { ReachableCell, WaterTerrain } from '../../types';
import { cellKey } from '../../engine/geometry';
import { WATER_STYLE } from '../../engine/terrain';

export function drawWaterTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  terrain: WaterTerrain,
  linked: boolean,
  fallTarget: boolean
) {
  const { level, fill, line } = WATER_STYLE[terrain];
  ctx.save();
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.56;
  ctx.beginPath();
  for (let i = 0; i < level; i++) {
    const py = y + size / 2 + (i - (level - 1) / 2) * size * 0.15;
    ctx.moveTo(x + size * 0.20, py);
    ctx.bezierCurveTo(x + size * 0.30, py - 6, x + size * 0.40, py - 6, x + size * 0.50, py);
    ctx.bezierCurveTo(x + size * 0.60, py + 6, x + size * 0.70, py + 6, x + size * 0.80, py);
  }
  ctx.stroke();

  if (terrain === 'water_3') {
    ctx.globalAlpha = fallTarget ? 1 : 0.6;
    ctx.lineWidth = fallTarget ? 2.5 : 1.25;
    ctx.setLineDash(fallTarget ? [] : [3, 4]);
    ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
  }
  if (linked) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e0daff';
    ctx.beginPath();
    ctx.moveTo(x + size - 18, y + 10);
    ctx.lineTo(x + size - 7, y + 10);
    ctx.lineTo(x + size - 12.5, y + 17);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Marcadores dimensionados em pixels de tela, inclusive no zoom mínimo. */
export function drawMovementCosts(
  ctx: CanvasRenderingContext2D,
  reachable: Iterable<ReachableCell>,
  cellSize: number,
  zoom: number,
  visible?: ReadonlySet<string>
) {
  const screenCell = cellSize * zoom;
  const fontSize = Math.min(12, Math.max(9.5, screenCell * 0.21)) / zoom;
  const margin = Math.min(4, screenCell * 0.055) / zoom;
  const pad = Math.min(3.5, screenCell * 0.075) / zoom;
  const height = Math.min(cellSize - margin * 2, fontSize + 3.4 / zoom);
  ctx.save();
  ctx.font = `700 ${fontSize}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const widths = new Map<number, number>();
  for (const cell of reachable) {
    // O custo não marca casas ocultas pela névoa.
    if (visible && !visible.has(cellKey(cell.x, cell.y))) continue;
    const text = String(cell.cost);
    const width = widths.get(cell.cost) ?? Math.min(cellSize - margin * 2, ctx.measureText(text).width + pad * 2);
    widths.set(cell.cost, width);
    const x = (cell.x + 1) * cellSize - margin - width;
    const y = (cell.y + 1) * cellSize - margin - height;
    ctx.fillStyle = 'rgba(10, 18, 30, 0.93)';
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 2.5 / zoom);
    ctx.fill();
    ctx.fillStyle = '#d8f1ff';
    ctx.fillText(text, x + width / 2, y + height / 2, width - pad * 1.15);
  }
  ctx.restore();
}
