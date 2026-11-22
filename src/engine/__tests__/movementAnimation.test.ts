import { describe, expect, it } from 'vitest';
import type { Board, Character } from '../../types';
import { Direction } from '../../types';
import { calculateReachableCells, findFreeMovePath } from '../movement';
import { movementStepDuration, sampleMovementFrame } from '../movementAnimation';
import { calcularVisaoDaUnidade } from '../vision';

const character: Character = {
  id: 'explorador',
  name: 'Explorador',
  imageId: '',
  hpMax: 10,
  hpCurrent: 10,
  movement: 8,
  baseDamage: 1,
  weaponIds: [],
  position: { x: 1, y: 3 },
  facing: Direction.East,
  width: 1,
  height: 1,
};

const board: Board = {
  id: 'passagem',
  width: 10,
  height: 8,
  terrain: {
    '4,0': 'impassable',
    '4,1': 'impassable',
    '4,2': 'impassable',
    '4,3': 'impassable',
    '4,4': 'impassable',
    '4,5': 'impassable',
    '4,6': 'impassable',
  },
};

const path = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 2 }, { x: 3, y: 3 }];
const step = movementStepDuration(path.length);

describe('Animação de caminhada', () => {
  it('percorre todas as casas da rota, sem cortar uma curva', () => {
    expect(path.map((_, i) => sampleMovementFrame(path, i * step)?.position)).toEqual(path);
    expect(sampleMovementFrame(path, 1.5 * step)?.position).toEqual({ x: 2.5, y: 1.5 });
    expect(sampleMovementFrame(path, 2.5 * step)?.position).toEqual({ x: 3, y: 2.5 });
    expect(sampleMovementFrame(path, 2.5 * step)?.finished).toBe(false);
  });

  it('usa a casa inteira mais próxima para a visão mesmo em passo diagonal', () => {
    expect(sampleMovementFrame(path, 1.25 * step)?.visionCell).toEqual(path[1]);
    expect(sampleMovementFrame(path, 1.5 * step)?.visionCell).toEqual(path[2]);
    expect(sampleMovementFrame(path, 1.75 * step)?.visionCell).toEqual(path[2]);
  });

  it('termina na última casa, inclusive com um quadro atrasado', () => {
    const destination = path[path.length - 1];
    expect(sampleMovementFrame(path, (path.length - 1) * step)?.finished).toBe(true);
    expect(sampleMovementFrame(path, 1e4)).toEqual({
      position: destination,
      visionCell: destination,
      finished: true,
    });
    expect(sampleMovementFrame([destination], 0)?.finished).toBe(true);
    expect(sampleMovementFrame([], 0)).toBeNull();
  });

  it('acelera trajetos mais longos e mantém a caminhada curta', () => {
    expect(step).toBeLessThanOrEqual(100);
    expect(movementStepDuration(21)).toBeLessThan(step);
    expect(movementStepDuration(21) * 20).toBeLessThanOrEqual(1000);
  });

  it('só revela além da parede quando a unidade chega a uma casa com linha de visão', () => {
    const dest = calculateReachableCells(board, { explorador: character }, character).get('6,3');
    expect(dest?.path).toContainEqual({ x: 4, y: 7 });
    const trajectory = dest!.path;
    const cells = trajectory.map((_, i) => sampleMovementFrame(trajectory, i * movementStepDuration(trajectory.length))!.visionCell);
    const views = cells.map((cell) => calcularVisaoDaUnidade(board, { ...character, position: cell }, 8));
    const gap = trajectory.findIndex(({ x, y }) => x === 4 && y === 7);
    expect(views[0].visible.has('6,3')).toBe(false);
    expect(views[gap].visible.has('5,7')).toBe(true);
    expect(views[gap + 1].visible.has('6,3')).toBe(true);
    expect(character.position).toEqual({ x: 1, y: 3 });
  });
});

describe('Rota visual do arrasto livre', () => {
  const origin = { ...character, movement: 1 };
  const actors = { explorador: origin };
  const to = { x: 6, y: 3 };

  it('contorna obstáculos sem alterar o limite de movimento tático', () => {
    expect(calculateReachableCells(board, actors, origin).has('6,3')).toBe(false);
    const trajectory = findFreeMovePath(board, actors, origin, to, 'alternating');
    expect(trajectory?.[0]).toEqual(origin.position);
    expect(trajectory?.[trajectory.length - 1]).toEqual(to);
    expect(trajectory).toContainEqual({ x: 4, y: 7 });
    expect(trajectory?.every(({ x, y }) => board.terrain[`${x},${y}`] !== 'impassable')).toBe(true);
  });

  it('não cria uma rota através de paredes, caixas ocupadas ou fora do mapa', () => {
    const sealedBoard = { ...board, terrain: { ...board.terrain, '4,7': 'impassable' } } as Board;
    expect(findFreeMovePath(sealedBoard, actors, origin, to)).toBeNull();
    expect(findFreeMovePath(board, actors, origin, { x: -1, y: 3 })).toBeNull();
    const other = { ...character, id: 'ocupante', position: to };
    expect(findFreeMovePath(board, { ...actors, ocupante: other }, origin, to)).toBeNull();
    expect(findFreeMovePath(board, actors, { ...origin, position: null }, to)).toBeNull();
  });
});
