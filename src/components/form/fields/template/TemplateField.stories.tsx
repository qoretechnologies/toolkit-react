// Ported from qorus-ide `src/stories/Fields/Template.stories.tsx`
// (FIELD_STACK_REPORT batch). Adaptations, per the builder-stories pattern:
// - offline fixtures: `__fixtures__/templates.json` + `multiLevelTemplates.json`
//   copied verbatim from the IDE's `stories/Data`;
// - the IDE's `_tests*` helpers are inlined with `@storybook/test` primitives;
// - the expression catalogue for the function stories is `mockExpressions`
//   plus local `substr` / `PLUS-INT` entries (the IDE relies on the live
//   server catalogue) passed via the `expressions` prop;
// - the IDE's leaf story components (`LongStringField`, `Number`, `string`)
//   are local 2-arg wrappers over reqraft's leaf fields, `auto` is the ported
//   `AutoFormField`.
import { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';
import { buildTemplates } from '../../../../helpers/templates';
import { defaultQorusTypes, IQorusTypeObject } from '../../../../hooks/useQorusTypes';
import { storyCopiedTexts, withStoryClipboard } from '../../../../stories/clipboard';
import { atTheCaptureSize } from '../../../../stories/mouse';
import { storyApiUrl } from '../../../../stories/storyNetwork';
import { PHONE_VIEWPORT } from '../../../../stories/tracking';
import { mockExpressions } from '../../expressions/mockExpressions';
import { IExpressionSchema } from '../../expressions/types';
import { AutoFormField as auto } from '../auto/AutoFormField';
import LongStringFormField from '../long-string/LongString';
import NumberFormField from '../number/Number';
import { StringFormField } from '../string/String';
import { LONG_EXAMPLE_VALUE } from './__fixtures__/longExampleValue';
import { TemplateField } from './TemplateField';
import { multiLevelTemplates, templates } from './__fixtures__/templateFixtures';
import { QOG_FIELD_TEMPLATES } from './__fixtures__/qogTemplatePayloads';
import { expectPickerFillsItsPopover, expectRowsFit, pickerRow } from '../../../../stories/templatePicker';
import { withTouchScreen } from '../../../../stories/touchScreen';

// --- IDE leaf story components (2-arg field API over reqraft leafs) ---------

/* eslint-disable @typescript-eslint/no-unused-vars */
const LongStringField = ({ name, onChange, type, level, allowTemplates, ...rest }: any) => (
  <LongStringFormField {...rest} onChange={(value: string) => onChange?.(name, value)} />
);
const Number = ({ name, onChange, type, level, allowTemplates, ...rest }: any) => (
  <NumberFormField {...rest} onChange={(value: number | string) => onChange?.(name, value)} />
);
const string = ({ name, onChange, type, level, allowTemplates, ...rest }: any) => (
  <StringFormField {...rest} onChange={(value: string) => onChange?.(name, value)} />
);
/* eslint-enable @typescript-eslint/no-unused-vars */

// --- expression catalogue for the function stories ---------------------------
// `substr` / `PLUS-INT` match the server schema shape used by the IDE stories.

const storyExpressions: IExpressionSchema[] = [
  ...mockExpressions,
  {
    name: 'substr',
    display_name: 'Substring',
    short_desc: 'Returns a substring of the given string',
    desc: 'Returns a substring of the given string from the start position with the given length.',
    symbol: 'substr',
    type: 1,
    subtype: 1,
    return_type: 'string',
    ui_return_type: 'string',
    varargs: false,
    groups: ['String'],
    args: [
      { name: 'softstring', display_name: 'String', ui_type: 'richtext', required: true },
      { name: 'int', display_name: 'Start', ui_type: 'int', required: true },
      { name: 'int', display_name: 'Length', ui_type: 'int', required: false },
    ],
  } as IExpressionSchema,
  {
    name: 'PLUS-INT',
    display_name: 'Plus',
    short_desc: 'Adds two integers',
    desc: 'Adds two integers.',
    symbol: '+',
    type: 1,
    subtype: 1,
    return_type: 'int',
    ui_return_type: 'int',
    varargs: false,
    groups: ['Math'],
    args: [
      { name: 'int', display_name: 'Value', ui_type: 'int', required: true },
      { name: 'int', display_name: 'Value', ui_type: 'int', required: true },
    ],
  } as IExpressionSchema,
];

// --- inlined test helpers (equivalents of the IDE `../Tests/utils`) ---------

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function _testsClickButton({
  label,
  selector,
  nth = 0,
  wait = 7000,
  parent = '.reqore-button',
}: {
  label?: string;
  selector?: string;
  nth?: number;
  wait?: number;
  parent?: string;
}) {
  if (!label) {
    await waitFor(() => expect(document.querySelectorAll(selector)[nth]).toBeInTheDocument(), {
      timeout: wait,
    });
    await waitFor(() => expect(document.querySelectorAll(selector)[nth]).toBeEnabled(), {
      timeout: wait,
    });
    await userEvent.click(document.querySelectorAll(selector)[nth]);
  } else {
    await waitFor(() => expect(screen.queryAllByText(label, { selector })[nth]).toBeInTheDocument(), {
      timeout: wait,
    });
    await waitFor(
      () => expect(screen.queryAllByText(label, { selector })[nth].closest(parent)).toBeEnabled(),
      { timeout: wait }
    );
    await userEvent.click(screen.queryAllByText(label, { selector })[nth]);
  }
}

async function _testsWaitForText(
  text: string | number | RegExp,
  selector?: string,
  nth: number = 1,
  exist: boolean = true
) {
  await waitFor(
    () => {
      const element = screen.queryAllByText(text, { selector })[nth - 1];

      if (!exist && !element) {
        return Promise.resolve();
      }

      return expect(element).toBeInTheDocument();
    },
    { timeout: 10000 }
  );
}

async function _testsWaitForTextToNotExist(text: string, selector?: string, nth: number = 1) {
  await _testsWaitForText(text, selector, nth, false);
}

async function _testsOpenTemplateMenu(nth: number = 1) {
  await _testsClickButton({ selector: '.template-more', nth: nth - 1 });
}

async function _testsSetTemplate(nth: number = 1) {
  await _testsOpenTemplateMenu(nth);
  await _testsClickButton({ selector: '.template-toggle' });
}

async function _testsOpenTemplates(nth: number = 1) {
  await waitFor(
    async () => {
      await expect(
        document.querySelectorAll('.template-selector.reqore-control')[nth - 1]
      ).toBeInTheDocument();
    },
    { timeout: 10000 }
  );

  // IDE-verbatim settle (stories/Tests/utils.ts): ReQore's textarea focus
  // handler needs a beat before the selector click lands — no deterministic
  // DOM signal to waitFor on.
  await sleep(1500);

  await _testsClickButton({
    selector: '.template-selector.reqore-control',
    wait: 15000,
    nth: nth - 1,
  });

  await waitFor(
    () => expect(document.querySelector('.reqore-popover-content')).toBeInTheDocument(),
    { timeout: 10000 }
  );
}

// -----------------------------------------------------------------------------

const meta = {
  component: TemplateField,
  title: 'Components/Form/Template',
  args: {
    templates: buildTemplates(templates as any),
    onChange: fn(),
  },
  render: (args) => {
    const [value, setValue] = useState(args.value);

    return (
      <TemplateField
        {...args}
        value={value}
        onChange={(name, value) => {
          args.onChange(name, value);
          setValue(value);
        }}
      />
    );
  },
} as Meta<typeof TemplateField>;

export default meta;

export const StringComponent: StoryObj<typeof meta> = {
  args: {
    component: LongStringField,
    value: 'Some string',
    type: 'string',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField wrapping a LongString component with a plain string value — the field shows the literal string in a textarea, no template selected.',
      },
    },
  },
};

export const BooleanComponent: StoryObj<typeof meta> = {
  args: {
    value: true,
    type: 'boolean',
    allowTemplates: true,
    componentFromType: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField for a boolean value with templates allowed — the boolean toggle is shown with the template toggle available on the side.',
      },
    },
  },
};

export const NumberComponent: StoryObj<typeof meta> = {
  args: {
    value: 25,
    type: 'int',
    allowTemplates: true,
    componentFromType: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField for an int value of 25 with templates allowed — the numeric input is shown alongside the template toggle.',
      },
    },
  },
};

export const NumberTypedFreely: StoryObj<typeof meta> = {
  args: {
    value: 25,
    type: 'int',
    allowTemplates: true,
    componentFromType: true,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `TemplateReferencesInText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for a whole number that takes templates. A click in the field lists the templates of its type at once; what is typed is kept as typed (12abc is flagged by the form, not cut to 12); a template chosen from the list is the value, shown by its name as a chip in the text field it is written in, where text can be written around it.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const input = (await canvas.findByDisplayValue('25')) as HTMLInputElement;
    // the first click lists the templates
    await userEvent.click(input);
    await waitFor(() => expect(document.querySelector('.reqore-popover-content .reqore-menu-item'), 'the list at the first click').toBeTruthy());
    // typed freely
    await userEvent.clear(input);
    await userEvent.type(input, '12abc');
    await expect(input).toHaveValue('12abc');
    // a template from the list: a chip in the text field the value is written in, named by the template
    await userEvent.clear(input);
    const first = await waitFor(() => {
      const item = document.querySelector<HTMLElement>('.reqore-popover-content .reqore-menu-item');
      expect(item, 'the list again').toBeTruthy();
      return item as HTMLElement;
    });
    const name = first.querySelector('.reqore-menu-item-label, [data-reqore-marquee="text"]')?.textContent ?? first.textContent ?? '';
    await userEvent.click(first);
    // the template is the value, named as the catalogue names it, a chip in the text field
    await waitFor(() => expect(canvasElement.querySelector('[data-slate-editor]')).toBeTruthy());
    await expect(canvasElement.textContent).toContain(name.trim());
  },
};

export const AutoComponent: StoryObj<typeof meta> = {
  args: {
    defaultType: 'auto',
    allowTemplates: true,
    component: auto,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField over an untyped (`auto`) field that accepts templates. While the field is empty it opens on an editor to type into, which offers the templates — never on a data-type picker, so the author can write the value they mean without answering how it is stored.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    /* The editor itself, not a class: TemplateField puts `.template-selector`
       on every control it draws, the data-type picker included, so asserting
       the class passed while the story showed "Please select data type". */
    await waitFor(() => expect(canvasElement.querySelector('[contenteditable="true"]')).toBeTruthy(), {
      timeout: 5000,
    });
    expect(canvasElement.textContent).not.toContain('Please select data type');
    expect(canvasElement.textContent).not.toContain('Select template');
  },
};

export const AllowedValuesWithTemplate: StoryObj<typeof meta> = {
  args: {
    defaultType: 'string',
    allowTemplates: true,
    allowed_values: [
      {
        value: { type: 'string', value: 'Test' },
        display_name: 'Test',
      },
    ],
    component: auto,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField restricted to a single allowed value ("Test") but with templates also allowed — the operator can pick the allowed value or switch to a template.',
      },
    },
  },
};

export const TemplateValue: StoryObj<typeof meta> = {
  args: {
    component: Number,
    type: 'int',
    value: '$local:id',
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `TemplateReferencesInText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for a whole number holding a template ($local:id). There is no separate template selector and no number input: the value is written in one text field, and the template is a chip in it, named as the catalog names it ("Interface ID"). A click in the field lists the templates of its type. Typing is never blocked; the form flags a value that is not a whole number, one template alone or an expression, and says what to delete - e.g. “"abc" makes this text, not a whole number. Delete it to keep the template alone.” - and the form cannot be saved until it is fixed.',
      },
    },
  },
};

/** REGRESSION — a rehydrated whole-token template value (the FSM state-output
 *  `$data:{…}` form above all) must render as the picker CHIP, not as its raw
 *  token text in a string editor. */
export const BracedTemplateValue: StoryObj<typeof meta> = {
  args: {
    component: LongStringField,
    type: 'string',
    allowTemplates: true,
    allowCustomValues: true,
    value: '$data:{W2n_BuSHbaNrbvV1MkfPF.filename}',
    templates: buildTemplates({
      state_outputs: {
        display_name: 'Context Data',
        short_desc: 'Outputs of previous states',
        app: 'GoogleDrive',
        items: [
          {
            name: 'filename',
            display_name: 'Filename',
            short_desc: 'The uploaded file name',
            desc: 'The uploaded file name',
            value: '$data:{W2n_BuSHbaNrbvV1MkfPF.filename}',
            type: 'string',
          },
        ],
      },
    } as any),
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `TemplateReferencesInText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for a string field whose saved value is a braced state-output reference ($data:{id.filename}) — the field shows the resolved chip ("Filename") in the text it is written in, never the raw token, which is what rehydrated drafts degraded to before the token grammar learned braces.',
      },
    },
  },
  play: async () => {
    await waitFor(() => {
      const chip = Array.from(document.querySelectorAll('[data-slate-editor] [contenteditable="false"]')).find((button) =>
        button.textContent?.includes('Filename')
      );
      expect(chip, 'the braced value renders as the labeled chip in the text field').toBeTruthy();
    });
    const rawTextareas = Array.from(document.querySelectorAll('textarea')).filter((textarea) =>
      textarea.value.includes('$data:{')
    );
    expect(rawTextareas, 'no textarea holds the raw token').toHaveLength(0);
  },
};

/** A template-authored Qog keys its states `'1'`, `'2'`, … while each state
 *  carries its own id, and its saved `$data:{…}` refs use that id — so the
 *  catalogue (spelled with the key) and the value (spelled with the id) never
 *  match as text. The producer supplies the alternate spelling as an alias so
 *  the chip still resolves to a name instead of printing the raw token. */
export const AliasedStateTemplateValue: StoryObj<typeof meta> = {
  args: {
    component: LongStringField,
    type: 'string',
    allowTemplates: true,
    allowCustomValues: true,
    // what the Qog has saved — the state's own id
    value: '$data:{dc_ai_reply.choices}',
    templates: {
      items: [
        {
          label: 'Generate AI Reply',
          description: 'Outputs of the Groq chat-completion state',
          items: [
            {
              label: 'Choices',
              // what the server's catalogue offers — the states-hash key
              value: '$data:{3.choices}',
              badge: 'list',
              metadata: { aliasValues: ['$data:{dc_ai_reply.choices}'] },
            },
          ],
        },
      ],
    } as any,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `TemplateReferencesInText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField holding a state-output reference spelled with the state id ($data:{dc_ai_reply.choices}) while the catalog offers the same item spelled with the states-hash key ($data:{3.choices}) — the chip resolves through the item alias and shows "Choices", where it used to print the raw token.',
      },
    },
  },
  play: async () => {
    await waitFor(() => {
      const chip = Array.from(document.querySelectorAll('[data-slate-editor] [contenteditable="false"]')).find((button) =>
        button.textContent?.includes('Choices')
      );
      expect(chip, 'the aliased value resolves to the labeled chip').toBeTruthy();
    });
    const rawChips = Array.from(document.querySelectorAll('[data-slate-editor] [contenteditable="false"]')).filter((button) =>
      button.textContent?.includes('$data:{')
    );
    expect(rawChips, 'no chip prints the raw token').toHaveLength(0);
  },
};

