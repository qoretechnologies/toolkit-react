// Copyright 2026 Qore Technologies, s.r.o.
// Value · Expression · Visual: a form option's value is entered on tabs - one value, three
// views - or on Value · Template where the option takes templates only.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { IReqoreDropdownItem } from '@qoretechnologies/reqore/dist/components/Dropdown/list';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/hooks/useStorage/useStorage', () => ({
  useReqraftStorage: (_k: string, d: unknown) => [d, vi.fn()],
}));

/** How the fake language server answers: up, or not there at all. */
const lsp = { available: true };

/* The Text view's editor, standing in for the DPQL editor: it shows its text, parses a lone template as the
   server does (the `template` operation), and reports when there is no language server. */
vi.mock('../src/components/dpqlEditor', () => ({
  DpqlEditor: forwardRef<any, any>(({ value, onChange, onUnavailable, onReady }, ref) => {
    useImperativeHandle(
      ref,
      () => ({
        parse: async (text: string) =>
          /^\$[a-z]+:\{[^}]*\}$/.test(text) ?
            {
              success: true,
              expression: {
                is_expression: true,
                value: {
                  exp: 'template',
                  args: [{ type: 'auto', value: text }],
                },
              },
            }
          : /\+/.test(text) ?
            {
              success: true,
              expression: {
                is_expression: true,
                value: {
                  exp: '+',
                  args: text
                    .split('+')
                    .map((part) => ({ type: 'int', value: Number(part.trim()) })),
                },
              },
            }
          : {
              success: true,
              expression: {
                is_expression: true,
                value: { exp: 'value', args: [{ type: 'int', value: Number(text) }] },
              },
            },
        serialize: async () => '',
      }),
      []
    );
    useEffect(() => {
      if (!lsp.available) onUnavailable?.();
      else onReady?.();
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

import { RowMenuContext } from '../src/components/form/engine/rowMenuContext';
import {
  ITemplateFieldProps,
  TemplateField,
} from '../src/components/form/fields/template/TemplateField';
import {
  expressionTextOfValue,
  isWrittenAsText,
  loneTemplateOf,
  loneValueOf,
} from '../src/components/form/fields/template/writtenAsText';
import { FetchContext } from '../src/contexts/FetchContext';
import { defaultQorusTypes } from '../src/hooks/useQorusTypes';
import { emptyFetchContext, okResponse } from './support/fetchContext';

const TEMPLATES = {
  items: [
    {
      label: 'Fields of the row',
      items: [
        { label: 'pos', value: '$record:{pos}', badge: 'int' },
        { label: 'bezeichnung', value: '$record:{bezeichnung}', badge: 'string' },
      ],
    },
  ],
};
const EXPRESSIONS = [
  {
    name: 'value',
    display_name: 'Value',
    return_type: 'any',
    args: [{ name: 'v', ui_type: 'any' }],
  },
];

const published: Record<string, IReqoreDropdownItem[]> = {};
const registry = {
  registerRowMenuItems: (id: string, _key: string, items: IReqoreDropdownItem[]) => {
    published[id] = items;
  },
  unregisterRowMenuItems: (id: string) => {
    delete published[id];
  },
};
const menuLabels = () =>
  Object.values(published)
    .flat()
    .map((item) => String((item as { label?: unknown }).label ?? ''));

/** A form option's field, with what it holds kept as a form keeps it. */
const Host = ({
  initial,
  isFunction = false,
  onChange,
  ...props
}: Partial<ITemplateFieldProps> & { initial: unknown; isFunction?: boolean }) => {
  const [state, setState] = useState<{ value: unknown; isFunction: boolean }>({
    value: initial,
    isFunction,
  });
  return (
    <TemplateField
      name='value'
      allowTemplates
      allowCustomValues
      componentFromType
      allowFunctions
      allowTextExpressions
      valueTabs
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
  );
};

/** What the form's fetches answer; by default nothing, so reqraft's own type catalogue names the types. */
let fetchContextFor = () => emptyFetchContext();

const show = (props: Partial<ITemplateFieldProps> & { initial: unknown; isFunction?: boolean }) =>
  render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={fetchContextFor()}>
        <RowMenuContext.Provider value={registry}>
          <Host {...props} />
        </RowMenuContext.Provider>
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );

/* A form option is one input with no mode to choose first. Its small insert button, at its end, opens the list the
   input opens: its own choices, its values, and the expression written or built. The view it is on is said by
   `data-view`; a view is chosen from the list's last rows. */
const VIEW_ITEM: Record<string, string> = {
  expression: '.dynamic-value-write',
  visual: '.dynamic-value-visual',
  value: '.dynamic-value-plain',
};
const valueButton = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('.dynamic-value-button');
const openValueMenu = async (container: HTMLElement) => {
  act(() => {
    fireEvent.click(valueButton(container)!);
  });
  await waitFor(() => expect(document.querySelector('.reqore-popover-content')).not.toBeNull());
};
const closeValueMenu = () =>
  act(() => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
  });
/** What the button offers: its templates (`values`), and the items of its menu. */
const offered = async (container: HTMLElement) => {
  if (!valueButton(container)) return [];
  await openValueMenu(container);
  const found = [
    ...(document.querySelector('.reqore-popover-content .template-picker') ? ['values'] : []),
    ...Object.entries(VIEW_ITEM)
      .filter(([, selector]) => document.querySelector(selector))
      .map(([key]) => key),
  ];
  closeValueMenu();
  return found;
};
const activeTab = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('.value-field')?.getAttribute('data-view');
const clickTab = async (container: HTMLElement, view: string) => {
  await openValueMenu(container);
  const item = await waitFor(() => {
    const found = document.querySelector<HTMLElement>(VIEW_ITEM[view]);
    expect(found).not.toBeNull();
    return found!;
  });
  act(() => {
    fireEvent.click(item);
  });
};

/** The rows of the open list, in order: what each is called. */
const listRows = () =>
  [...document.querySelectorAll<HTMLElement>('.template-picker .template-picker-row')].map(
    (row) => row.getAttribute('data-label') ?? ''
  );
/** The open list's row called `label`: one of the field's own choices, or a value. */
const listRow = (label: string) =>
  document.querySelector<HTMLElement>(`.template-picker .template-picker-row[data-label="${label}"]`);

beforeEach(() => {
  for (const key of Object.keys(published)) delete published[key];
  lsp.available = true;
});

describe('what the insert button of a form option offers', () => {
  it('its values, an expression written and built, where it takes templates and expressions', async () => {
    const { container } = show({ type: 'int' as never, initial: 12 });
    await waitFor(() => expect(valueButton(container)).not.toBeNull());
    expect(await offered(container)).toEqual(['values', 'expression', 'visual']);
    // no tabs anywhere
    expect(container.querySelector('.value-tab[data-tab]')).toBeNull();
  });

  it('its values and an expression where it takes expressions and its value has an editor of its own', async () => {
    /* binary data or a date is not written as text, so its own editor takes no templates: the button is where its
       values are, beside the expression */
    for (const [type, initial] of [
      ['binary', 'aGVsbG8='],
      ['date', '2026-10-22T00:00:00Z'],
    ] as const) {
      const { container, unmount } = show({ type: type as never, initial });
      await waitFor(() => expect(valueButton(container)).not.toBeNull());
      expect(await offered(container)).toEqual(['values', 'expression', 'visual']);
      unmount();
    }
  });

  it('its values where it takes templates only and its value has an editor of its own', async () => {
    const { container } = show({
      type: 'date' as never,
      initial: '2026-10-22T00:00:00Z',
      allowFunctions: false,
    });
    await waitFor(() => expect(valueButton(container)).not.toBeNull());
    expect(await offered(container)).toEqual(['values']);
  });

  it('its values where it takes templates only and its value is text: the same button on every field type', async () => {
    // the text opens the same list when it is clicked; the button is the way in a finger can see
    const { container } = show({ type: 'int' as never, initial: 12, allowFunctions: false });
    await waitFor(() =>
      expect(container.querySelector('.value-field .value-tab-text')).not.toBeNull()
    );
    expect(await offered(container)).toEqual(['values']);
  });

  it('the way back to the plain value while the field holds an expression', async () => {
    const { container } = show({
      type: 'int' as never,
      initial: { exp: 'value', args: [{ type: 'int', value: 15 }] },
      isFunction: true,
    });
    await waitFor(() => expect(activeTab(container)).toBe('expression'));
    expect(await offered(container)).toEqual(['values', 'expression', 'visual', 'value']);
  });

  it('nothing, and is not there, where it takes no templates', async () => {
    const { container } = show({ type: 'int' as never, initial: 12, allowTemplates: false });
    await waitFor(() =>
      expect(container.querySelector('input, [data-slate-editor]')).not.toBeNull()
    );
    expect(valueButton(container)).toBeNull();
  });

  it('leave the field menu with value actions only - no mode switches', async () => {
    show({ type: 'int' as never, initial: '$record:{pos}' });
    // the field has published its menu
    await waitFor(() => expect(Object.keys(published)).toHaveLength(1));
    for (const mode of [
      'Use template',
      'Use expression',
      'Use custom value',
      'Use template / expression',
    ]) {
      expect(menuLabels()).not.toContain(mode);
    }
  });
});

describe('the words of the value button', () => {
  it("are the host's where it gives them, English where it does not", async () => {
    const { container } = show({
      type: 'int' as never,
      initial: {
        exp: '+',
        args: [
          { type: 'int', value: 1 },
          { type: 'int', value: 2 },
        ],
      },
      isFunction: true,
      valueTabsLabels: {
        insertAValue: 'Einen Wert einfügen',
        insertAValueTooltip: 'Einen Wert aus früheren Schritten einfügen',
        replaceExpressionWithAValue: 'Durch einen anderen Wert ersetzen',
        writeExpression: 'Ausdruck schreiben',
        cannotShowExpression: 'Dieser Ausdruck ist kein Wert.',
        replaceWithAValue: 'Durch einen Wert ersetzen',
      },
    });
    await waitFor(() => expect(activeTab(container)).toBe('expression'));
    // the button is its icon: its name and its hover are the words. A value picked takes the expression's place.
    expect(valueButton(container)?.getAttribute('aria-label')).toBe('Durch einen anderen Wert ersetzen');
    expect(valueButton(container)?.textContent?.trim()).toBe('');
    await openValueMenu(container);
    expect(document.querySelector('.dynamic-value-write')?.textContent).toContain('Ausdruck schreiben');
    // English where the host gives none
    expect(document.querySelector('.dynamic-value-visual')?.textContent).toContain('Build it visually');
    closeValueMenu();
    await clickTab(container, 'value');
    await waitFor(() =>
      expect(container.querySelector('.value-tab-cannot-show')?.textContent).toContain(
        'Dieser Ausdruck ist kein Wert.'
      )
    );
    expect(container.querySelector('.value-tab-replace')?.textContent).toContain(
      'Durch einen Wert ersetzen'
    );
  });

  it("that hold a value are the host's functions of it", async () => {
    const { container } = show({
      type: 'int' as never,
      initial: '$record:{bezeichnung}',
      valueTabsLabels: {
        typeName: (type) => ({ string: 'Text', int: 'Ganzzahl' })[type] ?? type,
        conversion: (from, to) => `${from} wird in ${to} umgewandelt`,
      },
    });
    await waitFor(() =>
      expect(container.querySelector('.value-tab-conversion')?.textContent).toBe(
        'Text wird in Ganzzahl umgewandelt'
      )
    );
  });
});

describe('a saved value opens on its tab', () => {
  it('a literal on Value, written as text for a whole number', async () => {
    const { container } = show({ type: 'int' as never, initial: 12 });
    await waitFor(() => expect(activeTab(container)).toBe('value'));
    await waitFor(() =>
      expect(container.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain(
        '12'
      )
    );
  });

  it('a template on Value as a chip, for text, a number or a whole number', async () => {
    for (const type of ['string', 'number', 'int']) {
      const { container, unmount } = show({ type: type as never, initial: '$record:{pos}' });
      await waitFor(() => expect(activeTab(container)).toBe('value'));
      await waitFor(() =>
        expect(
          container.querySelector('.value-tab-text [data-slate-editor]')?.textContent
        ).toContain('pos')
      );
      unmount();
    }
  });

  it('a template as its chip in the input for a yes / no, as for text', async () => {
    const { container } = show({ type: 'bool' as never, initial: '$record:{pos}' });
    await waitFor(() => expect(activeTab(container)).toBe('value'));
    await waitFor(() =>
      expect(container.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain('pos')
    );
    expect(container.querySelector('.reqore-checkbox')).toBeNull();
  });

  it('a template as its chip for a date or binary data', async () => {
    // they take expressions too: the template is still the Template tab's, not an expression
    for (const type of ['date', 'binary']) {
      const { container, unmount } = show({ type: type as never, initial: '$record:{pos}' });
      await waitFor(() => expect(activeTab(container)).toBe('template'));
      expect(container.querySelector('[data-testid="dpql-text"]')).toBeNull();
      unmount();
    }
  });

  it('a template as its chip where the option takes templates only', async () => {
    const { container } = show({
      type: 'date' as never,
      initial: '$record:{pos}',
      allowFunctions: false,
    });
    await waitFor(() => expect(activeTab(container)).toBe('template'));
  });

  it('text with templates on Value', async () => {
    const { container } = show({ type: 'string' as never, initial: 'SUP-$record:{pos}' });
    await waitFor(() => expect(activeTab(container)).toBe('value'));
    await waitFor(() =>
      expect(container.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain(
        'SUP-'
      )
    );
  });

  it('an expression on Expression', async () => {
    const { container } = show({
      type: 'int' as never,
      initial: {
        exp: '+',
        args: [
          { type: 'int', value: 1 },
          { type: 'int', value: 2 },
        ],
      },
      isFunction: true,
    });
    await waitFor(() => expect(activeTab(container)).toBe('expression'));
  });

  it('a whole number and a number are written on a numeric keyboard, text on any', async () => {
    for (const [type, mode] of [
      ['int', 'numeric'],
      ['number', 'decimal'],
      ['string', null],
    ] as const) {
      const { container, unmount } = show({
        type: type as never,
        initial: type === 'string' ? 'x' : 12,
      });
      const editor = await waitFor(() => {
        const el = container.querySelector(
          '.value-tab-text[data-slate-editor], .value-tab-text [data-slate-editor]'
        );
        expect(el, type).toBeTruthy();
        return el as HTMLElement;
      });
      expect(editor.getAttribute('inputmode'), type).toBe(mode);
      unmount();
    }
  });

  it('a yes / no in the input, as its chip: true is Yes, false is No', async () => {
    for (const [initial, word] of [
      [true, 'Yes'],
      [false, 'No'],
    ] as const) {
      const { container, unmount } = show({ type: 'bool' as never, initial });
      await waitFor(() => expect(activeTab(container)).toBe('value'));
      await waitFor(() =>
        expect(
          container.querySelector('.value-tab-text [data-slate-editor]')?.textContent
        ).toContain(word)
      );
      // no switch: the input is the field
      expect(container.querySelector('.reqore-checkbox')).toBeNull();
      unmount();
    }
  });
});

describe('one value, three views', () => {
  it('Value to Expression writes the value as expression text, and changes nothing yet', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = show({
      type: 'string' as never,
      initial: 'SUP-$record:{pos}',
      onChange,
    });
    await waitFor(() => expect(activeTab(container)).toBe('value'));
    await clickTab(container, 'expression');
    await waitFor(() =>
      expect((getByTestId('dpql-text') as HTMLTextAreaElement).value).toBe(
        'concat("SUP-", $record:{pos})'
      )
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Visual starts from the value as the server reads it alone: value(12), changing nothing', async () => {
    const onChange = vi.fn();
    const { container } = show({ type: 'int' as never, initial: 12, onChange });
    await clickTab(container, 'visual');
    await waitFor(() => expect(container.querySelector('.expression')).not.toBeNull());
    await waitFor(() =>
      expect(container.querySelector('.expression')?.textContent).toContain('Value')
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('an empty value opens the Expression tab empty', async () => {
    for (const initial of ['', undefined]) {
      const { container, getByTestId, unmount } = show({ type: 'number' as never, initial });
      await clickTab(container, 'expression');
      await waitFor(() => expect((getByTestId('dpql-text') as HTMLTextAreaElement).value).toBe(''));
      unmount();
    }
  });

  it('Expression to Value converts a lone value', async () => {
    const onChange = vi.fn();
    const { container } = show({
      type: 'int' as never,
      initial: { exp: 'value', args: [{ type: 'int', value: 15 }] },
      isFunction: true,
      onChange,
    });
    await waitFor(() => expect(activeTab(container)).toBe('expression'));
    await clickTab(container, 'value');
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('value', 15, 'int', false));
    await waitFor(() =>
      expect(container.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain(
        '15'
      )
    );
  });

  it('Expression to Value refuses another expression, says so, and offers to replace it', async () => {
    const onChange = vi.fn();
    const { container } = show({
      type: 'int' as never,
      initial: {
        exp: '+',
        args: [
          { type: 'int', value: 1 },
          { type: 'int', value: 2 },
        ],
      },
      isFunction: true,
      onChange,
    });
    await waitFor(() => expect(activeTab(container)).toBe('expression'));
    await clickTab(container, 'value');
    await waitFor(() => expect(container.querySelector('.value-tab-cannot-show')).not.toBeNull());
    // nothing lost: the expression is still what the field holds
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('.value-tab-replace') as HTMLElement);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('value', undefined, 'int', false));
  });

  it('a lone value written on the Expression tab is held as that value', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = show({ type: 'int' as never, initial: 12, onChange });
    await clickTab(container, 'expression');
    const text = await waitFor(() => getByTestId('dpql-text') as HTMLTextAreaElement);
    fireEvent.change(text, { target: { value: '15' } });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('value', 15, 'int', false));
    // and the text being written stays, once the field has rendered the value it now holds
    await act(async () => {});
    expect((getByTestId('dpql-text') as HTMLTextAreaElement).value).toBe('15');
  });

  /* Typed on the Expression tab and the Value tab opened straight away, before the text has been read: what was
     typed is read first, not lost (found clicking through the IDE). */
  it('what was typed on the Expression tab is kept when the Value tab is opened straight after', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = show({ type: 'int' as never, initial: 12, onChange });
    await clickTab(container, 'expression');
    const text = await waitFor(() => getByTestId('dpql-text') as HTMLTextAreaElement);
    fireEvent.change(text, { target: { value: '15' } });
    await clickTab(container, 'value');
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('value', 15, 'int', false));
    await waitFor(() => expect(activeTab(container)).toBe('value'));
  });

  it('an expression typed on the Expression tab is kept when the Value tab is opened straight after', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = show({ type: 'int' as never, initial: 12, onChange });
    await clickTab(container, 'expression');
    const text = await waitFor(() => getByTestId('dpql-text') as HTMLTextAreaElement);
    fireEvent.change(text, { target: { value: '1 + 2' } });
    await clickTab(container, 'value');
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        'value',
        {
          exp: '+',
          args: [
            { type: 'int', value: 1 },
            { type: 'int', value: 2 },
          ],
        },
        expect.anything(),
        true
      )
    );
    await waitFor(() => expect(container.querySelector('.value-tab-cannot-show')).not.toBeNull());
  });

  it('a lone template written on the Expression tab is kept as the expression template(...)', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = show({ type: 'int' as never, initial: 12, onChange });
    await clickTab(container, 'expression');
    const text = await waitFor(() => getByTestId('dpql-text') as HTMLTextAreaElement);
    fireEvent.change(text, { target: { value: '$record:{pos}' } });
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        'value',
        { exp: 'template', args: [{ type: 'auto', value: '$record:{pos}' }] },
        expect.anything(),
        true
      )
    );
    expect(onChange).not.toHaveBeenCalledWith('value', '$record:{pos}', expect.anything(), false);
  });

  it('a template on a yes / no is replaced by Yes picked from its list: the input holds either', async () => {
    const onChange = vi.fn();
    const { container } = show({ type: 'bool' as never, initial: '$record:{pos}', onChange });
    await waitFor(() => expect(activeTab(container)).toBe('value'));
    await openValueMenu(container);
    act(() => {
      fireEvent.click(listRow('Yes')!);
    });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('value', true, 'bool', false));
    await waitFor(() =>
      expect(container.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain('Yes')
    );
  });

  it('a value picked from the button is the value at once, shown where its kind is', async () => {
    const onChange = vi.fn();
    const { container } = show({ type: 'int' as never, initial: 12, onChange });
    await openValueMenu(container);
    const row = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('.template-picker [role="option"], .template-picker .template-picker-row')]
        .find((element) => element.textContent?.includes('pos'));
      expect(found).toBeTruthy();
      return found!;
    });
    act(() => {
      fireEvent.click(row);
    });
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith('value', expect.stringContaining('pos'), 'int', false)
    );
    await waitFor(() => expect(activeTab(container)).toBe('value'));
  });

  it('a lone template written as the expression of binary data is held; a plain value asked for replaces it', async () => {
    const onChange = vi.fn();
    const { container, getByTestId } = show({
      type: 'binary' as never,
      initial: undefined,
      onChange,
    });
    await clickTab(container, 'expression');
    const text = await waitFor(() => getByTestId('dpql-text') as HTMLTextAreaElement);
    fireEvent.change(text, { target: { value: '$record:{pos}' } });
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        'value',
        { exp: 'template', args: [{ type: 'auto', value: '$record:{pos}' }] },
        expect.anything(),
        true
      )
    );
    // its own control cannot show a template: "Type a plain value" empties it back to that control
    await clickTab(container, 'value');
    await waitFor(() => expect(activeTab(container)).toBe('value'));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('value', undefined, 'binary', false));
  });
});

