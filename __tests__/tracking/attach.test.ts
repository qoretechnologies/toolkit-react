import { afterEach, describe, expect, it } from 'vitest';
import { attachToPage, type IAttached } from '../../src/tracking/browser/attach';
import { KEYS } from '../../src/tracking/core/types';
import { createMemoryTracker } from '../../src/tracking/testing';

/** What the browser does in every other tab of the site when one tab writes to localStorage. */
const storageEventFor = (key: string | null) => window.dispatchEvent(new StorageEvent('storage', { key }));

describe('the page layer and an answer given in another tab', () => {
  let attached: IAttached | null = null;
  afterEach(() => {
    attached?.detach();
    attached = null;
  });

  const attachedTab = () => {
    const m = createMemoryTracker({ consent: 'granted', vid: 'visitor-1' });
    m.tracker.start();
    attached = attachToPage(m.tracker, 60_000);
    return m;
  };

  it('takes up "No, thanks" from the consent key\'s storage event', () => {
    const m = attachedTab();
    expect(m.session.get(KEYS.sid)).not.toBeNull();
    // another tab answered
    m.local.set(KEYS.consent, 'denied');
    storageEventFor(KEYS.consent);
    expect(m.tracker.consent.get()).toBe('denied');
    expect(m.session.get(KEYS.sid)).toBeNull();
  });

  it('takes it up when another tab clears the site\'s storage', () => {
    const m = attachedTab();
    m.local.remove(KEYS.consent);
    m.local.remove(KEYS.consentVersion);
    storageEventFor(null);
    expect(m.tracker.consent.get()).toBe('unknown');
    expect(m.session.get(KEYS.sid)).toBeNull();
  });

  it('leaves consent alone on a storage event for another key, and listens no more once detached', () => {
    const m = attachedTab();
    m.local.set(KEYS.consent, 'denied');
    storageEventFor(KEYS.editorVariants);
    expect(m.tracker.consent.get()).toBe('granted');
    attached?.detach();
    attached = null;
    storageEventFor(KEYS.consent);
    expect(m.tracker.consent.get()).toBe('granted');
  });
});