/** A catalogue can only offer what the action's output type declares, so it
 *  stops at a list — `choices` is offered, `choices[0].message.content` is
 *  hand-written past it. Such a value has no item of its own and used to
 *  render as its raw token; it is now named after its nearest ancestor. */
export const ExtendedPathTemplateValue: StoryObj<typeof meta> = {
  args: {
    component: LongStringField,
    type: 'string',
    allowTemplates: true,
    allowCustomValues: true,
    value: '$data:{dc_ai_reply.choices[0].message.content}',
    templates: {
      items: [
        {
          label: 'Generate AI Reply',
          items: [
            {
              label: 'Choices',
              value: '$data:{3.choices}',
              badge: 'list',
              metadata: { aliasValues: ['$data:{dc_ai_reply.choices}'] },
            },
          ],
        },
      ],
    } as any,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `TemplateReferencesInText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField holding a path extended past the named field it starts from ($data:{dc_ai_reply.choices[0].message.content}, where the catalog only offers "choices") — the chip is named after its nearest ancestor as "Choices[0].message.content" instead of printing the raw token.',
      },
    },
  },
  play: async () => {
    await waitFor(() => {
      const chip = Array.from(document.querySelectorAll('[data-slate-editor] [contenteditable="false"]')).find((button) =>
        button.textContent?.includes('Choices[0].message.content')
      );
      expect(chip, 'the extended path is named after its ancestor').toBeTruthy();
    });
    const rawChips = Array.from(document.querySelectorAll('[data-slate-editor] [contenteditable="false"]')).filter((button) =>
      button.textContent?.includes('$data:{')
    );
    expect(rawChips, 'no chip prints the raw token').toHaveLength(0);
  },
};

export const ElementTypeInListShowsCorrectTemplates: StoryObj<typeof meta> = {
  args: {
    component: auto,
    defaultType: 'list',
    ui_element_type: 'number',
    display_name: 'Test',
    value: [
      { type: 'number', value: 1 },
      { type: 'number', value: 2 },
      { type: 'number', value: 3 },
    ],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField in list mode with three number items. Adding a new item gives an empty fourth item that says nothing yet (it is not wrong while it is being filled in), and opening the templates popover shows the templates that resolve to the number element type.',
      },
    },
  },
  play: async () => {
    await _testsClickButton({ label: 'Add new item for "Test"' });
    await waitFor(() => expect(document.querySelectorAll('.array-auto-item')).toHaveLength(4));
    // the new item is not already wrong
    await expect(document.querySelectorAll('.array-auto-item')[3].textContent).not.toMatch(
      /Value must be/
    );
    await _testsOpenTemplates();
    await _testsWaitForText('Interface ID');
  },
};

export const ShowsTemplatesList: StoryObj<typeof meta> = {
  ...TemplateValue,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ShowsTemplatesListForNumber`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField with the $local:id template value, then opens the templates popover — the operator sees the available templates that resolve to an int.',
      },
    },
  },
  play: async () => {
    await _testsOpenTemplates();
  },
};

export const ShowsTemplatesListForString: StoryObj<typeof meta> = {
  ...StringComponent,
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField over a LongString component with a plain string value, then opens the templates popover — the templates list is shown for a string target type, each value saying its example and its type in words under its name ("Example value: 1705496417 · Whole number").',
      },
    },
  },
  play: async () => {
    await _testsOpenTemplates();
    // the type in words, not a badge reading "int"
    await waitFor(() =>
      expect(document.querySelector('.reqore-popover-content')?.textContent).toContain(
        '1705496417 · Whole number'
      )
    );
  },
};

export const ShowsTemplatesListForBoolean: StoryObj<typeof meta> = {
  ...BooleanComponent,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ShowsTemplatesListForNumber`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for a yes/no value, switches it from its Yes/No buttons to a template and opens the list of templates of its type: the list offers only templates whose type can give a yes/no. Why a text field: in template mode every field, whatever its type, is written in the same text field, a template as a chip in it, so a yes/no takes a template the way every other field does; the Yes/No buttons cannot hold one. Typing is not blocked, and the form checks what is written: one template alone is a yes/no; anything else is flagged with what to change - text ("Value must be true or false"), text around a template (“"x" makes this text, not true or false. Delete it to keep the template alone.”) or two templates side by side ("Templates side by side make this text, not true or false. Keep one of them alone.") - and the form cannot be saved until it is fixed. Deleting the template leaves the text field; the Yes/No buttons come back through "Use custom value" in the ⋮ menu.',
      },
    },
  },
  play: async () => {
    await _testsSetTemplate();
    await _testsOpenTemplates();
    // a group is badged with the app it comes from, not named as a type
    const list = document.querySelector('.reqore-popover-content');
    await waitFor(() => expect(list?.textContent).toContain('Context data'));
    expect(list?.textContent).toContain('Qorus');
    expect(list?.textContent).not.toContain('Unknown type');
  },
};

export const ShowsTemplatesListForNumber: StoryObj<typeof meta> = {
  ...NumberComponent,
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField for an int value, then opens the templates popover — the templates list is shown for an int target type.',
      },
    },
  },
  play: async () => {
    await _testsOpenTemplates();
  },
};

export const TemplateValueCanBeRemoved: StoryObj<typeof meta> = {
  args: {
    value: '$config:boolean',
    type: 'boolean',
    allowTemplates: true,
    componentFromType: true,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `TemplateWithFunctions`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField holding a $config:boolean template value, a chip in the text field the value is written in. Deleting the chip clears the value and leaves the text field, the cursor in it, for what is written next, with the picker of its templates open; the yes/no checkbox is one menu item away: "Use custom value" in the ⋮ menu.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    // the template is a chip in the text field the yes/no value is written in; deleted, the field is empty
    // and still the text field
    const editor = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('[data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    /* the caret after the chip, where a click past the line's end puts it: set as well as clicked, for a page
       opened on this story alone has no caret of its own until something is typed (the window's selection is
       empty after the click) */
    await userEvent.click(editor);
    const spots = editor.querySelectorAll('[data-slate-string], [data-slate-zero-width]');
    const last = document.createTreeWalker(spots[spots.length - 1], NodeFilter.SHOW_TEXT).nextNode() as Text;
    window.getSelection()?.collapse(last, last.length);
    await userEvent.keyboard('{Backspace}{Backspace}');
    await waitFor(() => expect(editor.textContent?.replace(/\uFEFF/g, '').trim()).toBe(''));
    expect(editor.isConnected).toBe(true);
    expect(document.querySelector('.reqore-checkbox')).toBeNull();
    // the emptied text offers its templates: the picker, at its top
    await waitFor(() => expect(document.querySelector('.template-picker')).toBeInTheDocument());
    // the checkbox, from the menu: one click on it, the picker open or not
    await userEvent.click(canvasElement.querySelector<HTMLElement>('button.template-more')!);
    await userEvent.click(await screen.findByText('Use custom value'));
    await waitFor(() => expect(document.querySelector('.reqore-checkbox')).toBeInTheDocument());
  },
};

export const TemplateWithFunctions: StoryObj<typeof meta> = {
  args: {
    allowFunctions: true,
    type: 'string',
    defaultType: 'string',
    component: auto,
    fixed: true,
    fluid: false,
    expressions: storyExpressions as any,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField with allowFunctions enabled — the template menu now exposes a "Use expression" entry alongside the plain templates.',
      },
    },
  },
  play: async () => {
    await _testsOpenTemplateMenu();
    await _testsWaitForText('Use expression');
  },
};

export const TemplateWithFunctionValue: StoryObj<typeof meta> = {
  args: {
    allowFunctions: true,
    isFunction: true,
    value: {
      exp: 'substr',
      args: [
        { type: 'string', value: '$local:name' },
        { type: 'int', value: '$local:id' },
        { type: 'int', value: 10 },
      ],
    },
    type: 'string',
    defaultType: 'string',
    component: auto,
    fixed: true,
    fluid: false,
    expressions: storyExpressions as any,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField holding a substr function value with three arguments: the expression builder shows the function name and each argument slot. An argument holding a template (Start, a whole number holding the interface ID, a whole number the server offers as $local:id) shows it as a chip in the text field the argument is written in, as every typed field does. Typing in it is not blocked; the form flags what is not a whole number, one template alone or an expression, and says what to delete.',
      },
    },
  },
};

export const TemplateWithNestedFunctionValue: StoryObj<typeof meta> = {
  args: {
    allowFunctions: true,
    isFunction: true,
    value: {
      exp: 'substr',
      args: [
        { type: 'string', value: '$local:name' },
        {
          type: 'int',
          value: {
            exp: 'PLUS-INT',
            args: [
              { type: 'int', value: '$local:id' },
              { type: 'int', value: '5' },
            ],
          },
          is_expression: true,
        },
        { type: 'int', value: 10 },
      ],
    },
    type: 'string',
    defaultType: 'string',
    component: auto,
    fixed: true,
    fluid: false,
    expressions: storyExpressions as any,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField holding a substr function whose second argument is itself a PLUS-INT expression — the expression builder shows the nested function inline within the outer call.',
      },
    },
  },
};

export const TemplateCanBeSelected: StoryObj<typeof meta> = {
  args: {
    type: 'string',
    defaultType: 'string',
    defaultInternalType: 'string',
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `TemplateReferencesInText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for a string, opens the templates popover and clicks the Interface ID template — the field switches to template mode, where the $local:id reference is a chip named Interface ID inside an editor that can still be typed into.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // its own list: a plain string field opens the template picker, whose rows say their type after their
    // description; the example-and-type line `ShowsTemplatesListForString` checks is the text area's list
    await _testsOpenTemplates();
    await _testsClickButton({ label: 'Interface ID' });

    // The chosen reference reads as the name it was chosen by, in an editor
    // that can still be typed into — not as its spelling.
    await waitFor(
      () => {
        const chip = canvasElement.querySelector('.template-selector [contenteditable="true"] .reqore-tag');
        expect(chip?.textContent).toContain('Interface ID');
      },
      { timeout: 5000 }
    );
    await expect(canvas.queryByDisplayValue('$local:id')).toBeNull();
  },
};

export const ValueIsResetWhenChangingToCustom: StoryObj<typeof meta> = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AutoComponent`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField over a number type holding a $config:something template value, a chip in the text field. Deleting the chip resets the value to undefined and fires onChange with the cleared value.',
      },
    },
  },
  render: (args) => {
    const [value, setValue] = useState(args.value);

    return (
      <TemplateField
        {...args}
        value={value}
        onChange={(name, value) => {
          args.onChange(name, value);
          setValue(value);
        }}
      />
    );
  },
  args: {
    component: string,
    type: 'number',
    value: '$config:something',
    name: 'Test Field',
  },
  play: async ({ args }) => {
    await waitFor(
      async () => {
        await expect(document.querySelector('.template-selector')).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // the template is a chip in the text field; deleted, the value is cleared
    const editor = document.querySelector<HTMLElement>('[data-slate-editor]') as HTMLElement;
    await userEvent.type(editor, '{Backspace}{Backspace}');
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith('Test Field', undefined));
  },
};

export const TemplatesWithMultipleLevels: StoryObj<typeof meta> = {
  args: {
    component: LongStringField,
    type: 'string',
    templates: buildTemplates(multiLevelTemplates as any),
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ShowsTemplatesListForString`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for a string with a hierarchical template catalog. Drilling into "Testing Hash" narrows the list to templates that resolve to a string (Testing Int Item is filtered out).',
      },
    },
  },
  play: async () => {
    await _testsOpenTemplates();
    await _testsClickButton({ label: 'Testing Hash' });
    await _testsWaitForText('Testing String Item');
    await _testsWaitForTextToNotExist('Testing Int Item');
  },
};

