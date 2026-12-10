import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { describedControl } from '../src/components/Description/describedControl';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import {
  getSelectItemDescription,
  getSelectItemDescriptionProps,
  getSelectItemShortDescription,
} from '../src/components/form/fields/select/SelectCollection';
import { FetchContext } from '../src/contexts/FetchContext';
import { choiceToNodes } from '../src/helpers/choiceChip';
import { descriptionBeyondItsName, repeatsItsName } from '../src/helpers/fieldDescription';
import { withoutDescriptionsThatRepeatTheName } from '../src/helpers/options';
import { emptyFetchContext } from './support/fetchContext';

/**
 * A description that only repeats its name is not drawn.
 *
 * A server often describes a field with its own name: a Qog step's connection field came as "Connection to Shopify"
 * and was described as "Connection to Shopify", so the form showed the words as the field's name and again as the
 * line under it. Every place a description is drawn beside its name goes through `repeatsItsName`.
 */
describe('a description that repeats its name', () => {
  it('is the same words whatever their case, spacing, full stop or markdown', () => {
    expect(repeatsItsName('Connection to Shopify', 'Connection to Shopify')).toBe(true);
    expect(repeatsItsName('connection  to shopify.', 'Connection to Shopify')).toBe(true);
    expect(repeatsItsName('**Connection to Shopify**', 'Connection to Shopify')).toBe(true);
    expect(repeatsItsName('The connection the step reads orders from', 'Connection to Shopify')).toBe(false);
    // nothing to repeat, or nothing that is text
    expect(repeatsItsName(undefined, 'Connection to Shopify')).toBe(false);
    expect(repeatsItsName('', '')).toBe(false);
    expect(repeatsItsName({ text: 'Connection' }, 'Connection')).toBe(false);
    expect(descriptionBeyondItsName('Shopify.', 'Shopify')).toBeUndefined();
    expect(descriptionBeyondItsName('The shop', 'Shopify')).toBe('The shop');
  });

  it('is left out of the schema the form asks, by display name or by key, and a longer one stays', () => {
    const schema = {
      connection: {
        type: 'connection',
        display_name: 'Connection to Shopify',
        short_desc: 'Connection to Shopify',
        desc: 'Connection to Shopify.',
      },
      timeout: { type: 'int', short_desc: 'Timeout' },
      orders: {
        type: 'string',
        display_name: 'Orders',
        short_desc: 'Orders',
        desc: 'Which orders the step reads: every new one, or only the paid ones.',
      },
      shop: { type: 'string', display_name: 'Shop', short_desc: 'The shop the orders come from' },
    } as never;

    const asked = withoutDescriptionsThatRepeatTheName(schema) as Record<string, Record<string, unknown>>;

    expect(asked.connection).not.toHaveProperty('short_desc');
    expect(asked.connection).not.toHaveProperty('desc');
    expect(asked.connection.display_name).toBe('Connection to Shopify');
    expect(asked.timeout).not.toHaveProperty('short_desc');
    expect(asked.orders).not.toHaveProperty('short_desc');
    expect(asked.orders.desc).toBe('Which orders the step reads: every new one, or only the paid ones.');
    expect(asked.shop).toBe((schema as Record<string, unknown>).shop);
  });

  it('leaves a schema with nothing repeated as the same object', () => {
    const schema = { shop: { type: 'string', display_name: 'Shop', short_desc: 'The shop' } } as never;

    expect(withoutDescriptionsThatRepeatTheName(schema)).toBe(schema);
  });

  it('is not a choice’s description, on its row, its chip or its hover', () => {
    const echoed = { name: 'shopify', display_name: 'Shopify', short_desc: 'Shopify.', desc: 'Shopify' };
    const byName = { name: 'shopify', short_desc: 'shopify' };

    expect(getSelectItemShortDescription(echoed)).toBeUndefined();
    expect(getSelectItemShortDescription(byName)).toBeUndefined();
    expect(getSelectItemDescription(echoed)).toBeUndefined();
    expect(getSelectItemDescriptionProps(echoed)).toEqual({ shortDescription: undefined });
    expect(getSelectItemShortDescription({ ...echoed, short_desc: 'The online shop' })).toBe('The online shop');

    const chip = choiceToNodes({ value: 'shopify', display_name: 'Shopify', short_desc: 'Shopify' } as never)[0]
      .children[1] as { metadata: Record<string, unknown> };
    expect(chip.metadata).not.toHaveProperty('description');

    expect(describedControl('Shopify', { tapToOpen: true }, 'Shopify')).toEqual({});
    expect(describedControl('Shopify', {}, 'Shopify')).toEqual({});
    expect(describedControl('The online shop', { tapToOpen: true }, 'Shopify').info).toBeTruthy();
  });

  it('is not drawn under a field’s name, where a description that says more still is', async () => {
    const { container } = render(
      <ReqoreUIProvider>
        <FetchContext.Provider value={emptyFetchContext()}>
          <FormEngine
            compact
            name='step'
            value={
              {
                connection: { type: 'string', value: 'shopify' },
                shop: { type: 'string', value: 'main' },
              } as never
            }
            options={
              {
                // a field the form may not change shows its short description as its line
                connection: {
                  type: 'string',
                  display_name: 'Connection to Shopify',
                  short_desc: 'Connection to Shopify',
                  readonly: true,
                },
                shop: {
                  type: 'string',
                  display_name: 'Shop',
                  short_desc: 'The shop the orders come from',
                  readonly: true,
                },
              } as never
            }
            onChange={vi.fn()}
          />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );
    const row = (field: string) => container.querySelector(`[data-field="${field}"]`);

    await waitFor(() => expect(row('shop')?.querySelector('.options-readfirst-label-desc')).toBeTruthy());

    expect(row('shop')!.textContent).toContain('The shop the orders come from');
    expect(row('connection')!.querySelector('.options-readfirst-label-desc')).toBeNull();
    expect(row('connection')!.textContent!.split('Connection to Shopify').length - 1).toBe(1);
  });
});
