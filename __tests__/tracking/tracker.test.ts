import { describe, expect, it } from 'vitest';
import { createMemoryTracker } from '../../src/tracking/testing';
import { ExperimentStore } from '../../src/tracking/core/experiments';
import { memoryStorage } from '../../src/tracking/core/storage';
import { KEYS, resolveConfig, type IExperimentDefinition, type ITrackedEvent } from '../../src/tracking/core/types';

const HERO: IExperimentDefinition = {
  key: 'hero-input',
  variants: [
    { key: 'a', weight: 0.5, control: true },
    { key: 'b', weight: 0.5 },
  ],
  traffic: 1,
  targeting: { paths: ['/'] },
  trigger: { section: 'hero' },
};

const events = (m: ReturnType<typeof createMemoryTracker>): ITrackedEvent[] => m.sent.flatMap((s) => s.batch.events);
const types = (m: ReturnType<typeof createMemoryTracker>) => events(m).map((e) => e.type);

describe('consent gating', () => {
  it('sends nothing and creates no id before consent', async () => {
    const m = createMemoryTracker();
    m.tracker.start();
    m.tracker.goal('signup-started');
    m.tracker.custom('hero-submitted');
    m.tracker.heartbeat();
    m.tracker.leave();
    await m.advance(60_000);
    expect(m.sent).toEqual([]);
    expect(m.local.get(KEYS.vid)).toBeNull();
    expect(m.session.get(KEYS.sid)).toBeNull();
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'a', enrolled: false, reason: 'no-consent' });
  });

  it('starts a page view on "Allow" and sends batches with vid, sid and property', async () => {
    const m = createMemoryTracker({ page: { search: '?utm_source=linkedin&utm_campaign=launch' } });
    m.tracker.start();
    m.tracker.grant();
    expect(m.local.get(KEYS.consent)).toBe('granted');
    expect(m.local.get(KEYS.consentVersion)).toBe('1');
    const vid = m.local.get(KEYS.vid);
    expect(vid).toMatch(/^[A-Za-z0-9_-]{22}$/);
    await m.advance(5000);
    const [batch] = m.sent.map((s) => s.batch);
    expect(batch).toMatchObject({ v: 1, property: 'test', vid, consent: 'granted' });
    expect(batch.sid).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(batch.events[0]).toMatchObject({
      type: 'pageview',
      path: '/',
      props: { title: 'Example', utm: { source: 'linkedin', campaign: 'launch' }, viewport: [1440, 900], lang: 'en-US' },
    });
    expect(batch.events[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('on "No, thanks" (or withdrawing) deletes the id, drops the queue and stops', async () => {
    const m = createMemoryTracker({ consent: 'granted' });
    m.tracker.start();
    m.tracker.custom('x');
    m.tracker.deny();
    expect(m.local.get(KEYS.vid)).toBeNull();
    expect(m.local.get(KEYS.consent)).toBe('denied');
    m.tracker.custom('y');
    await m.advance(60_000);
    expect(m.sent).toEqual([]);
  });

  it('asks again when the consent text version was bumped', () => {
    const answeredV1 = { [KEYS.consent]: 'granted', [KEYS.consentVersion]: '1' };
    expect(createMemoryTracker({ seed: answeredV1 }).tracker.consent.get()).toBe('granted');
    expect(createMemoryTracker({ seed: answeredV1, config: { consentVersion: 2 } }).tracker.consent.get()).toBe('unknown');
  });

  it('sends nothing at all when disabled', async () => {
    const m = createMemoryTracker({ consent: 'granted', config: { enabled: false } });
    m.tracker.start();
    m.tracker.goal('x');
    await m.advance(60_000);
    expect(m.sent).toEqual([]);
  });
});

/**
 * Two tabs of one site: one localStorage between them, a sessionStorage each. Both have consent and
 * have started a page view; neither has sent anything yet.
 */
const twoTabs = (options: { session?: Record<string, string> } = {}) => {
  const a = createMemoryTracker({ consent: 'granted', vid: 'visitor-1' });
  const b = createMemoryTracker({ local: a.local, page: { path: '/pricing' }, sessionSeed: options.session });
  a.tracker.start();
  b.tracker.start();
  return { a, b };
};

describe('consent given or taken back in another tab', () => {
  const UTM = JSON.stringify({ source: 'newsletter' });

  it('stops at once on "No, thanks" in another tab: drops its queue and removes its session keys', async () => {
    const { a, b } = twoTabs({ session: { [KEYS.utm]: UTM } });
    b.tracker.click({ target: 'get-started' });
    expect(b.session.get(KEYS.sid)).not.toBeNull();
    a.tracker.deny();
    // the consent key's storage event reaches tab B
    b.tracker.syncConsent();
    expect(b.tracker.consent.get()).toBe('denied');
    expect(b.session.get(KEYS.sid)).toBeNull();
    expect(b.session.get(KEYS.utm)).toBeNull();
    b.tracker.click({ target: 'contact' });
    b.tracker.heartbeat();
    b.tracker.leave();
    await b.advance(60_000);
    // the page view and the click queued before the answer were never sent, nor anything after it
    expect(b.sent).toEqual([]);
    expect(b.local.get(KEYS.vid)).toBeNull();
    expect(b.tracker.decide('hero-input')).toMatchObject({ variant: 'a', enrolled: false, reason: 'no-consent' });
  });

  it('catches an event that comes before the storage event, and writes no new visitor id', async () => {
    const { a, b } = twoTabs({ session: { [KEYS.utm]: UTM } });
    a.tracker.deny();
    // no storage event in tab B yet: the click itself finds the answer
    b.tracker.click({ target: 'get-started' });
    expect(b.tracker.consent.get()).toBe('denied');
    expect(b.session.get(KEYS.sid)).toBeNull();
    expect(b.session.get(KEYS.utm)).toBeNull();
    await b.advance(60_000);
    expect(b.sent).toEqual([]);
    expect(b.local.get(KEYS.vid)).toBeNull();
    expect(b.local.get(KEYS.exposed)).toBeNull();
  });

  it('sends nothing it queued before the answer when its timer or the page leave comes first', async () => {
    const { a, b } = twoTabs();
    b.tracker.click({ target: 'get-started' });
    a.tracker.deny();
    b.tracker.leave();
    await b.advance(60_000);
    expect(b.sent).toEqual([]);
    expect(b.local.get(KEYS.vid)).toBeNull();
    expect(b.session.get(KEYS.sid)).toBeNull();
  });

  it('writes no exposure or experiments copy after the answer', async () => {
    const a = createMemoryTracker({ consent: 'granted', vid: 'visitor-1' });
    const b = createMemoryTracker({ local: a.local, experiments: [HERO] });
    a.tracker.start();
    b.tracker.start();
    // tab B's experiments answer arrives after tab A said "No, thanks"
    a.tracker.deny();
    await b.advance(0);
    expect(b.local.get(KEYS.experimentsCache)).toBeNull();
    const assignment = b.tracker.decide('hero-input');
    expect(assignment).toMatchObject({ variant: 'a', enrolled: false, reason: 'no-consent' });
    b.tracker.sections.register('hero', false);
    b.tracker.watchExposure({ ...assignment, enrolled: true, variant: 'b' });
    expect(b.local.get(KEYS.exposed)).toBeNull();
    expect(b.local.get(KEYS.vid)).toBeNull();
  });

  it('measures from its next page view when another tab says "Allow"', async () => {
    const a = createMemoryTracker();
    const b = createMemoryTracker({ local: a.local, page: { path: '/pricing' } });
    a.tracker.start();
    b.tracker.start();
    a.tracker.grant();
    b.tracker.syncConsent();
    // the consent prompt in tab B closes
    expect(b.tracker.consent.get()).toBe('granted');
    // the page tab B shows began without consent: nothing of it is measured
    b.tracker.click({ target: 'get-started' });
    b.tracker.leave();
    await b.advance(60_000);
    expect(b.sent).toEqual([]);
    b.page.path = '/docs';
    b.tracker.pageview();
    b.tracker.click({ target: 'contact' });
    await b.advance(60_000);
    expect(types(b)).toEqual(['pageview', 'click']);
    expect(b.sent[0].batch.vid).toBe(a.local.get(KEYS.vid));
  });

  it('finds an "Allow" from another tab at its next page view even without the storage event', async () => {
    const a = createMemoryTracker();
    const b = createMemoryTracker({ local: a.local });
    a.tracker.start();
    b.tracker.start();
    a.tracker.grant();
    b.page.path = '/docs';
    b.tracker.pageview();
    await b.advance(60_000);
    expect(types(b)).toEqual(['pageview']);
  });
});

describe('page views and summaries', () => {
  it('closes the page view with a summary on route change and starts a new one', async () => {
    const m = createMemoryTracker({ consent: 'granted' });
    m.tracker.start();
    m.tracker.sections.update('hero', 1, m.now());
    await m.advance(3000);
    m.tracker.activity();
    m.tracker.scrolled(42);
    m.page.path = '/pricing';
    m.tracker.pageview();
    await m.advance(5000);
    const evs = events(m);
    expect(evs.map((e) => [e.type, e.path])).toEqual([
      ['pageview', '/'],
      ['page_summary', '/'],
      ['pageview', '/pricing'],
    ]);
    expect(evs[0].pv_id).toBe(evs[1].pv_id);
    expect(evs[2].pv_id).not.toBe(evs[0].pv_id);
    expect(evs[1].props).toMatchObject({
      duration_ms: 3000,
      max_scroll_pct: 42,
      exit_section: 'hero',
      sections: [{ id: 'hero', visible_ms: 3000, seen: true, first_seen_ms: 0 }],
      seq: 1,
      final: true,
    });
    expect(evs[2].props).toMatchObject({ referrer: 'https://example.com/' });
  });

  it('sends a cumulative summary and a beacon when the tab is hidden', async () => {
    const m = createMemoryTracker({ consent: 'granted' });
    m.tracker.start();
    await m.advance(2000);
    m.tracker.setTabVisible(false);
    await m.advance(0);
    expect(m.sent[m.sent.length - 1]?.mode).toBe('beacon');
    expect(types(m)).toEqual(['pageview', 'page_summary']);
    expect(events(m)[1].props).toMatchObject({ duration_ms: 2000, final: false, seq: 1 });
  });

  it('starts a new session after 30 minutes without events', async () => {
    const m = createMemoryTracker({ consent: 'granted' });
    m.tracker.start();
    await m.advance(5000);
    m.tracker.custom('later');
    await m.advance(31 * 60 * 1000);
    m.tracker.custom('much-later');
    await m.advance(5000);
    const sids = m.sent.map((s) => s.batch.sid);
    expect(sids[0]).not.toBe(sids[sids.length - 1]);
  });

  it('shapes goal, custom and click events as the contract says', async () => {
    const m = createMemoryTracker({ consent: 'granted' });
    m.tracker.start();
    m.tracker.goal('signup-started');
    m.tracker.goal('revenue', 12);
    m.tracker.custom('wizard-problem-picked', { problem: 'late-deliveries' });
    m.tracker.click({ target: 'get-started', placement: 'hero', label: 'Design it', href: null });
    await m.advance(5000);
    expect(events(m).slice(1).map((e) => [e.type, e.props])).toEqual([
      ['goal', { goal: 'signup-started' }],
      ['goal', { goal: 'revenue', value: 12 }],
      ['custom', { name: 'wizard-problem-picked', problem: 'late-deliveries' }],
      ['click', { target: 'get-started', placement: 'hero', label: 'Design it', href: null }],
    ]);
  });
});

describe('experiments', () => {
  const ready = async (m: ReturnType<typeof createMemoryTracker>) => {
    m.tracker.start();
    await m.advance(0);
  };

  it('assigns from the vid once definitions are loaded', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: [HERO] });
    await ready(m);
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'b', enrolled: true, trigger: 'hero' });
  });

  it('serves the control when the experiments endpoint is missing', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: 'fail' });
    await ready(m);
    expect(m.tracker.experiments.status.get()).toBe('failed');
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'a', enrolled: false, reason: 'not-running' });
  });

  it('logs the exposure once per page view, when the trigger section is seen', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: [HERO] });
    await ready(m);
    const a = m.tracker.decide('hero-input');
    m.tracker.watchExposure(a);
    m.tracker.sections.update('hero', 0.3, m.now());
    await m.advance(2000);
    m.tracker.sections.tick(m.now());
    expect(types(m).filter((t) => t === 'exposure')).toHaveLength(0);
    m.tracker.sections.update('hero', 0.7, m.now());
    await m.advance(1000);
    m.tracker.sections.tick(m.now());
    m.tracker.sections.update('hero', 0.1, m.now());
    m.tracker.sections.update('hero', 0.9, m.now());
    await m.advance(1500);
    m.tracker.sections.tick(m.now());
    await m.advance(5000);
    const exposures = events(m).filter((e) => e.type === 'exposure');
    expect(exposures.map((e) => e.props)).toEqual([{ experiment: 'hero-input', variant: 'b', trigger: 'view' }]);
    // A new page view that sees the hero again logs it again.
    m.page.search = '?again';
    m.tracker.pageview();
    m.tracker.sections.update('hero', 1, m.now());
    await m.advance(1000);
    m.tracker.sections.tick(m.now());
    await m.advance(5000);
    expect(events(m).filter((e) => e.type === 'exposure')).toHaveLength(2);
  });

  it('logs render-triggered exposures at once', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: [{ ...HERO, trigger: null }] });
    await ready(m);
    m.tracker.watchExposure(m.tracker.decide('hero-input'));
    await m.advance(5000);
    expect(events(m).find((e) => e.type === 'exposure')?.props).toEqual({ experiment: 'hero-input', variant: 'b', trigger: 'render' });
  });

  it('never logs a preview (?qa_variant=) and never stores it', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-2', experiments: [HERO], page: { search: '?qa_variant=hero-input:b' } });
    await ready(m);
    const a = m.tracker.decide('hero-input');
    expect(a).toMatchObject({ variant: 'b', enrolled: false, reason: 'preview' });
    m.tracker.watchExposure(a);
    m.tracker.sections.update('hero', 1, m.now());
    await m.advance(2000);
    m.tracker.sections.tick(m.now());
    await m.advance(5000);
    expect(types(m)).not.toContain('exposure');
    expect(m.session.get(KEYS.preview)).toBeNull();
    expect(m.local.get(KEYS.preview)).toBeNull();
  });

  it('previews without consent too', () => {
    const m = createMemoryTracker({ page: { search: '?qa_variant=hero-input:b' } });
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'b', reason: 'preview' });
  });
});

