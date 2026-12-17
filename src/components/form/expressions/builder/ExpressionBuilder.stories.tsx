// Ported from qorus-ide `src/stories/Components/ExpressionBuilder.stories.tsx`.
// Adaptations: import the ported builder from `./index`; drive the catalogue
// offline via `mockExpressions` (passed as the `expressions` prop) instead of a
// live server; the host's `_testsClickButton` / `_testsSelectItemFromCollection`
// helpers are inlined here with `@storybook/test` primitives. The count-based
// assertions (`.expression`, `.expression-and`, `.expression-or`) are preserved.
import { StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';
import { sleep } from '../../../../../__tests__/utils';
import { StoryMeta } from '../../../../types';
import { templateChipLabel } from '../../../../helpers/templateText';
import { mockExpressions } from '../mockExpressions';
import { COUNTED_WILDCARDS, PRICES, WILDCARD_EXPRESSIONS } from '../wildcardExpressions';
import { IExpression, IExpressionSchema } from '../types';
import { ExpressionBuilder } from './index';
import { CONFIRM_DIALOG_WIDTH } from './confirmMismatchedTypesModal';
import { withCoarsePointer } from '../../../../stories/coarsePointer';
import { _testsWithViewport } from '../../../../stories/Tests/utils';
import { PHONE_VIEWPORT } from '../../../../stories/tracking';
import {
  IStringifiedObjectWatch,
  watchForStringifiedObjects,
} from '../../../../stories/stringifiedObjects';

// --- inlined test helpers (equivalents of the IDE `../Tests/utils`) ---------

/** Count regular expression cards (`.expression`). */
const expressionCount = (scope: ParentNode = document) =>
  scope.querySelectorAll('.expression').length;

/** Click a ReqoreButton by visible label (anywhere in the document). */
const clickButtonByLabel = async (label: string) => {
  const body = within(document.body);
  const el = await body.findByText(label, undefined, { timeout: 10000 });
  await fireEvent.click(el);
};

/** Click a button by CSS selector. */
const clickSelector = async (selector: string, nth = 0, scope: ParentNode = document) => {
  const els = scope.querySelectorAll(selector);
  await fireEvent.click(els[nth]);
};

/** Wait for some text to appear in the document. */
const waitForText = async (text: string | RegExp, scope: HTMLElement = document.body) => {
  const body = within(scope);
  await waitFor(() => expect(body.queryAllByText(text)[0]).toBeTruthy(), { timeout: 10000 });
};

/**
 * Equivalent of the host's `_testsSelectItemFromCollection`: open the operator
 * picker (a `Select` rendered as a button labelled `currentLabel`), then click
 * the target item in the collection modal. The picker has descriptions, so the
 * toolkit `Select` opens a `SelectFieldCollection` modal (not an inline
 * dropdown) — the item is a collection button with the display name as text.
 */
/**
 * An operation's name, found whatever its case: the calm look says the catalog's Title Case names in sentence case
 * ("Matches regular expression"), the classic one as the catalog writes them, and a play names the operation, not its
 * case.
 */
const operationNamed = (label: string) => {
  const literal = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${literal}$`, 'i');
};

const selectOperation = async (
  currentLabel: string,
  itemLabel: string,
  ownerDocument: Document = document
) => {
  const body = within(ownerDocument.body);
  // Open the picker (placeholder when empty, or the current operation name).
  const trigger = await body.findByText(operationNamed(currentLabel), undefined, { timeout: 10000 });
  await fireEvent.click(trigger);
  // Click the item inside the now-open collection modal.
  const item = await waitFor(
    () => {
      const el = within(ownerDocument.body).queryAllByText(operationNamed(itemLabel))[0];
      if (!el) throw new Error(`collection item "${itemLabel}" not ready`);
      return el;
    },
    { timeout: 10000 }
  );
  await fireEvent.click(item);
};

/** Count varargs remove-argument buttons (`.expression-remove-arg`). */
const removeArgCount = () => document.querySelectorAll('.expression-remove-arg').length;

// --- fixtures ---------------------------------------------------------------

const localTemplates = {
  label: 'Testing',
  items: [
    {
      label: 'Testing bool',
      badge: 'Test',
      items: [{ label: 'Testing bool', badge: 'bool', value: '$local:some-bool' }],
    },
    {
      label: 'Testing Richtext',
      badge: 'richtext',
      items: [{ label: 'Richtext Template', badge: 'richtext', value: '$local:some-richtext' }],
    },
    // the values the stories' expressions use, listed as a host lists them: a reference its catalogue does not
    // list is drawn as a warning
    {
      label: 'Local values',
      items: [
        { label: 'input', value: '$local:input' },
        { label: 'id', badge: 'int', value: '$local:id' },
        { label: 'text', badge: 'string', value: '$local:str' },
        { label: 'prefix', badge: 'string', value: '$local:p' },
        { label: 'time', badge: 'int', value: '$local:time' },
      ],
    },
  ],
} as any;

const meta = {
  component: ExpressionBuilder,
  title: 'Components/Form/Expressions/ExpressionBuilder',
  args: {
    expressions: mockExpressions,
    localTemplates,
    onChange: fn(),
  },
  render: (args) => {
    const [exp, setExp] = useState<IExpression>(args.value);

    return (
      <ExpressionBuilder
        {...args}
        value={exp}
        onChange={(value) => {
          args.onChange?.(value);
          setExp(value);
        }}
      />
    );
  },
} as StoryMeta<typeof ExpressionBuilder>;

export default meta;
export type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    returnType: ['string', 'int'],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the ExpressionBuilder with no value and a string-or-int return type — a single empty expression card is shown so the operator can pick an operation.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(expressionCount(canvasElement)).toBe(1), { timeout: 10000 });
  },
};

/**
 * Picking a varargs operation on a fresh builder. Used to crash: the fresh
 * value has no operands, the operator change pushed `undefined` for the one
 * catalogue argument, and the varargs branch of `addMissingArgs` never
 * filled the hole, so the validator read `.type` of `undefined`.
 */
export const AdditionPickedFresh: Story = {
  ...Default,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AddValueSlot`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders an empty ExpressionBuilder and picks "Addition" from the operation picker — the card shows one empty Value operand and the "Add value" slot, with no crash and no error boundary. The empty operand says what it lacks on itself, quietly, in the calm form\'s words ("Required · add a value"), and nothing says it again under the card.',
      },
    },
  },
  play: async (context) => {
    await Default.play!(context);
    await selectOperation('Select operation', 'Addition');

    await waitFor(() => expect(count('.expression-arg')).toBe(1), { timeout: 10000 });
    expect(addSlot()).not.toBeNull();
    expect(document.querySelector('.reqore-error-boundary')).toBeNull();
    await waitForText('Value');
    // the empty operand says what it lacks on itself, in the calm form's words - once: not again as "Enter the 1st
    // "Value"" under the card, which named by its position the operand the word now sits on
    await waitFor(
      () =>
        expect(
          document.querySelector('.expression-arg .expression-arg-required')?.textContent?.trim()
        ).toBe('Required · add a value'),
      { timeout: 10000 }
    );
    expect(document.body.textContent).not.toContain('Enter the 1st');
    expect(context.args.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({ exp: '+', args: [{ type: undefined }] }),
      })
    );
  },
};

export const DefaultBoolean: Story = {
  args: {
    returnType: ['boolean'],
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `NewGroupsCanBeCreated`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the ExpressionBuilder with no value and a boolean return type — a single empty expression card is shown so the operator can pick a boolean-returning operation. It says what it lacks and what its place takes, the type named inside the sentence as the server names it (its sentence form): "Choose what this expression does: it must give true or false." It said "This expression gives nothing", a type it never claimed, and it is said once.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    // the types inside the sentence by their sentence forms, not their labels ("True or false")
    await waitFor(() =>
      expect(document.body.textContent).toContain(
        'Choose what this expression does: it must give true or false.'
      )
    );
    // said once: it was said twice, once without what the field takes
    expect(document.body.textContent?.split('Choose what this expression does').length).toBe(2);
  },
};

