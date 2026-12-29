// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, render, waitFor } from '@testing-library/react';
import { useMemo, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const fetchContext = emptyFetchContext();

/**
 * A field the host works out from the rest of the form (`derivedFields`): an internal name that follows the display
 * name until the person writes one of their own. The host changing it is not the person's change, so its row offers
 * no revert (there is nothing the person chose to set back), while a field the host changes that it does not derive
 * still reads as changed, as before.
 */

const OPTIONS = {
  display_name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Display name',
    preselected: true,
    sort: 1,
  },
  name: { type: 'string', ui_type: 'string', display_name: 'Name', preselected: true, sort: 2 },
  note: { type: 'string', ui_type: 'string', display_name: 'Note', preselected: true, sort: 3 },
} as never;

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const host: { set?: (display: string, note?: string) => void } = {};

/** Derives `name` from the display name, as a create form does before the person names it themselves. */
const Host = ({ derived }: { derived?: string[] }) => {
  const [display, setDisplay] = useState('Orders');
  const [note, setNote] = useState('first');
  host.set = (next, nextNote) => {
    setDisplay(next);
    if (nextNote !== undefined) setNote(nextNote);
  };
  const value = useMemo(
    () => ({
      display_name: { type: 'string', value: display },
      name: { type: 'string', value: slug(display) },
      note: { type: 'string', value: note },
    }),
    [display, note]
  );
  return (
    <ReqoreUIProvider>
      <FetchContext.Provider value={fetchContext}>
        <FormEngine
          compact
          name='derived-test'
          value={value as never}
          options={OPTIONS}
          onChange={() => undefined}
          compactCollapsedGroups={[]}
          derivedFields={derived}
        />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );
};

const revertOf = (container: HTMLElement, field: string) =>
  container.querySelector(`[data-field="${field}"] .options-readfirst-revert`);

describe('a field the host derives', () => {
  it('is not counted as a change when the host moves it, while the fields the host does not derive are', async () => {
    const { container } = render(<Host derived={['name']} />);
    await waitFor(() => expect(container.querySelector('[data-field="name"]')).toBeTruthy());
    await act(async () => host.set?.('Orders API', 'second'));
    await waitFor(() => expect(container.textContent).toContain('orders-api'));
    // the host's own change to a field it does not derive still reads as a change
    await waitFor(() => expect(revertOf(container, 'note')).toBeTruthy());
    expect(revertOf(container, 'name')).toBeNull();
  });

  it('is counted as a change as before when the host does not list it', async () => {
    const { container } = render(<Host />);
    await waitFor(() => expect(container.querySelector('[data-field="name"]')).toBeTruthy());
    await act(async () => host.set?.('Orders API'));
    await waitFor(() => expect(revertOf(container, 'name')).toBeTruthy());
  });
});
