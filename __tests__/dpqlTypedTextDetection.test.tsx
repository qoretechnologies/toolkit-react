// Copyright 2026 Qore Technologies, s.r.o.
// Text typed into a PLAIN field that is really a DPQL expression.
//
// Every assertion here is about the value the field STORES, never about what
// the expression editor happens to be showing. Inside a single mount nothing
// re-reads the stored value, so a DOM-only assertion would pass just as
// happily against a field that stored nothing at all.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const probe = vi.fn();

vi.mock('../src/components/dpqlEditor/useDpqlProbe', () => ({
  useDpqlProbe: () => probe,
}));

import { FormEngine } from '../src/components/form/engine/FormEngine';
import { TemplateField } from '../src/components/form/fields/template/TemplateField';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const fetchContext = emptyFetchContext();

/** What the live server returns for a real expression. */
const expressionResult = (exp: string) => ({
  success: true,
  expression: { is_expression: true, value: { exp, args: [{ type: 'int', value: 5 }] } },
  diagnostics: [],
});

/** What the live server returns for ordinary text — note `success: true`. */
const literalResult = (value: string) => ({
  success: true,
  expression: { is_expression: true, value: { exp: 'value', args: [{ type: 'string', value }] } },
  diagnostics: [],
});

/**
 * Renders a plain, expression-capable field and drives it the way an author
 * does: by typing. `value` is fed back in, as a real form does, so the
 * component sees the text it was given.
 */
const renderTypedField = async (
  text: string,
  props: Record<string, unknown> = {}
): Promise<ReturnType<typeof vi.fn>> => {
  const onChange = vi.fn();

  const Harness = () => {
    const [value, setValue] = useState<any>(undefined);

    return (
      <TemplateField
        name='opt'
        aria-label='Option'
        value={value}
        type='string'
        // `AutoFormField` picks its editor from `defaultType`, so a field
        // that declares only `type` renders the type PICKER, not an input.
        defaultType={(props.type as string) ?? 'string'}
        allowFunctions
        allowTextExpressions
        allowTemplates={false}
        onChange={(name: string, val: any, type?: any, isFunction?: boolean) => {
          onChange(name, val, type, isFunction);
          setValue(val);
        }}
        {...props}
      />
    );
  };

  render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={fetchContext}>
        <Harness />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );

  // A string field renders a textarea and a number field an `input[number]`
  // (role `spinbutton`), so ask for the editor rather than for a role.
  const input = await waitFor(() => {
    const editor = document.querySelector('textarea, input');

    if (!editor) {
      throw new Error('field editor did not render');
    }

    return editor as HTMLElement;
  });
  await userEvent.type(input, text);

  return onChange;
};

/* The component debounces its parse by `PARSE_DEBOUNCE_MS` (300) before it
   asks the server anything. The negative cases below — "never asks", "does not
   ask again" — have to get PAST that window to mean anything, and they used to
   do it by sleeping 700ms of wall clock. That is a bet on how busy the machine
   is, and its failure mode is the quiet one: under load the debounce fires
   after the assertion and the test passes having proved nothing.

   The clock is jumped instead. `shouldAdvanceTime` keeps `waitFor` and
   `userEvent` working normally; this just moves past the debounce exactly,
   instantly, and identically on every machine. */
const PARSE_DEBOUNCE_MS = 300;

const pastTheParseDebounce = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(PARSE_DEBOUNCE_MS * 2);
  });
};

/** The "Use as expression" button, or `null` when nothing is being offered. */
const offer = (): Element | null => document.querySelector('.dpql-detected-offer');

const findOffer = (): Promise<Element> =>
  waitFor(() => {
    const button = offer();

    if (!button) {
      throw new Error('no offer rendered');
    }

    return button;
  });

/** The stored value from the most recent expression-mode `onChange`. */
const storedExpression = (onChange: ReturnType<typeof vi.fn>): any =>
  onChange.mock.calls.filter((call) => call[3] === true).slice(-1)[0]?.[1];

