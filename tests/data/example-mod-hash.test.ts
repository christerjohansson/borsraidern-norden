import { it, expect } from 'vitest';
import { modHash, validateMod } from '../../src/mods/schema';
import example from '../../docs/moddar/exempel-modd.json';

it('exempelmoddens kontrollsumma ändras inte av misstag (den ingår i startkoder)', () => {
  const r = validateMod(example);
  expect('mod' in r && modHash(r.mod)).toBe('MAG2BPWH');
});
