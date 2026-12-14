import { ArmaTipoKey, EpitomeTacticalSummary } from '../epitome/epitomeTypes';

// === Enums ===

export enum Direction {
  North     = 0,
  NorthEast = 1,
  East      = 2,
  SouthEast = 3,
  South     = 4,
  SouthWest = 5,
  West      = 6,
  NorthWest = 7,
}

export type WaterTerrain = 'water_1' | 'water_2' | 'water_3';
export type TerrainType = 'normal' | 'impassable' | 'difficult' | 'pit' | WaterTerrain;
export type FallTerrain = 'water_3' | 'pit';

export type ImpactZone = 'red' | 'orange' | 'yellow';

export type CombatMode = 'free' | 'turns';

export type DiagonalRule = 'chebyshev' | 'alternating';

export type DamageRule = 'attack_only' | 'sum_all';

/** Modo de visualização do tabuleiro: dia (mapa completo) ou exploração (névoa) */
export type FogMode = 'day' | 'exploration';

/** Origem do alcance de visão: global para todas as unidades ou individual por unidade */
export type FogRangeMode = 'global' | 'individual';

// === Entidades ===

export interface Character {
  id: string;
  name: string;
  imageId: string;
  hpMax: number;
  hpCurrent: number;
  movement: number;
  baseDamage: number;
  weaponIds: string[];
  position: { x: number; y: number } | null;
  facing: Direction;
  width: number;
  height: number;
  /** Criaturas do Bestiário não revelam a névoa de exploração. */
  isMonster?: boolean;
  /** ID da ficha Spiritual-Epitome vinculada, quando criado/importado das Fichas */
  fichaId?: string;
  /** Resumo vivo dos recursos e atributos de combate/magia do Spiritual-Epitome */
  epitomeSummary?: EpitomeTacticalSummary;
  /** Alcance de visão individual (Névoa de Visão), sobrepõe-se ao alcance global */
  visionRange?: number | null;
  /**
   * Andar/mapa onde a unidade está (Glossário → Locais → Mapas).
   * `null`/ausente = pertence ao mapa ativo (compatível com saves antigos).
   */
  mapId?: string | null;
}

export interface Weapon {
  id: string;
  name: string;
  iconId: string;
  category: string;
  range: number;
  baseDamage: number;
  attackIds: string[];
  /** Porte da arma no sistema Spiritual-Epitome (Curta, Média, Longa, Mágica) */
  epitomeTipo?: Exclude<ArmaTipoKey, ''>;
  /** Descrição / propriedades especiais da arma no Glossário */
  description?: string;
}

export interface ArsenalCatalog {
  weapons: Record<string, Weapon>;
  attacks: Record<string, Attack>;
}

export interface Attack {
  id: string;
  name: string;
  description: string;
  range: number;
  damage: number;
  area: AttackArea;
  impactType: string;
  effects: Effect[];
}

export interface AttackArea {
  origin: { x: number; y: number };
  cells: AreaCell[];
}

export interface AreaCell {
  dx: number;
  dy: number;
  zone: ImpactZone;
}

export interface Effect {
  id: string;
  name: string;
  description: string;
  duration: number;
}

// === Tabuleiro ===

export interface Board {
  id: string;
  width: number;
  height: number;
  terrain: Record<string, TerrainType>; // chave: "x,y"
}

// === Combate ===

export interface CombatSession {
  mode: CombatMode;
  turnOrder: string[];
  activeCharacterId: string | null;
  round: number;
}

// === Histórico (Command Pattern) ===

export type ActionType =
  | 'MOVE'
  | 'ROTATE'
  | 'DAMAGE'
  | 'HEAL'
  | 'SET_HP'
  | 'ATTACK_RESOLVE'
  | 'PLACE_CHARACTER'
  | 'REMOVE_CHARACTER'
  | 'TERRAIN_BATCH'
  | 'TURN_CHANGE';

export interface Action {
  id: string;
  type: ActionType;
  timestamp: number;
  description: string;
  data: Record<string, any>;
  inverse: Record<string, any>;
}

export interface ActionHistory {
  past: Action[];
  future: Action[];
}

// === Configurações do Sistema ===

export interface SystemSettings {
  diagonalRule: DiagonalRule;
  damageRule: DamageRule;
  showCoordinates: boolean;
  showGrid: boolean;
  checkLoSOnAttacks: boolean;
  /** Modo de visualização — 'day' mantém o tabuleiro totalmente visível */
  fogMode?: FogMode;
  /** Se o alcance de visão vem da configuração global ou do valor de cada unidade */
  fogRangeMode?: FogRangeMode;
  /** Alcance de visão global, em quadrados (padrão 8) */
  fogGlobalRange?: number;
  /** Opacidade/força da escuridão fora da visão (0.35–1) */
  fogIntensity?: number;
  /** Predefinição do mapa ativo: impede alterar modo/alcance no modo de jogo */
  fogLocked?: boolean;
}

