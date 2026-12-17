import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const fetchContext = emptyFetchContext();

/**
 * The completion header answers "how much is left to do", and it has to answer
 * it with one voice.
 *
 * A field can hold a value and still be wrong — one that fails validation, or
 * one the HOST has flagged with a danger message because something inside it is
 * unfinished (a test whose Cases field holds a case with an incomplete step).
 * Counting those as progress produced a header that argued with itself:
 * "Ready · 2/2 set · 1 need attention → 100%", over a solid green bar. The
 * amber run is drawn from `set%` onward, so a field counted in both was also
 * what pushed that run off the end of the track, where `overflow: hidden`
 * swallowed it — the one visual sign of an outstanding field was hidden by the
 * same double-count.
 */
const SCHEMA_WITH_FLAGGED_FIELD = {
  title: { type: 'string', ui_type: 'string', display_name: 'Title', required: true },
  cases: {
    type: 'list',
    ui_type: 'list',
    display_name: 'Cases',
    required: true,
    messages: [{ intent: 'danger', title: 'One step needs attention' }],
  },
} as never;

const SCHEMA_CLEAN = {
  title: { type: 'string', ui_type: 'string', display_name: 'Title', required: true },
  cases: { type: 'list', ui_type: 'list', display_name: 'Cases', required: true },
} as never;

const BOTH_FILLED = {
  title: { type: 'string', value: 'Order intake' },
  cases: { type: 'list', value: [1] },
} as never;

const header = async () => {
  await waitFor(() => expect(document.querySelector('.options-readfirst-completion')).toBeTruthy());
  return (document.querySelector('.options-readfirst-completion') as HTMLElement).textContent || '';
};

const renderForm = (
  options: never,
  { appearance, value = BOTH_FILLED }: { appearance?: 'calm' | 'classic'; value?: never } = {}
) =>
  render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={fetchContext}>
        <FormEngine
          compact
          name='iface'
          appearance={appearance}
          value={value}
          options={options}
          onChange={vi.fn()}
        />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );

const WITH_EMPTY_OPTIONAL_FIELDS = {
  ...(SCHEMA_CLEAN as object),
  notes: { type: 'string', ui_type: 'string', display_name: 'Notes' },
  owner: { type: 'string', ui_type: 'string', display_name: 'Owner' },
} as never;

/*
 * The calm look (the default) says where the form stands in one quiet line under the filter: what needs attention,
 * what is still to fill in, then how much is set, or "Everything required is set". No status word, no meter and no
 * percentage: they repeated the count beside them.
 */
describe('the calm readiness line', () => {
  it('says what needs attention, then how much is set, with no word, meter or percentage', async () => {
    renderForm(SCHEMA_WITH_FLAGGED_FIELD);
    const text = await header();
    // Both fields hold a value, but the flagged one is in the attention count and the Needs
    // attention box; "set" says what the Set box holds, so 1 set + 1 need attention = 2.
    expect(text).toBe('1 need attention →·1 of 2 set');
    expect(text).not.toContain('Incomplete');
    expect(text).not.toContain('%');
    expect(document.querySelector('.options-readfirst-completion-bar')).toBeNull();
    expect(document.querySelector('.options-readfirst-pct')).toBeNull();
  });

  it('says everything required is set, though optional fields are empty', async () => {
    renderForm(WITH_EMPTY_OPTIONAL_FIELDS);
    expect(await header()).toBe('Everything required is set');
  });

  it('counts an untouched form\'s required fields as still to fill in, never as faults', async () => {
    renderForm(SCHEMA_CLEAN, { value: {} as never });
    const text = await header();
    expect(text).toBe('2 to fill in →·0 of 2 set');
    expect(text).not.toContain('Draft');
    expect(text).not.toContain('need attention');
  });

  it('sits under the filter', async () => {
    renderForm(SCHEMA_WITH_FLAGGED_FIELD);
    await header();
    const filter = document.querySelector('.options-readfirst-search')!;
    const line = document.querySelector('.options-readfirst-completion')!;
    expect(filter.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the classic completion header', () => {
  const classic = { appearance: 'classic' as const };

  it('does not call a form Ready while a field needs attention', async () => {
    renderForm(SCHEMA_WITH_FLAGGED_FIELD, classic);
    const text = await header();
    expect(text).toContain('Incomplete');
    expect(text).not.toContain('Ready');
    expect(text).toContain('1 need attention');
  });

  it('counts a flagged field under attention, not under set, so the line adds up', async () => {
    renderForm(SCHEMA_WITH_FLAGGED_FIELD, classic);
    const text = await header();
    expect(text).toContain('1 of 2 set');
    expect(text).toContain('50%');
    expect(text).not.toContain('100%');
  });

  it('reads Ready at 100% though optional fields are empty', async () => {
    renderForm(WITH_EMPTY_OPTIONAL_FIELDS, classic);
    const text = await header();
    expect(text).toContain('Ready');
    expect(text).toContain('2 of 2 set');
    expect(text).toContain('100%');
  });

  it('calls an untouched form that lacks a required value Incomplete, never Draft', async () => {
    // "Draft" means unsaved changes (the batched mode's row chip). A form
    // nobody has changed has none, however much it still lacks.
    renderForm(SCHEMA_CLEAN, { ...classic, value: {} as never });
    const text = await header();
    expect(text).toContain('Incomplete');
    expect(text).not.toContain('Draft');
    expect(text).not.toContain('Ready');
    expect(text).toContain('0 of 2 set');
    // Nobody has been to either field yet, so they are still to fill in, not faults.
    expect(text).toContain('2 to fill in');
    expect(text).not.toContain('need attention');
  });

  it('still reads Ready at 100% when nothing is flagged', async () => {
    renderForm(SCHEMA_CLEAN, classic);
    const text = await header();
    expect(text).toContain('Ready');
    expect(text).toContain('2 of 2 set');
    expect(text).toContain('100%');
  });
});
