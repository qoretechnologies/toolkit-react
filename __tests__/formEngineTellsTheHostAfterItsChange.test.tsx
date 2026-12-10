import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

/**
 * The form tells its host of each option changed (`onSingleOptionsChange`, `onDependableOptionChange`). It told it
 * from inside its own state updater, which React runs while the form renders when another change is pending, so a
 * host that keeps what it is told in its state set it from the form's render: React warns "Cannot update a component
 * while rendering a different component", and the host's update lands out of order.
 */

const SCHEMA = {
  kind: { type: 'string', display_name: 'Kind', required: true, has_dependents: true },
  title: { type: 'string', display_name: 'Title', required: true, depends_on: ['kind'] },
} as never;

/** A host that keeps what it is told, as an editor's panel does. */
const Host = () => {
  const [told, setTold] = useState<string[]>([]);
  const [dependables, setDependables] = useState<string[]>([]);
  return (
    <ReqoreUIProvider>
      <FetchContext.Provider value={emptyFetchContext()}>
        <FormEngine
          name='host-told'
          options={SCHEMA}
          value={{ kind: { type: 'string', value: 'a' } } as never}
          onChange={vi.fn()}
          onSingleOptionsChange={(name: string) => setTold((current) => [...current, name])}
          onDependableOptionChange={(name: string) => setDependables((current) => [...current, name])}
        />
        <span data-testid='told'>{told.join(',')}</span>
        <span data-testid='dependables'>{dependables.join(',')}</span>
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the form telling its host of a change', () => {
  it('tells the host of two changes made together, in order, never while the form renders', async () => {
    const errors = vi.spyOn(console, 'error');
    const { container, getByTestId } = render(<Host />);
    const kind = await waitFor(() => {
      const found = [...container.querySelectorAll<HTMLInputElement>('input, textarea')].find(
        (element) => element.value === 'a'
      );
      expect(found, 'the Kind field').toBeTruthy();
      return found!;
    });

    // two changes in one turn: React runs the second's updater while the form renders
    act(() => {
      fireEvent.change(kind, { target: { value: 'ord' } });
      fireEvent.change(kind, { target: { value: 'orders' } });
    });

    await waitFor(() => expect(getByTestId('told').textContent).toMatch(/^kind(,kind)?$/));
    await waitFor(() => expect(getByTestId('dependables').textContent).toMatch(/^kind(,kind)?$/));
    expect(
      errors.mock.calls
        .map((call) => String(call[0]))
        .filter((text) => /Cannot update a component/.test(text)),
      "a setState in another component's render"
    ).toEqual([]);
  });
});
