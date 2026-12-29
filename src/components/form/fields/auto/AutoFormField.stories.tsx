// Stories for the ported AutoFormField (FIELD_STACK_REPORT batch).
// Two groups:
// 1. The reqraft behavioral stories from the original field-migration batch
//    (Empty…ViaFormEngine) — kept, adapted to the IDE's 4-arg
//    `onChange(name, value, type, canBeNull)` API.
// 2. Ported from qorus-ide `src/stories/Fields/Auto.stories.tsx` — offline
//    (templates fixture instead of `useTemplates`, no `InterfacesProvider`).
//    The saved-values stories (`StringWithSuggestedValues`,
//    `StringWithSuggestedAndSavedValues`) and the bare `Connection` story
//    (InterfaceSelector) are not ported — IDE-only seams.
import { StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { pickerLabels, pickerRow } from '../../../../stories/templatePicker';
import jsyaml from 'js-yaml';
import { useEffect, useState } from 'react';

import { StoryMeta } from '../../../../types';
import { PHONE_VIEWPORT } from '../../../../stories/tracking';
import { buildTemplates } from '../../../../helpers/templates';
import { defaultQorusTypes } from '../../../../hooks/useQorusTypes';
import { FormEngine } from '../../engine/FormEngine';
import { templates } from '../template/__fixtures__/templateFixtures';
import { AutoFormField } from './AutoFormField';

const meta = {
  component: AutoFormField,
  title: 'Components/Form/Auto',
  args: {
    onChange: fn(),
    'aria-label': 'Auto field value',
  },
  render(args) {
    const [value, setValue] = useState<any>(args.value);
    return (
      <AutoFormField
        {...args}
        value={value}
        onChange={(name, value, type, canBeNull) => {
          args.onChange?.(name, value, type, canBeNull);
          setValue(value);
        }}
      />
    );
  },
} as StoryMeta<typeof AutoFormField>;

export default meta;
type Story = StoryObj<typeof meta>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Wait for some text to appear in the document. */
const waitForText = async (text: string | RegExp) => {
  const body = within(document.body);
  await waitFor(() => expect(body.queryAllByText(text)[0]).toBeTruthy(), { timeout: 10000 });
};

/** The readable names of the types an untyped field's picker offers, common ones first. */
const IMMEDIATE_TYPE_NAMES = [
  'Text',
  'Whole number',
  'Number',
  'True or false',
  'Date',
  'List',
  'Key-value pairs (hash)',
  'Color',
  'Binary data',
];

/**
 * Opens the type picker and returns the open list. Asserts the closed trigger
 * reads `label` (the chosen type's readable name) when one is given, and that
 * it carries no item count: a count on a fixed list of types is noise.
 */
const openTypePicker = async (canvasElement: HTMLElement, label?: string) => {
  const trigger = await waitFor(
    () => {
      const button = canvasElement.querySelector(
        '.auto-field-group [aria-haspopup]'
      ) as HTMLElement | null;
      expect(button).toBeTruthy();
      return button!;
    },
    { timeout: 10000 }
  );
  if (label) {
    await waitFor(() => expect(trigger.textContent).toContain(label), { timeout: 10000 });
  }
  await expect(trigger.querySelector('.reqore-button-badge')).toBeNull();
  await userEvent.click(trigger);
  return waitFor(
    () => {
      const el = document.querySelector('.reqore-popover-content') as HTMLElement | null;
      expect(el).toBeTruthy();
      return el!;
    },
    { timeout: 10000 }
  );
};

/**
 * Closes the open type picker the way an author does — a click outside the
 * list (reqore's popover closes on an outside click; Escape could discard an
 * edit) — and waits until the list is gone.
 */
const closeTypePicker = async (popover: HTMLElement) => {
  await userEvent.click(document.body);
  await waitFor(
    () => {
      expect(popover.isConnected).toBe(false);
      expect(document.querySelector('.reqore-popover-content')).toBeNull();
    },
    { timeout: 10000 }
  );
};

/**
 * Nothing (an open list) covers the control: it is on top at its centre and
 * across its width — a full-width editor's centre is clear of a narrow list
 * anchored at its left, so the centre alone would not show it.
 */
const expectUncovered = async (control: HTMLElement) => {
  const box = control.getBoundingClientRect();
  for (const fraction of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const hit = document.elementFromPoint(
      box.left + box.width * fraction,
      box.top + box.height / 2
    );
    await expect(hit !== null && (hit === control || control.contains(hit))).toBe(true);
  }
};

const expectOffered = async (popover: HTMLElement, labels: string[]) => {
  await waitFor(
    () => {
      for (const label of labels) {
        expect(within(popover).getAllByText(label, { exact: true }).length).toBeGreaterThan(0);
      }
    },
    { timeout: 10000 }
  );
  await expect(within(popover).queryByText(/^soft/)).not.toBeInTheDocument();
};

// --- reqraft behavioral stories (kept from the field-migration batch) -------

/** Untyped, no value — the field opens on a multiline text editor showing Text, never on a blocking type prompt. */
export const Empty: Story = {
  args: {},
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField with no value or defaultType. The field opens on a multiline text editor with its type selector reading Text; it never blocks typing with a data-type prompt.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    // The type resolves in a mount effect — assert asynchronously.
    await waitFor(() => expect(canvasElement.querySelector('textarea')).toBeInTheDocument(), {
      timeout: 5000,
    });
    await expect(canvas.queryByText('Please select data type')).not.toBeInTheDocument();
    await expect(canvasElement.querySelector('input[type="number"]')).not.toBeInTheDocument();
  },
};

