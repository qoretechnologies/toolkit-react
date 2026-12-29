// Copyright 2026 Qore Technologies, s.r.o.
/**
 * Typing directly into a condition's Value view:
 * - Comparisons and arbitrary text are reported to `onChange` as raw text (so form validation marks
 *   the form invalid rather than keeping the old valid value), keep the text visible, explain what
 *   to do, and carry that typed comparison into the Expression view when the user clicks
 *   "Write as expression".
 * - `true`, `false`, finite numbers, and a single complete template token parse cleanly and clear the error.
 */
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/hooks/useStorage/useStorage', () => ({
  useReqraftStorage: (_k: string, d: unknown) => [d, vi.fn()],
}));

vi.mock('../src/components/form/fields/rich-text/RichText', () => ({
  RichTextFormField: ({ value, onChange }: { value?: string; onChange?: (v: string) => void }) => (
    <textarea
      data-testid='value-text'
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
}));

vi.mock('../src/components/dpqlEditor', () => ({
  DpqlEditor: forwardRef<any, any>(({ value, onChange, onReady }, ref) => {
    useImperativeHandle(
      ref,
      () => ({
        parse: async (text: string) => ({
          success: true,
          expression: {
            is_expression: true,
            value: {
              exp: '>',
              args: [
                { type: 'auto', value: '$local:amount' },
                { type: 'int', value: 100 },
              ],
            },
          },
          raw: text,
        }),
        serialize: async () => '',
      }),
      []
    );
    useEffect(() => {
      onReady?.();
    }, []);
    return (
      <textarea
        data-testid='dpql-text'
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }),
}));

import {
  ITemplateFieldProps,
  TemplateField,
} from '../src/components/form/fields/template/TemplateField';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const TEMPLATES = {
  items: [
    {
      label: 'Local variables',
      items: [
        { label: 'amount', value: '$local:amount', badge: 'number' },
        { label: 'active', value: '$local:active', badge: 'bool' },
      ],
    },
  ],
};

const EXPRESSIONS = [
  {
    name: '>',
    display_name: 'Greater than',
    return_type: 'bool',
    args: [
      { name: 'a', ui_type: 'any' },
      { name: 'b', ui_type: 'any' },
    ],
  },
];

const ConditionHost = ({
  initial,
  onChange,
}: Partial<ITemplateFieldProps> & { initial: unknown }) => {
  const [state, setState] = useState<{ value: unknown; isFunction: boolean }>({
    value: initial,
    isFunction: false,
  });
  return (
    <ReqoreUIProvider>
      <FetchContext.Provider value={emptyFetchContext()}>
        <TemplateField
          name='value'
          type={'bool' as never}
          allowTemplates
          allowCustomValues
          componentFromType
          allowFunctions
          allowTextExpressions
          valueTabs
          metadata={{ condition: true }}
          templates={TEMPLATES as never}
          filterTemplatesByType={false}
          expressions={EXPRESSIONS as never}
          value={state.value}
          isFunction={state.isFunction}
          onChange={(name: string, value: unknown, type?: string, fn?: boolean) => {
            onChange?.(name, value, type as never, fn);
            setState({ value, isFunction: !!fn });
          }}
        />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );
};

describe('typing into a condition Value view', () => {
  it('reports refused text to onChange so forms become invalid, while parsing true, false, numbers, and one reference', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = render(<ConditionHost initial={true} onChange={onChange} />);

    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('value')
    );

    const input = getByTestId('value-text') as HTMLTextAreaElement;

    // Comparison text is kept visible, reported as invalid text to the form, and explains what to do.
    act(() => {
      fireEvent.change(input, { target: { value: '$local:amount > 100' } });
    });
    await waitFor(() =>
      expect(container.querySelector('.value-tab-condition-error')?.textContent).toMatch(
        /Only true, false, a number, or one reference/i
      )
    );
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith('value', '$local:amount > 100', 'bool', false)
    );

    // Partial boolean is also reported as invalid text so the form does not stay valid on old `true`.
    act(() => {
      fireEvent.change(input, { target: { value: 'fals' } });
    });
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith('value', 'fals', 'bool', false)
    );
    expect(container.querySelector('.value-tab-condition-error')).not.toBeNull();

    // Finite numbers, single references, and booleans save cleanly and clear the message.
    act(() => {
      fireEvent.change(input, { target: { value: '-5' } });
    });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('value', -5, 'bool', false));
    expect(container.querySelector('.value-tab-condition-error')).toBeNull();

    act(() => {
      fireEvent.change(input, { target: { value: '$local:active' } });
    });
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith('value', '$local:active', 'bool', false)
    );
    expect(container.querySelector('.value-tab-condition-error')).toBeNull();

    act(() => {
      fireEvent.change(input, { target: { value: 'false' } });
    });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('value', false, 'bool', false));
    expect(container.querySelector('.value-tab-condition-error')).toBeNull();
  });

  it('carries a typed comparison into Expression when clicking Write as expression', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = render(<ConditionHost initial={true} onChange={onChange} />);

    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('value')
    );

    act(() => {
      fireEvent.change(getByTestId('value-text'), { target: { value: '$local:amount > 100' } });
    });
    await waitFor(() =>
      expect(container.querySelector('.value-tab-switch-expression')).not.toBeNull()
    );
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith('value', '$local:amount > 100', 'bool', false)
    );

    act(() => {
      fireEvent.click(container.querySelector('.value-tab-switch-expression')!);
    });

    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('expression')
    );
    await waitFor(() =>
      expect((getByTestId('dpql-text') as HTMLTextAreaElement).value).toBe('$local:amount > 100')
    );
  });
});