export const TemplatesWithMultipleLevelsAndHashField: StoryObj<typeof meta> = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AStateIsTakenWholeByARecordField`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for a hash type with a hierarchical template catalog — switching to template mode and opening the popover exposes the nested template groups.',
      },
    },
  },
  render: (args) => {
    const [value, setValue] = useState(args.value);

    return (
      <TemplateField
        {...args}
        value={value}
        onChange={(name, value) => {
          args.onChange(name, value);
          setValue(value);
        }}
      />
    );
  },
  args: {
    component: auto,
    type: 'hash',
    defaultType: 'hash',
    templates: buildTemplates(multiLevelTemplates as any),
  },
  play: async () => {
    await _testsSetTemplate();
    await _testsOpenTemplates();
  },
};

export const TemplateWithItemsCanBeSelected: StoryObj<typeof meta> = {
  ...TemplatesWithMultipleLevelsAndHashField,
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField for a hash type with a hierarchical catalog. Selecting an item from a nested group updates the template value to the picked entry (Testing Hash).',
      },
    },
  },
  play: async (args) => {
    await TemplatesWithMultipleLevelsAndHashField.play(args);
    // a record that is a value of its own is taken whole: its row's Use
    await _testsClickButton({ selector: '.template-picker-use' });
    await _testsWaitForText('Testing Hash');
  },
};

/* One group, four items covering every affordance combination:
   - "Attachment Body"       — leaf, LONG example  → "?" (right) only
   - "Attachment Name"       — leaf, short example → no actions at all
   - "Message Author Props"  — hash with children, LONG example (the whole
     object) → BOTH: the "+" select action (left) and the "?" (right)
   - "Delivery Flags"        — hash with children, short example → "+" only
   The sentinel at the very end proves truncation in the picker and
   completeness in the modal. */
const longExampleTemplates = {
  gmail_attachment: {
    display_name: 'New Attachment',
    short_desc: 'Data from the attachment trigger',
    app: 'Gmail',
    items: [
      {
        name: 'attachment_body',
        display_name: 'Attachment Body',
        value: '$data:{on_attachment.data}',
        type: 'data',
        example_value: LONG_EXAMPLE_VALUE,
      },
      {
        name: 'attachment_name',
        display_name: 'Attachment Name',
        value: '$data:{on_attachment.name}',
        type: 'string',
        example_value: 'invoice.pdf',
      },
      {
        name: 'author',
        display_name: 'Message Author Properties',
        value: '$data:{on_attachment.author}',
        type: 'hash',
        // A parent's example is the whole object, so it goes long almost by
        // definition — this is the "+ AND ?" case.
        example_value: {
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          signature: LONG_EXAMPLE_VALUE.slice(0, 600),
        },
        items: [
          {
            name: 'author_name',
            display_name: 'Name',
            value: '$data:{on_attachment.author.name}',
            type: 'string',
            example_value: 'Ada Lovelace',
          },
          {
            name: 'author_email',
            display_name: 'Email',
            value: '$data:{on_attachment.author.email}',
            type: 'string',
            example_value: 'ada@example.com',
          },
        ],
      },
      {
        name: 'flags',
        display_name: 'Delivery Flags',
        value: '$data:{on_attachment.flags}',
        type: 'hash',
        // Small object: the serialized example stays under the preview
        // threshold, so this parent keeps ONLY the "+" select action.
        example_value: { read: true },
        items: [
          {
            name: 'flags_read',
            display_name: 'Read',
            value: '$data:{on_attachment.flags.read}',
            type: 'bool',
            example_value: true,
          },
        ],
      },
    ],
  },
};

export const LongExampleValueTruncatedWithModal: StoryObj<typeof meta> = {
  /* A field in a narrow column, as a form's field is: the picker is as wide as the field (since reqore 0.78 it
     follows the field's width as it is laid out), and the preview is cut at that width. Across a whole
     desktop page the field is wider than the preview itself, and nothing has to be cut. */
  decorators: [(Story) => <div style={{ width: 480 }}>{Story()}</div>],
  args: {
    component: LongStringField,
    value: 'Some string',
    type: 'string',
    templates: buildTemplates(longExampleTemplates as any),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Every item-affordance combination in one picker: a leaf with a whole-base64-file example gets a single-line ellipsized preview (cut at the popover\'s actual width — no breakpoints) and the "?" action (right) opening the full value in a modal; a hash parent whose own example object is long gets BOTH the "+" select action (left) and the "?"; a small hash parent keeps only the "+"; and a short leaf keeps its full wrapped preview with no actions. Neither previewing nor copying ever selects an item.',
      },
    },
  },
  play: async ({ args }) => {
    await _testsOpenTemplates();
    await _testsWaitForText('Attachment Body');

    // The picker shows TRUNCATED previews — the long value's tail sentinel
    // must not be in the popover…
    const popover = document.querySelector('.reqore-popover-content');
    // text as it is written, not in JSON's quotes
    await expect(popover.textContent).toContain('Example value: JVBERi0x');
    await expect(popover.textContent).not.toContain('THE_VERY_END');

    // …and the affordances land exactly by shape: "?" on the long leaf AND
    // the long-example hash parent (2), "+" on both hash parents (2) — the
    // long-example parent carries both at once. The short leaf and the small
    // parent's example stay modal-free.
    await expect(popover.querySelectorAll('.reqore-menu-item-right-action').length).toBe(2);
    await expect(popover.querySelectorAll('.reqore-menu-item-left-action').length).toBe(2);

    // Long previews are single-line ellipsized at the RENDERED width
    // (container-intrinsic — the same item adapts to any popover width);
    // short previews keep normal wrapping.
    const descriptions = popover.querySelectorAll('.reqore-button-description');
    const longDescription = Array.from(descriptions).find((el) =>
      el.textContent?.includes('JVBERi0x')
    ) as HTMLElement;
    const shortDescription = Array.from(descriptions).find((el) =>
      el.textContent?.includes('invoice.pdf')
    ) as HTMLElement;
    await expect(getComputedStyle(longDescription).whiteSpace).toBe('nowrap');
    await expect(longDescription.scrollWidth).toBeGreaterThan(longDescription.clientWidth);
    await expect(getComputedStyle(shortDescription).whiteSpace).not.toBe('nowrap');

    await _testsClickButton({ selector: '.reqore-menu-item-right-action' });

    const modal = await waitFor(
      () => {
        const el = document.querySelector('.reqraft-template-example-value-modal');
        if (!el) throw new Error('modal not open yet');
        return el;
      },
      { timeout: 10000 }
    );

    // The modal holds the WHOLE value, down to the sentinel.
    const textarea = modal.querySelector('textarea') as HTMLTextAreaElement;
    await expect(textarea.value.endsWith('THE_VERY_END')).toBe(true);

    // Close it; opening/previewing must never have selected the item.
    fireEvent.click(modal.querySelector('.reqore-drawer-close-button'));
    await waitFor(
      () => {
        if (document.querySelector('.reqraft-template-example-value-modal')) {
          throw new Error('modal still open');
        }
      },
      { timeout: 10000 }
    );
    await expect(args.onChange).not.toHaveBeenCalled();

    // End on the informative frame for the visual snapshot: the popover with
    // the truncated preview and its "?" action visible (the assertions above
    // close everything, which would leave the capture showing an empty field).
    await _testsOpenTemplates();
    await _testsWaitForText('Attachment Body');
  },
};

/* The words of a list of templates in a pseudo-locale, as a host that translates its interface passes them: every
   text the list, its actions and its example-value window show is the host's, and none is English. */
const PSEUDO_TEMPLATE_LIST_LABELS = {
  exampleValue: (value: string) => `[Ëxämplé välüé → ${value}]`,
  showFullExampleValue: '[Šhöw thé whölé éxämplé välüé]',
  selectItem: '[Pîçk thîs rêçörd]',
  exampleValueTitle: '[Ëxämplé välüé]',
  copy: '[Çöpy]',
  copied: '[Thé éxämplé välüé wäs çöpîéd]',
  copyFailed:
    '[Thé éxämplé välüé çöüld nöt bé çöpîéd: thé brôwsér réfüséd. Šéléçt thé téxt änd çöpy ît yöürsélf.]',
};

/** The open tooltip that says `text`, once the pointer rests on what has it. */
const waitForTooltip = (text: string) =>
  waitFor(
    () => {
      const open = Array.from(document.querySelectorAll('.reqore-popover-content')).map(
        (popover) => popover.textContent || ''
      );
      if (!open.some((content) => content.includes(text))) {
        throw new Error(`no tooltip "${text}" yet: ${JSON.stringify(open)}`);
      }
    },
    { timeout: 10000 }
  );

export const TemplateListInAnotherLanguage: StoryObj<typeof meta> = {
  decorators: [(Story) => <div style={{ width: 480 }}>{Story()}</div>],
  // a secure page whose browser refuses the clipboard, and whose copy command does not copy either
  beforeEach: withStoryClipboard('refused'),
  args: {
    component: LongStringField,
    value: 'Some string',
    type: 'string',
    templates: buildTemplates(longExampleTemplates as any, PSEUDO_TEMPLATE_LIST_LABELS),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the list of templates with the words a host passes (a pseudo-locale here): each example value, the tooltips of the "?" (the whole example value) and "+" (pick this record) actions, and the example-value window, its Copy action and its notice. The browser refuses the clipboard and the copy command does not copy, so Copy shows the host\'s "could not copy" notice, and nothing is copied.',
      },
    },
  },
  play: async ({ args }) => {
    await _testsOpenTemplates();
    await _testsWaitForText('Attachment Body');

    const popover = document.querySelector('.reqore-popover-content');
    await expect(popover.textContent).toContain('[Ëxämplé välüé → invoice.pdf]');
    await expect(popover.textContent).toContain('[Ëxämplé välüé → JVBERi0x');
    await expect(popover.textContent).not.toContain('Example value');

    // the "?" action's tooltip, then the "+" action's
    await userEvent.hover(popover.querySelector('.reqore-menu-item-right-action'));
    await waitForTooltip(PSEUDO_TEMPLATE_LIST_LABELS.showFullExampleValue);
    await userEvent.unhover(popover.querySelector('.reqore-menu-item-right-action'));
    await userEvent.hover(popover.querySelector('.reqore-menu-item-left-action'));
    await waitForTooltip(PSEUDO_TEMPLATE_LIST_LABELS.selectItem);
    await userEvent.unhover(popover.querySelector('.reqore-menu-item-left-action'));

    await _testsClickButton({ selector: '.reqore-menu-item-right-action' });
    const modal = await waitFor(
      () => {
        const el = document.querySelector('.reqraft-template-example-value-modal');
        if (!el) throw new Error('modal not open yet');
        return el;
      },
      { timeout: 10000 }
    );
    // the window is headed with the template's name, and its action says the host's word
    await expect(modal.textContent).toContain('Attachment Body');
    const copy = Array.from(modal.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === PSEUDO_TEMPLATE_LIST_LABELS.copy
    );
    await expect(copy).toBeTruthy();
    await userEvent.click(copy);

    // the copy is refused: the host's notice says so, and no "copied" notice is shown
    const notices = await waitFor(
      () => {
        const shown = Array.from(document.querySelectorAll('.reqore-notification')).map(
          (notification) => notification.textContent || ''
        );
        if (!shown.some((content) => content.includes(PSEUDO_TEMPLATE_LIST_LABELS.copyFailed))) {
          throw new Error(`no "could not copy" notice yet: ${JSON.stringify(shown)}`);
        }
        return shown;
      },
      { timeout: 10000 }
    );
    await expect(
      notices.some((content) => content.includes(PSEUDO_TEMPLATE_LIST_LABELS.copied))
    ).toBe(false);
    await expect(notices.some((content) => content.includes('Could not copy'))).toBe(false);
    await expect(storyCopiedTexts()).toEqual([]);
    // previewing and copying never pick a template; the capture shows the window with the host's notice
    await expect(args.onChange).not.toHaveBeenCalled();
  },
};

/**
 * An EMPTY `any` field opens on the template selector, not the type picker.
 *
 * An `any` field has no editor of its own until a concrete type is chosen, so it
 * used to open on the type picker — making the author answer a question about
 * storage ("Text or Number?") before they could say what they meant, and often a
 * question they cannot answer, because the value they want is a reference to
 * something else whose type is not theirs to pick.
 *
 * The literal is still one menu item away: "Set custom value" in the ⋮ menu.
 * That is the right way round — picking a template is choosing from a list,
 * picking a literal is a decision.
 */
export const EmptyAnyOpensOnTemplates: StoryObj<typeof meta> = {
  args: {
    component: auto,
    type: 'any',
    allowTemplates: true,
    allowCustomValues: true,
    value: undefined,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AutoComponent`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'An untyped, empty field that accepts templates opens on an editor to type into, which offers the templates — never on a data-type picker.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    /* The editor itself, not a class: TemplateField puts `.template-selector`
       on every control it draws, the data-type picker included, so asserting
       the class passed while the story showed "Please select data type". */
    await waitFor(() => expect(canvasElement.querySelector('[contenteditable="true"]')).toBeTruthy(), {
      timeout: 5000,
    });
    expect(canvasElement.textContent).not.toContain('Please select data type');
    expect(canvasElement.textContent).not.toContain('Select template');
  },
};

/** A string mixing text with template references, as template mode edits it. */
const templateReferencesInText: StoryObj<typeof meta> = {
  args: {
    type: 'string',
    defaultType: 'string',
    defaultInternalType: 'string',
    value: 'Interface $local:id failed at $timestamp:now',
  },
  play: async ({ canvasElement }) => {
    const editor = await waitFor(
      () => {
        const element = canvasElement.querySelector<HTMLElement>('.template-selector [contenteditable="true"]');
        expect(element).toBeTruthy();
        return element!;
      },
      { timeout: 5000 }
    );
    // Each reference is its catalogue name; the text between them is untouched.
    await waitFor(() =>
      expect(Array.from(editor.querySelectorAll('.reqore-tag')).map((chip) => chip.textContent?.trim())).toEqual([
        'Interface ID',
        'Current Timestamp',
      ])
    );
    expect(editor.textContent).toContain('failed at');
    expect(editor.textContent).not.toContain('$local:id');
  },
};

export const TemplateReferencesInText: StoryObj<typeof meta> = {
  ...templateReferencesInText,
  parameters: {
    docs: {
      description: {
        story:
          'Renders TemplateField holding the string "Interface $local:id failed at $timestamp:now". Template mode draws each reference as a chip named from the catalog (Interface ID, Current Timestamp) inside an editor that can still be typed into; the text between them reads as typed.',
      },
    },
  },
};