/** A pre-existing numeric value resolves the type without any user action. */
export const InferredInteger: Story = {
  args: {
    value: 42,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField with a pre-existing numeric value of 42 — the type is inferred as int and the numeric input is shown without prompting for a type.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    // Resolved → a concrete field renders (post mount effect) and no prompt.
    await waitFor(() => expect(canvasElement.querySelector('input')).toBeInTheDocument(), {
      timeout: 5000,
    });
    await expect(canvas.queryByText('Please select data type')).not.toBeInTheDocument();
  },
};

/** A pre-existing string value resolves to the text field. */
export const InferredText: Story = {
  args: {
    value: 'hello world',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField with a pre-existing string value — the type is inferred as string and the text field is shown holding "hello world".',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue('hello world')).toBeInTheDocument();
  },
};

/** A concrete `defaultType` renders that field directly — no picker. */
export const ConcreteString: Story = {
  args: {
    defaultType: 'string',
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `InferredText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders AutoFormField with a concrete defaultType of string — the text field is shown directly, no type picker. Typing "abc" fires onChange with the value and inferred type.',
      },
    },
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    // string renders the IDE's LongString field — a textarea. The verbatim
    // dispatcher also spreads `rest` onto its wrapper control group, so the
    // aria-label lands twice — narrow to the textarea.
    const input = await waitFor(
      () => canvas.getByLabelText('Auto field value', { selector: 'textarea' }),
      { timeout: 5000 }
    );
    await userEvent.type(input, 'abc');
    await waitFor(
      () => expect(args.onChange).toHaveBeenLastCalledWith(undefined, 'abc', 'string', false),
      { timeout: 5000 }
    );
  },
};

/** `canBeNull` adds a toggle that sets / clears the null sentinel. */
export const Nullable: Story = {
  args: {
    defaultType: 'string',
    value: 'some text',
    canBeNull: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField with canBeNull enabled. Clicking "Set as null" clears the value to null, hides the field editor and flips the toggle to "Unset null".',
      },
    },
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);

    // Field visible, toggle reads "Set as null".
    await expect(await canvas.findByDisplayValue('some text')).toBeInTheDocument();
    const toggle = canvas.getByText('Set as null');

    await userEvent.click(toggle);

    // Value cleared to null - a value, not an expression (the last argument) - the toggle flips, and the
    // field shows the null sentinel.
    await waitFor(() =>
      expect(args.onChange).toHaveBeenLastCalledWith(undefined, null, 'string', false)
    );
    await expect(canvas.getByText('Unset null')).toBeInTheDocument();
    await expect(canvas.queryByDisplayValue('some text')).not.toBeInTheDocument();
  },
};

/** A field declaring several allowed types still picks between them. */
export const AllowedTypesSubset: Story = {
  args: {
    allowedTypes: [
      { name: 'int', display_name: 'Integer' },
      { name: 'string', display_name: 'Text' },
    ],
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AllowedSoftTypesOfferedAsTheirBase`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders AutoFormField with allowedTypes restricted to Integer and Text. The type picker offers exactly those 2 types, with no item count, and the field can be typed into meanwhile without being asked for a data type.',
      },
    },
  },
  async play({ canvasElement }) {
    await expect(within(canvasElement).queryByText('Please select data type')).not.toBeInTheDocument();
    const popover = await openTypePicker(canvasElement);
    await expectOffered(popover, ['Integer', 'Text']);
    await expect(within(popover).queryByText('Number', { exact: true })).not.toBeInTheDocument();
  },
};

/** The picker offers no `soft*` type: a typed-in literal has nothing to convert. */
export const NoSoftTypes: Story = {
  args: {
    /* The picker belongs to a value with a type: an untyped field that is
       empty is typed into, and one holding text has resolved to `string`. */
    defaultType: 'auto',
    value: 'some text',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders an untyped AutoFormField holding a text value. The type picker, chosen as Text, offers the 9 base types by readable name with the common ones first (Text, Whole number, Number, True or false, Date, List, Key-value pairs (hash), Color, Binary data) and no soft type, and shows no item count.',
      },
    },
  },
  async play({ canvasElement }) {
    await expect(within(canvasElement).queryByText('Please select data type')).not.toBeInTheDocument();
    const popover = await openTypePicker(canvasElement, 'Text');
    await expectOffered(popover, IMMEDIATE_TYPE_NAMES);
  },
};

/**
 * The whole point of the migration: a `FormEngine` schema with a field typed
 * `auto` renders the untyped editor for free, via FormEngine → TemplateField → auto.
 */
export const ViaFormEngine: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a FormEngine schema whose single option is typed as auto. The engine flows through TemplateField to the untyped editor without any extra wiring: an editor to type into, with no data-type question.',
      },
    },
  },
  render: () => {
    const [val, setVal] = useState<any>({});
    return (
      <FormEngine
        name='autoFieldDemo'
        options={{
          myAutoField: {
            type: 'auto',
            ui_type: 'auto',
            display_name: 'My Auto Field',
            preselected: true,
          },
        }}
        value={val}
        onChange={(_n, v) => setVal(v)}
      />
    );
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    // Generous timeout: findByText defaults to 1s, which flakes under CI load
    // while the engine boots the auto field (the rest of the suite waits ~10s).
    await expect(
      await canvas.findByText('My Auto Field', undefined, { timeout: 10000 })
    ).toBeInTheDocument();
    // The untyped field opens on an editor inside the engine-driven form, and
    // never asks for a data type.
    await waitFor(() => expect(canvasElement.querySelector('textarea')).toBeInTheDocument(), {
      timeout: 10000,
    });
    await expect(canvas.queryByText('Please select data type')).not.toBeInTheDocument();
  },
};

