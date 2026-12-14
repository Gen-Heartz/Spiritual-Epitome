import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBlankMatchState } from '../../data/presets';
import { getFicha, saveMapCatalog } from '../../db/database';
import { canPlaceCharacter } from '../../engine/geometry';
import { criarFichaEmBranco } from '../../epitome/epitomeEngine';
import { useGameStore } from '../../store/useGameStore';
import { Direction, type Character, type TerrainType } from '../../types';
import { boardDoMapa, normalizarCatalogoMapas, normalizarMapa, spawnPointDoMapa, validMapAnchor } from '../mapEngine';

vi.mock('../../db/database', async (load) => ({
  ...await load<typeof import('../../db/database')>(),
  getFicha: vi.fn(),
  saveMapCatalog: vi.fn().mockResolvedValue(undefined),
  saveMatchRecord: vi.fn().mockResolvedValue(undefined),
}));

const unit = (id: string, data: Partial<Character> = {}): Character => ({
  id, name: id, imageId: '', hpCurrent: 10, hpMax: 10, movement: 5, baseDamage: 3, width: 1, height: 1,
  facing: Direction.South, weaponIds: [], position: null, mapId: 'cais', ...data,
});
const entry = { id: 'portao', label: 'Portão', x: 4, y: 3 };
const shore = { id: 'cais', label: 'Cais', x: 6, y: 2 };
const drop = { x: 6, y: 4 };
const link = { targetMapId: 'gruta', arrival: drop };
const legacyLink = { targetMapId: 'gruta', arrival: null };
const store = useGameStore.getState;
const position = (id: string) => store().appState.characters[id].position;
const currentMap = () => store().mapCatalog.maps[store().activeMapId!];

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  const mapCatalog = normalizarCatalogoMapas({ maps: [
    {
      id: 'cais', largura: 9, altura: 7,
      terrain: { '2,3': 'water_3', '3,3': 'water_3', '6,2': 'water_1', '0,0': 'impassable' },
      deepWaterLinks: { '2,3': link, '3,3': 'gruta' },
      spawnPoints: [entry, shore], defaultSpawnId: entry.id,
      stairs: [{ id: 'da-praia', x: 6, y: 2, targetMapId: 'gruta' }],
    },
    {
      id: 'gruta', largura: 9, altura: 7,
      stairs: [{ id: 'saida', x: drop.x, y: drop.y, targetMapId: 'cais' }],
      spawnPoints: [{ id: 'recepcao', label: 'Recepção', x: 2, y: 2 }], defaultSpawnId: 'recepcao',
      fog: { mode: 'exploration', range: 5, locked: true },
    },
  ] });
  useGameStore.setState({
    mapCatalog, activeMapId: 'cais', activeScreen: 'tabuleiro', activeMatchId: 'teste', placementRequest: null,
    appState: {
      ...createBlankMatchState(),
      board: boardDoMapa(mapCatalog.maps.cais),
      characters: {
        hero: unit('hero', { position: { x: 1, y: 3 } }),
        reserve: unit('reserve'),
        second: unit('second'),
      },
    },
  });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  useGameStore.setState(useGameStore.getInitialState(), true);
});