describe('what the browser keeps of the experiments', () => {
  /** createMemoryTracker's clock at the start. */
  const START = Date.UTC(2026, 8, 29, 10, 0, 0);
  const copyOf = (at: number) => JSON.stringify({ at, property: 'test', experiments: [HERO] });

  it('fetches the definitions without consent but keeps no copy of them', async () => {
    const m = createMemoryTracker({ experiments: [HERO] });
    m.tracker.start();
    await m.advance(0);
    expect(m.tracker.experiments.get('hero-input')).toBeDefined();
    expect(m.local.get(KEYS.experimentsCache)).toBeNull();
    expect(m.session.get(KEYS.experimentsCache)).toBeNull();
  });

  it('keeps a copy with consent, and the next page load starts from it', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: [HERO] });
    m.tracker.start();
    await m.advance(0);
    const copy = m.local.get(KEYS.experimentsCache);
    expect(JSON.parse(copy ?? '{}')).toMatchObject({ property: 'test', experiments: [{ key: 'hero-input' }] });
    // The next page load, with the endpoint down: the copy decides.
    const next = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: 'fail', seed: { [KEYS.experimentsCache]: copy as string } });
    expect(next.tracker.experiments.status.get()).toBe('ready');
    expect(next.tracker.decide('hero-input')).toMatchObject({ variant: 'b', reason: 'assigned' });
  });

  it('keeps a copy from the moment consent is given', async () => {
    const m = createMemoryTracker({ experiments: [HERO] });
    m.tracker.start();
    await m.advance(0);
    expect(m.local.get(KEYS.experimentsCache)).toBeNull();
    m.tracker.grant();
    await m.advance(0);
    expect(m.local.get(KEYS.experimentsCache)).not.toBeNull();
  });

  it('removes the copy when consent is withdrawn, and keeps no new one', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: [HERO] });
    m.tracker.start();
    await m.advance(0);
    expect(m.local.get(KEYS.experimentsCache)).not.toBeNull();
    m.tracker.deny();
    expect(m.local.get(KEYS.experimentsCache)).toBeNull();
    await m.tracker.experiments.refresh();
    expect(m.local.get(KEYS.experimentsCache)).toBeNull();
    // Still fetched for everybody: an ended test shows its winner without consent too.
    expect(m.tracker.experiments.get('hero-input')).toBeDefined();
  });

  it('keeps no copy of an answer that arrives after consent was withdrawn', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: [HERO] });
    m.tracker.start();
    m.tracker.deny();
    await m.advance(0);
    expect(m.tracker.experiments.status.get()).toBe('ready');
    expect(m.local.get(KEYS.experimentsCache)).toBeNull();
  });

  it('ignores and removes a copy an older version stored without consent', () => {
    for (const consent of [undefined, 'denied'] as const) {
      const m = createMemoryTracker({ consent, experiments: 'fail', seed: { [KEYS.experimentsCache]: copyOf(START) } });
      expect(m.tracker.experiments.get('hero-input')).toBeUndefined();
      expect(m.tracker.experiments.status.get()).toBe('idle');
      expect(m.local.get(KEYS.experimentsCache)).toBeNull();
    }
  });

  it('keeps a preview through in-app navigation, in memory only, until it is cleared', () => {
    const m = createMemoryTracker({ page: { search: '?qa_variant=hero-input:b' } });
    m.tracker.start();
    m.page.path = '/pricing';
    m.page.search = '';
    m.tracker.pageview();
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'b', reason: 'preview' });
    expect(m.session.get(KEYS.preview)).toBeNull();
    expect(m.local.get(KEYS.preview)).toBeNull();
    m.page.search = '?qa_variant=clear';
    m.tracker.pageview();
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'a', reason: 'no-consent' });
  });

  it('forgets a preview on reload', () => {
    const local = memoryStorage();
    const session = memoryStorage();
    const pageLoad = () =>
      new ExperimentStore({ property: 'test', endpoint: '/experiments', local, session, now: () => START, fetchJson: async () => [] });
    const first = pageLoad();
    first.applyPreviewFrom('?qa_variant=hero-input:b');
    expect(first.previewOf('hero-input')).toBe('b');
    expect(pageLoad().previewOf('hero-input')).toBeUndefined();
  });

  it('removes a preview an older version stored, and leaves the editor switch alone', () => {
    const m = createMemoryTracker({
      sessionSeed: { [KEYS.preview]: JSON.stringify({ 'hero-input': 'b' }) },
      seed: { [KEYS.editorVariants]: JSON.stringify({ other: 'b' }) },
    });
    expect(m.session.get(KEYS.preview)).toBeNull();
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'a', reason: 'no-consent' });
    expect(m.local.get(KEYS.editorVariants)).toBe(JSON.stringify({ other: 'b' }));
    expect(m.tracker.decide('other')).toMatchObject({ variant: 'b', reason: 'preview' });
  });
});