export const WithSimpleValue: Story = {
  args: {
    returnType: ['string'],
    value: {
      is_expression: true,
      value: {
        exp: 'contains',
        args: [
          { type: 'string', value: '$local:input' },
          { type: 'string', value: 'es' },
          { type: 'bool', value: true },
        ],
      },
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the ExpressionBuilder holding a single "contains" expression with three arguments — the card shows the operation and each operand slot. In a row with room, a text value is no narrower than 150px: the one holding text, "es", is 150px, and the one holding a template is at least that, as wide as its chip needs to be drawn whole.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitFor(() => {
      const fields = [
        ...document.querySelectorAll<HTMLElement>('.expression-arg [data-slate-editor]'),
      ].map((editor) => editor.closest('.reqore-panel') as HTMLElement);
      expect(fields).toHaveLength(2);
      const [template, text] = fields.map((field) => field.getBoundingClientRect());
      // the text field: no narrower than 150px, and its two letters need no more
      expect(Math.round(text.width)).toBe(150);
      // the template's field: no narrower either, and its chip whole inside it
      expect(Math.round(template.width)).toBeGreaterThanOrEqual(150);
      const chip = fields[0].querySelector('.reqore-tag')!.getBoundingClientRect();
      expect(chip.right).toBeLessThanOrEqual(template.right);
    });
  },
};

export const WithComplexValue: Story = {
  args: {
    value: {
      is_expression: true,
      value: {
        exp: '&&',
        args: [
          {
            value: {
              exp: '||',
              args: [
                {
                  value: {
                    exp: 'contains',
                    args: [
                      { type: 'string', value: '$local:input' },
                      { type: 'string', value: 'es' },
                    ],
                  },
                  is_expression: true,
                },
                {
                  value: {
                    exp: '&&',
                    args: [
                      {
                        value: {
                          exp: 'starts-with',
                          args: [
                            { type: 'string', value: 'test' },
                            { type: 'string', value: 't' },
                          ],
                        },
                        is_expression: true,
                      },
                      {
                        value: {
                          exp: 'starts-with',
                          args: [
                            { type: 'string', value: 'test' },
                            { type: 'string', value: 't' },
                          ],
                        },
                        is_expression: true,
                      },
                    ],
                  },
                  is_expression: true,
                },
                {
                  value: {
                    exp: '>=',
                    args: [
                      { type: 'int', value: 23 },
                      { type: 'string', value: '$local:id' },
                    ],
                  },
                  is_expression: true,
                },
              ],
            },
            is_expression: true,
          },
          {
            value: {
              exp: 'ends-with',
              args: [
                { type: 'string', value: '$local:str' },
                { type: 'string', value: '$local:p' },
              ],
            },
            is_expression: true,
          },
          {
            value: {
              exp: '<',
              args: [
                { type: 'int', value: '$local:input' },
                { type: 'string', value: '$local:p' },
              ],
            },
            is_expression: true,
          },
        ],
      },
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the ExpressionBuilder holding a nested &&/|| expression with six leaf expressions — the builder shows the full expression tree with the AND/OR group cards and their operand cards.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(6), { timeout: 10000 });
  },
};

export const ShowsExplanation: Story = {
  ...WithComplexValue,
  parameters: {
    ...WithComplexValue.parameters,
    docs: {
      description: {
        story:
          'Renders the nested expression tree and clicks Explain — the plain-language explanation of the whole expression is shown alongside the builder.',
      },
    },
  },
  play: async (args) => {
    await WithComplexValue.play!(args);
    await clickButtonByLabel('Explain');
    await waitFor(
      () => {
        const body = within(document.body);
        expect(body.queryAllByText(/startsWith|&&|\|\|/i).length).toBeGreaterThan(0);
      },
      { timeout: 10000 }
    );
  },
};

export const Readonly: Story = {
  ...WithComplexValue,
  args: {
    ...WithComplexValue.args,
    readOnly: true,
  },
  parameters: {
    ...WithComplexValue.parameters,
    docs: {
      description: {
        story:
          'Renders the nested expression tree with readOnly enabled — the tree is visible but the AND/OR add-group controls are hidden so the operator cannot mutate it. An empty required operand says "Required · not set", a fact, as the calm form says it in read mode, not the next step a reader cannot take.',
      },
    },
  },
  play: async (args) => {
    await WithComplexValue.play!(args);
    expect(document.querySelector('.expression-and')).toBeNull();
    // what an empty operand lacks, said as a fact: a reader cannot add a value
    const said = await waitFor(() => {
      const words = Array.from(document.querySelectorAll<HTMLElement>('.expression-arg-required')).map(
        (word) => word.textContent?.trim()
      );
      expect(words.length).toBeGreaterThan(0);
      return words;
    });
    expect(new Set(said)).toEqual(new Set(['Required · not set']));
    expect(document.body.textContent).not.toContain('Required · add a value');
  },
};

export const FocusedEditing: Story = {
  ...WithComplexValue,
  parameters: {
    ...WithComplexValue.parameters,
    docs: {
      description: {
        story:
          'Renders the nested expression tree, hovers a card and clicks its fullscreen action — the focused-editing modal opens over that subtree.',
      },
    },
  },
  play: async (args) => {
    await WithComplexValue.play!(args);
    await userEvent.hover(document.querySelectorAll('.expression')[0]);
    await sleep(500);
    await clickSelector('.expression-item-fullscreen', 3);
    await waitForText('Focused editing');
  },
};

/**
 * Ported from the IDE `WithArgWithAllowedValues`: a FRESH op-select of
 * `Matches Regular Expression`, whose third arg ("Regex Options") carries
 * `element_allowed_values`. The IDE play only selects and settles; here we
 * also assert the allowed-values operand actually paints — the regression
 * this family guards (a value-less fresh op-select must render its operands).
 */
/** How far a computed color is from a grey: the spread of its channels (0 for a grey, large for a red or a purple). */
const colorfulness = (color: string): number => {
  const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+/g) || []).map(Number);
  return a === 0 ? 0 : Math.max(r, g, b) - Math.min(r, g, b);
};

export const WithArgWithAllowedValues: Story = {
  args: {
    returnType: ['bool'],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders an empty ExpressionBuilder and selects "Matches Regular Expression" — the third operand ("Regex options") carries element_allowed_values and renders the "Select one or more" picker. Calm, as the calm form: the catalog\'s Title Case operand names said in sentence case with no "[Text]" type tag, a neutral card with no red frame, the empty required String value saying "Required · add a value" quietly on itself, "And" / "Or" as words rather than capitals, and no blue on the chosen operation or purple on the template picker.',
      },
    },
  },
  play: async (args) => {
    await Default.play!(args);

    await selectOperation('Select operation', 'Matches Regular Expression');

    await waitForText('Regex options');
    await waitForText('Select one or more:');

    // the expression builder is calm
    const names = Array.from(document.querySelectorAll<HTMLElement>('.expression-arg-label'));
    await expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      // not forced into capitals, and no "[Text]" type tag written as code after the name
      await expect(getComputedStyle(name).textTransform).not.toBe('uppercase');
      await expect(name.textContent).not.toContain('[');
    }
    // the catalog's Title Case names said in sentence case
    await expect(
      Array.from(document.querySelectorAll<HTMLElement>('.expression-arg-name')).map(
        (name) => name.textContent
      )
    ).toEqual(['String value', 'Regular expression', 'Regex options']);
    // the actions that join a condition are words in sentence case, not capitals
    for (const [selector, word] of [
      ['.expression-and', 'And'],
      ['.expression-or', 'Or'],
    ] as const) {
      const join = document.querySelector<HTMLElement>(selector)!;
      await expect(join.textContent?.trim()).toBe(word);
      // drawn as written: nothing in the button turns the word into capitals
      await expect(
        [join, ...Array.from(join.querySelectorAll<HTMLElement>('*'))].some(
          (part) => getComputedStyle(part).textTransform === 'uppercase'
        )
      ).toBe(false);
    }
    // what an operand lacks, on the operand, in the calm form's words - not a red note under the card
    await waitFor(() =>
      expect(document.querySelector('.expression-arg-required')?.textContent?.trim()).toBe(
        'Required · add a value'
      )
    );
    await expect(document.body.textContent).not.toContain('Enter a value for');
    // a neutral card: no red frame
    const card = document.querySelector<HTMLElement>('.expression')!;
    await expect(colorfulness(getComputedStyle(card).borderTopColor)).toBeLessThanOrEqual(12);
    // no blue on the chosen operation, no purple on the template picker: neither is a filter, an AI or Qonsole
    const operation = document.querySelector<HTMLElement>('.expression-operator-selector')!;
    await expect(colorfulness(getComputedStyle(operation).backgroundColor)).toBeLessThanOrEqual(12);
    for (const picker of Array.from(document.querySelectorAll<HTMLElement>('.template-selector'))) {
      await expect(colorfulness(getComputedStyle(picker).color)).toBeLessThanOrEqual(24);
      await expect(colorfulness(getComputedStyle(picker).backgroundColor)).toBeLessThanOrEqual(12);
    }
  },
};

export const WithIntType: Story = {
  args: {
    type: 'int',
    value: {
      value: {
        exp: '>=',
        args: [
          { type: 'int', value: '$local:input' },
          { type: 'int', value: 20 },
        ],
      },
    },
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithSimpleValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the ExpressionBuilder with an int-typed >= expression comparing $local:input to 20 — the operands render as Number fields inside the expression card.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
  },
};

/**
 * Ported from the IDE `ArgsChangeWhenOperatorChanges`: a valued
 * `String Contains` switches to a regex op and the argument row re-shapes —
 * the string args carry over (exact richtext/string matches) and the new
 * "Regex Options" allowed-values arg appears. Adaptation: the IDE switches to
 * `Does Not Match Regular Expression`; the fixture ships only the positive
 * `Matches Regular Expression`, which exercises the same arg-reshape path.
 */
