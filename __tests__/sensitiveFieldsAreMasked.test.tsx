// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FormField } from '../src/components/form/fields/Field';
import { AutoFormField } from '../src/components/form/fields/auto/AutoFormField';
import { DEFAULT_FIELD_LABELS } from '../src/components/form/fields/labels';
import { LongStringFormField } from '../src/components/form/fields/long-string/LongString';
import { RichTextFormField } from '../src/components/form/fields/rich-text/RichText';
import { StringFormField } from '../src/components/form/fields/string/String';
import { FetchContext } from '../src/contexts/FetchContext';
import { OPTION_UI_TYPES } from '../src/helpers/optionUiTypes';
import { isSingleLineStringType } from '../src/helpers/singleLineString';
import { emptyFetchContext } from './support/fetchContext';

/**
 * A secret is masked wherever it is typed.
 *
 * A field the schema marks `sensitive` (a connection's API key or secret, a password) is typed into a password box
 * with Show the value / Hide the value, on every path a form draws it by: the compact row's editor, the full form,
 * a form that offers templates, a value held as a template, the classic field and each one-line text type. Only
 * the plain string field masked one; a new connection's form draws its text through the long-string and rich-text
 * editors, so an API secret was typed in clear on a shared screen. A secret that spans lines (a key file) stays a
 * text area: a password box would drop its line breaks.
 */

const fetchContext = emptyFetchContext();

const wrap = (node: ReactNode) => (
  <ReqoreUIProvider>
    <FetchContext.Provider value={fetchContext}>{node}</FetchContext.Provider>
  </ReqoreUIProvider>
);

const TEMPLATES = {
  items: [
    {
      label: 'Configuration',
      items: [{ label: 'shipstation_secret', value: '$config:shipstation_secret', badge: 'string' }],
    },
  ],
};

const SECRET_SCHEMA = {
  api_secret: {
    type: 'string',
    display_name: 'API Secret',
    short_desc: 'The secret of your API key',
    sensitive: true,
    required: true,
  },
} as never;

const { showSecret, hideSecret } = DEFAULT_FIELD_LABELS;

/**
 * Where a form draws a field: its compact row (`data-field`), or in the full form the panel titled with its name. A
 * full form draws other boxes too (its search), so the field's own box is looked for inside its panel.
 */
type TWhere = string | ((container: HTMLElement) => HTMLElement | null | undefined);

const fullFormField = (name: string) => (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.reqore-panel')]
    .reverse()
    .find((panel) => panel.querySelector('.reqore-panel-title')?.textContent?.includes(name));

const rootOf = (container: HTMLElement, where: TWhere = '') =>
  typeof where === 'function' ? where(container)
  : where ? container.querySelector<HTMLElement>(where)
  : container;

/** The one box the secret is typed into, wherever the form put it. */
const box = (container: HTMLElement, where: TWhere = '') =>
  rootOf(container, where)?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    'input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]'
  );

const expectMasked = async (container: HTMLElement, where: TWhere = '') => {
  await waitFor(() => expect(box(container, where)).toBeTruthy());
  const input = box(container, where) as HTMLInputElement;
  expect(input.tagName).toBe('INPUT');
  expect(input.type).toBe('password');
  const toggle = rootOf(container, where)?.querySelector<HTMLButtonElement>('.reqore-input-password-toggle');
  expect(toggle?.getAttribute('aria-label')).toBe(showSecret);
  return { input, toggle: toggle as HTMLButtonElement };
};

const expectRevealedAndHiddenAgain = async ({
  input,
  toggle,
}: {
  input: HTMLInputElement;
  toggle: HTMLButtonElement;
}) => {
  fireEvent.click(toggle);
  await waitFor(() => expect(input.type).toBe('text'));
  expect(toggle.getAttribute('aria-label')).toBe(hideSecret);
  fireEvent.click(toggle);
  await waitFor(() => expect(input.type).toBe('password'));
};

