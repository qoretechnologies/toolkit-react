import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

vi.mock('../src/hooks/useStorage/useStorage', () => ({
  useReqraftStorage: (_k: string, d: unknown) => [d, vi.fn()],
}));

/**
 * `disallow_template` overrules `supports_templates`. A server describes a field that picks one object - a
 * connection - with both: it supports templates and expressions in general, and disallows a template on this
 * field. Read without the second, the field offered a way to a template on a value that is only ever chosen.
 */

/** A pick-one field, as a server describes an action's connection. */
const pickOne = (disallowTemplate: boolean) =>
  ({
    connection: {
      type: 'string',
      ui_type: 'string',
      display_name: 'Connection',
      required: true,
      allowed_values: [
        { value: 'shop-a', display_name: 'Shop A' },
        { value: 'shop-b', display_name: 'Shop B' },
      ],
      supports_templates: true,
      supports_expressions: true,
      supports_custom_values: true,
      ...(disallowTemplate ? { disallow_template: true } : {}),
    },
  }) as never;

const renderForm = (disallowTemplate: boolean) =>
  render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={emptyFetchContext()}>
        <FormEngine
          compact
          name='action'
          allowTemplates
          // a value to pick: with nothing to offer, the field has no "Use a value" button either way
          stringTemplates={{ items: [{ label: 'Shop of the order', value: '$data:{shop}' }] } as never}
          value={{ connection: { type: 'string', value: 'shop-a' } } as never}
          options={pickOne(disallowTemplate)}
          onChange={vi.fn()}
          initialExpandedOptions={['connection']}
        />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );

/** The field's way to a value from where it is: its "Use a value" button (it has no value tabs). */
const valueButtons = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.dynamic-value-button')];

describe('a field the server disallows templates on', () => {
  it('offers its "Use a value" button while templates are allowed', async () => {
    const { container } = renderForm(false);
    await waitFor(() => expect(valueButtons(container).length).toBeGreaterThan(0));
  });

  it('offers none once `disallow_template` is set: the value is only ever picked', async () => {
    const { container } = renderForm(true);
    await waitFor(() => expect(container.querySelector('[data-field="connection"]')).not.toBeNull());
    expect(valueButtons(container)).toEqual([]);
  });
});