describe('a template of another type than the field', () => {
  it('is a warning, not a block: it is converted when the value is used', async () => {
    const { container } = show({ type: 'int' as never, initial: '$record:{bezeichnung}' });
    await waitFor(() =>
      expect(container.querySelector('.value-tab-conversion')?.textContent).toContain(
        'Text is converted to a whole number'
      )
    );
  });

  it('names the types as a server with no sentence forms gives them, with no article built from them', async () => {
    fetchContextFor = () => {
      const context = emptyFetchContext();
      context.get = vi.fn(async () =>
        okResponse(defaultQorusTypes.map(({ sentence_form: _sentence, ...type }) => type) as never)
      );
      return context;
    };
    try {
      const { container } = show({ type: 'int' as never, initial: '$record:{bezeichnung}' });
      await waitFor(() =>
        expect(container.querySelector('.value-tab-conversion')?.textContent).toContain(
          'A value of type Text is converted to a value of type Whole number'
        )
      );
    } finally {
      fetchContextFor = () => emptyFetchContext();
    }
  });

  it('of the same kind, says nothing', async () => {
    const { container } = show({ type: 'number' as never, initial: '$record:{pos}' });
    await waitFor(() => expect(container.querySelector('.value-tab-text')).not.toBeNull());
    expect(container.querySelector('.value-tab-conversion')).toBeNull();
  });
});

