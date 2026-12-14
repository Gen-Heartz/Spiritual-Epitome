import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBlankMatchState } from '../../data/presets';
import { parseMatchPayloadToAppState } from '../../db/database';
import { canPlaceCharacter, fallTerrainUnder } from '../../engine/geometry';
import { hasCellLoS } from '../../engine/los';
import { calculateReachableCells, findFreeMovePath } from '../../engine/movement';
import { useGameStore } from '../../store/useGameStore';
import { Direction, type Character } from '../../types';
import { boardDoMapa, componenteDeMapas, fallLinkAt, normalizarCatalogoMapas, normalizarMapa, validMapAnchor } from '../mapEngine';

vi.mock('../../db/database', async (load) => ({
  ...await load<typeof import('../../db/database')>(),
  saveMapCatalog: vi.fn().mockResolvedValue(undefined),
  saveMatchRecord: vi.fn().mockResolvedValue(undefined),
  checkStorageEstimate: vi.fn().mockResolvedValue({ usage: 0, quota: 0, percent: 0, warning: false }),
}));

const at = { x: 2, y: 2 };
const local = { x: 4, y: 3 };
const arrival = { x: 6, y: 4 };
const pitLink = { targetMapId: 'subsolo', arrival };
const npc: Character = {
  id: 'vigia', name: 'Vigia', imageId: '', hpCurrent: 20, hpMax: 20, movement: 5,
  baseDamage: 1, weaponIds: [], position: { x: 1, y: 2 }, facing: Direction.East,
  width: 1, height: 1, mapId: 'patio',
};
const store = useGameStore.getState;
const patio = () => store().mapCatalog.maps.patio;
const position = () => store().appState.characters.vigia.position;
const fall = (cell = at) => store().fallIntoTerrain(npc.id, cell, 'pit');

beforeEach(() => {
  vi.useFakeTimers();
  const mapCatalog = normalizarCatalogoMapas({ maps: [
    {
      id: 'patio', largura: 10, altura: 8, terrain: { '2,2': 'pit', '4,3': 'pit', '8,3': 'water_3' },
      pitLinks: { '2,2': pitLink }, deepWaterLinks: { '8,3': 'reservatorio' },
    },
    {
      id: 'subsolo', largura: 9, altura: 7,
      fog: { mode: 'exploration', range: 3, locked: true },
      stairs: [{ id: 'saída', ...arrival, direction: 'up', targetMapId: 'patio' }],
      spawnPoints: [{ id: 'entrada', label: 'Entrada', x: 1, y: 4 }], defaultSpawnId: 'entrada',
    },
    { id: 'reservatorio' },
  ] });
  useGameStore.setState({
    mapCatalog, activeMapId: 'patio', activeScreen: 'tabuleiro', activeMatchId: 'teste-buraco',
    appState: { ...createBlankMatchState(), board: boardDoMapa(mapCatalog.maps.patio), characters: { [npc.id]: npc } },
  });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  useGameStore.setState(useGameStore.getInitialState(), true);
});

