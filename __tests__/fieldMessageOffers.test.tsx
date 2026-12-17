import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FieldMessageOffers } from '../src/components/form/engine/FieldMessageOffers';
import { FormEngine, IOptionsSchema } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

/**
 * A field message can offer a value in place of the field's ("Use orders-1" under "Another rule already uses this
 * name"): a button under its words that puts the value in the field, kept with the message at every width.
 */
const TAKEN = 'Another rule already uses this name.';
const offers = () => [...document.querySelectorAll<HTMLElement>('.options-message-offer')];

const SCHEMA = {
  internal_name: {
    type: 'string',
    display_name: 'Internal name',
    required: true,
    preselected: true,
    messages: [
      {
        intent: 'danger',
        content: TAKEN,
        when: ['internal_name=orders'],
        offers: [{ value: 'orders-1', label: 'Use orders-1', icon: 'CheckLine' }],
      },
    ],
  },
} as unknown as IOptionsSchema;

const Form = ({ readOnly, onChange }: { readOnly?: boolean; onChange?: (value: unknown) => void }) => {
  const [value, setValue] = useState<Record<string, unknown>>({
    internal_name: { type: 'string', value: 'orders' },
  });

  return (
    <ReqoreUIProvider>
      <FetchContext.Provider value={emptyFetchContext()}>
        <FormEngine
          name='rule'
          value={value as never}
          readOnly={readOnly}
          options={SCHEMA}
          onChange={(_name, next) => {
            setValue(next as Record<string, unknown>);
            onChange?.(next);
          }}
        />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );
};

describe("a field message's offers", () => {
  it('are buttons that hand back their value', () => {
    const onOffer = vi.fn();
    render(
      <ReqoreUIProvider>
        <FieldMessageOffers
          offers={[
            { value: 'orders-1', label: 'Use orders-1' },
            { value: 'orders', label: 'Use the suggestion, orders' },
          ]}
          onOffer={onOffer}
        />
      </ReqoreUIProvider>
    );

    expect(offers().map((button) => button.textContent)).toEqual([
      expect.stringContaining('Use orders-1'),
      expect.stringContaining('Use the suggestion, orders'),
    ]);
    fireEvent.click(offers()[0]);
    expect(onOffer).toHaveBeenCalledWith('orders-1');
  });

  it('leave out the value the field already holds', () => {
    render(
      <ReqoreUIProvider>
        <FieldMessageOffers
          offers={[
            { value: 'orders-1', label: 'Use orders-1' },
            { value: 'orders', label: 'Use the suggestion, orders' },
          ]}
          current='orders'
          onOffer={vi.fn()}
        />
      </ReqoreUIProvider>
    );

    expect(offers().map((button) => button.textContent)).toEqual([expect.stringContaining('Use orders-1')]);
  });

  it("are drawn in the message, and put their value in the field when used", async () => {
    const onChange = vi.fn();
    render(<Form onChange={onChange} />);

    await waitFor(() => expect(screen.getByText(TAKEN)).toBeTruthy());
    const offer = offers()[0];
    expect(offer.closest('.options-field-message-line')?.textContent).toContain(TAKEN);
    fireEvent.click(offer);

    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ internal_name: expect.objectContaining({ value: 'orders-1' }) })
      )
    );
    // the message was about the name it held; with the free one in place it says nothing
    await waitFor(() => expect(screen.queryByText(TAKEN)).toBeNull());
    expect(offers()).toEqual([]);
  });

  it('are left out of a read-only form, which still says the message', async () => {
    render(<Form readOnly />);

    await waitFor(() => expect(screen.getByText(TAKEN)).toBeTruthy());
    expect(offers()).toEqual([]);
  });
});