export const ArgsChangeWhenOperatorChanges: Story = {
  ...WithSimpleValue,
  parameters: {
    ...WithSimpleValue.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithArgWithAllowedValues`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the seeded "String Contains" expression, then switches the operation to "Matches Regular Expression" — the string operands carry over and the new "Regex Options" allowed-values operand appears.',
      },
    },
  },
  play: async () => {
    // Both string operands of the seeded `contains` render as textareas.
    await waitFor(
      () => expect(document.querySelectorAll('.expression .reqore-textarea')).toHaveLength(2),
      { timeout: 10000 }
    );

    await selectOperation('String Contains', 'Matches Regular Expression');

    await waitForText('Regex options');
  },
};

export const NewGroupsCanBeCreated: Story = {
  args: {
    ...WithSimpleValue.args,
    returnType: ['bool'],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the seeded "String Contains" expression, then clicks the AND and OR add-group actions — the tree grows from 1 to 3 expression cards as new grouping levels are added.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });

    await fireEvent.click(document.querySelector('.expression-and')!);
    await waitFor(() => expect(expressionCount()).toBe(2), { timeout: 10000 });

    await fireEvent.click(document.querySelector('.expression-or')!);
    await waitFor(() => expect(expressionCount()).toBe(3), { timeout: 10000 });
  },
};

export const GroupsCanBeDeleted: Story = {
  ...WithComplexValue,
  parameters: {
    ...WithComplexValue.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithComplexValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the nested expression tree (6 cards) and removes one group — the tree shrinks to 5 cards after the delete.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(6), { timeout: 10000 });

    await sleep(1000);

    await userEvent.hover(document.querySelectorAll('.expression')[1]);
    await sleep(300);
    await fireEvent.click(document.querySelectorAll('.expression-group-remove')[0]);

    await waitFor(() => expect(expressionCount()).toBe(5), { timeout: 10000 });
  },
};

/**
 * The `extraActions` seam — how the IDE restores its AI-assist button when it
 * adopts this builder (Phase E). The factory runs per expression card and
 * receives that card's `selectedExpression`, exactly the context the host's
 * inline `AiAssistanceAction({ context: selectedExpression })` captured.
 */
export const WithInjectedExtraActions: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the nested expression tree with an extraActions factory that injects an AI-assist button per card. Hovering an expression reveals the injected action alongside the built-in ones.',
      },
    },
  },
  args: {
    ...WithComplexValue.args,
    extraActions: ({ selectedExpression }) => [
      {
        icon: 'MagicLine',
        className: 'expression-ai-assist',
        tooltip: `AI assistance for ${selectedExpression?.display_name ?? 'this expression'}`,
        show: 'hover',
        size: 'tiny',
        fixed: true,
        onClick: fn(),
      },
    ],
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(6), { timeout: 10000 });

    // Hover actions mount on hover (same pattern as the host's own tests).
    await userEvent.hover(document.querySelectorAll('.expression')[0]);
    await waitFor(() =>
      expect(document.querySelector('.expression-ai-assist')).toBeInTheDocument()
    );
  },
};

// --- Variable-arguments family ----------------------------------------------
// Ported from the IDE `ExpressionWithIntReturnType` / `VariableArguments*`.
// Adaptation: the offline `+` (Addition) fixture entry stands in for the live
// catalogue's `+`. With 4 args (2 `$local:` templates + 2 int literals) the
// first arg renders inline and the 3 "rest" args each get a remove button, so
// `.expression-remove-arg` starts at 3 and the templates render two
// `.template-remove` chips.

/** Base: a `+` (Addition) varargs expression with four int operands. */
export const ExpressionWithIntReturnType: Story = {
  args: {
    type: 'int',
    returnType: 'int',
    value: {
      value: {
        exp: '+',
        args: [
          { type: 'int', value: '$local:id' },
          { type: 'int', value: 20 },
          { type: 'int', value: '$local:time' },
          { type: 'int', value: 10 },
        ],
      },
      is_expression: true,
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the ExpressionBuilder with a "+" (Addition) varargs expression holding four int operands — every operand, the first included, exposes a remove-argument button.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    // Four operands → four remove-argument buttons; only the last one left
    // could not be removed.
    await waitFor(() => expect(removeArgCount()).toBe(4), { timeout: 10000 });
  },
};

/** Remove one variable argument — the remove-arg count drops from 4 to 3. */
export const VariableArgumentsCanBeRemoved: Story = {
  ...ExpressionWithIntReturnType,
  parameters: {
    ...ExpressionWithIntReturnType.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ExpressionWithIntReturnType`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "+" varargs expression and clicks one remove-argument button — one operand disappears and the remove-arg count drops from 4 to 3.',
      },
    },
  },
  play: async (args) => {
    await ExpressionWithIntReturnType.play!(args);

    await fireEvent.click(document.querySelector('.expression-remove-arg')!);

    await waitFor(() => expect(removeArgCount()).toBe(3), { timeout: 10000 });
  },
};

/** Remove one then add one back — the count returns to 4. */
export const VariableArgumentsCanBeAdded: Story = {
  ...ExpressionWithIntReturnType,
  parameters: {
    ...ExpressionWithIntReturnType.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AddValueSlot`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "+" varargs expression, removes one operand and then adds one back through the "Add value" slot after the last operand — the remove-arg count moves 4 → 3 → 4.',
      },
    },
  },
  play: async (args) => {
    await ExpressionWithIntReturnType.play!(args);

    await fireEvent.click(document.querySelector('.expression-remove-arg')!);
    await waitFor(() => expect(removeArgCount()).toBe(3), { timeout: 10000 });

    await fireEvent.click(document.querySelector('.expression-add-arg')!);
    await waitFor(() => expect(removeArgCount()).toBe(4), { timeout: 10000 });
  },
};

// --- Varargs reorder family -------------------------------------------------
// Toolkit-only (no IDE counterpart): a varargs expression lets the user move
// its operands. `reorder` picks the surface — the field's ⋮ menu by default,
// a drag grip and/or a position dropdown on request. Seeded on `concat` so
// the operand order is readable.

const CONCAT_OPERANDS = ['first', 'second', 'third'];
const OPERAND_LITERALS = [...CONCAT_OPERANDS, 'plain', '$local:some-richtext'];

/**
 * What an operand field holds. A text operand is edited in the chip editor
 * (these stories offer templates), so it is read from the editable field; a
 * template chip in it shows the name these stories' templates give the
 * reference ("Richtext Template"), read back as the reference it names.
 */
const readOperand = (field: HTMLElement): string => {
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    return field.value;
  }
  const shown = (field.textContent ?? '').replace(/\uFEFF/g, '').trim();
  return (
    OPERAND_LITERALS.find(
      (literal) => literal === shown || templateChipLabel(localTemplates as never, literal) === shown
    ) ?? shown
  );
};

/** Every operand editor's text, in DOM order (no number or position inputs). */
const operandTexts = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>('.expression textarea, .expression [contenteditable="true"]')
  ).map(readOperand);

/** Seeded operand values in DOM order — only the seeded ones, so stray fields don't count. */
const operandValues = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      '.expression textarea, .expression input, .expression [contenteditable="true"]'
    )
  )
    .map(readOperand)
    .filter((value) => OPERAND_LITERALS.includes(value));

const count = (selector: string) => document.querySelectorAll(selector).length;

/** Open the `⋮` menu of the nth operand field and expand its "Move argument" section. */
const openMoveMenu = async (nth: number) => {
  await clickSelector('.template-more', nth);
  await waitForText('Move argument');
  // The section's className lands on its toggle button.
  await clickSelector('.template-menu-actions');
};

/** Open the `⋮` menu of the nth operand field. */
const openFieldMenu = (nth: number) => clickSelector('.template-more', nth);

const waitForOrder = (order: string[]) =>
  waitFor(() => expect(operandValues()).toEqual(order), { timeout: 10000 });

const expectReportedOrder = (context: { args: { onChange?: unknown } }, order: string[]) =>
  expect(context.args.onChange).toHaveBeenLastCalledWith(
    expect.objectContaining({
      value: expect.objectContaining({
        exp: 'concat',
        args: order.map((value) => ({ type: 'string', value })),
      }),
    })
  );

const concatArgs: Story['args'] = {
  type: 'string',
  returnType: 'string',
  value: {
    value: {
      exp: 'concat',
      args: CONCAT_OPERANDS.map((value) => ({ type: 'string', value })),
    },
    is_expression: true,
  },
};

/** Base: a `concat` varargs expression with three string operands, default reorder surfaces. */
export const ConcatExpression: Story = {
  args: concatArgs,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a "concat" varargs expression with three string operands ("first", "second", "third"), each edited in the chip editor a string field with templates now uses — a contenteditable box rather than a textarea, so a template reference in an operand reads as its name. By default each operand gets a drag grip and a "Move argument" section in its ⋮ menu — opened and expanded here on the second operand to show "Move before / after / to start / to end" and, at three operands, a "Move to position" caption with a single "2nd" position dropdown beside it, opened to show 1st / 2nd / 3rd.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(removeArgCount()).toBe(3);
    expect(count('.expression-arg-drag-handle')).toBe(3);
    expect(count('.expression-arg-position')).toBe(0);

    await openMoveMenu(1);
    await waitForText('Move before');
    expect(count('.expression-arg-move-after')).toBe(1);
    expect(count('.expression-arg-move-start')).toBe(1);
    expect(count('.expression-arg-move-end')).toBe(1);
    expect(count('.expression-arg-move-to')).toBe(1);
    // Three operands: one position dropdown — no segments, no typed field, no "More".
    expect(count('.expression-arg-move-to-picker')).toBe(1);
    expect(count('.expression-arg-move-to-input')).toBe(0);
    expect(count('.expression-arg-move-to-more')).toBe(0);
    // Open the picker so the capture shows its three positions.
    await clickSelector('.expression-arg-move-to-picker');
    await waitForText('3rd');
  },
};

const LONG_OPERANDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];

/** Seven operands: the strip grows a typed field and a "More" list past the four segments. */
export const ReorderLongConcat: Story = {
  args: {
    ...concatArgs,
    value: {
      value: {
        exp: 'concat',
        args: LONG_OPERANDS.map((value) => ({ type: 'string', value })),
      },
      is_expression: true,
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a seven-operand "concat": typing 6 and Enter into the second operand\'s "Move to position" field moves it to sixth, "More → 7th" moves it last, and the menu is then reopened on that operand with "Move argument" expanded and "More" open — the strip shows the segments 1–4, the number field for 5–7 with its arrow, and the list 5th / 6th / 7th with 7th (the current position) disabled. Each string operand is edited in the chip editor a field with templates now uses — a contenteditable box rather than a textarea, which is why the operand boxes are narrower than they were.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitFor(() => expect(count('.expression-arg-drag-handle')).toBe(7), { timeout: 10000 });

    await openMoveMenu(1);
    await waitForText('Move to position');
    expect(count('.expression-arg-move-to-4')).toBe(1);
    expect(count('.expression-arg-move-to-input')).toBe(1);
    expect(count('.expression-arg-move-to-more')).toBe(1);

    // change + keyDown rather than `userEvent.type`: the typing helper also
    // emits hover events, which React bubbles through the popover's portal to
    // the panel and raises its floating "Wrap" layer over the capture.
    const field = document.querySelector<HTMLInputElement>('.expression-arg-move-to-input')!;
    await fireEvent.change(field, { target: { value: '6' } });
    await fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(
      () =>
        expect(operandTexts()).toEqual(['first', 'third', 'fourth', 'fifth', 'sixth', 'second', 'seventh']),
      { timeout: 10000 }
    );

    await openMoveMenu(5);
    await waitForText('Move to position');
    await clickSelector('.expression-arg-move-to-more');
    await waitForText('7th');
    await clickSelector('.expression-arg-move-to-7');
    await waitFor(
      () =>
        expect(operandTexts()).toEqual(['first', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'second']),
      { timeout: 10000 }
    );
    expect(context.args.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({
          args: ['first', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'second'].map(
            (value) => ({ type: 'string', value })
          ),
        }),
      })
    );

    // Leave the strip and its "More" list on screen for the capture.
    await openMoveMenu(6);
    await waitForText('Move to position');
    await clickSelector('.expression-arg-move-to-more');
    await waitForText('5th');
    // A remounted operand refetches the expression catalogue; the "Use
    // Expression" row is a skeleton until that settles, so wait it out.
    await waitFor(() => expect(count('.reqore-skeleton')).toBe(0), { timeout: 30000 });
  },
};

/** `reorder: ['overflowMenu']` — "Move to start", "Move after", then "Move to position". */
export const ReorderViaOverflowMenu: Story = {
  args: { ...concatArgs, reorder: ['overflowMenu'] },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ExpressionWithIntReturnType`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression with only the ⋮ menu surface (no grip) and reorders it through the "Move argument" section: "Move to start" on the third operand, "Move after" on the operand that is now second, then "3rd" from the "Move to position" dropdown on the first — the order goes first/second/third → third/first/second → third/second/first → second/first/third, each move closes its menu, and onChange reports the reordered args. Each string operand is edited in the chip editor a field with templates now uses — a contenteditable box rather than a textarea, which is why the operand boxes are narrower than they were.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(count('.expression-arg-drag-handle')).toBe(0);

    await openMoveMenu(2);
    await waitForText('Move to start');
    await clickSelector('.expression-arg-move-start');
    await waitForOrder(['third', 'first', 'second']);
    // A move closes the menu it came from.
    await waitFor(() => expect(count('.expression-arg-move-start')).toBe(0), { timeout: 10000 });

    await openMoveMenu(1);
    await waitForText('Move after');
    await clickSelector('.expression-arg-move-after');
    await waitForOrder(['third', 'second', 'first']);

    await openMoveMenu(0);
    await waitForText('Move to position');
    await clickSelector('.expression-arg-move-to-picker');
    await waitForText('3rd');
    await clickSelector('.expression-arg-move-to-3');
    await waitForOrder(['second', 'first', 'third']);

    expectReportedOrder(context, ['second', 'first', 'third']);
  },
};

