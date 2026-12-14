import React, { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CircleArrowDown, MapPin, Target, Waves } from 'lucide-react';
import { cellKey, type GridPoint } from '../../engine/geometry';
import { isWaterTerrain, PIT_STYLE, terrainDescription, WATER_STYLE } from '../../engine/terrain';
import { validMapAnchor } from '../../maps/mapEngine';
import type { GameMap } from '../../maps/mapTypes';
import { ModalDialog } from '../Modals/ModalDialog';
import modalStyles from '../Modals/ModalShared.module.css';
import { gridPointForKey } from './mapGridKeys';
import styles from './GlossarioMapas.module.css';

export function MapArrivalPicker({ map, from, initial, onSave, onDismiss }: {
  map: GameMap;
  from: string;
  initial: GridPoint | null;
  onSave: (pos: GridPoint | null) => void;
  onDismiss: () => void;
}) {
  const [choice, setChoice] = useState<GridPoint | null>(() => initial && validMapAnchor(map, initial) ? initial : null);
  const [focusedCell, setFocusedCell] = useState(() => choice ? cellKey(choice.x, choice.y) : '0,0');
  const grid = useRef<HTMLDivElement>(null);
  const stairs = useMemo(() => new Map(map.stairs.map((s) => [cellKey(s.x, s.y), s])), [map.stairs]);
  const spawns = useMemo(() => new Map(map.spawnPoints?.map((p) => [cellKey(p.x, p.y), p])), [map.spawnPoints]);
  const valid = choice && validMapAnchor(map, choice);

  return (
    <ModalDialog title="Escolher casa de chegada" icon={<Target size={17} />} onDismiss={onDismiss}>
      <div className={modalStyles.body}>
        <div className={styles.arrivalIntro}>
          <strong>{map.nome}</strong>
          <span>Destino da queda em ({from.replace(',', ', ')}) · {map.largura}×{map.altura}</span>
          <p>Marque uma casa no mapa abaixo. Ela será o canto superior esquerdo da unidade. Se a unidade não couber, a chegada será na área livre mais próxima.</p>
        </div>
        <div className={`${styles.gridScroll} ${styles.arrivalScroll}`}>
          <div
            ref={grid}
            className={styles.grid}
            role="group"
            aria-label={`Grid de chegada: ${map.nome}`}
            style={{ gridTemplateColumns: `repeat(${map.largura}, 26px)` }}
          >
            {Array.from({ length: map.largura * map.altura }, (_, i) => {
              const x = i % map.largura;
              const y = Math.floor(i / map.largura);
              const k = cellKey(x, y);
              const tipo = map.terrain[k];
              const water = isWaterTerrain(tipo) ? WATER_STYLE[tipo] : null;
              const pit = tipo === 'pit' ? PIT_STYLE : null;
              const stair = stairs.get(k);
              const spawn = spawns.get(k);
              const disabled = !validMapAnchor(map, { x, y });
              const selected = choice?.x === x && choice.y === y;
              const label = `Chegada na casa (${x}, ${y})`;
              return (
                <button
                  key={k}
                  type="button"
                  data-arrival-cell={k}
                  className={[
                    styles.cell, styles.arrivalCell,
                    tipo === 'impassable' ? styles.cellImpassable : tipo === 'difficult' ? styles.cellDifficult : '',
                    stair ? styles.cellStair : '',
                    disabled ? styles.cellUnavailable : '', selected ? styles.cellArrivalSelected : '',
                  ].join(' ')}
                  style={{ background: water?.fill ?? pit?.fill ?? ((x + y) % 2 === 0 ? '#151b26' : '#181f2c'), color: water?.line ?? pit?.line }}
                  title={`${label} — ${terrainDescription(tipo ?? 'normal')}${spawn ? ` — ${spawn.label}` : ''}${stair ? ` — ${stair.label}` : ''}`}
                  aria-label={label}
                  aria-pressed={selected}
                  aria-disabled={disabled}
                  tabIndex={k === focusedCell ? 0 : -1}
                  onFocus={() => setFocusedCell(k)}
                  onKeyDown={(event) => {
                    const next = gridPointForKey(event.key, { x, y }, map.largura, map.altura);
                    if (!next) return;
                    event.preventDefault();
                    grid.current?.querySelector<HTMLButtonElement>(`[data-arrival-cell="${cellKey(next.x, next.y)}"]`)?.focus();
                  }}
                  onClick={() => { if (!disabled) setChoice({ x, y }); }}
                >
                  {water && <span className={styles.depthNumber}>{water.level}</span>}
                  {selected ? <Target className={styles.arrivalGlyph} size={16} aria-hidden="true" />
                    : stair ? (stair.direction === 'up' ? <ArrowUp size={13} className={styles.stairUp} /> : <ArrowDown size={13} className={styles.stairDown} />)
                    : spawn ? <MapPin size={14} className={styles.arrivalGlyph} aria-hidden="true" />
                    : water ? <Waves size={12} aria-hidden="true" />
                    : pit ? <CircleArrowDown size={15} className={styles.pitGlyph} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </div>
        <span className={modalStyles.label} role="status">
          {valid && choice ? `Casa de chegada: (${choice.x}, ${choice.y})`
            : initial ? 'O ponto anterior está indisponível. Marque outra casa.' : 'Nenhuma casa selecionada.'}
        </span>
      </div>
      <div className={modalStyles.footer}>
        {initial && (
          <button type="button" className={modalStyles.btnSecondary} onClick={() => onSave(null)}>
            Usar chegada automática
          </button>
        )}
        <button type="button" className={modalStyles.btnSecondary} onClick={onDismiss}>Cancelar</button>
        <button type="button" className={modalStyles.btnPrimary} disabled={!valid} onClick={() => { if (valid) onSave(choice); }}>
          Confirmar chegada
        </button>
      </div>
    </ModalDialog>
  );
}