export const TemplateReferencesInTextOnPhone: StoryObj<typeof meta> = {
  ...templateReferencesInText,
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'Renders the same string with two template references at phone width (390px): the named chips and the text around them wrap inside the editor rather than overflowing it.',
      },
    },
  },
};

/**
 * An `any` field that ALREADY HOLDS A LITERAL opens on that literal.
 *
 * The other half of the same choice, and the one that keeps it safe: defaulting
 * to the template view unconditionally would hide a value the author had already
 * typed, which reads as the value having been lost.
 */
export const AnyWithLiteralOpensOnTheValue: StoryObj<typeof meta> = {
  args: {
    component: auto,
    type: 'any',
    allowTemplates: true,
    allowCustomValues: true,
    value: 'already-typed',
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `StringComponent`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'An untyped field holding a literal keeps showing that literal — only an empty one defaults to the template selector. Where the field offers templates that editor is the chip editor (a contenteditable box), not a textarea, so the literal appears there.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    // The property that matters is that the VALUE is still on screen. Asserting
    // the absence of `.template-selector` would be wrong: that class is also on
    // a control that renders either way, so it says nothing about which view is
    // active.
    await waitFor(() => {
      // Its editor may be a field or, where templates are offered, the chip editor.
      const shown = [
        ...canvasElement.querySelectorAll<HTMLElement>('input, textarea, [contenteditable="true"]'),
      ].map((el) =>
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ?
          el.value
        : (el.textContent ?? '').replace(/\uFEFF/g, '').trim()
      );
      expect(shown).toContain('already-typed');
    });
  },
};

// --- written as text -----------------------------------------------------------
// A field that takes templates and custom values is ONE text field: a template chosen into it is a chip,
// text is written around it, and what the field holds is read from the text.

/** The row's fields as templates, each with its type, as a form's record templates carry them. */
const recordTemplates = {
  items: [
    {
      label: 'Fields of the row',
      items: [
        { label: 'pos', value: '$record:{pos}', badge: 'int', description: 'Position' },
        { label: 'bezeichnung', value: '$record:{bezeichnung}', badge: 'string', description: 'Description' },
        { label: 'liefertermin', value: '$record:{liefertermin}', badge: 'date', description: 'Delivery date' },
      ],
    },
  ],
};

/** The field, and what it holds: its value and that value's type, as the form receives them. */
const WrittenAsText = (args: any) => {
  const [held, setHeld] = useState<{ value: unknown; type?: string }>({ value: args.value, type: args.type });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
      <TemplateField
        {...args}
        value={held.value}
        onChange={(name: string, value: unknown, type?: string) => {
          args.onChange?.(name, value, type);
          setHeld({ value, type });
        }}
      />
      {/* no value at all (an emptied field) is told from null, which is a value */}
      <code
        className='held-value'
        data-value={held.value === undefined ? '' : JSON.stringify(held.value)}
        data-type={held.type ?? ''}
      >
        {held.value === undefined ? '(no value)' : `${JSON.stringify(held.value)} : ${held.type ?? ''}`}
      </code>
    </div>
  );
};

const held = (canvasElement: HTMLElement) => {
  const el = canvasElement.querySelector('.held-value') as HTMLElement;
  return { value: el.dataset.value ? JSON.parse(el.dataset.value) : undefined, type: el.dataset.type };
};

/** The text field of the template editor. */
const textField = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const el = canvasElement.querySelector<HTMLElement>('[data-slate-editor]');
    expect(el, 'the field written as text').toBeTruthy();
    return el as HTMLElement;
  });

/** Choose a template from the list the text field offers. */
const chooseTemplate = async (editor: HTMLElement, name: string) => {
  await userEvent.click(editor);
  const item = await waitFor(() => {
    const el = [...document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')].find((i) =>
      i.textContent?.includes(name)
    );
    expect(el, `the template ${name} on offer`).toBeTruthy();
    return el as HTMLElement;
  });
  await userEvent.click(item);
};

export const WrittenAsTextTemplateAlone: StoryObj<typeof meta> = {
  args: { type: 'any', allowTemplates: true, allowCustomValues: true, templates: recordTemplates as any, filterTemplatesByType: false },
  render: WrittenAsText,
  parameters: {
    docs: {
      description: {
        story:
          'Renders an untyped (any) field written as text. A template chosen into it is a chip, and while it stands alone the value is that template, of the template\'s own type: the whole-number field pos makes the value a whole number.',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    await chooseTemplate(editor, 'pos');
    await waitFor(() => expect(held(canvasElement)).toEqual({ value: '$record:{pos}', type: 'int' }));
    expect(editor.textContent).toContain('pos');
  },
};

export const WrittenAsTextTextAroundTheTemplate: StoryObj<typeof meta> = {
  args: { ...WrittenAsTextTemplateAlone.args, value: '$record:{pos}' },
  render: WrittenAsText,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WrittenAsTextTemplateAlone`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders an untyped field holding the template pos. Text written around it makes the value text ($record:{pos} Stk.); deleting that text again leaves the template alone, and the value is a whole number again.',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    await waitFor(() => expect(editor.textContent).toContain('pos'));
    // text after the chip
    await userEvent.type(editor, ' Stk.');
    await waitFor(() => expect(held(canvasElement)).toEqual({ value: '$record:{pos} Stk.', type: 'string' }));
    // and gone again: the template alone, of its own type
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}');
    await waitFor(() => expect(held(canvasElement)).toEqual({ value: '$record:{pos}', type: 'int' }));
  },
};

export const WrittenAsTextNumberWithATemplate: StoryObj<typeof meta> = {
  args: {
    type: 'int',
    value: '$record:{pos}',
    allowTemplates: true,
    allowCustomValues: true,
    componentFromType: true,
    templates: recordTemplates as any,
  },
  render: WrittenAsText,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WrittenAsTextNumberEmptiedKeepsItsField`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a whole-number field holding the template pos: the template is a chip in a text field, not a picker that holds it and nothing else. A number written in its place is the number (12, a whole number); text that is not one is kept as written for the form to flag.',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    await waitFor(() => expect(editor.textContent).toContain('pos'));
    expect(held(canvasElement)).toEqual({ value: '$record:{pos}', type: 'int' });
    // a literal of the field's type
    // the template deleted (it is one chip) and a number written instead
    await userEvent.type(editor, '{Backspace}{Backspace}12');
    await waitFor(() => expect(held(canvasElement)).toEqual({ value: 12, type: 'int' }));
  },
};

export const WrittenAsTextNumberEmptiedKeepsItsField: StoryObj<typeof meta> = {
  args: {
    type: 'int',
    value: '$record:{pos}',
    allowTemplates: true,
    allowCustomValues: true,
    componentFromType: true,
    templates: recordTemplates as any,
  },
  render: WrittenAsText,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a whole-number field holding the template pos, whose chip is deleted: the field is empty, and it is still the text field the author is writing in, with the cursor in it, so the number typed next is the value.',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    await waitFor(() => expect(editor.textContent).toContain('pos'));
    await userEvent.click(editor);
    await userEvent.keyboard('{Backspace}{Backspace}');
    await waitFor(() => expect(held(canvasElement).value).toBeUndefined());
    await sleep(300);
    // the same text field, the cursor still in it: no other editor was put in its place
    expect(editor.isConnected).toBe(true);
    expect(editor.contains(document.activeElement) || editor === document.activeElement).toBe(true);
    await userEvent.keyboard('7');
    await waitFor(() => expect(held(canvasElement)).toEqual({ value: 7, type: 'int' }));
  },
};

export const WrittenAsTextChipOfAnotherType: StoryObj<typeof meta> = {
  args: {
    type: 'bool',
    value: '$record:{pos} Stk.',
    allowTemplates: true,
    allowCustomValues: true,
    componentFromType: true,
    templates: recordTemplates as any,
  },
  render: WrittenAsText,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a yes/no field holding the whole-number field pos with text after it. Its chip reads "pos", as the catalog names it, though a yes/no field offers only yes/no fields: chips used to be named from that offered list, and a field not on it read as its reference ("record: pos").',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    await waitFor(() => expect(editor.querySelector('.reqore-tag')).toBeTruthy());
    const chip = editor.querySelector('.reqore-tag')?.textContent?.replace(/\uFEFF/g, '').trim();
    expect(chip).toBe('pos');
  },
};

/** The field with a host's own "Clear value", as a form's card has. */
const WrittenAsTextWithHostClear = (args: any) => {
  const [held, setHeld] = useState<{ value: unknown; type?: string }>({ value: args.value, type: args.type });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
      <TemplateField
        {...args}
        value={held.value}
        onChange={(_name: string, value: unknown, type?: string) => setHeld({ value, type })}
      />
      <button type='button' className='host-clear' onClick={() => setHeld({ value: undefined, type: args.type })}>
        Clear value
      </button>
      <code className='held-value' data-value={held.value === undefined ? '' : JSON.stringify(held.value)} data-type={held.type ?? ''}>
        {held.value === undefined ? '(no value)' : `${JSON.stringify(held.value)} : ${held.type ?? ''}`}
      </code>
    </div>
  );
};

export const WrittenAsTextClearedByItsHost: StoryObj<typeof meta> = {
  args: {
    type: 'bool',
    value: '$record:{pos}',
    allowTemplates: true,
    allowCustomValues: true,
    componentFromType: true,
    templates: recordTemplates as any,
  },
  render: WrittenAsTextWithHostClear,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a yes/no field holding the field pos, beside its host\'s "Clear value" (a form card has one). Cleared by the host, the field is empty: it used to go on showing pos, because the text field kept its own copy of what it held.',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    await waitFor(() => expect(editor.textContent).toContain('pos'));
    await userEvent.click(canvasElement.querySelector('.host-clear') as HTMLElement);
    await waitFor(() => expect(held(canvasElement).value).toBeUndefined());
    await waitFor(() => expect(canvasElement.textContent).not.toContain('pos'));
  },
};

export const WrittenAsTextExpressionDetected: StoryObj<typeof meta> = {
  args: {
    type: 'any',
    allowTemplates: true,
    allowCustomValues: true,
    allowFunctions: true,
    allowTextExpressions: true,
    expressions: storyExpressions as any,
    templates: recordTemplates as any,
    filterTemplatesByType: false,
  },
  render: WrittenAsText,
  parameters: {
    docs: {
      description: {
        story:
          'Renders an untyped field written as text. An expression written in it (1 + 2) is detected and offered: it is also valid text here, so nothing changes until the author takes it as an expression.',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    await userEvent.click(editor);
    await userEvent.keyboard('1 + 2');
    await waitFor(() => expect(canvasElement.querySelector('.dpql-detected-offer')).toBeTruthy(), { timeout: 10000 });
    expect(held(canvasElement)).toEqual({ value: '1 + 2', type: 'string' });
  },
};

export const ExpressionOpensOnText: StoryObj<typeof meta> = {
  args: {
    type: 'bool',
    defaultType: 'bool',
    allowFunctions: true,
    allowTextExpressions: true,
    isFunction: true,
    expressions: storyExpressions as any,
    templates: recordTemplates as any,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a yes/no field written as an expression outside a form\'s value field (a row rule\'s condition is one): it opens on its Text view, the first of Text · Visual, ready to be written in. It opened on Visual, on an empty "Select operation", unless the expression had just been typed as text.',
      },
    },
  },
  async play({ canvasElement }) {
    const toggle = (name: string) =>
      [...canvasElement.querySelectorAll<HTMLElement>('.expression-field button')].find(
        (button) => button.textContent?.trim() === name
      );
    await waitFor(() => expect(toggle('Text')).toBeTruthy());
    const buttons = [...canvasElement.querySelectorAll<HTMLElement>('.expression-field button')]
      .map((button) => button.textContent?.trim())
      .filter((name) => name === 'Text' || name === 'Visual');
    expect(buttons).toEqual(['Text', 'Visual']);
    await waitFor(() => expect(canvasElement.querySelector('.expression-field [data-slate-editor]')).toBeTruthy());
    expect(canvasElement.textContent).not.toContain('Choose what this expression does');
  },
};

const expressionWithTemplates = {
  type: 'bool',
  defaultType: 'bool',
  allowFunctions: true,
  allowTextExpressions: true,
  isFunction: true,
  expressions: storyExpressions as any,
  templates: recordTemplates as any,
};

/**
 * Opens the template picker of an expression's text with its button, as soon as there is one, at its Template
 * contexts: a click as the field comes up is a click, and the editor settling did not put the picker away.
 */
const openTemplateContexts = async (canvasElement: HTMLElement) => {
  const button = await waitFor(
    () => {
      const found = canvasElement.querySelector<HTMLElement>('.smart-editor-template-button');
      expect(found).toBeTruthy();
      return found!;
    },
    { timeout: 10000 }
  );
  await userEvent.click(button);
  await userEvent.click(await pickerRow('Template contexts'));
};

/** A row's action, where it has one, beside the row in the list. */
const useOfRow = (row: HTMLElement) => row.parentElement!.querySelector('.template-picker-use');