describe('Spawns de mapa', () => {
  it('normaliza marcadores antigos/novos, valida limites e mantém spawn separado do terreno', () => {
    const raw = {
      id: 'cais', largura: 6, altura: 6, terrain: { '4,3': 'water_3', '1,2': 'water_2' },
      spawnPoints: [
        { ...entry, label: '  Portão  ' }, { ...entry, id: 'outra' }, { ...entry, x: 0 },
        { ...shore }, { id: 'new', x: 1, y: 2, label: '' }, null, { id: 'float', x: 1.5, y: 1 },
      ], defaultSpawnId: shore.id,
    };
    const map = normalizarMapa(raw);
    expect(map.spawnPoints).toEqual([entry, { id: 'new', x: 1, y: 2, label: 'Spawn 2' }]);
    expect(map.defaultSpawnId).toBeNull();
    expect(validMapAnchor(map, entry)).toBe(false);
    expect(validMapAnchor(map, { x: 1, y: 2 })).toBe(true);
    expect(validMapAnchor(map, shore)).toBe(false);
    expect(map.terrain).toEqual(raw.terrain);
    expect(normalizarMapa({ id: 'antigo' }).spawnPoints).toEqual([]);
  });

  it('usa o padrão, permite escolher outro ponto e mantém a colocação sem spawn disponível', () => {
    expect(store().autoPlaceCharacter('reserve')).toBe(true);
    expect(position('reserve')).toEqual({ x: entry.x, y: entry.y });
    expect(store().autoPlaceCharacter('second', shore.id)).toBe(true);
    expect(position('second')).toEqual({ x: shore.x, y: shore.y });
    expect(store().activeMapId).toBe('cais'); // Colocar no spawn não aciona a escada da casa.
    store().removeCharacterFromBoard('second');
    expect(store().autoPlaceCharacter('second', null)).toBe(true);
    expect(position('second')).toEqual({ x: 1, y: 0 }); // (0, 0) é obstáculo.
  });

  it('procura área livre para toda a unidade quando o spawn está ocupado', () => {
    const map = currentMap();
    store().upsertMap({ ...map, terrain: { ...map.terrain, '5,3': 'water_3' } });
    store().upsertCharacter(unit('grande', { width: 2, height: 2 }));
    expect(store().autoPlaceCharacter('reserve', entry.id)).toBe(true);
    expect(store().autoPlaceCharacter('grande', entry.id)).toBe(true);
    const pos = position('grande')!;
    expect(Math.max(Math.abs(pos.x - entry.x), Math.abs(pos.y - entry.y))).toBe(1);
    expect(canPlaceCharacter(store().appState.board, store().appState.characters, pos, 2, 2, 'grande')).toBe(true);
    expect(store().toastMessage).toContain('perto de "Portão"');
    store().removeCharacterFromBoard('grande');
    expect(store().autoPlaceCharacter('grande', 'removido')).toBe(false);
    expect(position('grande')).toBeNull();
  });

  it('oferece a escolha para cada ficha nova sem mover uma ficha já posicionada', async () => {
    const first = { ...criarFichaEmBranco(), id: 'ficha1', nome: 'Primeira' };
    const second = { ...criarFichaEmBranco(), id: 'ficha2', nome: 'Segunda' };
    vi.mocked(getFicha).mockImplementation(async (id) => id === first.id ? first : second);
    store().upsertCharacter(unit('hero', { fichaId: first.id, position: { x: 1, y: 3 } }));
    await store().sendFichasToBoard([first.id, second.id]);
    const [newId] = store().placementRequest!.characterIds;
    expect(store().placementRequest!.characterIds).toEqual([newId]);
    expect(store().appState.characters[newId].fichaId).toBe(second.id);
    expect(position(newId)).toBeNull();
    expect(position('hero')).toEqual({ x: 1, y: 3 });
    expect(store().autoPlaceCharacter(newId, shore.id)).toBe(true);
    expect(position(newId)).toEqual({ x: shore.x, y: shore.y });
    store().finishPlacementRequest();
    expect(store().placementRequest).toBeNull();
  });

  it('mantém o ponto padrão ao duplicar e remove pontos fora do mapa ao redimensionar', () => {
    const copyId = store().duplicateMap('cais')!;
    expect(spawnPointDoMapa(store().mapCatalog.maps[copyId])).toEqual(entry);
    expect(store().mapCatalog.maps[copyId].deepWaterLinks).toEqual({});
    store().resizeBoard(4, 4);
    expect(currentMap().spawnPoints).toEqual([]);
    expect(currentMap().defaultSpawnId).toBeNull();
    expect(saveMapCatalog).toHaveBeenLastCalledWith(store().mapCatalog);
  });
});