/** `reorder: ['dragHandle']` — a grip before each operand, no menu rows. */
export const ReorderViaDragHandle: Story = {
  args: { ...concatArgs, reorder: ['dragHandle'] },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ExpressionWithIntReturnType`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression with a drag grip before each operand and no "Move argument" section in the ⋮ menu. Dragging the third operand onto the first puts it first — the order becomes third/first/second. Each string operand is edited in the chip editor a field with templates now uses — a contenteditable box rather than a textarea, which is why the operand boxes are narrower than they were.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(count('.expression-arg-drag-handle')).toBe(3);
    expect(count('.expression-arg-position')).toBe(0);

    await openFieldMenu(1);
    await waitForText('Use template');
    expect(count('.template-menu-actions')).toBe(0);

    const handles = document.querySelectorAll('.expression-arg-drag-handle');
    const target = handles[0].closest('.expression-arg')!;
    expect(handles[2].getAttribute('draggable')).toBe('true');
    await fireEvent.dragStart(handles[2]);
    await fireEvent.dragOver(target);
    await fireEvent.drop(target);
    await fireEvent.dragEnd(handles[2]);

    await waitForOrder(['third', 'first', 'second']);
    expectReportedOrder(context, ['third', 'first', 'second']);
  },
};

// --- Add value slot ---------------------------------------------------------
// A varargs expression adds its next operand through a dashed slot rendered
// after the last one, where the value will appear — not through a header
// icon. Keyed on `concat` so the label reads "Add value".

const addSlot = () => document.querySelector<HTMLButtonElement>('.expression-add-arg');

/** The slot is the last thing in the operand row, and clicking it adds a focused, empty operand. */
export const AddValueSlot: Story = {
  args: concatArgs,
  parameters: {
    docs: {
      description: {
        story:
          'Renders the "concat" expression with the dashed "Add value" slot after the third operand — the only add control, no header icon. Clicking it appends a fourth, empty operand that takes focus, the slot moves after it, and onChange reports four args. The new operand\'s template list stays closed until its picker is clicked, and then it opens, neutral: no purple surface, crumb, highlighted row or search edge.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);

    const slot = addSlot()!;
    expect(slot.textContent).toContain('Add value');
    expect(slot).toBeEnabled();
    // Last in the operand group, after every operand.
    expect(slot.nextElementSibling).toBeNull();
    expect(count('.expression-arg')).toBe(3);
    expect(document.querySelector('.reqore-panel-title .expression-add-arg')).toBeNull();

    await fireEvent.click(slot);

    await waitFor(() => expect(count('.expression-arg')).toBe(4), { timeout: 10000 });
    const operands = document.querySelectorAll<HTMLElement>('.expression-arg');
    const added = operands[operands.length - 1];
    /* The new operand takes the focus itself. It has no type yet, so nothing to type into: its first control
       is its template picker, a list that opens when it is focused, and adding a value is not asking for that
       list. It stays closed until the picker is used. */
    await waitFor(() => expect(document.activeElement).toBe(added), { timeout: 10000 });
    expect(document.querySelector('.reqore-popover-content')).toBeNull();
    // Still after the last operand.
    expect(addSlot()!.nextElementSibling).toBeNull();
    expect(context.args.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({
          exp: 'concat',
          args: expect.arrayContaining([
            ...CONCAT_OPERANDS.map((value) => ({ type: 'string', value })),
          ]),
        }),
      })
    );
    const reported = (context.args.onChange as ReturnType<typeof fn>).mock.lastCall?.[0];
    expect(reported.value.args).toHaveLength(4);
    expect(document.querySelector('.reqore-popover-content')).toBeNull();

    // The list opens when it is asked for.
    await userEvent.click(added.querySelector<HTMLElement>('.template-selector')!);
    await waitFor(() => expect(document.querySelector('.reqore-popover-content')).toBeTruthy(), {
      timeout: 10000,
    });

    /* Neutral, as every list of values in the calm look: purple is for an AI or Qonsole action, and the open list
       was purple - its surface, the "Templates" crumb, the row under the pointer and the search box's edge (Qlip
       build 482). A row's kind chip keeps the color of what it is. */
    const picker = await waitFor(() => {
      const element = document.querySelector<HTMLElement>('.template-picker');
      expect(element?.querySelector('.template-picker-row')).toBeTruthy();
      return element!;
    });
    const surfaces = [
      picker,
      ...Array.from(picker.querySelectorAll<HTMLElement>('.template-picker-crumb, .template-picker-row')),
    ];
    await userEvent.hover(picker.querySelector<HTMLElement>('.template-picker-row')!);
    for (const surface of surfaces) {
      await expect(colorfulness(getComputedStyle(surface).backgroundColor)).toBeLessThanOrEqual(12);
    }
    for (const search of Array.from(picker.querySelectorAll<HTMLElement>('input'))) {
      const box = search.closest<HTMLElement>('.reqore-input') ?? search;
      for (const edge of [getComputedStyle(box).borderTopColor, getComputedStyle(search).borderTopColor]) {
        await expect(colorfulness(edge)).toBeLessThanOrEqual(24);
      }
    }
  },
};

/** An incomplete expression keeps the slot visible but disabled, saying why. */
export const AddValueSlotWhileIncomplete: Story = {
  args: {
    ...concatArgs,
    value: {
      value: {
        exp: 'concat',
        args: [
          { type: 'string', value: 'first' },
          { type: 'string', value: 'second' },
          { type: 'string' },
        ],
      },
      is_expression: true,
    },
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AddValueSlot`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression with its third operand still empty — the "Add value" slot stays where it is but is disabled, and its tooltip says to fill in the current values first.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitFor(() => expect(addSlot()).toBeDisabled(), { timeout: 10000 });
    expect(count('.expression-arg')).toBe(3);
  },
};

