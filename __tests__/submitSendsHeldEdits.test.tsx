// Copyright 2026 Qore Technologies, s.r.o.
// A form submitted the moment it is filled in sends what was filled in, whatever the field. A field reports its
// edit after a pause (a text 100 ms, a list 300 ms) and the form tells its host after it renders, so a host that
// read its own copy of the value on submit sent the value from before the last edit: a list item picked and Answer
// pressed at once was missing from the answer. The host makes a pending-edit scope around the form and flushes it
// first (`flushPendingEdits`); the form's own Save does the same.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  FormEngine,
  flushPendingEdits,
  IPendingEdits,
  PendingEditsContext,
  usePendingEdit,
  usePendingEdits,
} from '../src';
import { ArrayAutoField } from '../src/components/form/fields/array/ArrayAutoField';
import { createPendingEdits } from '../src/components/form/fields/pendingEdit';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const fetchContext = emptyFetchContext();

type TForm = Record<string, { type?: string; value?: unknown }> | undefined;

/** A host as a chat's question is one: keeps the form's value as it is told it, and sends that on Answer. */
const QuestionHost = ({
  options,
  compact,
  onAnswer,
}: {
  options: Record<string, unknown>;
  compact?: boolean;
  onAnswer: (value: TForm) => void;
}) => {
  const edits = usePendingEdits();
  const told = useRef<TForm>(undefined);
  const [value, setValue] = useState<TForm>(undefined);
  return (
    <PendingEditsContext.Provider value={edits}>
      <FormEngine
        name='question'
        compact={compact}
        value={value as never}
        options={options as never}
        onChange={(_name, next) => {
          told.current = next as TForm;
          setValue(next as TForm);
        }}
      />
      <button
        onClick={() => {
          flushPendingEdits(edits);
          onAnswer(told.current);
        }}
      >
        Answer
      </button>
    </PendingEditsContext.Provider>
  );
};

const renderQuestion = (options: Record<string, unknown>, compact?: boolean) => {
  const onAnswer = vi.fn<(value: TForm) => void>();
  const view = render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={fetchContext}>
        <QuestionHost options={options} compact={compact} onAnswer={onAnswer} />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );
  return { onAnswer, ...view };
};

const answered = (onAnswer: ReturnType<typeof vi.fn>) =>
  onAnswer.mock.calls.at(-1)?.[0] as TForm;

