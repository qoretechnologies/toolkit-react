// Copyright 2026 Qore Technologies, s.r.o.
// An open-type field (`any`, `auto`, `all`) never guesses a type from text.
//
// - A value stored before the edit keeps its stored type until the person changes it.
// - A new value typed into an open field is stored as text (`string`), preserving line breaks,
//   even when it looks like YAML (`[a, b]`, `0123`, `Key: value`, `# Title`, `[urgent] ...`).
// - The field shows how it is read and lets the person switch to a list, number or key/value hash
//   on purpose.
// - A list whose elements are open-typed (`element_type: 'any'`) keeps each element's concrete
//   type (such as `hash` for a chat message) when edited, instead of overwriting it with `any`.
import { useState } from 'react';
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import {
  AutoFormField,
  convertValueForTypeChange,
  getImmediateValueTypeLabel,
  getImmediateValueTypes,
  resolveAutoFieldTypes,
} from '../src/components/form/fields/auto/AutoFormField';
import {
  longestChoiceLabel,
  OPEN_TYPE_INLINE_BREAKPOINT_PX,
  OpenTypeFieldLayout,
} from '../src/components/form/fields/auto/OpenTypeFieldLayout';
import { FetchContext } from '../src/contexts/FetchContext';
import { isUntypedOptionType } from '../src/helpers/optionUiTypes';
import { validateField, validateFieldWithResult } from '../src/helpers/validations';
import { emptyFetchContext } from './support/fetchContext';

const OPEN_TYPES = ['any', 'auto', 'all'] as const;

/** Plain texts that look like YAML or numbers, yet must stay exact text in an open field. */
const TRICKY_TEXTS = [
  'yes',
  'A plain sentence.',
  '$data:{ev.multi}',
  'Sort this: $data:{ev.multi}',
  'First line\nSecond line\n\nFourth line',
  '- first $data:{ev.multi}',
  '[a, b]',
  '# Title',
  'keep this # not a comment',
  '0123',
  '[urgent] please review',
  '{name} is waiting',
  '"Hi" said the caller',
  '* bullet item',
  '@team please review',
];

const wrap = (node: React.ReactNode) => (
  <ReqoreUIProvider>
    <FetchContext.Provider value={emptyFetchContext()}>{node}</FetchContext.Provider>
  </ReqoreUIProvider>
);

describe('open-type vocabulary and validation never guess from text', () => {
  it('recognises any, auto and all as untyped option types', () => {
    for (const type of OPEN_TYPES) {
      expect(isUntypedOptionType(type)).toBe(true);
    }
  });

  it.each(OPEN_TYPES)('validates every plain text in a %s field without YAML parsing', (openType) => {
    for (const text of TRICKY_TEXTS) {
      const result = validateFieldWithResult(openType, text);
      expect(result.isValid, `${openType} should accept ${JSON.stringify(text)}`).toBe(true);
    }
  });

  it.each(OPEN_TYPES)(
    'resolves every stored text in a %s field as string without guessing list, int, hash or date',
    (openType) => {
      for (const text of TRICKY_TEXTS) {
        expect(
          resolveAutoFieldTypes(openType, undefined, text),
          `${openType} with ${JSON.stringify(text)}`
        ).toEqual({
          type: openType,
          internalType: 'string',
        });
      }
    }
  );

  it.each(OPEN_TYPES)(
    'keeps real non-string JS values on their own runtime type in a %s field',
    (openType) => {
      expect(resolveAutoFieldTypes(openType, undefined, 0)).toEqual({
        type: openType,
        internalType: 'int',
      });
      expect(resolveAutoFieldTypes(openType, undefined, false)).toEqual({
        type: openType,
        internalType: 'bool',
      });
      expect(resolveAutoFieldTypes(openType, undefined, 42)).toEqual({
        type: openType,
        internalType: 'int',
      });
      expect(resolveAutoFieldTypes(openType, undefined, ['a', 'b'])).toEqual({
        type: openType,
        internalType: 'list',
      });
      expect(resolveAutoFieldTypes(openType, undefined, { role: 'user', content: 'Hi' })).toEqual({
        type: openType,
        internalType: 'hash',
      });
    }
  );
});

