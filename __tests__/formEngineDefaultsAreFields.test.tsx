/**
 * A field holding its default is a field of the form like any other: a row in the box its value puts it in, showing
 * its value, whether or not anyone touched it. Nothing about it is said on a line of its own under the form, and it
 * counts in the form's meter as the value it is. Story: `Form/Engine/Defaults`.
 */
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, waitFor } from '@testing-library/react';
import { FetchContext } from '../src/contexts/FetchContext';
import { FormEngine, IOptionsSchema } from '../src/components/form/engine/FormEngine';
import { emptyFetchContext } from './support/fetchContext';

const fetchContext = emptyFetchContext();

const schema = {
  name: { type: 'string', display_name: 'Name', required: true },
  lang: {
    type: 'string',
    display_name: 'Language',
    required: true,
    default_value: 'qore',
    allowed_values: [
      { value: 'qore', display_name: 'Qore' },
      { value: 'python', display_name: 'Python' },
    ],
  },
  timeout: { type: 'int', display_name: 'Timeout', default_value: 30 },
} as unknown as IOptionsSchema;

const renderForm = (
  value: Record<string, unknown>,
  readOnly = false,
  appearance?: 'calm' | 'classic'
) =>
  render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={fetchContext}>
        <FormEngine
          compact
          name='workflow'
          appearance={appearance}
          options={schema}
          value={value as never}
          readOnly={readOnly}
        />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );

const row = (name: string) => document.querySelector<HTMLElement>(`.readfirst-row[data-field="${name}"]`);

test('a default nobody set is a row of the form, showing its value', async () => {
  renderForm({ timeout: { type: 'int', value: 30 } });

  await waitFor(() => expect(row('lang')?.textContent).toContain('Qore'));
  expect(row('timeout')?.textContent).toContain('30');
  // nothing is said of them on a line of their own
  expect(document.querySelector('.form-default-notes, .form-default-note')).toBeNull();
});

test('a default counts as the value it is', async () => {
  // the classic look prints the count of a complete form
  renderForm({ name: { type: 'string', value: 'orders' }, timeout: { type: 'int', value: 30 } }, false, 'classic');

  await waitFor(() =>
    expect(document.querySelector('.options-readfirst-completion')?.textContent).toContain('3 of 3 set')
  );
});

test('a form that is only read shows a default as a row too', async () => {
  renderForm({ lang: { type: 'string', value: 'qore' } }, true);

  await waitFor(() => expect(row('lang')?.textContent).toContain('Qore'));
  expect(document.querySelector('.form-default-note')).toBeNull();
});
