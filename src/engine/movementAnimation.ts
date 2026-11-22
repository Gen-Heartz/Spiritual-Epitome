import type { GridPoint } from './geometry';

const STEP_MS = 90;
const MIN_STEP_MS = 24;
const FAST_ROUTE_MS = 900;

/** Passos curtos são legíveis; caminhos compridos aceleram sem saltar curvas. */
export function movementStepDuration(pathLength: number): number {
  return Math.max(MIN_STEP_MS, Math.min(STEP_MS, FAST_ROUTE_MS / Math.max(1, pathLength - 1)));
}

export interface MovementFrame {
  /** Posição fracionária só para desenhar o token e seus indicadores. */
  position: GridPoint;
  /** Casa cujo centro está mais perto do token. LoS sempre usa casas inteiras. */
  visionCell: GridPoint;
  finished: boolean;
}

/** Amostra um trajeto sem modificar a posição lógica da unidade. */
export function sampleMovementFrame(path: readonly GridPoint[], elapsedMs: number): MovementFrame | null {
  if (!path.length) return null;
  const passo = Math.max(0, elapsedMs) / movementStepDuration(path.length);
  const ultimo = path.length - 1;
  if (passo >= ultimo) {
    return { position: path[ultimo], visionCell: path[ultimo], finished: true };
  }

  const index = Math.floor(passo);
  const origem = path[index];
  const destino = path[index + 1];
  const t = passo - index;
  const suave = t * t * (3 - 2 * t);
  return {
    position: {
      x: origem.x + (destino.x - origem.x) * suave,
      y: origem.y + (destino.y - origem.y) * suave,
    },
    visionCell: t < 0.5 ? origem : destino,
    finished: false,
  };
}