/** The slot is also the "move to end" drop target for the drag grip. */
export const AddValueSlotDropToEnd: Story = {
  args: { ...concatArgs, reorder: ['dragHandle'] },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ExpressionWithIntReturnType`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression with drag grips and drops the first operand onto the "Add value" slot — the operand moves to the end, so the order becomes second/third/first, and onChange reports it.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);

    const handles = document.querySelectorAll('.expression-arg-drag-handle');
    const slot = addSlot()!;
    await fireEvent.dragStart(handles[0]);
    await fireEvent.dragOver(slot);
    await fireEvent.drop(slot);
    await fireEvent.dragEnd(handles[0]);

    await waitForOrder(['second', 'third', 'first']);
    expectReportedOrder(context, ['second', 'third', 'first']);
    expect(count('.expression-arg')).toBe(3);
  },
};

/** On a phone the operands stack, and the slot is simply the last row. */
export const AddValueSlotOnPhone: Story = {
  args: concatArgs,
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'Renders the phone presentation of the "concat" expression — the operands stack into a column and the "Add value" slot becomes a full-width row under them, with the plus and label centered.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    const slot = addSlot()!;
    expect(slot).toBeEnabled();
    expect(slot.nextElementSibling).toBeNull();
  },
};

/**
 * The expression panels, nested or not, that reach past the box of the one they are nested in: none
 * should. A nested expression is indented; at its full width the indent pushed its right edge - and the
 * actions that float above it on hover - past its parent, and past a narrow screen's edge.
 */
const panelsPastTheirParent = () =>
  [...document.querySelectorAll<HTMLElement>('.expression, .reqore-panel')]
    .filter((panel) => panel.getBoundingClientRect().width > 0)
    .map((panel) => {
      const parent = panel.parentElement!.getBoundingClientRect();
      const box = panel.getBoundingClientRect();
      return { panel: panel.className.split(' ').pop(), over: Math.round(box.right - parent.right) };
    })
    .filter(({ over }) => over > 0);

/** The controls of an expression's title (its operation, its actions) that reach past its panel: none should. */
const titlesPastTheirPanel = () =>
  [...document.querySelectorAll<HTMLElement>('.expression')].flatMap((panel) => {
    const box = panel.getBoundingClientRect();
    return [...panel.querySelectorAll<HTMLElement>('.expression-operator-selector, .reqore-panel-title button')]
      .filter((control) => control.closest('.expression') === panel && control.getBoundingClientRect().width > 0)
      .map((control) => Math.round(control.getBoundingClientRect().right - box.right))
      .filter((over) => over > 0);
  });

/** The column a 320px screen leaves the condition, and narrower ones a form's indents leave it. */
const NARROW_COLUMNS = [320, 280, 240, 200, 186];

/**
 * The order's fields, for the narrow-column stories: the operands refer to them, and a field picker
 * whose value is not among its templates has nothing to offer - it is drawn disabled, and the operand
 * reads as read-only.
 */
const orderTemplates = {
  label: 'Order',
  items: [
    {
      label: 'Order',
      badge: 'Order',
      items: [
        { label: 'Quantity', badge: 'int', value: '$local:quantity' },
        { label: 'Price', badge: 'int', value: '$local:price' },
      ],
    },
  ],
} as any;

/** A comparison with the longest operation name nested in an "AND" group, in a column it can narrow. */
export const NestedFitsNarrowColumn: Story = {
  args: {
    localTemplates: orderTemplates,
    value: {
      is_expression: true,
      value: {
        exp: '&&',
        args: [
          {
            is_expression: true,
            value: {
              exp: '>=',
              args: [
                { type: 'int', value: '$local:quantity' },
                { type: 'int', value: 100 },
              ],
            },
          },
          {
            is_expression: true,
            value: {
              exp: '>=',
              args: [
                { type: 'int', value: '$local:price' },
                { type: 'int', value: 5 },
              ],
            },
          },
        ],
      },
    },
  },
  decorators: [
    (Story) => (
      <div className='narrow-column' style={{ width: NARROW_COLUMNS[0], maxWidth: '100%' }}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    qlip: { viewport: { width: 320, height: 800 } },
    docs: {
      description: {
        story:
          'Renders two "Logical Greater Than Or Equal" comparisons nested in an "AND" group, in a column narrowed from 320px to 186px - what a 320px screen leaves a condition in a form - and shown at 186px: each nested expression is indented and stays inside the group, its operation name shortened to fit, so the actions that float above it on hover stay on the screen.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(expressionCount()).toBe(2), { timeout: 10000 });
    // editable: every control of the operands can be used (a field picker with nothing to offer is disabled)
    expect(
      [...canvasElement.querySelectorAll<HTMLButtonElement>('.expression-arg button')].filter((b) => b.disabled).map((b) => b.textContent)
    ).toEqual([]);
    const column = canvasElement.querySelector('.narrow-column') as HTMLElement;
    // as narrow as a 320px screen leaves the condition, and narrower
    for (const width of NARROW_COLUMNS) {
      column.style.width = `${width}px`;
      await waitFor(
        () =>
          expect({ width, past: panelsPastTheirParent(), titles: titlesPastTheirPanel() }).toEqual({
            width,
            past: [],
            titles: [],
          }),
        { timeout: 10000 }
      );
      // the operation stays readable: named in full in a 320px column, and shortened, not crushed, below
      const selector = canvasElement.querySelector('.expression .expression-operator-selector') as HTMLElement;
      const name = selector.querySelector('.reqore-button-text-content') as HTMLElement;
      const shown = { width, selector: Math.round(selector.getBoundingClientRect().width) >= 60, full: name.scrollWidth <= name.clientWidth + 1 };
      expect(shown).toEqual({ width, selector: true, full: width === NARROW_COLUMNS[0] ? true : shown.full });
    }
  },
};

/**
 * The controls of the operands (a value or a field, its clear button, its `⋮` menu) that reach past their
 * operand's row, or a row past its expression: none should, or a control is cut off or hangs outside.
 */
const operandControlsPastTheirRow = () =>
  [...document.querySelectorAll<HTMLElement>('.expression-arg')].flatMap((row) => {
    const box = row.getBoundingClientRect();
    const panel = (row.closest('.expression') as HTMLElement).getBoundingClientRect();
    const right = Math.min(box.right, panel.right);
    return [...row.querySelectorAll<HTMLElement>('button, input, .reqore-tag')]
      .filter((control) => control.closest('.expression-arg') === row && control.getBoundingClientRect().width > 0)
      .map((control) => ({
        control: control.className.split(' ').filter((c) => !/^sc-/.test(c)).pop() ?? control.tagName,
        over: Math.round(control.getBoundingClientRect().right - right),
      }))
      .filter(({ over }) => over > 0);
  });

/** The same condition's operands - a field and a number each - in a column narrowed to 186px. */
export const OperandsFitNarrowColumn: Story = {
  args: NestedFitsNarrowColumn.args,
  decorators: NestedFitsNarrowColumn.decorators,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `NestedFitsNarrowColumn`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the nested "AND" condition in a column narrowed from 320px to 186px - what a 320px screen leaves a condition in a form - and shown at 186px: each operand\'s value or field, its clear button and its ⋮ menu stay inside the operand\'s row, the field shortened to fit.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(expressionCount()).toBe(2), { timeout: 10000 });
    // editable: the operands' controls are all usable, so their narrow layout is the editing one
    expect(
      [...canvasElement.querySelectorAll<HTMLButtonElement>('.expression-arg button')].filter((b) => b.disabled).map((b) => b.textContent)
    ).toEqual([]);
    const column = canvasElement.querySelector('.narrow-column') as HTMLElement;
    for (const width of NARROW_COLUMNS) {
      column.style.width = `${width}px`;
      await waitFor(
        () => expect({ width, past: operandControlsPastTheirRow() }).toEqual({ width, past: [] }),
        { timeout: 10000 }
      );
    }
  },
};

/**
 * On a phone the remove action leaves the operand row for its ⋮ menu. The play
 * runs at the runner's desktop viewport, where the inline buttons are the
 * route, and leaves the second operand's menu open; the capture, taken at
 * phone width, shows that menu with "Remove value" as its last row and no
 * remove button beside any field.
 */
export const RemoveValueOnPhone: Story = {
  args: concatArgs,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ReorderOnPhone`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the phone presentation of the "concat" expression with the second operand\'s ⋮ menu open — the operand row has no remove button; "Remove value" is the last row of the menu, after a divider, and the "Add value" slot is the full-width row under the operands.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    // Desktop viewport during play: every operand removes inline.
    expect(count('.expression-remove-arg')).toBe(3);
    await openFieldMenu(1);
    await waitForText('Use template');
  },
};