beforeEach(() => {
  probe.mockReset();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DPQL typed into a plain field', () => {
  it('never asks the server about ordinary prose', async () => {
    probe.mockResolvedValue(literalResult('hello world'));

    await renderTypedField('hello world');

    await pastTheParseDebounce();

    expect(probe).not.toHaveBeenCalled();
  });

  it('leaves text alone when the server says it is only a literal', async () => {
    probe.mockResolvedValue(literalResult('a > b'));

    const onChange = await renderTypedField('a > b');

    await waitFor(() => expect(probe).toHaveBeenCalled());
    await act(async () => {});

    expect(storedExpression(onChange)).toBeUndefined();
    expect(offer()).toBeNull();
  });

  it('OFFERS, and stores nothing, when the text is also a valid literal here', async () => {
    probe.mockResolvedValue(expressionResult('+'));

    const onChange = await renderTypedField('a + b');

    // The offer appears...
    expect(await findOffer()).toBeTruthy();
    // ...and until it is taken, the field still holds the author's text.
    expect(storedExpression(onChange)).toBeUndefined();
    expect(onChange.mock.calls.slice(-1)[0][1]).toBe('a + b');

    await userEvent.click(offer() as HTMLElement);

    // Only now is the expression stored, and with the expression flag set.
    await waitFor(() =>
      expect(storedExpression(onChange)).toEqual({
        exp: '+',
        args: [{ type: 'int', value: 5 }],
      })
    );
  });

  it('keeps the literal when the offer is dismissed, and does not ask again', async () => {
    probe.mockResolvedValue(expressionResult('+'));

    const onChange = await renderTypedField('a + b');

    await findOffer();
    await userEvent.click(document.querySelector('.dpql-detected-dismiss') as HTMLElement);

    await waitFor(() => expect(offer()).toBeNull());
    await pastTheParseDebounce();

    expect(offer()).toBeNull();
    expect(storedExpression(onChange)).toBeUndefined();
  });

  /* "@pos + @bezeichnung" once became an expression without asking. An expression detected
     is offered, never switched to - text that cannot be a value of the field's type too: the field says it refuses
     it, beside the offer, and the author chooses. */
  it('OFFERS, and stores nothing, where the text cannot be a value of the field type either', async () => {
    probe.mockResolvedValue(expressionResult('>'));

    // A name field: its editor takes any text, but `@a > 5` is not a legal identifier
    const onChange = await renderTypedField('@a > 5', { has_to_be_valid_identifier: true });

    await findOffer();
    expect(storedExpression(onChange)).toBeUndefined();
    // accepted, it is the expression
    await userEvent.click(offer() as HTMLElement);
    await waitFor(() =>
      expect(storedExpression(onChange)).toEqual({
        exp: '>',
        args: [{ type: 'int', value: 5 }],
      })
    );
  });

  it('OFFERS on a typed field whose editor takes free text', async () => {
    probe.mockResolvedValue(expressionResult('>'));

    const onChange = await renderTypedField('@a > 5', { type: 'binary' });

    await findOffer();
    expect(storedExpression(onChange)).toBeUndefined();
  });

  it('makes an accepted offer undoable, restoring the exact text', async () => {
    probe.mockResolvedValue(expressionResult('>'));

    const onChange = await renderTypedField('@a > 5', { has_to_be_valid_identifier: true });

    await userEvent.click((await findOffer()) as HTMLElement);
    await waitFor(() => expect(storedExpression(onChange)).toBeTruthy());

    await userEvent.click(document.querySelector('.dpql-detected-undo') as HTMLElement);

    await waitFor(() => {
      const last = onChange.mock.calls.slice(-1)[0];
      expect(last[1]).toBe('@a > 5');
      expect(last[3]).toBe(false);
    });
  });

  it('offers the undone text again as an expression where it cannot be a value of the field type', async () => {
    // `@a > 5` is no legal identifier: put back by the undo, it is a value the field refuses, so the way back
    // to the expression is offered beside it (FormEngine · Expression Typed On Value Switches With
    // Undo). Accepted, it is the expression again.
    probe.mockResolvedValue(expressionResult('>'));

    const onChange = await renderTypedField('@a > 5', { has_to_be_valid_identifier: true });
    await userEvent.click((await findOffer()) as HTMLElement);
    await waitFor(() => expect(storedExpression(onChange)).toBeTruthy());

    await userEvent.click(document.querySelector('.dpql-detected-undo') as HTMLElement);
    await waitFor(() => expect(offer()).not.toBeNull());

    onChange.mockClear();
    await userEvent.click(offer() as HTMLElement);
    await waitFor(() =>
      expect(storedExpression(onChange)).toEqual({ exp: '>', args: [{ type: 'int', value: 5 }] })
    );
  });

  it('does not offer the undone text again where it can be a value of the field type', async () => {
    // a plain text field keeps `@a > 5` as the text it is: the undo said so, and it is not asked again
    probe.mockResolvedValue(expressionResult('>'));

    const onChange = await renderTypedField('@a > 5');
    await waitFor(() => expect(offer()).not.toBeNull());
    await userEvent.click(offer() as HTMLElement);
    await waitFor(() => expect(storedExpression(onChange)).toBeTruthy());

    await userEvent.click(document.querySelector('.dpql-detected-undo') as HTMLElement);
    await waitFor(() => expect(onChange.mock.calls.slice(-1)[0][3]).toBe(false));
    expect(offer()).toBeNull();
  });

  it('takes expression text typed into a numeric field as an expression', async () => {
    // A numeric field is typed freely now: it used to render
    // `input[type=number]`, which dropped `@`, `>` and spaces, so detection never saw the text and only
    // the digits survived. The text is offered as the expression it is, and taken as one when accepted.
    probe.mockResolvedValue(expressionResult('>'));

    const onChange = await renderTypedField('@a > 5', { type: 'int' });

    await waitFor(() => expect(probe).toHaveBeenCalledWith('@a > 5'));
    await userEvent.click((await findOffer()) as HTMLElement);
    await waitFor(() => expect(storedExpression(onChange)).toBeDefined());
  });

  it('does not detect on a field that cannot hold an expression', async () => {
    probe.mockResolvedValue(expressionResult('>'));

    await renderTypedField('@a > 5', { type: 'int', allowFunctions: false });

    await new Promise((resolve) => setTimeout(resolve, 700));

    expect(probe).not.toHaveBeenCalled();
  });

  it('offers a template reference carrying an operator instead of swallowing it', async () => {
    // `$local:count + 1` starts with `$` and holds a colon, so the loose
    // template check claims it — leaving the arithmetic as dead text in a
    // template chip that no affordance could reach.
    probe.mockResolvedValue(expressionResult('+'));

    const onChange = await renderTypedField('$local:count + 1', { allowTemplates: true });

    expect(await findOffer()).toBeTruthy();

    await userEvent.click(offer() as HTMLElement);

    await waitFor(() =>
      expect(storedExpression(onChange)).toEqual({
        exp: '+',
        args: [{ type: 'int', value: 5 }],
      })
    );
  });
});

