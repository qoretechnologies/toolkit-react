// Copyright 2026 Qore Technologies, s.r.o.
/**
 * Condition fields inside FormEngine:
 * - Typing a refused text (`$local:amount > 100` or `fals`) over a saved boolean (`true`) must
 *   make the form invalid (`onValidityChange(false)`) for as long as the error is shown, and must
 *   not silently keep `true` as valid — including when switching via the insert menu's
 *   "Write the condition as an expression".
 * - Clicking "Write as expression" commits the parsed comparison and restores form validity.
 * - Opening an existing saved `$qore-expr:{...}` condition without editing keeps the form valid
 *   and saves the exact same value back unchanged; switching to Expression unwraps the inner
 *   comparison cleanly.
 */
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/hooks/useStorage/useStorage', () => ({
  useReqraftStorage: (_k: string, d: unknown) => [d, vi.fn()],
}));

vi.mock('../src/components/form/fields/rich-text/RichText', () => ({
  RichTextFormField: ({
    value,
    onChange,
    afterPicker,
  }: {
    value?: string;
    onChange?: (v: string) => void;
    afterPicker?: (close: () => void) => React.ReactNode;
  }) => (
    <div>
      <textarea
        data-testid='value-text'
        value={value ?? ''}
        onChange={(e) => onChange?.(e.target.value)}
      />
      {afterPicker ? <div data-testid='picker-actions'>{afterPicker(() => undefined)}</div> : null}
    </div>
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

import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const SCHEMA = {
  condition: {
    type: 'bool',
    ui_type: 'bool',
    display_name: 'Condition',
    required: true,
    preselected: true,
    supports_templates: true,
    supports_expressions: true,
    default_view: 'expression',
    metadata: { condition: true },
  },
} as any;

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

const ConditionForm = ({
  initialValue,
  onValidityChange,
  onValueSnapshot,
}: {
  initialValue: any;
  onValidityChange: (isValid: boolean) => void;
  onValueSnapshot: (v: any) => void;
}) => {
  const [value, setValue] = useState<any>(initialValue);
  onValueSnapshot(value);
  return (
    <ReqoreUIProvider>
      <FetchContext.Provider value={emptyFetchContext()}>
        <FormEngine
          compact
          name='cond-form'
          options={SCHEMA}
          value={value}
          alwaysExpandedOptions={['condition']}
          stringTemplates={TEMPLATES as never}
          onValidityChange={(isValid) => onValidityChange(isValid)}
          onChange={((_n: string, next: any) => {
            setValue(next);
          }) as never}
        />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );
};

describe('FormEngine condition field validity and saved expression templates', () => {
  it('marks the form invalid when a refused comparison or partial boolean is typed over true, and stays invalid through the insert menu until committed', async () => {
    let latestValid: boolean | undefined;
    let latestValue: any;

    const { container, getByTestId } = render(
      <ConditionForm
        initialValue={{ condition: { type: 'bool', value: true } }}
        onValidityChange={(v) => {
          latestValid = v;
        }}
        onValueSnapshot={(v) => {
          latestValue = v;
        }}
      />
    );

    await waitFor(() => expect(latestValid).toBe(true));
    await waitFor(() => expect(container.querySelector('[data-testid="value-text"]')).not.toBeNull());

    // Typing a comparison over `true` must make the form invalid, not silently retain `true`.
    act(() => {
      fireEvent.change(getByTestId('value-text'), { target: { value: '$local:amount > 100' } });
    });

    await waitFor(() =>
      expect(container.querySelector('.value-tab-condition-error')).not.toBeNull()
    );
    await waitFor(() => expect(latestValid).toBe(false));
    expect(latestValue.condition.value).not.toBe(true);

    // Typing a partial boolean (`fals`) must also keep the form invalid.
    act(() => {
      fireEvent.change(getByTestId('value-text'), { target: { value: 'fals' } });
    });
    await waitFor(() => expect(latestValid).toBe(false));

    // Type comparison again, then take it via the insert menu's "Write the condition as an expression".
    act(() => {
      fireEvent.change(getByTestId('value-text'), { target: { value: '$local:amount > 100' } });
    });
    await waitFor(() => expect(latestValid).toBe(false));

    const writeMenuBtn = container.querySelector<HTMLElement>('.dynamic-value-write');
    expect(writeMenuBtn).not.toBeNull();
    act(() => {
      fireEvent.click(writeMenuBtn!);
    });
    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('expression')
    );
    await waitFor(() =>
      expect((getByTestId('dpql-text') as HTMLTextAreaElement).value).toBe('$local:amount > 100')
    );
    // Still invalid until the expression is actually committed.
    expect(latestValid).toBe(false);
  });

  it('becomes valid again when the user clicks Write as expression to commit the comparison', async () => {
    let latestValid: boolean | undefined;
    let latestValue: any;

    const { container, getByTestId } = render(
      <ConditionForm
        initialValue={{ condition: { type: 'bool', value: true } }}
        onValidityChange={(v) => {
          latestValid = v;
        }}
        onValueSnapshot={(v) => {
          latestValue = v;
        }}
      />
    );

    await waitFor(() => expect(latestValid).toBe(true));
    await waitFor(() => expect(container.querySelector('[data-testid="value-text"]')).not.toBeNull());

    act(() => {
      fireEvent.change(getByTestId('value-text'), { target: { value: '$local:amount > 100' } });
    });
    await waitFor(() => expect(latestValid).toBe(false));

    const switchBtn = container.querySelector<HTMLElement>('.value-tab-switch-expression');
    expect(switchBtn).not.toBeNull();
    act(() => {
      fireEvent.click(switchBtn!);
    });

    await waitFor(() => expect(latestValid).toBe(true));
    await waitFor(() => expect(latestValue.condition.is_expression).toBe(true));
    expect(latestValue.condition.value).toEqual({
      exp: '>',
      args: [
        { type: 'auto', value: '$local:amount' },
        { type: 'int', value: 100 },
      ],
    });
  });

  it('keeps an existing saved $qore-expr:{...} condition valid when opened and saved unchanged, and unwraps it on Expression view', async () => {
    const saved = '$qore-expr:{$qore-expr-value:{$data:{1.result}} == "DISPUTED"}';
    let latestValid: boolean | undefined;
    let latestValue: any;

    const { container, getByTestId } = render(
      <ConditionForm
        initialValue={{ condition: { type: 'bool', value: saved } }}
        onValidityChange={(v) => {
          latestValid = v;
        }}
        onValueSnapshot={(v) => {
          latestValue = v;
        }}
      />
    );

    // Opens on Value view unchanged, valid, with no error, and saves the exact same value back.
    await waitFor(() => expect(container.querySelector('[data-testid="value-text"]')).not.toBeNull());
    await waitFor(() => expect(latestValid).toBe(true));
    expect(container.querySelector('.value-tab-condition-error')).toBeNull();
    expect(latestValue.condition.value).toBe(saved);

    // Switching to Expression unwraps the wrapper to the inner comparison.
    const writeMenuBtn = container.querySelector<HTMLElement>('.dynamic-value-write');
    expect(writeMenuBtn).not.toBeNull();
    act(() => {
      fireEvent.click(writeMenuBtn!);
    });
    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('expression')
    );
    await waitFor(() =>
      expect((getByTestId('dpql-text') as HTMLTextAreaElement).value).toBe(
        '$data:{1.result} == "DISPUTED"'
      )
    );
  });
});