describe('sign-up link decoration', () => {
  const URL_IN = 'https://app.example.com/signup?intent=signup';

  it('adds qa_exp for exposed experiments and the first-touch utm, never the vid', async () => {
    const m = createMemoryTracker({ vid: 'visitor-1', experiments: [HERO], page: { search: '?utm_source=linkedin&utm_medium=social&utm_campaign=launch' } });
    m.tracker.start();
    m.tracker.grant();
    await m.advance(0);
    m.page.search = '';
    m.tracker.watchExposure(m.tracker.decide('hero-input'));
    m.tracker.sections.update('hero', 1, m.now());
    await m.advance(1000);
    m.tracker.sections.tick(m.now());
    const out = new URL(m.tracker.decorateSignupUrl(URL_IN));
    expect(out.searchParams.get('qa_exp')).toBe('hero-input:b');
    expect(out.searchParams.get('utm_source')).toBe('linkedin');
    expect(out.searchParams.get('utm_medium')).toBe('social');
    expect(out.searchParams.get('utm_campaign')).toBe('launch');
    expect(out.searchParams.get('intent')).toBe('signup');
    expect(out.toString()).not.toContain(m.local.get(KEYS.vid) as string);
    expect([...out.searchParams.keys()].sort()).toEqual(['intent', 'qa_exp', 'utm_campaign', 'utm_medium', 'utm_source']);
  });

  it('leaves the link alone without consent', () => {
    const m = createMemoryTracker({ page: { search: '?utm_source=linkedin' } });
    expect(m.tracker.decorateSignupUrl(URL_IN)).toBe(URL_IN);
  });
});