describe('a form submitted the moment it is filled in', () => {
  it('sends the text typed just before', async () => {
    const { container, onAnswer } = renderQuestion({
      topic: { type: 'string', display_name: 'Topic', required: true, preselected: true },
    });
    const box = await waitFor(() => {
      const found = container.querySelector<HTMLTextAreaElement>('textarea.reqore-textarea');
      expect(found).toBeTruthy();
      return found!;
    });

    fireEvent.change(box, { target: { value: 'orders/created' } });
    fireEvent.click(screen.getByRole('button', { name: 'Answer' }));

    expect(answered(onAnswer)?.topic?.value).toBe('orders/created');
  });

  /** A required list of strings, its items typed in, or picked from `choices` with new ones allowed. */
  const listQuestion = (choices?: string[]) => ({
    partition_fields: {
      type: 'list',
      element_type: 'string',
      display_name: 'Partition fields',
      required: true,
      preselected: true,
      ...(choices ?
        {
          element_allowed_values: choices.map((value) => ({ value })),
          element_allowed_values_creatable: true,
        }
      : {}),
    },
  });

  const addItem = async (container: HTMLElement) => {
    const add = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('.array-auto-add');
      expect(found).toBeTruthy();
      return found!;
    });
    fireEvent.click(add);
  };

  const sentItems = (onAnswer: ReturnType<typeof vi.fn>) =>
    ((answered(onAnswer)?.partition_fields?.value as unknown[] | undefined) ?? []).map(
      (entry: any) => entry?.value ?? entry
    );

  it('sends the list item typed just before', async () => {
    const { container, onAnswer } = renderQuestion(listQuestion());
    await addItem(container);
    // the item's text box reports to the list after its pause, and the list to the form after its own
    const item = await waitFor(() => {
      const found = container.querySelector<HTMLTextAreaElement>('.array-auto-item textarea');
      expect(found).toBeTruthy();
      return found!;
    });

    fireEvent.change(item, { target: { value: 'Region' } });
    fireEvent.click(screen.getByRole('button', { name: 'Answer' }));

    expect(sentItems(onAnswer)).toEqual(['Region']);
  });

  it.each([
    { label: 'Region', option: 'Region' },
    { label: 'Customer region', option: /Customer region/ },
  ])('sends the list item ($label) picked just before', async ({ label, option }) => {
    const { container, onAnswer } = renderQuestion(listQuestion(['Region', 'Country']));
    await addItem(container);
    const picker = await waitFor(() => {
      const found = container.querySelector<HTMLInputElement>('.array-auto-item input.reqore-input');
      expect(found).toBeTruthy();
      return found!;
    });

    fireEvent.focus(picker);
    fireEvent.change(picker, { target: { value: label } });
    fireEvent.click((await screen.findAllByText(option)).at(-1)!);
    fireEvent.click(screen.getByRole('button', { name: 'Answer' }));

    expect(sentItems(onAnswer)).toEqual([label]);
  });

  it("sends what was typed in a read-first row's open editor", async () => {
    const { container, onAnswer } = renderQuestion(
      { topic: { type: 'string', display_name: 'Topic', required: true, preselected: true } },
      true
    );
    await waitFor(() => expect(container.querySelector('[data-field="topic"]')).toBeTruthy());
    if (!container.querySelector('[data-field="topic"] textarea')) {
      fireEvent.click(container.querySelector('[data-field="topic"]')!);
    }
    const box = await waitFor(() => {
      const found = container.querySelector<HTMLTextAreaElement>('[data-field="topic"] textarea');
      expect(found).toBeTruthy();
      return found!;
    });

    fireEvent.change(box, { target: { value: 'orders/created' } });
    fireEvent.click(screen.getByRole('button', { name: 'Answer' }));

    expect(answered(onAnswer)?.topic?.value).toBe('orders/created');
  });
});

describe("a read-first row's Done", () => {
  it('keeps the list item typed just before', async () => {
    const onChange = vi.fn();
    const { container } = render(
      <ReqoreUIProvider>
        <FetchContext.Provider value={fetchContext}>
          <FormEngine
            name='settings'
            compact
            value={undefined as never}
            options={
              {
                recipients: {
                  type: 'list',
                  element_type: 'string',
                  display_name: 'Recipients',
                  preselected: true,
                },
              } as never
            }
            onChange={onChange}
          />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );
    await waitFor(() => expect(container.querySelector('[data-field="recipients"]')).toBeTruthy());
    if (!container.querySelector('[data-field="recipients"] .array-auto-add')) {
      fireEvent.click(container.querySelector('[data-field="recipients"]')!);
    }
    const add = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-field="recipients"] .array-auto-add');
      expect(found).toBeTruthy();
      return found!;
    });
    fireEvent.click(add);
    const item = await waitFor(() => {
      const found = container.querySelector<HTMLTextAreaElement>(
        '[data-field="recipients"] .array-auto-item textarea'
      );
      expect(found).toBeTruthy();
      return found!;
    });

    // the item's text box holds it for the list, and the list for the form; Done follows at once
    fireEvent.change(item, { target: { value: 'ops@example.com' } });
    fireEvent.click(container.querySelector('.options-readfirst-done')!);

    await waitFor(() => {
      const told = onChange.mock.calls.at(-1)?.[1]?.recipients?.value as unknown[] | undefined;
      expect((told ?? []).map((entry: any) => entry?.value ?? entry)).toEqual(['ops@example.com']);
    });
  });
});