export const TemplateContextsOfferWhatCanBeTaken: StoryObj<typeof meta> = {
  args: expressionWithTemplates,
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Template contexts of an expression, open. A context with keys to choose from ($local:) opens on them and has Use, to take it whole. One with none to choose from is shown as what it gives ($fsminput:*), with no arrow and no Use. One that reads an argument ($rest:) says so, with no arrow, as there is no list to open.',
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await openTemplateContexts(canvasElement);
    /* Where the pick goes: the start of the empty text, inside its padding. The picker opens there, from the button as
       from a click in the text, the first time as every time (#162: the picker opened at the far right end of
       the empty text, by its button, and a click in the text then opened it at the start). */
    const textStart = () => {
      const text = canvasElement.querySelector<HTMLElement>('[data-slate-editor]')!;
      const leaf = text.querySelector<HTMLElement>('[data-slate-leaf]') ?? text;
      return leaf.getBoundingClientRect().left;
    };
    const pickerLeft = () => document.querySelector('.reqore-popover-content')!.getBoundingClientRect().left;
    const atTheTextStart = () =>
      waitFor(() => {
        expect(Math.abs(pickerLeft() - textStart()), 'the picker at the start of the text').toBeLessThanOrEqual(2);
        const text = canvasElement.querySelector('[data-slate-editor]')!.getBoundingClientRect();
        expect(document.querySelector('.reqore-popover-content')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(
          text.top
        );
      });
    await atTheTextStart();
    /* The window's width changes with the picker open: it stays where it was opened. The
       picture is taken at this size. */
    await atTheCaptureSize(parameters);
    await atTheTextStart();
    const local = await pickerRow('$local:');
    await expect(local.classList.contains('template-picker-group')).toBe(true);
    await expect(useOfRow(local)).toBeTruthy();
    const whole = await pickerRow('$fsminput:*');
    await expect(whole.classList.contains('template-picker-group')).toBe(false);
    await expect(useOfRow(whole)).toBeNull();
    await expect(document.querySelector('.template-picker-row[data-label="$fsminput:"]')).toBeNull();
    const rest = await pickerRow('$rest:');
    await expect(rest.classList.contains('template-picker-group')).toBe(false);
    await expect(useOfRow(rest)).toBeNull();
    // put away and opened again from the button, and then by a click in the text: where it was the first time
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('.template-picker')).toBeNull());
    await userEvent.click(canvasElement.querySelector<HTMLElement>('.smart-editor-template-button')!);
    await pickerRow('Template contexts');
    await atTheTextStart();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('.template-picker')).toBeNull());
    await userEvent.click(canvasElement.querySelector<HTMLElement>('[data-slate-editor]')!);
    await pickerRow('Template contexts');
    await atTheTextStart();
    // the picture is of the contexts, open
    await userEvent.click(await pickerRow('Template contexts'));
    await pickerRow('$local:');
  },
};

/** The same list on a phone: under the field, on the screen, its rows as big as a finger needs. */
export const TemplateContextsOnAPhone: StoryObj<typeof meta> = {
  tags: ['touch'],
  args: expressionWithTemplates,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          "Renders the Template contexts of an expression on a phone (390 px, touch), opened from the template button: the picker is under the field and inside the screen, and its rows fit it.",
      },
    },
  },
  async play({ canvasElement }) {
    await withTouchScreen(async (touch) => {
      const button = await waitFor(
        () => {
          const found = canvasElement.querySelector<HTMLElement>('.smart-editor-template-button');
          expect(found).toBeTruthy();
          return found!;
        },
        { timeout: 10000 }
      );
      await touch.tap(button);
      await touch.tap(await pickerRow('Template contexts'));
      const whole = await pickerRow('$fsminput:*');
      const picker = document.querySelector('.template-picker')!.getBoundingClientRect();
      await expect(picker.left).toBeGreaterThanOrEqual(0);
      await expect(picker.right).toBeLessThanOrEqual(window.innerWidth);
      await expect(picker.top).toBeGreaterThanOrEqual(button.getBoundingClientRect().bottom - 1);
      expectRowsFit([whole]);
    });
  },
};

export const AContextWithNothingInItIsTakenByAClick: StoryObj<typeof meta> = {
  // a value of any type: the whole of a context is no yes/no, and only what parses is the field's value
  args: { ...expressionWithTemplates, type: 'any', defaultType: 'any' },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the list is pictured by `TemplateContextsOfferWhatCanBeTaken`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Template contexts of an expression and clicks $fsminput:*. The field holds the value, the picker closes, and no box asks for a key.',
      },
    },
  },
  async play({ canvasElement, args }) {
    await openTemplateContexts(canvasElement);
    await userEvent.click(await pickerRow('$fsminput:*'));
    await waitFor(() => expect(document.querySelector('.template-picker')).toBeNull());
    await expect(document.querySelector('.template-picker-key')).toBeNull();
    // the field holds it, as its chip and as its value
    await waitFor(() =>
      expect(
        canvasElement.querySelector('.expression-field [data-slate-editor]')?.textContent
      ).toContain('fsminput')
    );
    await userEvent.click(canvasElement.ownerDocument.body);
    await waitFor(
      () => expect(JSON.stringify((args.onChange as any).mock.lastCall ?? null)).toContain('$fsminput:*'),
      { timeout: 10000 }
    );
    await expect(canvasElement.textContent).not.toContain("isn't finished");
  },
};

export const WrittenAsTextNullStaysAValue: StoryObj<typeof meta> = {
  args: { type: 'any', value: null, allowTemplates: true, allowCustomValues: true, templates: recordTemplates as any, filterTemplatesByType: false },
  render: WrittenAsText,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WrittenAsTextNumberEmptiedKeepsItsField`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders an untyped field holding null, the literal that says "no value". It is a value, not an empty field: the field shows null, written as text, where it used to look exactly like a field holding nothing. Deleting it leaves the field empty - no value at all - and writing null again makes it null again.',
      },
    },
  },
  async play({ canvasElement }) {
    const editor = await textField(canvasElement);
    const shown = () => editor.textContent?.replace(/\uFEFF/g, '').trim();
    await waitFor(() => expect(shown()).toBe('null'));
    await sleep(300);
    expect(held(canvasElement).value).toBeNull();
    expect(canvasElement.textContent).not.toContain('Value is empty');
    // deleted, the field is empty: no value, which is not null
    await userEvent.click(editor);
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}');
    await waitFor(() => expect(held(canvasElement).value).toBeUndefined());
    await waitFor(() => expect(shown()).toBe(''));
    // null written again is null
    await userEvent.keyboard('null');
    await waitFor(() => expect(held(canvasElement)).toEqual({ value: null, type: 'any' }));
  },
};

export const WrittenAsTextAllowedValues: StoryObj<typeof meta> = {
  args: {
    type: 'string',
    component: auto,
    allowTemplates: true,
    allowCustomValues: true,
    templates: recordTemplates as any,
    allowed_values: [
      // as a form's allowed values carry them: each value with its type
      { name: 'open', display_name: 'Open', value: { type: 'string', value: 'open' } },
      { name: 'closed', display_name: 'Closed', value: { type: 'string', value: 'closed' } },
    ] as any,
  },
  render: WrittenAsText,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a field with fixed choices (Open, Closed) that also takes templates: it keeps its list of choices, each named - it is not written as text, since anything else written would not be one of them. Choosing Closed gives closed.',
      },
    },
  },
  async play({ canvasElement }) {
    const closed = await within(canvasElement).findByText('Closed');
    expect(within(canvasElement).getByText('Open')).toBeTruthy();
    expect(canvasElement.querySelector('[data-slate-editor]')).toBeNull();
    await userEvent.click(closed.closest('.reqore-checkbox') as HTMLElement);
    await waitFor(() => expect(held(canvasElement).value).toBe('closed'));
  },
};

export const WrittenAsTextDateKeepsItsControl: StoryObj<typeof meta> = {
  args: {
    type: 'date',
    allowTemplates: true,
    allowCustomValues: true,
    componentFromType: true,
    templates: recordTemplates as any,
    filterTemplatesByType: false,
  },
  render: WrittenAsText,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a date field that takes templates. It keeps its date control, with the templates offered beside it ($): chosen, the template liefertermin is the value, shown in the template control, whose × returns to the date.',
      },
    },
  },
  async play({ canvasElement }) {
    const pick = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[aria-label="Use a template"]');
      expect(el, 'templates offered beside the date').toBeTruthy();
      return el as HTMLElement;
    });
    expect(canvasElement.querySelector('[data-slate-editor]')).toBeNull();
    await userEvent.click(pick);
    const item = await waitFor(() => {
      const el = [...document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')].find((i) =>
        i.textContent?.includes('liefertermin')
      );
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(item);
    await waitFor(() => expect(held(canvasElement).value).toBe('$record:{liefertermin}'));
    await waitFor(() => expect(canvasElement.textContent).toContain('liefertermin'));
  },
};

export const WrittenAsTextNumberPicksATemplate: StoryObj<typeof meta> = {
  args: {
    type: 'int',
    allowTemplates: true,
    allowCustomValues: true,
    componentFromType: true,
    templates: recordTemplates as any,
  },
  render: WrittenAsText,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WrittenAsTextTemplateAlone`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders an empty whole-number field that takes templates. It is typed freely; the template pos chosen from the list its first click opens is the value, a chip in the text field the value is then written in, and text written after it is written around it.',
      },
    },
  },
  async play({ canvasElement }) {
    const input = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLInputElement>('input');
      expect(el).toBeTruthy();
      return el as HTMLInputElement;
    });
    await userEvent.click(input);
    const item = await waitFor(() => {
      const el = [...document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')].find((i) =>
        i.textContent?.includes('pos')
      );
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(item);
    const editor = await textField(canvasElement);
    await waitFor(() => expect(held(canvasElement)).toEqual({ value: '$record:{pos}', type: 'int' }));
    await waitFor(() => expect(editor.textContent).toContain('pos'));
    await sleep(500);
    // nothing took it away again
    expect(held(canvasElement)).toEqual({ value: '$record:{pos}', type: 'int' });
  },
};

/**
 * A type the server's type catalogue lists and reqraft's built-in copy does not: an order reference, which takes
 * text. A field of it was offered no templates: the template list was filtered by the built-in copy, never by the
 * server's answer.
 */
const ORDER_REFERENCE_TYPE: IQorusTypeObject = {
  name: 'order-ref',
  display_name: 'Order reference',
  sentence_form: 'an order reference',
  short_desc: 'A reference to an order',
  desc: 'A reference to an order',
  types_accepted: ['order-ref', 'string', 'richtext'],
  exact_match: ['order-ref', 'string', 'richtext'],
};

/** The names of the templates the open template list offers, in its order. */
const offeredTemplateNames = (): string[] => {
  const names = templates._context.items.map((item) => item.display_name);
  return [...document.querySelectorAll('.reqore-popover-content .reqore-menu-item')].map(
    (item) => names.find((name) => item.textContent?.includes(name)) ?? item.textContent ?? ''
  );
};

/** A click on the template the field holds, and the templates the list it opens offers. */
const expectOfferedTemplates = async (canvasElement: HTMLElement, expected: string[]) => {
  const selector = await waitFor(() => {
    const el = canvasElement.querySelector<HTMLElement>('.template-selector.reqore-control');
    expect(el, 'the template the field holds').toBeTruthy();
    return el as HTMLElement;
  });
  await userEvent.click(selector);
  await waitFor(() => expect(offeredTemplateNames()).toEqual(expected), { timeout: 10000 });
};

/** A story at phone width (390 px), in Storybook's UI and in qlip's capture. */
const onAPhone = {
  globals: { viewport: { value: 'phone' } },
  parameters: {
    viewport: {
      options: {
        phone: {
          name: 'Phone',
          styles: { width: `${PHONE_VIEWPORT.width}px`, height: `${PHONE_VIEWPORT.height}px` },
        },
      },
    },
    qlip: { viewport: PHONE_VIEWPORT },
  },
};

export const ATypeOnlyTheServerListsIsOfferedItsTemplates: StoryObj<typeof meta> = {
  args: { component: string, type: 'order-ref', value: '$local:name', allowTemplates: true },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ShowsTemplatesListForNumber`.
    qlip: { skip: true },
    mockData: [
      {
        url: storyApiUrl('system/qorus-type-info'),
        method: 'GET',
        status: 200,
        response: [...defaultQorusTypes, ORDER_REFERENCE_TYPE],
      },
    ],
    docs: {
      description: {
        story:
          "Renders TemplateField for an order reference, a type the server's type catalog lists and reqraft's built-in copy does not, holding the template Interface Name, and opens its list of templates: the list offers the templates an order reference takes by the server's catalog - Interface Name, Interface Type and Interface Version, the text ones - where it offered none.",
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await atTheCaptureSize(parameters);
    await expectOfferedTemplates(canvasElement, [
      'Interface Name',
      'Interface Type',
      'Interface Version',
    ]);
  },
};

export const ATypeOnlyTheServerListsIsOfferedItsTemplatesOnAPhone: StoryObj<typeof meta> = {
  ...ATypeOnlyTheServerListsIsOfferedItsTemplates,
  globals: onAPhone.globals,
  parameters: {
    ...ATypeOnlyTheServerListsIsOfferedItsTemplates.parameters,
    ...onAPhone.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ATemplatesTypeIsNamedInTheListOnAPhone`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "The same field at phone width (390 px): the list offers the text templates, by the server's catalog.",
      },
    },
  },
};

export const AnUnlistedTypeIsOfferedItsBaseTypesTemplates: StoryObj<typeof meta> = {
  args: {
    component: Number,
    type: 'qoretechnologies/order-id',
    base_type: 'int',
    value: '$local:id',
    allowTemplates: true,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ShowsTemplatesListForNumber`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders TemplateField for qoretechnologies/order-id, a user type no type catalog lists, whose base type is a whole number, holding the template Interface ID, and opens its list of templates: the list offers its base type's templates - Epoch Seconds and Interface ID, the whole-number ones - where it offered none.",
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await atTheCaptureSize(parameters);
    await expectOfferedTemplates(canvasElement, ['Epoch Seconds', 'Interface ID']);
  },
};

export const AnUnlistedTypeIsOfferedItsBaseTypesTemplatesOnAPhone: StoryObj<typeof meta> = {
  ...AnUnlistedTypeIsOfferedItsBaseTypesTemplates,
  globals: onAPhone.globals,
  parameters: {
    ...onAPhone.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ATemplatesTypeIsNamedInTheListOnAPhone`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "The same field at phone width (390 px): the list offers its base type's templates, the whole-number ones.",
      },
    },
  },
};

/**
 * Templates of the order's data, as the server names them: a total of qoretechnologies/money and a due date of
 * qoretechnologies/due, user types no type catalogue lists, each with the base type of its values (`base_type`), and
 * a count, a whole number.
 */
