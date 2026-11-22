import React, { useId } from 'react';
import { MapPin } from 'lucide-react';
import type { GameMap } from '../../maps/mapTypes';
import { spawnPointDoMapa } from '../../maps/mapEngine';
import styles from './ModalShared.module.css';

export function SpawnPointField({ map, spawnId, onChange }: {
  map: GameMap | null | undefined;
  spawnId: string | null | undefined;
  onChange: (id: string | null) => void;
}) {
  const choiceId = useId();
  if (!map?.spawnPoints?.length) return null;
  return (
    <div className={`${styles.card} ${styles.field}`}>
      <label htmlFor={choiceId} className={styles.label}>
        <MapPin size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
        Ponto de spawn
      </label>
      <select
        id={choiceId}
        className={styles.select}
        value={spawnPointDoMapa(map, spawnId)?.id ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">Primeira casa livre</option>
        {map.spawnPoints.map((point) => (
          <option key={point.id} value={point.id}>
            {point.label} ({point.x}, {point.y}){point.id === map.defaultSpawnId ? ' · Padrão' : ''}
          </option>
        ))}
      </select>
      <span className={styles.label}>Se a unidade não couber na casa escolhida, será colocada na área livre mais próxima.</span>
    </div>
  );
}