describe('the Expression tab without a language server', () => {
  it('moves to the Visual tab', async () => {
    lsp.available = false;
    const { container } = show({
      type: 'int' as never,
      initial: {
        exp: '+',
        args: [
          { type: 'int', value: 1 },
          { type: 'int', value: 2 },
        ],
      },
      isFunction: true,
    });
    await waitFor(() => expect(activeTab(container)).toBe('visual'));
    expect(container.querySelector('[data-testid="dpql-text"]')).toBeNull();
  });
});

describe('what a form option writes in its one input', () => {
  /* Text, untyped values, whole numbers, numbers and a yes / no - templates as chips, choices offered from inside
     it, expressions detected; a date, binary data, a list and a hash keep an editor of their own. */
  it('is text, untyped values, whole numbers, numbers and a yes / no - not a date, a list or a hash', () => {
    expect(
      ['string', 'any', 'auto', 'int', 'softint', 'number', 'float', 'bool', 'softbool'].every((t) =>
        isWrittenAsText(t)
      )
    ).toBe(true);
    expect(['date', 'binary', 'hash', 'list'].some((t) => isWrittenAsText(t))).toBe(false);
  });
});

describe('a yes / no is one input that offers its Yes and No from inside it', () => {
  it("a yes / no lists Yes and No first, as words - no kind tag, no code font - before its values", async () => {
    const { container } = show({ type: 'bool' as never, initial: undefined });
    await waitFor(() => expect(valueButton(container)).not.toBeNull());
    await openValueMenu(container);
    await waitFor(() => expect(listRow('Yes')).not.toBeNull());
    // its choices, then the values from where the field is
    expect(listRows()).toEqual(['Yes', 'No', 'pos', 'bezeichnung']);
    for (const word of ['Yes', 'No']) {
      // its word and nothing else: no kind tag
      expect(listRow(word)!.textContent).not.toMatch(/Template|Field|Choice|Context/);
      expect(listRow(word)!.style.fontFamily).toBe('');
    }
    // the values after them carry no kind tag either, as in a list with no choices
    const pos = listRow('pos')!;
    expect(pos.textContent).not.toMatch(/Field|Template|Context/);
  });
});

