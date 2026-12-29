import { it, expect } from 'vitest';
import { modHash, validateMod } from '../../src/mods/schema';
import example from '../../docs/moddar/exempel-modd.json';

it('exempelmoddens kontrollsumma är oförändrad, så att startkoder från 0.8 och 0.9 fortsätter fungera', () => {
  const r = validateMod(example);
  expect('mod' in r && modHash(r.mod)).toBe('1NXXDP0Y');
});
