import {
  Board,
  Character,
  DiagonalRule,
  ReachableCell,
} from '../types';
import {
  canPlaceCharacter,
  cellKey,
  getOccupiedCells,
  getTerrainAt,
  GridPoint,
  fallTerrainUnder,
} from './geometry';
import { blocksMovement, TERRAIN_EXTRA } from './terrain';

const NEIGHBOR_DELTAS: Array<{ dx: number; dy: number; isDiagonal: boolean }> = [
  { dx: 0, dy: -1, isDiagonal: false },
  { dx: 1, dy: 0, isDiagonal: false },
  { dx: 0, dy: 1, isDiagonal: false },
  { dx: -1, dy: 0, isDiagonal: false },
  { dx: 1, dy: -1, isDiagonal: true },
  { dx: 1, dy: 1, isDiagonal: true },
  { dx: -1, dy: 1, isDiagonal: true },
  { dx: -1, dy: -1, isDiagonal: true },
];

interface SearchNode {
  x: number;
  y: number;
  cost: number;
  priority: number;
  diagCount: number;
  path: GridPoint[];
}

/**
 * Calcula todos os quadrados alcançáveis por um personagem usando busca em largura
 * ponderada por custo (Dijkstra/BFS com custo de terreno), respeitando:
 * - Obstáculos impassáveis (bloqueiam passagem, inclusive aperto diagonal duplo)
 * - Difícil e água rasa (+1), nado (+2) e água profunda (não permite entrar)
 * - Outros personagens (não podem ser atravessados)
 * - Criaturas grandes (verifica toda a área width × height em cada passo)
 * - Regra diagonal: 1 quadrado (Chebyshev) ou Alternada 1-2-1-2
 */
export function calculateReachableCells(
  board: Board,
  characters: Record<string, Character>,
  character: Character,
  diagonalRule: DiagonalRule = 'chebyshev'
): Map<string, ReachableCell> {
  return searchMovement(board, characters, character, diagonalRule, character.movement);
}

/**
 * O arrasto livre continua sem limite de deslocamento. Quando há uma rota
 * caminhável, usa-a para animar; quando não há, o arrasto é só reposicionamento.
 */
export function findFreeMovePath(
  board: Board,
  characters: Record<string, Character>,
  character: Character,
  destination: GridPoint,
  diagonalRule: DiagonalRule = 'chebyshev'
): GridPoint[] | null {
  if (!character.position || !canPlaceCharacter(
    board, characters, destination, character.width, character.height, character.id
  )) return null;

  return searchMovement(board, characters, character, diagonalRule, Infinity, destination)
    .get(cellKey(destination.x, destination.y))?.path ?? null;
}

