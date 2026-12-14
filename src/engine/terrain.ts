import type { ActiveTool, FallTerrain, TerrainType, WaterTerrain } from '../types';

/** Custo extra sobre o passo da regra diagonal. Infinito bloqueia a passagem; a visão é calculada à parte. */
export const TERRAIN_EXTRA: Record<TerrainType, number> = {
  normal: 0,
  difficult: 1,
  impassable: Infinity,
  water_1: 1,
  water_2: 2,
  water_3: Infinity,
  pit: Infinity,
};

export const WATER_LEVELS: readonly WaterTerrain[] = ['water_1', 'water_2', 'water_3'];
export const WATER_STYLE: Record<WaterTerrain, {
  level: number;
  name: string;
  hint: string;
  fill: string;
  line: string;
}> = {
  water_1: { level: 1, name: 'Rasa', hint: 'Caminhar · 2 de movimento', fill: '#21515a', line: '#7ddbd7' },
  water_2: { level: 2, name: 'Nado', hint: 'Nadar · 3 de movimento', fill: '#173953', line: '#7ebcf6' },
  water_3: { level: 3, name: 'Profunda', hint: 'Entrada bloqueada · queda do mestre', fill: '#111f3a', line: '#a9a4f8' },
};

export const PIT_STYLE = { fill: '#362631', line: '#e7ad92', core: '#100b13' } as const;

export function isFallTerrain(value: unknown): value is FallTerrain {
  return value === 'water_3' || value === 'pit';
}

export function isWaterTerrain(value: unknown): value is WaterTerrain {
  return value === 'water_1' || value === 'water_2' || value === 'water_3';
}

export function isTerrainType(value: unknown): value is TerrainType {
  return value === 'normal' || value === 'impassable' || value === 'difficult' || value === 'pit' || isWaterTerrain(value);
}

export function blocksMovement(terrain: TerrainType): boolean {
  return TERRAIN_EXTRA[terrain] === Infinity;
}

export function terrainForTool(tool: ActiveTool): TerrainType | null {
  const terrain = tool.startsWith('terrain_') ? tool.slice(8) : null;
  return isTerrainType(terrain) ? terrain : null;
}

export function terrainDescription(terrain: TerrainType): string {
  if (isWaterTerrain(terrain)) {
    const { level, name, hint } = WATER_STYLE[terrain];
    return `Água ${level} · ${name} (${hint})`;
  }
  if (terrain === 'pit') return 'Buraco (entrada bloqueada · queda do mestre)';
  if (terrain === 'impassable') return 'Obstáculo impassável';
  if (terrain === 'difficult') return 'Terreno difícil (2)';
  return 'Normal (1)';
}