describe('concluded experiments and the editor switch', () => {
  const CONCLUDED = { key: 'hero-input', status: 'concluded', winner: 'b' } as unknown as IExperimentDefinition;

  it('shows the winner to everybody, with or without consent, and logs no exposure', async () => {
    for (const consent of [undefined, 'granted', 'denied'] as const) {
      const m = createMemoryTracker({ consent, vid: 'visitor-2', experiments: [CONCLUDED], page: { search: '?qa_variant=hero-input:a' } });
      m.tracker.start();
      await m.advance(0);
      const a = m.tracker.decide('hero-input');
      expect(a).toMatchObject({ variant: 'b', enrolled: false, reason: 'concluded' });
      m.tracker.watchExposure(a);
      m.tracker.sections.update('hero', 1, m.now());
      await m.advance(2000);
      m.tracker.sections.tick(m.now());
      await m.advance(5000);
      expect(types(m)).not.toContain('exposure');
    }
  });

  it('ignores a concluded entry without a winner, and unknown statuses', async () => {
    const m = createMemoryTracker({
      consent: 'granted',
      vid: 'visitor-1',
      experiments: [{ key: 'x', status: 'concluded' } as unknown as IExperimentDefinition, { ...HERO, key: 'y', status: 'paused' }],
    });
    m.tracker.start();
    await m.advance(0);
    expect(m.tracker.experiments.get('x')).toBeUndefined();
    expect(m.tracker.experiments.get('y')).toBeUndefined();
  });

  it('applies the editor switch per experiment, keeps it in localStorage and never logs it', async () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: [HERO, { ...HERO, key: 'other' }] });
    m.tracker.start();
    await m.advance(0);
    let changes = 0;
    m.tracker.experiments.editorOverrides.subscribe(() => changes++);
    m.tracker.experiments.setEditorOverride('hero-input', 'a');
    expect(changes).toBe(1);
    expect(JSON.parse(m.local.get(KEYS.editorVariants) ?? '{}')).toEqual({ 'hero-input': 'a' });
    const switched = m.tracker.decide('hero-input');
    expect(switched).toMatchObject({ variant: 'a', enrolled: false, reason: 'preview' });
    expect(m.tracker.decide('other')).toMatchObject({ enrolled: true, reason: 'assigned' });
    m.tracker.watchExposure(switched);
    m.tracker.sections.update('hero', 1, m.now());
    await m.advance(2000);
    m.tracker.sections.tick(m.now());
    await m.advance(5000);
    expect(types(m)).not.toContain('exposure');
    m.tracker.experiments.setEditorOverride('hero-input', null);
    expect(m.local.get(KEYS.editorVariants)).toBeNull();
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'b', reason: 'assigned' });
  });

  it('refresh() reloads the definitions and bumps the revision', async () => {
    const list: IExperimentDefinition[] = [HERO];
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1', experiments: list });
    m.tracker.start();
    await m.advance(0);
    list[0] = CONCLUDED;
    const before = m.tracker.experiments.revision.get();
    await m.tracker.experiments.refresh();
    expect(m.tracker.experiments.revision.get()).toBe(before + 1);
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'b', reason: 'concluded' });
  });
});