describe('the server parse result', () => {
  it('reads a lone template and a lone value as themselves', () => {
    expect(
      loneTemplateOf({
        is_expression: true,
        value: {
          exp: 'template',
          args: [{ type: 'auto', value: '$local:x' }],
        },
      })
    ).toBe('$local:x');
    expect(
      loneValueOf({
        is_expression: true,
        value: { exp: 'value', args: [{ type: 'int', value: 15 }] },
      })
    ).toEqual({ value: 15 });
    expect(loneValueOf({ is_expression: true, value: { exp: '+', args: [] } })).toBeUndefined();
    expect(
      loneValueOf({
        is_expression: true,
        value: { exp: 'value', args: [{ type: 'int', value: '$record:{pos}' }] },
      })
    ).toBeUndefined();
  });

  it('writes a value as expression text', () => {
    // nothing is nothing to write: an empty value opens the Expression tab empty, not on concat()
    expect(expressionTextOfValue('')).toBe('');
    expect(expressionTextOfValue(undefined)).toBe('');
    expect(expressionTextOfValue(12)).toBe('12');
    expect(expressionTextOfValue(true)).toBe('true');
    expect(expressionTextOfValue('open')).toBe('"open"');
    expect(expressionTextOfValue('$record:{pos}')).toBe('$record:{pos}');
    expect(expressionTextOfValue('SUP-$record:{pos}-X')).toBe(
      'concat("SUP-", $record:{pos}, "-X")'
    );
  });
});
