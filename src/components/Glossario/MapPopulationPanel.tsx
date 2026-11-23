import React, { useState } from 'react';
import { MapPin, PawPrint, Trash2, UserRound, UsersRound } from 'lucide-react';
import type { ResidentChoice } from '../../maps/mapPopulation';
import type { MapResident } from '../../maps/mapTypes';
import { TokenAvatar } from '../common/TokenAvatar';
import styles from './GlossarioMapas.module.css';

export interface ResidentBrush {
  choice: ResidentChoice;
  movingId?: string;
}

export interface ResidentRow {
  entry: MapResident;
  choice: ResidentChoice | undefined;
}

export function MapPopulationPanel({ choices, rows, brush, isValid, onMark, onCancel, onRemove }: {
  choices: Record<MapResident['kind'], ResidentChoice[]>;
  rows: ResidentRow[];
  brush: ResidentBrush | null;
  isValid: (row: ResidentRow) => boolean;
  onMark: (brush: ResidentBrush) => void;
  onCancel: () => void;
  onRemove: (id: string) => void;
}) {
  const [kind, setKind] = useState<MapResident['kind'] | null>(null);
  const [sourceId, setSourceId] = useState('');
  const options = kind ? choices[kind] : [];
  const chosen = options.find((choice) => choice.sourceId === sourceId);
  const toggle = (value: MapResident['kind']) => {
    if (brush) onCancel();
    setKind(kind === value ? null : value);
    setSourceId('');
  };

  return (
    <section className={`${styles.spawnPanel} ${styles.populationPanel}`} aria-label="Povoamento do mapa">
      <div className={styles.sectionHeader}>
        <h3 className={styles.spawnTitle}><UsersRound size={14} /> Povoamento <span className={styles.populationCount}>{rows.length}</span></h3>
        <div className={styles.toolRow} role="group" aria-label="Origem da unidade">
          <button type="button" className={`${styles.toolChip} ${kind === 'npc' ? styles.toolChipActive : ''}`} aria-pressed={kind === 'npc'} onClick={() => toggle('npc')}>
            <UserRound size={13} /> NPCs
          </button>
          <button type="button" className={`${styles.toolChip} ${kind === 'monster' ? styles.toolChipActive : ''}`} aria-pressed={kind === 'monster'} onClick={() => toggle('monster')}>
            <PawPrint size={13} /> Monstros
          </button>
        </div>
      </div>
      <p className={styles.hint}>Escolha NPCs das Fichas ou monstros do Bestiário para já estarem no Tabuleiro ao abrir o mapa.</p>
      {kind && (
        <div className={styles.populationPicker}>
          <label className={styles.field}>
            <span className={styles.label}>{kind === 'npc' ? 'Ficha de NPC' : 'Monstro do Glossário'}</span>
            <select className={styles.select} value={chosen?.sourceId ?? ''} onChange={(event) => {
              if (brush) onCancel();
              setSourceId(event.target.value);
            }} disabled={!options.length}>
              <option value="">{options.length ? 'Escolher unidade…' : kind === 'npc' ? 'Nenhuma ficha salva' : 'Nenhum monstro no Bestiário'}</option>
              {options.map((choice) => (
                <option key={choice.sourceId} value={choice.sourceId}>
                  {choice.label}{choice.kind === 'monster' ? ` · ${choice.width}×${choice.height}` : ''}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={styles.btnSecondary} disabled={!chosen} onClick={() => { if (chosen) onMark({ choice: chosen }); }}>
            <MapPin size={13} /> Marcar no grid
          </button>
        </div>
      )}
      {rows.length > 0 && (
        <ul className={styles.populationList} aria-label="Unidades iniciais">
          {rows.map((row) => {
            const { entry, choice } = row;
            const name = choice?.label ?? entry.label;
            const coords = `(${entry.x}, ${entry.y})`;
            const Icon = entry.kind === 'npc' ? UserRound : PawPrint;
            const moving = brush?.movingId === entry.id;
            return (
              <li className={styles.populationRow} key={entry.id}>
                <div className={entry.kind === 'npc' ? styles.residentNpc : styles.residentMonster}>
                  {choice?.imageId ? <TokenAvatar alt={name} imageId={choice.imageId} size={29} /> : <Icon size={16} aria-hidden="true" />}
                </div>
                <div className={styles.populationName}>
                  <strong>{name}</strong>
                  <span>{entry.kind === 'npc' ? 'NPC' : 'Monstro'} · {coords}{choice ? ` · ${choice.width}×${choice.height}` : ''}</span>
                </div>
                <button
                  type="button"
                  className={`${styles.toolChip} ${moving ? styles.toolChipActive : ''}`}
                  disabled={!choice}
                  aria-pressed={moving}
                  aria-label={`Mover ${name} em ${coords}`}
                  onClick={() => { if (moving) onCancel(); else if (choice) onMark({ choice, movingId: entry.id }); }}
                >
                  <MapPin size={13} /> <span>Mover</span>
                </button>
                <button type="button" className={styles.rowRemove} aria-label={`Remover ${name} em ${coords}`} onClick={() => onRemove(entry.id)}>
                  <Trash2 size={12} />
                </button>
                {(!choice || !isValid(row)) && (
                  <small className={styles.anchorWarning}>
                    {choice ? 'Posição inicial indisponível. Escolha outra casa para esta unidade.' : 'Origem indisponível. A unidade não será adicionada em uma nova partida.'}
                  </small>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