describe('product config', () => {
  it('sends the configured property in every batch', async () => {
    const m = createMemoryTracker({ consent: 'granted', config: { property: 'ide' } });
    m.tracker.start();
    await m.advance(5000);
    expect(m.sent[0].batch.property).toBe('ide');
  });

  it('keeps two products on one origin apart with their storage prefixes', () => {
    // The first product (default prefix `qa.`) was answered; the second one has its own prefix.
    const seed = { [KEYS.consent]: 'granted', [KEYS.consentVersion]: '1', [KEYS.vid]: 'first-product-vid' };
    const m = createMemoryTracker({ seed, config: { property: 'two', storagePrefix: 'qa.two.' } });
    expect(m.keys.consent).toBe('qa.two.consent');
    expect(m.tracker.consent.get()).toBe('unknown');
    m.tracker.grant();
    expect(m.local.get('qa.two.consent')).toBe('granted');
    expect(m.local.get('qa.two.vid')).toMatch(/^[A-Za-z0-9_-]{22}$/);
    m.tracker.deny();
    expect(m.local.get('qa.two.vid')).toBeNull();
    expect(m.local.get(KEYS.vid)).toBe('first-product-vid');
    expect(m.local.get(KEYS.consent)).toBe('granted');
    expect(createMemoryTracker().tracker.keys).toEqual(KEYS);
  });

  it('reads previews from the configured query parameter', () => {
    const m = createMemoryTracker({
      config: { previewParam: 'ide_variant', storagePrefix: 'ide.' },
      page: { search: '?ide_variant=hero-input:b&qa_variant=other:b' },
    });
    expect(m.tracker.decide('hero-input')).toMatchObject({ variant: 'b', reason: 'preview' });
    expect(m.tracker.decide('other')).toMatchObject({ variant: 'a', reason: 'no-consent' });
    expect(m.session.get('ide.preview')).toBeNull();
  });

  it('fetches the experiments for its property from its endpoint', async () => {
    const urls: string[] = [];
    const m = createMemoryTracker({ config: { property: 'admin', experimentsEndpoint: '/api/experiments?x=1' } });
    const store = new ExperimentStore({
      property: m.tracker.config.property,
      endpoint: m.tracker.config.experimentsEndpoint,
      local: m.local,
      session: m.session,
      now: m.now,
      fetchJson: async (url) => {
        urls.push(url);
        return [];
      },
    });
    await store.load();
    expect(urls).toEqual(['/api/experiments?x=1&property=admin']);
    // A store nobody told it may keep the definitions keeps none.
    expect(m.local.get(KEYS.experimentsCache)).toBeNull();
  });

  it('fills the defaults, and an undefined option keeps its default', () => {
    const config = resolveConfig({ property: 'p', endpoint: '/c', experimentsEndpoint: '/e', debug: undefined });
    expect(config).toMatchObject({ property: 'p', debug: false, storagePrefix: 'qa.', previewParam: 'qa_variant', consentVersion: 1 });
  });
});