/**
 * An open-type field in FormEngine shows the inline type selector with all
 * readable type names (one click, matching the catalog names) and omits the
 * duplicate ⋮ "Set custom value" menu when nothing else is in ⋮.
 */
export const ViaFormEngineInlineTypeSelector: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'An untyped field in FormEngine offers its data types directly from the inline type selector (using the same readable names as the catalog, such as "Key-value pairs (hash)") and omits the duplicate ⋮ menu when it has no other items.',
      },
    },
  },
  render: () => {
    const [val, setVal] = useState<any>({});
    return (
      <FormEngine
        name='autoFieldMenuDemo'
        options={{
          myAutoField: {
            type: 'auto',
            ui_type: 'auto',
            display_name: 'My Auto Field',
            preselected: true,
          },
        }}
        value={val}
        onChange={(_n, v) => setVal(v)}
      />
    );
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText('My Auto Field', undefined, { timeout: 10000 })
    ).toBeInTheDocument();

    // No duplicate ⋮ "Set custom value" button when the inline type selector is shown.
    await expect(canvasElement.querySelector('.template-more')).toBeNull();

    const picker = await waitFor(
      () => {
        const el = canvasElement.querySelector<HTMLElement>('.open-field-type-picker');
        expect(el).toBeTruthy();
        return el!;
      },
      { timeout: 10000 }
    );
    await userEvent.click(picker);

    const setOfFields = defaultQorusTypes.find((type) => type.name === 'hash')!.display_name!;
    await waitFor(() => expect(document.body.textContent).toContain(setOfFields), {
      timeout: 10000,
    });
    await waitFor(() => expect(document.body.textContent).toContain('Binary data'), {
      timeout: 10000,
    });
  },
};

// --- ported IDE stories (qorus-ide stories/Fields/Auto.stories.tsx) ---------

export const StringWithAllowedValues: Story = {
  args: {
    allowSaving: true,
    defaultType: 'string',
    allowed_values: [
      {
        display_name: 'test',
        value: { type: 'string', value: 'test' },
        short_desc: 'This is a test',
      },
      {
        display_name: 'test 2',
        value: { type: 'string', value: 'test 2' },
        intent: 'info',
      },
    ],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField for a string with two allowed values — the operator picks from the constrained list rather than typing freely.',
      },
    },
  },
};

export const RichText: Story = {
  args: {
    defaultType: 'richtext',
    value: 'something',
    allowTemplates: true,
    templates: buildTemplates(templates as any),
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `InferredText`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders AutoFormField in richtext mode with templates enabled. Typing appends to the existing value inside the contenteditable editor.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => canvasElement.querySelector('div[contenteditable]'), {
      timeout: 15000,
    });
    await sleep(4500);
    await userEvent.click(canvasElement.querySelector('div[contenteditable]'));
    await sleep(1000);
    await userEvent.click(canvasElement.querySelector('div[contenteditable]'));
    await userEvent.keyboard(' test');

    await expect(canvasElement.querySelector('div[contenteditable]').textContent).toBe(
      'something test'
    );
  },
};

export const ConnectionWithAllowedValues: Story = {
  args: {
    defaultType: 'connection',
    forceDropdown: false,
    allowed_values: [
      {
        display_name: 'test',
        value: { type: 'connection', value: 'test' },
        short_desc: 'This is a test',
      },
      {
        display_name: 'test 2',
        value: { type: 'connection', value: 'test 2' },
        intent: 'info',
        desc: 'This is a test 2',
      },
    ],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField for a connection with two allowed values — clicking "Please select" opens the item picker modal titled "Select from items".',
      },
    },
  },
  play: async () => {
    // connection is a no-compact type → the allowed values render as the
    // select with the item collection (the IDE asserts the same modal title).
    const body = within(document.body);
    await userEvent.click(await body.findByText('Please select'));
    await waitForText('Select from items');
  },
};

/**
 * An object field's own actions are one row: "Add new item" and, once it holds a value, Remove beside it, the same
 * size and on the same line.
 */
const expectRemoveBesideAdd = async (root: HTMLElement) => {
  const row = await waitFor(() => {
    const element = root.querySelector<HTMLElement>('.array-auto-add-row');
    expect(element, 'the add button has a row of the field\'s actions').toBeTruthy();
    return element!;
  });
  const add = row.querySelector<HTMLElement>('.array-auto-add')!;
  const remove = row.querySelector<HTMLElement>('.reqraft-object-field-remove')!;
  await expect(remove, 'Remove is on that row').toBeTruthy();
  const addBox = add.getBoundingClientRect();
  const removeBox = remove.getBoundingClientRect();
  await expect(Math.abs(addBox.top - removeBox.top), 'one line, not two').toBeLessThan(2);
  await expect(removeBox.left, 'after the add button').toBeGreaterThan(addBox.right - 1);
  await expect(Math.round(removeBox.height)).toBe(Math.round(addBox.height));
  return remove;
};

export const Hash: Story = {
  args: {
    defaultType: 'hash',
    value: jsyaml.dump({ key: 'value' }),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField for a hash holding a YAML-serialized object — the object editor is shown holding the parsed data. Its Remove sits beside "Add new item", on one line, and its tooltip, shown here, says it removes all the values.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const remove = await expectRemoveBesideAdd(canvasElement);
    await userEvent.hover(remove);
    await expect(await within(document.body).findByText('Remove all the values')).toBeInTheDocument();
  },
};

