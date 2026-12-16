// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FormField } from '../src/components/form/fields/Field';
import { AutoFormField } from '../src/components/form/fields/auto/AutoFormField';
import { MultiSelectFormField } from '../src/components/form/fields/multi-select/MultiSelectFormField';
import { SelectFormField } from '../src/components/form/fields/select/Select';
import { typedValueOfferLabel } from '../src/components/form/fields/select/typedValueOffer';
import { DEFAULT_FIELD_LABELS } from '../src/components/form/fields/labels';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

/**
 * A select that takes a value of its own offers the typed text as the value, in plain words.
 *
 * Typing into such a select (`canCreateItems`: the field's schema allows values of its own) is how a value that is not
 * in the list is given: an answer in the reader's own words, a path, a name. The list offered it as a green
 * "Create new “…”" under a row saying no existing value was found, which are the words of a database picker about to
 * make a record. It now offers "Use “…”" (or the field's own words, `typed_value_label`), drawn like the rows around
 * it, and says nothing about a miss.
 */

const fetchContext = emptyFetchContext();

const wrap = (node: ReactNode) => (
  <ReqoreUIProvider>
    <FetchContext.Provider value={fetchContext}>{node}</FetchContext.Provider>
  </ReqoreUIProvider>
);

const TYPED = 'Shopify holds the orders; ShipStation books the carrier';
const OFFER = DEFAULT_FIELD_LABELS.useTypedValue(TYPED);

/** Reqore's own words for a miss: Reqraft gives the select none of its own. */
const NO_MATCH = 'No existing items found';

const ITEMS = [
  { value: 'Shopify', display_name: 'Shopify' },
  { value: 'ShipStation', display_name: 'ShipStation' },
];

/** The list row whose words are `label` (the last match: the search box can echo the text). */
const listRow = (label: string) =>
  screen.getAllByText(label).at(-1)?.closest('.reqore-menu-item') as HTMLElement | null;

const typeIntoBox = (input: HTMLInputElement, text: string) => {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: text } });
  return input;
};

/** Types `text` into the first text box in `container`, the picker's own where it is drawn alone. */
const typeInto = (container: HTMLElement, text: string) => {
  const input = container.querySelector<HTMLInputElement>('.reqore-input');
  expect(input).toBeTruthy();
  return typeIntoBox(input as HTMLInputElement, text);
};

/** The offer is there in `label`'s words, drawn like a row, and nothing says the text was a miss. */
const expectPlainOffer = async (label: string) => {
  await waitFor(() => expect(listRow(label)).toBeTruthy());
  expect(getComputedStyle(listRow(label) as HTMLElement).backgroundImage).not.toContain('gradient');
  expect(screen.queryByText(NO_MATCH)).toBe(null);
  expect(screen.queryByText(/^Create new/)).toBe(null);
};

describe('a select that takes a value of its own', () => {
  it('offers the typed text as "Use “…”", plainly, and Enter takes it', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(<SelectFormField canCreateItems items={ITEMS} onChange={onChange} />)
    );

    const input = typeInto(container, TYPED);
    await expectPlainOffer(OFFER);

    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(TYPED));
  });

  it('offers it in the field’s own words where it gives them', async () => {
    const { container } = render(
      wrap(
        <SelectFormField
          canCreateItems
          items={ITEMS}
          typedValueLabel='Answer “{value}”'
          onChange={vi.fn()}
        />
      )
    );

    typeInto(container, TYPED);
    await expectPlainOffer(`Answer “${TYPED}”`);
  });

  it('offers it the same way in a select of several values', async () => {
    const { container } = render(
      wrap(<MultiSelectFormField canCreateItems items={ITEMS as never} value={[]} onChange={vi.fn()} />)
    );

    typeInto(container, TYPED);
    await expectPlainOffer(OFFER);
  });

  it('still says nothing matched in a select that takes only its own values', async () => {
    const { container } = render(
      wrap(<MultiSelectFormField items={ITEMS as never} value={[]} onChange={vi.fn()} />)
    );

    typeInto(container, 'nothing is called this');
    await waitFor(() => expect(screen.queryAllByText(NO_MATCH).length).toBeGreaterThan(0));
  });
});

describe('the field’s own words, from its schema', () => {
  const SCHEMA_FIELD = {
    type: 'string',
    allowed_values: ITEMS,
    allowed_values_creatable: true,
    typed_value_label: 'Answer “{value}”',
  } as const;

  it('reach the picker of a form', async () => {
    render(
      wrap(
        <FormEngine
          name='answers'
          options={{ answer: { ...SCHEMA_FIELD, display_name: 'Answer', required: true } } as never}
          value={{}}
          onChange={vi.fn()}
          initialExpandedOptions={['answer']}
        />
      )
    );

    // the field's picker, by its own words: the form's search box comes first
    typeIntoBox(await screen.findByPlaceholderText(/type to search or enter a value/i), TYPED);
    await expectPlainOffer(`Answer “${TYPED}”`);
  });

  it('reach the picker of a field drawn on its own', async () => {
    const { container } = render(
      // a field drawn on its own takes its type as `defaultType`, as a form hands it over
      wrap(<AutoFormField name='answer' defaultType='string' {...(SCHEMA_FIELD as object)} onChange={vi.fn()} />)
    );

    typeInto(container, TYPED);
    await expectPlainOffer(`Answer “${TYPED}”`);
  });

  it('reach the picker of the classic field', async () => {
    const { container } = render(
      wrap(<FormField name='answer' value={undefined} {...(SCHEMA_FIELD as object)} onChange={vi.fn()} />)
    );

    typeInto(container, TYPED);
    await expectPlainOffer(`Answer “${TYPED}”`);
  });

  it('without `{value}` put the typed text after them, in quotes', () => {
    expect(typedValueOfferLabel(DEFAULT_FIELD_LABELS, 'x', 'Answer')).toBe('Answer “x”');
    expect(typedValueOfferLabel(DEFAULT_FIELD_LABELS, 'x')).toBe(DEFAULT_FIELD_LABELS.useTypedValue('x'));
  });
});
