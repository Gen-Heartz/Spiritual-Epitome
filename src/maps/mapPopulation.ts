import { calcularPerfilCombate, converterMonstroParaTabuleiro } from '../bestiary/bestiaryEngine';
import type { BestiaryCatalog, BestiaryMonster } from '../bestiary/bestiaryTypes';
import { canPlaceCharacter, type GridPoint } from '../engine/geometry';
import { converterFichaParaTabuleiro, sugerirEmblemaPorFicha } from '../epitome/epitomeEngine';
import type { EpitomeFicha } from '../epitome/epitomeTypes';
import type { AppState, ArsenalCatalog, MapPopulationState } from '../types';
import { primeiraCelulaLivre, readMapPoint } from './mapEngine';
import type { GameMap, MapResident } from './mapTypes';

export interface ResidentChoice extends Pick<MapResident, 'kind' | 'sourceId' | 'label'> {
  imageId: string;
  width: number;
  height: number;
}

export const residentSourceKey = ({ kind, sourceId }: Pick<MapResident, 'kind' | 'sourceId'>) => `${kind}:${sourceId}`;

export function npcChoice(ficha: EpitomeFicha): ResidentChoice {
  return {
    kind: 'npc', sourceId: ficha.id, label: ficha.nome.trim() || 'Ficha sem nome',
    imageId: sugerirEmblemaPorFicha(ficha), width: 1, height: 1,
  };
}

export function monsterChoice(monster: BestiaryMonster): ResidentChoice {
  const profile = calcularPerfilCombate(monster);
  return {
    kind: 'monster', sourceId: monster.id, label: monster.nome,
    imageId: monster.imagemId ?? '', width: Math.round(profile.largura), height: Math.round(profile.altura),
  };
}

export function normalizarPovoamento(raw: unknown): MapPopulationState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw).flatMap(([key, instance]) =>
    Array.isArray(instance) || typeof instance?.tokenId !== 'string' || !instance.tokenId
      ? [] : [[key, { tokenId: instance.tokenId, parkedPosition: readMapPoint(instance.parkedPosition) }]] as const);
  return Object.fromEntries(entries);
}

export function posicoesDosResidentes(state: AppState): Map<string, GridPoint | null> {
  return new Map(Object.values(state.mapPopulation ?? {}).map((item) => [item.tokenId, item.parkedPosition]));
}

/** As posições das unidades iniciais ficam na partida, não numa colocação global compartilhada. */
export function guardarPosicoesDosResidentes(state: AppState, originId: string | null, travelingId?: string | null) {
  if (!state.mapPopulation || !originId) return state.mapPopulation;
  return Object.fromEntries(Object.entries(state.mapPopulation).map(([key, instance]) => {
    const token = state.characters[instance.tokenId];
    return token && (token.mapId ?? originId) === originId
      ? [key, { ...instance, parkedPosition: token.id === travelingId ? null : token.position }]
      : [key, instance];
  }));
}

export function limparPosicaoDeResidente(state: AppState, tokenId: string) {
  if (!state.mapPopulation) return undefined;
  const entry = Object.entries(state.mapPopulation).find(([, item]) => item.tokenId === tokenId);
  return entry ? { ...state.mapPopulation, [entry[0]]: { tokenId, parkedPosition: null } } : state.mapPopulation;
}

type ResidentSources = { fichas: readonly EpitomeFicha[]; bestiary: BestiaryCatalog; arsenal: ArsenalCatalog };

/** Converte apenas entradas novas, isolando os tokens e as suas armas da ficha e do bestiário. */
export function povoarMapa(state: AppState, map: GameMap, sources: ResidentSources, newTokenId: () => string) {
  const report = { added: 0, moved: 0, reserve: 0, missing: 0 };
  if (!map.residents?.length || state.board.id !== map.id) return { state, report };

  const fichas = new Map(sources.fichas.map((ficha) => [ficha.id, ficha]));
  const monsters = new Map(Object.entries(sources.bestiary.monsters));
  const waiting: { tokenId: string; origin: GridPoint }[] = [];
  let next = state;
  for (const entry of map.residents) {
    const key = JSON.stringify([map.id, entry.id]);
    if (next.mapPopulation?.[key]) continue;
    const ficha = entry.kind === 'npc' ? fichas.get(entry.sourceId) : undefined;
    const monster = entry.kind === 'monster' ? monsters.get(entry.sourceId) : undefined;
    if (!ficha && !monster) {
      report.missing++;
      continue;
    }

    const tokenId = newTokenId();
    const bundle = ficha
      ? converterFichaParaTabuleiro(ficha, { existingCharacterId: tokenId, arsenalCatalog: sources.arsenal })
      : converterMonstroParaTabuleiro(monster!, { existingCharacterId: tokenId });
    const token = {
      ...bundle.character,
      width: Math.round(bundle.character.width), height: Math.round(bundle.character.height),
      fichaId: undefined, // Uma cópia de NPC nunca grava dano ou outros recursos na ficha original.
      mapId: map.id,
    };
    // Primeiro reserva as posições exatas que ainda cabem; só depois desloca as demais.
    const origin = { x: entry.x, y: entry.y };
    const position = canPlaceCharacter(next.board, next.characters, origin, token.width, token.height) ? origin : null;
    if (!position) waiting.push({ tokenId, origin });

    if (next === state) {
      next = {
        ...state,
        characters: { ...state.characters }, weapons: { ...state.weapons }, attacks: { ...state.attacks },
        mapPopulation: { ...state.mapPopulation },
      };
    }
    const attackIds = new Map(bundle.attacks.map((attack, index) => {
      const id = `atk_ep_map_${tokenId}_${index}`;
      next.attacks[id] = { ...attack, id };
      return [attack.id, id];
    }));
    const weaponIds = bundle.weapons.map((weapon, index) => {
      const id = `wp_ep_map_${tokenId}_${index}`;
      next.weapons[id] = { ...weapon, id, attackIds: weapon.attackIds.flatMap((atkId) => attackIds.get(atkId) ?? []) };
      return id;
    });
    next.characters[tokenId] = { ...token, position, weaponIds };
    next.mapPopulation![key] = { tokenId, parkedPosition: null };
    report.added++;
  }
  for (const { tokenId, origin } of waiting) {
    const token = next.characters[tokenId];
    const position = primeiraCelulaLivre(next.board, next.characters, token, origin);
    next.characters[tokenId] = { ...token, position };
    if (position) report.moved++;
    else report.reserve++;
  }
  return { state: next, report };
}

export function avisoDePovoamento({ moved, reserve, missing }: ReturnType<typeof povoarMapa>['report']): string {
  return [
    moved ? `${moved} em área próxima` : '',
    reserve ? `${reserve} na reserva por falta de espaço` : '',
    missing ? `${missing} sem ficha ou entrada no Bestiário` : '',
  ].filter(Boolean).join(' · ');
}
