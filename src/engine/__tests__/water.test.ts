import { describe, expect, it } from 'vitest';
import { Direction, type Board, type Character } from '../../types';
import { canPlaceCharacter, fallTerrainUnder } from '../geometry';
import { calculateReachableCells, findFreeMovePath } from '../movement';
import { hasCellLoS } from '../los';
import { linhaDeVisaoLivre } from '../vision';

const unit: Character = {
  id: 'nadador', name: 'Nadador', imageId: '', hpMax: 10, hpCurrent: 10,
  movement: 5, baseDamage: 1, weaponIds: [], position: { x: 0, y: 0 },
  facing: Direction.East, width: 1, height: 1,
};
const board: Board = {
  id: 'canal', width: 6, height: 1,
  terrain: { '1,0': 'water_1', '2,0': 'water_2', '3,0': 'water_3' },
};
const units = { [unit.id]: unit };

describe('Terrenos de água', () => {
  it('cobra 2 na água rasa como no difícil e 3 para nadar por casa na água 2', () => {
    const reachable = calculateReachableCells(board, units, unit);
    expect(reachable.get('1,0')?.cost).toBe(2);
    expect(reachable.get('2,0')?.cost).toBe(5);
    expect(reachable.get('2,0')?.path).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }]);
    const difficult = { ...board, terrain: { '1,0': 'difficult' } } as Board;
    expect(calculateReachableCells(difficult, units, unit).get('1,0')?.cost).toBe(2);
    expect(calculateReachableCells(board, units, { ...unit, movement: 4 }).has('2,0')).toBe(false);
  });

  it('bloqueia a entrada e a travessia de água 3, mesmo acima do orçamento tático', () => {
    const strong = { ...unit, movement: 20 };
    const deep = { x: 3, y: 0 };
    const otherSide = { x: 4, y: 0 };
    expect(calculateReachableCells(board, units, strong).has('3,0')).toBe(false);
    expect(calculateReachableCells(board, units, strong).has('4,0')).toBe(false);
    expect(findFreeMovePath(board, units, strong, deep)).toBeNull();
    expect(findFreeMovePath(board, units, strong, otherSide)).toBeNull();
    expect(canPlaceCharacter(board, units, deep, 1, 1, unit.id)).toBe(false);
    expect(canPlaceCharacter(board, units, deep, 1, 1, unit.id, { allowFallTerrain: 'water_3' as const })).toBe(true);
  });

  it('aplica a maior penalidade do footprint, sem duplicar custos de nado', () => {
    const map: Board = { id: 'lago', width: 6, height: 6, terrain: { '2,2': 'water_1', '2,3': 'water_2', '3,4': 'water_3' } };
    const giant: Character = { ...unit, width: 2, height: 2, position: { x: 0, y: 2 } };
    const reachable = calculateReachableCells(map, { [giant.id]: giant }, giant);
    expect(reachable.get('1,2')?.cost).toBe(3);
    expect(reachable.has('2,3')).toBe(false);
    expect(canPlaceCharacter(map, {}, { x: 2, y: 3 }, 2, 2)).toBe(false);
  });

  it('permite só um passo legal para sair de água 3, com o custo de todo o deslocamento', () => {
    const fallen: Character = { ...unit, position: { x: 3, y: 0 } };
    expect(fallTerrainUnder(board, fallen)).toBe('water_3');
    const exits = calculateReachableCells(board, { [fallen.id]: fallen }, fallen);
    expect([...exits.keys()].sort()).toEqual(['2,0', '4,0']);
    expect(exits.get('4,0')?.cost).toBe(5);
    expect(exits.get('2,0')?.cost).toBe(5);
    const lowMovement = calculateReachableCells(board, {}, { ...fallen, movement: 2 });
    expect([...lowMovement.keys()]).toEqual(['4,0']); // não tem custo suficiente para sair nadando
  });

  it('não permite que a queda ignore paredes ou outras unidades', () => {
    const occupant: Character = { ...unit, id: 'aliado', position: { x: 3, y: 0 } };
    const fall = { allowFallTerrain: 'water_3' as const };
    expect(canPlaceCharacter(board, { aliado: occupant }, occupant.position!, 1, 1, unit.id, fall)).toBe(false);
    const withWall: Board = { ...board, terrain: { ...board.terrain, '4,0': 'impassable' } };
    expect(canPlaceCharacter(withWall, units, { x: 3, y: 0 }, 2, 1, unit.id, fall)).toBe(false);
  });

  it('trata água profunda como barreira de movimento, não como parede para visão', () => {
    expect(hasCellLoS(board, { x: 0, y: 0 }, { x: 5, y: 0 })).toBe(true);
    expect(linhaDeVisaoLivre(board, { x: 0, y: 0 }, { x: 5, y: 0 })).toBe(true);
  });
});