describe("a form's own Save", () => {
  it('saves the text typed just before', async () => {
    const onCommit = vi.fn();
    const { container } = render(
      <ReqoreUIProvider>
        <FetchContext.Provider value={fetchContext}>
          <FormEngine
            name='settings'
            compact
            commitMode='batched'
            value={{ topic: { type: 'string', value: 'orders' } } as never}
            options={
              {
                topic: { type: 'string', display_name: 'Topic', preselected: true },
              } as never
            }
            onCommit={onCommit}
          />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );
    await waitFor(() => expect(container.querySelector('[data-field="topic"]')).toBeTruthy());
    fireEvent.click(container.querySelector('[data-field="topic"]')!);
    const box = await waitFor(() => {
      const found = container.querySelector<HTMLTextAreaElement>('[data-field="topic"] textarea');
      expect(found).toBeTruthy();
      return found!;
    });

    // the first edit is reported, so the Save bar is there; the second is typed and Save pressed at once
    fireEvent.change(box, { target: { value: 'orders/created' } });
    const save = await waitFor(() => {
      const found = container.querySelector<HTMLButtonElement>('.options-readfirst-save');
      expect(found).toBeTruthy();
      return found!;
    });
    fireEvent.change(box, { target: { value: 'orders/created/eu' } });
    fireEvent.click(save);

    expect(onCommit.mock.calls.at(-1)?.[1]?.topic?.value).toBe('orders/created/eu');
  });
});

describe('a pending-edit scope', () => {
  /** A field that holds whatever it is given until it is flushed. */
  const Holder = ({ value, onSend }: { value: string; onSend: (value: string) => void }) => {
    const pending = usePendingEdit<string>(onSend);
    pending.hold(value);
    return null;
  };
  const Inner = ({ children }: { children: React.ReactNode }) => {
    const scope = usePendingEdits();
    return <PendingEditsContext.Provider value={scope}>{children}</PendingEditsContext.Provider>;
  };

  it('made under another one is part of it, while it is mounted', () => {
    const outer: IPendingEdits = createPendingEdits();
    const onSend = vi.fn();
    const view = render(
      <PendingEditsContext.Provider value={outer}>
        <Inner>
          <Holder value='typed' onSend={onSend} />
        </Inner>
      </PendingEditsContext.Provider>
    );

    act(() => outer.flush());
    expect(onSend).toHaveBeenCalledWith('typed');

    onSend.mockClear();
    view.rerender(<PendingEditsContext.Provider value={outer}>{null}</PendingEditsContext.Provider>);
    // the field flushed itself on the way out; the scope it was in is no part of the outer one any more
    onSend.mockClear();
    act(() => outer.flush());
    expect(onSend).not.toHaveBeenCalled();
  });

  it('drops what its fields hold when the scope it is made under is discarded', () => {
    const outer: IPendingEdits = createPendingEdits();
    const onSend = vi.fn();
    render(
      <PendingEditsContext.Provider value={outer}>
        <Inner>
          <Holder value='thrown away' onSend={onSend} />
        </Inner>
      </PendingEditsContext.Provider>
    );

    act(() => outer.discard());
    act(() => outer.flush());
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe('a list field asked for no pause', () => {
  it('reports each edit in the handler that made it, once', () => {
    vi.useFakeTimers();
    try {
      const onChange = vi.fn();
      render(
        <ReqoreUIProvider>
          <ArrayAutoField
            name='items'
            type='hash'
            value={[{ id: 1 }]}
            debounceMs={0}
            onChange={onChange}
            renderItem={({ value }) => <span>{JSON.stringify(value)}</span>}
          />
        </ReqoreUIProvider>
      );
      expect(onChange).not.toHaveBeenCalled();

      fireEvent.click(document.querySelector('.array-auto-add')!);
      expect(onChange).toHaveBeenCalledWith('items', [{ id: 1 }, {}]);

      act(() => {
        vi.runOnlyPendingTimers();
      });
      expect(onChange).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
