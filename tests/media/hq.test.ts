import { describe, it, expect } from 'vitest';
import { placeAll } from '../../src/media/hq';
import { CITY_MAPS, MAP_W, MAP_H, isWater } from '../../src/media/maps';
import { ALL_COMPANIES } from '../../src/data/companies';

const hq = placeAll(ALL_COMPANIES);
describe('huvudkontor och kartor', () => {
  it('alla bolag får ett huvudkontor i sitt lands huvudstad, inom kartan och på land', () => {
    for (const c of ALL_COMPANIES) {
      const h = hq.get(c.id)!;
      expect(h.city).toBe(CITY_MAPS[c.country].city);
      expect(h.x).toBeGreaterThan(0); expect(h.x).toBeLessThan(MAP_W);
      expect(h.y).toBeGreaterThan(0); expect(h.y).toBeLessThan(MAP_H);
      expect(isWater(CITY_MAPS[c.country], h.x, h.y), `${c.name} hamnade i vattnet`).toBe(false);
    }
  });
  it('verkliga och fiktiva adresser märks', () => {
    expect(hq.get('se-eric')).toMatchObject({ real: true, address: 'Torshamnsgatan 21, Kista' });
    expect(hq.get('se-eric')!.district.id).toBe('kista');
    const fictive = ALL_COMPANIES.find((c) => !['se-eric'].includes(c.id) && !hq.get(c.id)!.real)!;
    expect(hq.get(fictive.id)!.real).toBe(false);
    expect(hq.get(fictive.id)!.address).toMatch(/\d+$/);
  });
  it('är deterministisk', () => {
    expect([...placeAll(ALL_COMPANIES)].map(([k, v]) => `${k}${v.x}${v.y}${v.address}`)).toEqual([...hq].map(([k, v]) => `${k}${v.x}${v.y}${v.address}`));
  });
  it('alla stadsdelar ligger på land', () => {
    for (const m of Object.values(CITY_MAPS)) for (const d of m.districts) {
      const [x, y, w, h] = d.box;
      for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h], [x + w / 2, y + h / 2]])
        expect(isWater(m, px, py), `${m.city}/${d.name} ${px},${py}`).toBe(false);
    }
  });
});