describe('Chegada da queda', () => {
  it('usa a casa de chegada da Água 3, sem acionar as escadas, e grava a chegada', () => {
    expect(store().fallIntoTerrain('hero', { x: 2, y: 3 }, 'water_3')).toBe(true);
    expect(store().activeMapId).toBe('gruta');
    expect(position('hero')).toEqual(drop);
    expect(store().appState.settings.fogMode).toBe('exploration');
    expect(currentMap().placements.hero).toEqual(drop);
    expect(store().mapCatalog.maps.cais.placements.hero).toBeUndefined();
    expect(saveMapCatalog).toHaveBeenLastCalledWith(store().mapCatalog);
  });

  it('permite uma ligação antiga sem coordenada e usa o spawn padrão do destino, quando definido', () => {
    expect(currentMap().deepWaterLinks?.['3,3']).toEqual(legacyLink);
    expect(store().fallIntoTerrain('hero', { x: 3, y: 3 }, 'water_3')).toBe(true);
    expect(position('hero')).toEqual({ x: 2, y: 2 });
  });

  it('busca uma área próxima se ocuparem a casa, sem levar outras unidades junto', () => {
    store().upsertMap({ ...store().mapCatalog.maps.gruta, placements: { guarda: drop } });
    store().upsertCharacter(unit('guarda', { mapId: 'gruta' }));
    expect(store().fallIntoTerrain('hero', { x: 2, y: 3 }, 'water_3')).toBe(true);
    expect(position('guarda')).toEqual(drop);
    expect(position('hero')).toEqual({ x: 5, y: 3 });
    expect(store().toastMessage).toContain('Ponto indisponível');
  });

  it('valida todas as casas da criatura ao registrar uma queda ligada', () => {
    const cave = store().mapCatalog.maps.gruta;
    store().upsertMap({ ...cave, terrain: { '7,4': 'water_3', '6,5': 'impassable' } });
    store().upsertCharacter(unit('hero', { width: 2, height: 2, position: { x: 0, y: 4 } }));
    expect(store().fallIntoTerrain('hero', { x: 2, y: 3 }, 'water_3')).toBe(true);
    expect(position('hero')).toEqual({ x: 5, y: 3 });
    expect(store().appState.board.terrain['7,4']).toBe('water_3');
    expect(canPlaceCharacter(store().appState.board, store().appState.characters, position('hero')!, 2, 2, 'hero')).toBe(true);
  });

  it('preserva as coordenadas de referência quando o destino encolhe e não transfere se não houver área livre', () => {
    const cave = store().mapCatalog.maps.gruta;
    const terrain = Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`${i % 4},${Math.floor(i / 4)}`, 'impassable' as TerrainType]));
    store().upsertMap({ ...cave, largura: 4, altura: 4, terrain });
    expect(store().fallIntoTerrain('hero', { x: 2, y: 3 }, 'water_3')).toBe(false);
    expect(store().activeMapId).toBe('cais');
    expect(position('hero')).toEqual({ x: 1, y: 3 });
    expect(currentMap().deepWaterLinks?.['2,3']).toEqual(link);
    store().upsertMap({ ...cave, largura: 4, altura: 4, terrain: {} });
    expect(store().fallIntoTerrain('hero', { x: 2, y: 3 }, 'water_3')).toBe(true);
    expect(position('hero')).toEqual({ x: 3, y: 3 });
  });

  it('desfazer/refazer a pintura restaura/remove a ligação com sua chegada, sem alterar outros links', () => {
    store().applyTerrainChanges({ '2,3': 'water_1' });
    expect(currentMap().deepWaterLinks).toEqual({ '3,3': legacyLink });
    store().undo();
    expect(currentMap().deepWaterLinks).toEqual({ '2,3': link, '3,3': legacyLink });
    store().redo();
    expect(currentMap().deepWaterLinks).toEqual({ '3,3': legacyLink });
    store().undo();
    store().deleteMap('gruta');
    expect(currentMap().deepWaterLinks).toEqual({});
    expect(store().appState.board.terrain['2,3']).toBe('water_3');
  });
});
