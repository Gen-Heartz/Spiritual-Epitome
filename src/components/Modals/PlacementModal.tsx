import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { primeiraCelulaLivre, spawnPointDoMapa } from '../../maps/mapEngine';
import type { GameMap } from '../../maps/mapTypes';
import { ModalDialog } from './ModalDialog';
import { SpawnPointField } from './SpawnPointField';
import styles from './ModalShared.module.css';

export function PlacementModal() {
  const request = useGameStore((s) => s.placementRequest);
  const map = useGameStore((s) => s.activeMapId ? s.mapCatalog.maps[s.activeMapId] : null);
  const matchId = useGameStore((s) => s.activeMatchId);
  const id = request?.characterIds[0];
  if (!request || !id || !map || request.matchId !== matchId || request.mapId !== map.id) return null;
  return <PlacementDialog key={`${matchId}:${map.id}:${id}`} id={id} map={map} pending={request.characterIds.length} />;
}

function PlacementDialog({ id, map, pending }: {
  id: string;
  map: GameMap;
  pending: number;
}) {
  const board = useGameStore((s) => s.appState.board);
  const units = useGameStore((s) => s.appState.characters);
  const place = useGameStore((s) => s.autoPlaceCharacter);
  const dismiss = useGameStore((s) => s.finishPlacementRequest);
  const [spawnId, setSpawnId] = useState<string | null>();
  const unit = units[id];
  const anchor = spawnPointDoMapa(map, spawnId);
  const pos = useMemo(() => unit ? primeiraCelulaLivre(board, units, unit, anchor) : null, [board, units, unit, anchor]);
  if (!unit || unit.position) return null;
  const near = !!pos && !!anchor && (pos.x !== anchor.x || pos.y !== anchor.y);
  return (
    <ModalDialog title="Posicionar no Tabuleiro" icon={<MapPin size={17} />} onDismiss={dismiss}>
      <div className={styles.body}>
        <div>
          <strong>{unit.name}</strong> <span className={styles.label}>· {unit.width}×{unit.height}</span>
          <div className={styles.label}>{map.nome}{pending > 1 ? ` · ${pending} unidades a posicionar` : ''}</div>
        </div>
        <SpawnPointField map={map} spawnId={spawnId} onChange={setSpawnId} />
        <div className={styles.label} role="status">
          {pos ? `${near ? 'Ponto indisponível. Próxima área livre' : 'Casa de chegada'}: (${pos.x}, ${pos.y}).`
            : 'Não há área livre para esta unidade. Você pode mantê-la na reserva.'}
        </div>
      </div>
      <div className={styles.footer}>
        <button type="button" className={styles.btnSecondary} onClick={dismiss}>Manter na reserva</button>
        <button type="button" className={styles.btnPrimary} disabled={!pos} onClick={() => {
          if (place(id, spawnId)) dismiss();
        }}>
          <MapPin size={14} /> Posicionar
        </button>
      </div>
    </ModalDialog>
  );
}