// === Último Ataque Resolvido (área persistente no grid) ===

/**
 * Registo do último ataque já confirmado/resolvido.
 * A sua área continua desenhada no tabuleiro até outro ataque
 * (de qualquer personagem) ser confirmado, momento em que é substituída.
 * Guarda snapshots (nomes/posição) para continuar legível mesmo que
 * o atacante se mova, seja removido ou editado depois.
 */
export interface LastResolvedAttack {
  attackerId: string;
  attackerName: string;
  /** Posição (canto sup. esq.) do atacante no momento da resolução. */
  attackerPosition: { x: number; y: number } | null;
  attackerWidth: number;
  attackerHeight: number;
  weaponId: string | null;
  weaponName: string | null;
  attackId: string;
  attackName: string;
  direction: Direction;
  targetOrigin: { x: number; y: number };
  /** Quadrados finais no tabuleiro (já com rotação + ajustes manuais). */
  cells: ProjectedAreaCell[];
  resolvedAt: number;
}

// === Estado Raiz ===

/** Uma entrada de povoamento já usada nesta partida (mesmo se o token for excluído). */
export type MapPopulationState = Record<string, {
  tokenId: string;
  /** Última posição do token quando o seu mapa ficou fora do tabuleiro ativo. */
  parkedPosition: { x: number; y: number } | null;
}>;

export interface AppState {
  version: string;
  matchName: string;
  board: Board;
  characters: Record<string, Character>;
  weapons: Record<string, Weapon>;
  attacks: Record<string, Attack>;
  combat: CombatSession;
  mapPopulation?: MapPopulationState;
  history: ActionHistory;
  settings: SystemSettings;
  /** Área do último ataque confirmado — visível até ao próximo ataque. */
  lastAttack: LastResolvedAttack | null;
}

// === Tipos Auxiliares de UI e Resolução ===

export type ActiveTool = 'select' | `terrain_${TerrainType}` | 'water_fall' | 'pit_fall' | 'los_ruler';

export interface ReachableCell {
  x: number;
  y: number;
  cost: number;
  path: Array<{ x: number; y: number }>;
}

export interface ProjectedAreaCell {
  x: number;
  y: number;
  zone: ImpactZone;
}

export interface TargetImpactEntry {
  characterId: string;
  characterName: string;
  width: number;
  height: number;
  zone: ImpactZone;
  hitSquares: number;
  totalSquares: number;
  suggestedDamage: number;
  finalDamage: number;
  ignored: boolean;
  isAttacker: boolean;
  hasLoS: boolean;
}

export interface AttackTargetingState {
  attackerId: string;
  weaponId: string;
  attackId: string;
  direction: Direction;
  targetOrigin: { x: number; y: number };
  anchorToAttacker: boolean;
  manualOverrides: Record<string, ImpactZone | 'remove'>; // chave "x,y" no tabuleiro
  damageAdjustments: Record<string, { finalDamage: number; ignored: boolean }>;
}

// === Persistência e Exportação ===

export interface StoredImage {
  id: string;
  blob: Blob;
  mimeType: string;
  createdAt: number;
}

export interface ExportedImage {
  id: string;
  dataUrl: string;
  mimeType: string;
}

export interface ExportedMatchJSON {
  version: string;
  exportedAt: string;
  matchName?: string;
  board: Board;
  characters: Character[];
  weapons: Weapon[];
  attacks: Attack[];
  images: ExportedImage[];
  combat: CombatSession;
  mapPopulation?: MapPopulationState;
  settings?: SystemSettings;
  lastAttack?: LastResolvedAttack | null;
  /** Bestiário do Glossário (Glossário -> Monstros), quando incluído na exportação */
  bestiary?: import('../bestiary/bestiaryTypes').BestiaryMonster[];
}

export interface SavedMatchRecord {
  id: string;
  name: string;
  updatedAt: number;
  state: AppState;
}

export interface CharacterTemplateRecord {
  id: string;
  name: string;
  createdAt: number;
  character: Omit<Character, 'id' | 'position'>;
}

export interface WeaponTemplateRecord {
  id: string;
  name: string;
  createdAt: number;
  weapon: Omit<Weapon, 'id'>;
  attacks: Attack[];
}