/** The first operand goes like any other; the last one left has no remove. */
export const FirstValueCanBeRemoved: Story = {
  args: concatArgs,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ExpressionWithIntReturnType`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression and removes the first operand, then the first again — the order goes first/second/third → second/third → third, onChange reports each step, and the last operand left carries no remove button.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(count('.expression-remove-arg')).toBe(3);

    await clickSelector('.expression-remove-arg', 0);
    await waitForOrder(['second', 'third']);
    expectReportedOrder(context, ['second', 'third']);
    expect(count('.expression-remove-arg')).toBe(2);

    await clickSelector('.expression-remove-arg', 0);
    await waitForOrder(['third']);
    expectReportedOrder(context, ['third']);
    expect(count('.expression-remove-arg')).toBe(0);
  },
};

/** Read-only: no slot, nothing to add. */
export const AddValueSlotReadOnly: Story = {
  args: { ...concatArgs, readOnly: true },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Readonly`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression read-only — the three operands are shown and the "Add value" slot is absent.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(addSlot()).toBeNull();
  },
};

/** The reference chips in the operands' fields drawn narrower than what they hold - their icon or × cut off. */
const operandChipsCut = () =>
  [...document.querySelectorAll<HTMLElement>('.expression-arg .reqore-tag')]
    .filter((chip) => chip.scrollWidth > chip.clientWidth + 1)
    .map((chip) => chip.textContent?.trim());

/** A template operand moved past a literal: each field shows the operand now in its slot. */
export const ReorderKeepsTemplateOperand: Story = {
  args: {
    ...concatArgs,
    value: {
      value: {
        exp: 'concat',
        args: [
          { type: 'string', value: '$local:some-richtext' },
          { type: 'string', value: 'plain' },
        ],
      },
      is_expression: true,
    },
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ExpressionWithIntReturnType`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a "concat" (default surfaces: grip and ⋮ menu) whose first operand is the template reference "$local:some-richtext" and whose second is the literal "plain". "Move to end" on the template operand swaps them — the literal now sits first and the reference second, each in its own field, and nothing shows the reference twice. The reference\'s chip is whole in its field in either slot: in a row with room, a field is as wide as what it holds.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(['$local:some-richtext', 'plain']);
    // the reference's chip is whole: its field is not held at 150px when what it holds is wider
    await waitFor(() => expect(operandChipsCut()).toEqual([]), { timeout: 10000 });

    await openMoveMenu(0);
    await waitForText('Move to end');
    await clickSelector('.expression-arg-move-end');

    // Without remounting the slots, slot 0 would keep its template state and
    // still show the reference while the literal showed nowhere.
    await waitForOrder(['plain', '$local:some-richtext']);
    await waitFor(() => expect(operandChipsCut()).toEqual([]), { timeout: 10000 });
    expect(context.args.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: expect.objectContaining({
          exp: 'concat',
          args: [
            { type: 'string', value: 'plain' },
            { type: 'string', value: '$local:some-richtext' },
          ],
        }),
      })
    );
  },
};

/** `reorder: ['positionPicker']` — an ordinal dropdown before each operand. */
export const ReorderViaPositionPicker: Story = {
  args: { ...concatArgs, reorder: ['positionPicker'] },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the "concat" expression with each operand\'s position ("1st", "2nd", "3rd") as a dropdown before its field. Picking "1st" on the third operand moves it to the front — the order becomes third/first/second. Each string operand is edited in the chip editor a field with templates now uses — a contenteditable box rather than a textarea, which is why the operand boxes are narrower than they were.',
      },
    },
  },
  play: async (context) => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(count('.expression-arg-position')).toBe(3);
    expect(count('.expression-arg-drag-handle')).toBe(0);

    await clickSelector('.expression-arg-position', 2);
    // The open list adds a second "1st" — the first is the first operand's own trigger.
    await waitFor(() => expect(within(document.body).queryAllByText('1st').length).toBe(2), {
      timeout: 10000,
    });
    const items = within(document.body).queryAllByText('1st');
    await fireEvent.click(items[items.length - 1]);

    await waitForOrder(['third', 'first', 'second']);
    expectReportedOrder(context, ['third', 'first', 'second']);
  },
};

/** Every surface at once. */
export const ReorderAllSurfaces: Story = {
  args: { ...concatArgs, reorder: ['overflowMenu', 'dragHandle', 'positionPicker'] },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ConcatExpression`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression with every reorder surface at once — a drag grip and a position dropdown before each operand, plus the "Move argument" section in the ⋮ menu, opened and expanded on the second operand. Each string operand is edited in the chip editor a field with templates now uses — a contenteditable box rather than a textarea, which is why the operand boxes are narrower than they were.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(count('.expression-arg-drag-handle')).toBe(3);
    expect(count('.expression-arg-position')).toBe(3);

    await openMoveMenu(1);
    await waitForText('Move before');
  },
};

/** `reorder: false` — nothing but the remove buttons. */
export const ReorderDisabled: Story = {
  args: { ...concatArgs, reorder: false },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ConcatExpression`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the "concat" expression with reordering turned off — no grip, no position dropdown, and the ⋮ menu (opened on the second operand) has no "Move argument" section; only the remove buttons remain. Each string operand is edited in the chip editor a field with templates now uses — a contenteditable box rather than a textarea, which is why the operand boxes are narrower than they were.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForOrder(CONCAT_OPERANDS);
    expect(removeArgCount()).toBe(3);
    expect(count('.expression-arg-drag-handle')).toBe(0);
    expect(count('.expression-arg-position')).toBe(0);

    await openFieldMenu(1);
    await waitForText('Use template');
    expect(count('.template-menu-actions')).toBe(0);
  },
};

/** Phone width: the operands stack, the ⋮ menu still carries the move rows. */
export const ReorderOnPhone: Story = {
  args: { ...concatArgs, reorder: ['overflowMenu', 'dragHandle', 'positionPicker'] },
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'Renders the phone presentation of the "concat" expression with every reorder surface — the operands stack into a column, each keeps its grip and position dropdown, and the ⋮ menu (opened and expanded on the second operand) still carries the "Move argument" section, so reordering needs no hover or drag. Each string operand is edited in the chip editor a field with templates now uses — a contenteditable box rather than a textarea, which is why the operand boxes are narrower than they were.',
      },
    },
  },
  play: ReorderAllSurfaces.play,
};

// --- Wrap / unwrap family ---------------------------------------------------
// Ported from the IDE `ExpressionCanBeWrapped` / `ExpressionCanBeUnwrapped`.
// Adaptations: (1) the offline `Convert to true or false` (base op) and `Join List
// Elements` (wrap target) fixture entries stand in for the live catalogue.
// (2) The IDE starts from an empty `Default` and *selects* the base op fresh;
// here a valued `convert-to-boolean` is *seeded* so the story stays focused
// on its actual subject — the wrap (and unwrap) interaction. (The historical
// "fresh op-select paints an empty card" blocker was the Select collection
// modal collapsing the card panel — fixed in `SelectFormField`; fresh
// selection is covered by `WithArgWithAllowedValues` above.)

/** A seeded `Convert to true or false` whose operand carries a template value. */
const seededConvert: IExpression = {
  is_expression: true,
  value: {
    exp: 'convert-to-boolean',
    args: [{ type: 'richtext', value: '$local:some-richtext' }],
  },
};

/** Wrap a seeded expression inside another op (Join List Elements). */
export const ExpressionCanBeWrapped: Story = {
  args: {
    returnType: ['string', 'int'],
    value: seededConvert,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a seeded "Convert to true or false" expression, hovers the card and picks "Join List Elements" from the Wrap picker — the outer op mounts and the original expression becomes its first operand. Its operand still names the template it holds ("Richtext Template").',
      },
    },
  },
  play: async ({ canvasElement }) => {
    // Seeded base op + its operand render.
    await waitFor(() => expect(expressionCount(canvasElement)).toBe(1), { timeout: 10000 });
    await waitForText('Value to convert', canvasElement);

    // Hover the card to reveal the floating "Wrap" picker, then wrap it in
    // `Join List Elements` — the wrapped op becomes its first operand and the
    // outer card shows "List To Join". The card count goes 1 → 2.
    await userEvent.hover(canvasElement.querySelectorAll('.expression')[0]);
    await sleep(500);
    await selectOperation('Wrap', 'Join List Elements', canvasElement.ownerDocument);
    await waitForText('List to join', canvasElement);
    await waitFor(() => expect(expressionCount(canvasElement)).toBe(2), { timeout: 10000 });
    // the template the operand holds keeps its name, though a text operand does not offer rich-text templates
    await waitFor(() =>
      expect(
        Array.from(canvasElement.querySelectorAll('.reqore-tag')).some((tag) =>
          tag.textContent?.includes('Richtext Template')
        )
      ).toBe(true)
    );
  },
};

