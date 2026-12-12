import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { DEFAULT_VALIDATION_LABELS } from '../src/helpers/validationLabels';
import { validateFieldWithResult } from '../src/helpers/validations';
import { emptyFetchContext } from './support/fetchContext';

/**
 * An empty list is no value. The form's rule for "set" (`isOptionValueEmpty`) said so and the row's status read it
 * that way, but validation checked an empty list item by item and found nothing wrong in none: a required list, or
 * an option of a required group none of whose options was set, could be submitted holding `[]` while its row said
 * it needed a value.
 */

const AT_LEAST_ONE = DEFAULT_VALIDATION_LABELS.atLeastOneValue;

describe('an empty list, for a field that has to have a value', () => {
  it.each(['list', 'free-list', 'list-of-hashes', 'collection-documents', 'fsm-list', 'any', 'auto'])(
    'is no value as a %s',
    (type) => {
      const result = validateFieldWithResult(type, [], { has_to_have_value: true });

      expect(result.isValid).toBe(false);
      expect(result.reason).toBe(AT_LEAST_ONE);
    }
  );

  it('is no value written as text', () => {
    const result = validateFieldWithResult('list', '[]', { has_to_have_value: true });

    expect(result.isValid).toBe(false);
    expect(result.reason).toBe(AT_LEAST_ONE);
  });

  it('is no value when the list holds nothing at all, and says so', () => {
    const result = validateFieldWithResult('list', undefined, { has_to_have_value: true });

    expect(result.isValid).toBe(false);
    expect(result.reason).toBe(AT_LEAST_ONE);
  });

  it('is a value once it holds an item', () => {
    expect(
      validateFieldWithResult('list', ['a'], { has_to_have_value: true, element_type: 'string' }).isValid
    ).toBe(true);
    expect(validateFieldWithResult('list', '[a]', { has_to_have_value: true }).isValid).toBe(true);
  });

  it('is fine for a field that does not have to have a value', () => {
    expect(validateFieldWithResult('list', []).isValid).toBe(true);
    expect(validateFieldWithResult('list', [], { has_to_have_value: false }).isValid).toBe(true);
    expect(validateFieldWithResult('list', '[]').isValid).toBe(true);
  });
});

describe('an empty list in an option of a required group', () => {
  const schema = {
    tags: { type: 'list', display_name: 'Tags', required_groups: ['labels'] },
    labels: { type: 'list', display_name: 'Labels', required_groups: ['labels'] },
  } as any;

  const asOption = (name: string, options: any) => ({
    has_to_have_value: true,
    optionSchema: schema,
    options,
    ...schema[name],
  });

  it('is no value while no option of the group is set', () => {
    const options = { tags: { type: 'list', value: [] }, labels: { type: 'list', value: [] } };

    for (const name of ['tags', 'labels']) {
      const result = validateFieldWithResult('list', [], asOption(name, options));
      expect(result.isValid).toBe(false);
      expect(result.reason).toBe(AT_LEAST_ONE);
    }
  });

  it('is fine once another option of the group is set', () => {
    const options = { tags: { type: 'list', value: [] }, labels: { type: 'list', value: ['urgent'] } };

    expect(validateFieldWithResult('list', [], asOption('tags', options)).isValid).toBe(true);
  });
});

describe('a form with an empty list where a value is needed', () => {
  const renderForm = (options: never, value: never) => {
    const onValidityChange = vi.fn();
    render(
      <ReqoreUIProvider>
        <FetchContext.Provider value={emptyFetchContext()}>
          <FormEngine
            compact
            name='empty-list'
            value={value}
            options={options}
            onChange={vi.fn()}
            onValidityChange={onValidityChange}
          />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );
    return () => onValidityChange.mock.calls.at(-1)?.[0];
  };

  const REQUIRED_LIST = {
    recipients: {
      type: 'list',
      display_name: 'Recipients',
      element_type: 'string',
      required: true,
    },
  } as never;

  const GROUP = {
    tags: { type: 'list', display_name: 'Tags', element_type: 'string', required_groups: ['labels'] },
    labels: { type: 'list', display_name: 'Labels', element_type: 'string', required_groups: ['labels'] },
  } as never;

  it('cannot be submitted with a required list holding nothing', async () => {
    const valid = renderForm(REQUIRED_LIST, { recipients: { type: 'list', value: [] } } as never);

    await waitFor(() => expect(valid()).toBe(false));
  });

  it('can be submitted once the required list holds an item', async () => {
    const valid = renderForm(REQUIRED_LIST, {
      recipients: { type: 'list', value: ['ops@example.com'] },
    } as never);

    await waitFor(() => expect(valid()).toBe(true));
  });

  it('cannot be submitted with every list of a required group empty', async () => {
    const valid = renderForm(GROUP, {
      tags: { type: 'list', value: [] },
      labels: { type: 'list', value: [] },
    } as never);

    await waitFor(() => expect(valid()).toBe(false));
  });

  it('can be submitted once one list of the group holds an item', async () => {
    const valid = renderForm(GROUP, {
      tags: { type: 'list', value: [] },
      labels: { type: 'list', value: ['urgent'] },
    } as never);

    await waitFor(() => expect(valid()).toBe(true));
  });
});
