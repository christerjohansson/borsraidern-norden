// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { createWorld, applyAction } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { Derivat } from '../../src/ui/Derivat';
import { Fonder } from '../../src/ui/Fonder';
import { Rantor } from '../../src/ui/Rantor';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };

describe('holdingbolaget i instrumentsidorna', () => {
  it('kan väljas som konto för derivat, fonder och räntor', () => {
    const w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
    const v = buildView(w, 0);
    const h = v.myAccounts.find((a) => a.type === 'HOLDING')!;
    for (const el of [<Derivat view={v} onAction={() => {}} onChain={() => {}} />, <Fonder view={v} onAction={() => {}} />, <Rantor view={v} onAction={() => {}} />]) {
      const { container, unmount } = render(el);
      const opts = Array.from(container.querySelectorAll('option')).map((o) => o.getAttribute('value'));
      expect(opts).toContain(h.id);
      unmount();
    }
  });
});
