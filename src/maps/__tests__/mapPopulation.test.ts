import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizarMonstro, converterMonstroParaTabuleiro } from '../../bestiary/bestiaryEngine';
import { createBlankMatchState } from '../../data/presets';
import { getFicha, parseMatchPayloadToAppState, saveMatchRecord } from '../../db/database';
import { canPlaceCharacter } from '../../engine/geometry';
import { criarFichaEmBranco, converterFichaParaTabuleiro } from '../../epitome/epitomeEngine';
import { useGameStore } from '../../store/useGameStore';
import { Direction, type Character } from '../../types';
import { boardDoMapa, normalizarCatalogoMapas, normalizarMapa } from '../mapEngine';
import { monsterChoice, povoarMapa } from '../mapPopulation';

vi.mock('../../db/database', async (load) => ({
  ...await load<typeof import('../../db/database')>(),
  getFicha: vi.fn(),
  checkStorageEstimate: vi.fn().mockResolvedValue({ usage: 0, quota: 0, percent: 0, warning: false }),
  saveMapCatalog: vi.fn().mockResolvedValue(undefined),
  saveMatchRecord: vi.fn().mockResolvedValue(undefined),
}));

const ficha = { ...criarFichaEmBranco(), id: 'vigia', nome: 'Vigia', nomeArma: 'Lança' };
const monstro = normalizarMonstro({ id: 'golem', nome: 'Golem', ajustes: { largura: 2, altura: 2, vida: 42, movimento: 4 } });
const npc = { id: 'npc-1', kind: 'npc' as const, sourceId: ficha.id, label: ficha.nome, x: 0, y: 0 };
const first = { id: 'mon-1', kind: 'monster' as const, sourceId: monstro.id, label: monstro.nome, x: 2, y: 2 };
const second = { ...first, id: 'mon-2', x: 5, y: 3 };
const store = useGameStore.getState;
const units = () => Object.values(store().appState.characters);
const cols = () => ({ fichas: [ficha], bestiary: { monsters: { [monstro.id]: monstro } }, arsenal: { weapons: {}, attacks: {} } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  const mapCatalog = normalizarCatalogoMapas({ maps: [
    { id: 'hall', nome: 'Salão', largura: 9, altura: 7, residents: [npc, first, second], fog: { mode: 'exploration', range: 6, locked: true } },
    { id: 'cave', nome: 'Caverna', largura: 8, altura: 6, terrain: { '1,3': 'water_3' },
      deepWaterLinks: { '1,3': { targetMapId: 'hall', arrival: { x: 2, y: 2 } } } },
  ] });
  const { fichas, bestiary, arsenal } = cols();
  useGameStore.setState({
    mapCatalog, activeMatchId: 'original', activeScreen: 'glossario_mapas', activeMapId: 'hall',
    fichasList: fichas, bestiaryCatalog: bestiary, arsenalCatalog: arsenal,
    appState: { ...createBlankMatchState('Salão'), board: boardDoMapa(mapCatalog.maps.hall) },
  });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  useGameStore.setState(useGameStore.getInitialState(), true);
});

const copied = (label: string) => units().filter((unit) => unit.name === label);
const pos = (id: string) => store().appState.characters[id]?.position;

function inHall() { store().setActiveScreen('tabuleiro'); }

function prepareFall() {
  const map = store().mapCatalog.maps.cave;
  const traveler: Character = {
    id: 'heroi', name: 'Herói', imageId: '', hpMax: 10, hpCurrent: 10, movement: 5, baseDamage: 2,
    width: 1, height: 1, weaponIds: [], position: { x: 0, y: 3 }, facing: Direction.East, mapId: map.id,
  };
  useGameStore.setState({ activeMapId: map.id, appState: { ...store().appState, board: boardDoMapa(map), characters: { [traveler.id]: traveler } } });
  return traveler;
}

