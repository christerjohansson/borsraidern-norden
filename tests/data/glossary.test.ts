import { describe, it, expect } from 'vitest';
import { GLOSSARY } from '../../src/data/glossary';

describe('ordlistan', () => {
  it('har minst 194 begrepp med kort och lång förklaring', () => {
    expect(Object.keys(GLOSSARY).length).toBeGreaterThanOrEqual(194);
    for (const [k, g] of Object.entries(GLOSSARY)) { expect(g.kort.length, k).toBeGreaterThan(5); expect(g.lang.length, k).toBeGreaterThan(20); }
  });
  it('innehåller begreppen som instrumentflikarna förklarar', () => {
    for (const k of ['option', 'termin', 'losenpris', 'delta', 'gamma', 'theta', 'vega', 'optionsstrategi', 'marginal', 'obligation', 'avkastningskurva', 'duration', 'kupong', 'konvertibel', 'hogavkastande', 'fond', 'etf', 'nav', 'fondavgift', 'prestationsarvode', 'riskvagda_tillgangar', 'karnprimarkapital', 'utlaningsmarginal', 'sakring', 'borsintroduktion', 'startup', 'riskkapital', 'konkurrensprovning', 'karma', 'vd_roll', 'personaloptioner', 'nyemission', 'avknoppning', 'likvidation', 'dolda_reserver', 'fysiska_ravaror', 'lbo', 'krypto'])
      expect(GLOSSARY[k], k).toBeTruthy();
  });
});