const ORDER_TEMPLATES = buildTemplates({
  order: {
    display_name: 'Order',
    items: [
      {
        display_name: 'Total',
        value: '$local:total',
        type: 'qoretechnologies/money',
        base_type: 'number',
        example_value: 120.5,
      },
      {
        display_name: 'Due',
        value: '$local:due',
        type: 'qoretechnologies/due',
        base_type: 'date',
        example_value: '2026-07-01T00:00:00Z',
      },
      { display_name: 'Count', value: '$local:count', type: 'int', example_value: 3 },
    ],
  },
});

/** The names of the templates of `ORDER_TEMPLATES` the open list offers, in its (alphabetical) order. */
const offeredOrderTemplates = (): string[] =>
  [...document.querySelectorAll('.reqore-popover-content .reqore-menu-item')].map(
    (item) =>
      ['Total', 'Due', 'Count'].find((name) => item.textContent?.includes(name)) ??
      item.textContent ??
      ''
  );

export const ATemplateOfAnUnlistedTypeFitsAsItsBaseType: StoryObj<typeof meta> = {
  args: {
    component: Number,
    type: 'number',
    value: '$local:count',
    allowTemplates: true,
    templates: ORDER_TEMPLATES,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ShowsTemplatesListForNumber`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders TemplateField for a number holding the template Count, and opens its list of templates: it offers Count and Total, a template of qoretechnologies/money - a user type no type catalog lists, whose values are numbers by its base type; not Due, whose base type is a date. Total was not offered.",
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await atTheCaptureSize(parameters);
    const selector = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('.template-selector.reqore-control');
      expect(el, 'the template the field holds').toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(selector);
    await waitFor(() => expect(offeredOrderTemplates()).toEqual(['Count', 'Total']), {
      timeout: 10000,
    });
  },
};

export const ATemplateOfAnUnlistedTypeFitsAsItsBaseTypeOnAPhone: StoryObj<typeof meta> = {
  ...ATemplateOfAnUnlistedTypeFitsAsItsBaseType,
  globals: onAPhone.globals,
  parameters: {
    ...onAPhone.parameters,
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ATemplatesTypeIsNamedInTheListOnAPhone`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The same field at phone width (390 px): the list offers Count, and Total by its base type.',
      },
    },
  },
};

/**
 * Templates of every kind of type a template can have: types the catalogue lists (a whole number, text), a user type
 * with its base type (qoretechnologies/money, a number), a user type with none (qoretechnologies/status) and a type
 * named by nothing (legacy-code).
 */
const TYPED_TEMPLATES = buildTemplates({
  order: {
    display_name: 'Order',
    items: [
      { display_name: 'Count', value: '$local:count', type: 'int', example_value: 3 },
      { display_name: 'Note', value: '$local:note', type: 'string', example_value: 'rush' },
      {
        display_name: 'Total',
        value: '$local:total',
        type: 'qoretechnologies/money',
        base_type: 'number',
        example_value: 120.5,
      },
      {
        display_name: 'Status',
        value: '$local:status',
        type: 'qoretechnologies/status',
        example_value: 'open',
      },
      { display_name: 'Legacy', value: '$local:legacy', type: 'legacy-code', example_value: 'A7' },
    ],
  },
});

/** What each template's row of the open list says of its type, by the template's name. */
const TYPE_NAMES = {
  Count: 'Whole number',
  Note: 'Text',
  Total: 'Exact number',
  Status: 'qoretechnologies/status',
  Legacy: 'Unknown type',
};

export const ATemplatesTypeIsNamedInTheList: StoryObj<typeof meta> = {
  args: {
    component: string,
    type: 'string',
    value: '$local:note',
    allowTemplates: true,
    templates: TYPED_TEMPLATES,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ShowsTemplatesListForNumber`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders TemplateField for text holding the template Note, and opens its list of templates: each row names its template\'s type - Whole number, Text; Exact number for qoretechnologies/money, a user type whose values are numbers by its base type; qoretechnologies/status, a user type with no base type, by its path; Unknown type for legacy-code - where it said int, string, qoretechnologies/money and legacy-code.',
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await atTheCaptureSize(parameters);
    const selector = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('.template-selector.reqore-control');
      expect(el, 'the template the field holds').toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(selector);
    const row = (name: string) =>
      [...document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')].find(
        (item) => item.textContent?.startsWith(name)
      );
    await waitFor(() => expect(row('Legacy')).toBeTruthy(), { timeout: 10000 });
    for (const [name, typeName] of Object.entries(TYPE_NAMES)) {
      expect(row(name)?.textContent, name).toContain(typeName);
    }
    // never the type's code
    expect(row('Count')?.textContent).not.toMatch(/\bint\b/);
    expect(row('Note')?.textContent).not.toMatch(/\bstring\b/);
    expect(row('Total')?.textContent).not.toContain('qoretechnologies/money');
    expect(row('Legacy')?.textContent).not.toContain('legacy-code');
  },
};

export const ATemplatesTypeIsNamedInTheListOnAPhone: StoryObj<typeof meta> = {
  ...ATemplatesTypeIsNamedInTheList,
  globals: onAPhone.globals,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story:
          "The same list at phone width (390 px): each row names its template's type, never its code.",
      },
    },
  },
};

/** A field of a user type with its base type, holding concat(...), which gives text. */
const concatIn = (type: string, base_type: string): Record<string, unknown> => ({
  allowFunctions: true,
  isFunction: true,
  value: {
    exp: 'concat',
    args: [
      { type: 'string', value: 'SO-' },
      { type: 'string', value: '$local:name' },
    ],
  },
  type,
  defaultType: type,
  base_type,
  component: auto,
  fixed: true,
  fluid: false,
  expressions: storyExpressions,
  templates: buildTemplates(templates as never),
  onChange: fn(),
});

/** The expression's type mismatch, as a field's builder says it. */
const MISMATCH = /This expression gives .*(but the value here must be|which cannot be used here)/;

export const AnExpressionFitsAFieldOfAnUnlistedTypeByItsBaseType: StoryObj<typeof meta> = {
  render: () => (
    <div style={{ display: 'flex', flexFlow: 'column', gap: 10 }}>
      <div className='order-ref-place'>
        <TemplateField {...(concatIn('qoretechnologies/order-ref', 'string') as any)} />
      </div>
      <div className='due-place'>
        <TemplateField {...(concatIn('qoretechnologies/due', 'date') as any)} />
      </div>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Renders two fields holding concat(...), an expression that gives text: one of qoretechnologies/order-ref, a user type no type catalog lists whose base type is text, and one of qoretechnologies/due, whose base type is a date. The first takes it - it said "This expression gives text, which cannot be used here" - and the second does not, and says it takes a date and time.',
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await atTheCaptureSize(parameters);
    const place = (name: string) => canvasElement.querySelector(`.${name}`)?.textContent ?? '';
    // the server has said what the expression gives: the date field refuses it
    await waitFor(() => expect(place('due-place')).toMatch(MISMATCH), { timeout: 10000 });
    // the text field takes it, by its base type
    expect(place('order-ref-place')).not.toMatch(MISMATCH);
    // and the date field is said to take a date, by its base type
    expect(place('due-place')).toContain('a date');
  },
};

export const AnExpressionFitsAFieldOfAnUnlistedTypeByItsBaseTypeOnAPhone: StoryObj<typeof meta> = {
  ...AnExpressionFitsAFieldOfAnUnlistedTypeByItsBaseType,
  globals: onAPhone.globals,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story:
          'The same two fields at phone width (390 px): the text field of a user type takes the expression, the date one does not.',
      },
    },
  },
};

/** A hash field and a text field, each holding what is picked in it. */
const TwoRecordFields = (args: React.ComponentProps<typeof TemplateField>) => {
  const [order, setOrder] = useState<unknown>();
  const [note, setNote] = useState<unknown>();
  return (
    <>
      <TemplateField
        {...args}
        type='hash'
        label='Whole order'
        value={order}
        onChange={(name, value, type) => {
          args.onChange?.(name, value, type);
          setOrder(value);
        }}
      />
      <TemplateField
        {...args}
        type='string'
        name='note'
        label='Order note'
        value={note}
        onChange={(name, value, type) => {
          args.onChange?.(name, value, type);
          setNote(value);
        }}
      />
    </>
  );
};

/**
 * A field that takes a record (a hash) is given a Qog state's data whole as well as opened; a text field, though
 * text takes any value, is not: a field of any type or a hash yes, a scalar no.
 */
export const AStateIsTakenWholeByARecordField: StoryObj<typeof meta> = {
  args: { templates: QOG_FIELD_TEMPLATES as never, allowCustomValues: false, name: 'order' },
  render: (args) => <TwoRecordFields {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          'The picker of a text field, Order note, offers Receive order to open only. A hash field\'s picker, ' +
          "Whole order, has Use beside each state; Use sets the field to the state's whole data, " +
          '$data:{receive_order}, of type hash, and the picker opened again shows the states with Use. Each ' +
          'picker fills its popover.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const row = (label: string) =>
      waitFor(
        () => {
          const found = document.querySelector<HTMLElement>(`.template-picker-row[data-label="${label}"]`);
          expect(found, `the row ${label}`).toBeTruthy();
          return found!;
        },
        { timeout: 15000 }
      );
    const uses = () =>
      Array.from(document.querySelectorAll('.template-picker-use')).map((use) => use.getAttribute('aria-label'));
    // a text field: Receive order opens only, and the picker fills its popover
    await userEvent.click(await canvas.findByText('Order note'));
    await row('Receive order');
    expect(uses(), 'no Use in a text field').toEqual([]);
    expectPickerFillsItsPopover();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelectorAll('.template-picker')).toHaveLength(0));
    // a hash field: Use beside each state, which takes it whole
    await userEvent.click(await canvas.findByText('Whole order'));
    await waitFor(() => expect(uses()).toEqual(['Use Look up customer', 'Use Receive order']));
    expectPickerFillsItsPopover();
    const state = await row('Receive order');
    await userEvent.click(state.parentElement!.querySelector<HTMLElement>('.template-picker-use')!);
    await waitFor(() =>
      expect(args.onChange).toHaveBeenLastCalledWith('order', '$data:{receive_order}', 'hash')
    );
    // opened again, as a person reads it: the states with Use
    await waitFor(() => expect(document.querySelectorAll('.template-picker')).toHaveLength(0));
    await userEvent.click(await canvas.findByText('Receive order'));
    await waitFor(() => expect(uses()).toEqual(['Use Look up customer', 'Use Receive order']));
  },
};

/**
 * A field in a drawer at the window's right edge, written as text, as a Qog state's options are: its template picker
 * is opened by a click at the end of its text.
 */
const InADrawerAtTheRight = (args: any) => {
  const [value, setValue] = useState(args.value);
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%', minHeight: 640 }}>
      <div className='story-drawer' style={{ width: 420, padding: 16, boxSizing: 'border-box' }}>
        <div style={{ width: 260 }}>
          <TemplateField
            {...args}
            value={value}
            onChange={(name: string, changed: unknown) => {
              args.onChange?.(name, changed);
              setValue(changed);
            }}
          />
        </div>
      </div>
    </div>
  );
};

/** No row of the picker's list is cut through by its edge: each is wholly in view, or wholly scrolled out of it. */
const expectNoRowCut = () => {
  const list = document.querySelector<HTMLElement>('.template-picker .template-picker-list')!;
  const box = list.getBoundingClientRect();
  const rows = Array.from(list.querySelectorAll<HTMLElement>('.template-picker-row'));
  expect(rows.length, 'the rows').toBeGreaterThan(0);
  for (const row of rows) {
    const at = row.getBoundingClientRect();
    const whole = at.top >= box.top - 1 && at.bottom <= box.bottom + 1;
    const out = at.top >= box.bottom - 1 || at.bottom <= box.top + 1;
    expect(whole || out, `the row ${row.getAttribute('data-label')} is not cut by the list's edge`).toBe(true);
  }
};

export const APickerOpenedInTheTextStaysAtTheCaretInItsDrawer: StoryObj<typeof meta> = {
  args: {
    type: 'any',
    allowTemplates: true,
    allowCustomValues: true,
    templates: QOG_FIELD_TEMPLATES as never,
    filterTemplatesByType: false,
    value: 'This Qog was run at by',
    name: 'message',
  },
  render: InADrawerAtTheRight,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a field written as text in a drawer at the right edge of the window, and clicks at the end of its text: the template picker opens at the caret, below it, slid left only as far as the window needs, never out of the drawer over the page, and its list shows only whole rows.',
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await atTheCaptureSize(parameters);
    const editor = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('[data-slate-editor]');
      expect(found, 'the field written as text').toBeTruthy();
      return found!;
    });
    // a click right of the text puts the caret at its end, as a click in a Qog's message did
    const field = editor.getBoundingClientRect();
    await userEvent.pointer({
      keys: '[MouseLeft]',
      target: editor,
      coords: { clientX: field.right - 4, clientY: field.top + field.height / 2 },
    });
    await pickerRow('Context data');
    await waitFor(() => {
      const drawer = canvasElement.querySelector('.story-drawer')!.getBoundingClientRect();
      const caret = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
      // the popover the picker is drawn in, whose edge is the picker's
      const picker = document.querySelector('.reqore-popover-content')!;
      const box = picker.getBoundingClientRect();
      // below the field, never inside it over what it holds, and never turned to the caret's other side
      expect(picker.getAttribute('data-popper-placement')).toBe('bottom-start');
      expect(box.top).toBeGreaterThanOrEqual(editor.getBoundingClientRect().bottom - 1);
      // from the caret, slid left only as far as the window needs: it still reaches the caret
      expect(box.left).toBeLessThanOrEqual(caret.left + 1);
      expect(box.right).toBeGreaterThan(caret.left);
      // never out of the drawer to its left, over the page; on its right the drawer is the window's edge
      expect(box.left).toBeGreaterThanOrEqual(drawer.left - 1);
      expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    });
    expectNoRowCut();
  },
};