/**
 * A rich-text field is still text, so detection still applies to it.
 *
 * Reported after a test assertion's **Value** became a rich-text editor: it
 * hands its value back as a Slate DOCUMENT rather than a flattened string —
 * deliberately, so a chosen reference cannot fuse with text typed beside it —
 * and the detection effect read `typeof value === 'string'`. Every rich-text
 * field therefore stopped offering *"Use as expression"* the moment it changed
 * shape, with nothing in the UI to say why.
 *
 * The offer is about what the author TYPED, and a document's prose is what they
 * typed.
 */
describe('a value that is a richtext document', () => {
  beforeEach(() => {
    probe.mockReset();
  });

  const document = (text: string) => [{ type: 'paragraph', children: [{ text }] }];

  it('offers the expression for prose that reads as one', async () => {
    probe.mockResolvedValue(expressionResult('+'));

    render(
      <ReqoreUIProvider>
        <FetchContext.Provider value={fetchContext}>
          <TemplateField
            name='opt'
            aria-label='Option'
            value={document('1 + 2')}
            type='string'
            defaultType='string'
            allowFunctions
            allowTextExpressions
            allowTemplates={false}
            onChange={vi.fn()}
          />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );

    await waitFor(() => expect(probe).toHaveBeenCalledWith('1 + 2'));
    await findOffer();
  });

  it('does not offer one for a document holding only a reference chip', async () => {
    // A chosen reference flattens to `$.result`, which carries no operator, so
    // the field must not even ask the server about it.
    render(
      <ReqoreUIProvider>
        <FetchContext.Provider value={fetchContext}>
          <TemplateField
            name='opt'
            aria-label='Option'
            value={[
              {
                type: 'paragraph',
                children: [{ type: 'tag', value: '$.result', children: [{ text: '' }] }],
              },
            ]}
            type='string'
            defaultType='string'
            allowFunctions
            allowTextExpressions
            allowTemplates={false}
            onChange={vi.fn()}
          />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );

    await waitFor(() => expect(offer()).toBeNull());
    expect(probe).not.toHaveBeenCalled();
  });

  it('keeps Undo in place after a late host re-type from string to auto, and pressing Undo restores what was there', async () => {
    probe.mockResolvedValue(expressionResult('>'));

    let triggerRetype!: () => void;
    let latestValue: Record<string, { type?: string; value?: unknown; is_expression?: boolean }> =
      {};

    const LateRetypeForm = () => {
      const [value, setValue] = useState<
        Record<string, { type?: string; value?: unknown; is_expression?: boolean }>
      >({});
      const [retyped, setRetyped] = useState(false);
      triggerRetype = () => setRetyped(true);

      return (
        <FormEngine
          compact
          expandRequiredFields
          name='dpqlLateRetypeUndoTest'
          options={{
            expected: {
              type: retyped ? 'auto' : 'string',
              ui_type: retyped ? 'auto' : 'string',
              display_name: 'Value',
              required: true,
              preselected: true,
              supports_expressions: true,
              expressions: {},
            } as never,
          }}
          value={value as never}
          onChange={(_n, next) => {
            latestValue = (next ?? {}) as typeof latestValue;
            setValue(latestValue);
          }}
        />
      );
    };

    const { container } = render(
      <ReqoreUIProvider>
        <FetchContext.Provider value={fetchContext}>
          <LateRetypeForm />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );

    const input = await waitFor(() => {
      const el = container.querySelector<HTMLTextAreaElement | HTMLInputElement>('textarea, input');
      expect(el).toBeTruthy();
      return el!;
    });

    await userEvent.type(input, '@a > 5');
    await userEvent.click((await findOffer()) as HTMLElement);
    await waitFor(() => expect(latestValue.expected?.is_expression).toBe(true));
    await waitFor(() => expect(container.querySelector('.dpql-detected-undo')).toBeTruthy());

    // Host re-types the field from string -> auto after the offer has been accepted.
    act(() => {
      triggerRetype();
    });

    // Undo stays in place and pressing it restores the original typed text.
    const undo = await waitFor(() => {
      const el = container.querySelector<HTMLElement>('.dpql-detected-undo');
      expect(el).toBeTruthy();
      return el!;
    });
    await userEvent.click(undo);

    await waitFor(() => {
      expect(latestValue.expected?.value).toBe('@a > 5');
      expect(latestValue.expected?.is_expression).toBeFalsy();
    });
  });
});
