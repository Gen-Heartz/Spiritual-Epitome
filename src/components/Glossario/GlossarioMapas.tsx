import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  CircleArrowDown,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  FolderPlus,
  Layers,
  LayoutGrid,
  Link2,
  MapPin,
  Moon,
  Mountain,
  PawPrint,
  Plus,
  Save,
  Star,
  Sun,
  Trash2,
  Trees,
  UserRound,
  Waves,
  X,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import type { TerrainType } from '../../types';
import { isFallTerrain, isWaterTerrain, PIT_STYLE, terrainDescription, WATER_LEVELS, WATER_STYLE } from '../../engine/terrain';
import { getOccupiedCells, type GridPoint } from '../../engine/geometry';
import {
  GameMap,
  MapFolder,
  MapResident,
  MapSpawnPoint,
  MapStair,
  StairDirection,
} from '../../maps/mapTypes';
import { calcularVisaoDaUnidade, unidadeRevelaMapa } from '../../engine/vision';
import {
  boardDoMapa,
  celulaTemEscada,
  chaveCelula,
  criarMapaEmBranco,
  escadaNaCelula,
  FALL_LINK_FIELDS,
  fallLinkAt,
  gerarStairId,
  listarMapas,
  listarPastas,
  mapasDaPasta,
  normalizarMapa,
  rotuloDirecao,
  spawnPointDoMapa,
  validMapAnchor,
} from '../../maps/mapEngine';
import { monsterChoice, npcChoice, posicoesDosResidentes, residentSourceKey } from '../../maps/mapPopulation';
import { MapArrivalPicker } from './MapArrivalPicker';
import { MapPopulationPanel, type ResidentBrush, type ResidentRow } from './MapPopulationPanel';
import { gridPointForKey } from './mapGridKeys';
import styles from './GlossarioMapas.module.css';

type EditorTool = TerrainType | `stair_${StairDirection}` | 'fall_link' | 'spawn' | 'resident';

const TERRAIN_TOOLS: Array<{ id: TerrainType; name: string; icon: typeof Waves }> = [
  { id: 'impassable', name: 'Obstáculo', icon: Mountain },
  { id: 'difficult', name: 'Difícil', icon: Trees },
  ...WATER_LEVELS.map((id) => ({ id, name: `Água ${WATER_STYLE[id].level} · ${WATER_STYLE[id].name}`, icon: Waves })),
  { id: 'pit', name: 'Buraco', icon: CircleArrowDown },
  { id: 'normal', name: 'Limpar', icon: Eraser },
];
const NAVIGATION_TOOLS = [
  { id: 'stair_down', name: 'Escada (descer)', icon: ArrowDown },
  { id: 'stair_up', name: 'Escada (subir)', icon: ArrowUp },
  { id: 'fall_link', name: 'Ligar queda', icon: Link2 },
] as const;

const SIZE_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: 'Pequeno 12×9', w: 12, h: 9 },
  { label: 'Médio 20×15', w: 20, h: 15 },
  { label: 'Grande 28×20', w: 28, h: 20 },
  { label: 'Salão 32×24', w: 32, h: 24 },
];