export const File: Story = {
  args: {
    defaultType: 'file',
    value: {
      name: 'test.txt',
      content: 'This is a test',
      size: 1234,
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField in file mode holding a text-file value — the file field shows the file name in place of the drop zone.',
      },
    },
  },
};

/**
 * A connection's `connect_timeout` / `timeout` option, as the server emits it:
 * `type: 'timeout'` holding an integer count of milliseconds.
 */
export const Timeout: Story = {
  args: {
    defaultType: 'timeout',
    defaultInternalType: 'timeout',
    type: 'timeout',
    value: 45000,
  },
  parameters: {
    docs: {
      description: {
        story:
          "Renders a connection's Connect Timeout option, which the server types as `timeout` and fills with 45000 milliseconds. The unit-aware timeout field shows it as 45 with the seconds unit selected.",
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);

    const input = await canvas.findByDisplayValue('45');
    await expect(input).toBeInTheDocument();
    await expect(input).toHaveAttribute('inputmode', 'numeric');
    await expect(canvas.getByText('seconds')).toBeInTheDocument();
    await expect(canvas.queryByText('Unknown type!')).not.toBeInTheDocument();
  },
};

export const AutoDoesNotChangeTypeBackToAuto: Story = {
  args: {
    defaultType: 'auto',
    value: 'test',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField in auto mode with a string value — the inferred type is shown as Text and the picker still offers every base type so the operator can switch away from auto without the field snapping back.',
      },
    },
  },
  async play({ canvasElement }) {
    const popover = await openTypePicker(canvasElement, 'Text');
    await expectOffered(popover, IMMEDIATE_TYPE_NAMES);
    // End on what the story is about: the text value, still in its editor.
    await closeTypePicker(popover);
    const editor = await within(canvasElement).findByDisplayValue('test');
    await expectUncovered(editor);
  },
};

/** A soft type in a caller's allowed types is offered once, as its base type. */
export const AllowedSoftTypesOfferedAsTheirBase: Story = {
  args: {
    allowedTypes: [{ name: 'softint' }, { name: 'int' }, { name: 'softstring' }],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField whose allowedTypes are softint, int and softstring. The type picker offers Whole number once and Text, with no soft type and no item count.',
      },
    },
  },
  async play({ canvasElement }) {
    const popover = await openTypePicker(canvasElement);
    await expectOffered(popover, ['Whole number', 'Text']);
    await expect(within(popover).getAllByText('Whole number', { exact: true })).toHaveLength(1);
  },
};

/** A value saved with a soft type is edited with its base type's editor. */
export const SavedSoftTypeEditsAsItsBase: Story = {
  args: {
    defaultType: 'auto',
    defaultInternalType: 'softint',
    value: 5,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `AutoDoesNotChangeTypeBackToAuto`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders an untyped AutoFormField holding 5, saved with the soft type softint. It is edited with the integer editor and the type picker reads Whole number, instead of drawing "Unknown type!".',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue('5')).toBeInTheDocument();
    await expect(canvas.queryByText('Unknown type!')).not.toBeInTheDocument();
    const popover = await openTypePicker(canvasElement, 'Whole number');
    await expectOffered(popover, IMMEDIATE_TYPE_NAMES);
    // End on what the story is about: the integer editor, holding 5.
    await closeTypePicker(popover);
    const input = await canvas.findByDisplayValue('5');
    await expect(input.tagName).toBe('INPUT');
    await expectUncovered(input);
  },
};

export const ListWithAllowedValues: Story = {
  args: {
    defaultType: 'list',
    allowed_values: [
      {
        display_name: 'Test 1',
        value: { type: 'list', value: [{ type: 'string', value: 'test 1' }] },
        short_desc: 'This is a test',
      },
      {
        display_name: 'And test 2',
        value: { type: 'list', value: [{ type: 'string', value: 'test 2' }] },
        intent: 'info',
      },
    ],
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `StringWithAllowedValues`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders AutoFormField in list mode restricted to two allowed list values — the operator picks one of the pre-defined lists rather than composing their own.',
      },
    },
  },
};

export const StringWithCreatableAllowedValues: Story = {
  args: {
    defaultType: 'string',
    value: '$.create.status',
    allowed_values_creatable: true,
    allowed_values: [
      {
        display_name: 'status from create',
        short_desc: 'The status code the create step returned',
        value: { type: 'string', value: '$.create.status' },
      },
      {
        display_name: 'body from create',
        short_desc: 'The body the create step returned',
        value: { type: 'string', value: '$.create.body' },
      },
    ],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField for a creatable string field: ONE control holds the value as a chip and offers the candidates, rather than a text box with a suggestion picker beside it. The chip reads as the label the producer gave the value, and a value the list cannot enumerate is still typeable.',
      },
    },
  },
};

export const StringWithCreatableAllowedValuesOutsideTheList: Story = {
  args: {
    defaultType: 'string',
    value: '$.create.body.items[0].sku',
    allowed_values_creatable: true,
    allowed_values: [
      {
        display_name: 'status from create',
        short_desc: 'The status code the create step returned',
        value: { type: 'string', value: '$.create.status' },
      },
      {
        display_name: 'body from create',
        short_desc: 'The body the create step returned',
        value: { type: 'string', value: '$.create.body' },
      },
    ],
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `StringWithCreatableAllowedValues`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The ordinary state of a creatable field once the value goes deeper than the candidates reach — `body` is `auto`, so nothing under it can be enumerated. The chip is drawn from the value itself.',
      },
    },
  },
};


