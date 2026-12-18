// What a folded status section of a calm form says it holds, on the line in its card's place.
import { describe, expect, it, vi } from 'vitest';
import { FOLDED_NAMES_SHOWN, foldedHolds } from '../src/components/form/engine/foldedHolds';
import { DEFAULT_REQRAFT_LABELS } from '../src/helpers/reqraftLabels';

const words = DEFAULT_REQRAFT_LABELS.formEngine;
const NAMES = ['Enabled', 'Monitor', 'Author', 'Tags', 'Groups', 'Notes', 'Owner'];

describe('a folded section says what it holds', () => {
  it('names every field where it holds five or fewer, in their order', () => {
    expect(foldedHolds(NAMES.slice(0, 1), words)).toBe('Enabled');
    expect(foldedHolds(NAMES.slice(0, 2), words)).toBe('Enabled and Monitor');
    expect(foldedHolds(NAMES.slice(0, FOLDED_NAMES_SHOWN), words)).toBe(
      'Enabled, Monitor, Author, Tags and Groups'
    );
  });

  it('names four and counts the rest past five', () => {
    expect(foldedHolds(NAMES.slice(0, 6), words)).toBe('Enabled, Monitor, Author, Tags and 2 more');
    expect(foldedHolds(NAMES, words)).toBe('Enabled, Monitor, Author, Tags and 3 more');
  });

  it("says it in the host's words", () => {
    const host = vi.fn((names: string[], more: number) => `${names.join(' · ')} (+${more})`);
    expect(foldedHolds(NAMES, { foldedHolds: host })).toBe(
      'Enabled · Monitor · Author · Tags (+3)'
    );
    expect(host).toHaveBeenCalledWith(['Enabled', 'Monitor', 'Author', 'Tags'], 3);
  });
});