describe('a sensitive field in a form', () => {
  it.each([
    ['a compact row', { compact: true }],
    ['a compact row of a form that offers templates', { compact: true, stringTemplates: TEMPLATES }],
    ['the full form', { compact: false }],
    ['the full form, offering templates', { compact: false, stringTemplates: TEMPLATES }],
  ])('is typed into a masked box with Show and Hide in %s', async (_where, props) => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(
        <FormEngine
          name='connection'
          value={{} as never}
          options={SECRET_SCHEMA}
          initialExpandedOptions={['api_secret']}
          onChange={onChange}
          {...(props as Record<string, unknown>)}
        />
      )
    );
    const scope = '[data-field="api_secret"]';
    const shown = await expectMasked(container, props.compact ? scope : fullFormField('API Secret'));
    fireEvent.change(shown.input, { target: { value: 's3cret-typed' } });
    await waitFor(() =>
      expect(JSON.stringify(onChange.mock.calls)).toContain('s3cret-typed')
    );
    await expectRevealedAndHiddenAgain(shown);
  });

  it('is masked while it holds a template', async () => {
    const { container } = render(
      wrap(
        <FormEngine
          compact
          name='connection'
          value={{ api_secret: '$config:shipstation_secret' } as never}
          options={SECRET_SCHEMA}
          stringTemplates={TEMPLATES as never}
          initialExpandedOptions={['api_secret']}
          onChange={vi.fn()}
        />
      )
    );
    const { input } = await expectMasked(container, '[data-field="api_secret"]');
    expect(input.value).toBe('$config:shipstation_secret');
  });
});

describe('a sensitive value in each editor', () => {
  // every one-line text type the option vocabulary knows: a new one is masked without a change here
  const ONE_LINE_TYPES = OPTION_UI_TYPES.filter((type) => isSingleLineStringType(type));

  it.each(ONE_LINE_TYPES)('the auto field masks a sensitive %s', async (type) => {
    const { container } = render(
      wrap(
        <AutoFormField
          name='value'
          type={type as never}
          defaultType={type as never}
          sensitive
          value='hunter2'
          onChange={vi.fn()}
        />
      )
    );
    const shown = await expectMasked(container);
    expect(shown.input.value).toBe('hunter2');
  });

  it.each(ONE_LINE_TYPES)('the auto field masks a sensitive %s that takes templates', async (type) => {
    const { container } = render(
      wrap(
        <AutoFormField
          name='value'
          type={type as never}
          defaultType={type as never}
          sensitive
          templates={TEMPLATES as never}
          value='hunter2'
          onChange={vi.fn()}
        />
      )
    );
    await expectMasked(container);
  });

  it('the classic field masks a sensitive string', async () => {
    const { container } = render(
      wrap(<FormField type='string' name='value' value='hunter2' {...({ sensitive: true } as object)} onChange={vi.fn()} />)
    );
    await expectRevealedAndHiddenAgain(await expectMasked(container));
  });

  it('the string, long-string and rich-text editors each mask a one-line secret', async () => {
    for (const editor of [
      <StringFormField key='string' sensitive value='hunter2' onChange={vi.fn()} />,
      <LongStringFormField key='long' type='string' sensitive value='hunter2' onChange={vi.fn()} />,
      <RichTextFormField
        key='rich'
        valueFormat='text'
        singleLine
        sensitive
        value='hunter2'
        onChange={vi.fn()}
      />,
    ]) {
      const { container, unmount } = render(wrap(editor));
      const shown = await expectMasked(container);
      expect(shown.input.value).toBe('hunter2');
      await expectRevealedAndHiddenAgain(shown);
      unmount();
    }
  });

  it('passes what is typed into the masked long-string box on', async () => {
    const onChange = vi.fn();
    const { container } = render(
      wrap(<LongStringFormField type='string' sensitive debounceMs={0} value='' onChange={onChange} />)
    );
    const { input } = await expectMasked(container);
    fireEvent.change(input, { target: { value: 'typed' } });
    expect(onChange).toHaveBeenLastCalledWith('typed');
  });

  it('keeps a secret that spans lines in a text area, which keeps its line breaks', () => {
    const { container } = render(
      wrap(
        <LongStringFormField type='long-string' sensitive value={'line 1\nline 2'} onChange={vi.fn()} />
      )
    );
    expect(container.querySelector('textarea')?.value).toBe('line 1\nline 2');
  });

  it('leaves a field that is not sensitive in clear', () => {
    const { container } = render(
      wrap(<LongStringFormField type='string' value='visible' onChange={vi.fn()} />)
    );
    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(container.querySelector('.reqore-input-password-toggle')).toBeNull();
  });
});