export const StringWithCreatableAllowedValuesShowsItsPlaceholder: Story = {
  args: {
    defaultType: 'string',
    value: undefined,
    allowed_values_creatable: true,
    // the apps it offers; its own placeholder says it takes others too
    allowed_values: [
      { display_name: 'Billing', value: { type: 'string', value: 'billing' } },
      { display_name: 'Inventory', value: { type: 'string', value: 'inventory' } },
      { display_name: 'Shipping', value: { type: 'string', value: 'shipping' } },
    ],
    placeholder: 'Pick an app, or type another',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField for an empty creatable string field with a placeholder of its own: the one control that holds the value says "Pick an app, or type another" until something is picked or typed.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        canvasElement.querySelector('input[placeholder="Pick an app, or type another"]')
      ).toBeTruthy()
    );
  },
};

export const ListWithCreatableAllowedValues: Story = {
  args: {
    defaultType: 'list',
    value: [{ type: 'string', value: 'test 1' }],
    allowed_values_creatable: true,
    allowed_values: [
      {
        display_name: 'Test 1',
        value: { type: 'list', value: [{ type: 'string', value: 'test 1' }] },
        short_desc: 'This is a test',
      },
      {
        display_name: 'And test 2',
        value: { type: 'list', value: [{ type: 'string', value: 'test 2' }] },
        intent: 'info',
      },
    ],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField in list mode with two allowed values but with allowed_values_creatable enabled — the operator can pick a canned list or compose a custom one. The list\'s Remove sits beside "Add new item", on one line.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await expectRemoveBesideAdd(canvasElement);
  },
};

export const ListWithElementType: Story = {
  args: {
    defaultType: 'list',
    element_type: 'int',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders AutoFormField in list mode with an int element type — new items are added as integers rather than requiring the operator to pick a per-item type.',
      },
    },
  },
};

/**
 * A named `arg_schema` whose fetch fails.
 *
 * The field asks the server for `dataprovider/arg_schemas/<name>`. When that
 * request rejected — a malformed instance URL, an aborted request, a transport
 * error — the rejection escaped the effect's async IIFE unhandled, `setError`
 * never ran, and `finalArgSchema` stayed undefined. The loading branch then
 * returned on every subsequent render and the error branch below it was
 * unreachable, so the field showed "Loading field data..." for the life of the
 * form: a request that failed instantly and one that is merely slow looked
 * exactly the same, forever.
 *
 * The transport is stubbed rather than left to the dev server, so the story
 * exercises that path and only that path.
 */
export const NamedArgSchemaFetchFails: Story = {
  args: {
    name: 'rules',
    type: 'list',
    element_type: 'hash',
    arg_schema: 'a-schema-that-does-not-resolve' as any,
  },
  parameters: {
    docs: {
      description: {
        story:
          'The named arg schema could not be fetched, so the field says so instead of showing an endless "Loading field data..." spinner with the error it had already received never rendered.',
      },
    },
  },
  decorators: [
    (Story) => {
      const real = window.fetch;
      window.fetch = (() =>
        Promise.reject(new Error('Failed to fetch the field schema'))) as typeof window.fetch;
      useEffect(() => () => {
        window.fetch = real;
      }, []);
      return <Story />;
    },
  ],
  play: async () => {
    await waitForText(/Failed to fetch the field schema|could not be loaded/);
  },
};

// --- A host editor's own report, handed back -------------------------------------------------------------

/** How long the host editor below waits before it reports what is typed: wide, so the play can act inside it. */
const HOST_EDITOR_PAUSE = 1000;

/** What the story's form listens for: it stores an emptied field again, as `undefined` rather than `''`. */
const STORE_EMPTY_AS_UNDEFINED = 'story-store-empty-as-undefined';

/**
 * A host editor as the Qorus IDE's rich text is one (`componentOverrides`): it keeps what is typed, reports it
 * after a pause, and takes any value it is handed that differs from what it holds for a change from outside,
 * putting it in place of what it holds.
 */
const HostTextEditor = ({
  value,
  onChange,
}: {
  value?: unknown;
  onChange?: (value: unknown) => void;
}) => {
  const [local, setLocal] = useState<unknown>(value);
  useEffect(() => {
    if (local !== value) {
      setLocal(value);
    }
  }, [JSON.stringify(value)]);
  useEffect(() => {
    if (local === value) {
      return undefined;
    }
    const timer = setTimeout(() => onChange?.(local), HOST_EDITOR_PAUSE);
    return () => clearTimeout(timer);
  }, [local]);
  return (
    <input
      aria-label='Host editor'
      className='host-editor'
      value={typeof local === 'string' ? local : ''}
      onChange={(event) => setLocal(event.target.value)}
    />
  );
};

const HOST_EDITORS = { 'host-text': HostTextEditor };

/** A form holding one field, which stores an emptied field once more, as `undefined`, when told to. */
const FormStoringEmptyTwice = () => {
  const [held, setHeld] = useState<unknown>('$local:pos');
  useEffect(() => {
    const store = () => setHeld((current: unknown) => (current === '' ? undefined : current));
    window.addEventListener(STORE_EMPTY_AS_UNDEFINED, store);
    return () => window.removeEventListener(STORE_EMPTY_AS_UNDEFINED, store);
  }, []);
  return (
    <>
      <AutoFormField
        name='checked_value'
        type={'host-text' as any}
        defaultType={'host-text' as any}
        value={held}
        componentOverrides={HOST_EDITORS}
        onChange={(_name: string, value: unknown) => setHeld(value)}
      />
      <code className='held-value'>{held === undefined ? '(no value)' : JSON.stringify(held)}</code>
    </>
  );
};

