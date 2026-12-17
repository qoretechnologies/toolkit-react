// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, render } from '@testing-library/react';
import { useCallback, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const fetchContext = emptyFetchContext();

/**
 * An edit back to a value the host set itself is reported.
 *
 * The form keeps the host's own value (a record it loaded, a value it worked out) as a mirror, so that a rebuild
 * of it that adds nothing is not reported back as an answer. The mirror stayed after the form reported an edit of
 * its own, and an edit back to the host's value then matched it and was held back: the host kept the edit before
 * it while the field showed the value put back. A note loaded as "A", edited to "AB" and put back to "A" stayed
 * "AB"; a technical name typed out to the one the host had suggested stayed at the part reported first.
 */

/** Field editors the test types into from outside: what each reports goes straight to the form. */
const editors: Record<string, (value: string) => void> = {};
const ProbeText = ({ name, onChange }: { name: string; onChange: (value: string) => void }) => {
  editors[name] = onChange;
  return null;
};

type TFields = Record<string, { type?: string; value?: unknown }>;

const host: { values: TFields[]; reported: TFields[] } = { values: [], reported: [] };

const FIELD = { type: 'string', ui_type: 'probe-text', preselected: true };

/**
 * A host that loads a note after the form is drawn (`loaded`), and gives a name that follows the title while the
 * person has not set one (`suggested`), as an editor of a new object does.
 */
const Host = ({ loaded, suggests }: { loaded?: string; suggests?: boolean }) => {
  const [value, setValue] = useState<TFields>({});
  host.values.push(value);
  useEffect(() => {
    if (loaded === undefined) return undefined;
    const timer = setTimeout(() => setValue({ note: { type: 'string', value: loaded } }), 100);
    return () => clearTimeout(timer);
  }, [loaded]);
  const onChange = useCallback(
    (_name: string, next: TFields) => {
      host.reported.push(next);
      setValue(() => {
        const title = next?.title?.value;
        if (!suggests || next?.name?.value !== undefined || typeof title !== 'string') {
          return next;
        }
        return { ...next, name: { type: 'string', value: title.toLowerCase().replace(/\s+/g, '-') } };
      });
    },
    [suggests]
  );
  return (
    <FormEngine
      compact
      name='form'
      value={value as never}
      options={
        (suggests ? { title: FIELD, name: FIELD } : { note: { ...FIELD, display_name: 'Note' } }) as never
      }
      componentOverrides={{ 'probe-text': ProbeText }}
      rendererOnlyUiTypes={['probe-text']}
      initialExpandedOptions={suggests ? ['title', 'name'] : ['note']}
      onChange={onChange as never}
    />
  );
};

const renderHost = async (props: { loaded?: string; suggests?: boolean }) => {
  host.values = [];
  host.reported = [];
  for (const name of Object.keys(editors)) delete editors[name];
  render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={fetchContext}>
        <Host {...props} />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );
  await pass(500);
};

/** Lets `ms` of fake time pass in 10 ms steps, each in an `act` of its own. */
const pass = async (ms: number) => {
  for (let elapsed = 0; elapsed < ms; elapsed += 10) {
    await act(() => vi.advanceTimersByTimeAsync(10));
  }
};

const held = (field: string) => host.values[host.values.length - 1]?.[field]?.value;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('an edit back to a value the host set', () => {
  it('reports a loaded value put back after an edit', async () => {
    await renderHost({ loaded: 'A' });
    expect(held('note')).toBe('A');

    act(() => editors.note('AB'));
    await pass(300);
    expect(held('note')).toBe('AB');

    act(() => editors.note('A'));
    await pass(300);

    expect(host.reported[host.reported.length - 1]?.note?.value).toBe('A');
    expect(held('note')).toBe('A');
  });

  it('reports a name typed out to the one the host suggested', async () => {
    await renderHost({ suggests: true });

    act(() => editors.title('Switching Tabs'));
    await pass(300);
    expect(held('name')).toBe('switching-tabs');

    // part of the name, reported after a pause, then the rest: the whole name is the suggestion
    act(() => editors.name('swit'));
    await pass(300);
    expect(held('name')).toBe('swit');

    act(() => editors.name('switching-tabs'));
    await pass(300);

    expect(host.reported[host.reported.length - 1]?.name?.value).toBe('switching-tabs');
    expect(held('name')).toBe('switching-tabs');
  });
});
