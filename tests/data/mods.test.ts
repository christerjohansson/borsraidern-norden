import { describe, it, expect } from 'vitest';
import { validateMod, modHash, MAX_MOD_COMPANIES } from '../../src/mods/schema';
import example from '../../docs/moddar/exempel-modd.json';

const base = () => JSON.parse(JSON.stringify(example)) as { companies: Record<string, unknown>[] } & Record<string, unknown>;
const errs = (x: unknown) => { const r = validateMod(x); return 'errors' in r ? r.errors : []; };

describe('moddar med egna bolag', () => {
  it('exempelmodden är giltig och bolagen märks påhittade', () => {
    const r = validateMod(example);
    if ('errors' in r) throw new Error(r.errors.join('\n'));
    expect(r.mod.companies.length).toBeGreaterThanOrEqual(5);
    for (const c of r.mod.companies) { expect(c.fictional).toBe(true); expect(c.dataQuality).toBe('fiktiv'); expect(c.id.startsWith('mod-')).toBe(true); }
    expect(new Set(r.mod.companies.map((c) => c.country)).size).toBeGreaterThanOrEqual(3);
  });

  it('fel format eller version nekas', () => {
    expect(errs({ ...base(), format: 'annat' })[0]).toMatch(/format/);
    expect(errs({ ...base(), version: 3 })[0]).toMatch(/version/);
    expect(errs(null)[0]).toMatch(/JSON-objekt/);
  });

  it('NaN, negativt börsvärde, fel valuta och okänd bransch ger en felrad per bolag', () => {
    const m = base();
    m.companies[0].marketCap = Number.NaN;
    m.companies[1].marketCap = -5;
    m.companies[2].currency = 'EUR';
    m.companies[3].sector = 'rymdfart';
    const e = errs(m);
    expect(e.some((x) => x.includes(String(m.companies[0].name)) && /börsvärde/i.test(x))).toBe(true);
    expect(e.some((x) => x.includes(String(m.companies[1].name)) && /börsvärde/i.test(x))).toBe(true);
    expect(e.some((x) => x.includes(String(m.companies[2].name)) && /valuta/i.test(x))).toBe(true);
    expect(e.some((x) => x.includes(String(m.companies[3].name)) && /bransch/i.test(x))).toBe(true);
  });

  it('id utan prefix, id-krock med riktigt bolag och dubbla id nekas', () => {
    const a = base(); a.companies[0].id = 'se-volv';
    expect(errs(a).join(' ')).toMatch(/mod-/);
    const b = base(); b.companies[1].id = b.companies[0].id;
    expect(errs(b).join(' ')).toMatch(/dubblett/);
  });

  it('orimliga aktieslag nekas', () => {
    const m = base();
    m.companies[0].shareClasses = [{ cls: 'A', shares: -1, votesPerShare: 1, listed: true }];
    m.companies[1].shareClasses = [{ cls: 'A', shares: 1e6, votesPerShare: 50, listed: true }];
    m.companies[2].shareClasses = [{ cls: 'A', shares: 1e6, votesPerShare: 1, listed: false }];
    const e = errs(m).join('\n');
    expect(e).toMatch(/antal aktier/i);
    expect(e).toMatch(/röster/i);
    expect(e).toMatch(/noterat/i);
  });

  it(`fler än ${MAX_MOD_COMPANIES} bolag nekas`, () => {
    const m = base();
    m.companies = Array.from({ length: MAX_MOD_COMPANIES + 1 }, (_, i) => ({ ...m.companies[0], id: `mod-x${i}` }));
    expect(errs(m)[0]).toMatch(/200/);
  });

  it('text i namn behålls som text och extra fält tas bort', () => {
    const m = base();
    m.companies[0].name = '<b>Fet</b> & Co';
    (m.companies[0] as Record<string, unknown>).script = 'alert(1)';
    const r = validateMod(m);
    if ('errors' in r) throw new Error(r.errors.join('\n'));
    expect(r.mod.companies[0].name).toBe('<b>Fet</b> & Co');
    expect('script' in r.mod.companies[0]).toBe(false);
  });

  it('modHash är stabil oberoende av nyckelordning och ändras med innehållet', () => {
    const r1 = validateMod(example);
    const m = base();
    const reordered = { companies: m.companies.map((c) => Object.fromEntries(Object.entries(c).reverse())), name: m.name, version: m.version, format: m.format, ...(m.author ? { author: m.author } : {}), ...(m.description ? { description: m.description } : {}) };
    const r2 = validateMod(reordered);
    if ('errors' in r1 || 'errors' in r2) throw new Error('ogiltig');
    expect(modHash(r1.mod)).toBe(modHash(r2.mod));
    expect(modHash(r1.mod)).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
    const changed = base(); changed.companies[0].revenue = Number(changed.companies[0].revenue) * 2;
    const r3 = validateMod(changed);
    if ('errors' in r3) throw new Error('ogiltig');
    expect(modHash(r3.mod)).not.toBe(modHash(r1.mod));
  });
});