/** A drawer of a fixed height that scrolls, with a field of several lines in it. */
const InAScrollingDrawer = (args: any) => {
  const [value, setValue] = useState(args.value);
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
      <div className='story-drawer' style={{ width: 420, height: 420, overflow: 'auto', padding: 16, boxSizing: 'border-box' }}>
        <div style={{ height: 120 }} />
        <div style={{ width: 300 }}>
          <TemplateField
            {...args}
            value={value}
            onChange={(name: string, changed: unknown) => {
              args.onChange?.(name, changed);
              setValue(changed);
            }}
          />
        </div>
        <div style={{ height: 900 }} />
      </div>
    </div>
  );
};

export const APickerIsBelowItsFieldOfSeveralLinesAndGoesWithIt: StoryObj<typeof meta> = {
  args: {
    type: 'any',
    allowTemplates: true,
    allowCustomValues: true,
    templates: QOG_FIELD_TEMPLATES as never,
    filterTemplatesByType: false,
    value: 'This Qog was run at by and then it wrote to the order of the customer who placed it',
    name: 'message',
  },
  render: InAScrollingDrawer,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a field of several lines in a drawer that scrolls, and clicks in its first line: the template picker opens below the field - not under the first line, over the lines below it - from the caret, and goes with the field as the drawer scrolls.',
      },
    },
  },
  async play({ canvasElement, parameters }) {
    await atTheCaptureSize(parameters);
    const editor = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('[data-slate-editor]');
      expect(found, 'the field written as text').toBeTruthy();
      expect(found!.getBoundingClientRect().height, 'a field of several lines').toBeGreaterThan(40);
      return found!;
    });
    // a click in its first line, a few words in
    const field = editor.getBoundingClientRect();
    await userEvent.pointer({
      keys: '[MouseLeft]',
      target: editor,
      coords: { clientX: field.left + 60, clientY: field.top + 10 },
    });
    await pickerRow('Context data');
    const isBelowTheField = () =>
      waitFor(() => {
        const box = editor.getBoundingClientRect();
        const picker = document.querySelector('.reqore-popover-content')!.getBoundingClientRect();
        expect(picker.top, 'below the field, over none of its lines').toBeGreaterThanOrEqual(box.bottom - 1);
        expect(picker.top - box.bottom).toBeLessThan(20);
        expect(picker.left).toBeGreaterThanOrEqual(box.left - 1);
      });
    await isBelowTheField();
    const drawer = canvasElement.querySelector('.story-drawer') as HTMLElement;
    const before = editor.getBoundingClientRect().top;
    drawer.scrollTop = 60;
    fireEvent.scroll(drawer);
    await waitFor(() => expect(editor.getBoundingClientRect().top).toBeLessThan(before));
    await isBelowTheField();
    expectNoRowCut();
  },
};

/** The words a test's value field says its way into its templates in (a field's `template_label` in a form). */
const PICK_A_CAPTURED_VALUE = {
  templateLabel: 'Pick a captured value',
  templateTooltip: 'Use a value an earlier step of the run captured',
};

/** The field's insert button: on a field that takes templates and no expression, its way into them. */
const theValueButton = () => document.querySelector<HTMLElement>('.dynamic-value-button');
/** The insert button's name: it is an icon, so its words are its name and its hover. */
const nameOfButton = (button: HTMLElement | null) =>
  button?.getAttribute('aria-label') ?? button?.querySelector('[aria-label]')?.getAttribute('aria-label');

const playItsValueButton = async () => {
  await waitFor(() => expect(nameOfButton(theValueButton())).toBe(PICK_A_CAPTURED_VALUE.templateLabel), {
    timeout: 10000,
  });
  // an icon: no words drawn beside it
  expect(theValueButton()?.textContent?.trim()).toBe('');
  // no tabs: the field's own editor, and the button at its end
  expect(document.querySelector('.value-tab[data-tab]')).toBeNull();
  await userEvent.click(theValueButton()!);
  // the picker it opens is the field's values, and offers no expression: the field takes none
  await waitFor(() => expect(document.querySelector('.reqore-popover-content .template-picker')).toBeTruthy());
  expect(document.querySelector('.dynamic-value-write')).toBeNull();
};

export const ItsInsertButtonSaysWhatItPicks: StoryObj<typeof meta> = {
  args: {
    component: auto,
    type: 'date',
    value: '2026-06-30T12:00:00Z',
    valueTabs: true,
    ...PICK_A_CAPTURED_VALUE,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a date field that takes templates and no expression, whose way into its templates is in its own words: at the end of its date control is the small insert button ({ }), named "Pick a captured value" (not the page-wide "Insert a value"). Clicking it opens the field\'s values, with no expression offered.',
      },
    },
  },
  play: playItsValueButton,
};

export const ItsInsertButtonSaysWhatItPicksOnAPhone: StoryObj<typeof meta> = {
  ...ItsInsertButtonSaysWhatItPicks,
  ...onAPhone,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story:
          'The same field on a phone (390 px): the date control and its insert button inside the screen, the values open below them.',
      },
    },
  },
  play: async () => {
    await playItsValueButton();
    expect(theValueButton()!.getBoundingClientRect().right).toBeLessThanOrEqual(PHONE_VIEWPORT.width);
  },
};

export const ItsUseTemplateSaysWhatItPicks: StoryObj<typeof meta> = {
  args: {
    component: Number,
    type: 'int',
    value: 5,
    ...PICK_A_CAPTURED_VALUE,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a number field outside a form (no insert button) whose "Use template" is in its own words: its menu offers "Pick a captured value", with its own hover.',
      },
    },
  },
  async play() {
    await _testsOpenTemplateMenu();
    await waitFor(
      () =>
        expect(document.querySelector('.template-toggle')?.textContent).toContain(
          PICK_A_CAPTURED_VALUE.templateLabel
        ),
      { timeout: 10000 }
    );
    expect(document.querySelector('.template-toggle')?.textContent).not.toContain('Use template');
  },
};

// --- Always an input: every field is one input, with a small insert button at its end --------------------------------

/** A form's value field, as FormEngine draws one: one input, and the small insert button at its end. */
const aValueField = {
  name: 'value',
  valueTabs: true,
  allowTemplates: true,
  allowCustomValues: true,
  componentFromType: true,
  allowFunctions: true,
  allowTextExpressions: true,
  filterTemplatesByType: false,
  expressions: storyExpressions as any,
  templates: recordTemplates as any,
};

/** Every field type a form draws: text, a whole number and a yes / no are one input; a date and fixed choices keep
 *  their own control. Each has the same insert button at its end. */
const EVERY_FIELD_TYPE = [
  { name: 'note', label: 'Text', type: 'string', value: 'SUP-1042' },
  { name: 'quantity', label: 'Whole number', type: 'int', value: 12 },
  { name: 'active', label: 'Yes / no', type: 'bool', value: true },
  { name: 'due', label: 'Date', type: 'date', value: '2026-06-30T12:00:00Z' },
  {
    name: 'status',
    label: 'Fixed choices',
    type: 'string',
    value: 'open',
    allowed_values: [
      { name: 'open', value: 'open' },
      { name: 'closed', value: 'closed' },
    ],
  },
] as const;

const EveryFieldType = () => {
  const [values, setValues] = useState<Record<string, unknown>>(
    Object.fromEntries(EVERY_FIELD_TYPE.map((field) => [field.name, field.value]))
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 640 }}>
      {EVERY_FIELD_TYPE.map(({ name, label, type, ...field }) => (
        <div key={name} data-field={name}>
          <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 4 }}>{label}</div>
          <TemplateField
            {...(aValueField as any)}
            allowed_values={(field as { allowed_values?: unknown }).allowed_values as any}
            name={name}
            type={type as any}
            defaultType={type as any}
            value={values[name]}
            onChange={(fieldName: string, next: unknown) =>
              setValues((current) => ({ ...current, [fieldName]: next }))
            }
          />
        </div>
      ))}
    </div>
  );
};

const valueButtonIn = (field: string) =>
  document.querySelector<HTMLElement>(`[data-field="${field}"] .dynamic-value-button`);
const openTheValueMenu = async (button: HTMLElement) => {
  await userEvent.click(button);
  await waitFor(() => expect(document.querySelector('.reqore-popover-content')).toBeTruthy());
};
const valueViewOf = (canvasElement: HTMLElement) =>
  canvasElement.querySelector('.value-field')?.getAttribute('data-view');

/** The input of a field written as text, in the story's field `field`. */
const inputIn = (field: string) =>
  document.querySelector<HTMLElement>(`[data-field="${field}"] .value-tab-text [data-slate-editor]`);

const playEveryFieldType = async () => {
  for (const { name } of EVERY_FIELD_TYPE) {
    await waitFor(() => expect(valueButtonIn(name), `${name}'s button`).toBeTruthy(), { timeout: 10000 });
    expect(nameOfButton(valueButtonIn(name)), `${name}'s button`).toBe('Insert a value');
    expect(valueButtonIn(name)!.textContent?.trim(), `${name}'s button is its icon`).toBe('');
  }
  // one input each, its value in it: a yes / no as its chip, no switch
  await waitFor(() => expect(inputIn('active')?.textContent).toContain('Yes'));
  expect(inputIn('note')?.textContent).toContain('SUP-1042');
  expect(inputIn('quantity')?.textContent).toContain('12');
  expect(document.querySelector('[data-field="active"] .reqore-checkbox')).toBeNull();
  // fixed choices keep their own control
  expect(inputIn('status')).toBeNull();
  // no tabs on any of them
  expect(document.querySelector('.value-tab[data-tab]')).toBeNull();
  // every field is as wide as the others, its own control too: their insert buttons line up
  const buttonsAt = EVERY_FIELD_TYPE.map(({ name }) => valueButtonIn(name)!.getBoundingClientRect().left);
  expect(Math.max(...buttonsAt) - Math.min(...buttonsAt), `the buttons start at ${buttonsAt.join(', ')}`).toBeLessThanOrEqual(1);
};

export const AlwaysAnInputOnEveryFieldType: StoryObj<typeof meta> = {
  render: () => <EveryFieldType />,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form\'s value field of every type, each holding a plain value. Text, a whole number and a yes / no (Yes, as its chip) are each one input; the date and the fixed choices (open) keep their own control. Every field is as wide as the others, the same small insert button ({ }) at the end of each, and there are no tabs.',
      },
    },
  },
  play: playEveryFieldType,
};

export const AlwaysAnInputOnEveryFieldTypeOnAPhone: StoryObj<typeof meta> = {
  ...AlwaysAnInputOnEveryFieldType,
  ...onAPhone,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story:
          'The same fields on a phone (390 px): each input and the insert button at its end fit the screen.',
      },
    },
  },
  play: async () => {
    await playEveryFieldType();
    for (const { name } of EVERY_FIELD_TYPE) {
      const button = valueButtonIn(name)!.getBoundingClientRect();
      expect(button.right, `${name}'s button`).toBeLessThanOrEqual(PHONE_VIEWPORT.width);
      const input = document.querySelector<HTMLElement>(`[data-field="${name}"] .value-tab-text`);
      // at the input's end, on its line
      if (input) expect(button.left, `${name}'s button after its input`).toBeGreaterThanOrEqual(input.getBoundingClientRect().right - 1);
    }
  },
};

/** The rows of the open list, in order: what each is called. */
const listRows = () =>
  [...document.querySelectorAll<HTMLElement>('.template-picker .template-picker-row')].map(
    (row) => row.getAttribute('data-label') ?? ''
  );

const playTheYesNoList = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  const button = await waitFor(() => {
    const found = canvasElement.querySelector<HTMLElement>('.dynamic-value-button');
    expect(found).toBeTruthy();
    return found!;
  });
  await waitFor(() =>
    expect(canvasElement.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain('Yes')
  );
  await openTheValueMenu(button);
  // its Yes and No first, as words; then the values from where the field is; then the expression
  await waitFor(() => expect(listRows().slice(0, 2)).toEqual(['Yes', 'No']));
  for (const word of ['Yes', 'No']) {
    const row = document.querySelector<HTMLElement>(`.template-picker-row[data-label="${word}"]`)!;
    expect(row.textContent, `${word} says only its word: no kind tag`).not.toMatch(/Template|Field|Choice|Context/);
  }
  expect(listRows().length).toBeGreaterThan(2);
  expect(document.querySelector('.dynamic-value-write')).toBeTruthy();
};

export const AlwaysAnInputYesNo: StoryObj<typeof meta> = {
  args: { ...aValueField, type: 'bool', defaultType: 'bool', value: true },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a yes / no holding true: it is one input showing Yes as its chip. Its insert button opens the input\'s list: Yes and No first, as plain words, then the values the field can use, then "Write an expression" and "Build it visually".',
      },
    },
  },
  play: playTheYesNoList,
};

export const AlwaysAnInputYesNoOnAPhone: StoryObj<typeof meta> = {
  ...AlwaysAnInputYesNo,
  ...onAPhone,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story: 'The same yes / no on a phone (390 px): the input, its button and its open list inside the screen.',
      },
    },
  },
  play: async (context) => {
    await playTheYesNoList(context as any);
    const popover = document.querySelector<HTMLElement>('.reqore-popover-content')!;
    expect(popover.getBoundingClientRect().right).toBeLessThanOrEqual(PHONE_VIEWPORT.width + 0.5);
    expect(popover.getBoundingClientRect().left).toBeGreaterThanOrEqual(-0.5);
  },
};