describe('Povoamento do mapa', () => {
  it('mantém entradas distintas da mesma fonte e deixa pontos fora do mapa editáveis', () => {
    const map = normalizarMapa({ largura: 4, altura: 4, residents: [npc, first, second, second, { ...npc, id: 'fração', x: 1.5 }, { ...npc, id: 'bad', kind: 'other' }] });
    expect(map.residents).toEqual([npc, first, second]);
    expect(normalizarMapa({ id: 'legado' }).residents).toEqual([]);
    expect(normalizarMapa(JSON.parse(JSON.stringify(map))).residents).toEqual(map.residents);
  });

  it('abre o mapa atual com cópias independentes das Fichas e do Bestiário, incluindo ataques', () => {
    inHall();
    const state = store().appState;
    const [vigia] = copied(ficha.nome);
    const [one, two] = copied(monstro.nome);
    const originalFicha = converterFichaParaTabuleiro(ficha).character;
    const originalMonstro = converterMonstroParaTabuleiro(monstro).character;
    expect(vigia).toMatchObject({ position: { x: 0, y: 0 }, hpMax: originalFicha.hpMax, baseDamage: originalFicha.baseDamage });
    expect(vigia.fichaId).toBeUndefined();
    expect(one).toMatchObject({ position: { x: 2, y: 2 }, hpMax: originalMonstro.hpMax, movement: originalMonstro.movement, width: 2, height: 2 });
    expect(two.position).toEqual({ x: 5, y: 3 });
    expect(new Set([vigia.id, one.id, two.id]).size).toBe(3);
    expect(one.weaponIds[0]).not.toBe(two.weaponIds[0]);
    for (const unit of [vigia, one, two]) {
      expect(unit.weaponIds.length).toBeGreaterThan(0);
      expect(state.weapons[unit.weaponIds[0]].attackIds.every((id) => !!state.attacks[id])).toBe(true);
    }
    expect(state.history.past).toHaveLength(0);
    store().applyDamage(vigia.id, 1);
    expect(getFicha).not.toHaveBeenCalled();
    expect(store().fichasList[0]).toBe(ficha);
  });

  it('preserva dano, posição e exclusão no retorno, mesmo sem colocações globais', () => {
    inHall();
    const [dead, removed] = copied(monstro.nome);
    store().applyDamage(dead.id, 42);
    store().placeCharacter(dead.id, { x: 3, y: 1 });
    store().deleteCharacter(removed.id);
    store().switchMap('cave');
    expect(pos(dead.id)).toBeNull();
    const hall = store().mapCatalog.maps.hall;
    expect(hall.placements[dead.id]).toBeUndefined();
    // Mover a entrada inicial e apagar outra não movem nem removem as cópias em jogo.
    store().upsertMap({ ...hall, residents: [{ ...first, x: 7, y: 5 }, second] });
    store().switchMap('hall');
    const [only] = copied(monstro.nome);
    expect(only.id).toBe(dead.id);
    expect(copied(monstro.nome)).toHaveLength(1);
    expect(only.hpCurrent).toBe(0);
    expect(only.position).toEqual({ x: 3, y: 1 });
    expect(store().appState.characters[removed.id]).toBeUndefined();
    expect(copied(ficha.nome)).toHaveLength(1);
    store().setActiveScreen('home');
    inHall();
    expect(units()).toHaveLength(2);
  });

  it('exporta o controle de entradas usadas e não recria uma unidade excluída em retomadas', async () => {
    inHall();
    store().deleteCharacter(copied(ficha.nome)[0].id);
    store().switchMap('cave');
    const saved = store().appState;
    const imported = await parseMatchPayloadToAppState(JSON.parse(JSON.stringify({
      ...saved, characters: Object.values(saved.characters), weapons: Object.values(saved.weapons), attacks: Object.values(saved.attacks), images: [],
    })));
    await store().loadMatchState('restaurada', saved.matchName, imported);
    store().switchMap('hall');
    expect(copied(ficha.nome)).toHaveLength(0);
    expect(copied(monstro.nome).map((u) => u.position)).toEqual([{ x: 2, y: 2 }, { x: 5, y: 3 }]);
  });

  it('cria unidades novas para uma nova partida sem alterar o modelo nem misturar IDs', async () => {
    inHall();
    const oldIds = units().map((u) => u.id);
    store().applyDamage(copied(monstro.nome)[0].id, 40);
    await store().createNewMatch('Outra sessão', 4, 4, false, 'hall');
    expect(saveMatchRecord).toHaveBeenCalledWith('original', 'Salão', expect.objectContaining({ mapPopulation: expect.any(Object) }));
    expect(store().appState.board).toMatchObject({ id: 'hall', width: 9, height: 7 });
    expect(store().appState.settings.fogMode).toBe('exploration');
    expect(copied(monstro.nome).every((u) => u.hpCurrent === 42)).toBe(true);
    expect(units().every((u) => !oldIds.includes(u.id))).toBe(true);
    const target = store().mapCatalog.maps.hall;
    await store().createNewMatch('Limpo', 4, 4);
    expect(store().activeMapId).toBeNull();
    store().switchMap('hall');
    expect(store().appState.board).toMatchObject({ width: 9, height: 7 });
    expect(store().mapCatalog.maps.hall).toEqual(target);
  });

  it('considera as unidades iniciais ao cair em um mapa ainda não visitado', () => {
    const traveler = prepareFall();
    expect(store().fallIntoTerrain(traveler.id, { x: 1, y: 3 }, 'water_3')).toBe(true);
    expect(copied(monstro.nome)[0].position).toEqual({ x: 2, y: 2 });
    expect(pos(traveler.id)).not.toEqual({ x: 2, y: 2 });
    const state = store().appState;
    expect(canPlaceCharacter(state.board, state.characters, pos(traveler.id)!, 1, 1, traveler.id)).toBe(true);
  });

  it('não efetiva o povoamento se a chegada por queda for abortada', () => {
    const traveler = prepareFall();
    const hall = store().mapCatalog.maps.hall;
    const slots = [first, second, { ...first, id: 'mon-3' }, { ...first, id: 'mon-4' }].map((entry, index) => ({
      ...entry, x: (index % 2) * 2, y: Math.floor(index / 2) * 2,
    }));
    store().upsertMap({ ...hall, largura: 4, altura: 4, residents: slots });
    const before = store().appState;
    expect(store().fallIntoTerrain(traveler.id, { x: 1, y: 3 }, 'water_3')).toBe(false);
    expect(store().activeMapId).toBe('cave');
    expect(store().appState).toBe(before);
    expect(copied(monstro.nome)).toHaveLength(0);
    store().upsertMap({ ...store().mapCatalog.maps.hall, residents: slots.slice(0, -1) });
    expect(store().fallIntoTerrain(traveler.id, { x: 1, y: 3 }, 'water_3')).toBe(true);
    expect(copied(monstro.nome)).toHaveLength(3);
    expect(pos(traveler.id)).toEqual({ x: 2, y: 2 });
  });

  it('usa a largura e a altura personalizadas do Bestiário para povoar a área inteira', () => {
    const monstroEditado = { ...monstro, ajustes: { ...monstro.ajustes, largura: 3, altura: 1 } };
    const map = normalizarMapa({ id: 'retangular', largura: 8, altura: 4, residents: [first, { ...second, x: 5, y: 2 }] });
    const sources = { ...cols(), bestiary: { monsters: { [monstroEditado.id]: monstroEditado } } };
    expect(monsterChoice(monstroEditado)).toMatchObject({ width: 3, height: 1 });
    let id = 0;
    const { state, report } = povoarMapa({ ...createBlankMatchState(), board: boardDoMapa(map) }, map, sources, () => `token${++id}`);
    expect(report).toEqual({ added: 2, moved: 0, reserve: 0, missing: 0 });
    expect(state.characters.token2).toMatchObject({ width: 3, height: 1, position: { x: 5, y: 2 } });
  });

  it('prioriza os lugares demarcados válidos antes de buscar alternativas para os bloqueados', () => {
    const map = normalizarMapa({
      id: 'blocked', largura: 4, altura: 4, terrain: { '1,1': 'impassable' },
      residents: [{ ...npc, x: 1, y: 1 }, { ...first, x: 0, y: 0 }, { ...second, x: 2, y: 0 }],
    });
    let count = 0;
    const { state, report } = povoarMapa({ ...createBlankMatchState(), board: boardDoMapa(map) }, map, cols(), () => `token${++count}`);
    // A área do primeiro monstro está bloqueada; a do segundo, não.
    expect(state.characters.token3.position).toEqual({ x: 2, y: 0 });
    expect(state.characters.token1.position).toEqual({ x: 0, y: 0 });
    expect(state.characters.token2.position).toEqual({ x: 0, y: 2 });
    expect(report).toEqual({ added: 3, moved: 2, reserve: 0, missing: 0 });
  });

  it('avisa sobre falta de espaço ou de origem e não sobrepõe criaturas', () => {
    const map = normalizarMapa({ id: 'locked', largura: 4, altura: 4, residents: [first, { ...npc, sourceId: 'apagado' }],
      terrain: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`${i % 4},${Math.floor(i / 4)}`, 'water_3'])) });
    const { state, report } = povoarMapa({ ...createBlankMatchState(), board: boardDoMapa(map) }, map, cols(), () => 'token');
    expect(report).toEqual({ added: 1, moved: 0, reserve: 1, missing: 1 });
    expect(state.characters.token.position).toBeNull();
    expect(povoarMapa(state, map, cols(), () => 'token2').state).toBe(state);
  });
});
