// Copyright 2026 Qore Technologies, s.r.o.
/**
 * Conditions are saved as expressions:
 * - A condition whose schema defaults to expression opens empty on the Expression view.
 * - An existing condition saved as text opens unchanged on Value and is never auto-converted.
 * - A condition's Value view saves only Yes/No, a finite number, or one complete non-expression
 *   reference (rejecting comparisons, arbitrary text, and `$qore-expr:{...}` without emitting them,
 *   while showing a sentence saying what to do).
 * - Opening the Expression view on a comparison starts with the comparison rather than `concat(...)`,
 *   preserving operators, quoted texts with spaces, negative numbers, and two references.
 */
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/hooks/useStorage/useStorage', () => ({
  useReqraftStorage: (_k: string, d: unknown) => [d, vi.fn()],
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
import {
  expressionTextOfValue,
  isComparisonExpressionText,
  readConditionValueText,
  unwrapExpressionTemplate,
} from '../src/components/form/fields/template/writtenAsText';
import { validateFieldWithResult } from '../src/helpers/validations';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const TEMPLATES = {
  items: [
    {
      label: 'Local variables',
      items: [
        { label: 'amount', value: '$local:amount', badge: 'number' },
        { label: 'limit', value: '$local:limit', badge: 'number' },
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
  isFunction = false,
  isDefaultFunction = false,
  onChange,
  ...props
}: Partial<ITemplateFieldProps> & {
  initial: unknown;
  isFunction?: boolean;
  isDefaultFunction?: boolean;
}) => {
  const [state, setState] = useState<{ value: unknown; isFunction: boolean }>({
    value: initial,
    isFunction,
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
          isDefaultFunction={isDefaultFunction}
          metadata={{ condition: true }}
          templates={TEMPLATES as never}
          filterTemplatesByType={false}
          expressions={EXPRESSIONS as never}
          {...props}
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

describe('expressionTextOfValue on comparisons', () => {
  it('keeps comparisons intact across operators, quoted text with spaces, negative numbers, and two references', () => {
    const comparisons = [
      '$local:x > 5',
      '$local:amount >= 100',
      '$local:amount <= 0',
      '$local:status == "in progress"',
      '$local:status != "on hold"',
      "$local:label == 'two words here'",
      '$local:temp < -5',
      '$local:delta >= -3.5',
      '$local:a > $local:b',
      '$data:{1.total} == $local:limit',
      '$data:{1.count} <> $local:expected',
      '$local:a > 0 && $local:status != "in progress"',
      '$local:temp < -5 || $local:a >= $local:b',
      '!($local:status == "not ready")',
      'size($local:items) > 0',
      '$local:a + 1 > 10',
    ];

    for (const expr of comparisons) {
      expect(isComparisonExpressionText(expr), expr).toBe(true);
      expect(expressionTextOfValue(expr, { isCondition: true }), expr).toBe(expr);
    }
  });

  it('keeps ordinary text fields as plain strings or concat(...) rather than comparisons', () => {
    expect(expressionTextOfValue('$local:amount in $local:currency')).toBe(
      'concat($local:amount, " in ", $local:currency)'
    );
    expect(expressionTextOfValue('$local:first and $local:last')).toBe(
      'concat($local:first, " and ", $local:last)'
    );
    expect(expressionTextOfValue('5 > 3')).toBe('"5 > 3"');
  });

  it('unwraps saved $qore-expr:{...} wrappers when converting a condition to an expression', () => {
    expect(
      expressionTextOfValue('$qore-expr:{$qore-expr-value:{$data:{1.result}} == "DISPUTED"}', {
        isCondition: true,
      })
    ).toBe('$data:{1.result} == "DISPUTED"');
    expect(
      expressionTextOfValue('$qore-expr:{$local:x > 5}', { isCondition: true })
    ).toBe('$local:x > 5');
  });

  it('still builds concat(...) for plain interpolated text with templates', () => {
    expect(isComparisonExpressionText('SUP-$record:{pos}')).toBe(false);
    expect(expressionTextOfValue('SUP-$record:{pos}')).toBe('concat("SUP-", $record:{pos})');
    expect(expressionTextOfValue('Hello $local:name')).toBe('concat("Hello ", $local:name)');
    expect(expressionTextOfValue('Click File > Save for $local:name')).toBe(
      'concat("Click File > Save for ", $local:name)'
    );
    expect(expressionTextOfValue('plain text')).toBe('"plain text"');
  });
});

describe('readConditionValueText and condition validation', () => {
  it('accepts only True, False, finite numbers, and a single non-expression reference', () => {
    expect(readConditionValueText('true', 'bool')).toEqual({ ok: true, value: true, type: 'bool' });
    expect(readConditionValueText('False', 'bool')).toEqual({ ok: true, value: false, type: 'bool' });
    expect(readConditionValueText('Yes', 'bool')).toEqual({ ok: true, value: true, type: 'bool' });
    expect(readConditionValueText('no', 'bool')).toEqual({ ok: true, value: false, type: 'bool' });
    expect(readConditionValueText('1', 'bool')).toEqual({ ok: true, value: 1, type: 'bool' });
    expect(readConditionValueText('-5', 'bool')).toEqual({ ok: true, value: -5, type: 'bool' });
    expect(readConditionValueText('3.5', 'bool')).toEqual({ ok: true, value: 3.5, type: 'bool' });
    expect(readConditionValueText('$local:active', 'bool')).toEqual({
      ok: true,
      value: '$local:active',
      type: 'bool',
    });
    expect(readConditionValueText('$data:{1.is_ok}', 'bool')).toEqual({
      ok: true,
      value: '$data:{1.is_ok}',
      type: 'bool',
    });
  });

  it('rejects comparisons and arbitrary text, while keeping saved $qore-expr templates valid and unwrappable', () => {
    expect(unwrapExpressionTemplate('$qore-expr:{$local:x > 5}')).toBe('$local:x > 5');
    expect(
      unwrapExpressionTemplate('$qore-expr:{$qore-expr-value:{$data:{1.result}} == "DISPUTED"}')
    ).toBe('$data:{1.result} == "DISPUTED"');
    expect(unwrapExpressionTemplate('$python-expr:{x > 5}')).toBe('x > 5');
    expect(unwrapExpressionTemplate('$local:active')).toBeUndefined();

    expect(readConditionValueText('$local:amount > 100', 'bool')).toEqual({
      ok: false,
      reason: 'not-a-condition-value',
    });
    expect(readConditionValueText('$qore-expr:{$local:x > 5}', 'bool')).toEqual({
      ok: true,
      value: '$qore-expr:{$local:x > 5}',
      type: 'bool',
    });
    expect(readConditionValueText('$local:a $local:b', 'bool')).toEqual({
      ok: false,
      reason: 'not-a-condition-value',
    });
    expect(readConditionValueText('some text', 'bool')).toEqual({
      ok: false,
      reason: 'not-a-condition-value',
    });
  });

  it('validateFieldWithResult matches the exact condition value rules', () => {
    const field = { metadata: { condition: true } };
    expect(validateFieldWithResult('bool', true, field).isValid).toBe(true);
    expect(validateFieldWithResult('bool', false, field).isValid).toBe(true);
    expect(validateFieldWithResult('bool', 1, field).isValid).toBe(true);
    expect(validateFieldWithResult('bool', -3.5, field).isValid).toBe(true);
    expect(validateFieldWithResult('bool', '$local:active', field).isValid).toBe(true);
    expect(
      validateFieldWithResult(
        'bool',
        '$qore-expr:{$qore-expr-value:{$data:{1.result}} == "DISPUTED"}',
        field
      ).isValid
    ).toBe(true);

    const cmp = validateFieldWithResult('bool', '$local:amount > 100', field);
    expect(cmp.isValid).toBe(false);
    expect(cmp.reason).toMatch(/as an expression/i);
  });
});

describe('TemplateField on condition options', () => {
  it('opens an empty default_view=expression condition directly on the Expression view', async () => {
    const onChange = vi.fn();
    const { container } = render(
      <ConditionHost initial={undefined} isDefaultFunction onChange={onChange} />
    );
    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('expression')
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opens an existing text condition unchanged on Value without auto-converting, shows what to do, and seeds the comparison on Expression', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = render(
      <ConditionHost initial='$local:amount > 100' isDefaultFunction onChange={onChange} />
    );
    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('value')
    );
    // Existing saved text is not modified or converted automatically on open.
    expect(onChange).not.toHaveBeenCalled();
    // Shows a clear sentence saying what to do and a button to switch to Expression.
    const err = container.querySelector('.value-tab-condition-error');
    expect(err?.textContent).toMatch(/Only true, false, a number, or one reference/i);
    expect(err?.textContent).toMatch(/as an expression/i);

    const switchBtn = container.querySelector<HTMLElement>('.value-tab-switch-expression');
    expect(switchBtn).not.toBeNull();
    act(() => {
      fireEvent.click(switchBtn!);
    });
    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('expression')
    );
    await waitFor(() =>
      expect((getByTestId('dpql-text') as HTMLTextAreaElement).value).toBe('$local:amount > 100')
    );
    // Explicitly clicking "Write as expression" parses and commits the comparison as an expression.
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        'value',
        {
          exp: '>',
          args: [
            { type: 'auto', value: '$local:amount' },
            { type: 'int', value: 100 },
          ],
        },
        'bool',
        true
      )
    );
  });

  it('keeps saved $qore-expr:{...} valid on Value without error', async () => {
    const onChange = vi.fn();
    const { container } = render(
      <ConditionHost
        initial='$qore-expr:{$qore-expr-value:{$data:{1.result}} == "DISPUTED"}'
        onChange={onChange}
      />
    );
    await waitFor(() =>
      expect(container.querySelector('.value-field')?.getAttribute('data-view')).toBe('value')
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(container.querySelector('.value-tab-condition-error')).toBeNull();
  });
});