const playTheMenuIsOpen = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  const button = await waitFor(() => {
    const found = canvasElement.querySelector<HTMLElement>('.dynamic-value-button');
    expect(found).toBeTruthy();
    return found!;
  });
  await openTheValueMenu(button);
  // first the values the field can use, grouped by where they come from; then the expression
  await waitFor(() => expect(document.querySelector('.reqore-popover-content .template-picker')).toBeTruthy());
  expect(document.querySelector('.dynamic-value-write')?.textContent).toContain('Write an expression');
  expect(document.querySelector('.dynamic-value-visual')?.textContent).toContain('Build it visually');
  // the field holds a plain value: there is no way back to offer
  expect(document.querySelector('.dynamic-value-plain')).toBeNull();
  // the search box says what it searches ("Search values"): no lone "Values" heading above it at the top
  expect(document.querySelector('.template-picker-crumbs')).toBeNull();
  expect(document.querySelector<HTMLInputElement>('input.template-picker-search, .template-picker-search input')?.placeholder).toBe('Search values');
};

export const AlwaysAnInputList: StoryObj<typeof meta> = {
  args: { ...aValueField, type: 'int', defaultType: 'int', value: 12 },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a whole number holding 12 and opens its insert button: the list the input opens shows the values the field can use, each led by its readable name with its technical name after it, searched from one box, and below them "Write an expression" and "Build it visually".',
      },
    },
  },
  play: playTheMenuIsOpen,
};

export const AlwaysAnInputListOnAPhone: StoryObj<typeof meta> = {
  ...AlwaysAnInputList,
  ...onAPhone,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story: 'The same list on a phone (390 px): the values and the two expression items inside the screen.',
      },
    },
  },
  play: async (context) => {
    await playTheMenuIsOpen(context as any);
    const popover = document.querySelector<HTMLElement>('.reqore-popover-content')!;
    expect(popover.getBoundingClientRect().right).toBeLessThanOrEqual(PHONE_VIEWPORT.width + 0.5);
    expect(popover.getBoundingClientRect().left).toBeGreaterThanOrEqual(-0.5);
  },
};

export const AlwaysAnInputPicksAValueIntoADate: StoryObj<typeof meta> = {
  args: { ...aValueField, type: 'date', defaultType: 'date', value: '2026-06-30T12:00:00Z' },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a date field and picks the row\'s field pos from its insert button: the field holds the template at once, shown as its chip (a date control cannot show a template), and the button\'s list now also offers "Type a plain value".',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const button = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('.dynamic-value-button');
      expect(found).toBeTruthy();
      return found!;
    });
    await openTheValueMenu(button);
    await userEvent.click(await pickerRow('pos'));
    await waitFor(() => expect(args.onChange).toHaveBeenCalledWith(expect.anything(), '$record:{pos}'));
    await waitFor(() => expect(valueViewOf(canvasElement)).toBe('template'));
    await waitFor(() => expect(canvasElement.querySelector('.template-selector')?.textContent).toContain('pos'));
    await openTheValueMenu(canvasElement.querySelector<HTMLElement>('.dynamic-value-button')!);
    await waitFor(() => expect(document.querySelector('.dynamic-value-plain')).toBeTruthy());
  },
};

export const AlwaysAnInputWritesAnExpressionAndGoesBack: StoryObj<typeof meta> = {
  args: { ...aValueField, type: 'int', defaultType: 'int', value: 12 },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a whole number holding 12, chooses "Write an expression" and then "Build it visually" from the end of its list: the value is shown as the expression built from it. "Type a plain value" takes the field back to its input, holding 12.',
      },
    },
    // Interaction-only: `AlwaysAnInputExpression` pictures the field holding an expression.
    qlip: { skip: true },
  },
  play: async ({ canvasElement }) => {
    const button = () => canvasElement.querySelector<HTMLElement>('.dynamic-value-button')!;
    await waitFor(() => expect(button()).toBeTruthy());
    const choose = async (item: string, view: string) => {
      await openTheValueMenu(button());
      await userEvent.click(
        await waitFor(() => {
          const found = document.querySelector<HTMLElement>(item);
          expect(found, item).toBeTruthy();
          return found!;
        })
      );
      await waitFor(() => expect(valueViewOf(canvasElement)).toBe(view));
    };
    await choose('.dynamic-value-write', 'expression');
    await waitFor(() =>
      expect(canvasElement.querySelector('.expression-field [data-slate-editor]')?.textContent).toContain('12')
    );
    await choose('.dynamic-value-visual', 'visual');
    await choose('.dynamic-value-plain', 'value');
    await waitFor(() =>
      expect(canvasElement.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain('12')
    );
  },
};

const playTheExpressionMenu = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await waitFor(() => expect(valueViewOf(canvasElement)).toBe('expression'));
  const button = canvasElement.querySelector<HTMLElement>('.dynamic-value-button')!;
  await openTheValueMenu(button);
  // holding an expression, the way back to the plain value is offered too
  await waitFor(() => expect(document.querySelector('.dynamic-value-plain')?.textContent).toContain('Type a plain value'));
};

export const AlwaysAnInputExpression: StoryObj<typeof meta> = {
  args: {
    ...aValueField,
    type: 'int',
    defaultType: 'int',
    isFunction: true,
    value: {
      exp: 'PLUS-INT',
      args: [
        { type: 'int', value: '$record:{pos}' },
        { type: 'int', value: 1 },
      ],
    } as any,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a whole number holding the expression pos + 1: it opens as expression text, with its insert button at its end. The open list offers the values, "Write an expression", "Build it visually" and "Type a plain value".',
      },
    },
  },
  play: playTheExpressionMenu,
};

export const AlwaysAnInputExpressionOnAPhone: StoryObj<typeof meta> = {
  ...AlwaysAnInputExpression,
  ...onAPhone,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story: 'The same expression on a phone (390 px): the text and the insert button inside the screen.',
      },
    },
  },
  play: async (context) => {
    await playTheExpressionMenu(context as any);
    const button = (context.canvasElement as HTMLElement).querySelector<HTMLElement>('.dynamic-value-button')!;
    expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(PHONE_VIEWPORT.width);
  },
};

export const AlwaysAnInputOnATemplateOnlyDate: StoryObj<typeof meta> = {
  args: {
    ...aValueField,
    type: 'date',
    defaultType: 'date',
    allowFunctions: false,
    allowTextExpressions: false,
    value: '$record:{pos}',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a date field that takes templates and no expression, holding the field pos: it shows the template as its chip. Its insert button\'s list offers the values and "Type a plain value", no expression; choosing "Type a plain value" empties it back to its date control.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    await waitFor(() => expect(valueViewOf(canvasElement)).toBe('template'));
    const button = canvasElement.querySelector<HTMLElement>('.dynamic-value-button')!;
    await openTheValueMenu(button);
    await waitFor(() => expect(document.querySelector('.dynamic-value-plain')).toBeTruthy());
    expect(document.querySelector('.dynamic-value-write')).toBeNull();
    await userEvent.click(document.querySelector<HTMLElement>('.dynamic-value-plain')!);
    await waitFor(() => expect(args.onChange).toHaveBeenCalledWith(expect.anything(), undefined));
    await waitFor(() => expect(valueViewOf(canvasElement)).toBe('value'));
  },
};

const NarrowAndWide = (args: any) => {
  const [value, setValue] = useState<unknown>('SUP-$record:{pos}');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {[320, 720].map((width) => (
        <div key={width} className={`value-box-${width}`} style={{ width, border: '1px dashed #444', padding: 8 }}>
          <TemplateField
            {...args}
            {...(aValueField as any)}
            name={`value-${width}`}
            type={'string' as any}
            defaultType={'string' as any}
            value={value}
            onChange={(_name: string, next: unknown) => setValue(next)}
          />
        </div>
      ))}
    </div>
  );
};

export const AlwaysAnInputInANarrowBox: StoryObj<typeof meta> = {
  render: (args) => <NarrowAndWide {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          'Renders the same text field holding "SUP-" and the field pos in a 320 px box and a 720 px box. In both the insert button sits at the end of the input, on its line and as tall as the text with its chip; in the narrow box the input shrinks and neither leaves the box.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const parts = (width: number) => {
      const box = canvasElement.querySelector<HTMLElement>(`.value-box-${width}`)!;
      return {
        box: box.getBoundingClientRect(),
        text: box.querySelector<HTMLElement>('.value-tab-text')?.getBoundingClientRect(),
        button: box.querySelector<HTMLElement>('.dynamic-value-button')?.getBoundingClientRect(),
      };
    };
    await waitFor(() => expect(parts(320).button && parts(320).text).toBeTruthy(), { timeout: 10000 });
    const narrow = parts(320);
    expect(narrow.button!.right, 'the button inside the narrow box').toBeLessThanOrEqual(narrow.box.right + 0.5);
    expect(narrow.text!.right, 'the text inside the narrow box').toBeLessThanOrEqual(narrow.box.right + 0.5);
    expect(Math.abs(narrow.button!.top - narrow.text!.top), 'at the end of the input in the narrow box').toBeLessThan(8);
    expect(narrow.button!.left, 'after the input').toBeGreaterThanOrEqual(narrow.text!.right - 1);
    const wide = parts(720);
    expect(Math.abs(wide.button!.top - wide.text!.top), 'side by side in the wide box').toBeLessThan(8);
    // beside a text with a chip in it (a little taller than a button), one height: two controls side by side are one size
    expect(Math.abs(wide.button!.height - wide.text!.height), 'as tall as the text beside it').toBeLessThanOrEqual(1);
  },
};

/** How long the host of the story below takes to hand a value back: longer than the field's own pause before it
 *  reports what was typed (100 ms) and than the gap between two keys. */
const LATE_ECHO_MS = 400;

/** A host that keeps what the field reports and hands it back `LATE_ECHO_MS` later, as a form that waits for a
 *  pause, or passes the value through a store of its own, does. */
const HandsTheValueBackLate = (args: any) => {
  const [value, setValue] = useState(args.value);

  return (
    <TemplateField
      {...args}
      value={value}
      onChange={(name: string, next: unknown, ...more: unknown[]) => {
        args.onChange?.(name, next, ...more);
        setTimeout(() => setValue(next), LATE_ECHO_MS);
      }}
    />
  );
};

export const TypingOnWhileTheValueComesBackLate: StoryObj<typeof meta> = {
  args: { ...aValueField, type: 'string', defaultType: 'string', value: '$record:{pos}/' },
  render: HandsTheValueBackLate,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a text that starts with a reference, in a host that hands each value back 400 ms after the field reports it. Typed on without waiting for it, a key every 150 ms and then several at once, every key stays where it was typed and the host ends up holding the whole text. The value coming back late used to be taken as an edit: the keys typed since were lost and the caret went to the end.',
      },
    },
    // Interaction-only: the play is the guard, and `TemplateReferencesInText` pictures references in a text.
    qlip: { skip: true },
  },
  play: async ({ canvasElement, args }) => {
    const editor = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-slate-editor]');
      expect(el?.querySelector('.reqore-tag')).toBeTruthy();
      return el!;
    });
    // the caret after the slash, where a click past the line's end puts it
    editor.focus();
    const spots = editor.querySelectorAll('[data-slate-string], [data-slate-zero-width]');
    const last = document.createTreeWalker(spots[spots.length - 1], NodeFilter.SHOW_TEXT).nextNode() as Text;
    window.getSelection()?.collapse(last, last.length);

    // a key every 150 ms: each one is reported, and comes back while the next two are typed
    await userEvent.keyboard('SUP', { delay: 150 });
    // then several at once; never waiting for the value to come back
    await userEvent.keyboard('-1042', { delay: null });

    const typed = () => editor.textContent?.replace(/\uFEFF/g, '');
    const reported = () => (args.onChange as ReturnType<typeof fn>).mock.lastCall?.[1];
    await waitFor(() => expect(reported()).toBe('$record:{pos}/SUP-1042'));
    expect(typed()).toMatch(/\/SUP-1042$/);
    // every value has come back, and none of them took a key away
    await sleep(LATE_ECHO_MS * 2);
    expect(typed()).toMatch(/\/SUP-1042$/);
    expect(reported()).toBe('$record:{pos}/SUP-1042');
  },
};

const playConditionComparisonError = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await waitFor(() => expect(valueViewOf(canvasElement)).toBe('value'));
  const message = await waitFor(() => {
    const el = canvasElement.querySelector<HTMLElement>('.value-tab-condition-error');
    expect(el).toBeTruthy();
    return el!;
  });
  expect(message.textContent).toMatch(/Only true, false, a number, or one reference/i);
  const button = message.querySelector<HTMLElement>('.value-tab-switch-expression');
  expect(button).toBeTruthy();
  expect(button!.textContent).toMatch(/Write as expression/i);
};

export const ConditionComparisonAsValue: StoryObj<typeof meta> = {
  args: {
    ...aValueField,
    type: 'bool',
    defaultType: 'bool',
    isDefaultFunction: true,
    metadata: { condition: true },
    value: '$record:{pos} > 10',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a condition field holding a comparison written as plain text on the Value view: the field stays on Value unchanged, displays the error explaining that only true, false, a number, or one reference can be saved as a value, and offers the "Write as expression" button beside it.',
      },
    },
  },
  play: playConditionComparisonError,
};

export const ConditionComparisonAsValueOnAPhone: StoryObj<typeof meta> = {
  ...ConditionComparisonAsValue,
  ...onAPhone,
  parameters: {
    ...onAPhone.parameters,
    docs: {
      description: {
        story:
          'The same condition error message and "Write as expression" button at phone width (390 px): the message wraps cleanly and the button stays inside the screen.',
      },
    },
  },
  play: async (context) => {
    await playConditionComparisonError(context as any);
    const canvas = context.canvasElement as HTMLElement;
    const message = canvas.querySelector<HTMLElement>('.value-tab-condition-error')!;
    const button = message.querySelector<HTMLElement>('.value-tab-switch-expression')!;
    expect(message.getBoundingClientRect().right).toBeLessThanOrEqual(PHONE_VIEWPORT.width + 0.5);
    expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(PHONE_VIEWPORT.width + 0.5);
  },
};