export const HostEditorKeepsWhatIsTypedWhenItsReportComesBack: Story = {
  render: () => <FormStoringEmptyTwice />,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a field drawn by a host editor (`componentOverrides`) that, as the Qorus IDE\'s rich text does, keeps what is typed, reports it after a pause and takes any other value it is handed for a change from outside. The field is emptied - it reports "" - and the form, as a form engine does once it has stored it, hands the empty value back again as undefined, after a 1 is typed and before it is reported. The 1 stays and is then reported: the field hands a host editor its own report back as it reported it, so an empty value stored a second way is no change. It was taken for one, and the 1 was wiped (the IDE\'s test-case Value, under load).',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const editor = within(canvasElement).getByLabelText('Host editor') as HTMLInputElement;
    const held = () => canvasElement.querySelector('.held-value')?.textContent;
    await waitFor(() => expect(editor.value).toBe('$local:pos'));

    // emptied: reported "" after the pause, and held as ""
    await userEvent.clear(editor);
    await waitFor(() => expect(held()).toBe('""'), { timeout: HOST_EDITOR_PAUSE * 5 });

    // a key typed, and before it is reported, the form hands the empty value back once more, as undefined
    await userEvent.type(editor, '1');
    window.dispatchEvent(new Event(STORE_EMPTY_AS_UNDEFINED));
    await waitFor(() => expect(held()).toBe('(no value)'));

    // what was typed is still there, and is reported
    await expect(editor.value).toBe('1');
    await waitFor(() => expect(held()).toBe('"1"'), { timeout: HOST_EDITOR_PAUSE * 5 });
    await expect(editor.value).toBe('1');
  },
};

/**
 * A DPQL field is given its templates as every other field of the form is (its context data): a click in its empty
 * text opens the template picker with them, and the template button beside the text opens it too. They were left
 * out, so a DPQL field offered no template until a `$` was typed.
 */
export const DpqlFieldOffersItsTemplates: Story = {
  args: {
    name: 'match',
    type: 'dpql' as any,
    value: '',
    templates: buildTemplates(templates),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a DPQL field given its context data as templates and clicks in its empty text: the template ' +
          'picker opens with them - Interface Name and the other context data, the one group opened - and the ' +
          'template button beside the text opens the same picker.',
      },
    },
  },
  async play({ canvasElement }) {
    const editable = await waitFor(
      () => {
        const text = canvasElement.querySelector<HTMLElement>('[data-slate-editor]');
        expect(text, 'the DPQL text').toBeTruthy();
        expect(canvasElement.textContent).not.toMatch(/Getting ready/);
        return text!;
      },
      { timeout: 30000 }
    );
    expect(canvasElement.querySelector('.smart-editor-template-button'), 'the template button').toBeTruthy();
    await userEvent.click(editable);
    // its templates under their group, beside what the language server completes
    await waitFor(
      () => expect(pickerLabels()).toEqual(expect.arrayContaining(['Context data', 'Template contexts'])),
      { timeout: 30000 }
    );
    await userEvent.click(await pickerRow('Context data'));
    await waitFor(() => expect(pickerLabels()).toContain('Interface Name'));
    expect(pickerLabels()).toContain('Current Timestamp');
  },
};

// --- Open-type fields: no guessing, multiline text, explicit list/number ----

const OpenFieldReadForm = () => {
  const [val, setVal] = useState<any>({
    message: { type: 'string', value: '[a, b]' },
    code: { type: 'string', value: '0123' },
  });
  return (
    <FormEngine
      compact
      expandMode='multi'
      initialExpandedOptions={['message', 'code']}
      name='openFieldReadDemo'
      options={{
        message: {
          type: 'all' as any,
          ui_type: 'all' as any,
          display_name: 'Message',
          short_desc: 'Accepts text or another type; new text is read as Text.',
          preselected: true,
        },
        code: {
          type: 'auto',
          ui_type: 'auto',
          display_name: 'Reference Code',
          short_desc: 'Leading zeros stay text unless Whole number is chosen.',
          preselected: true,
        },
      }}
      value={val}
      onChange={(_n, v) => setVal(v)}
    />
  );
};

export const OpenFieldShowsHowItIsRead: Story = {
  render: () => <OpenFieldReadForm />,
  parameters: {
    docs: {
      description: {
        story:
          'Two open-type fields holding "[a, b]" and "0123": each field shows "Text" in its type selector so the person sees how the input is read, and neither value is guessed as a list or a number.',
      },
    },
  },
  async play({ canvasElement }) {
    const pickers = await waitFor(
      () => {
        const els = canvasElement.querySelectorAll('.open-field-type-picker');
        expect(els.length).toBe(2);
        return els;
      },
      { timeout: 10000 }
    );
    expect(pickers[0].textContent).toContain('Text');
    expect(pickers[1].textContent).toContain('Text');
    await expect(within(canvasElement).findByDisplayValue('[a, b]')).resolves.toBeTruthy();
    await expect(within(canvasElement).findByDisplayValue('0123')).resolves.toBeTruthy();
  },
};

export const OpenFieldShowsHowItIsReadOnAPhone: Story = {
  render: () => <OpenFieldReadForm />,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The same open-type fields on a 390px phone screen: the type selector showing "Text" stacks cleanly above each value editor.',
      },
    },
  },
  play: OpenFieldShowsHowItIsRead.play,
};

