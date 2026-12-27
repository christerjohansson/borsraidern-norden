import { describe, it, expect } from 'vitest';
import { ILLUSTRATIONS, illustrationById, pickIllustration } from '../../src/media/illustrations';
import { GLOSSARY } from '../../src/data/glossary';
import { CONCEPT_BY_ID } from '../../src/data/concepts';
import type { NewsItem } from '../../src/engine/types';

const n = (title: string, image?: string): NewsItem => ({ day: 1, title, body: '', tone: 'neutral', ...(image ? { image } : {}) });

describe('bilder, ordlista och begrepp i etapp 7', () => {
  it('de nya bilderna finns med bildtext och reserv', () => {
    for (const id of ['rantebesked', 'rapportdag', 'fastighet-kris', 'stamning', 'blankningsrapport', 'sammanlaggning', 'bostadspriser', 'konvertering']) {
      const ill = illustrationById(id);
      expect(ill, id).toBeTruthy();
      expect(ill.caption.length).toBeGreaterThan(2);
      expect(ill.fallback && illustrationById(ill.fallback)).toBeTruthy();
    }
    expect(ILLUSTRATIONS.length).toBe(94);
  });

  it('nyheterna väljer rätt bild', () => {
    expect(pickIllustration(n('Riksbanken höjer styrräntan till 2,25 %', 'rantebesked')).id).toBe('rantebesked');
    expect(pickIllustration(n('Volvo: rapport över förväntan')).id).toBe('rapportdag');
    expect(pickIllustration(n('Balder bryter mot lånevillkoren')).id).toBe('fastighet-kris');
    expect(pickIllustration(n('Domstolen ogillar stämningen mot Saab')).id).toBe('stamning');
    expect(pickIllustration(n('Blankningsrapport sänker Hexpol')).id).toBe('blankningsrapport');
    expect(pickIllustration(n('Fingerprint Cards lägger samman aktierna 1:100')).id).toBe('sammanlaggning');
    expect(pickIllustration(n('Bostadspriserna faller för tredje månaden')).id).toBe('bostadspriser');
    expect(pickIllustration(n('Konvertiblerna i Sinch konverteras till aktier')).id).toBe('konvertering');
  });

  it('alla nya ord finns i ordlistan', () => {
    for (const k of ['belaningsgrad', 'rantetackningsgrad', 'kovenant', 'ranteswap', 'stibor', 'konvertering', 'sammanlaggning', 'konsensus', 'rantebana',
      'marknadsmanipulation', 'trakasserande-stamning', 'blankningsrapport', 'butterfly', 'condor', 'straddle', 'strangle', 'styrranta', 'bostadspriser',
      'substansvarde', 'direktavkastningskrav', 'optionsstrategi']) expect(GLOSSARY[k], k).toBeTruthy();
  });

  it('nya begreppskort finns', () => {
    for (const id of ['kovenant', 'rantebesked', 'marknadsmanipulation']) expect(CONCEPT_BY_ID.has(id), id).toBe(true);
  });
});