function searchMovement(
  board: Board,
  characters: Record<string, Character>,
  character: Character,
  diagonalRule: DiagonalRule,
  maxMove: number,
  destination?: GridPoint
): Map<string, ReachableCell> {
  const result = new Map<string, ReachableCell>();
  if (!character.position || maxMove <= 0) return result;

  const start = character.position;
  // Uma queda sem ligação deixa a unidade na casa da queda. A saída tática
  // é apenas para uma casa adjacente legal e consome todo o deslocamento.
  const escapingFallTerrain = !destination && fallTerrainUnder(board, character);
  if (destination && start.x === destination.x && start.y === destination.y) return result;
  // Busca com um alvo conhecido: A* com um limite inferior do custo (cada passo
  // custa ao menos 1). Sem alvo a heurística vale 0: é a busca original por alcance.
  const heuristic = (x: number, y: number) => destination
    ? Math.max(Math.abs(destination.x - x), Math.abs(destination.y - y))
    : 0;

  // Pré-calcula quadrados ocupados por outros personagens para checagem O(1)
  const occupiedByOthers = new Set<string>();
  for (const other of Object.values(characters)) {
    if (!other.position || other.id === character.id) continue;
    for (const c of getOccupiedCells(other.position, other.width, other.height)) {
      occupiedByOthers.add(cellKey(c.x, c.y));
    }
  }

  const isFootprintValid = (px: number, py: number): boolean => {
    if (
      px < 0 ||
      py < 0 ||
      px + character.width > board.width ||
      py + character.height > board.height
    ) {
      return false;
    }
    for (let i = 0; i < character.width; i++) {
      for (let j = 0; j < character.height; j++) {
        const cx = px + i;
        const cy = py + j;
        if (blocksMovement(getTerrainAt(board, cx, cy))) return false;
        if (occupiedByOthers.has(cellKey(cx, cy))) return false;
      }
    }
    return true;
  };

  const getFootprintTerrainPenalty = (px: number, py: number): number => {
    let extra = 0;
    for (let i = 0; i < character.width; i++) {
      for (let j = 0; j < character.height; j++) {
        // Usa a maior penalidade na área, sem multiplicá-la pelo tamanho da criatura.
        extra = Math.max(extra, TERRAIN_EXTRA[getTerrainAt(board, px + i, py + j)] ?? 0);
      }
    }
    return extra;
  };

  // No modo alternado 1-2-1-2, a paridade de diagonais importa para transições futuras
  const bestState = new Map<string, number>();
  const queue: SearchNode[] = [
    {
      x: start.x,
      y: start.y,
      cost: 0,
      priority: heuristic(start.x, start.y),
      diagCount: 0,
      path: [{ x: start.x, y: start.y }],
    },
  ];
  bestState.set(`${start.x},${start.y},0`, 0);

  while (queue.length > 0) {
    // Empates da busca com alvo priorizam avançar em direção a ele. Sem alvo
    // a ordem de exploração original é preservada (inclusive no caminho exibido).
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      const a = queue[i];
      const b = queue[bestIdx];
      if (a.priority < b.priority || (destination && a.priority === b.priority && a.cost > b.cost)) {
        bestIdx = i;
      }
    }
    const current = queue.splice(bestIdx, 1)[0];
    if (destination && current.x === destination.x && current.y === destination.y) {
      result.set(cellKey(current.x, current.y), {
        x: current.x, y: current.y, cost: current.cost, path: current.path,
      });
      return result;
    }

    for (const delta of NEIGHBOR_DELTAS) {
      const nx = current.x + delta.dx;
      const ny = current.y + delta.dy;

      if (!isFootprintValid(nx, ny)) continue;

      // Em movimento diagonal, impede atravessar quina fechada por dois obstáculos adjacentes
      if (delta.isDiagonal) {
        const orthoAValid = isFootprintValid(nx, current.y);
        const orthoBValid = isFootprintValid(current.x, ny);
        if (!orthoAValid && !orthoBValid) {
          continue;
        }
      }

      const nextDiagCount = delta.isDiagonal ? current.diagCount + 1 : current.diagCount;
      let baseStepCost = 1;
      if (delta.isDiagonal && diagonalRule === 'alternating') {
        baseStepCost = nextDiagCount % 2 === 0 ? 2 : 1;
      }

      const terrainExtra = getFootprintTerrainPenalty(nx, ny);
      const cost = current.cost + baseStepCost + terrainExtra;
      if (cost > maxMove) continue;
      const nextCost = escapingFallTerrain ? maxMove : cost;

      const parity = diagonalRule === 'alternating' ? nextDiagCount % 2 : 0;
      const stateKey = `${nx},${ny},${parity}`;
      const prevBestForState = bestState.get(stateKey);
      if (prevBestForState !== undefined && prevBestForState <= nextCost) {
        continue;
      }
      bestState.set(stateKey, nextCost);

      const nextPath = [...current.path, { x: nx, y: ny }];
      const cellId = cellKey(nx, ny);
      if (!destination && !(nx === start.x && ny === start.y)) {
        const existing = result.get(cellId);
        if (!existing || nextCost < existing.cost) {
          result.set(cellId, {
            x: nx,
            y: ny,
            cost: nextCost,
            path: nextPath,
          });
        }
      }

      if (escapingFallTerrain) continue;
      queue.push({
        x: nx,
        y: ny,
        cost: nextCost,
        priority: nextCost + heuristic(nx, ny),
        diagCount: nextDiagCount,
        path: nextPath,
      });
    }
  }

  // Validação de segurança final com canPlaceCharacter
  for (const [k, cell] of result.entries()) {
    if (
      !canPlaceCharacter(
        board,
        characters,
        { x: cell.x, y: cell.y },
        character.width,
        character.height,
        character.id
      )
    ) {
      result.delete(k);
    }
  }

  return result;
}