const MULTILINE_MESSAGE = [
  'Sort this: $data:{ev.multi}',
  '- Check each incoming order line',
  '- Keep leading zeros like 0123 intact',
  '# Notes for the summary',
  'Return one concise paragraph per item.',
].join('\n');

const OpenFieldMultilineForm = () => {
  const [val, setVal] = useState<any>({
    content: { type: 'all', value: MULTILINE_MESSAGE },
  });
  return (
    <FormEngine
      compact
      initialExpandedOptions={['content']}
      name='openFieldMultilineDemo'
      options={{
        content: {
          type: 'all' as any,
          ui_type: 'all' as any,
          display_name: 'Message Content',
          short_desc: 'Long prompt with several lines.',
          preselected: true,
        },
      }}
      value={val}
      onChange={(_n, v) => setVal(v)}
    />
  );
};

export const OpenFieldMultilineText: Story = {
  render: () => <OpenFieldMultilineForm />,
  parameters: {
    docs: {
      description: {
        story:
          'An open-type field holding a multi-line message with colons, dashes and headings. The field reads as Text in a multiline editor that preserves every line break.',
      },
    },
  },
  async play({ canvasElement }) {
    const textarea = (await waitFor(
      () => {
        const el = canvasElement.querySelector('[data-field="content"] textarea');
        expect(el).toBeTruthy();
        return el;
      },
      { timeout: 10000 }
    )) as HTMLTextAreaElement;
    expect(textarea.value).toBe(MULTILINE_MESSAGE);
    const picker = canvasElement.querySelector('[data-field="content"] .open-field-type-picker');
    expect(picker?.textContent).toContain('Text');
  },
};

export const OpenFieldMultilineTextOnAPhone: Story = {
  render: () => <OpenFieldMultilineForm />,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The same multi-line open-type field on a 390px phone screen, preserving all line breaks without horizontal overflow.',
      },
    },
  },
  play: OpenFieldMultilineText.play,
};

const OpenFieldExplicitListAndNumberForm = () => {
  const [val, setVal] = useState<any>({
    tags: {
      type: 'list',
      value: [
        { type: 'string', value: 'priority' },
        { type: 'string', value: 'billing' },
      ],
    },
    retries: { type: 'int', value: 42 },
  });
  return (
    <FormEngine
      compact
      expandMode='multi'
      initialExpandedOptions={['tags', 'retries']}
      name='openFieldTypedDemo'
      options={{
        tags: {
          type: 'auto',
          ui_type: 'auto',
          display_name: 'Tags',
          short_desc: 'Switched to List on purpose via the type selector.',
          preselected: true,
        },
        retries: {
          type: 'any',
          ui_type: 'any',
          display_name: 'Retry Count',
          short_desc: 'Switched to Whole number on purpose via the type selector.',
          preselected: true,
        },
      }}
      value={val}
      onChange={(_n, v) => setVal(v)}
    />
  );
};

export const OpenFieldExplicitListAndNumber: Story = {
  render: () => <OpenFieldExplicitListAndNumberForm />,
  parameters: {
    docs: {
      description: {
        story:
          'Two open-type fields where the person intentionally picked List for one and Whole number for the other using the type selector: each shows its chosen type and renders the matching editor.',
      },
    },
  },
  async play({ canvasElement }) {
    await waitFor(
      () => {
        const listPicker = canvasElement.querySelector('[data-field="tags"] .open-field-type-picker');
        const numPicker = canvasElement.querySelector(
          '[data-field="retries"] .open-field-type-picker'
        );
        expect(listPicker?.textContent).toContain('List');
        expect(numPicker?.textContent).toContain('Whole number');
      },
      { timeout: 10000 }
    );
    await expect(within(canvasElement).findByDisplayValue('42')).resolves.toBeTruthy();
  },
};

export const OpenFieldExplicitListAndNumberOnAPhone: Story = {
  render: () => <OpenFieldExplicitListAndNumberForm />,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The same open-type fields chosen as List and Whole number on a 390px phone screen.',
      },
    },
  },
  play: OpenFieldExplicitListAndNumber.play,
};