describe('Buracos e ligações de queda', () => {
  it('normaliza terreno e ligações em separado, sem alterar o formato antigo da água', async () => {
    const map = normalizarMapa({
      ...patio(),
      pitLinks: { '2,2': pitLink, '4,3': { targetMapId: 'patio' }, '8,3': pitLink, '5,2': pitLink },
      deepWaterLinks: { '2,2': 'reservatorio', '8,3': 'reservatorio' },
    });
    expect(map.pitLinks).toEqual({ '2,2': pitLink });
    expect(map.deepWaterLinks).toEqual({ '8,3': { targetMapId: 'reservatorio', arrival: null } });
    const catalog = normalizarCatalogoMapas(JSON.parse(JSON.stringify(store().mapCatalog)));
    expect(fallLinkAt(catalog.maps.patio, '2,2')).toEqual(pitLink);
    expect(componenteDeMapas(catalog, 'subsolo').map((m) => m.id).sort()).toEqual(['patio', 'reservatorio', 'subsolo']);
    const board = boardDoMapa(map);
    const loaded = await parseMatchPayloadToAppState({
      version: '1.0', exportedAt: '', board, combat: store().appState.combat,
      characters: [], weapons: [], attacks: [], images: [],
    });
    expect(loaded.board.terrain['2,2']).toBe('pit');
  });

  it('bloqueia caminhada, arrasto, spawn e chegada no buraco, mas não bloqueia a visão', () => {
    const { board, characters } = store().appState;
    expect(hasCellLoS(board, npc.position!, { x: 3, y: 2 })).toBe(true);
    expect(calculateReachableCells(board, characters, npc).has('2,2')).toBe(false);
    expect(findFreeMovePath(board, characters, npc, at)).toBeNull();
    expect(canPlaceCharacter(board, characters, at, 1, 1, npc.id)).toBe(false);
    // A âncora pode estar em solo firme e ainda assim parte do token cairia no buraco.
    expect(canPlaceCharacter(board, characters, { x: 1, y: 2 }, 2, 1, npc.id)).toBe(false);
    expect(validMapAnchor(patio(), at)).toBe(false);
    expect(store().placeCharacter(npc.id, at)).toBe(false);
    expect(store().fallIntoTerrain(npc.id, at, 'water_3')).toBe(false);
    expect(position()).toEqual(npc.position);
  });

  it('transfere só a unidade em queda para a casa configurada, sem acionar a escada de chegada', () => {
    store().upsertCharacter({ ...npc, id: 'outro', position: { x: 2, y: 1 } });
    expect(fall()).toBe(true);
    expect(store().activeMapId).toBe('subsolo');
    expect(position()).toEqual(arrival);
    expect(store().appState.characters.outro).toMatchObject({ mapId: 'patio', position: null });
    expect(store().appState.settings).toMatchObject({ fogMode: 'exploration', fogGlobalRange: 3, fogLocked: true });
  });

  it('cai perto do destino ocupado; se não houver área livre, mantém o mapa e a unidade', () => {
    const subsolo = store().mapCatalog.maps.subsolo;
    const terrain = Object.fromEntries(Array.from({ length: subsolo.largura * subsolo.altura }, (_, i) =>
      [`${i % subsolo.largura},${Math.floor(i / subsolo.largura)}`, 'pit' as const]));
    store().upsertMap({ ...subsolo, terrain });
    const before = store().appState;
    expect(fall()).toBe(false);
    expect(store().appState).toBe(before);
    expect(store().activeMapId).toBe('patio');
    delete terrain['5,3'];
    store().upsertMap({ ...subsolo, terrain });
    expect(fall()).toBe(true);
    expect(position()).toEqual({ x: 5, y: 3 });
  });

  it('usa o spawn padrão se a ligação do buraco não tiver coordenada', () => {
    store().upsertMap({ ...patio(), pitLinks: { '2,2': { ...pitLink, arrival: null } } });
    expect(fall()).toBe(true);
    expect(position()).toEqual({ x: 1, y: 4 });
  });

  it('a queda local consome toda a caminhada para sair e pode ser desfeita', () => {
    expect(fall(local)).toBe(true);
    const { board, characters } = store().appState;
    const fallen = characters[npc.id];
    expect(position()).toEqual(local);
    expect(fallTerrainUnder(board, fallen)).toBe('pit');
    const exits = calculateReachableCells(board, characters, fallen);
    expect(exits.size).toBeGreaterThan(0);
    expect([...exits.values()].every(({ cost, x, y }) => cost === npc.movement && Math.max(Math.abs(x - local.x), Math.abs(y - local.y)) === 1)).toBe(true);
    store().undo();
    expect(position()).toEqual(npc.position);
    store().redo();
    expect(position()).toEqual(local);
    store().switchMap('subsolo');
    store().switchMap('patio');
    expect(position()).toEqual(local);
  });

  it('limpa a ligação ao repintar ou excluir o destino e restaura o ponto com desfazer', () => {
    store().applyTerrainChanges({ '2,2': 'water_3' });
    expect(patio().pitLinks).toEqual({});
    expect(fallLinkAt(patio(), '2,2')).toBeUndefined();
    store().undo();
    expect(fallLinkAt(patio(), '2,2')).toEqual(pitLink);
    store().redo();
    expect(fallLinkAt(patio(), '2,2')).toBeUndefined();
    store().undo();
    const copyId = store().duplicateMap('patio')!;
    expect(store().mapCatalog.maps[copyId]).toMatchObject({ terrain: patio().terrain, pitLinks: {} });
    store().deleteMap('subsolo');
    expect(patio().pitLinks).toEqual({});
    expect(patio().terrain['2,2']).toBe('pit');
    expect(patio().deepWaterLinks?.['8,3'].targetMapId).toBe('reservatorio');
  });
});