/** Wrap, then unwrap — back to a single expression card. */
export const ExpressionCanBeUnwrapped: Story = {
  ...ExpressionCanBeWrapped,
  parameters: {
    ...ExpressionCanBeWrapped.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ExpressionCanBeWrapped`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the wrapped expression from ExpressionCanBeWrapped, then hovers and unwraps the outer op — the inner "Convert to true or false" survives and the outer wrapper is removed.',
      },
    },
  },
  play: async (args) => {
    await ExpressionCanBeWrapped.play!(args);

    // Unwrap the outer op (keep the child) — the `.expression-unwrap` action.
    await userEvent.hover(args.canvasElement.querySelectorAll('.expression')[0]);
    await sleep(500);
    // The card's actions are ReQore *floating* actions, so they are portalled out
    // of the canvas — this one lookup stays document-scoped on purpose.
    // It is named apart from the delete beside it, which takes the inside away too.
    await waitFor(() => expect(document.querySelector('.expression-unwrap')?.textContent).toContain('Unwrap'));
    await clickSelector('.expression-unwrap');

    await waitFor(() => expect(expressionCount(args.canvasElement)).toBe(1), { timeout: 10000 });
  },
};

// --- A rich-text operand of a nested `in(...)` ---------------------------------

/**
 * `in`, as the server serves it (qorus Classes/QorusExpressions.qc QO_IN, as the host's Expression Builder
 * fixture holds it). Only this story's catalogue has it: added to the shared one, it would change the
 * count every operation picker shows.
 */
const inListExpression: IExpressionSchema = {
  name: 'in',
  display_name: 'In List',
  short_desc: 'Returns True if the first argument is found in the second argument',
  desc: 'Returns `True` if the first argument is found in the second argument; the optional third argument provides the location of the value to compare if list elements are complex objects themselves',
  symbol: 'in',
  render_template: '$arg[0] in $arg[1]${arg[2] ? [loc $arg[2]]:}',
  type: 1,
  subtype: 1,
  return_type: 'bool',
  ui_return_type: 'bool',
  varargs: false,
  groups: ['Comparison'],
  args: [
    { name: 'auto', display_name: 'Value', ui_type: 'any', required: true, label_after: 'in' },
    {
      name: 'softlist<auto>',
      display_name: 'List of Values',
      ui_type: 'list',
      required: true,
      label_after: 'and',
    },
    { name: 'string', display_name: 'Value Location', ui_type: 'richtext', required: false },
  ],
} as IExpressionSchema;

const IN_LIST_EXPRESSIONS = [...mockExpressions, inListExpression];

/** Rich text holding one template, as the builder stores it: a document, not text. */
const richTextHoldingATemplate = [
  {
    type: 'paragraph',
    children: [
      {
        type: 'tag',
        label: 'Richtext Template',
        value: '$local:some-richtext',
        children: [{ text: '' }],
      },
    ],
  },
];

/** `true && (true in <rich text>)`: an `in(...)` nested in another expression, its list rich text. */
const nestedInListHoldingRichText: IExpression = {
  is_expression: true,
  value: {
    exp: '&&',
    args: [
      {
        is_expression: true,
        value: {
          exp: 'in',
          args: [
            { type: 'bool', value: true, is_expression: false },
            { type: 'richtext', value: richTextHoldingATemplate },
          ],
        },
      },
    ],
  },
};

let stringifiedObjects: IStringifiedObjectWatch | undefined;

export const NestedInListWithARichTextOperand: Story = {
  args: {
    returnType: 'bool',
    expressions: IN_LIST_EXPRESSIONS,
    value: nestedInListHoldingRichText,
  },
  parameters: {
    docs: {
      description: {
        story:
          "Renders `true in <rich text>` nested in a Logical And, the rich text holding a template. Its list operand is drawn as rich text, the template a chip in it, from its first render: a field was drawn as untyped until it had mounted, and for that first render its text editor was handed the rich text - a document - as text, so it read `[object Object]` (the host's Expression Builder stories).",
      },
    },
  },
  // watched from before it renders: the wrong text was there only until the field's next render
  beforeEach: () => {
    stringifiedObjects = watchForStringifiedObjects();
    return () => {
      stringifiedObjects?.stop();
      stringifiedObjects = undefined;
    };
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.queryAllByText(operationNamed('In List'))[0]).toBeTruthy(), {
      timeout: 10000,
    });
    // the list operand holds the template as a chip in rich text
    const listOperand = await waitFor(
      () => {
        const operand = Array.from(canvasElement.querySelectorAll('.expression-arg')).find((arg) =>
          arg.textContent?.includes('List of values')
        );
        expect(operand).toBeTruthy();
        expect(within(operand as HTMLElement).queryAllByText('Richtext Template')[0]).toBeTruthy();
        return operand as HTMLElement;
      },
      { timeout: 10000 }
    );

    await expect(listOperand.textContent).not.toContain('[object Object]');
    // and never showed anything else, from the first render on
    await expect(stringifiedObjects?.hits).toEqual([]);
  },
};

// --- Mismatched-argument confirmation family (Tier B) -----------------------
// Ported from the IDE `FunctionArgs…NeedConfirmation` + its Accept-all /
// Discard-all / Confirm-selection variants. These exercise
// `ConfirmMismatchedTypesModal` and its three submit handlers
// (`updateMultipleArgs` → Discard / Accept all / Confirm selection).
//
// HOW THE MODAL FIRES: the builder flags an argument `types_mismatch: true`
// when its value's type is *accepted but not exact* for the operand schema
// (`updateExp`, builder/index.tsx ~313: `getAcceptedTypes` includes it / `any`
// but `getExactMatches` does not). The modal renders whenever any visible arg
// carries that flag (`hasArgumentsWithTypeMismatch`, index.tsx ~810).
//
// `FunctionArgsArePassedToNewFunctionAndNeedConfirmation` drives the REAL
// IDE trigger: a valued `Format Date` switches to a string op, carrying its
// `date` first arg into a `richtext` operand (accepted-but-not-exact → flag →
// modal). This op-switch used to paint an empty card offline — the Select
// collection modal's item click collapsed the card panel (fixed in
// `SelectFormField`) — which is why the three handler variants below SEED the
// `types_mismatch` flag instead: their subject is the modal's three submit
// handlers, and seeding keeps each handler test single-step deterministic.

/**
 * A seeded `String Contains` whose first arg is flagged `types_mismatch` — the
 * accepted-but-not-exact state the builder produces when an op-switch passes an
 * incompatible arg into a new function. The deterministic precondition for the
 * three submit-handler variants; the real op-switch trigger is exercised by
 * `FunctionArgsArePassedToNewFunctionAndNeedConfirmation`.
 */
const seededMismatch: IExpression = {
  is_expression: true,
  value: {
    exp: 'contains',
    args: [
      { type: 'string', value: '$local:input', is_expression: false, required: true, types_mismatch: true },
      { type: 'string', value: 'es', is_expression: false, required: true },
      { type: 'bool', value: true, is_expression: false, required: true },
    ],
  },
};

/** Seeded-modal base for the three submit-handler variants (not exported). */
const SeededMismatchBase: Story = {
  args: {
    returnType: ['string', 'int'],
    value: seededMismatch,
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    // The modal mounts with its title and per-argument transform copy.
    await waitForText('Confirm type selection for mismatched arguments');
    await waitForText(/Qorus converts them when it runs|deselect the arguments/i);
  },
};

/**
 * The REAL trigger, IDE-parity (`ExpressionBuilder.stories` line 592 family):
 * a valued `Format Date` is switched to `Matches Regular Expression`, whose
 * first operand is `richtext` — the carried `date` arg is accepted-but-not-
 * exact, so the builder flags it and the confirmation modal mounts.
 */
export const FunctionArgsArePassedToNewFunctionAndNeedConfirmation: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a valued "Format Date" expression and switches the operation to "Matches Regular Expression" — the carried date arg is accepted-but-not-exact for the new richtext operand and the mismatched-arguments confirmation modal mounts.',
      },
    },
  },
  args: {
    returnType: 'string',
    value: {
      is_expression: true,
      type: 'string',
      value: {
        exp: 'format_date',
        args: [
          {
            type: 'date',
            value: '2025-11-05T23:00:00.000Z',
            is_expression: false,
            required: true,
          },
          {
            type: 'richtext',
            value: [{ type: 'paragraph', children: [{ text: 'YYYY-MM-DD' }] }],
            is_expression: false,
            required: true,
          },
        ],
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
    await waitForText('Date to format');

    await selectOperation('Format Date', 'Matches Regular Expression');

    await waitForText('Confirm type selection for mismatched arguments');
    // the dialog is as wide as what it says, never
    // 80% of the screen, and everything in it fits: the title and the three buttons on its last line
    const title = await screen.findByText('Confirm type selection for mismatched arguments');
    const dialog = title.closest<HTMLElement>('.reqore-modal, [role="dialog"]')!;
    await expect(dialog, 'the dialog').toBeTruthy();
    await waitFor(() =>
      expect(dialog.getBoundingClientRect().width).toBeLessThanOrEqual(CONFIRM_DIALOG_WIDTH + 1)
    );
    await expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth + 1);
    for (const answer of ['Discard all', 'Accept all', 'Confirm selection']) {
      const button = within(dialog).getByText(answer).closest('button')!;
      await expect(button, answer).toBeVisible();
      await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(dialog.getBoundingClientRect().right);
    }
  },
};

/** "Confirm selection" keeps the (still-selected) mismatched arg, transformed. */
export const AcceptIncompatibleFunctionArgsSelection: Story = {
  ...SeededMismatchBase,
  parameters: {
    ...SeededMismatchBase.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithSimpleValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the seeded mismatch-flagged expression, then clicks "Confirm selection" on the mismatched-arguments modal — the (still-selected) argument is kept and transformed to the new expected type.',
      },
    },
  },
  play: async (args) => {
    await SeededMismatchBase.play!(args);

    await sleep(500);
    await clickButtonByLabel('Confirm selection');
    // Modal dismissed; one card remains.
    await waitFor(
      () =>
        expect(
          within(document.body).queryByText('Confirm type selection for mismatched arguments')
        ).toBeNull(),
      { timeout: 10000 }
    );
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
  },
};

/** "Accept all" — every mismatched arg is transformed and kept. */
export const AcceptAllIncompatibleFunctionArgs: Story = {
  ...SeededMismatchBase,
  parameters: {
    ...SeededMismatchBase.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithSimpleValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the seeded mismatch-flagged expression, then clicks "Accept all" on the mismatched-arguments modal — every flagged argument is transformed and kept.',
      },
    },
  },
  play: async (args) => {
    await SeededMismatchBase.play!(args);

    await sleep(500);
    await clickButtonByLabel('Accept all');
    await waitFor(
      () =>
        expect(
          within(document.body).queryByText('Confirm type selection for mismatched arguments')
        ).toBeNull(),
      { timeout: 10000 }
    );
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
  },
};

/** "Discard all" — every mismatched arg is cleared. */
export const DiscardAllIncompatibleFunctionArgs: Story = {
  ...SeededMismatchBase,
  parameters: {
    ...SeededMismatchBase.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AddValueSlot`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the seeded mismatch-flagged expression, then clicks "Discard all" on the mismatched-arguments modal — every flagged argument is cleared.',
      },
    },
  },
  play: async (args) => {
    await SeededMismatchBase.play!(args);

    await sleep(500);
    await clickButtonByLabel('Discard all');
    await waitFor(
      () =>
        expect(
          within(document.body).queryByText('Confirm type selection for mismatched arguments')
        ).toBeNull(),
      { timeout: 10000 }
    );
    await waitFor(() => expect(expressionCount()).toBe(1), { timeout: 10000 });
  },
};

