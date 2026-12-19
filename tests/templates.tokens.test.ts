import { describe, it, expect } from 'vitest';
import { renderStrict, renderContext, messageTexts } from '../src/lib/liquid';
import { TEST_PROFILES } from '../src/lib/data';
import { TEMPLATES } from '../src/lib/templates';
import { defOf, NODE_DEFS, defaultContent } from '../src/lib/catalog';
import { validateJourney, providedBefore } from '../src/lib/engine';
import { mkJourney } from './arbitraries';

describe('templates: every token resolves for every test traveler, or has a default', () => {
  for (const t of TEMPLATES) it(`“${t.name}”`, () => {
    const g = t.build(); const j = mkJourney(g.nodes, g.edges);
    const trigger = j.nodes.find(n => n.data.kind === 'trigger_event')?.data.config.event;
    const failures: string[] = [];
    for (const n of j.nodes.filter(x => defOf(x.data.kind)?.isChannel)) for (const loc of n.data.config.locales) for (const p of TEST_PROFILES) {
      const ctx = renderContext(p, { triggerEvent: trigger, provided: providedBefore(n.id, j), journeyName: j.name });
      for (const { where, text } of messageTexts(n.data.config.content[loc])) { const r = renderStrict(text, ctx); if (!r.ok) failures.push(`${n.data.label} / ${where} / ${p.name}: ${r.error}`); }
    }
    expect([...new Set(failures.map(f => f.replace(/ \/ [^/]+: /, ': ')))]).toEqual([]);
    expect(validateJourney(j).filter(i => i.level === 'error')).toEqual([]);
  });
  it('every channel’s default content renders for every test traveler with no trigger event', () => {
    const failures: string[] = [];
    for (const d of NODE_DEFS.filter(x => x.isChannel)) for (const p of TEST_PROFILES) for (const { where, text } of messageTexts(defaultContent(d.kind, 'generic'))) { const r = renderStrict(text, renderContext(p)); if (!r.ok) failures.push(`${d.label} / ${where}: ${r.error}`); }
    expect([...new Set(failures)]).toEqual([]);
  });
});
