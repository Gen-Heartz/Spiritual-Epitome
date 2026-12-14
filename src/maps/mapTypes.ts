import type { FogMode, TerrainType } from '../types';
import type { GridPoint } from '../engine/geometry';

/** Sentido da escada: desce para um nível inferior ou sobe para um superior. */
export type StairDirection = 'up' | 'down';

/** Escada colocada numa célula do mapa e ligada a outro mapa. */
export interface MapStair {
  id: string;
  x: number;
  y: number;
  direction: StairDirection;
  label: string;
  /** Mapa de destino (`null` = ainda não ligada) */
  targetMapId: string | null;
  /** Escada de chegada no mapa de destino (opcional) */
  targetStairId: string | null;
}

/** Predefinição de visão do mapa, aplicada automaticamente no modo de jogo. */
export interface MapFogPreset {
  mode: FogMode;
  /** Alcance de visão em quadrados quando em exploração */
  range: number;
  /** Se no Tabuleiro (jogo) o mestre fica impedido de alterar o modo/alcance */
  locked: boolean;
}

/** Pasta que agrupa mapas ligados (ex.: andares de uma mesma masmorra). */
export interface MapFolder {
  id: string;
  nome: string;
  /** Descrição opcional (ex.: "Masmorra do Vale") */
  descricao: string;
  criadoEm: number;
}

/** Marcador reutilizável de entrada. Não substitui o terreno da casa. */
export interface MapSpawnPoint extends GridPoint {
  id: string;
  label: string;
}

export interface FallLink {
  targetMapId: string;
  /** Casa de chegada escolhida no mapa de destino; null = automática. */
  arrival: GridPoint | null;
}

/** Uma unidade inicial do mapa. É um modelo, não o token vivo da partida. */
export interface MapResident extends GridPoint {
  id: string;
  kind: 'npc' | 'monster';
  sourceId: string;
  /** Nome de referência se a ficha/entrada original não existir mais. */
  label: string;
}

/** Um mapa do tabuleiro (documento independente, editável no Glossário). */
export interface GameMap {
  id: string;
  nome: string;
  descricao: string;
  largura: number;
  altura: number;
  terrain: Record<string, TerrainType>;
  stairs: MapStair[];
  /** Mapa de destino por célula de água profunda (chave "x,y"). */
  deepWaterLinks?: Record<string, FallLink>;
  /** Mapa de destino por célula de buraco (chave "x,y"). */
  pitLinks?: Record<string, FallLink>;
  spawnPoints?: MapSpawnPoint[];
  defaultSpawnId?: string | null;
  residents?: MapResident[];
  fog: MapFogPreset;
  /** Posições das unidades guardadas neste mapa, por id de personagem */
  placements: Record<string, { x: number; y: number }>;
  /** Pasta a que o mapa pertence (mantém mapas ligados juntos) */
  folderId: string | null;
  criadoEm: number;
  atualizadoEm: number;
}

export interface MapCatalog {
  maps: Record<string, GameMap>;
  /** Pastas que agrupam mapas ligados (andares, níveis, salas) */
  folders: Record<string, MapFolder>;
  /** Mapa usado por omissão quando a partida não referencia nenhum */
  defaultMapId: string | null;
}

export const MAP_MIN_SIZE = 4;
export const MAP_MAX_SIZE = 60;
export const MAP_DEFAULT_WIDTH = 20;
export const MAP_DEFAULT_HEIGHT = 15;
export const MAP_DEFAULT_FOG_RANGE = 8;