/* A condition: the server reads one as true unless its value is zero or empty. What it gives
   is said under it as every condition editor says it: nothing for true or false, a warning for a number
   or a list, an error for text, a date or a time. */

/** What is said of the condition, if anything. */
const conditionVerdict = () => document.querySelector('.expression-condition-verdict');

export const ConditionThatGivesANumber: Story = {
  args: {
    returnType: 'bool',
    condition: true,
    value: {
      value: { exp: '+', args: [{ type: 'int', value: '$local:id' }, { type: 'int', value: 20 }] },
      is_expression: true,
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a condition (a true-or-false place, such as a Qog if state\'s) that adds two numbers. It is accepted, as Qorus reads the condition as true unless it is 0, and a warning under it says so and how to make that explicit: compare it, for example @count > 0.',
      },
    },
  },
  play: async () => {
    await waitFor(
      () =>
        expect(conditionVerdict()?.textContent).toContain(
          'The condition evaluates to a whole number; Qorus treats it as true unless it is 0. To make that explicit, compare it, for example @count > 0.'
        ),
      { timeout: 10000 }
    );
    await expect(document.body.textContent).not.toContain('but the value here must be');
  },
};

export const ConditionThatGivesText: Story = {
  args: {
    returnType: 'bool',
    condition: true,
    value: {
      value: {
        exp: 'concat',
        args: [
          { type: 'string', value: 'first' },
          { type: 'string', value: 'second' },
        ],
      },
      is_expression: true,
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a condition that joins two pieces of text. Text is not true or false, so the condition is refused, and the error under it says what it evaluates to and to compare the value instead, for example @status == "open".',
      },
    },
  },
  play: async () => {
    await waitFor(
      () =>
        expect(conditionVerdict()?.textContent).toContain(
          'but it must evaluate to true or false. Compare the value instead, for example @status == "open".'
        ),
      { timeout: 10000 }
    );
  },
};

export const BoolValueThatGivesANumber: Story = {
  args: {
    returnType: 'bool',
    value: {
      value: { exp: '+', args: [{ type: 'int', value: '$local:id' }, { type: 'int', value: 20 }] },
      is_expression: true,
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a value of type bool that is not a condition (an option that holds true or false) adding two numbers. The Qorus server checks a bool value as a bool, and a number does not fit it: it is refused with what it returns and what is expected, and nothing is said of it as a condition.',
      },
    },
  },
  play: async () => {
    await waitFor(
      () => expect(document.body.textContent).toContain('but the value here must be'),
      { timeout: 10000 }
    );
    await expect(conditionVerdict()).toBeNull();
  },
};

export const ConditionThatGivesANumberOnAPhone: Story = {
  ...ConditionThatGivesANumber,
  decorators: [withCoarsePointer],
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The condition that adds two numbers, on a phone (390 px, touch): the warning under it wraps inside the expression.',
      },
    },
  },
  play: async (context) => {
    await ConditionThatGivesANumber.play!(context);
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async (narrowed) => {
      if (narrowed) {
        await waitFor(() => {
          const expression = document.querySelector('.expression')!.getBoundingClientRect();
          expect(conditionVerdict()!.getBoundingClientRect().right).toBeLessThanOrEqual(
            expression.right + 0.5
          );
        });
      }
    });
  },
};


// --- field paths written with accessors ---------------------------------------------------------

const WILDCARD_CATALOG = [...mockExpressions, ...WILDCARD_EXPRESSIONS] as IExpressionSchema[];

/** The field paths the builder draws, each as its chip's label. */
const drawnFieldPaths = (scope: ParentNode) =>
  Array.from(scope.querySelectorAll<HTMLElement>('.expression-field-path')).map((path) =>
    (path.textContent ?? '').trim()
  );

export const WildcardPathsAreDrawnAsPaths: Story = {
  args: {
    expressions: WILDCARD_CATALOG,
    value: COUNTED_WILDCARDS as IExpression,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders size(@orders[*].id) + size(@prices{*}) as the server parses it: each wildcard is an accessor operation over record fields. Each is drawn as the path it is - the chip "record: orders[*].id", the chip "record: prices{*}" - as a record field operand is, not as a "list wildcard" or "hash wildcard" operation whose operands read "record: id" and "record: value".',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(drawnFieldPaths(canvasElement)).toEqual(['record: orders[*].id', 'record: prices{*}'])
    );
    // the two `size` operations and the sum are drawn as operations, the paths in them are not
    expect(expressionCount(canvasElement)).toBe(3);
    expect(canvasElement.textContent).not.toMatch(/list wildcard|hash wildcard|record: value/);
    // each is an operand as any is: its menu replaces it, or removes it
    for (const path of Array.from(canvasElement.querySelectorAll('.expression-field-path'))) {
      expect(path.closest('.reqore-control-group')?.querySelector('.template-more')).toBeTruthy();
    }
  },
};

export const WildcardPathAloneIsItsPath: Story = {
  args: {
    expressions: WILDCARD_CATALOG,
    value: PRICES as IExpression,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders @prices{*} - the values of a hash - as the whole value: it is drawn as the path, the chip "record: prices{*}", with no operation to choose. It is edited as expression text.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(drawnFieldPaths(canvasElement)).toEqual(['record: prices{*}']));
    expect(expressionCount(canvasElement)).toBe(0);
    expect(canvasElement.querySelector('#expression-builder-select-function')).toBeNull();
  },
};

/** The entries the open operation list offers, by name. */
/** What the operation list offers, once opened from `trigger`, in lower case: an operation is named, not its case. */
const offeredOperations = async (trigger: string) => {
  const body = within(document.body);
  await fireEvent.click(await body.findByText(operationNamed(trigger), undefined, { timeout: 10000 }));
  return waitFor(
    () => {
      const offered = body.queryAllByText(operationNamed('list wildcard ([*])'));
      if (!offered.length) throw new Error('the operation list is not open');
      return (document.body.textContent ?? '').toLowerCase();
    },
    { timeout: 10000 }
  );
};

export const WildcardItemIsNeverOffered: Story = {
  args: {
    expressions: WILDCARD_CATALOG,
    value: {
      is_expression: true,
      value: { exp: 'size', args: [{ type: 'auto', value: '$record:{orders}' }] },
    } as IExpression,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders size(@orders) with a catalog in which "wildcard item" - the item of a [*] wildcard, which DPQL does not write - carries the server\'s flag for an operation never offered for picking. Neither the operation list nor the Wrap list offers it; "list wildcard ([*])" and "hash wildcard ({*})" are offered.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(expressionCount(canvasElement)).toBe(1), { timeout: 10000 });

    // the operation list
    const operations = await offeredOperations('Size');
    expect(operations).toContain('hash wildcard ({*})');
    expect(operations).not.toContain('wildcard item');
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(within(document.body).queryAllByText(operationNamed('list wildcard ([*])'))).toHaveLength(0)
    );

    // the Wrap list: the same entries
    await userEvent.hover(canvasElement.querySelectorAll('.expression')[0]);
    const wraps = await offeredOperations('Wrap');
    expect(wraps).toContain('hash wildcard ({*})');
    expect(wraps).not.toContain('wildcard item');
  },
};
