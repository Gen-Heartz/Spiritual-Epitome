import { describe, expect, it } from 'vitest';
import { boardDoMapa, componenteDeMapas, normalizarCatalogoMapas, normalizarMapa, vizinhosDeAndar } from '../mapEngine';

const entrada = {
  id: 'lago', nome: 'Lago', largura: 6, altura: 6,
  terrain: { '0,0': 'water_1', '1,0': 'water_2', '2,0': 'water_3', '3,0': 'water_3', '6,0': 'water_3', '1.5,0': 'water_3', '5,0': 'water_4' },
  deepWaterLinks: { '0,0': 'gruta', '2,0': 'gruta', '3,0': 'lago', '6,0': 'gruta', '1.5,0': 'gruta' },
};

describe('Ligações de água profunda', () => {
  it('preserva as profundidades e só mantém ligações válidas em casas de nível 3', () => {
    const map = normalizarMapa(entrada);
    expect(map.terrain).toEqual({ '0,0': 'water_1', '1,0': 'water_2', '2,0': 'water_3', '3,0': 'water_3' });
    expect(map.deepWaterLinks).toEqual({ '2,0': { targetMapId: 'gruta', arrival: null } });
    expect(boardDoMapa(map).terrain).toEqual(map.terrain);
    expect(normalizarMapa({ ...map, terrain: { ...map.terrain, '2,0': 'water_2' } }).deepWaterLinks).toEqual({});
    expect(normalizarMapa({ nome: 'Mapa antigo', terrain: { '1,2': 'difficult' } }).deepWaterLinks).toEqual({});
  });

  it('carrega e regrava a chegada de cada casa sem afetar ligações antigas', () => {
    const raw = {
      ...entrada,
      deepWaterLinks: {
        '2,0': { targetMapId: 'gruta', arrival: { x: 5, y: 4 } },
        '3,0': { targetMapId: 'gruta', arrival: { x: -1, y: 7 } },
      },
    };
    const catalog = normalizarCatalogoMapas({ maps: [raw, { id: 'gruta', nome: 'Gruta' }] });
    expect(catalog.maps.lago.deepWaterLinks).toEqual({
      '2,0': { targetMapId: 'gruta', arrival: { x: 5, y: 4 } },
      '3,0': { targetMapId: 'gruta', arrival: null },
    });
    expect(normalizarCatalogoMapas(JSON.parse(JSON.stringify(catalog))).maps.lago.deepWaterLinks)
      .toEqual(catalog.maps.lago.deepWaterLinks);
  });

  it('inclui os dois mapas na navegação sem gerar escadas automáticas', () => {
    const catalog = normalizarCatalogoMapas({ maps: [entrada, { id: 'gruta', nome: 'Gruta' }] });
    expect(componenteDeMapas(catalog, 'gruta').map((map) => map.id)).toEqual(['gruta', 'lago']);
    expect(catalog.maps.gruta.folderId).toBeTruthy();
    expect(catalog.maps.lago.folderId).toBe(catalog.maps.gruta.folderId);
    expect(catalog.maps.gruta.stairs).toEqual([]);
    expect(vizinhosDeAndar(catalog, 'lago')).toEqual({ acima: null, abaixo: null });
  });
});