const OpenFieldBoundaryBox = ({ width }: { width: number }) => {
  const [textVal, setTextVal] = useState<any>('Order summary');
  const [numVal, setNumVal] = useState<any>(42);
  return (
    <div
      className='open-field-boundary-box'
      style={{
        width,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <AutoFormField
        name='summary'
        defaultType='any'
        defaultInternalType='string'
        value={textVal}
        onChange={(_n, v) => setTextVal(v)}
      />
      <AutoFormField
        name='count'
        defaultType='any'
        defaultInternalType='int'
        value={numVal}
        onChange={(_n, v) => setNumVal(v)}
      />
    </div>
  );
};

export const OpenFieldAt470PxBox: Story = {
  render: () => <OpenFieldBoundaryBox width={470} />,
  parameters: {
    docs: {
      description: {
        story:
          'Two open-type fields inside a 470px box (below the 480px container threshold): each type selector stacks above its editor so narrow boxes never squeeze the field.',
      },
    },
  },
  async play({ canvasElement }) {
    await waitFor(
      () => {
        const wrappers = Array.from(
          canvasElement.querySelectorAll<HTMLElement>('.open-field-with-type-picker')
        );
        expect(wrappers).toHaveLength(2);
        for (const wrapper of wrappers) {
          expect(wrapper.getAttribute('data-open-layout')).toBe('stacked');
          const picker = wrapper.querySelector('.open-field-type-picker')!.getBoundingClientRect();
          const editor = wrapper.querySelector('.open-field-editor-slot')!.getBoundingClientRect();
          expect(picker.bottom).toBeLessThanOrEqual(editor.top + 1);
        }
      },
      { timeout: 10000 }
    );
  },
};

export const OpenFieldAt490PxBox: Story = {
  render: () => <OpenFieldBoundaryBox width={490} />,
  parameters: {
    docs: {
      description: {
        story:
          'The same two open-type fields inside a 490px box (above the 480px container threshold): each type selector sits beside its editor on one row, uniformly sized to the longest type name so both editors start on the same vertical line.',
      },
    },
  },
  async play({ canvasElement }) {
    await waitFor(
      () => {
        const wrappers = Array.from(
          canvasElement.querySelectorAll<HTMLElement>('.open-field-with-type-picker')
        );
        expect(wrappers).toHaveLength(2);
        const pickerRects = wrappers.map((w) =>
          w.querySelector('.open-field-type-picker')!.getBoundingClientRect()
        );
        const editorRects = wrappers.map((w) =>
          w.querySelector('.open-field-editor-slot')!.getBoundingClientRect()
        );
        for (let i = 0; i < wrappers.length; i++) {
          expect(wrappers[i].getAttribute('data-open-layout')).toBe('inline');
          expect(pickerRects[i].right).toBeLessThanOrEqual(editorRects[i].left + 1);
          expect(Math.abs(pickerRects[i].top - editorRects[i].top)).toBeLessThanOrEqual(2);
        }
        // Uniform width across all selectors so both editors start at one vertical line
        expect(Math.abs(pickerRects[0].width - pickerRects[1].width)).toBeLessThanOrEqual(1);
        expect(Math.abs(editorRects[0].left - editorRects[1].left)).toBeLessThanOrEqual(1);
      },
      { timeout: 10000 }
    );
  },
};

const OpenFieldListAndKeyValueForm = () => {
  const [val, setVal] = useState<any>({
    label: { type: 'string', value: 'Primary order' },
    tags: {
      type: 'list',
      value: [
        { type: 'string', value: 'priority' },
        { type: 'string', value: 'billing' },
      ],
    },
    metadata: {
      type: 'hash',
      value: {
        env: 'production',
        region: 'eu-central',
      },
    },
  });
  return (
    <FormEngine
      compact
      expandMode='multi'
      initialExpandedOptions={['label', 'tags', 'metadata']}
      name='openFieldListHashDemo'
      options={{
        label: {
          type: 'any',
          ui_type: 'any',
          display_name: 'Label',
          short_desc: 'Plain text value.',
          preselected: true,
        },
        tags: {
          type: 'auto',
          ui_type: 'auto',
          display_name: 'Tags',
          short_desc: 'List editor beside its selector.',
          preselected: true,
        },
        metadata: {
          type: 'any',
          ui_type: 'any',
          display_name: 'Metadata',
          short_desc: 'Key-value editor beside its selector.',
          preselected: true,
        },
      }}
      value={val}
      onChange={(_n, v) => setVal(v)}
    />
  );
};

export const OpenFieldListAndKeyValue: Story = {
  render: () => <OpenFieldListAndKeyValueForm />,
  parameters: {
    docs: {
      description: {
        story:
          'A wide compact form holding Text, List, and Key-value pairs (hash) open-type fields: every selector stands at the left level with the first line, all three selectors share the width of the longest type name, and all three editors align on one left edge.',
      },
    },
  },
  async play({ canvasElement }) {
    await waitFor(
      () => {
        const wrappers = Array.from(
          canvasElement.querySelectorAll<HTMLElement>('.open-field-with-type-picker')
        );
        expect(wrappers).toHaveLength(3);
        const pickerRects = wrappers.map((w) =>
          w.querySelector('.open-field-type-picker')!.getBoundingClientRect()
        );
        const editorRects = wrappers.map((w) =>
          w.querySelector('.open-field-editor-slot')!.getBoundingClientRect()
        );
        for (let i = 0; i < wrappers.length; i++) {
          expect(wrappers[i].getAttribute('data-open-layout')).toBe('inline');
          expect(pickerRects[i].right).toBeLessThanOrEqual(editorRects[i].left + 1);
          expect(Math.abs(pickerRects[i].top - editorRects[i].top)).toBeLessThanOrEqual(2);
          expect(Math.abs(pickerRects[i].width - pickerRects[0].width)).toBeLessThanOrEqual(1);
          expect(Math.abs(editorRects[i].left - editorRects[0].left)).toBeLessThanOrEqual(1);
        }
      },
      { timeout: 10000 }
    );
  },
};

export const OpenFieldInA420PxDrawer: Story = {
  render: () => (
    <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
      <div style={{ width: 420, padding: 16, boxSizing: 'border-box' }}>
        <OpenFieldReadForm />
      </div>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'A compact form with open-type fields inside a 420px drawer on a wide screen: because the container box is narrower than 480px, the type selectors stack above their editors rather than squeezing the fields.',
      },
    },
  },
  async play({ canvasElement }) {
    await waitFor(
      () => {
        const wrappers = Array.from(
          canvasElement.querySelectorAll<HTMLElement>('.open-field-with-type-picker')
        );
        expect(wrappers).toHaveLength(2);
        for (const wrapper of wrappers) {
          expect(wrapper.getAttribute('data-open-layout')).toBe('stacked');
        }
      },
      { timeout: 10000 }
    );
  },
};