describe('AutoFormField open-type editing', () => {
  it.each(OPEN_TYPES)(
    'shows how an empty %s field is read (Text) and stores new text as string with line breaks intact',
    async (openType) => {
      const onChange = vi.fn();
      const { container } = render(
        wrap(
          <AutoFormField
            name='content'
            defaultType={openType}
            value={undefined}
            debounceMs={0}
            onChange={onChange}
          />
        )
      );

      // The field shows how it is read right away (Text) via its existing type selector.
      await waitFor(() => {
        const pickerTrigger = container.querySelector('.auto-field-group [aria-haspopup]');
        expect(pickerTrigger).toBeTruthy();
        expect(pickerTrigger?.textContent).toContain('Text');
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      expect(textarea).toBeTruthy();
      // Enter is allowed (multiline editor, not flattened to one line).
      expect(fireEvent.keyDown(textarea, { key: 'Enter' })).toBe(true);

      // Typing a multiline YAML-like string preserves line breaks and stores it as string.
      const multiline = 'Sort this: $data:{ev.multi}\nLine 2\n[a, b]\n0123';
      fireEvent.change(textarea, { target: { value: multiline } });

      await waitFor(() => expect(onChange).toHaveBeenCalled());
      expect(onChange.mock.calls.at(-1)).toEqual(['content', multiline, 'string', false]);
    }
  );

  it('stores every tricky text as exact string in an open AutoFormField', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(
        <AutoFormField
          name='content'
          defaultType='all'
          value={undefined}
          debounceMs={0}
          onChange={onChange}
        />
      )
    );

    const textarea = (await waitFor(() => {
      const el = container.querySelector('textarea');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLTextAreaElement;

    for (const text of TRICKY_TEXTS) {
      fireEvent.change(textarea, { target: { value: text } });
      await waitFor(() =>
        expect(onChange).toHaveBeenLastCalledWith('content', text, 'string', false)
      );
    }
  });

  it('does not emit onChange when opening a value already stored as any or all', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(
        <AutoFormField
          name='content'
          defaultType='all'
          value='[a, b]'
          debounceMs={0}
          onChange={onChange}
        />
      )
    );

    const textarea = (await waitFor(() => {
      const el = container.querySelector('textarea');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLTextAreaElement;
    expect(textarea.value).toBe('[a, b]');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('emits the chosen concrete type when switching an open field to Whole number on purpose', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(
        <AutoFormField
          name='amount'
          defaultType='auto'
          defaultInternalType='int'
          value={undefined}
          onChange={onChange}
        />
      )
    );

    const input = (await waitFor(() => {
      const el = container.querySelector('input');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLInputElement;

    fireEvent.change(input, { target: { value: '42' } });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.calls.at(-1)?.slice(0, 3)).toEqual(['amount', 42, 'int']);
  });
});

describe('FormEngine open-type fields', () => {
  it('keeps a value stored as all untouched until edited, preserves line breaks, and saves edits as string', async () => {
    const onChange = vi.fn();
    const initial = {
      content: { type: 'all', value: 'Sort this: $data:{ev.multi}\nLine 2' },
    };
    const { container } = render(
      wrap(
        <FormEngine
          compact
          name='chat'
          options={{
            content: {
              type: 'all' as never,
              ui_type: 'all' as never,
              display_name: 'Content',
              required: true,
              preselected: true,
            },
          }}
          value={initial as never}
          onChange={onChange}
        />
      )
    );

    // Open the row for editing.
    const row = await waitFor(() => {
      const el = container.querySelector('[data-field="content"]');
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.click(row);

    const textarea = (await waitFor(() => {
      const el = container.querySelector('[data-field="content"] textarea');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLTextAreaElement;

    // Opening does not rewrite the stored `all` type or flatten the value.
    expect(textarea.value).toBe('Sort this: $data:{ev.multi}\nLine 2');
    expect(onChange).not.toHaveBeenCalled();

    // The open field shows how it is read (Text).
    const picker = container.querySelector('[data-field="content"] [aria-haspopup]');
    expect(picker?.textContent).toContain('Text');

    // Editing preserves line breaks and stores the value as `string`.
    fireEvent.change(textarea, {
      target: { value: 'Sort this: $data:{ev.multi}\nLine 2~' },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 3000 });
    const latest = onChange.mock.calls.at(-1)?.[1];
    expect(latest?.content).toMatchObject({
      type: 'string',
      value: 'Sort this: $data:{ev.multi}\nLine 2~',
    });
  });

  it('keeps multiline editing for a stored string in an open-type option', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(
        <FormEngine
          compact
          name='analyze'
          options={{
            data: {
              type: 'any' as never,
              ui_type: 'any' as never,
              display_name: 'Data',
              required: true,
              preselected: true,
            },
          }}
          value={{ data: { type: 'string', value: 'First line\nSecond line' } } as never}
          onChange={onChange}
        />
      )
    );

    const row = await waitFor(() => {
      const el = container.querySelector('[data-field="data"]');
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.click(row);

    const textarea = (await waitFor(() => {
      const el = container.querySelector('[data-field="data"] textarea');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLTextAreaElement;

    expect(fireEvent.keyDown(textarea, { key: 'Enter' })).toBe(true);
    fireEvent.change(textarea, { target: { value: 'First line\nSecond line~' } });

    await waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 3000 });
    expect(onChange.mock.calls.at(-1)?.[1]?.data).toMatchObject({
      type: 'string',
      value: 'First line\nSecond line~',
    });
  });

  it('preserves hash element type and multiline content when editing a chat message in an open list', async () => {
    const onChange = vi.fn();
    const initialMessages = [
      {
        type: 'hash',
        value: {
          role: { type: 'string', value: 'user' },
          content: { type: 'string', value: 'Sort this: $data:{ev.multi}\nLine 2' },
        },
      },
    ];

    const { container } = render(
      wrap(
        <AutoFormField
          name='messages'
          defaultType='list'
          element_type='any'
          value={initialMessages}
          debounceMs={0}
          onChange={onChange}
        />
      )
    );

    // The message row opens its hash entries; find the content row and edit it.
    const valueRows = await waitFor(() => {
      const rows = container.querySelectorAll('[data-field="value"]');
      expect(rows.length).toBeGreaterThanOrEqual(2);
      return rows;
    });

    // Click the second row's value (`content`) to expand its compact row.
    fireEvent.click(valueRows[1]);

    const contentEditor = (await waitFor(() => {
      const el = container.querySelector('[data-field="value"] textarea');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLTextAreaElement;

    expect(contentEditor.value).toBe('Sort this: $data:{ev.multi}\nLine 2');
    fireEvent.change(contentEditor, {
      target: { value: 'Sort this: $data:{ev.multi}\nLine 2~' },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 3000 });
    const [, emittedMessages, emittedType] = onChange.mock.calls.at(-1)!;
    expect(emittedType).toBe('list');
    expect(emittedMessages).toEqual([
      {
        type: 'hash',
        value: {
          role: { type: 'string', value: 'user' },
          content: { type: 'string', value: 'Sort this: $data:{ev.multi}\nLine 2~' },
        },
      },
    ]);
  });

  it('opens a non-string value stored under any in its runtime editor without rewriting it', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(
        <FormEngine
          compact
          name='stored-any-object'
          options={{
            payload: {
              type: 'any' as never,
              ui_type: 'any' as never,
              display_name: 'Payload',
              preselected: true,
            },
          }}
          value={{ payload: { type: 'any', value: { role: 'user', content: 'Hi' } } } as never}
          onChange={onChange}
        />
      )
    );

    const row = await waitFor(() => {
      const el = container.querySelector('[data-field="payload"]');
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.click(row);

    await waitFor(() => {
      const picker = container.querySelector('[data-field="payload"] .open-field-type-picker');
      expect(picker?.textContent).toContain('Key-value pairs (hash)');
    });
    expect(container.querySelector('[data-field="payload"] .reqraft-object-field')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('validates stored all values the same as any and auto', () => {
    expect(validateField('all', 'hello')).toBe(true);
    expect(validateField('all', '[urgent] check this')).toBe(true);
    expect(validateField('all', '# Heading')).toBe(true);
    expect(validateField('all', '')).toBe(false);
    expect(validateField('all', null)).toBe(true);
  });
});

describe('type-depends-on with list and hash stored as YAML text', () => {
  it('keeps a YAML-encoded hash when the sibling field declares hash', async () => {
    const onChange = vi.fn();
    const yamlHash = 'host: example.com\nport: 443\n';
    const { container } = render(
      wrap(
        <AutoFormField
          name='config_value'
          defaultType='auto'
          value={yamlHash}
          type-depends-on='value_type'
          requestFieldData={(fieldName) => (fieldName === 'value_type' ? 'hash' : undefined)}
          onChange={onChange}
        />
      )
    );

    await waitFor(() => expect(container.querySelector('.reqraft-object-field')).toBeTruthy());
    // Must keep the YAML hash value rather than wiping it to undefined.
    expect(onChange).toHaveBeenCalledWith('config_value', yamlHash, 'hash', false);
    expect(container.querySelectorAll('.array-auto-item')).toHaveLength(2);
  });

  it('keeps a YAML-encoded list when the sibling field declares list', async () => {
    const onChange = vi.fn();
    const yamlList = '- alpha\n- beta\n- gamma\n';
    const { container } = render(
      wrap(
        <AutoFormField
          name='config_value'
          defaultType='auto'
          value={yamlList}
          type-depends-on='value_type'
          requestFieldData={(fieldName) => (fieldName === 'value_type' ? 'list' : undefined)}
          onChange={onChange}
        />
      )
    );

    await waitFor(() => expect(container.querySelector('.reqraft-object-field')).toBeTruthy());
    expect(onChange).toHaveBeenCalledWith('config_value', yamlList, 'list', false);
    expect(container.querySelectorAll('.array-auto-item')).toHaveLength(3);
  });

  it('clears incompatible plain text when the sibling field explicitly switches to hash or list', async () => {
    const onChange = vi.fn();
    render(
      wrap(
        <AutoFormField
          name='config_value'
          defaultType='string'
          value='plain words only'
          type-depends-on='value_type'
          requestFieldData={(fieldName) => (fieldName === 'value_type' ? 'hash' : undefined)}
          onChange={onChange}
        />
      )
    );

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('config_value', undefined, 'hash', false));
  });

  it('never guesses list or hash when the sibling field declares an open type (any/auto/all)', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(
        <AutoFormField
          name='config_value'
          defaultType='string'
          value='[a, b]'
          type-depends-on='value_type'
          requestFieldData={(fieldName) => (fieldName === 'value_type' ? 'all' : undefined)}
          onChange={onChange}
        />
      )
    );

    const textarea = (await waitFor(() => {
      const el = container.querySelector('textarea');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLTextAreaElement;
    expect(textarea.value).toBe('[a, b]');
    expect(container.querySelector('.reqraft-object-field')).toBeNull();
  });
});

describe('open-type selector presentation and deduplication', () => {
  it('lists the 9 immediate value types with the common ones first', () => {
    expect(getImmediateValueTypes().map((t) => [t.name, t.display_name])).toEqual([
      ['string', 'Text'],
      ['int', 'Whole number'],
      ['float', 'Number'],
      ['bool', 'True or false'],
      ['date', 'Date'],
      ['list', 'List'],
      ['hash', 'Key-value pairs (hash)'],
      ['rgbcolor', 'Color'],
      ['binary', 'Binary data'],
    ]);
  });

  it('resolves readable names for number, richtext, hash, rgbcolor and binary without raw codes', () => {
    expect(getImmediateValueTypeLabel('number')).toBe('Number');
    expect(getImmediateValueTypeLabel('richtext')).toBe('Rich text');
    expect(getImmediateValueTypeLabel('hash')).toBe('Key-value pairs (hash)');
    expect(getImmediateValueTypeLabel('rgbcolor')).toBe('Color');
    expect(getImmediateValueTypeLabel('binary')).toBe('Binary data');
    expect(getImmediateValueTypeLabel('string')).toBe('Text');
  });

  it('shows readable labels, a tight 5px gap and no duplicate row menu on FormEngine open-type fields', async () => {
    const { container } = render(
      wrap(
        <FormEngine
          name='open-type-selector-test'
          options={{
            num_field: {
              type: 'any',
              display_name: 'Numeric value',
              required: true,
            },
            rich_field: {
              type: 'any',
              display_name: 'Formatted note',
              required: true,
            },
          }}
          value={{
            num_field: { type: 'number', value: 42 },
            rich_field: { type: 'richtext', value: 'Hello' },
          }}
          onChange={vi.fn()}
        />
      )
    );

    await waitFor(() => {
      expect(container.querySelectorAll('.open-field-type-picker')).toHaveLength(2);
    });

    const pickers = Array.from(container.querySelectorAll('.open-field-type-picker'));
    expect(pickers[0].textContent).toContain('Number');
    expect(pickers[0].textContent).not.toContain('number');
    expect(pickers[1].textContent).toContain('Rich text');
    expect(pickers[1].textContent).not.toContain('richtext');

    // Every open-type field shares the tight 5px wrapper and omits the duplicate ⋮ menu
    const wrappers = Array.from(container.querySelectorAll('.open-field-with-type-picker'));
    expect(wrappers).toHaveLength(2);
    for (const wrapper of wrappers) {
      expect((wrapper as HTMLElement).style.gap).toBe('5px');
    }
    expect(container.querySelector('.template-more')).toBeNull();
  });

  it('keeps a 5px gap between the standalone AutoFormField selector and its input', async () => {
    const { container } = render(
      wrap(
        <AutoFormField
          name='payload'
          defaultType='any'
          defaultInternalType='string'
          value='hello'
          onChange={vi.fn()}
        />
      )
    );

    await waitFor(() => {
      expect(container.querySelector('.open-field-type-picker')).toBeTruthy();
    });
    const group = container.querySelector('.auto-field-group') as HTMLElement;
    expect(group).toBeTruthy();
    expect(group.style.gap).toBe('5px');
  });

  it('shows Text (never the host editor name) for an anyLikeUiTypes field with no chosen type, and shows a chosen type', async () => {
    const HOST_OPEN_EDITOR = 'custom-open-editor';
    const HostEditor = ({ value }: { value?: unknown }) => (
      <input data-testid='host-open-editor' value={String(value ?? '')} readOnly />
    );

    const { container } = render(
      wrap(
        <FormEngine
          name='any-like-ui-types-test'
          anyLikeUiTypes={[HOST_OPEN_EDITOR]}
          componentOverrides={{ [HOST_OPEN_EDITOR]: HostEditor }}
          options={{
            empty_host_field: {
              type: 'auto',
              ui_type: HOST_OPEN_EDITOR as never,
              display_name: 'Empty host open field',
              required: true,
            },
            untyped_host_field: {
              type: 'auto',
              ui_type: HOST_OPEN_EDITOR as never,
              display_name: 'Untyped host open field',
              required: true,
            },
            host_named_stored_field: {
              type: 'auto',
              ui_type: HOST_OPEN_EDITOR as never,
              display_name: 'Host-named stored field',
              required: true,
            },
            chosen_int_field: {
              type: 'auto',
              ui_type: HOST_OPEN_EDITOR as never,
              display_name: 'Chosen number field',
              required: true,
            },
          }}
          value={{
            untyped_host_field: { type: 'auto', value: 'hello' },
            host_named_stored_field: { type: HOST_OPEN_EDITOR as never, value: 'world' },
            chosen_int_field: { type: 'int', value: 42 },
          }}
          onChange={vi.fn()}
        />
      )
    );

    await waitFor(() => {
      expect(container.querySelectorAll('.open-field-type-picker')).toHaveLength(4);
    });

    const pickers = Array.from(container.querySelectorAll('.open-field-type-picker'));
    const pickerFor = (displayName: string) => {
      const match = pickers.find((picker) =>
        picker
          .closest('.reqore-panel, .options-readfirst-row')
          ?.textContent?.toLowerCase()
          .includes(displayName.toLowerCase())
      );
      expect(match, `expected picker for "${displayName}"`).toBeTruthy();
      return match!;
    };

    // Unset, auto-typed, and host-editor-typed rows all read "Text" — never the host editor name.
    for (const label of [
      'Empty host open field',
      'Untyped host open field',
      'Host-named stored field',
    ]) {
      const picker = pickerFor(label);
      expect(picker.textContent).toContain('Text');
      expect(picker.textContent).not.toContain(HOST_OPEN_EDITOR);
    }
    // A row with a chosen concrete type displays that concrete type.
    const chosenPicker = pickerFor('Chosen number field');
    expect(chosenPicker.textContent).toContain('Whole number');
    expect(chosenPicker.textContent).not.toContain(HOST_OPEN_EDITOR);
  });

  it('hides the inline type selector when a host declares its editor in selfTypedUiTypes', async () => {
    const SELF_TYPED_EDITOR = 'self-typed-host-editor';
    const SelfTypedEditor = () => <div data-testid='self-typed-editor'>Own type selector</div>;

    const { container } = render(
      wrap(
        <FormEngine
          name='self-typed-ui-types-test'
          anyLikeUiTypes={[SELF_TYPED_EDITOR]}
          selfTypedUiTypes={[SELF_TYPED_EDITOR]}
          componentOverrides={{ [SELF_TYPED_EDITOR]: SelfTypedEditor }}
          options={{
            own_typed_field: {
              type: 'auto',
              ui_type: SELF_TYPED_EDITOR as never,
              display_name: 'Host self-typed field',
              required: true,
            },
          }}
          value={{}}
          onChange={vi.fn()}
        />
      )
    );

    await waitFor(() => {
      expect(container.querySelector('[data-testid="self-typed-editor"]')).toBeTruthy();
    });

    expect(container.querySelector('.open-field-type-picker')).toBeNull();
    expect(container.querySelector('.template-more')).toBeNull();
  });

  it.each([false, true])(
    'updates the selector label after choosing Whole number and choosing Text back on an anyLikeUiTypes field (compact=%s)',
    async (compact) => {
      const HOST_OPEN_EDITOR = 'custom-open-editor';
      const HostEditor = ({ value }: { value?: unknown }) => (
        <input data-testid='host-open-editor' value={String(value ?? '')} readOnly />
      );
      const changes: Record<string, { type?: string; value?: unknown }>[] = [];

      const StatefulHostForm = () => {
        const [val, setVal] = useState<Record<string, { type?: string; value?: unknown }>>({});
        return (
          <FormEngine
            compact={compact}
            expandRequiredFields={compact}
            name='any-like-choice-test'
            anyLikeUiTypes={[HOST_OPEN_EDITOR]}
            componentOverrides={{ [HOST_OPEN_EDITOR]: HostEditor }}
            options={{
              expected: {
                type: 'auto',
                ui_type: HOST_OPEN_EDITOR as never,
                display_name: 'Expected Value',
                required: true,
              },
            }}
            value={val as never}
            onChange={(_name, next) => {
              const nextMap = (next ?? {}) as Record<string, { type?: string; value?: unknown }>;
              changes.push(nextMap);
              setVal(nextMap);
            }}
          />
        );
      };

      const { container } = render(wrap(<StatefulHostForm />));

      const picker = (await waitFor(() => {
        const el = container.querySelector('.open-field-type-picker');
        expect(el).toBeTruthy();
        return el!;
      })) as HTMLElement;

      // Starts on "Text", never showing the host ui_type name.
      expect(picker.textContent).toContain('Text');
      expect(picker.textContent).not.toContain(HOST_OPEN_EDITOR);

      const findDropdownOption = (label: string) =>
        waitFor(() => {
          const matches = screen
            .queryAllByText(label)
            .filter((el) => !el.closest('.open-field-type-picker'));
          expect(matches.length, `dropdown option "${label}"`).toBeGreaterThan(0);
          return matches[0];
        });

      // Choose "Whole number": form records { type: 'int' } and selector shows "Whole number".
      fireEvent.click(picker);
      fireEvent.click(await findDropdownOption('Whole number'));

      await waitFor(() => {
        expect(changes.at(-1)?.expected?.type).toBe('int');
        const currentPicker = container.querySelector('.open-field-type-picker')!;
        expect(currentPicker.textContent).toContain('Whole number');
        expect(currentPicker.textContent).not.toContain(HOST_OPEN_EDITOR);
      });

      // Choose "Text" back: form records { type: 'string' } and selector returns to "Text".
      fireEvent.click(container.querySelector('.open-field-type-picker')!);
      fireEvent.click(await findDropdownOption('Text'));

      await waitFor(() => {
        expect(changes.at(-1)?.expected?.type).toBe('string');
        const currentPicker = container.querySelector('.open-field-type-picker')!;
        expect(currentPicker.textContent).toContain('Text');
        expect(currentPicker.textContent).not.toContain(HOST_OPEN_EDITOR);
      });
    }
  );
});

describe('keeping the value across type changes when it fits without loss', () => {
  it('converts between text and whole number (int) both ways, and clears values that do not fit', () => {
    expect(convertValueForTypeChange('42', 'int', 'string')).toBe(42);
    expect(convertValueForTypeChange('-7', 'int', 'string')).toBe(-7);
    expect(convertValueForTypeChange('0', 'int', 'string')).toBe(0);
    expect(convertValueForTypeChange(42, 'string', 'int')).toBe('42');
    expect(convertValueForTypeChange(-7, 'string', 'int')).toBe('-7');
    expect(convertValueForTypeChange(0, 'string', 'int')).toBe('0');

    // Does not fit without loss -> cleared
    expect(convertValueForTypeChange('4.2', 'int', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('42px', 'int', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('hello', 'int', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('9007199254740993', 'int', 'string')).toBeUndefined();
    expect(convertValueForTypeChange(4.2, 'int', 'float')).toBeUndefined();
    expect(convertValueForTypeChange(true, 'int', 'bool')).toBeUndefined();
  });

  it('converts between text and decimal (float) both ways, and between int and float when lossless', () => {
    expect(convertValueForTypeChange('4.2', 'float', 'string')).toBe(4.2);
    expect(convertValueForTypeChange('42', 'float', 'string')).toBe(42);
    expect(convertValueForTypeChange('-0.5', 'float', 'string')).toBe(-0.5);
    expect(convertValueForTypeChange(4.2, 'string', 'float')).toBe('4.2');
    expect(convertValueForTypeChange(42, 'float', 'int')).toBe(42);
    expect(convertValueForTypeChange(42, 'int', 'float')).toBe(42);

    // Does not fit without loss -> cleared
    expect(convertValueForTypeChange('4.2abc', 'float', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('hello', 'float', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('', 'float', 'string')).toBeUndefined();
    expect(convertValueForTypeChange(false, 'float', 'bool')).toBeUndefined();
  });

  it('converts between text "true"/"false" and yes/no (bool) both ways, and clears non-boolean text', () => {
    expect(convertValueForTypeChange('true', 'bool', 'string')).toBe(true);
    expect(convertValueForTypeChange('false', 'bool', 'string')).toBe(false);
    expect(convertValueForTypeChange(' TRUE ', 'bool', 'string')).toBe(true);
    expect(convertValueForTypeChange(true, 'string', 'bool')).toBe('true');
    expect(convertValueForTypeChange(false, 'string', 'bool')).toBe('false');

    // Does not fit without loss -> cleared
    expect(convertValueForTypeChange('yes', 'bool', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('1', 'bool', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('hello', 'bool', 'string')).toBeUndefined();
    expect(convertValueForTypeChange(1, 'bool', 'int')).toBeUndefined();
  });

  it('converts between ISO date text and date both ways, and clears non-ISO or invalid dates', () => {
    expect(convertValueForTypeChange('2026-12-29', 'date', 'string')).toBe('2026-12-29');
    expect(convertValueForTypeChange('2026-12-29T10:30:00Z', 'date', 'string')).toBe(
      '2026-12-29T10:30:00Z'
    );
    expect(convertValueForTypeChange('2026-12-29T10:30:00+01:00', 'date', 'string')).toBe(
      '2026-12-29T10:30:00+01:00'
    );
    expect(convertValueForTypeChange('2026-12-29T10:30:00Z', 'string', 'date')).toBe(
      '2026-12-29T10:30:00Z'
    );
    const instant = new Date('2026-12-29T10:30:00.000Z');
    expect(convertValueForTypeChange(instant, 'date', 'any')).toBe('2026-12-29T10:30:00.000Z');
    expect(convertValueForTypeChange(instant, 'string', 'date')).toBe('2026-12-29T10:30:00.000Z');

    // Non-ISO or impossible dates -> cleared
    expect(convertValueForTypeChange('42', 'date', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('hello', 'date', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('12/29/2026', 'date', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('2026-02-30', 'date', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('2026-13-01', 'date', 'string')).toBeUndefined();
  });

  it('clears composite values when switching to text, and clears text when switching to composite or binary types', () => {
    expect(convertValueForTypeChange({ a: 1 }, 'string', 'hash')).toBeUndefined();
    expect(convertValueForTypeChange(['a', 'b'], 'string', 'list')).toBeUndefined();
    expect(convertValueForTypeChange({ r: 10, g: 20, b: 30 }, 'string', 'rgbcolor')).toBeUndefined();

    expect(convertValueForTypeChange('hello', 'list', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('hello', 'hash', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('hello', 'rgbcolor', 'string')).toBeUndefined();
    expect(convertValueForTypeChange('hello', 'binary', 'string')).toBeUndefined();
    expect(convertValueForTypeChange({ r: 10, g: 20, b: 30 }, 'hash', 'rgbcolor')).toBeUndefined();
  });

  it('keeps "42" when switching an open FormEngine field to Whole number and back to Text, and clears "hello"', async () => {
    const changes: Record<string, { type?: string; value?: unknown }>[] = [];

    const StatefulOpenForm = () => {
      const [val, setVal] = useState<Record<string, { type?: string; value?: unknown }>>({
        amount: { type: 'string', value: '42' },
        note: { type: 'string', value: 'hello' },
      });
      return (
        <FormEngine
          name='preserve-value-type-change-test'
          options={{
            amount: { type: 'any', display_name: 'Amount', required: true },
            note: { type: 'any', display_name: 'Note', required: true },
          }}
          value={val as never}
          onChange={(_name, next) => {
            const nextMap = (next ?? {}) as Record<string, { type?: string; value?: unknown }>;
            changes.push(nextMap);
            setVal(nextMap);
          }}
        />
      );
    };

    const { container } = render(wrap(<StatefulOpenForm />));

    const pickerFor = (displayName: string) =>
      waitFor(() => {
        const pickers = Array.from(container.querySelectorAll<HTMLElement>('.open-field-type-picker'));
        const found = pickers.find((picker) =>
          picker
            .closest('.reqore-panel')
            ?.textContent?.toLowerCase()
            .includes(displayName.toLowerCase())
        );
        expect(found).toBeTruthy();
        return found!;
      });

    const pickOption = async (label: string) => {
      const option = await waitFor(() => {
        const matches = screen
          .queryAllByText(label)
          .filter((el) => !el.closest('.open-field-type-picker'));
        expect(matches.length).toBeGreaterThan(0);
        return matches[0];
      });
      fireEvent.click(option);
    };

    // "42" -> Whole number keeps 42 as int
    fireEvent.click(await pickerFor('Amount'));
    await pickOption('Whole number');
    await waitFor(() => {
      expect(changes.at(-1)?.amount).toEqual({ type: 'int', value: 42 });
    });

    // 42 -> Text keeps "42" as string
    fireEvent.click(await pickerFor('Amount'));
    await pickOption('Text');
    await waitFor(() => {
      expect(changes.at(-1)?.amount).toEqual({ type: 'string', value: '42' });
    });

    // "hello" -> Whole number clears incompatible text
    fireEvent.click(await pickerFor('Note'));
    await pickOption('Whole number');
    await waitFor(() => {
      expect(changes.at(-1)?.note).toEqual({ type: 'int', value: undefined });
    });
  });

  it('keeps "4.2" when switching a standalone AutoFormField to Number and back to Text', async () => {
    const reports: [string, unknown, string | undefined][] = [];

    const StatefulAuto = () => {
      const [val, setVal] = useState<unknown>('4.2');
      const [internalType, setInternalType] = useState<string>('string');
      return (
        <AutoFormField
          name='ratio'
          defaultType='any'
          defaultInternalType={internalType}
          value={val}
          onChange={(n, v, t) => {
            reports.push([n, v, t]);
            setVal(v);
            if (t) setInternalType(t);
          }}
        />
      );
    };

    const { container } = render(wrap(<StatefulAuto />));

    const getPicker = () =>
      waitFor(() => {
        const el = container.querySelector<HTMLElement>('.open-field-type-picker');
        expect(el).toBeTruthy();
        return el!;
      });

    const pickOption = async (label: string) => {
      const option = await waitFor(() => {
        const matches = screen
          .queryAllByText(label)
          .filter((el) => !el.closest('.open-field-type-picker'));
        expect(matches.length).toBeGreaterThan(0);
        return matches[0];
      });
      fireEvent.click(option);
    };

    // "4.2" -> Number keeps 4.2 as float
    fireEvent.click(await getPicker());
    await pickOption('Number');
    await waitFor(() => {
      expect(reports.at(-1)).toEqual(['ratio', 4.2, 'float']);
    });

    // 4.2 -> Text keeps "4.2" as string
    fireEvent.click(await getPicker());
    await pickOption('Text');
    await waitFor(() => {
      expect(reports.at(-1)).toEqual(['ratio', '4.2', 'string']);
    });
  });

  it('sizes the open-type selector to the longest choice and switches inline/stacked at 480px', () => {
    expect(OPEN_TYPE_INLINE_BREAKPOINT_PX).toBe(480);
    expect(longestChoiceLabel(getImmediateValueTypes())).toBe('Key-value pairs (hash)');

    let observerCallback: ResizeObserverCallback | undefined;
    const originalRO = globalThis.ResizeObserver;
    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        observerCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    try {
      const { container } = render(
        wrap(
          <OpenTypeFieldLayout
            showPicker
            items={getImmediateValueTypes()}
            value='string'
            valueLabel='Text'
            onChange={vi.fn()}
          >
            <input />
          </OpenTypeFieldLayout>
        )
      );

      const wrapper = container.querySelector('.open-field-with-type-picker') as HTMLElement;
      expect(wrapper).toBeTruthy();

      // At 470px (< 480px): stacked vertically
      act(() => {
        observerCallback?.(
          [{ contentRect: { width: 470 } } as unknown as ResizeObserverEntry],
          {} as ResizeObserver
        );
      });
      expect(wrapper.getAttribute('data-open-layout')).toBe('stacked');

      // At 480px (>= 480px): side-by-side inline with sizer set to longest choice
      act(() => {
        observerCallback?.(
          [{ contentRect: { width: 480 } } as unknown as ResizeObserverEntry],
          {} as ResizeObserver
        );
      });
      expect(wrapper.getAttribute('data-open-layout')).toBe('inline');
      expect(
        container.querySelector('.open-field-picker-slot')?.getAttribute('data-sizer')
      ).toBe('Key-value pairs (hash)');

      // At 490px (>= 480px): stays inline
      act(() => {
        observerCallback?.(
          [{ contentRect: { width: 490 } } as unknown as ResizeObserverEntry],
          {} as ResizeObserver
        );
      });
      expect(wrapper.getAttribute('data-open-layout')).toBe('inline');
    } finally {
      globalThis.ResizeObserver = originalRO;
    }
  });
});
