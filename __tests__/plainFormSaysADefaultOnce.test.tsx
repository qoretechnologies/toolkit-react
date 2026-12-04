// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';
/*
 * A calm form drawn plainly (`compactPlainUpTo`) says a field still at its default once: on the line under the
 * form ("Boolean option · Change", `DefaultsNote`), not also as a row. It drew both.
 */
describe('a plain calm form', () => {
  it('a defaulted boolean is the default line, not a row', async () => {
    const { container } = render(
      <ReqoreUIProvider><FetchContext.Provider value={emptyFetchContext()}>
        <FormEngine compact appearance='calm' compactPlainUpTo={4} name='opts' onChange={vi.fn()} formatValue={() => undefined}
          options={{
            basicOption: { type: 'string', ui_type: 'richtext', display_name: 'Basic option', preselected: true },
            optionWithValue: { type: 'string', ui_type: 'richtext', display_name: 'Option with value', supports_templates: true },
            booleanOption: { type: 'bool', ui_type: 'bool', display_name: 'Boolean option', default_value: { type: 'bool', value: true }, required: true, supports_templates: true },
          } as never}
          value={{ optionWithValue: { type: 'string', value: '123' } } as never} />
      </FetchContext.Provider></ReqoreUIProvider>
    );
    await waitFor(() => expect(container.textContent).toContain('123'));
    const rows = [...container.querySelectorAll('[data-field]')].map((e) => e.getAttribute('data-field'));
    const defaults = [...container.querySelectorAll('[data-field-default]')].map((e) => e.getAttribute('data-field-default'));
    await waitFor(() =>
      expect({
        rows: [...container.querySelectorAll('[data-field]')].map((e) => e.getAttribute('data-field')),
        defaults: [...container.querySelectorAll('[data-field-default]')].map((e) => e.getAttribute('data-field-default')),
      }).toEqual({ rows: ['basicOption', 'optionWithValue'], defaults: ['booleanOption'] })
    );
    expect({ rows, defaults }).toEqual({ rows: ['basicOption', 'optionWithValue'], defaults: ['booleanOption'] });
  });
});