export const GlossarioMapas: React.FC = () => {
  const mapCatalog = useGameStore((s) => s.mapCatalog);
  const activeMapId = useGameStore((s) => s.activeMapId);
  const setActiveScreen = useGameStore((s) => s.setActiveScreen);
  const refreshMaps = useGameStore((s) => s.refreshMaps);
  const upsertMap = useGameStore((s) => s.upsertMap);
  const deleteMap = useGameStore((s) => s.deleteMap);
  const duplicateMap = useGameStore((s) => s.duplicateMap);
  const setDefaultMap = useGameStore((s) => s.setDefaultMap);
  const createMapFolder = useGameStore((s) => s.createMapFolder);
  const renameMapFolder = useGameStore((s) => s.renameMapFolder);
  const deleteMapFolder = useGameStore((s) => s.deleteMapFolder);
  const setMapFolder = useGameStore((s) => s.setMapFolder);
  const agruparMapasNaMesmaPasta = useGameStore(
    (s) => s.agruparMapasNaMesmaPasta
  );
  const switchMap = useGameStore((s) => s.switchMap);
  const showToast = useGameStore((s) => s.showToast);
  const fichas = useGameStore((s) => s.fichasList);
  const monsters = useGameStore((s) => s.bestiaryCatalog.monsters);
  const partida = useGameStore((s) => s.appState);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GameMap | null>(null);
  // Arrasto para pintar terreno (clique + arrastar = pincel)
  const draftRef = useRef<GameMap | null>(null);
  const strokeRef = useRef<{
    mapId: string;
    tool: TerrainType;
    /** `true` pinta, `false` apaga (decidido no primeiro quadrado) */
    aplicar: boolean;
    visitadas: Set<string>;
    terrain: Record<string, TerrainType>;
    /** Último quadrado visitado (para interpolar arrastos rápidos) */
    ultimo: { x: number; y: number };
  } | null>(null);
  const [pintando, setPintando] = useState(false);
  const [tool, setTool] = useState<EditorTool>('impassable');
  const [fallLinkCell, setFallLinkCell] = useState<string | null>(null);
  const [residentBrush, setResidentBrush] = useState<ResidentBrush | null>(null);
  const [residentCursor, setResidentCursor] = useState<GridPoint | null>(null);
  const residentHintId = useId();
  const [fallArrivalOpen, setFallArrivalOpen] = useState(false);
  const [gridFocus, setGridFocus] = useState<GridPoint>({ x: 0, y: 0 });
  const gridRef = useRef<HTMLDivElement>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewFog, setPreviewFog] = useState(true);
  const [novaLigacaoMapa, setNovaLigacaoMapa] = useState<string>('');
  const [novaPastaNome, setNovaPastaNome] = useState('');
  const [mostrarNovaPasta, setMostrarNovaPasta] = useState(false);
  const [pastaEmEdicao, setPastaEmEdicao] = useState<string | null>(null);
  const [pastaEmEdicaoNome, setPastaEmEdicaoNome] = useState('');
  const [pastaAberta, setPastaAberta] = useState<string | 'sem-pasta' | null>(
    null
  );

  useEffect(() => {
    refreshMaps();
  }, [refreshMaps]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key !== 'Escape' || e.defaultPrevented || fallArrivalOpen) return;
      if (tool === 'spawn' || tool === 'fall_link' || tool === 'resident') setTool('impassable');
      else setActiveScreen('glossario_locais');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveScreen, tool, fallArrivalOpen]);

  const allMaps = useMemo(() => listarMapas(mapCatalog), [mapCatalog]);
  const pastas = useMemo(() => listarPastas(mapCatalog), [mapCatalog]);
  const semPasta = useMemo(() => mapasDaPasta(mapCatalog, null), [mapCatalog]);

  useEffect(() => {
    if (selectedId && mapCatalog.maps[selectedId]) return;
    setSelectedId(
      (activeMapId && mapCatalog.maps[activeMapId] ? activeMapId : null) ??
        allMaps[0]?.id ??
        null
    );
  }, [allMaps, mapCatalog.maps, selectedId, activeMapId]);

  const activeMap = selectedId ? mapCatalog.maps[selectedId] ?? null : null;

  useEffect(() => {
    setDraft(
      activeMap
        ? {
            ...activeMap,
            folderId: activeMap.folderId ?? null,
            terrain: { ...activeMap.terrain },
            stairs: activeMap.stairs.map((s) => ({ ...s })),
            deepWaterLinks: { ...activeMap.deepWaterLinks },
            pitLinks: { ...activeMap.pitLinks },
            fog: { ...activeMap.fog },
            placements: { ...activeMap.placements },
          }
        : null
    );
    setConfirmDeleteId(null);
    setFallLinkCell(null);
    setFallArrivalOpen(false);
    setResidentBrush(null);
    setResidentCursor(null);
    setTool((current) => current === 'resident' ? 'impassable' : current);
    setGridFocus({ x: 0, y: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMap?.id]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  // Sair do mapa em edição cancela uma pincelada a meio
  useEffect(() => {
    strokeRef.current = null;
    setPintando(false);
  }, [draft?.id]);

  const guardarDraft = useCallback((mapa: GameMap) => {
    upsertMap(mapa);
    const guardado = useGameStore.getState().mapCatalog.maps[mapa.id] ?? mapa;
    draftRef.current = guardado;
    setDraft(guardado);
  }, [upsertMap]);

  const commit = (mapa: GameMap, silent = true) => {
    guardarDraft(mapa);
    if (!silent) showToast(`Mapa "${mapa.nome}" guardado!`);
  };

  const patch = (partial: Partial<GameMap>, silent = true) => {
    if (!draft) return;
    commit({ ...draft, ...partial }, silent);
  };

  const handleCreate = (folderId: string | null = null) => {
    const novo = criarMapaEmBranco(`Novo Mapa ${allMaps.length + 1}`);
    upsertMap({
      ...novo,
      folderId:
        folderId ?? (draft?.folderId ?? activeMap?.folderId ?? null),
    });
    if (folderId) setPastaAberta(folderId);
    setSelectedId(novo.id);
    showToast('Novo mapa criado. Defina terrenos, spawn e povoamento.');
  };

  const handleDuplicate = () => {
    if (!draft) return;
    const novoId = duplicateMap(draft.id);
    if (novoId) {
      setSelectedId(novoId);
      showToast('Mapa duplicado.');
    }
  };

  const handleDelete = () => {
    if (!draft) return;
    if (confirmDeleteId === draft.id) {
      deleteMap(draft.id);
      setSelectedId(null);
      setConfirmDeleteId(null);
      showToast('Mapa apagado.');
      return;
    }
    setConfirmDeleteId(draft.id);
    setTimeout(
      () => setConfirmDeleteId((cur) => (cur === draft.id ? null : cur)),
      3200
    );
  };

  /* ---------------------- Edição do grid ---------------------- */

  const spawnPoints = draft?.spawnPoints;
  const spawnByCell = useMemo(() => new Map(spawnPoints?.map((point) => [chaveCelula(point.x, point.y), point])), [spawnPoints]);

  const npcChoices = useMemo(() => fichas.map(npcChoice), [fichas]);
  const monsterChoices = useMemo(() => Object.values(monsters).map(monsterChoice)
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')), [monsters]);
  const choices = useMemo(() => new Map([...npcChoices, ...monsterChoices]
    .map((choice) => [residentSourceKey(choice), choice])), [npcChoices, monsterChoices]);
  const residents = draft?.residents;
  const residentRows = useMemo<ResidentRow[]>(() => (residents ?? []).map((entry) => ({
    entry, choice: choices.get(residentSourceKey(entry)),
  })), [residents, choices]);
  const residentTiles = useMemo(() => {
    const tiles = new Map<string, ResidentRow[]>();
    for (const row of residentRows) {
      if (!row.choice) continue;
      for (const { x, y } of getOccupiedCells(row.entry, row.choice.width, row.choice.height)) {
        const k = chaveCelula(x, y);
        const previous = tiles.get(k);
        if (previous) previous.push(row);
        else tiles.set(k, [row]);
      }
    }
    return tiles;
  }, [residentRows]);
  const brush = tool === 'resident' ? residentBrush : null;
  const residentPreview = useMemo(() => new Set(brush && residentCursor
    ? getOccupiedCells(residentCursor, brush.choice.width, brush.choice.height).map(({ x, y }) => chaveCelula(x, y)) : []), [brush, residentCursor]);

  const cabeResidente = useCallback((pos: GridPoint, candidate: ResidentBrush): boolean => Boolean(draft &&
    getOccupiedCells(pos, candidate.choice.width, candidate.choice.height).every((point) =>
      validMapAnchor(draft, point) && !residentTiles.get(chaveCelula(point.x, point.y))?.some((row) => row.entry.id !== candidate.movingId))), [draft, residentTiles]);
  const previewValido = !!brush && !!residentCursor && cabeResidente(residentCursor, brush);

  const startResidentMark = (candidate: ResidentBrush) => {
    setResidentBrush(candidate);
    setResidentCursor(null);
    setTool('resident');
    gridRef.current?.parentElement?.scrollIntoView({ block: 'nearest' });
  };
  const stopResidentMark = () => {
    setResidentBrush(null);
    setResidentCursor(null);
    setTool('impassable');
  };
  const marcarResidente = (pos: GridPoint) => {
    if (!draft || !brush) return;
    if (!cabeResidente(pos, brush)) {
      showToast('A unidade precisa caber inteira em casas livres, sem obstáculos, buracos ou água profunda.');
      return;
    }
    if (brush.movingId) {
      patch({ residents: (residents ?? []).map((entry) => entry.id === brush.movingId ? { ...entry, ...pos } : entry) });
      stopResidentMark();
      return;
    }
    const { kind, sourceId, label } = brush.choice;
    const entry: MapResident = {
      ...pos, kind, sourceId, label,
      id: `resident_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    };
    patch({ residents: [...(residents ?? []), entry] });
  };

  const escolherQueda = (k: string) => {
    if (isFallTerrain(draft?.terrain[k])) setFallLinkCell(k);
    else showToast('Escolha um Buraco ou uma casa de Água 3 para configurar a ligação.');
  };

  const adicionarSpawn = (x: number, y: number) => {
    if (!draft) return;
    const k = chaveCelula(x, y);
    if (spawnByCell.has(k)) {
      showToast('Esta casa já tem um ponto de spawn. Edite-o no bloco Spawn.');
      return;
    }
    if (!validMapAnchor(draft, { x, y })) {
      showToast('Escolha uma casa livre, sem obstáculo, buraco ou água profunda, para o spawn.');
      return;
    }
    const pontos = spawnPoints ?? [];
    const names = new Set(pontos.map((point) => point.label));
    let index = pontos.length + 1;
    while (names.has(`Spawn ${index}`)) index++;
    const ponto: MapSpawnPoint = { x, y, id: `spawn_${k}`, label: `Spawn ${index}` };
    patch({ spawnPoints: [...pontos, ponto], defaultSpawnId: pontos.length === 0 ? ponto.id : draft.defaultSpawnId });
  };

  const alternarEscada = (x: number, y: number, direction: StairDirection) => {
    if (!draft) return;
    const existente = draft.stairs.find((s) => s.x === x && s.y === y);
    if (existente) {
      patch({ stairs: draft.stairs.filter((s) => s.id !== existente.id) });
      return;
    }
    if (celulaTemEscada(draft, x, y)) return;

    const nova: MapStair = {
      id: gerarStairId(),
      x,
      y,
      direction,
      label:
        direction === 'up'
          ? `Escada de subida (${x},${y})`
          : `Escada de descida (${x},${y})`,
      targetMapId: null,
      targetStairId: null,
    };
    patch({ stairs: [...draft.stairs, nova] });
  };

  /* ---------------------- Pincel (arrastar para pintar) ---------------------- */

  /** Início da pincelada: pinta o primeiro quadrado e guarda a área a alterar. */
  const iniciarPintura = (x: number, y: number) => {
    if (!draft || tool === 'spawn' || tool === 'fall_link' || tool === 'resident') return;

    // Escadas continuam a ser um clique = uma escada (sem arrasto)
    if (tool === 'stair_up' || tool === 'stair_down') {
      alternarEscada(x, y, tool === 'stair_up' ? 'up' : 'down');
      return;
    }

    const k = chaveCelula(x, y);
    const terrain = { ...draft.terrain };

    // O primeiro quadrado decide se a pincelada pinta ou apaga:
    // · "Limpar" apaga sempre
    // · começar sobre o mesmo terreno apaga (funciona como borracha)
    // · caso contrário pinta
    const aplicar = tool !== 'normal' && terrain[k] !== tool;
    if (aplicar) terrain[k] = tool;
    else delete terrain[k];

    strokeRef.current = {
      mapId: draft.id,
      tool,
      aplicar,
      visitadas: new Set([k]),
      terrain,
      ultimo: { x, y },
    };
    setPintando(true);
    setDraft({ ...draft, terrain });
  };

  /** Passar por cima de outro quadrado com o botão pressionado continua a pintar. */
  const continuarPintura = (x: number, y: number) => {
    const stroke = strokeRef.current;
    if (!stroke) return;
    const atual = draftRef.current;
    if (!atual || atual.id !== stroke.mapId) return;

    const pintarUm = (cx: number, cy: number) => {
      const k = chaveCelula(cx, cy);
      if (stroke.visitadas.has(k)) return;
      stroke.visitadas.add(k);
      // Durante o arrasto repete sempre a mesma ação da pincelada
      if (stroke.aplicar) {
        stroke.terrain[k] = stroke.tool;
      } else if (
        stroke.tool === 'normal' ||
        stroke.terrain[k] === stroke.tool
      ) {
        delete stroke.terrain[k];
      }
    };

    // Arrastos rápidos saltam quadrados: interpola uma linha entre o último
    // quadrado visitado e o atual (Bresenham) para a área ficar contínua.
    const { x: x0, y: y0 } = stroke.ultimo;
    const dx = Math.abs(x - x0);
    const dy = Math.abs(y - y0);
    const sx = x0 < x ? 1 : -1;
    const sy = y0 < y ? 1 : -1;
    let err = dx - dy;
    let cx = x0;
    let cy = y0;
    let guarda = 0;
    while (guarda++ < 512) {
      pintarUm(cx, cy);
      if (cx === x && cy === y) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }

    stroke.ultimo = { x, y };
    setDraft({ ...atual, terrain: { ...stroke.terrain } });
  };

  /** Fim da pincelada: grava o mapa uma única vez. */
  const terminarPintura = useCallback(() => {
    const stroke = strokeRef.current;
    if (!stroke) return;
    strokeRef.current = null;
    setPintando(false);

    const atual = draftRef.current;
    if (!atual || atual.id !== stroke.mapId) return;

    guardarDraft({ ...atual, terrain: { ...stroke.terrain } });
  }, [guardarDraft]);

  // Soltar o botão em qualquer ponto da janela termina a pincelada
  useEffect(() => {
    const aoSoltar = () => terminarPintura();
    window.addEventListener('pointerup', aoSoltar);
    window.addEventListener('pointercancel', aoSoltar);
    window.addEventListener('blur', aoSoltar);
    return () => {
      window.removeEventListener('pointerup', aoSoltar);
      window.removeEventListener('pointercancel', aoSoltar);
      window.removeEventListener('blur', aoSoltar);
    };
  }, [terminarPintura]);

  const terrainAtLink = fallLinkCell ? draft?.terrain[fallLinkCell] : null;
  const fallKind = isFallTerrain(terrainAtLink) ? terrainAtLink : null;
  const linkedCell = fallKind ? fallLinkCell : null;
  const fallLink = linkedCell ? fallLinkAt(draft, linkedCell) : null;
  const fallDestination = fallLink?.targetMapId ?? '';
  const fallTargetMap = mapCatalog.maps[fallDestination];
  const fallArrival = fallLink?.arrival ?? null;
  const setFallDestination = (targetMapId: string) => {
    if (!draft || !linkedCell || !fallKind) return;
    setFallArrivalOpen(false);
    const field = FALL_LINK_FIELDS[fallKind];
    const links = { ...draft[field] };
    if (targetMapId && targetMapId !== draft.id && mapCatalog.maps[targetMapId]) {
      links[linkedCell] = { targetMapId, arrival: targetMapId === fallDestination ? fallArrival : null };
    } else delete links[linkedCell];
    patch({ [field]: links });
  };
  const setFallArrival = (arrival: GridPoint | null) => {
    if (!draft || !linkedCell || !fallKind || !fallLink || !fallTargetMap || (arrival && !validMapAnchor(fallTargetMap, arrival))) return;
    const field = FALL_LINK_FIELDS[fallKind];
    patch({ [field]: { ...draft[field], [linkedCell]: { ...fallLink, arrival } } });
    setFallArrivalOpen(false);
  };

  const atualizarEscada = (stairId: string, partial: Partial<MapStair>) => {
    if (!draft) return;
    patch({
      stairs: draft.stairs.map((s) =>
        s.id === stairId ? { ...s, ...partial } : s
      ),
    });
  };

  const removerEscada = (stairId: string) => {
    if (!draft) return;
    patch({ stairs: draft.stairs.filter((s) => s.id !== stairId) });
  };

  /**
   * Garante uma escada de retorno no mapa de destino: o mestre fica sempre com
   * ligação de ida e volta entre níveis (sem precisar de a criar à mão).
   */
  const garantirEscadaDeRetorno = (
    mapaDestino: GameMap,
    stairOrigem: MapStair
  ): { mapa: GameMap; criada: boolean } => {
    if (!draft) return { mapa: mapaDestino, criada: false };
    const jaTemRetorno = mapaDestino.stairs.some(
      (st) => st.targetMapId === draft.id
    );
    if (jaTemRetorno) return { mapa: mapaDestino, criada: false };

    // Célula livre: no centro do mapa de destino, evitando escadas existentes
    let x = Math.min(mapaDestino.largura - 1, Math.floor(mapaDestino.largura / 2));
    let y = Math.min(mapaDestino.altura - 1, Math.floor(mapaDestino.altura / 2));
    const livre = (cx: number, cy: number) =>
      cx >= 0 &&
      cy >= 0 &&
      cx < mapaDestino.largura &&
      cy < mapaDestino.altura &&
      !escadaNaCelula(mapaDestino, cx, cy);
    if (!livre(x, y)) {
      const maxRaio = Math.max(mapaDestino.largura, mapaDestino.altura);
      let achou = false;
      for (let raio = 0; raio <= maxRaio && !achou; raio++) {
        for (let dy = -raio; dy <= raio && !achou; dy++) {
          for (let dx = -raio; dx <= raio && !achou; dx++) {
            if (raio > 0 && Math.abs(dx) !== raio && Math.abs(dy) !== raio) continue;
            if (livre(x + dx, y + dy)) {
              x += dx;
              y += dy;
              achou = true;
            }
          }
        }
      }
    }

    const retorno: MapStair = {
      id: gerarStairId(),
      x,
      y,
      direction: stairOrigem.direction === 'up' ? 'down' : 'up',
      label:
        stairOrigem.direction === 'up'
          ? `Escada de descida para ${draft.nome}`
          : `Escada de subida para ${draft.nome}`,
      targetMapId: draft.id,
      targetStairId: stairOrigem.id,
    };

    return {
      mapa: {
        ...mapaDestino,
        stairs: [...mapaDestino.stairs, retorno],
        atualizadoEm: Date.now(),
      },
      criada: true,
    };
  };

  const criarMapaELigar = (stairId: string) => {
    if (!draft) return;
    const stairOrigem = draft.stairs.find((st) => st.id === stairId);
    if (!stairOrigem) return;

    const novo = criarMapaEmBranco(
      `Nível de ${draft.nome}`,
      Math.max(10, Math.round(draft.largura * 0.8)),
      Math.max(8, Math.round(draft.altura * 0.8))
    );
    const { mapa: destino } = garantirEscadaDeRetorno(novo, stairOrigem);
    upsertMap(destino);

    const retorno = destino.stairs.find((st) => st.targetMapId === draft.id);
    atualizarEscada(stairId, {
      targetMapId: destino.id,
      targetStairId: retorno ? retorno.id : null,
    });
    agruparMapasNaMesmaPasta(draft.id, destino.id);
    showToast(`Mapa "${destino.nome}" criado com escada de retorno.`);
  };

  /** Liga uma escada a um mapa já existente (criando o retorno se faltar). */
  const ligarAEscadaExistente = (stairId: string) => {
    if (!draft || !novaLigacaoMapa) return;
    const destino = mapCatalog.maps[novaLigacaoMapa];
    if (!destino) return;
    const stairOrigem = draft.stairs.find((st) => st.id === stairId);
    if (!stairOrigem) return;

    const { mapa: destinoComRetorno, criada } = garantirEscadaDeRetorno(
      destino,
      stairOrigem
    );
    if (criada) upsertMap(destinoComRetorno);

    const retorno = destinoComRetorno.stairs.find(
      (st) => st.targetMapId === draft.id
    );
    atualizarEscada(stairId, {
      targetMapId: destinoComRetorno.id,
      targetStairId: retorno ? retorno.id : null,
    });
    agruparMapasNaMesmaPasta(draft.id, destinoComRetorno.id);
    setNovaLigacaoMapa('');
    showToast(
      criada
        ? `Ligado a "${destinoComRetorno.nome}" com escada de retorno criada.`
        : `Ligado a "${destinoComRetorno.nome}".`
    );
  };

  /* ---------------------- Pré-visualização da névoa ---------------------- */

  const fogCells = useMemo(() => {
    if (!draft || !previewFog || draft.fog.mode !== 'exploration') return null;
    const board = boardDoMapa(draft);
    const isCurrentMap = draft.id === partida.board.id;
    const parked = posicoesDosResidentes(partida);
    for (const unit of Object.values(partida.characters)) {
      if ((unit.mapId ?? partida.board.id) !== draft.id) continue;
      const position = isCurrentMap ? unit.position
        : parked.has(unit.id) ? parked.get(unit.id) ?? null : draft.placements[unit.id] ?? null;
      const candidate = { ...unit, position };
      if (unidadeRevelaMapa(board, candidate)) return calcularVisaoDaUnidade(board, candidate, draft.fog.range);
    }
    // A prévia não usa escadas, pontos de spawn ou residentes ainda não posicionados.
    return calcularVisaoDaUnidade(board, null, draft.fog.range);
  }, [draft, partida, previewFog]);

  const celulas = useMemo(() => {
    if (!draft) return [] as Array<{ x: number; y: number }>;
    const out: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < draft.altura; y++) {
      for (let x = 0; x < draft.largura; x++) out.push({ x, y });
    }
    return out;
  }, [draft?.largura, draft?.altura]);

  const residentAnchors = useMemo(() => brush ? new Set(celulas.filter((pos) => cabeResidente(pos, brush))
    .map(({ x, y }) => chaveCelula(x, y))) : null, [celulas, brush, cabeResidente]);
  const selectionMode = tool === 'spawn' || tool === 'fall_link' || !!brush;
  const focusKey = draft
    ? chaveCelula(Math.min(gridFocus.x, draft.largura - 1), Math.min(gridFocus.y, draft.altura - 1))
    : '0,0';
  const toolName = tool === 'spawn' ? 'Spawn' : brush ? 'Povoamento' : [...TERRAIN_TOOLS, ...NAVIGATION_TOOLS].find((item) => item.id === tool)?.name;
  const toolHint = brush ? `${brush.choice.label} (${brush.choice.width}×${brush.choice.height}) · ${brush.movingId ? 'Escolha a nova posição.' : 'Clique para colocar uma unidade; repita para adicionar outra.'}`
    : tool === 'spawn' ? 'Clique em uma casa livre para adicionar um spawn.'
    : tool === 'fall_link' ? 'Selecione um Buraco ou uma casa de Água 3 para configurar a queda.'
    : tool.startsWith('stair_') ? 'Clique para colocar ou remover uma escada.'
    : 'Clique e arraste para pintar áreas.';

  /** Item da lista de mapas (usado dentro de cada pasta). */
  const renderMapItem = (m: GameMap) => {
    const orfas = m.stairs.filter(
      (s) => !s.targetMapId || !mapCatalog.maps[s.targetMapId]
    ).length;
    const isActive = m.id === activeMapId;
    const isDefault = m.id === mapCatalog.defaultMapId;
    return (
      <button
        key={m.id}
        type="button"
        className={`${styles.mapItem} ${
          m.id === selectedId ? styles.mapItemActive : ''
        }`}
        onClick={() => setSelectedId(m.id)}
      >
        <span style={{ minWidth: 0 }}>
          <span
            className={styles.mapItemName}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            {isActive && (
              <MapPin
                size={12}
                style={{ flexShrink: 0 }}
                aria-label="Mapa em jogo"
              />
            )}
            {m.nome}
            {isDefault && (
              <Star
                size={11}
                fill="currentColor"
                style={{ flexShrink: 0 }}
                aria-label="Mapa predefinido"
              />
            )}
          </span>
          <span className={styles.mapItemMeta}>
            {m.largura}×{m.altura} • {m.stairs.length} escada
            {m.stairs.length === 1 ? '' : 's'} •{' '}
            {m.fog.mode === 'exploration' ? `Névoa ${m.fog.range}q` : 'Dia'}
          </span>
        </span>
        <span
          className={`${styles.stairBadge} ${
            orfas > 0 ? styles.stairBadgeWarn : ''
          }`}
        >
          {orfas > 0 ? `${orfas} sem ligação` : 'OK'}
        </span>
      </button>
    );
  };

  return (
    <div className={styles.screen}>
      <div className={styles.container}>
        <header className={styles.topBar}>
          <div className={styles.titleGroup}>
            <h1 className={styles.title}>Glossário — Mapas do Tabuleiro</h1>
            <p className={styles.subtitle}>
              Editor de terrenos, spawn, povoamento, ligações e visão
            </p>
          </div>

          <div className={styles.topActions}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => setActiveScreen('glossario_locais')}
            >
              <ChevronLeft size={13} /> Locais
            </button>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => setActiveScreen('glossario')}
            >
              Glossário
            </button>
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => {
                // Leva o mapa em edição para o modo de jogo
                if (draft && draft.id !== activeMapId) switchMap(draft.id);
                setActiveScreen('tabuleiro');
              }}
              title={
                draft
                  ? `Abrir o Tabuleiro com "${draft.nome}"`
                  : 'Abrir o Tabuleiro'
              }
            >
              <LayoutGrid size={13} /> Tabuleiro
            </button>
          </div>
        </header>

        <div className={styles.workspace}>
          {/* Lista de mapas */}
          <aside className={styles.panel}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                Mapas ({allMaps.length})
              </h2>
              <button
                type="button"
                className={styles.btnPrimary}
                style={{ padding: '5px 10px', fontSize: 10.5 }}
                onClick={() => handleCreate(null)}
              >
                <Plus size={13} />
                <span>Novo</span>
              </button>
            </div>

            {allMaps.length === 0 ? (
              <div className={styles.emptyState}>
                Nenhum mapa criado. Clica em “Novo” para começar.
              </div>
            ) : (
              <div className={styles.folderTree}>
                {/* Criar pasta */}
                {mostrarNovaPasta ? (
                  <div className={styles.folderCreateRow}>
                    <input
                      className={styles.input}
                      placeholder="Nome da pasta (ex.: Masmorra do Vale)"
                      value={novaPastaNome}
                      autoFocus
                      onChange={(e) => setNovaPastaNome(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && novaPastaNome.trim()) {
                          const id = createMapFolder(novaPastaNome.trim());
                          setPastaAberta(id);
                          setNovaPastaNome('');
                          setMostrarNovaPasta(false);
                          showToast('Pasta criada. Move ou cria mapas dentro dela.');
                        }
                        if (e.key === 'Escape') setMostrarNovaPasta(false);
                      }}
                    />
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      style={{ padding: '5px 9px', fontSize: 10.5 }}
                      onClick={() => {
                        if (!novaPastaNome.trim()) return;
                        const id = createMapFolder(novaPastaNome.trim());
                        setPastaAberta(id);
                        setNovaPastaNome('');
                        setMostrarNovaPasta(false);
                        showToast('Pasta criada. Move ou cria mapas dentro dela.');
                      }}
                    >
                      Criar
                    </button>
                    <button
                      type="button"
                      className={styles.rowRemove}
                      onClick={() => {
                        setMostrarNovaPasta(false);
                        setNovaPastaNome('');
                      }}
                      aria-label="Cancelar"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={styles.folderCreateBtn}
                    onClick={() => setMostrarNovaPasta(true)}
                  >
                    <FolderPlus size={13} />
                    <span>Nova Pasta de Mapas</span>
                  </button>
                )}

                {/* Pastas existentes */}
                {pastas.map((pasta) => {
                  const mapasDaPastaAtual = mapasDaPasta(mapCatalog, pasta.id);
                  const aberta =
                    pastaAberta === pasta.id ||
                    (pastaAberta === null &&
                      mapasDaPastaAtual.some((m) => m.id === selectedId));
                  return (
                    <div key={pasta.id} className={styles.folderGroup}>
                      <div
                        className={`${styles.folderHeader} ${
                          aberta ? styles.folderHeaderOpen : ''
                        }`}
                      >
                        <button
                          type="button"
                          className={styles.folderToggle}
                          onClick={() =>
                            setPastaAberta(aberta ? null : pasta.id)
                          }
                          title={aberta ? 'Fechar pasta' : 'Abrir pasta'}
                        >
                          <Layers size={13} />
                          {pastaEmEdicao === pasta.id ? (
                            <input
                              className={styles.folderNameInput}
                              value={pastaEmEdicaoNome}
                              autoFocus
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                setPastaEmEdicaoNome(e.target.value)
                              }
                              onBlur={() => {
                                renameMapFolder(pasta.id, pastaEmEdicaoNome);
                                setPastaEmEdicao(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  renameMapFolder(pasta.id, pastaEmEdicaoNome);
                                  setPastaEmEdicao(null);
                                }
                                if (e.key === 'Escape') setPastaEmEdicao(null);
                              }}
                            />
                          ) : (
                            <span className={styles.folderNome}>
                              {pasta.nome}
                              <span className={styles.folderCount}>
                                {mapasDaPastaAtual.length}
                              </span>
                            </span>
                          )}
                        </button>

                        <div
                          className={styles.folderActions}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className={styles.iconMini}
                            title="Renomear pasta"
                            onClick={() => {
                              setPastaEmEdicao(pasta.id);
                              setPastaEmEdicaoNome(pasta.nome);
                            }}
                          >
                            <Save size={11} />
                          </button>
                          <button
                            type="button"
                            className={styles.iconMini}
                            title="Novo mapa nesta pasta"
                            onClick={() => handleCreate(pasta.id)}
                          >
                            <Plus size={12} />
                          </button>
                          <button
                            type="button"
                            className={styles.iconMini}
                            title="Apagar pasta (os mapas ficam sem pasta)"
                            onClick={() => deleteMapFolder(pasta.id)}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>

                      {aberta && (
                        <div className={styles.folderMaps}>
                          {mapasDaPastaAtual.length === 0 ? (
                            <div className={styles.folderEmpty}>
                              Pasta vazia — move mapas para aqui ou cria um novo.
                            </div>
                          ) : (
                            mapasDaPastaAtual.map((m) => renderMapItem(m))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Sem pasta */}
                <div className={styles.folderGroup}>
                  <div className={styles.folderHeader}>
                    <button
                      type="button"
                      className={styles.folderToggle}
                      onClick={() =>
                        setPastaAberta(
                          pastaAberta === 'sem-pasta' ? null : 'sem-pasta'
                        )
                      }
                    >
                      <Layers size={13} />
                      <span className={styles.folderNome}>
                        Sem pasta
                        <span className={styles.folderCount}>
                          {semPasta.length}
                        </span>
                      </span>
                    </button>
                  </div>
                  {(pastaAberta === 'sem-pasta' ||
                    (pastaAberta === null &&
                      semPasta.some((m) => m.id === selectedId))) && (
                    <div className={styles.folderMaps}>
                      {semPasta.length === 0 ? (
                        <div className={styles.folderEmpty}>
                          Todos os mapas estão em pastas.
                        </div>
                      ) : (
                        semPasta.map((m) => renderMapItem(m))
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </aside>

          {/* Editor */}
          <main className={styles.panel}>
            {!draft ? (
              <div className={styles.emptyState}>
                Selecione um mapa para editar.
              </div>
            ) : (
              <div className={styles.editorStack}>
                {/* Identidade + dimensões */}
                <div>
                  <div className={styles.formGrid2}>
                    <div className={styles.field}>
                      <label className={styles.label}>Nome do Mapa</label>
                      <input
                        className={styles.input}
                        value={draft.nome}
                        onChange={(e) =>
                          setDraft({ ...draft, nome: e.target.value })
                        }
                        onBlur={() =>
                          patch({ nome: draft.nome.trim() || 'Mapa' })
                        }
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>
                        Descrição / Ambiente
                      </label>
                      <input
                        className={styles.input}
                        placeholder="Ex: Cripta húmida sob as ruínas"
                        value={draft.descricao}
                        onChange={(e) =>
                          setDraft({ ...draft, descricao: e.target.value })
                        }
                        onBlur={() => patch({ descricao: draft.descricao })}
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Pasta de Mapas</label>
                      <select
                        className={styles.select}
                        value={draft.folderId ?? ''}
                        onChange={(e) => {
                          const folderId = e.target.value || null;
                          setDraft({ ...draft, folderId });
                          setMapFolder(draft.id, folderId);
                          if (folderId) setPastaAberta(folderId);
                        }}
                        title="Agrupa este mapa com os andares ligados"
                      >
                        <option value="">— Sem pasta —</option>
                        {pastas.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Nova pasta</label>
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        style={{ height: 34 }}
                        onClick={() => {
                          const id = createMapFolder(`Pasta de ${draft.nome}`);
                          setDraft({ ...draft, folderId: id });
                          setMapFolder(draft.id, id);
                          setPastaAberta(id);
                          showToast('Pasta criada e associada a este mapa.');
                        }}
                      >
                        <FolderPlus size={13} />
                        <span>Criar pasta com este mapa</span>
                      </button>
                    </div>
                  </div>

                  <div className={styles.formGrid3} style={{ marginTop: 10 }}>
                    <div className={styles.field}>
                      <label className={styles.label}>Largura (quad.)</label>
                      <input
                        type="number"
                        min={4}
                        max={60}
                        className={styles.input}
                        value={draft.largura}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            largura: Number(e.target.value) || draft.largura,
                          })
                        }
                        onBlur={() =>
                          patch(
                            normalizarMapa({
                              ...draft,
                              largura: draft.largura,
                            })
                          )
                        }
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Altura (quad.)</label>
                      <input
                        type="number"
                        min={4}
                        max={60}
                        className={styles.input}
                        value={draft.altura}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            altura: Number(e.target.value) || draft.altura,
                          })
                        }
                        onBlur={() =>
                          patch(
                            normalizarMapa({
                              ...draft,
                              altura: draft.altura,
                            })
                          )
                        }
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Tamanhos rápidos</label>
                      <select
                        className={styles.select}
                        value=""
                        onChange={(e) => {
                          const preset = SIZE_PRESETS[Number(e.target.value)];
                          if (!preset) return;
                          patch(
                            normalizarMapa({
                              ...draft,
                              largura: preset.w,
                              altura: preset.h,
                            })
                          );
                        }}
                      >
                        <option value="">Escolher…</option>
                        {SIZE_PRESETS.map((p, i) => (
                          <option key={p.label} value={i}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Preset de visão */}
                <section>
                  <h3 className={styles.subTitle}>
                    Predefinição de Visão (modo de jogo)
                  </h3>
                  <div className={styles.toolRow}>
                    <button
                      type="button"
                      className={`${styles.toolChip} ${
                        draft.fog.mode === 'day' ? styles.toolChipActive : ''
                      }`}
                      onClick={() =>
                        patch({ fog: { ...draft.fog, mode: 'day' } })
                      }
                    >
                      <Sun size={13} /> Dia (mapa completo)
                    </button>
                    <button
                      type="button"
                      className={`${styles.toolChip} ${
                        draft.fog.mode === 'exploration'
                          ? styles.toolChipActive
                          : ''
                      }`}
                      onClick={() =>
                        patch({ fog: { ...draft.fog, mode: 'exploration' } })
                      }
                    >
                      <Moon size={13} /> Exploração (névoa)
                    </button>

                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        color: 'var(--color-pergaminho-400)',
                      }}
                    >
                      Alcance
                      <input
                        type="number"
                        min={1}
                        max={40}
                        className={styles.input}
                        style={{ width: 72 }}
                        value={draft.fog.range}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            fog: {
                              ...draft.fog,
                              range: Number(e.target.value) || draft.fog.range,
                            },
                          })
                        }
                        onBlur={() =>
                          patch({
                            fog: {
                              ...draft.fog,
                              range: Math.max(
                                1,
                                Math.min(40, Math.round(draft.fog.range))
                              ),
                            },
                          })
                        }
                      />
                    </label>

                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        color: 'var(--color-pergaminho-400)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={draft.fog.locked}
                        onChange={(e) =>
                          patch({
                            fog: { ...draft.fog, locked: e.target.checked },
                          })
                        }
                      />
                      Trancar no Tabuleiro (jogo)
                    </label>

                    <button
                      type="button"
                      className={`${styles.toolChip} ${
                        previewFog ? styles.toolChipActive : ''
                      }`}
                      onClick={() => setPreviewFog(!previewFog)}
                      aria-pressed={previewFog}
                      title="Pré-visualizar a névoa no editor (modo de edição)"
                    >
                      {previewFog ? <Eye size={12} /> : <EyeOff size={12} />}
                      Pré-visualizar névoa
                    </button>
                  </div>
                  <p className={styles.hint} style={{ marginTop: 6 }}>
                    No Tabuleiro esta predefinição é aplicada automaticamente ao
                    entrar no mapa. Com “Trancar” ativo, os controlos de visão
                    ficam bloqueados em jogo — aqui no editor podes sempre
                    alterá-los. Sem NPC ou ficha no grid, o mapa fica todo escuro.
                    Desative a prévia para ver o terreno enquanto edita.
                  </p>
                </section>

                <section className={styles.spawnPanel} aria-label="Spawn">
                  <div className={styles.sectionHeader}>
                    <h3 className={styles.spawnTitle}><MapPin size={14} /> Spawn</h3>
                    <button
                      type="button"
                      className={`${styles.toolChip} ${tool === 'spawn' ? styles.toolChipActive : ''}`}
                      aria-pressed={tool === 'spawn'}
                      onClick={() => setTool(tool === 'spawn' ? 'impassable' : 'spawn')}
                    >
                      {tool === 'spawn' ? <X size={13} /> : <Plus size={13} />}
                      {tool === 'spawn' ? 'Concluir marcação' : 'Adicionar ponto'}
                    </button>
                  </div>
                  <p className={styles.hint}>
                    {tool === 'spawn'
                      ? 'Clique nas casas livres do grid para marcar os pontos de entrada.'
                      : 'Marque pontos de entrada e use a estrela para definir qual vem selecionado ao adicionar uma unidade.'}
                  </p>
                  {!!spawnPoints?.length && (
                    <div className={styles.spawnList}>
                      {spawnPoints.map((point) => {
                        const isDefault = point.id === draft.defaultSpawnId;
                        return (
                          <div key={point.id} className={styles.spawnRow}>
                            <span className={styles.spawnCoords}><MapPin size={13} /> ({point.x}, {point.y})</span>
                            <input
                              className={styles.input}
                              defaultValue={point.label}
                              maxLength={60}
                              aria-label={`Nome do spawn em (${point.x}, ${point.y})`}
                              onBlur={(event) => {
                                const label = event.currentTarget.value.trim() || point.label;
                                event.currentTarget.value = label;
                                if (label !== point.label) patch({ spawnPoints: spawnPoints.map((p) => p.id === point.id ? { ...p, label } : p) });
                              }}
                              onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                            />
                            <button
                              type="button"
                              className={`${styles.toolChip} ${styles.spawnDefault} ${isDefault ? styles.toolChipActive : ''}`}
                              aria-label={`Spawn padrão: ${point.label}`}
                              aria-pressed={isDefault}
                              title={isDefault ? 'Remover como padrão' : 'Definir como spawn padrão'}
                              onClick={() => patch({ defaultSpawnId: isDefault ? null : point.id })}
                            >
                              <Star size={13} fill={isDefault ? 'currentColor' : 'none'} />
                              <span>Padrão</span>
                            </button>
                            <button
                              type="button"
                              className={styles.rowRemove}
                              aria-label={`Remover spawn ${point.label}`}
                              title="Remover ponto de spawn"
                              onClick={() => patch({
                                spawnPoints: spawnPoints.filter((p) => p.id !== point.id),
                                defaultSpawnId: isDefault ? null : draft.defaultSpawnId,
                              })}
                            >
                              <Trash2 size={12} />
                            </button>
                            {!validMapAnchor(draft, point) && (
                              <small className={styles.anchorWarning}>Casa bloqueada. A unidade será colocada na área livre mais próxima.</small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <MapPopulationPanel
                  key={draft.id}
                  choices={{ npc: npcChoices, monster: monsterChoices }}
                  rows={residentRows}
                  brush={brush}
                  isValid={({ entry, choice }) => !!choice && cabeResidente(entry, { choice, movingId: entry.id })}
                  onMark={startResidentMark}
                  onCancel={stopResidentMark}
                  onRemove={(id) => {
                    if (brush?.movingId === id) stopResidentMark();
                    patch({ residents: residentRows.filter(({ entry }) => entry.id !== id).map(({ entry }) => entry) });
                  }}
                />

                {/* Água e buracos usam os mesmos pincéis dos demais terrenos. */}
                <section aria-label="Editor do grid">
                  <div className={styles.editorTools}>
                    <div className={styles.toolGroup} role="group" aria-label="Terrenos">
                      <h3 className={styles.subTitle}>Terrenos</h3>
                      <div className={styles.toolRow}>
                        {TERRAIN_TOOLS.map(({ id, name, icon: Icon }) => (
                          <button
                            key={id}
                            type="button"
                            className={`${styles.toolChip} ${tool === id ? styles.toolChipActive : ''}`}
                            aria-pressed={tool === id}
                            title={id === 'normal' ? 'Limpar terreno' : terrainDescription(id)}
                            onClick={() => setTool(id)}
                          >
                            <Icon size={12} aria-hidden="true" /> {name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className={styles.toolGroup} role="group" aria-label="Navegação entre mapas">
                      <h3 className={styles.subTitle}>Navegação</h3>
                      <div className={styles.toolRow}>
                        {NAVIGATION_TOOLS.map(({ id, name, icon: Icon }) => (
                          <button
                            key={id}
                            type="button"
                            className={`${styles.toolChip} ${tool === id ? styles.toolChipActive : ''}`}
                            aria-pressed={tool === id}
                            onClick={() => setTool(id)}
                          >
                            <Icon size={12} aria-hidden="true" /> {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {tool === 'fall_link' && (
                    <div className={styles.fallLinkPanel}>
                      <div className={styles.fallLinkHead}>
                        <strong>{linkedCell ? `${fallKind === 'pit' ? 'Buraco' : 'Água 3'} em (${linkedCell.replace(',', ', ')})` : 'Ligação de queda'}</strong>
                        <p className={styles.hint}>
                          {linkedCell ? `Válida ao usar “Registrar queda” em ${fallKind === 'pit' ? 'Buraco' : 'Água'} no Tabuleiro.` : 'Selecione um Buraco ou Água 3 no grid.'}
                        </p>
                      </div>
                      {linkedCell && (
                        <div className={styles.fallLinkFields}>
                          <label className={styles.field}>
                            <span className={styles.label}>Mapa de destino da queda</span>
                            <select
                              className={styles.select}
                              value={fallDestination}
                              onChange={(e) => setFallDestination(e.target.value)}
                            >
                              <option value="">Sem ligação · fica neste mapa</option>
                              {fallDestination && !fallTargetMap && (
                                <option value={fallDestination} disabled>Mapa indisponível</option>
                              )}
                              {allMaps.filter((map) => map.id !== draft.id).map((map) => (
                                <option key={map.id} value={map.id}>{map.nome}</option>
                              ))}
                            </select>
                          </label>
                          {fallTargetMap && (
                            <div className={styles.field}>
                              <span className={styles.label}>Casa de chegada</span>
                              <button type="button" className={styles.btnSecondary} onClick={() => setFallArrivalOpen(true)}>
                                <MapPin size={13} /> {fallArrival ? `Alterar casa (${fallArrival.x}, ${fallArrival.y})` : 'Escolher casa de chegada'}
                              </button>
                              {fallArrival && !validMapAnchor(fallTargetMap, fallArrival) ? (
                                <small className={styles.anchorWarning}>Casa indisponível. Escolha outra ou será usada a área livre mais próxima.</small>
                              ) : !fallArrival ? (
                                <small className={styles.hint}>
                                  Automática: {spawnPointDoMapa(fallTargetMap)?.label ?? 'procura uma área livre no destino'}.
                                </small>
                              ) : null}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  {fallArrivalOpen && linkedCell && fallTargetMap && (
                    <MapArrivalPicker
                      key={`${draft.id}:${linkedCell}:${fallDestination}`}
                      map={fallTargetMap}
                      from={linkedCell}
                      initial={fallArrival}
                      onSave={setFallArrival}
                      onDismiss={() => setFallArrivalOpen(false)}
                    />
                  )}

                  <div className={styles.fogPreviewBar}>
                    <span id={residentHintId}><strong>{toolName}</strong> · {toolHint}</span>
                    <span style={{ opacity: 0.7 }}>
                      {draft.largura}×{draft.altura} • {draft.stairs.length}{' '}
                      escadas
                      {fogCells && (fogCells.visible.size > 0
                        ? ` • névoa ${draft.fog.range}q`
                        : ' • névoa total (sem NPC ou ficha no grid)')}
                    </span>
                    {fogCells && (
                      <button type="button" className={styles.toolChip} onClick={() => setPreviewFog(false)}>
                        <EyeOff size={12} aria-hidden="true" /> Mostrar terreno
                      </button>
                    )}
                    {brush && (
                      <button type="button" className={styles.toolChip} onClick={stopResidentMark}>Concluir povoamento</button>
                    )}
                  </div>

                  <div className={styles.gridScroll}>
                    <div
                      ref={gridRef}
                      role={brush ? 'group' : undefined}
                      aria-label={brush ? 'Grid de povoamento' : undefined}
                      aria-describedby={brush ? residentHintId : undefined}
                      onPointerLeave={brush ? () => setResidentCursor(null) : undefined}
                      className={`${styles.grid} ${
                        pintando ? styles.gridPainting : ''
                      }`}
                      style={{
                        gridTemplateColumns: `repeat(${draft.largura}, 26px)`,
                        gridTemplateRows: `repeat(${draft.altura}, 26px)`,
                      }}
                    >
                      {celulas.map(({ x, y }) => {
                        const k = chaveCelula(x, y);
                        const tipo = draft.terrain[k];
                        const water = isWaterTerrain(tipo) ? WATER_STYLE[tipo] : null;
                        const pit = tipo === 'pit' ? PIT_STYLE : null;
                        const targetLink = fallLinkAt(draft, k);
                        const spawn = spawnByCell.get(k);
                        const covered = residentTiles.get(k)?.[0];
                        const resident = covered?.entry.x === x && covered.entry.y === y ? covered : null;
                        const pos = { x, y };
                        const canSelect = brush ? residentAnchors?.has(k) ?? false
                          : tool === 'fall_link' ? isFallTerrain(tipo) : tool === 'spawn' && validMapAnchor(draft, pos);
                        const linkable = tool === 'fall_link' && canSelect;
                        const label = brush ? `Colocar unidade em (${x}, ${y})`
                          : tool === 'fall_link' ? `Queda na casa (${x}, ${y})` : `Spawn na casa (${x}, ${y})`;
                        const clickMarker = () => brush ? marcarResidente(pos)
                          : tool === 'fall_link' ? escolherQueda(k) : adicionarSpawn(x, y);
                        const escada = draft.stairs.find(
                          (s) => s.x === x && s.y === y
                        );
                        const visivel = fogCells
                          ? fogCells.visible.has(k)
                          : true;
                        const orla = fogCells ? fogCells.edge.has(k) : false;
                        const showMarks = visivel || linkable || tool === 'spawn' || !!brush;

                        const classes = [styles.cell];
                        if (tipo === 'impassable' && showMarks)
                          classes.push(styles.cellImpassable);
                        if (tipo === 'difficult' && showMarks)
                          classes.push(styles.cellDifficult);
                        if (escada && showMarks) classes.push(styles.cellStair);
                        if (linkable) classes.push(styles.cellLinkable);
                        if ((tool === 'spawn' || brush) && canSelect) classes.push(styles.cellSpawnable);
                        if (covered && showMarks) classes.push(covered.entry.kind === 'npc' ? styles.cellResidentNpc : styles.cellResidentMonster);
                        if (brush && residentPreview.has(k)) classes.push(previewValido ? styles.cellResidentPreview : styles.cellResidentBlocked);
                        if (selectionMode && !canSelect) classes.push(styles.cellUnavailable);
                        if (linkable && linkedCell === k) classes.push(styles.cellLinkSelected);
                        if (fogCells && !visivel)
                          classes.push(
                            orla ? styles.cellFogEdge : styles.cellFog
                          );

                        return (
                          <div
                            key={k}
                            className={classes.join(' ')}
                            data-cell={k}
                            data-resident={covered?.entry.kind}
                            style={{
                              background: water?.fill ?? pit?.fill ?? ((x + y) % 2 === 0 ? '#151b26' : '#181f2c'),
                              color: water?.line ?? pit?.line,
                            }}
                            role={selectionMode ? 'button' : undefined}
                            tabIndex={selectionMode ? (focusKey === k ? 0 : -1) : undefined}
                            aria-label={selectionMode ? label : undefined}
                            aria-pressed={linkable ? linkedCell === k : undefined}
                            aria-disabled={selectionMode ? !canSelect : undefined}
                            onFocus={selectionMode ? () => {
                              setGridFocus(pos);
                              if (brush) setResidentCursor(pos);
                            } : undefined}
                            onClick={selectionMode ? clickMarker : undefined}
                            onKeyDown={selectionMode ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                clickMarker();
                                return;
                              }
                              const next = gridPointForKey(e.key, { x, y }, draft.largura, draft.altura);
                              if (!next) return;
                              e.preventDefault();
                              gridRef.current?.querySelector<HTMLElement>(`[data-cell="${chaveCelula(next.x, next.y)}"]`)?.focus();
                            } : undefined}
                            onPointerDown={(e) => {
                              if (e.button !== 0 || selectionMode) return;
                              e.preventDefault();
                              iniciarPintura(x, y);
                            }}
                            onPointerEnter={() => brush ? setResidentCursor(pos) : continuarPintura(x, y)}
                            onDragStart={(e) => e.preventDefault()}
                            title={!showMarks ? `(${x}, ${y}) — Sob a névoa` : `(${x}, ${y}) — ${terrainDescription(tipo ?? 'normal')}${
                              targetLink ? ` → ${mapCatalog.maps[targetLink.targetMapId]?.nome ?? 'Mapa indisponível'}${
                                targetLink.arrival ? ` (${targetLink.arrival.x}, ${targetLink.arrival.y})` : ''
                              }` : ''
                            }${escada ? ` — ${escada.label}` : ''}${spawn ? ` — Spawn: ${spawn.label}` : ''}${covered ? ` — ${covered.choice?.label ?? covered.entry.label}` : ''}`}
                          >
                            {water && (visivel || linkable) && (
                              <>
                                {!escada && !spawn && !resident && <Waves size={13} aria-hidden="true" />}
                                <span className={styles.depthNumber}>{water.level}</span>
                              </>
                            )}
                            {pit && (visivel || linkable) && !escada && !spawn && !resident && <CircleArrowDown className={styles.pitGlyph} size={16} aria-hidden="true" />}
                            {targetLink && (visivel || linkable) && <Link2 className={styles.cellLinkGlyph} size={9} aria-hidden="true" />}
                            {resident && showMarks && (
                              <span className={`${styles.residentGlyph} ${resident.entry.kind === 'npc' ? styles.residentNpc : styles.residentMonster}`} aria-hidden="true">
                                {resident.entry.kind === 'npc' ? <UserRound size={11} /> : <PawPrint size={11} />}
                              </span>
                            )}
                            {spawn && showMarks && (
                              <span className={`${styles.spawnGlyph} ${spawn.id === draft.defaultSpawnId ? styles.spawnGlyphDefault : ''} ${resident ? styles.spawnGlyphStacked : ''}`} aria-hidden="true">
                                <MapPin size={11} />
                              </span>
                            )}
                            {escada && showMarks && !spawn && !resident && (
                              <span
                                className={
                                  escada.direction === 'up'
                                    ? styles.stairUp
                                    : styles.stairDown
                                }
                              >
                                {escada.direction === 'up' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Lista de escadas */}
                <section>
                  <div className={styles.sectionHeader}>
                    <h3 className={styles.subTitle} style={{ margin: 0 }}>
                      Escadas &amp; Ligações ({draft.stairs.length})
                    </h3>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <select
                        className={styles.select}
                        style={{ width: 200 }}
                        value={novaLigacaoMapa}
                        onChange={(e) => setNovaLigacaoMapa(e.target.value)}
                      >
                        <option value="">Ligar a mapa existente…</option>
                        {allMaps
                          .filter((m) => m.id !== draft.id)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nome}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        disabled={!novaLigacaoMapa}
                        onClick={() => {
                          if (!novaLigacaoMapa) return;
                          let x = Math.min(
                            draft.largura - 1,
                            Math.floor(draft.largura / 2)
                          );
                          let y = Math.min(
                            draft.altura - 1,
                            Math.floor(draft.altura / 2)
                          );
                          // Procura uma célula livre para a nova escada
                          const livreAqui = (cx: number, cy: number) =>
                            !escadaNaCelula(draft, cx, cy);
                          if (!livreAqui(x, y)) {
                            let achou = false;
                            for (
                              let raio = 0;
                              raio <= Math.max(draft.largura, draft.altura) && !achou;
                              raio++
                            ) {
                              for (let dy = -raio; dy <= raio && !achou; dy++) {
                                for (let dx = -raio; dx <= raio && !achou; dx++) {
                                  if (
                                    raio > 0 &&
                                    Math.abs(dx) !== raio &&
                                    Math.abs(dy) !== raio
                                  )
                                    continue;
                                  const cx = x + dx;
                                  const cy = y + dy;
                                  if (
                                    cx >= 0 &&
                                    cy >= 0 &&
                                    cx < draft.largura &&
                                    cy < draft.altura &&
                                    livreAqui(cx, cy)
                                  ) {
                                    x = cx;
                                    y = cy;
                                    achou = true;
                                  }
                                }
                              }
                            }
                          }

                          const nova: MapStair = {
                            id: gerarStairId(),
                            x,
                            y,
                            direction: 'down',
                            label: 'Nova escada',
                            targetMapId: novaLigacaoMapa,
                            targetStairId: null,
                          };
                          patch({ stairs: [...draft.stairs, nova] });
                          // liga (e cria o retorno) logo de seguida
                          const destino = mapCatalog.maps[novaLigacaoMapa];
                          if (destino) {
                            const { mapa: comRetorno, criada } =
                              garantirEscadaDeRetorno(destino, nova);
                            if (criada) upsertMap(comRetorno);
                            const retorno = comRetorno.stairs.find(
                              (ds) => ds.targetMapId === draft.id
                            );
                            atualizarEscada(nova.id, {
                              targetStairId: retorno ? retorno.id : null,
                            });
                          }
                          setNovaLigacaoMapa('');
                          showToast('Escada criada e ligada ao mapa escolhido.');
                        }}
                      >
                        <Plus size={13} />
                        <span>Adicionar Escada</span>
                      </button>
                    </div>
                  </div>

                  {draft.stairs.length === 0 ? (
                    <div className={styles.emptyState}>
                      Sem escadas. Usa a ferramenta “Escada” no grid ou liga
                      diretamente a um mapa existente.
                    </div>
                  ) : (
                    <div className={styles.stairList}>
                      {draft.stairs.map((st) => {
                        const destino = st.targetMapId
                          ? mapCatalog.maps[st.targetMapId] ?? null
                          : null;
                        const orfa = Boolean(st.targetMapId) && !destino;
                        return (
                          <div
                            key={st.id}
                            className={`${styles.stairCard} ${
                              orfa ? styles.stairCardOrphan : ''
                            }`}
                          >
                            <input
                              className={styles.input}
                              value={st.label}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  stairs: draft.stairs.map((s) =>
                                    s.id === st.id
                                      ? { ...s, label: e.target.value }
                                      : s
                                  ),
                                })
                              }
                              onBlur={() =>
                                atualizarEscada(st.id, { label: st.label })
                              }
                              title="Etiqueta da escada"
                            />

                            <select
                              className={styles.select}
                              value={st.direction}
                              onChange={(e) =>
                                atualizarEscada(st.id, {
                                  direction: e.target.value as StairDirection,
                                })
                              }
                            >
                              <option value="down">Descer</option>
                              <option value="up">Subir</option>
                            </select>

                            <select
                              className={styles.select}
                              value={st.targetMapId ?? ''}
                              onChange={(e) => {
                                const valor = e.target.value;
                                if (!valor) {
                                  atualizarEscada(st.id, {
                                    targetMapId: null,
                                    targetStairId: null,
                                  });
                                  return;
                                }
                                const destinoEscolhido =
                                  mapCatalog.maps[valor] ?? null;
                                if (!destinoEscolhido) return;
                                const { mapa: comRetorno, criada } =
                                  garantirEscadaDeRetorno(
                                    destinoEscolhido,
                                    st
                                  );
                                if (criada) {
                                  upsertMap(comRetorno);
                                  showToast(
                                    `Escada de retorno criada em "${comRetorno.nome}".`
                                  );
                                }
                                const retorno = comRetorno.stairs.find(
                                  (ds) => ds.targetMapId === draft.id
                                );
                                atualizarEscada(st.id, {
                                  targetMapId: valor,
                                  targetStairId: retorno ? retorno.id : null,
                                });
                                agruparMapasNaMesmaPasta(draft.id, valor);
                              }}
                              title="Mapa de destino"
                            >
                              <option value="">— Sem ligação —</option>
                              {allMaps
                                .filter((m) => m.id !== draft.id)
                                .map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.nome}
                                  </option>
                                ))}
                            </select>

                            <select
                              className={`${styles.select} ${styles.stairTargetStair}`}
                              value={st.targetStairId ?? ''}
                              onChange={(e) =>
                                atualizarEscada(st.id, {
                                  targetStairId: e.target.value || null,
                                })
                              }
                              title="Escada de chegada no mapa de destino"
                              disabled={!destino}
                            >
                              <option value="">Chegada automática</option>
                              {(destino?.stairs ?? []).map((ds) => (
                                <option key={ds.id} value={ds.id}>
                                  {rotuloDirecao(ds.direction)} — {ds.label} (
                                  {ds.x},{ds.y})
                                </option>
                              ))}
                            </select>

                            <div className={styles.toolRow}>
                              <button
                                type="button"
                                className={styles.rowRemove}
                                onClick={() => removerEscada(st.id)}
                                aria-label="Remover escada"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>

                            <span
                              className={styles.hint}
                              style={{ gridColumn: '1 / -1' }}
                            >
                              Célula ({st.x}, {st.y}) •{' '}
                              {destino
                                ? `Ligada a "${destino.nome}"`
                                : st.targetMapId
                                ? 'Destino inexistente — corrige a ligação'
                                : 'Sem ligação'}
                              {' · '}
                              <button
                                type="button"
                                className={styles.toolChip}
                                style={{ padding: '1px 7px', fontSize: 11 }}
                                onClick={() => criarMapaELigar(st.id)}
                              >
                                Criar mapa de destino
                              </button>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Ações */}
                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    flexWrap: 'wrap',
                    paddingTop: 8,
                    borderTop: '1px solid rgba(196, 137, 26, 0.22)',
                  }}
                >
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={() => commit(draft, false)}
                  >
                    <Save size={13} />
                    <span>Guardar Mapa</span>
                  </button>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={handleDuplicate}
                  >
                    <Copy size={13} />
                    <span>Duplicar</span>
                  </button>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => {
                      setDefaultMap(draft.id);
                      showToast('Mapa definido como predefinição da partida.');
                    }}
                  >
                    <Star size={13} /> Usar como predefinição
                  </button>
                  <button
                    type="button"
                    className={`${styles.btnDanger} ${
                      confirmDeleteId === draft.id
                        ? styles.btnDangerConfirm
                        : ''
                    }`}
                    onClick={handleDelete}
                  >
                    <Trash2 size={13} />
                    <span>
                      {confirmDeleteId === draft.id ? 'Confirmar?' : 'Apagar'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
