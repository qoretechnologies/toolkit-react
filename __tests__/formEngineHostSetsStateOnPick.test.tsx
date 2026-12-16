import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine, IOptionsSchema } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

/**
 * A host that answers a pick by setting state of its own, as a drawer that asks for a datasource does: its list of
 * datasources arrives after the form is drawn, and a pick is kept, what was read before cleared, and the host says it
 * is busy while it reads the new one. The pick closes the form's row (a fixed choice is answered by it), and the form
 * tells the host about it once: a form that told it again on every render went on closing the row and telling the
 * host until React gave up ("Maximum update depth exceeded").
 */
const Host = ({
  datasourcesAfterLoad,
  expandRequiredFields,
  onPick,
  onTold,
}: {
  datasourcesAfterLoad: string[];
  expandRequiredFields?: boolean;
  onPick: (name: string) => void;
  onTold: (name: string) => void;
}) => {
  const [datasources, setDatasources] = React.useState<string[] | undefined>();
  const [datasource, setDatasource] = React.useState('');
  const [, setSelected] = React.useState<string[]>([]);
  const [, setBusy] = React.useState(false);
  React.useEffect(() => {
    const load = setTimeout(() => setDatasources(datasourcesAfterLoad), 20);
    return () => clearTimeout(load);
  }, [datasourcesAfterLoad]);
  const options = React.useMemo(
    () =>
      ({
        datasource: {
          type: 'string',
          ui_type: 'string',
          display_name: 'Datasource',
          short_desc: 'The database to read',
          required: true,
          preselected: true,
          allowed_values: (datasources ?? []).map((name) => ({
            display_name: name,
            value: { type: 'string', value: name },
          })),
        },
      }) as unknown as IOptionsSchema,
    [datasources]
  );
  return (
    <FormEngine
      compact
      flat
      transparent
      size='small'
      showTypeToggle={false}
      expandRequiredFields={expandRequiredFields}
      name='import'
      // a new object every render, from the host's own state, as a host builds it
      value={datasource ? { datasource: { type: 'string', value: datasource } } : {}}
      options={options}
      onSingleOptionsChange={(name) => onTold(name)}
      onChange={(_name, value) => {
        const next = (value as { datasource?: { value?: string } } | undefined)?.datasource?.value ?? '';
        onPick(next);
        setDatasource(next);
        // a new list, every time: a render of the host's own
        setSelected([]);
        setBusy(!!next);
      }}
    />
  );
};

describe('a host that sets its own state when a choice is picked', () => {
  for (const [datasourcesAfterLoad, expandRequiredFields] of [
    [['crm-db'], false],
    [['crm-db'], true],
    [['omquser', 'crm-db', 'pgsql'], false],
  ] as const) {
    it(`keeps the pick and is told once: ${datasourcesAfterLoad.length} choice(s)${expandRequiredFields ? ', its required row opened by the form' : ''}`, async () => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const onPick = vi.fn();
      const onTold = vi.fn();
      render(
        <ReqoreUIProvider>
          <FetchContext.Provider value={emptyFetchContext()}>
            <Host
              datasourcesAfterLoad={[...datasourcesAfterLoad]}
              expandRequiredFields={expandRequiredFields}
              onPick={onPick}
              onTold={onTold}
            />
          </FetchContext.Provider>
        </ReqoreUIProvider>
      );

      // the row opened, and the choice picked by its name, as a person picks it
      await waitFor(() => {
        const row = document.querySelector<HTMLElement>('[data-field="datasource"]');
        expect(row).toBeTruthy();
        if (!row!.classList.contains('readfirst-row-editing')) row!.click();
      });
      const choice = await waitFor(
        () => {
          const found =
            screen.queryByRole('radio', { name: 'crm-db' }) ??
            [...document.querySelectorAll<HTMLElement>('[data-field="datasource"] .reqore-checkbox')].find(
              (each) => each.textContent?.trim() === 'crm-db'
            );
          expect(found).toBeTruthy();
          return found!;
        },
        { timeout: 3000 }
      );
      choice.click();
      await waitFor(() => expect(onPick).toHaveBeenLastCalledWith('crm-db'));
      // the field reads the pick: its row closed on it
      await waitFor(() => expect(document.querySelector('[data-field="datasource"]')?.textContent).toContain('crm-db'));
      // a moment for anything still to come
      await new Promise((resolve) => setTimeout(resolve, 100));
      const loops = errors.mock.calls.filter((call) => String(call[0]).includes('Maximum update depth'));
      errors.mockRestore();
      expect(loops).toHaveLength(0);
      // told once about the pick, not on every render after it
      expect(onTold.mock.calls.filter(([name]) => name === 'datasource')).toHaveLength(1);
      expect(onPick.mock.calls.filter(([name]) => name === 'crm-db').length).toBeLessThanOrEqual(2);
    });
  }
});
