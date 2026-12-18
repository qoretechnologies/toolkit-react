import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqoreFonts,
  ReqoreInput,
  ReqoreUIProvider,
  ReqoreP,
  ReqoreTag,
  ReqoreTagGroup,
  ReqoreVerticalSpacer,
} from '@qoretechnologies/reqore';
import { TSizes } from '@qoretechnologies/reqore/dist/constants/sizes';
import { IQorusFormSchema } from '@qoretechnologies/ts-toolkit';
import { Meta, StoryObj } from '@storybook/react-vite';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { pickerFocused, pickerLabels, pickerRow } from '../../../stories/templatePicker';
import { validateField } from '../../../helpers/validations';
import { storedColorProblem } from '../../colorValue/colorValue';
import { CodeEditorStandin, CodeEditorStandinNoSyntax } from '../../../stories/CodeEditorStandin';
// a language's logo, as the Qorus IDE gives each language choice (`withAllowedValueImages`)
import javaLogo from '../fields/radio-group/images/java-96x128.png';
import pythonLogo from '../fields/radio-group/images/python-129x128.png';
import qoreLogo from '../fields/radio-group/images/qore-106x128.png';
import {
  _testsChangeRichText,
  _testsChangeStringField,
  _testsClickButton,
  _testsClickText,
  _testsExpectReadable,
  _testsWaitForInputValue,
  _testsWaitForText,
  _testsWaitForTextsCount,
  _testsWaitForTextToNotExist,
  _testsWithViewport,
  sleep,
} from '../../../stories/Tests/utils';
import { mockExpressions } from '../expressions/mockExpressions';
import { flushPendingEdits, PendingEditsContext, usePendingEdits } from '../fields/pendingEdit';
import { mockSchemaCatalog } from '../fields/schema-definition/mockCatalog';
import { mockPopulatedDefinition } from '../fields/schema-definition/mockDefinition';
import { ITemplateFieldSavedValue } from '../fields/template/TemplateField';
import { defaultMarkdownRenderer } from '../fields/markdown/MarkdownView';
import {
  fixOptions,
  FormEngine,
  IFormEngineGroup,
  IFormEngineProps,
  IFormValidityData,
  IOptions,
  IOptionsSchema,
  IOptionsSchemaArg,
} from './FormEngine';
import { basicFormValue, getBasicFormOptions as getOptions } from './__fixtures__/basicFormOptions';
import {
  CALM_REQUIRED_LABEL,
  CALM_REQUIRED_READ_LABEL,
  TFormEngineAppearance,
} from './formAppearance';
import { chromeFieldBases, metaFieldBases } from './__fixtures__/fieldChromeOptions';
import { storyApiUrl } from '../../../stories/storyNetwork';
import { expectOneChipShape } from '../../../stories/chips';
import { expectPictureChoiceLayout } from '../../../stories/choiceLayout';
import { expectLabelChromeInPlace } from '../../../stories/labelLayout';
import { withCoarsePointer } from '../../../stories/coarsePointer';
import { noSnapshot, PHONE_VIEWPORT } from '../../../stories/tracking';
import { withTouchScreen } from '../../../stories/touchScreen';
import {
  atTheCaptureSize,
  middleOf,
  middleOfElement,
  mouseOffThePage,
  restMouseOn,
} from '../../../stories/mouse';
import ReqoreThemeProvider from '@qoretechnologies/reqore/dist/containers/ThemeProvider';
import { contrastRatio } from '../../../helpers/readableColors';

/** The first status box: "To fill in" while nothing in it is a fault (a new form),
 *  "Needs attention" once something is. Stories about which box a field lands in find
 *  it under either name. */
const FIRST_BOX = /^(Needs attention|To fill in)$/;
const FIRST_BOX_PREFIX = /^(Needs attention|To fill in)/;

// schema data

const TestOptionsWithRequiredGroups: IOptionsSchema = {
  RequiredOption1: {
    type: 'richtext',
    ui_type: 'richtext',
    display_name: 'Required Option 1',
    desc: 'One of these options is required',
    required_groups: ['RequiredGroup'],
  },
  RequiredOption2: {
    type: 'richtext',
    ui_type: 'richtext',
    display_name: 'Required Option 2',
    desc: 'One of these options is required',
    required_groups: ['RequiredGroup'],
  },
  RequiredOption3: {
    type: 'richtext',
    ui_type: 'richtext',
    display_name: 'Required Option 3',
    desc: 'One of these options is required',
    required_groups: ['RequiredGroup'],
  },
  RequiredOption4: {
    type: 'richtext',
    ui_type: 'richtext',
    display_name: 'Required Option 4',
    desc: 'One of these options is required, I am also from a second group',
    required_groups: ['RequiredGroup', 'RequiredGroup2'],
  },
  RequiredOption5: {
    type: 'richtext',
    ui_type: 'richtext',
    display_name: 'Required Option 5',
    desc: 'I am from a second group',
    required_groups: ['RequiredGroup2'],
  },
};

// meta

const meta: Meta<typeof FormEngine> = {
  component: FormEngine,
  title: 'Form/Engine/FormEngine',
  // every story starts with the mouse off the page: a story whose capture shows a hover leaves it resting
  async beforeEach() {
    await mouseOffThePage();
  },
  args: {
    onChange: fn(),
    onSingleOptionsChange: fn(),
    onDependableOptionChange: fn(),
    onOptionsLoaded: fn(),
    onValidityChange: fn(),
    name: 'test',
  },
  parameters: {
    chromatic: {
      viewports: [2560],
    },
    // The type catalogue the plays click through (`Option With Any Type` picks
    // "Boolean") is pinned for every story by the global mocks in
    // `src/stories/storyNetwork.ts`.
  },
  render: ({ value, onChange, ...rest }: IFormEngineProps) => {
    const [val, setValue] = useState(value);

    return (
      <>
        <div id='custom-portal' />
        <FormEngine
          {...rest}
          value={val}
          onChange={(_n, v, m) => {
            setValue(v);
            onChange?.(_n, v, m);
          }}
          isValid={validateField('system-options', val, {
            optionSchema: rest.options,
          })}
          stringTemplates={{
            label: 'Testing',
            items: [
              {
                label: 'Test (local)',
                badge: 'local',
                value: '$local:test',
              },
              {
                label: 'Testing bool',
                badge: 'Test',
                items: [
                  {
                    label: 'Testing bool',
                    badge: 'bool',
                    value: '$local:some-bool',
                  },
                ],
              },
              {
                label: 'Testing Richtext',
                badge: 'richtext',
                items: [
                  {
                    label: 'Richtext Template',
                    badge: 'richtext',
                    value: '$local:some-richtext',
                  },
                ],
              },
            ],
          }}
        />
      </>
    );
  },
};

export default meta;

type Story = StoryObj<typeof meta>;

// stories

export const Basic: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine over the shared basic-schema fixture — every option and value the classic layout exercises (booleans, strings with values, templates, invalid types) is present.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: getOptions(),
    value: basicFormValue,
  },
  play: async ({ canvasElement, args }) => {
    // The template option's `$local:test` reads as the name the form's
    // templates give it, as a chip in its editor.
    await waitFor(
      () =>
        expect(
          Array.from(canvasElement.querySelectorAll('[contenteditable="true"] .reqore-tag')).some((chip) =>
            chip.textContent?.includes('Test (local)')
          )
        ).toBe(true),
      { timeout: 10000 }
    );
    await waitFor(
      () =>
        expect(
          document.querySelectorAll('.reqore-collection-item.system-option').length
        ).toBeGreaterThan(0),
      { timeout: 10000 }
    );

    await sleep(500);

    await expect(args.onChange).toHaveBeenLastCalledWith(
      'test',
      expect.objectContaining({
        booleanOption: { type: 'bool', value: true },
        optionWithValue: { type: 'string', value: '123' },
        optionWithInvalidValue: { type: 'string', value: 123 },
        templateOption: { type: 'string', value: '$local:test' },
      }),
      undefined
    );
  },
};

export const Small: Story = {
  ...Basic,
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Basic FormEngine at size=small — the same fixture but with the compact size preset applied to every control.',
      },
    },
  },
  args: {
    ...Basic.args,
    size: 'small',
  },
};

export const InvalidShownOnly: Story = {
  ...Basic,
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Basic FormEngine, then clicks the invalid-fields message chip in the header — only the invalid options stay visible.',
      },
    },
  },
  play: async (args) => {
    await Basic.play!(args);
    await fireEvent.click(document.querySelector('.reqore-message')!);

    await waitFor(
      () =>
        expect(
          document.querySelectorAll('.reqore-collection-item.system-option').length
        ).toBeGreaterThan(0),
      { timeout: 10000 }
    );
  },
};

export const Optional: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine with only the optional half of the basic schema — the More options available collapsible box is shown but not opened.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: getOptions(true),
  },
};

export const OptionalOpened: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine with only the optional half of the basic schema, then clicks the More options available banner — the optional fields drop down into the form.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: getOptions(true),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await waitFor(
      () => expect(canvas.queryAllByText(/More options available/)[0]).toBeInTheDocument(),
      { timeout: 10000 }
    );

    await fireEvent.click(canvas.queryAllByText(/More options available/)[0]);
  },
};

/** Opens one option row's ⋯ menu. */
const openOptionRowMenu = async (nth = 0) => {
  await _testsClickButton({ selector: '.options-item-more', nth });
};

/**
 * A row's own actions stay inside the row.
 *
 * They used to float: a bar portalled above the hovered row, which on the
 * first row landed on the form's own header buttons and made them
 * unclickable — and a bar that only appears on hover is out of reach on a
 * phone. The row's secondary actions now live in its ⋯ menu.
 */
export const RowActionsStayInTheRow: Story = {
  ...Basic,
  parameters: {
    docs: {
      description: {
        story:
          "Renders the Basic FormEngine, hovers its first option and opens that option's ⋯ menu. No action bar floats over the form's header when the row is hovered; the row's secondary actions — Focused editing among them — are listed in its menu, where they can be reached without a hover.",
      },
    },
  },
  play: async (args) => {
    await Basic.play!(args);
    const firstRow = document.querySelectorAll<HTMLElement>('.system-option')[0];
    // The row draws its own actions, in its own header, before anyone hovers
    // it. A floating bar is only ever drawn elsewhere, and only on a hover.
    const more = await waitFor(
      () => {
        const button = firstRow.querySelector<HTMLElement>('.options-item-more');
        expect(button).toBeTruthy();
        return button!;
      },
      { timeout: 10000 }
    );
    await userEvent.hover(firstRow);
    await expect(document.querySelector('.reqore-panel-floating-actions')).toBeNull();
    await userEvent.click(more);
    await _testsWaitForText('Focused editing');
  },
};

export const FocusedEditing: Story = {
  ...Basic,
  parameters: {
    docs: {
      description: {
        story:
          "Renders the Basic FormEngine, opens an option's ⋯ menu and picks Focused editing — the Focused editing modal opens over that single field.",
      },
    },
  },
  play: async (args) => {
    await Basic.play!(args);
    await openOptionRowMenu(0);
    await _testsClickButton({ selector: '.options-item-fullscreen', nth: 0 });
    await _testsWaitForText('Focused editing');
  },
};

export const DescriptionIsShown: Story = {
  ...Basic,
  parameters: {
    docs: {
      description: {
        story:
          "Renders the Basic FormEngine and clicks the Option with description label — the help panel opens with the option's long-form description.",
      },
    },
  },
  play: async ({ canvasElement, ...rest }) => {
    const canvas = within(canvasElement);
    await Basic.play!({ canvasElement, ...rest });
    await _testsWaitForText('Option with description');
    await fireEvent.click(canvas.queryAllByText('Option with description')[0]);
    await _testsWaitForText('Help for "Option with description"');
  },
};

export const ValueCanBeRemoved: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders FormEngine holding a text option and a file option, both with values. Picking Remove value from each row's ⋯ menu clears the value, and the row's menu then offers Revert changes.",
      },
    },
  },
  args: {
    options: {
      textOption: {
        type: 'string',
        ui_type: 'richtext',
        display_name: 'Text option',
        required: true,
      },
      fileOption: {
        type: 'file',
        ui_type: 'file',
        display_name: 'File option',
        required: true,
      },
    },
    value: {
      textOption: { type: 'string', value: 'hello' },
      fileOption: {
        type: 'file',
        value: { name: 'file.txt', size: 1234, content: 'file content' },
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Upload a different file');
    // The first row's value goes, and its menu now offers the way back.
    await openOptionRowMenu(0);
    await _testsClickButton({ selector: '.options-item-remove', nth: 0 });
    await openOptionRowMenu(0);
    await waitFor(() => expect(document.querySelectorAll('.options-item-revert').length).toBe(1), {
      timeout: 10000,
    });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelectorAll('.options-item-revert').length).toBe(0), {
      timeout: 10000,
    });
    // Then the second row's.
    await openOptionRowMenu(1);
    await _testsClickButton({ selector: '.options-item-remove', nth: 0 });
    await _testsWaitForTextToNotExist('Upload a different file');
  },
};

/**
 * A phone reaches a row's actions through its ⋯ menu: there is no hover to
 * reveal anything, and no bar floating over the row above.
 */
export const RowActionsOnAPhone: Story = {
  ...ValueCanBeRemoved,
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          "Renders a text option and a file option, both with values, at phone width with the first option's ⋯ menu open — Focused editing and Remove value are listed there, reachable without a hover.",
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Upload a different file');
    await openOptionRowMenu(0);
    await _testsWaitForText('Focused editing');
    await _testsWaitForText('Remove value');
  },
};

export const ChangeCanBeReverted: Story = {
  ...ValueCanBeRemoved,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders the ValueCanBeRemoved fixture after both values are removed, then picks Revert changes from the file row's ⋯ menu — the file value comes back.",
      },
    },
  },
  play: async (args) => {
    await ValueCanBeRemoved.play!(args);
    await openOptionRowMenu(1);
    await _testsClickButton({ selector: '.options-item-revert', nth: 0 });
    await _testsWaitForText('Upload a different file');
  },
};

export const AllChangesCanBeReverted: Story = {
  ...ValueCanBeRemoved,
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the ValueCanBeRemoved fixture after both values are removed, then clicks the form-level revert action — the entire form goes back to its original values.',
      },
    },
  },
  play: async (args) => {
    await ValueCanBeRemoved.play!(args);
    await _testsClickButton({ selector: '.fields-revert' });
    await _testsWaitForText('Upload a different file');
  },
};

export const WithTypesShown: Story = {
  ...Basic,
  parameters: {
    docs: {
      description: {
        story:
          "Renders the Basic FormEngine and clicks the show-types header action — every option says what kind of value it takes in words from the type catalog (Color, Text, Whole number), not its type's code (<rgbcolor>, <string>).",
      },
    },
  },
  play: async (args) => {
    await Basic.play!(args);
    await _testsClickButton({ selector: '.fields-show-types' });
    // the color option, which has no short description, says what it takes: Color
    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('.system-option *')).some(
          (el) => el.children.length === 0 && el.textContent === 'Color'
        )
      ).toBe(true)
    );
    expect(document.body.textContent).not.toContain('<rgbcolor>');
    expect(document.body.textContent).not.toContain('<string>');
  },
};

export const WithRequiredGroups: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders FormEngine with five options that all belong to one required_groups group — every row mounts and the group's one-of-required indicator is shown.",
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: TestOptionsWithRequiredGroups,
  },
  play: async () => {
    await waitFor(() => expect(document.querySelectorAll('.system-option').length).toBe(5), {
      timeout: 10000,
    });
  },
};

export const WithRequiredGroupsFulfilled: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders the required-group schema with one of the group's options already filled — the group's one-of-required indicator marks the group as satisfied.",
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: TestOptionsWithRequiredGroups,
    value: {
      RequiredOption4: { type: 'richtext', value: 'I rule all!' },
    },
  },
  play: async () => {
    await waitFor(() => expect(document.querySelectorAll('.system-option').length).toBe(5), {
      timeout: 10000,
    });
  },
};

/** The classic form's row for an option, by the name it shows. */
const optionRowNamed = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('.system-option')].find((row) =>
    row.textContent?.includes(label)
  );

export const OptionDependsOnOptionOrAnotherOption: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithRequiredGroups`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine with a required option that depends on Required Option 2 OR Required Option 5 — the field is not in the form until either holds a value (a field that cannot be used yet is left out, not shown waiting), then it appears.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: {
      ...TestOptionsWithRequiredGroups,
      RequiredOption6: {
        type: 'richtext',
        ui_type: 'richtext',
        display_name: 'Required Option 6',
        desc: 'I depend on RequiredOption2 OR RequiredOption5',
        depends_on: [['RequiredOption2', 'RequiredOption5']],
        required: true,
      },
    },
  },
  play: async () => {
    // Required Option 6 waits for 2 or 5: it is not in the form
    await waitFor(() => expect(document.querySelectorAll('.system-option').length).toBe(5), {
      timeout: 10000,
    });
    await expect(optionRowNamed('Required Option 6')).toBeUndefined();
    await _testsChangeRichText('I have value', 5);
    // Required Option 5 holds a value: it appears
    await waitFor(() => expect(optionRowNamed('Required Option 6')).toBeTruthy(), { timeout: 10000 });
    await expect(document.querySelectorAll('.system-option').length).toBe(6);
  },
};

export const OptionDependsOnOptionInRequiredGroup: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithRequiredGroups`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine with a required option that depends on Required Option 2 alone — it is not in the form until Required Option 2 holds a value, and filling Required Option 2 brings it in. Option 2 settles the first required group, but the second (Required Option 4 or 5) is still empty, so options 4, 5 and 6 need attention: 3 fields.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: {
      ...TestOptionsWithRequiredGroups,
      RequiredOption6: {
        type: 'string',
        ui_type: 'richtext',
        display_name: 'Required Option 6',
        desc: 'I depend on RequiredOption2',
        depends_on: ['RequiredOption2'],
        required: true,
      },
    },
  },
  play: async () => {
    // Required Option 6 waits for 2: it is not in the form
    await waitFor(() => expect(document.querySelectorAll('.system-option').length).toBe(5), {
      timeout: 10000,
    });
    await expect(optionRowNamed('Required Option 6')).toBeUndefined();
    // typed into Required Option 2 once it has the focus, and every character kept: waiting on the field's
    // own state, not on time, so the picture is of the settled form (a capture taken mid-update lost
    // characters - "I he value")
    const editor = document.querySelectorAll<HTMLElement>('div.system-option [contenteditable="true"]')[1];
    await userEvent.click(editor);
    await waitFor(() => expect(editor.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard('I have value');
    await waitFor(() => expect(editor.textContent).toBe('I have value'));
    // Required Option 6 appears, and is empty: it says it is required
    await waitFor(() =>
      expect(
        [...document.querySelectorAll('.system-option')].some(
          (row) => row.textContent?.includes('Required Option 6') && row.textContent?.includes(CALM_REQUIRED_LABEL)
        )
      ).toBe(true)
    );
    // Option 2 settles the first group; the second (4 or 5) is still empty, and 6 is required: 4, 5 and 6
    // need attention, and 4 names only what would settle its empty group
    await _testsWaitForText('3 fields are not valid. Show only those fields.');
    await _testsWaitForText('A value is required here, or in Required Option 5');
    await _testsWaitForText('A value is required here, or in Required Option 4');
  },
};

export const OptionalWithValues: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Optional`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine with only the optional half of the basic schema plus pre-existing values — the optional fields are already populated and the More options available banner is hidden.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: getOptions(true),
    value: {
      optionWithValue: { type: 'string', value: '123' },
      optionWithInvalidValue: { type: 'string', value: 123 as any },
      templateOption: { type: 'string', value: '$local:test' },
    },
  },
};

export const OptionWithAnyType: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders four options typed as any that take templates and no expressions. An untyped value is written as text, which takes templates as chips; at the end of each is the small insert button every field has, and no tabs. The number 1234 is written as typed; a click in an empty one lists the templates, and a rich-text template picked from the list makes the value rich text, in its own editor. The operator can set a value of a type from the field menu - True or false makes it a yes / no, still one input, whose list offers Yes and No first.",
      },
    },
  },
  args: {
    options: {
      optionWithAnyType: {
        type: 'any',
        ui_type: 'any',
        display_name: 'Option with any type',
        short_desc: 'Option with any type',
        supports_templates: true,
        required: true,
      },
      optionWithAnyTypeAndValue: {
        type: 'any',
        ui_type: 'any',
        display_name: 'Option with any type and value',
        short_desc: 'Option with any type and value',
        supports_templates: true,
        required: true,
      },
      optionWithAnyTypeToChangeToTemplate: {
        type: 'any',
        ui_type: 'any',
        display_name: 'Option with any type to change',
        short_desc: 'Option with any type to change',
        supports_templates: true,
        required: true,
      },
      optionWithAnyTypeToChangeToTemplateToCustomData: {
        type: 'any',
        ui_type: 'any',
        display_name: 'Option with any type to change to custom data',
        short_desc: 'Option with any type to change to custom data',
        supports_templates: true,
        required: true,
      },
    },
    value: {
      optionWithAnyTypeAndValue: {
        type: 'number',
        value: 1234,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const fields = () => [...canvasElement.querySelectorAll<HTMLElement>('.value-tabs-field')];
    // each option is its value, written as text, with no tabs: the text takes the templates
    await waitFor(() => expect(fields()).toHaveLength(4), { timeout: 10000 });
    for (const field of fields()) {
      expect(field.querySelectorAll('.value-tab')).toHaveLength(0);
      expect(field.querySelector('.value-tab-text [data-slate-editor]')).toBeTruthy();
    }

    // The value a type was set for (number 1234) is written as text, as typed - and keeps its type.
    // This guards against the bug where availableOptions overwrites the stored type with schema 'any'.
    const textOf = (field: HTMLElement) => field.querySelector('.value-tab-text [data-slate-editor]')?.textContent ?? '';
    await waitFor(() => expect(fields().filter((field) => textOf(field).includes('1234'))).toHaveLength(1));
    const empty = () => fields().filter((field) => !textOf(field).includes('1234'));

    // A click in an empty option's text lists the templates: a template picked there is the value.
    const [, picking, last] = empty();
    await userEvent.click(
      picking.querySelector('.value-tab-text [data-slate-editor]') as HTMLElement
    );
    const listed = (label: string) =>
      waitFor(() => {
        const row = browseRows().find((item) => item.textContent?.startsWith(label));
        expect(
          row,
          `${label} listed (${browseRows().map((item) => item.textContent)})`
        ).toBeTruthy();
        return row as HTMLElement;
      });
    await userEvent.click(await listed('Testing Richtext'));
    await userEvent.click(
      await waitFor(() => {
        const row = browseRows().find((item) => item.textContent?.startsWith('Richtext Template'));
        expect(
          row,
          `Richtext Template listed (${browseRows().map((item) => item.textContent)})`
        ).toBeTruthy();
        return row as HTMLElement;
      })
    );
    await waitFor(() => expect(canvasElement.textContent).toContain('Richtext Template'));
    // a rich-text template makes the value rich text: its own editor, which takes templates itself, holds
    // the template as a chip - no tabs
    await waitFor(() => expect(fields()).toHaveLength(3));
    expect(
      [...canvasElement.querySelectorAll<HTMLElement>('[data-slate-editor]')].some(
        (editor) => !editor.closest('.value-tabs-field') && editor.textContent?.includes('Richtext Template')
      )
    ).toBe(true);

    // Another's field menu sets a value of a type: True or false makes it a yes / no, still one input.
    // "Set custom value" is its only group, so that section opens itself rather than asking for a click first.
    await userEvent.click(last.querySelector('.template-more') as HTMLElement);
    await _testsClickButton({ label: 'True or false' });
    // its list offers its Yes and No first; there is no switch
    const yesNo = () => fields()[fields().length - 1];
    await waitFor(async () => {
      await userEvent.click(yesNo().querySelector('.dynamic-value-button') as HTMLElement);
      expect(browseRows().slice(0, 2).map((row) => row.getAttribute('data-label'))).toEqual(['Yes', 'No']);
    });
    expect(canvasElement.querySelector('.value-tabs-field .reqore-checkbox')).toBeNull();
  },
};

export const NonExistentOptionsFiltered: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine with a value that carries three fields but a schema that declares only two — the extra option is filtered out and onChange fires without it.',
      },
    },
  },
  args: {
    value: {
      option1: { type: 'long-string', value: 'option1' },
      option2: { type: 'long-string', value: 'option2' },
      option3: { type: 'long-string', value: 'option3' },
    },
    options: {
      option1: { type: 'string', ui_type: 'long-string' },
      option2: { type: 'string', ui_type: 'long-string' },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await waitFor(() => expect(canvas.getAllByDisplayValue('option1')[0]).toBeInTheDocument(), {
      timeout: 10000,
    });
    await fireEvent.change(document.querySelectorAll('.system-option .reqore-textarea')[0], {
      target: { value: 'option1a' },
    });

    await sleep(500);

    await expect(args.onChange).toHaveBeenLastCalledWith(
      'test',
      {
        option1: { type: 'long-string', value: 'option1a' },
        option2: { type: 'long-string', value: 'option2' },
      },
      undefined
    );
  },
};

export const OptionsWithOnChangeTriggerEvents: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders FormEngine with an option that declares on_change: ['refetch']. Editing the field fires onChange with meta.events set to ['refetch'] so the host can re-fetch dependent options.",
      },
    },
  },
  args: {
    value: {
      optionWithRefetchAndReset: { type: 'long-string', value: 'option1' },
      option2: { type: 'long-string', value: 'option2' },
    },
    options: {
      optionWithRefetchAndReset: {
        type: 'string',
        ui_type: 'long-string',
        on_change: ['refetch'],
      },
      option2: { type: 'string', ui_type: 'long-string' },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await waitFor(() => expect(canvas.getAllByDisplayValue('option1')[0]).toBeInTheDocument(), {
      timeout: 10000,
    });
    await fireEvent.change(document.querySelectorAll('.system-option .reqore-textarea')[0], {
      target: { value: 'option1a' },
    });

    await sleep(500);

    await expect(args.onChange).toHaveBeenLastCalledWith(
      'test',
      {
        optionWithRefetchAndReset: { type: 'long-string', value: 'option1a' },
        option2: { type: 'long-string', value: 'option2' },
      },
      {
        events: ['refetch'],
      }
    );
  },
};

// A stand-in for a host-injected `code-editor` renderer. Reqraft does not
// ship a CodeEditor (Monaco is a heavy dep the toolkit shouldn't pull in);
// the IDE / consumers inject one via `componentOverrides`. This stand-in
// renders a textarea AND a visible "syntax: <language>" tag so the
// `inherit_props` story (below) can prove the inherited `language` prop
// flows through to the renderer at render time.
// An option can declare `inherit_props` — a JSON map of
// `<prop-name-on-renderer>` → `<sibling-field-name>` — and FormEngine
// resolves each entry at render time, forwarding the sibling's current
// value as a runtime prop on this field's renderer. Unlike `on_change:
// ['refetch']` (which requires a server round-trip to reshape the
// schema), `inherit_props` is purely a render-time prop forwarding —
// fast, JSON-safe, and the receiving renderer decides how to use the
// value (e.g. CodeEditor maps `language: "qore"` to its highlighter
// mode). This story demonstrates the canonical case: a `source` field
// (rendered by a host-injected code-editor) inherits `language` from
// a sibling `lang` picker, so flipping the picker live-changes the
// editor's syntax highlighting with no refetch.
/**
 * The same stand-in without the "syntax: <language>" tag.
 *
 * That tag exists to prove an inherited `language` prop reaches the renderer,
 * and the stories that assert it keep it. Where the row already shows a Language
 * control directly above the editor, it is the same fact stated twice — which is
 * what the review flagged on `CompactRowAbsorbsLanguage`.
 */
export const OptionInheritsRenderPropFromSibling: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `NestedOptionInheritsRenderPropFromAncestor`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders FormEngine with a code-editor field that declares inherit_props: { language: 'lang' } — the sibling language picker feeds the editor's language prop at render time, and flipping the picker live-updates the syntax without any refetch.",
      },
    },
  },
  args: {
    componentOverrides: { 'code-editor': CodeEditorStandin },
    value: {
      lang: { type: 'string', value: 'qore' },
      source: { type: 'string', value: 'sub run() { print("hello"); }' },
    },
    options: {
      lang: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Language',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
          { display_name: 'Java', value: { type: 'string', value: 'java' }, image: javaLogo },
        ],
      },
      source: {
        type: 'string',
        ui_type: 'code-editor',
        display_name: 'Source Code',
        // The feature under test: the `language` prop of the code-editor
        // renderer is sourced from sibling `lang`'s current value at
        // render time. No `on_change` refetch — instant prop forwarding.
        inherit_props: { language: 'lang' },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Initial state: lang = "qore" → editor renderer receives language="qore"
    await waitFor(
      () => expect(canvas.getByTestId('code-editor-language')).toHaveTextContent('syntax: qore'),
      { timeout: 5000 }
    );

    // Change lang → python via the select; the code-editor's `language`
    // prop should re-resolve and the visible "syntax:" tag should update
    // without any extra clicks or refetches.
    const langField = (
      canvasElement.querySelectorAll('.system-option') as NodeListOf<HTMLElement>
    )[0];
    const langSelectTrigger = within(langField).getByText('Qore');
    await userEvent.click(langSelectTrigger);
    const pythonItem = await within(document.body).findByText('Python');
    await userEvent.click(pythonItem);

    await waitFor(
      () => expect(canvas.getByTestId('code-editor-language')).toHaveTextContent('syntax: python'),
      { timeout: 5000 }
    );
  },
};

// Compact variant of the FLAT case: same schema and
// componentOverride as `OptionInheritsRenderPropFromSibling`, but the form
// is rendered with `compact: true`. Compact and classic share the same
// `renderOption` callback (FormEngine.tsx:1590) where `inherit_props` is
// resolved onto `TemplateField`, so the forwarding mechanism is identical
// in both modes. This story locks that in so a future refactor of the
// compact path can't silently break inherit_props for read-first surfaces.
export const OptionInheritsRenderPropFromSiblingCompact: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactRowCodeEditorPreview`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the OptionInheritsRenderPropFromSibling schema with compact=true — the same inherit_props forwarding runs through the compact renderer.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    componentOverrides: { 'code-editor': CodeEditorStandin },
    value: {
      lang: { type: 'string', value: 'qore' },
      source: { type: 'string', value: 'sub run() { print("hello"); }' },
    },
    options: {
      lang: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Language',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
          { display_name: 'Java', value: { type: 'string', value: 'java' }, image: javaLogo },
        ],
      },
      source: {
        type: 'string',
        ui_type: 'code-editor',
        display_name: 'Source Code',
        inherit_props: { language: 'lang' },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Compact renders rows collapsed by default. Structural check: the
    // schema arrives intact + the source-code row is present. The full
    // interaction (lang flip -> language prop updates) is covered by the
    // classic `OptionInheritsRenderPropFromSibling` story.
    await waitFor(() => expect(canvas.getAllByText('Source Code').length).toBeGreaterThan(0), {
      timeout: 5000,
    });
  },
};

// Compact-row code-editor preview: a `code-editor` field with a multi-line
// string value renders (a) a "N characters · N lines" tag in the value cell instead
// of the truncated raw string, and (b) a monospace `<pre>` block under the row
// capped by a `ReqoreCollapsibleContent` — the "Show more" affordance the value
// cell couldn't provide on its own. Locks the compact preview so a future
// CompactRow refactor can't silently reduce a Qorus source-code field to an
// ellipsised one-liner again.
// An open field used to have exactly one way out — the green Done check — so
// every exit committed, Escape included. This locks the Cancel affordance in
// place: it appears only once there is something to discard, and it puts the
// value back to what the field was opened with.
export const CompactRowCancelEdit: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact row opened for editing with a changed value — the Cancel action appears beside Done, and clicking it puts the field back to the value it was opened with and closes it.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: { cookie_name: { type: 'string', value: 'my-cookie' } },
    options: {
      cookie_name: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Cookie Name',
        short_desc: 'Cookie name for cookie authentication',
      },
    },
  },
  play: async ({ canvasElement }) => {
    // Open the field, once the form has drawn it: in Storybook's UI the play starts before the rows are drawn
    const row = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('[data-field="cookie_name"]');
      expect(found).toBeTruthy();
      return found!;
    });
    fireEvent.click(row);
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy());

    // An untouched field offers no Cancel — it would do exactly what Done does.
    expect(canvasElement.querySelector('.options-readfirst-cancel')).toBeNull();

    const input = canvasElement.querySelector<HTMLInputElement>(
      '[data-field="cookie_name"] input, [data-field="cookie_name"] textarea'
    );
    expect(input).toBeTruthy();
    fireEvent.change(input!, { target: { value: 'changed-cookie' } });

    // Cancel appears the moment the value differs from what was opened.
    await waitFor(
      () => expect(canvasElement.querySelector('.options-readfirst-cancel')).toBeTruthy(),
      { timeout: 5000 }
    );

    fireEvent.click(canvasElement.querySelector<HTMLElement>('.options-readfirst-cancel')!);

    // The row closes and the opened-with value is back.
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeNull(), {
      timeout: 5000,
    });
    await waitFor(
      () =>
        expect(
          canvasElement.querySelector('[data-field="cookie_name"]')?.textContent ?? ''
        ).toContain('my-cookie'),
      { timeout: 5000 }
    );
  },
};

export const DoneStraightAfterTypingKeepsTheEdit: Story = {
  parameters: {
    /* Nothing to SEE in the end frame - two filled rows; what this pins is that they are filled at all. */
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with a required text field and a required number field. Each is opened, typed into and closed with Done at once, inside the pause after which a field reports what is typed. Each row reads what was typed, and the form counts both as set (Done used to close the field with the edit still waiting, and the edit was lost).',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: {},
    options: {
      name: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Name',
        required: true,
        sort: 1,
      },
      port: {
        type: 'int',
        ui_type: 'int',
        display_name: 'Port',
        required: true,
        sort: 2,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const row = (field: string) =>
      canvasElement.querySelector<HTMLElement>(`[data-field="${field}"]`);
    const typeAndDone = async (field: string, text: string) => {
      await waitFor(() => expect(row(field)).toBeTruthy());
      fireEvent.click(row(field)!);
      const control = await waitFor(() => {
        const el = canvasElement.querySelector<HTMLInputElement>(
          `[data-field="${field}"] input, [data-field="${field}"] textarea`
        );
        expect(el).toBeTruthy();
        return el!;
      });
      // typed and closed with nothing in between: the field has not reported it yet
      fireEvent.change(control, { target: { value: text } });
      fireEvent.click(canvasElement.querySelector<HTMLElement>('.options-readfirst-done')!);
      await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeNull());
      await expect(row(field)!.textContent).toContain(text);
    };
    await typeAndDone('name', 'production');
    await typeAndDone('port', '1883');
    await expect(canvasElement.textContent).not.toContain('A value is required');
    await waitFor(() => expect(canvasElement.textContent).toContain('Everything required is set'));
  },
};

export const CompactRowStaysInItsBoxWhileOpen: Story = {
  parameters: {
    /* Nothing to SEE in the end frame: what this story asserts happens while a field is open, and the play
       closes it, so the capture is an ordinary filled row. Rejected in a Qlip review ("if it says
       that during the play test, then remove the snapshot"); the story stays because the behaviour it pins is
       the point. */
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with two required fields left empty, in Needs attention. Each, opened and filled in, stays open, and nothing says where it will go: a note under the open field saying where it would move was one more line to read while writing a value.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: {},
    options: {
      cookie_name: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Cookie Name',
        required: true,
      },
      cookie_path: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Cookie Path',
        required: true,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const row = () => canvasElement.querySelector<HTMLElement>('[data-field="cookie_name"]');
    await waitFor(() => expect(row()).toBeTruthy());
    fireEvent.click(row()!);
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy());
    expect(canvasElement.textContent).not.toContain('Moves to');
    const input = canvasElement.querySelector<HTMLInputElement>(
      '[data-field="cookie_name"] input, [data-field="cookie_name"] textarea'
    );
    fireEvent.change(input!, { target: { value: 'session' } });
    // filled in, it stays put, the editor still open, and nothing says where it goes
    await waitFor(() => expect(canvasElement.textContent).toContain('1 of 2 set'));
    expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy();
    expect(canvasElement.textContent).not.toContain('when you close it');
    fireEvent.click(canvasElement.querySelector<HTMLElement>('.options-readfirst-done')!);
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeNull());
    expect(canvasElement.textContent).not.toContain('Moves to');
    // the second field edited is held as the first was
    fireEvent.click(canvasElement.querySelector<HTMLElement>('[data-field="cookie_path"]')!);
    const path = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLInputElement>(
        '[data-field="cookie_path"] input, [data-field="cookie_path"] textarea'
      );
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.change(path, { target: { value: '/' } });
    await waitFor(() => expect(canvasElement.textContent).toContain('Everything required is set'));
    expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy();
    expect(canvasElement.textContent).not.toContain('Moves to');
  },
};

export const CompactRowReadOnlyIsAWayIn: Story = {
  parameters: {
    /* Nothing to SEE here: what this story asserts is a role, a focus stop, a
       cursor and an accessible name — none of which a pixel capture records,
       so the frame is an ordinary read-only row either way. Rejected in a
       Qlip review as "visually empty / not worth snapshotting"; the story stays
       because the behaviour it pins is the point. */
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A read-only row opens nothing by itself — it shows everything it has. Where the consumer says the field is editable somewhere else (`onReadOnlyActivate`), the row becomes the way in to that place and announces it: a button role, keyboard handling, a pointer cursor, and an accessible name that says what the click DOES ("Edit Cookie Name") rather than just naming the field. A reader clicking a value they want to change has said exactly what they want; answering with silence teaches them the surface is broken.',
      },
    },
  },
  args: {
    compact: true,
    readOnly: true,
    minColumnWidth: '360px',
    value: { cookie_name: { type: 'string', value: 'my-cookie' } },
    options: {
      cookie_name: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Cookie Name',
        short_desc: 'Cookie name for cookie authentication',
      },
    },
    onReadOnlyActivate: fn(),
  },
  play: async ({ canvasElement, args }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-field="cookie_name"]')).toBeTruthy()
    );

    const row = canvasElement.querySelector<HTMLElement>('[data-field="cookie_name"]')!;
    // It reads as a control, not as text that happens to respond.
    expect(row.getAttribute('role')).toBe('button');
    expect(row.getAttribute('aria-label')).toBe('Edit Cookie Name');
    expect(row.getAttribute('tabindex')).toBe('0');

    fireEvent.click(row);
    await waitFor(() => expect((args as any).onReadOnlyActivate).toHaveBeenCalledWith('cookie_name'));

    // And it still does not open an editor in place — the point is that the
    // editing happens where the consumer sent it.
    expect(canvasElement.querySelector('.readfirst-row-editing')).toBeNull();
  },
};

export const CompactRowReadOnlyStaysInertWithoutAWayIn: Story = {
  parameters: {
    /* Nothing to SEE here: what this story asserts is a role, a focus stop, a
       cursor and an accessible name — none of which a pixel capture records,
       so the frame is an ordinary read-only row either way. Rejected in a
       Qlip review as "visually empty / not worth snapshotting"; the story stays
       because the behaviour it pins is the point. */
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The same read-only row with nowhere to send the reader. It stays inert: no button role, no focus stop, no cursor — because a control that does nothing is worse than plain text, and a read-only form with no editor behind it is a perfectly ordinary thing.',
      },
    },
  },
  args: {
    ...(CompactRowReadOnlyIsAWayIn.args as any),
    onReadOnlyActivate: undefined,
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-field="cookie_name"]')).toBeTruthy()
    );

    const row = canvasElement.querySelector<HTMLElement>('[data-field="cookie_name"]')!;
    expect(row.getAttribute('role')).toBeNull();
    expect(row.getAttribute('tabindex')).toBeNull();

    fireEvent.click(row);
    // Nothing opens, and nothing is claimed to have happened.
    expect(canvasElement.querySelector('.readfirst-row-editing')).toBeNull();
  },
};

export const CompactRowReleasesItsOpeningFloor: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Opening a row pins the height it had while being READ, so the click cannot yank the content below it up under the pointer. That floor is for the transition only: it is released the moment the author changes the value. Without the release, a row that was tall because it carried a warning kept that height after the author fixed the very thing the warning was about — reported as "the chip is removed, but the vertical size of the option remains the same", leaving a large empty box where the explanation had been.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: { cookie_name: { type: 'string', value: 'my cookie' } },
    options: {
      cookie_name: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Cookie Name',
        short_desc: 'Cookie name for cookie authentication',
        // A message is what makes a read row tall enough for the stuck floor
        // to be visible rather than merely present. It is about the name it is shown for: one with a space
        // (the warning was shown for a name it said nothing about, and stayed after the rename).
        messages: [
          {
            when: ['cookie_name=my cookie'],
            intent: 'warning',
            title: 'This name is not one the browser will keep',
            content:
              'A cookie name may not contain a space, a comma or a semicolon. Rename it, and this notice goes away — and so should the space it took up.',
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-field="cookie_name"]')).toBeTruthy()
    );
    fireEvent.click(canvasElement.querySelector<HTMLElement>('[data-field="cookie_name"]')!);

    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy());

    /* Opening pins the read height. Asserted on the inline style rather than
       on the measured height: jsdom lays nothing out, so a height comparison
       here would pass on any code at all. */
    const editing = canvasElement.querySelector<HTMLElement>('.readfirst-row-editing');
    expect(editing!.style.minHeight).not.toBe('');

    const input = canvasElement.querySelector<HTMLInputElement>(
      '[data-field="cookie_name"] input, [data-field="cookie_name"] textarea'
    );
    expect(input).toBeTruthy();
    fireEvent.change(input!, { target: { value: 'changed-cookie' } });

    // ...and the author changing the value releases it, so the row can settle
    // to whatever it now holds.
    await waitFor(
      () => {
        const still = canvasElement.querySelector<HTMLElement>('.readfirst-row-editing');
        expect(still?.style.minHeight ?? '').toBe('');
      },
      { timeout: 5000 }
    );
    // the warning was about the name renamed: it goes, as it says it will
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-field="cookie_name"]')?.textContent).not.toContain(
        'This name is not one the browser will keep'
      )
    );
  },
};

// Language and Source code are one decision — "what is this code, and in what
// language" — and the form used to ask it as two unrelated rows one above the
// other. `absorb_fields` lets the editor take the language into its own
// container so the pair reads as the single element it is.
/** A language to write code in, with its logo, as a host gives each language choice. */
const LANGUAGE_CHOICE_OPTIONS = {
  language: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Language',
    short_desc: 'The language the code is written in',
    required: true,
    allowed_values: [
      { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
      { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
      { display_name: 'Java', value: { type: 'string', value: 'java' }, image: javaLogo },
    ],
  },
} as never;

/**
 * The choices of a group drawn with pictures, and which one is chosen - said without color, because a colored icon
 * makes it harder to see which one is chosen and impossible to see for a reader who does not tell colors apart:
 * each is a radio whose own mark is not its picture, the picture beside its name; the
 * chosen one's radio is checked and its mark is another shape than the others'.
 */
/** A computed `rgb()` / `rgba()` color as its channels and alpha. */
const channelsOf = (color: string): [number, number, number, number] => {
  const [r, g, b, a = 1] = (color.match(/[\d.]+/g) || []).map(Number);
  return [r, g, b, a];
};

/** Whether a color is a gray: its channels within a few steps of each other (blue says only that a filter is on). */
const isGray = (color: string): boolean => {
  const [r, g, b] = channelsOf(color);
  return Math.max(r, g, b) - Math.min(r, g, b) <= 12;
};

/** A read summary's chip is a gray reference: its words and its edge. */
const expectGrayChip = (chip: Element | null, what: string) => {
  expect(chip, what).toBeTruthy();
  const { color, borderTopColor } = getComputedStyle(chip as HTMLElement);
  expect(isGray(color), `${what}'s words are gray, not ${color}`).toBe(true);
  expect(isGray(borderTopColor), `${what}'s edge is gray, not ${borderTopColor}`).toBe(true);
};

/** WCAG contrast of an element's text on what is painted behind it: every translucent layer down to an opaque one. */
const textContrast = (element: HTMLElement): number => {
  const layers: number[][] = [];
  for (let at = element.parentElement; at; at = at.parentElement) {
    const behind = channelsOf(getComputedStyle(at).backgroundColor);
    if (behind[3] > 0) {
      layers.push(behind);
      if (behind[3] >= 1) break;
    }
  }
  // composited from the bottom up, over white where nothing opaque is found
  const surface = layers
    .reverse()
    .reduce(
      (below, [r, g, b, a]) => [r, g, b].map((channel, index) => channel * a + below[index] * (1 - a)),
      [255, 255, 255]
    );
  const [r, g, b, a] = channelsOf(getComputedStyle(element).color);
  // the text as it is drawn: its alpha over the surface
  const drawn = [r, g, b].map((channel, index) => channel * a + surface[index] * (1 - a));
  const luminance = (rgb: number[]) => {
    const [lr, lg, lb] = rgb.map((channel) => {
      const c = channel / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  };
  const [light, dark] = [luminance(drawn), luminance(surface)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** Opens a field's one ⋯ (calm): Clear value and Revert changes are items of it, not buttons on the row. */
const openFieldMenu = async (row: Element) => {
  const menu = row.querySelector<HTMLElement>('.options-readfirst-field-menu');
  expect(menu, 'the field’s ⋯').toBeTruthy();
  // in sight first, as a person scrolls to it: a menu whose ⋯ is out of sight closes as it opens
  menu!.scrollIntoView({ block: 'center' });
  await userEvent.click(menu!);
  await waitFor(() =>
    expect(document.querySelector('.reqore-popover-content .reqore-menu-item'), 'the ⋯ opened').toBeTruthy()
  );
};

/** Picks an item of a field's ⋯. */
const pickFromTheFieldMenu = async (row: Element, itemClass: string) => {
  await openFieldMenu(row);
  const item = document.querySelector<HTMLElement>(`.reqore-popover-content .${itemClass}`);
  expect(item, itemClass).toBeTruthy();
  await userEvent.click(item!);
};

/** Whether a field's ⋯ offers an item: the menu opened, read, and put away again. */
const fieldMenuOffers = async (row: Element, itemClass: string) => {
  await openFieldMenu(row);
  const offered = !!document.querySelector(`.reqore-popover-content .${itemClass}`);
  // Escape puts the menu away (the popover hears it first, so the field's editor does not)
  await userEvent.keyboard('{Escape}');
  await waitFor(() =>
    expect(document.querySelector('.reqore-popover-content .reqore-menu-item'), 'the ⋯ closed').toBeNull()
  );
  return offered;
};

/**
 * Nothing destructive stands on a row: its Clear value is in its ⋯, and the ⋯ reads in the theme it is drawn in, at
 * 3:1 on what is behind it. The bin it replaced was a pale pink icon on a pale pink square in a light theme.
 */
const expectClearValueInTheFieldMenu = async (row: HTMLElement) => {
  const icon = await waitFor(() => {
    const element = row.querySelector<HTMLElement>('.options-readfirst-field-menu .reqore-icon svg');
    expect(element).toBeTruthy();
    return element!;
  });
  expect(row.querySelector('.options-readfirst-clear'), 'no bin on the row').toBeNull();
  await expect(textContrast(icon)).toBeGreaterThanOrEqual(3);
  expect(await fieldMenuOffers(row, 'options-readfirst-clear')).toBe(true);
};

const expectChosenWithoutColor = async (root: HTMLElement, chosen: string) => {
  await waitFor(() => {
    const choices = Array.from(root.querySelectorAll<HTMLElement>('.reqore-checkbox'));
    expect(choices.map((choice) => choice.textContent?.trim())).toEqual(['Qore', 'Python', 'Java']);
    const marks = choices.map((choice) => {
      const input = choice.querySelector<HTMLInputElement>('input');
      // a radio, its picture beside its name, and a mark of its own that is not the picture
      expect(input?.type, `${choice.textContent} is a radio`).toBe('radio');
      expect(choice.querySelector('.choice-picture img')?.getAttribute('src')).toBeTruthy();
      expect(
        choice.querySelector('.reqore-checkbox-box img'),
        'its mark is not its picture'
      ).toBeNull();
      expect(input?.checked, `${choice.textContent} is chosen`).toBe(
        choice.textContent?.trim() === chosen
      );
      return (choice.querySelector('.reqore-checkbox-box') as HTMLElement).innerHTML;
    });
    // the chosen mark is another shape than the others', which are all alike
    const at = ['Qore', 'Python', 'Java'].indexOf(chosen);
    const others = marks.filter((_mark, index) => index !== at);
    expect(new Set(others).size).toBe(1);
    expect(marks[at]).not.toBe(others[0]);
    // and laid out: even gaps, the ring clear of the picture, the name centered, the others gray
    expectPictureChoiceLayout(root, chosen);
  });
};

/** Picks a language by its name, and opens its row again if the pick closed it: the open row, its choice drawn. */
const pickTheChoiceAndOpenAgain = async (canvasElement: HTMLElement, name: string) => {
  const row = () =>
    canvasElement.querySelector<HTMLElement>('[data-field="language"]') as HTMLElement;
  const choice = Array.from(row().querySelectorAll<HTMLElement>('.reqore-checkbox')).find(
    (item) => item.textContent?.trim() === name
  ) as HTMLElement;
  await userEvent.click(choice.querySelector('.reqore-checkbox-label') as HTMLElement);
  await waitFor(() => expect(row().textContent).toContain(name));
  if (!row().querySelector('.reqore-checkbox')) {
    await userEvent.click(row());
  }
  return waitFor(() => {
    expect(row().querySelector('.reqore-checkbox')).toBeTruthy();
    return row();
  });
};

export const AChoiceDrawnByItsPictureSaysWhichIsChosen: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with Language open: three languages, each with its logo. Each is a radio with its logo beside its name, and Python, the one chosen, is a filled radio where the others are empty ones - which one is chosen is a shape, not only a color. A click on Qore moves the mark there (the row closes on a pick; opened again, Qore is the filled radio), and from the keyboard Tab lands on the chosen radio and draws its focus ring, which the capture shows.',
      },
    },
  },
  args: {
    // a one-field form whose play is about the triage chrome, which a form of one field leaves out by default
    compactPlainUpTo: 0,
    compact: true,
    minColumnWidth: '360px',
    initialExpandedOptions: ['language'],
    value: { language: { type: 'string', value: 'python' } },
    options: LANGUAGE_CHOICE_OPTIONS,
  },
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    const row = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-field="language"]');
      expect(el?.querySelector('.reqore-checkbox')).toBeTruthy();
      return el as HTMLElement;
    });
    await expectChosenWithoutColor(row, 'Python');
    // its Clear value is in its ⋯, which reads on the dark panel
    await expectClearValueInTheFieldMenu(row);

    // a pick moves the mark (the row closes on a pick: opened again, it shows the choice)
    const open = await pickTheChoiceAndOpenAgain(canvasElement, 'Qore');
    await expectChosenWithoutColor(open, 'Qore');

    // from the keyboard: Tab into the group lands on the chosen radio, and its ring is drawn on its mark
    const chosenInput = open.querySelectorAll<HTMLInputElement>('.reqore-checkbox input')[0];
    chosenInput.focus();
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    await waitFor(() => expect(document.activeElement).toBe(chosenInput));
    const mark = chosenInput.nextElementSibling as HTMLElement;
    await waitFor(() => expect(getComputedStyle(mark).outlineStyle).toBe('solid'));
  },
};

export const AChoiceDrawnByItsPictureSaysWhichIsChosenOnAPhone: Story = {
  ...AChoiceDrawnByItsPictureSaysWhichIsChosen,
  decorators: [withCoarsePointer],
  parameters: {
    ...AChoiceDrawnByItsPictureSaysWhichIsChosen.parameters,
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'The same form on a phone (390 px, a finger): each language is a radio with its logo beside its name, inside the screen, and a tap on Qore moves the filled radio there (shown with the row opened again).',
      },
    },
  },
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    const row = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-field="language"]');
      expect(el?.querySelector('.reqore-checkbox')).toBeTruthy();
      return el as HTMLElement;
    });
    await expectChosenWithoutColor(row, 'Python');
    for (const choice of Array.from(row.querySelectorAll<HTMLElement>('.reqore-checkbox'))) {
      expect(choice.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth + 0.5);
    }
    await expectChosenWithoutColor(await pickTheChoiceAndOpenAgain(canvasElement, 'Qore'), 'Qore');
  },
};

export const AChoiceDrawnByItsPictureSaysWhichIsChosenInALightTheme: Story = {
  ...AChoiceDrawnByItsPictureSaysWhichIsChosen,
  parameters: {
    ...AChoiceDrawnByItsPictureSaysWhichIsChosen.parameters,
    docs: {
      description: {
        story:
          'The same form in a light theme: the radios, the filled one chosen, read on a light surface as on a dark one, and so do the field\'s name and the readiness line. The open card names the field once, with no "Language:" heading over its choices, and nothing destructive stands on it: its Clear value is in its ⋯, which reads on the light surface.',
      },
    },
  },
  render: (args) => (
    <ReqoreUIProvider theme={{ main: '#f4f4f4' }}>
      <FormEngine {...(args as IFormEngineProps)} onChange={fn()} />
    </ReqoreUIProvider>
  ),
  play: async ({ canvasElement }) => {
    const row = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-field="language"]');
      expect(el?.querySelector('.reqore-checkbox')).toBeTruthy();
      return el as HTMLElement;
    });
    await expectChosenWithoutColor(row, 'Python');
    // the field's name and the readiness line read on the light panel: they took a light theme's missing text
    // color as near-white, and all but vanished
    const name = row.querySelector<HTMLElement>('.options-readfirst-card-label')!;
    const status = canvasElement.querySelector<HTMLElement>('.options-readfirst-status')!;
    await expect(textContrast(name)).toBeGreaterThanOrEqual(4.5);
    await expect(textContrast(status)).toBeGreaterThanOrEqual(4.5);
    // the card names the field once: its choices are not headed "Language:" under "Language"
    await expect(row.querySelector('.reqraft-choice-group-heading')).toBeNull();
    // its Clear value is in its ⋯, which reads on the light panel
    await expectClearValueInTheFieldMenu(row);
  },
};

/** Options whose help says what they take: one with allowed values, one with no description at all. */
const HELP_WITH_ALLOWED_VALUES_OPTIONS = {
  language: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Language',
    short_desc: 'The language the code is written in',
    desc: 'The language the service code is written in. It decides which runtime runs it.',
    allowed_values: [
      {
        display_name: 'Qore',
        short_desc: 'Runs in the server itself',
        value: { type: 'string', value: 'qore' },
      },
      {
        display_name: 'Python',
        short_desc: 'Runs in an embedded Python',
        value: { type: 'string', value: 'python' },
      },
      {
        display_name: 'Java',
        short_desc: 'Runs in an embedded JVM',
        value: { type: 'string', value: 'java' },
      },
    ],
  },
  retries: { type: 'int', ui_type: 'int', display_name: 'Retries' },
} as never;

/** Opens an option's help from its (?) and returns the dialog. */
const openOptionHelp = async (canvasElement: HTMLElement, field: string) => {
  const row = await waitFor(() => {
    const el = canvasElement.querySelector<HTMLElement>(`[data-field="${field}"]`);
    expect(el?.querySelector('.options-readfirst-help')).toBeTruthy();
    return el as HTMLElement;
  });
  await userEvent.click(row.querySelector('.options-readfirst-help') as HTMLElement);
  return waitFor(() => {
    const dialog = document.querySelector<HTMLElement>('.reqore-modal');
    expect(dialog).toBeTruthy();
    return dialog as HTMLElement;
  });
};

export const AnOptionsHelpListsItsAllowedValues: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with Language (three allowed values) and Retries (no description at all). The help of Retries says what it takes and why nothing else: "No description was given for this option." The help of Language says what it takes, its description, and its allowed values under a bold "Allowed values": qore (Qore), python (Python) and java (Java), each exact value as data, with its description. The capture leaves that help open.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: {
      language: { type: 'string', value: 'qore' },
      retries: { type: 'int', value: 3 },
    },
    options: HELP_WITH_ALLOWED_VALUES_OPTIONS,
  },
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    // no description: it says so, never a blank
    const retries = await openOptionHelp(canvasElement, 'retries');
    expect(retries.textContent).toContain('Takes a whole number.');
    expect(retries.textContent).toContain('No description was given for this option.');
    expect(retries.querySelector('.allowed-values-help')).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('.reqore-modal')).toBeNull());

    // allowed values: the policy
    const language = await openOptionHelp(canvasElement, 'language');
    expect(language.textContent).toContain('It decides which runtime runs it.');
    // what it takes, its description and its allowed values in one size (the dialog's title apart)
    const sizes = new Set(
      [
        language.querySelector<HTMLElement>('.options-help-type'),
        ...Array.from(language.querySelectorAll<HTMLElement>('.allowed-values-help *')),
      ]
        .filter(
          (element): element is HTMLElement =>
            !!element && element.children.length === 0 && !!element.textContent?.trim()
        )
        .map((element) => getComputedStyle(element).fontSize)
    );
    expect([...sizes], 'one font size in the help').toHaveLength(1);
    expect(language.textContent).not.toContain('No description was given');
    await expectAllowedValuesHelp(language, [
      ['qore', 'Qore', 'Runs in the server itself'],
      ['python', 'Python', 'Runs in an embedded Python'],
      ['java', 'Java', 'Runs in an embedded JVM'],
    ]);
  },
};

export const AnOptionsHelpListsItsAllowedValuesOnAPhone: Story = {
  ...AnOptionsHelpListsItsAllowedValues,
  decorators: [withCoarsePointer],
  parameters: {
    ...AnOptionsHelpListsItsAllowedValues.parameters,
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'The same help on a phone (390 px, a finger): the allowed values of Language, a bullet each, inside the screen.',
      },
    },
  },
};

export const CompactRowAbsorbsLanguage: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a code-editor row that absorbs its Language sibling — the language control sits inside the Source Code container above the editor instead of on a row of its own, and the collapsed row summarizes it as a chip beside the code size: "Qore" with its logo, as the control draws it. Opened, the language is one of two radios, each drawn by its logo, and the Qore source is in the host\'s editor (here a stand-in), a line per line.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    componentOverrides: { 'code-editor': CodeEditorStandinNoSyntax },
    value: {
      language: { type: 'string', value: 'qore' },
      // real Qore, as a host holds it
      source: {
        type: 'string',
        value:
          '%new-style\n%require-types\n%strict-args\n%enable-all-warnings\n\n' +
          'class Example {\n' +
          '    # says hello to the name given\n' +
          '    string hello(string name) {\n' +
          '        return sprintf("Hello, %s!", name);\n' +
          '    }\n' +
          '}\n',
      },
    },
    options: {
      language: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Language',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
        ],
      },
      source: {
        type: 'string',
        ui_type: 'code-editor',
        display_name: 'Source Code',
        inherit_props: { language: 'language' },
        absorb_fields: ['language'],
      },
    },
  },
  play: async ({ canvasElement }) => {
    // The absorbed field has no row of its own.
    await waitFor(() => expect(canvasElement.querySelector('[data-field="source"]')).toBeTruthy());
    expect(canvasElement.querySelector('[data-field="language"]')).toBeNull();

    // Collapsed, the host still reports the absorbed value — otherwise the
    // language would vanish from the form whenever the editor is closed. By its
    // name and its logo, as its own control draws it.
    const sourceRow = canvasElement.querySelector('[data-field="source"]');
    const absorbedTag = sourceRow?.querySelector('.options-readfirst-absorbed-tag');
    expect(absorbedTag?.textContent).toBe('Qore');
    expect(absorbedTag?.querySelector('img')?.getAttribute('src')).toBeTruthy();

    // Opening the host renders the language control inside its container.
    fireEvent.click(sourceRow as HTMLElement);
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy());
    await waitFor(() =>
      expect(canvasElement.querySelector('.options-readfirst-absorbed')).toBeTruthy()
    );
    // It is still identifiable as its own field, not a property of the editor.
    expect(canvasElement.querySelector('.options-readfirst-absorbed')?.textContent ?? '').toContain(
      'Language'
    );
    // One language of two: radios, each drawn by its logo, Qore the one chosen
    const choices = Array.from(
      canvasElement.querySelectorAll<HTMLElement>('.options-readfirst-absorbed .reqore-checkbox')
    );
    expect(choices.map((choice) => choice.textContent?.trim())).toEqual(['Qore', 'Python']);
    for (const choice of choices) {
      expect(choice.querySelector('input')?.getAttribute('type')).toBe('radio');
      expect(choice.querySelector('img')?.getAttribute('src')).toBeTruthy();
    }
    expect(choices[0].querySelector('input')?.checked).toBe(true);
    expectPictureChoiceLayout(
      canvasElement.querySelector('.options-readfirst-absorbed') as HTMLElement,
      'Qore'
    );
    // and the code is a line per line, in the host's editor
    expect(
      canvasElement.querySelectorAll('[data-field="source"] .code-editor-standin-code').length
    ).toBeGreaterThan(0);
  },
};

/** A source of 701 lines, as long as a real service's. */
const LONG_SOURCE = Array.from(
  { length: 701 },
  (_, index) => `    # step ${index + 1}: hand the order on to the next stage of fulfillment`
).join('\n');

export const ALongCodeValueSaysItsSizeInWords: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A code field holding 701 lines of source: its row says how much is there as "N characters · 701 lines", the counts written as the reader\'s locale writes them (a thousand grouped, "46,858" in English) and the words in the host\'s labels (`charCount`, `lineCount`), not "46858 chars 701 lines".',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    componentOverrides: { 'code-editor': CodeEditorStandinNoSyntax },
    value: { source: { type: 'string', value: LONG_SOURCE } },
    options: {
      source: { type: 'string', ui_type: 'code-editor', display_name: 'Source Code' },
    },
  },
  play: async ({ canvasElement }) => {
    const size = await waitFor(() => {
      const element = canvasElement.querySelector('.options-readfirst-label-code-size');
      expect(element, 'the row says the size').toBeTruthy();
      return element!;
    });
    const count = (value: number) => new Intl.NumberFormat().format(value);
    expect(size.textContent).toBe(`${count(LONG_SOURCE.length)} characters · ${count(701)} lines`);
    // a thousand is grouped as the locale groups it, never run together
    expect(size.textContent).not.toContain(String(LONG_SOURCE.length));
  },
};

export const AHashsKeysAreQuietLabels: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A hash value with no description of its fields, previewed in its row in the calm look: its keys ("Selected option", "attempts") are quiet gray labels, not blue chips, since blue is a filter that is on and a key is a name. With Reqore 0.79 (`plain`) the values are their text, unboxed, too.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: {
      retryPolicy: {
        type: 'hash',
        value: { 'Selected option': 'Retry', attempts: 3 },
      },
    },
    options: {
      retryPolicy: { type: 'hash', display_name: 'Retry policy' },
    },
  },
  play: async ({ canvasElement }) => {
    const key = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>('.reqore-data-view-key');
      expect(element, "the hash's keys are drawn").toBeTruthy();
      return element!;
    });
    const [r, g, b] = (getComputedStyle(key).borderTopColor.match(/[\d.]+/g) ?? [])
      .slice(0, 3)
      .map(Number);
    // a gray: no channel leads, as the blue of a filter's does
    expect(Math.max(r, g, b) - Math.min(r, g, b), 'a key is a quiet gray label, not blue').toBeLessThan(30);
  },
};

/** A test case form: the subject is optional, folded away under Optional, and an example asks for it. */
const SUBJECT_OPTIONS = {
  name: { type: 'string', display_name: 'Name', required: true },
  subject: {
    type: 'string',
    display_name: 'Subject',
    short_desc: 'What the test case exercises',
  },
  retries: { type: 'int', display_name: 'Retries' },
} as never;

const FormWithSetTheSubject = ({
  options = SUBJECT_OPTIONS,
  initialValue = { name: { type: 'string', value: 'Order sync' } },
}: {
  options?: never;
  initialValue?: Record<string, unknown>;
}) => {
  const [request, setRequest] = useState<{ name: string; seq: number }>();
  const [value, setValue] = useState<any>(initialValue);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 520 }}>
      <ReqoreButton
        className='set-the-subject'
        fixed
        onClick={() => setRequest({ name: 'subject', seq: (request?.seq ?? 0) + 1 })}
      >
        Set the subject
      </ReqoreButton>
      <FormEngine
        compact
        name='test-case'
        options={options}
        value={value}
        onChange={setValue}
        focusFieldRequest={request}
      />
    </div>
  );
};

export const AHostOpensANamedField: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A form whose Subject is optional and folded away in the closed Optional box, and a host button, "Set the subject", that asks the form for it (`focusFieldRequest`). The request opens the Optional box, opens the Subject row and puts the caret in it, as a click on it would, though the button held the caret.',
      },
    },
  },
  render: () => <FormWithSetTheSubject />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-field="name"]')).toBeTruthy());
    // folded away at first: the Optional box is closed
    await expect(
      canvasElement.querySelector('[data-field="subject"].readfirst-row-editing, [data-field="subject"].options-readfirst-card'),
      'the subject is not open'
    ).toBeNull();

    await userEvent.click(canvasElement.querySelector('.set-the-subject') as HTMLElement);

    const subject = await waitFor(() => {
      const row = canvasElement.querySelector<HTMLElement>(
        '[data-field="subject"].readfirst-row-editing, [data-field="subject"].options-readfirst-card'
      );
      expect(row, 'the subject is open').toBeTruthy();
      return row!;
    });
    await waitFor(() =>
      expect(subject.contains(document.activeElement), 'the caret is in the subject').toBe(true)
    );
  },
};

/** A kind's mark, as a host draws one beside each value: a choice whose values carry one opens as a card. */
const kindMark = (letter: string, hue: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><rect width='64' height='64' rx='14' fill='hsl(${hue},45%,42%)'/><text x='32' y='42' text-anchor='middle' fill='white' font-family='sans-serif' font-size='30'>${letter}</text></svg>`
  )}`;

/** The subject as a choice of what kind of interface the test case exercises: a pick-one with a mark per kind. */
const SUBJECT_KIND_OPTIONS = {
  name: { type: 'string', display_name: 'Name', required: true },
  subject: {
    type: 'string',
    display_name: 'Subject',
    short_desc: 'What kind of interface the test case exercises',
    allowed_values: [
      { display_name: 'Workflow', value: { type: 'string', value: 'workflow' }, image: kindMark('W', 210) },
      { display_name: 'Service', value: { type: 'string', value: 'service' }, image: kindMark('S', 150) },
      { display_name: 'Job', value: { type: 'string', value: 'job' }, image: kindMark('J', 30) },
      { display_name: 'Step', value: { type: 'string', value: 'step' }, image: kindMark('P', 280) },
    ],
  },
  retries: { type: 'int', display_name: 'Retries' },
} as never;

export const AHostOpensANamedChoice: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The same request ("Set the subject", `focusFieldRequest`) for a Subject that is a choice of four kinds, each with its mark, so it opens as a card with no text box: a picker of the kinds, holding Service. A card hands the caret only to where text goes, so that nobody presses a button they never asked for; a field the host asked for by name takes it anyway, on its picker, never on the card\'s help, Clear or Done. It used to open with the caret on the page.',
      },
    },
  },
  render: () => (
    <FormWithSetTheSubject
      options={SUBJECT_KIND_OPTIONS}
      initialValue={{
        name: { type: 'string', value: 'Order sync' },
        subject: { type: 'string', value: 'service' },
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-field="subject"]')).toBeTruthy());
    await expect(
      canvasElement.querySelector('[data-field="subject"].options-readfirst-card'),
      'the subject is not open'
    ).toBeNull();

    await userEvent.click(canvasElement.querySelector('.set-the-subject') as HTMLElement);

    const card = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(
        '[data-field="subject"].options-readfirst-card'
      );
      expect(element, 'the subject opens as a card').toBeTruthy();
      return element!;
    });
    await waitFor(() =>
      expect(card.contains(document.activeElement), 'the caret is in the subject, not on the page').toBe(
        true
      )
    );
    // on the field's own picker, which says what it holds, not on the card's help, Clear or Done
    const caret = document.activeElement as HTMLElement;
    await expect(caret.getAttribute('aria-haspopup'), "the caret is on the subject's picker").toBe('listbox');
    await expect(caret.textContent).toContain('Service');
  },
};

/** Three kinds: few enough that the engine draws them as a set of choices rather than a picker. */
const SUBJECT_THREE_KINDS_OPTIONS = {
  ...(SUBJECT_KIND_OPTIONS as Record<string, any>),
  subject: {
    ...(SUBJECT_KIND_OPTIONS as Record<string, any>).subject,
    allowed_values: (SUBJECT_KIND_OPTIONS as Record<string, any>).subject.allowed_values.slice(0, 3),
  },
} as never;

export const AHostOpensANamedChoiceOfThree: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The same request for a Subject that is a choice of three kinds, which the card draws as a set of choices, holding Service: the caret lands on the checked choice, Service, not on the first one or the card\'s help, Clear or Done.',
      },
    },
  },
  render: () => (
    <FormWithSetTheSubject
      options={SUBJECT_THREE_KINDS_OPTIONS}
      initialValue={{
        name: { type: 'string', value: 'Order sync' },
        subject: { type: 'string', value: 'service' },
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-field="subject"]')).toBeTruthy());
    await userEvent.click(canvasElement.querySelector('.set-the-subject') as HTMLElement);

    const card = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(
        '[data-field="subject"].options-readfirst-card'
      );
      expect(element, 'the subject opens as a card').toBeTruthy();
      return element!;
    });
    await waitFor(() =>
      expect(card.contains(document.activeElement), 'the caret is in the subject, not on the page').toBe(
        true
      )
    );
    const caret = document.activeElement as HTMLInputElement;
    const choices = Array.from(
      card.querySelectorAll<HTMLElement>('input[type="radio"], input[type="checkbox"], [role="radio"]')
    );
    await expect(choices.length, 'the kinds are a set of choices').toBe(3);
    await expect(choices.indexOf(caret), 'the caret is on Service, the checked choice').toBe(1);
  },
};

/** The first page of a two-page editor: its fields, all set, and the host's Next to the second page. */
const FIRST_PAGE_OPTIONS = {
  name: { type: 'string', display_name: 'Name', required: true },
  version: { type: 'string', display_name: 'Version', required: true },
  desc: { type: 'long-string', display_name: 'Description', required: true },
  author: { type: 'string', display_name: 'Author', required: true },
} as never;

const FIRST_PAGE_VALUE = {
  name: { type: 'string', value: 'Order sync' },
  version: { type: 'string', value: '1.0' },
  desc: { type: 'string', value: 'Moves new orders from the shop to the warehouse.' },
  author: { type: 'string', value: 'Operations' },
};

const FirstPageOfTwo = () => {
  const [value, setValue] = useState<any>(FIRST_PAGE_VALUE);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 520 }}>
      <FormEngine
        compact
        name='first-page'
        options={FIRST_PAGE_OPTIONS}
        value={value}
        onChange={setValue}
        readinessLabels={{ complete: 'This page is set' }}
      />
      <ReqoreButton className='next-page' fixed icon='ArrowRightLine' intent='info'>
        Next: add its steps
      </ReqoreButton>
    </div>
  );
};

export const AFirstPageSaysItIsSet: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The first page of an editor with two pages, every field set, and the host\'s "Next: add its steps" under it. The page is set, not the editor finished, so the host gives the form its own word for its complete state (`readinessLabels={{ complete: "This page is set" }}`): the readiness line says "This page is set" where it said "Everything required is set", and a reader no longer takes the editor for done. A form given no words of its own says "Everything required is set" as before.',
      },
    },
  },
  render: () => <FirstPageOfTwo />,
  play: async ({ canvasElement }) => {
    const status = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>('.options-readfirst-status');
      expect(element, 'the readiness line is drawn').toBeTruthy();
      return element!;
    });
    await waitFor(() => expect(status.textContent).toBe('This page is set'));
    await expect(
      canvasElement.querySelector('.options-readfirst-completion')!.textContent,
      'the line says the page is set, not that everything required is'
    ).toBe('This page is set');
  },
};

export const AnAbsorbedDefaultIsChangedInTheRowThatHoldsIt: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A form opens its required editors automatically. A code field absorbs the required Language, which holds its default: Language has no row of its own, so the Source Code row says it (Qore, with its logo), as it says any language the code is in. Opening the Source Code row shows the language control in it.',
      },
    },
  },
  args: {
    compact: true,
    expandRequiredFields: true,
    appearance: 'calm',
    minColumnWidth: '360px',
    componentOverrides: { 'code-editor': CodeEditorStandinNoSyntax },
    value: {
      language: { type: 'string', value: 'qore' },
      source: { type: 'string', value: 'class Example {}\n' },
    },
    options: {
      language: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Language',
        required: true,
        default_value: 'qore',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
        ],
      },
      source: {
        type: 'string',
        ui_type: 'code-editor',
        display_name: 'Source Code',
        inherit_props: { language: 'language' },
        absorb_fields: ['language'],
      },
    },
  },
  play: async ({ canvasElement }) => {
    // the Source Code row says the language it holds, its default
    const row = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>('[data-field="source"]');
      expect(
        element?.querySelector('.options-readfirst-absorbed-tag')?.textContent,
        'the code field\'s row says the language'
      ).toContain('Qore');
      return element!;
    });
    await expect(canvasElement.querySelector('[data-field-default]'), 'no line under the form').toBeNull();

    fireEvent.click(row);

    // opening it shows the language control in it
    await waitFor(() =>
      expect(
        canvasElement.querySelector(
          '[data-field="source"].readfirst-row-editing, [data-field="source"].options-readfirst-card'
        ),
        'the Source Code row is open'
      ).toBeTruthy()
    );
    await waitFor(() =>
      expect(
        canvasElement.querySelector('.options-readfirst-absorbed')?.textContent ?? '',
        'the language control is in it'
      ).toContain('Language')
    );
  },
};

export const CompactRowCancelEditAffordance: Story = {
  ...CompactRowCancelEdit,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact row open for editing with a changed value, stopping while it is open — Cancel edit (×) sits beside the More menu and the Done check, so both ways out of the field are on screen together.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    // once the form has drawn the row: in Storybook's UI the play starts before the rows are drawn
    const row = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('[data-field="cookie_name"]');
      expect(found).toBeTruthy();
      return found!;
    });
    fireEvent.click(row);
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy());

    const input = canvasElement.querySelector<HTMLInputElement>(
      '[data-field="cookie_name"] input, [data-field="cookie_name"] textarea'
    );
    fireEvent.change(input!, { target: { value: 'changed-cookie' } });

    await waitFor(
      () => expect(canvasElement.querySelector('.options-readfirst-cancel')).toBeTruthy(),
      { timeout: 5000 }
    );
    // Both ways out are on screen together, which is the point of the story.
    expect(canvasElement.querySelector('.options-readfirst-done')).toBeTruthy();
  },
};

export const CompactRowCodeEditorPreview: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact-mode code-editor row over a multi-line Qore source value — the value cell replaces the truncated string with a size note under the field name (a count, so in the row’s own type) and a collapsible monospace preview mounts under the row. The stand-in prints no "syntax:" line: this row carries a Language control directly above the editor, so it would be the same fact stated twice.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    componentOverrides: { 'code-editor': CodeEditorStandinNoSyntax },
    value: {
      language: { type: 'string', value: 'qore' },
      source: {
        type: 'string',
        value:
          '%new-style\n%require-types\n%strict-args\n' +
          '%enable-all-warnings\n\n' +
          'class ExampleJob inherits QorusJob {\n' +
          '    run() {\n' +
          '        logInfo("running");\n' +
          '    }\n' +
          '}\n',
      },
    },
    options: {
      language: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Language',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
          { display_name: 'Java', value: { type: 'string', value: 'java' }, image: javaLogo },
        ],
      },
      source: {
        type: 'string',
        ui_type: 'code-editor',
        display_name: 'Source Code',
        inherit_props: { language: 'language' },
      },
    },
  },
  play: async ({ canvasElement }) => {
    // (a) The monospace preview mounted under the row — contains a substring
    //     only the source has, proving `showCodePreview` kicked in and the
    //     `StyledCodePreview` block is in the DOM.
    await waitFor(
      () => {
        const preview = canvasElement.querySelector('.options-readfirst-code');
        expect(preview).toBeTruthy();
        expect(preview?.textContent).toContain('class ExampleJob inherits QorusJob');
      },
      { timeout: 5000 }
    );
    // (b) The value cell replaced its truncated raw string with a summary tag —
    //     query the tag directly (its label + labelKey render on separate spans,
    //     so text-matching across them is fragile). Look for the CodeLine icon
    //     that only this tag mounts alongside the source-code row.
    const sourceRow = canvasElement.querySelector('[data-field="source"]');
    expect(sourceRow).toBeTruthy();
    expect(sourceRow?.textContent ?? '').toMatch(/\d+\s*lines?/);
  },
};

export const CompactRowCodeEditorMessage: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactRowCodeEditorLateMessage`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A schema `messages` entry on a code-editor field. Every other field surfaces its messages on the collapsed row; a code field draws a preview in the same cell, and the message has to survive beside it — a diagnostic the reader only finds by opening the field is not reported. Qorus puts source-validation results here, so an invalid service is called out on the row rather than at save time.',
      },
    },
  },
  args: {
    ...CompactRowCodeEditorPreview.args,
    options: {
      ...(CompactRowCodeEditorPreview.args as any).options,
      source: {
        ...(CompactRowCodeEditorPreview.args as any).options.source,
        // The field ABSORBS its language sibling, which is how Qorus ships it:
        // the language control renders inside the Source Code container. That
        // is the shape the message has to survive.
        absorb_fields: ['language'],
        // Qorus groups its fields (INFO / SCALING), so the row renders inside a
        // group rather than in a flat list.
        group: 'info',
        // what Qore says of this source (`qore --diag-format=json`): line 8 has no `;`, so line 9's `}` is
        // unexpected
        messages: [
          {
            intent: 'danger',
            title: 'Line 9',
            content: "syntax error, unexpected '}'",
          },
        ],
      },
    },
    value: {
      ...(CompactRowCodeEditorPreview.args as any).value,
      source: {
        type: 'string',
        value:
          '%new-style\n%require-types\n%strict-args\n' +
          '%enable-all-warnings\n\n' +
          'class ExampleJob inherits QorusJob {\n' +
          '    run() {\n' +
          '        logInfo("running")\n' +
          '    }\n' +
          '}\n',
      },
    },
  },
  play: async ({ canvasElement }) => {
    // The message renders on the collapsed row, beside the code preview rather
    // than instead of it.
    await waitFor(
      () => {
        const row = canvasElement.querySelector('[data-field="source"]');
        expect(row?.textContent ?? '').toContain('Line 9');
        expect(row?.textContent ?? '').toContain("syntax error, unexpected '}'");
      },
      { timeout: 5000 }
    );

    const row = canvasElement.querySelector('[data-field="source"]');
    // ... and the preview it sits beside is still there.
    expect(row?.textContent ?? '').toContain('class ExampleJob inherits QorusJob');
  },
};

/**
 * Adds a schema message to a field a moment AFTER the form has mounted, the way
 * a host that validates asynchronously does.
 */
const LateMessageHarness = (args: any) => {
  const [options, setOptions] = useState(args.options);

  useEffect(() => {
    const timer = setTimeout(
      () =>
        setOptions((current: any) => ({
          ...current,
          source: {
            ...current.source,
            messages: [
              { intent: 'danger', title: 'Line 9', content: "syntax error, unexpected '}'" },
            ],
          },
        })),
      100
    );
    return () => clearTimeout(timer);
  }, []);

  return <FormEngine {...args} options={options} />;
};

export const CompactRowCodeEditorLateMessage: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The same message, but added to the schema after the form has mounted — which is how a host that validates asynchronously delivers one. A message that only renders when it was present at mount is no use to a validator: the answer always arrives later than the field did.',
      },
    },
  },
  // the source the message is about: line 8 has no `;`
  args: {
    ...CompactRowCodeEditorPreview.args,
    value: (CompactRowCodeEditorMessage.args as any).value,
  },
  render: (args) => <LateMessageHarness {...args} />,
  play: async ({ canvasElement }) => {
    await waitFor(
      () => {
        const row = canvasElement.querySelector('[data-field="source"]');
        expect(row?.textContent ?? '').toContain('Line 9');
      },
      { timeout: 10000 }
    );
  },
};

export const CompactRowMessageWhileEditing: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The same message, with the row OPEN. A schema message is guidance about the value, so the moment it matters most is while the value is being edited — and a validation diagnostic is useless anywhere else: it names a line the author can only fix with the editor in front of them. Qorus opens the Source Code row on arrival, so a message that only survives on the collapsed row was never seen at all.',
      },
    },
  },
  args: { ...CompactRowCodeEditorMessage.args },
  play: async ({ canvasElement }) => {
    // Open the row, the way an author does before fixing what the message says.
    await waitFor(() => {
      expect(canvasElement.querySelector('[data-field="source"]')).toBeTruthy();
    });
    await fireEvent.click(canvasElement.querySelector('[data-field="source"]') as HTMLElement);

    await waitFor(() => {
      expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy();
    });

    const editingRow = canvasElement.querySelector('.readfirst-row-editing') as HTMLElement;
    expect(editingRow?.textContent ?? '').toContain('Line 9');
    expect(editingRow?.textContent ?? '').toContain("syntax error, unexpected '}'");
  },
};

export const CompactRowMarkdownPreview: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders compact-mode markdown rows over a service description, with a host markdown renderer supplied — the multi-line row prints NO value line and mounts the rendered document under the row instead, since a stripped-prose copy above it would be the same text rendered twice. Its line count moves under the field name in the label column, in a small note in the description’s type (a count is not code), because the count describes the field rather than the value. The one-line row keeps its single rendered line, gets no preview and no count.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    // The row inset draws through the HOST's renderer and has no built-in
    // fallback: a form that picks its own markdown dialect renders the same
    // description differently from the page it belongs to, which is the whole
    // problem this seam exists to avoid. `defaultMarkdownRenderer` is reqraft's
    // own view, supplied here the way a host supplies its own.
    markdownRenderer: defaultMarkdownRenderer,
    value: {
      desc: {
        type: 'string',
        value:
          '## Order intake\n\n' +
          'Receives orders from the **partner** portal and hands each one to the\n' +
          '`order-processing` workflow.\n\n' +
          '- Rejects an order with no `customer_id`\n' +
          '- Retries a transient portal failure three times\n\n' +
          'See [the runbook](https://example.com/runbook) for the escalation path.\n',
      },
      summary: { type: 'string', value: 'Handles **partner** order intake.' },
    },
    // Cast for the same reason `cron` / `dpql` / `schema-definition` need one:
    // a renderer-only `ui_type` names an EDITOR, and ts-toolkit's `TQorusType`
    // enumerates STORAGE types, so it has no member for one. The stored type
    // stays `string`, which is what the union does describe.
    options: {
      desc: { type: 'string', ui_type: 'markdown', display_name: 'Description' },
      summary: { type: 'string', ui_type: 'markdown', display_name: 'Summary' },
    } as never,
  },
  play: async ({ canvasElement }) => {
    // (a) The rendered document mounted under the multi-line row — a heading
    //     ELEMENT, not a printed "## ", is what proves it rendered.
    await waitFor(
      () => {
        const preview = canvasElement.querySelector('.options-readfirst-markdown');
        expect(preview).toBeTruthy();
        expect(preview?.querySelector('h2')?.textContent).toBe('Order intake');
        expect(preview?.querySelector('strong')?.textContent).toBe('partner');
      },
      { timeout: 5000 }
    );

    // (b) The value column holds the VALUE and nothing else. With a renderer
    //     present the document is drawn in full below, so the stripped-prose copy
    //     that used to sit above it is gone — two renderings of one value, stacked,
    //     was the confusion this removes (a Qlip review).
    const descRow = canvasElement.querySelector('[data-field="desc"]');
    expect(descRow?.querySelector('.options-readfirst-valuetext')).toBeNull();

    // (c) The line count describes the FIELD, so it sits under the field's name
    //     in the label column — not in front of its content.
    const lineNote = descRow?.querySelector('.options-readfirst-label-lines');
    expect(lineNote?.textContent ?? '').toMatch(/^\d+ lines$/);
    // a count is not code: the calm form draws it in the row's own type, at the description's size
    expect(getComputedStyle(lineNote as Element).fontFamily).not.toMatch(/mono/i);

    // (d) A one-liner is already fully rendered as the row's own text, so it
    //     gets no second copy below it — and no line count, because there is
    //     nothing more to count.
    const summaryRow = canvasElement.querySelector('[data-field="summary"]');
    expect(summaryRow?.querySelector('.options-readfirst-markdown')).toBeNull();
    expect(summaryRow?.querySelector('.options-readfirst-label-lines')).toBeNull();
    expect(summaryRow?.querySelector('.options-readfirst-valuetext')?.textContent).toBe(
      'Handles partner order intake.'
    );
  },
};

// Scope forwarding: this story exercises the nested
// case of the OptionInheritsRenderPropFromSibling contract. The parent
// form declares `methods: { ui_type: 'list', element_type: 'hash',
// arg_schema: {...}, inherit_props: { language: 'language' } }`. FormEngine
// resolves the parent's inherit_props against the top-level `language`
// field, threads the resolved bag through the ArrayAuto row wrapper into
// each row's arg_schema sub-form as `inheritedFromParent`. The row's
// `body` sub-field ALSO declares `inherit_props: { language: 'language' }`;
// its `availableOptions` has no `language` (rows only carry name /
// description / body), so the resolver falls back to
// `inheritedFromParent.language` and threads it as the CodeEditor's
// `language` prop. Flipping the top-level lang picker live-updates every
// row's editor without any custom per-field wiring.
export const NestedOptionInheritsRenderPropFromAncestor: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders FormEngine with a list-of-hash methods option whose row sub-schema declares inherit_props: { language: 'language' } — the parent-level forwarding threads the top-level language down to every row's code-editor body sub-field.",
      },
    },
  },
  args: {
    componentOverrides: { 'code-editor': CodeEditorStandin },
    value: {
      language: { type: 'string', value: 'qore' },
      methods: {
        type: 'list',
        value: [
          { type: 'hash', value: { name: 'init', body: 'sub init() { }' } },
          { type: 'hash', value: { name: 'run', body: 'sub run() { print("hi"); }' } },
        ],
      },
    },
    options: {
      language: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Language',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
          { display_name: 'Java', value: { type: 'string', value: 'java' }, image: javaLogo },
        ],
      },
      methods: {
        type: 'list',
        ui_type: 'list',
        element_type: 'hash',
        display_name: 'Methods',
        // Parent-level declaration: forward top-level `language` down into
        // each row's arg_schema sub-form so per-method `body` sub-fields
        // can pick it up as `language` prop without knowing about the
        // ancestor scope.
        inherit_props: { language: 'language' },
        arg_schema: {
          name: {
            type: 'string',
            ui_type: 'string',
            display_name: 'Method Name',
          },
          body: {
            type: 'string',
            ui_type: 'code-editor',
            display_name: 'Method Body',
            // Row-level declaration: the resolver walks
            //   1. local availableOptions (row only has name + body — no
            //      language here),
            //   2. `inheritedFromParent` (populated by the parent-level
            //      `methods.inherit_props` above — has language).
            inherit_props: { language: 'language' },
          },
        },
      },
    } as unknown as IOptionsSchema,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Two rows -> two code-editor stand-ins -> each shows "syntax: qore"
    // at initial render, sourced from the top-level `language` field via
    // parent -> row scope forwarding.
    await waitFor(
      () => {
        const tags = canvas.getAllByTestId('code-editor-language');
        expect(tags).toHaveLength(2);
        tags.forEach((tag) => expect(tag).toHaveTextContent('syntax: qore'));
      },
      { timeout: 5000 }
    );
  },
};

// Scope forwarding + compact variant: same schema as
// `NestedOptionInheritsRenderPropFromAncestor` but with `compact: true`.
// Compact and classic share the `renderOption` callback (FormEngine.tsx:1590)
// which is where the `inheritedFromParent` bag is threaded onto TemplateField,
// so the forwarding mechanism is identical in both modes. This story locks
// that in — a compact rendering of a parent form with a nested arg_schema
// list-of-hash whose sub-fields still resolve `language` from the top-level
// picker through the same two-hop chain.
export const NestedOptionInheritsRenderPropFromAncestorCompact: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the NestedOptionInheritsRenderPropFromAncestor schema with compact=true — the compact renderer previews the list-of-hash rows through their arg_schema, naming each method, rather than printing [object Object].',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    componentOverrides: { 'code-editor': CodeEditorStandin },
    value: {
      language: { type: 'string', value: 'qore' },
      methods: {
        type: 'list',
        value: [
          { type: 'hash', value: { name: 'init', body: 'sub init() { }' } },
          { type: 'hash', value: { name: 'run', body: 'sub run() { print("hi"); }' } },
        ],
      },
    },
    options: {
      language: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Language',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
          { display_name: 'Java', value: { type: 'string', value: 'java' }, image: javaLogo },
        ],
      },
      methods: {
        type: 'list',
        ui_type: 'list',
        element_type: 'hash',
        display_name: 'Methods',
        inherit_props: { language: 'language' },
        arg_schema: {
          name: {
            type: 'string',
            ui_type: 'string',
            display_name: 'Method Name',
          },
          body: {
            type: 'string',
            ui_type: 'code-editor',
            display_name: 'Method Body',
            inherit_props: { language: 'language' },
          },
        },
      },
    } as unknown as IOptionsSchema,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Compact renders each option collapsed into a read-first row. The
    // methods row needs a click to expand, then the nested list rows each
    // need a click to expand and reveal the body sub-field's editor with
    // the inherited language. Rather than driving that whole editing
    // flow (which is what the CompactBasic / CompactExpressions stories
    // already exercise), assert on the STRUCTURAL element: the schema
    // arrived intact through `inheritedFromParent` and the row-level
    // options include the body field wired to the code-editor override.
    await waitFor(() => expect(canvas.getAllByText('Methods').length).toBeGreaterThan(0), {
      timeout: 5000,
    });
    // The list-of-hashes value names its items — never a raw "[object Object]"
    // (regression: it used to stringify each hash envelope). The names now come
    // from the schema preview rather than a joined summary line above it, so the
    // assertion moved with them; what must never come back is the stringified
    // envelope.
    await expect(await canvas.findByText('init', undefined, { timeout: 5000 })).toBeInTheDocument();
    await expect(await canvas.findByText('run')).toBeInTheDocument();
    await expect(canvasElement.textContent ?? '').not.toContain('[object Object]');
  },
};

/**
 * Counts how often the inheritance bag it is handed becomes a DIFFERENT object
 * while the value in it never changes — the cost of a prop built inline.
 */
const InheritedScopeProbe = ({ inheritedFromParent }: any) => {
  const renders = useRef(0);
  const identities = useRef(0);
  const lastBag = useRef<unknown>(undefined);
  renders.current += 1;
  if (lastBag.current !== inheritedFromParent) {
    identities.current += 1;
    lastBag.current = inheritedFromParent;
  }
  return (
    <ReqoreTagGroup>
      <ReqoreTag labelKey='renders' label={`${renders.current}`} />
      <ReqoreTag
        labelKey='bag identities'
        label={`${identities.current}`}
        intent={identities.current > 1 ? 'danger' : 'success'}
      />
      <ReqoreTag labelKey='language' label={`${inheritedFromParent?.language ?? 'none'}`} />
    </ReqoreTagGroup>
  );
};

/**
 * Re-renders the form on demand, the way a host does on every keystroke
 * somewhere else on the page.
 */
const InheritedScopeHarness = (args: any) => {
  const [tick, setTick] = useState(0);
  return (
    <>
      <ReqoreButton id='rerender-the-form' onClick={() => setTick((current) => current + 1)}>
        Re-render the form ({tick})
      </ReqoreButton>
      <ReqoreVerticalSpacer height={10} />
      <FormEngine {...args} />
    </>
  );
};

// The bag a field forwards to any sub-form it hosts is a PROP, and it used to be
// built inline — `{ ...inheritedFromParent, ...resolveInheritProps(...) }` — so
// every field got a NEW object on every render of the form, including the
// majority that declare no `inherit_props` at all and were handed
// `{ ...(undefined ?? {}) }`. A memoised field re-renders on an unequal prop, so
// this churn re-rendered every field of every form the engine draws, forever,
// over a value that never changed (it surfaced as `Template field kind Updated
// because: {inheritedFromParent}` repeating in the console). The probe below
// counts the bag's identities: it must stay at 1 however often the form renders.
export const CompactInheritedScopeKeepsItsIdentity: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Re-renders a form whose fields inherit a scope from their parent — the inheritance bag each field is handed stays the same object, so a field that receives it is not re-rendered over a value that never changed.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    name: 'inherited-scope',
    inheritedFromParent: { language: 'qore' },
    value: {
      kind: { type: 'string', value: 'service' },
      body: { type: 'string', value: 'sub my_method() {}' },
    },
    options: {
      kind: {
        type: 'string',
        ui_type: 'scope-probe',
        display_name: 'Kind',
        short_desc: 'Declares no inherit_props — it forwards the bag it was handed',
      },
      body: {
        type: 'string',
        ui_type: 'scope-probe',
        display_name: 'Body',
        short_desc: 'Declares inherit_props — its bag is a merge, made once',
        inherit_props: { subjectKind: 'kind' },
      },
    } as unknown as IOptionsSchema,
    componentOverrides: { 'scope-probe': InheritedScopeProbe },
    initialExpandedOptions: ['kind', 'body'],
  },
  render: (args) => <InheritedScopeHarness {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getAllByText('renders').length).toBe(2), { timeout: 10000 });

    const identityCounts = () =>
      Array.from(canvasElement.querySelectorAll('.reqore-tag'))
        .filter((tag) => (tag.textContent ?? '').startsWith('bag identities'))
        .map((tag) => (tag.textContent ?? '').replace('bag identities', ''));

    const before = identityCounts();
    expect(before).toEqual(['1', '1']);

    // Render the form again, three times over, with nothing about the fields
    // changed.
    await _testsClickButton({ selector: '#rerender-the-form' });
    await _testsClickButton({ selector: '#rerender-the-form' });
    await _testsClickButton({ selector: '#rerender-the-form' });
    await _testsWaitForText('Re-render the form (3)');

    // Every field was handed the SAME bag each time.
    expect(identityCounts()).toEqual(['1', '1']);
  },
};

// The companion above deliberately stops at the collapsed summary, which is
// exactly where this bug hid: nothing expanded a list-of-hash row inside a
// compact form. `compact` is destructured out of AutoFormField's `...rest`, so
// while the `hash` case forwarded it explicitly to the nested FormEngine, the
// `list` case handed `<ArrayAuto {...rest}>` no `compact` at all — every row's
// arg_schema sub-form fell back to the CLASSIC engine (stacked labels + an
// option filter) while every sibling field beside it rendered as a compact
// read-first row. This story expands the row and asserts the sub-form is
// compact, which is only observable once the rows are open.
export const CompactNestedListRowsStayCompact: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Expands a list-of-hash option inside a compact form — each row's arg_schema sub-form renders as compact read-first rows, matching the parent, instead of falling back to the classic stacked-label form.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    value: {
      methods: {
        type: 'list',
        value: [
          { type: 'hash', value: { name: 'init', desc: 'initializes the service' } },
          { type: 'hash', value: { name: 'run', desc: 'does the work' } },
        ],
      },
    },
    options: {
      methods: {
        type: 'list',
        ui_type: 'list',
        element_type: 'hash',
        display_name: 'Methods',
        arg_schema: {
          name: {
            type: 'string',
            ui_type: 'string',
            display_name: 'Method Name',
          },
          desc: {
            type: 'string',
            ui_type: 'string',
            display_name: 'Description',
          },
        },
      },
    } as unknown as IOptionsSchema,
  },
  play: async ({ canvasElement }) => {
    // Collapsed, the row previews its items through their schema — one numbered
    // entry per method, each naming itself.
    // The method name heads its item now, so that is what identifies the row.
    await _testsWaitForText('init');
    await _testsWaitForText('run');

    // Open the Methods row — this mounts ArrayAuto and, with it, one
    // arg_schema sub-form per row. Clicked by the field's NAME: the joined
    // summary that used to sit on this row is gone, replaced by the preview.
    await _testsClickText('Methods');

    await waitFor(
      () => expect(canvasElement.querySelectorAll('.array-auto-item')).toHaveLength(2),
      { timeout: 5000 }
    );

    // `data-field` and `readfirst-row` are mounted by CompactRow and by nothing
    // else, so their presence INSIDE a row is the structural proof that the
    // sub-form inherited compact. Without the fix both counts are 0 and the
    // rows render the classic form instead.
    await waitFor(
      () => {
        const rows = canvasElement.querySelectorAll('.array-auto-item');

        rows.forEach((row) => {
          expect(row.querySelector('[data-field="name"]')).toBeTruthy();
          expect(row.querySelector('[data-field="desc"]')).toBeTruthy();
          expect(row.querySelectorAll('.readfirst-row').length).toBeGreaterThan(0);
        });
      },
      { timeout: 5000 }
    );

    // Each row shows its own values through the compact read-first summary.
    await _testsWaitForText('initializes the service');
    await _testsWaitForText('does the work');
  },
};

// Phone width: the nested rows inherit the parent's responsive behaviour, so a
// row's label/value pair stacks instead of overflowing the 360px container.
// Worth its own story because the classic fallback this fix replaces sized its
// inputs from the container and clipped them here.
export const CompactNestedListRowsStayCompactMobile: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the expanded list-of-hash rows at a ~360px mobile viewport — each row's compact sub-form stacks into a single column rather than overflowing.",
      },
    },
  },
  args: CompactNestedListRowsStayCompact.args,
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div style={{ maxWidth: 360, margin: '0 auto', border: '1px dashed #ffffff22' }}>
        <StoryComponent />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await _testsWaitForText('init');
    await _testsClickText('Methods');

    await waitFor(
      () => expect(canvasElement.querySelectorAll('.array-auto-item')).toHaveLength(2),
      { timeout: 5000 }
    );
    await waitFor(
      () => {
        canvasElement.querySelectorAll('.array-auto-item').forEach((row) => {
          expect(row.querySelector('[data-field="name"]')).toBeTruthy();
        });
      },
      { timeout: 5000 }
    );

    // Nothing spills out of the 360px container.
    const container = canvasElement.querySelector('.array-auto-item') as HTMLElement;
    expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth + 1);
  },
};

/* A list item in the calm look is its fields: the item is already the card, so its
   sub-form draws no readiness line, search or status boxes inside it. What the item
   still needs is said once, by its header; the fields nobody has added wait behind
   one quiet last row. */
export const CompactNestedItemIsItsFields: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Opens a list of methods whose second item has no name. Each item shows its fields directly, as hairline-split rows with no readiness line, search or Set box inside it. The item without a name says "1 to fill in" in its header, and its Method Name row says "Required · add a value". The two optional fields nobody has added wait behind "2 more optional fields" in each item.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    value: {
      methods: {
        type: 'list',
        value: [
          { type: 'hash', value: { name: 'init', desc: 'initializes the service' } },
          { type: 'hash', value: { desc: 'does the work' } },
        ],
      },
    },
    options: {
      methods: {
        type: 'list',
        ui_type: 'list',
        element_type: 'hash',
        display_name: 'Methods',
        arg_schema: {
          name: { type: 'string', ui_type: 'string', display_name: 'Method Name', required: true },
          desc: { type: 'string', ui_type: 'string', display_name: 'Description' },
          timeout: { type: 'int', ui_type: 'int', display_name: 'Timeout' },
          lock: { type: 'string', ui_type: 'string', display_name: 'Lock' },
        },
      },
    } as unknown as IOptionsSchema,
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('init');
    await _testsClickText('Methods');
    await waitFor(
      () => expect(canvasElement.querySelectorAll('.array-auto-item')).toHaveLength(2),
      { timeout: 5000 }
    );
    const items = () => [...canvasElement.querySelectorAll<HTMLElement>('.array-auto-item')];
    await waitFor(() => expect(items()[1].querySelector('[data-field="name"]')).toBeTruthy());

    for (const item of items()) {
      // No readiness line, search or toolbar, and no status box: the rows sit in the item.
      expect(item.querySelector('.options-readfirst-toolbar')).toBeNull();
      expect(item.querySelector('.options-readfirst-group')).toBeNull();
      expect(item.querySelector('.readfirst-nested-list')).toBeTruthy();
      // The fields nobody added wait behind one quiet last row.
      expect(item.querySelector('[data-field="timeout"]')).toBeNull();
      expect(item.querySelector('.options-readfirst-more')?.textContent).toContain(
        '2 more optional fields'
      );
    }

    // The item that lacks its name says so in its header, and only that one does.
    const [first, second] = items();
    await waitFor(() =>
      expect(second.querySelector('.array-auto-item-attention')?.textContent).toBe('1 to fill in')
    );
    expect(first.querySelector('.array-auto-item-attention')).toBeNull();
    expect(second.querySelector('[data-field="name"]')?.textContent).toContain(CALM_REQUIRED_LABEL);
    // In the schema's order, though the description was set and the name was not.
    const order = [...second.querySelectorAll('.readfirst-nested-list [data-field]')].map((row) =>
      row.getAttribute('data-field')
    );
    expect(order.slice(0, 2)).toEqual(['name', 'desc']);

    // Asking for more shows them, in the item, as rows to add.
    fireEvent.click(first.querySelector<HTMLElement>('.options-readfirst-more')!);
    await waitFor(() => expect(first.querySelector('[data-field="timeout"]')).toBeTruthy());
    expect(first.querySelector('[data-field="lock"]')).toBeTruthy();
  },
};

export const DependantsResetWhenParentChanges: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders FormEngine with two dependent options plus two has-dependents parents. Changing the parent's value clears every dependent's value while leaving the unrelated sibling untouched.",
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: {
      optionWithDependents: {
        type: 'string',
        ui_type: 'long-string',
        display_name: 'Option with dependents',
        short_desc: 'Option with dependents',
        has_dependents: true,
        required: true,
      },
      anotherDependent: {
        type: 'string',
        ui_type: 'long-string',
        display_name: 'Another dependent',
        short_desc: 'Another dependent',
        has_dependents: true,
        required: true,
      },
      dependent1: {
        type: 'string',
        ui_type: 'long-string',
        display_name: 'Dependent 1',
        short_desc: 'Dependent 1',
        depends_on: ['optionWithDependents'],
        required: true,
      },
      dependent2: {
        type: 'hash',
        ui_type: 'hash',
        display_name: 'Dependent 2',
        short_desc: 'Dependent 2',
        depends_on: ['optionWithDependents'],
        required: true,
      },
    },
    value: {
      optionWithDependents: { type: 'long-string', value: 'I have a value' },
      anotherDependent: { type: 'long-string', value: 'My value will not change' },
      dependent1: { type: 'long-string', value: 'I have a value too' },
      dependent2: { type: 'hash', value: undefined },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await waitFor(
      () => expect(canvas.getAllByDisplayValue('I have a value')[0]).toBeInTheDocument(),
      { timeout: 10000 }
    );
    await waitFor(
      () =>
        expect(document.querySelectorAll('.reqore-collection-item.system-option').length).toBe(4),
      { timeout: 10000 }
    );

    await fireEvent.change(document.querySelectorAll('.system-option .reqore-textarea')[0], {
      target: { value: 'My value changed' },
    });

    await sleep(500);

    // The engine clears a dependant to `undefined`. This read `''` while an
    // emptied text field reported '' on its own after the reset, which is not
    // the engine's value and marked untouched forms as changed.
    await expect(args.onChange).toHaveBeenLastCalledWith(
      'test',
      expect.objectContaining({
        optionWithDependents: { type: 'long-string', value: 'My value changed' },
        anotherDependent: { type: 'long-string', value: 'My value will not change' },
        dependent1: { type: 'long-string', value: undefined },
        dependent2: { type: 'hash', value: undefined },
      }),
      undefined
    );
  },
};

export const CompactWithholdsFieldsWithUnmetDependencies: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactUnsetFieldShowsItsDefault`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A field whose `depends_on` is not fulfilled is not offered as an addable one. The scheme here is Permissive, so the two cookie-only fields are absent from the Optional box entirely — only the field that depends on nothing is offered. Setting the scheme to Cookie brings them back (and flashes them). Before this, they were listed, and clicking one opened a row that said it was disabled: an affordance leading nowhere.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      type: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Scheme Type',
        short_desc: 'Authentication scheme type',
        required: true,
      },
      cookie_name: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Session Cookie Name',
        short_desc: 'Applies to the Cookie scheme alone',
        depends_on: ['type=cookie'],
      },
      redirect_url: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Redirect URL',
        short_desc: 'Applies to the Cookie scheme alone',
        depends_on: ['type=cookie'],
      },
      note: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Note',
        short_desc: 'Depends on nothing, so it is always offered',
      },
    } as IOptionsSchema,
    value: {
      type: { type: 'string', value: 'permissive' },
    },
  },
  play: async () => {
    await _testsWaitForText('Scheme Type');
    await _expandOptionalBox();

    // The independent field IS offered — without this the two absences below
    // would also be explained by an Optional box that never opened.
    await _testsWaitForText('Note');
    await waitFor(() => expect(document.querySelector('[data-field="note"]')).toBeTruthy(), {
      timeout: 10000,
    });

    await waitFor(
      () => {
        expect(document.querySelector('[data-field="cookie_name"]')).toBeNull();
        expect(document.querySelector('[data-field="redirect_url"]')).toBeNull();
      },
      { timeout: 10000 }
    );
  },
};

/** A check whose kind decides which of the rest apply — the guided check's shape. */
const lockedRequiredCheckOptions = {
  kind: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Kind',
    short_desc: 'What the check compares',
    preselected: true,
    allowed_values: [
      { value: { type: 'string', value: 'equals' }, display_name: 'Equals' },
      { value: { type: 'string', value: 'between' }, display_name: 'Between' },
      { value: { type: 'string', value: 'exists' }, display_name: 'Exists' },
    ],
  },
  expected: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Expected value',
    short_desc: 'Applies once a kind is picked',
    required: true,
    depends_on: ['kind'],
  },
  min: {
    type: 'int',
    ui_type: 'int',
    display_name: 'Minimum',
    short_desc: 'Applies to Between alone',
    required: true,
    depends_on: ['kind=between'],
  },
  max: {
    type: 'int',
    ui_type: 'int',
    display_name: 'Maximum',
    short_desc: 'Applies to Between alone',
    required: true,
    depends_on: ['kind=between'],
  },
} as IOptionsSchema;

export const CompactLockedRequiredNeedsNoAttention: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a check whose Expected value, Minimum and Maximum are required but apply only once a kind is picked. Until then they are not in the form at all (a field that cannot be used yet is left out, not shown waiting): nothing needs attention, and the readiness line says everything required is set.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: lockedRequiredCheckOptions,
    value: {} as IOptions,
  },
  play: async () => {
    await waitFor(() => expect(document.querySelector('[data-field="kind"]')).toBeTruthy(), {
      timeout: 10000,
    });
    // the fields a kind brings are not in the form until one is picked
    for (const field of ['expected', 'min', 'max']) {
      await expect(document.querySelector(`[data-field="${field}"]`)).toBeNull();
    }
    await _testsWaitForTextToNotExist('Needs attention');
    await _testsWaitForTextToNotExist('To fill in');
    // Nothing the author can fill in is missing, so everything required is
    // set — the locked fields do not apply until a kind is picked.
    await _testsWaitForText('Everything required is set');
    await _testsWaitForTextToNotExist('to fill in');
  },
};

export const CompactUnlockedRequiredNeedsAttention: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the same check with the kind set to Between. Every field that kind unlocks is required and empty, so Expected value, Minimum and Maximum are all listed under "Needs attention" and the readiness line counts them as to fill in (never Draft: nothing has been changed).',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: lockedRequiredCheckOptions,
    value: { kind: { type: 'string', value: 'between' } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText(FIRST_BOX);
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-completion')?.textContent).toMatch(
        /^3 to fill in →/
      )
    );
    await _testsWaitForTextToNotExist('Draft');
    const attention = [...document.querySelectorAll('.options-readfirst-group')].find((group) =>
      FIRST_BOX_PREFIX.test(group.textContent || '')
    );
    await expect(attention).toBeTruthy();
    for (const field of ['expected', 'min', 'max']) {
      await waitFor(
        () => expect(attention!.querySelector(`[data-field="${field}"]`)).toBeTruthy(),
        { timeout: 10000 }
      );
    }
  },
};

/**
 * A check whose Expected value is empty, and whose host says why it cannot be read: a reason longer than the room
 * beside the value's dash. (It was a field locked by its dependency; such a field is not in the form now, and a
 * host's reason is the long reason a row still shows beside a dash.)
 */
const checkWithAReasonBesideItsDashOptions = {
  expected: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Expected value',
    preselected: true,
    invalid_reason:
      'The record has no field named "pos", so this check cannot read it: pick a field the record has, or add the field to the record first.',
  },
} as IOptionsSchema;

export const CompactReasonBesideItsDash: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a check whose Expected value is empty, with the reason its host gives for it. The row shows no value, a dash, and beside it the reason with the icon of a fault, upright, as every calm field message is; it wraps in its own space. The reason starts on the dash\'s line rather than below it, where the dash read as a bullet with its text on the next line. The readiness line counts it: "1 need attention".',
      },
    },
  },
  args: {
    // a one-field form whose play is about the triage chrome, which a form of one field leaves out by default
    compactPlainUpTo: 0,
    compact: true,
    options: checkWithAReasonBesideItsDashOptions,
    value: {} as IOptions,
  },
  render: (args) => (
    <div style={{ width: 700 }}>
      <FormEngine {...args} />
    </div>
  ),
  play: async () => {
    const row = await waitFor(
      () => {
        const element = document.querySelector<HTMLElement>(
          '.readfirst-row[data-field="expected"]'
        );
        expect(element?.querySelector('.options-readfirst-reason')).toBeTruthy();
        return element!;
      },
      { timeout: 10000 }
    );
    const dash = row.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
    const reason = row.querySelector<HTMLElement>('.options-readfirst-reason')!;

    await expect(dash.textContent).toBe('—');
    await expect(reason.textContent).toContain('The record has no field named "pos"');
    // a fault is said as every calm field message is: its icon, upright words
    await expect(reason.querySelector('.options-field-message-icon')).toBeTruthy();
    await expect(getComputedStyle(reason).fontStyle).toBe('normal');
    // the reason is longer than its line: it wraps
    await expect(reason.getBoundingClientRect().height).toBeGreaterThan(
      dash.getBoundingClientRect().height * 1.5
    );
    // and it starts on the dash's line, to the right of it
    const dashBox = dash.getBoundingClientRect();
    await expect(reason.getBoundingClientRect().top).toBeLessThan(dashBox.bottom);
    await expect(reason.getBoundingClientRect().left).toBeGreaterThan(dashBox.right);
    // the readiness line says what is incomplete: the field the host says is wrong is counted, though it sits among
    // the optional ones (it said "Incomplete" and nothing else)
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-completion')?.textContent).toContain(
        '1 need attention'
      )
    );
  },
};

export const CompactConditionalMessage: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "A schema `messages` entry carrying `when` / `unless` appears only while the condition holds against the form's current values, using the same grammar as `depends_on`. Here the warning on `permissions` is declared `when: ['allow_anonymous=true']`, so it is absent until the exemption is switched on. A warning about a COMBINATION cannot be static: an always-on warning sitting over a valid configuration is one people learn to scroll past, so it is not there when it finally means something. The filter is applied everywhere the messages are read — including the read-first status — so a hidden message cannot color a row or inflate the attention count.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      permissions: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Require All Of These Permissions',
        short_desc: 'Every listed permission must be held',
        messages: [
          {
            intent: 'warning',
            title: 'Anonymous callers skip these',
            content:
              'The exemption below lets a caller with no credentials through without checking any of these requirements. Callers that DO present credentials are still checked.',
            when: ['allow_anonymous=true'],
          },
        ],
      },
      allow_anonymous: {
        type: 'bool',
        ui_type: 'bool',
        display_name: 'Exempt Anonymous Callers',
        short_desc: 'Anonymous callers bypass the requirements above',
      },
    } as IOptionsSchema,
    value: {
      permissions: { type: 'string', value: 'READ-ORDER' },
      allow_anonymous: { type: 'bool', value: true },
    },
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('Require All Of These Permissions');
    // The condition holds in this story's args, so the warning is present.
    await waitFor(
      () => expect(canvasElement.textContent).toContain('Anonymous callers skip these'),
      { timeout: 10000 }
    );
  },
};

export const ValueIsFixedWhenDefaultValueDoesNotMatchAndReadOnlyIsTrue: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine with a read-only option whose stored value differs from its default_value — the value is auto-corrected to the default at mount and the wrong value never renders.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: {
      wrongDefaultValue: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Option with different default_value',
        short_desc: 'This option will be fixed',
        required: true,
        default_value: { type: 'string', value: 'I am the only correct default value' },
        readonly: true,
      },
      correctDefaultValue: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Option with same default_value',
        short_desc: 'This option will stay the same',
        default_value: { type: 'string', value: 'I am the only correct default value' },
        readonly: true,
        required: true,
      },
    },
    value: {
      wrongDefaultValue: { type: 'string', value: 'I am the wrong value :(' },
      correctDefaultValue: { type: 'string', value: 'I am the only correct default value' },
    },
  },
  play: async ({ args }) => {
    await _testsWaitForTextToNotExist('I am the wrong value :(');

    await sleep(500);
    await expect(args.onChange).toHaveBeenLastCalledWith(
      'test',
      expect.objectContaining({
        wrongDefaultValue: { type: 'string', value: 'I am the only correct default value' },
        correctDefaultValue: { type: 'string', value: 'I am the only correct default value' },
      }),
      undefined
    );
  },
};

export const ReadonlyRowSaysWhyOnItsLine: Story = {
  parameters: {
    docs: {
      description: {
        story: `Renders FormEngine with an optional field the form may not change (\`readonly\`) and nothing in it, with the optional fields shown: its short description is its line, under its name, without opening its help, because it is the only thing that says why the row is locked. A readonly field with no short description shows no line.`,
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    compact: true,
    // the optional fields shown, as after the reader opens them
    compactCollapsedGroups: [],
    options: {
      name: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Name',
        short_desc: 'What the key is called',
        required: true,
      },
      endpoints: {
        type: 'list',
        ui_type: 'list',
        display_name: 'Restrict to endpoints',
        short_desc: "You can't read the endpoints, so you can't choose any here.",
        desc: "You can't read the endpoints, so you can't choose any here. Without a restriction the key reaches every endpoint.",
        readonly: true,
      },
      assignedId: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Assigned ID',
        readonly: true,
      },
    },
    value: {
      name: { type: 'string', value: 'Billing widget' },
    },
  },
  play: async () => {
    const labelDesc = (field: string) =>
      document.querySelector(`.readfirst-row[data-field="${field}"] .options-readfirst-label-desc`);
    await waitFor(() =>
      expect(labelDesc('endpoints')).toHaveTextContent(
        "You can't read the endpoints, so you can't choose any here."
      )
    );
    // only the locked row: an editable row's short description waits for the descriptions toggle
    await expect(labelDesc('name')).toBeNull();
    await expect(labelDesc('assignedId')).toBeNull();
  },
};

export const DoesNotCauseInfiniteRerenders: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine with a refetch-triggering parent and a list-of-hash dependent — the schema mounts cleanly and adding a new list item does not cause the form to re-render infinitely.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: {
      data_provider: {
        display_name: 'Record-Based Data Provider',
        desc: 'The record-based data provider to use for the operation',
        required: true,
        on_change: ['refetch'],
        supports_custom_values: true,
        supports_templates: true,
        type: 'string',
        ui_type: 'richtext',
        has_dependents: true,
        sort: 1,
        default_value: { type: 'richtext', value: 'Test' },
      },
      recs: {
        display_name: 'Records to Upsert',
        desc: 'One or more records to upsert of the record type',
        required: true,
        depends_on: ['data_provider'],
        supports_custom_values: true,
        supports_templates: true,
        type: 'list',
        ui_type: 'list',
        element_type: 'hash',
        ui_element_type: 'hash',
        arg_schema: {
          id: {
            type: 'richtext',
            ui_type: 'richtext',
            desc: 'varchar(20) NOT NULL; PK ID field',
            required: true,
            supports_templates: true,
            display_name: 'id',
            short_desc: 'varchar(20) NOT NULL; PK ID field',
          },
          batch_id: {
            type: 'richtext',
            ui_type: 'richtext',
            desc: 'varchar(20) NOT NULL; batch ID field',
            required: true,
            supports_templates: true,
            display_name: 'batch_id',
            short_desc: 'varchar(20) NOT NULL; batch ID field',
          },
        },
        sort: 2,
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Records to Upsert');
    await _testsWaitForText('Record-Based Data Provider');
    await _testsClickButton({ label: 'Add new item for "Records to Upsert"' });
    await _testsWaitForText('batch_id');
    // A non-compact sub-form says what it still needs itself, so its item's header
    // does not say it again (only a calm compact one hands that to the header).
    expect(document.querySelector('.array-auto-item-attention')).toBeNull();
  },
};

export const AllowedValuesOptionWithTemplateValueShowsWarning: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine with an allowed_values option that holds a template value ($local:test) instead of one of the allowed values — the option shows a warning that the template value is outside the allowed set.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    options: {
      option1: {
        display_name: 'Option with allowed values',
        desc: 'The option with allowed values to use for the operation',
        required: true,
        supports_custom_values: false,
        supports_templates: true,
        type: 'string',
        ui_type: 'richtext',
        allowed_values: [
          {
            display_name: 'Allowed value 1',
            short_desc: 'Allowed value 1',
            desc: 'Allowed value 1',
            value: { type: 'string', value: 'allowed-1' },
          },
          {
            display_name: 'Allowed value 2',
            short_desc: 'Allowed value 2',
            desc: 'Allowed value 2',
            value: { type: 'string', value: 'allowed-2' },
          },
        ],
        sort: 1,
      },
    },
    value: {
      option1: { type: 'string', value: '$local:test' },
    },
  },
  play: async () => {
    await _testsWaitForText(
      'Only the listed values are accepted: pick a template that gives one of them'
    );
  },
};

export const OnValidityChange: Story = {
  // chromatic off: async validity-callback timing.
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Basic`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine wired to an onValidityChange callback — the callback fires with per-field validity data as the overall form validity changes.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    options: {
      requiredField: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Required Field',
        required: true,
        preselected: true,
      },
      optionalField: {
        type: 'number',
        ui_type: 'number',
        display_name: 'Optional Field',
        preselected: true,
      },
    },
    value: {},
  },
  render: ({ value, onChange, onValidityChange, ...rest }: IFormEngineProps) => {
    const [val, setValue] = useState(value);
    const [validityData, setValidityData] = useState<IFormValidityData | null>(null);

    return (
      <>
        <FormEngine
          {...rest}
          value={val}
          onChange={(_n, v, m) => {
            setValue(v);
            onChange?.(_n, v, m);
          }}
          onValidityChange={(isValid, data) => {
            setValidityData(data);
            onValidityChange?.(isValid, data);
          }}
        />
        {validityData && (
          <div data-testid='validity-output'>
            <span data-testid='validity-is-valid'>{String(validityData.isValid)}</span>
            <span data-testid='validity-total-fields'>{validityData.fields.length}</span>
            <span data-testid='validity-invalid-count'>{validityData.invalidFields.length}</span>
            {validityData.invalidFields.map((f) => (
              <span key={f.fieldName} data-testid={`invalid-field-${f.fieldName}`}>
                {f.validation.reason}
              </span>
            ))}
          </div>
        )}
      </>
    );
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Wait for the form to render and validity to be reported
    await waitFor(() => expect(canvas.getByTestId('validity-output')).toBeInTheDocument(), {
      timeout: 10000,
    });

    // The form should be invalid initially because requiredField is empty
    await waitFor(() => {
      expect(canvas.getByTestId('validity-is-valid').textContent).toBe('false');
      expect(canvas.getByTestId('validity-invalid-count').textContent).toBe('1');
      expect(canvas.getByTestId('invalid-field-requiredField')).toBeInTheDocument();
    });

    // onValidityChange should have been called with false and detailed data
    await waitFor(() => {
      expect(args.onValidityChange).toHaveBeenCalled();

      const calls = (args.onValidityChange as ReturnType<typeof fn>).mock.calls;
      const [isValid, data] = calls[calls.length - 1];

      expect(isValid).toBe(false);
      expect(data.isValid).toBe(false);
      expect(Array.isArray(data.fields)).toBe(true);
      expect(data.invalidFields.length).toBe(1);

      const invalidField = data.invalidFields[0];
      expect(invalidField.fieldName).toBe('requiredField');
      expect(invalidField.validation.isValid).toBe(false);
      expect(typeof invalidField.validation.reason).toBe('string');
      expect(Array.isArray(invalidField.validation.reasons)).toBe(true);
    });

    // Type a value into the required field to make the form valid. Wait for the
    // editor to mount before firing the change — querying it unguarded was the
    // source of an intermittent "please provide a DOM element" CI flake.
    await _testsChangeStringField({
      selector: '.system-option .reqore-textarea',
      value: 'hello',
    });

    // Now the form should be valid
    await waitFor(() => {
      expect(canvas.getByTestId('validity-is-valid').textContent).toBe('true');
      expect(canvas.getByTestId('validity-invalid-count').textContent).toBe('0');
    });

    // onValidityChange should have been called with true and no invalid fields
    await waitFor(() => {
      const calls = (args.onValidityChange as ReturnType<typeof fn>).mock.calls;
      const [isValid, data] = calls[calls.length - 1];

      expect(isValid).toBe(true);
      expect(data.isValid).toBe(true);
      expect(data.invalidFields).toHaveLength(0);
    });
  },
};

// compact (read-first) mode

// `group` is server-supplied metadata not yet in the typed schema; widen locally.
type TCompactField = IOptionsSchemaArg & { group?: string };

const CompactSchema: Record<string, TCompactField> = {
  name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Name',
    short_desc: 'Unique identifier for this interface',
    required: true,
    preselected: true,
    group: 'info',
  },
  lang: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Language',
    short_desc: 'Implementation language',
    preselected: true,
    group: 'info',
    allowed_values: [
      { value: { type: 'string', value: 'qore' }, display_name: 'Qore' },
      { value: { type: 'string', value: 'python' }, display_name: 'Python' },
      { value: { type: 'string', value: 'java' }, display_name: 'Java' },
    ],
  },
  description: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Description',
    short_desc: 'What this interface does',
    required: true,
    preselected: true,
    group: 'general',
  },
  tags: {
    type: 'list',
    ui_type: 'list',
    display_name: 'Tags',
    preselected: true,
    group: 'general',
  },
  autostart: {
    type: 'number',
    ui_type: 'number',
    display_name: 'Autostart',
    short_desc: 'Number of instances to start',
    preselected: true,
    group: 'scaling',
  },
  remote: {
    type: 'bool',
    ui_type: 'bool',
    display_name: 'Remote',
    short_desc: 'Run on a remote Qorus instance',
    preselected: true,
    group: 'scaling',
  },
};

// `description` is intentionally left empty so the required-but-unset state is
// visible (a "— Required" row and an invalid-field message).
const CompactValue: IOptions = {
  name: { type: 'string', value: 'order-fulfilment' },
  lang: { type: 'string', value: 'python' },
  tags: { type: 'list', value: ['orders', 'batch'] },
  autostart: { type: 'number', value: 1 },
  remote: { type: 'bool', value: true },
};

// Group display metadata (icon / subtitle / order), keyed by the raw `group`.
// The server only sends the bare group key, so the consumer supplies this.
const CompactGroups: Record<string, IFormEngineGroup> = {
  info: { icon: 'IdCardLine', subtitle: 'Identity and core settings', sort: 0 },
  general: { icon: 'FileTextLine', sort: 1 },
  scaling: { icon: 'BroadcastLine', sort: 2 },
};

// Open the compact "Fields" dropdown and click the menu item with the given
// label. The dropdown's popover renders in a portal (outside canvasElement), so
// menu items are queried against the whole document.
const clickFieldsMenuItem = async (text: string) => {
  await _testsClickButton({ selector: '.options-readfirst-fields' });
  let item: Element | undefined;
  await waitFor(
    () => {
      item = Array.from(document.querySelectorAll('.reqore-menu-item')).find((element) =>
        element.textContent?.includes(text)
      );
      expect(item).toBeTruthy();
    },
    { timeout: 10000 }
  );
  await fireEvent.click(item as Element);
};

// The Optional status box now holds every not-yet-added field AND any added-but-
// empty optional field, so it starts COLLAPSED (and ReqorePanel unmounts collapsed
// content). Tests that assert on / interact with optional fields call this to open
// it. The whole panel title bar toggles the collapse.
const _expandOptionalBox = async () => {
  const findBox = () =>
    Array.from(document.querySelectorAll('.options-readfirst-group')).find((panel) =>
      panel.querySelector('.reqore-panel-title')?.textContent?.includes('Optional')
    );
  let box: Element | undefined;
  await waitFor(
    () => {
      box = findBox();
      expect(box).toBeTruthy();
    },
    { timeout: 10000 }
  );
  // No `.reqore-panel-content` ⇒ the box is collapsed (content unmounted) — open it.
  if (box && !box.querySelector('.reqore-panel-content')) {
    await fireEvent.click(box.querySelector('.reqore-panel-title') as HTMLElement);
    await waitFor(() => expect(box!.querySelector('.reqore-panel-content')).toBeTruthy(), {
      timeout: 10000,
    });
  }
};

// CompactSchema plus one optional (non-preselected) field, to exercise the
// "Fields" menu add / select-all / reset actions.
const CompactFieldsMenuSchema: Record<string, TCompactField> = {
  ...CompactSchema,
  notes: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Notes',
    short_desc: 'Free-form notes',
    group: 'general',
  },
};

export const Compact: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine in compact mode over the CompactSchema fixture with groups — options collapse to read-first rows grouped under labeled group headers, with formatted value summaries per row.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async () => {
    // Groups render with their display metadata; rows show formatted values.
    await _testsWaitForText('Identity and core settings');
    expect([...document.querySelectorAll('.options-readfirst-group-label')].map((heading) => heading.textContent))
      .not.toContain('General');
    await _testsWaitForText('order-fulfilment');
    await _testsWaitForText('orders, batch');
    await _testsWaitForText('Yes');
    // The empty required Description says so where its value would be.
    await _testsWaitForText(CALM_REQUIRED_LABEL);
  },
};

// `name` gains a long-form `desc` so the `?` help affordance has something to
// open — the rest of the compact fixture is unchanged.
const CompactHelpSchema: Record<string, TCompactField> = {
  ...CompactSchema,
  name: {
    ...CompactSchema.name,
    desc: 'The unique identifier for this interface. It is used in URLs, logs and cross-references, so it cannot be changed once the interface is deployed.',
  },
};

export const CompactFocusedEditingInline: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the compact form, opens the Name row for inline editing and picks "Edit fullscreen" from its More menu — the Focused editing modal opens over that single scalar field with its long description above the editor.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    ...Compact.args,
    options: CompactHelpSchema,
  },
  play: async () => {
    // Name is a scalar, so it edits INLINE in the row (no expanded card) — the
    // branch whose More menu used to set the focused state with nothing mounted
    // to render the modal. (CompactFocusedEditing covers the card branch.)
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
    await _testsClickButton({ selector: '.options-readfirst-more' });
    let fsItem: Element | undefined;
    await waitFor(
      () => {
        fsItem = Array.from(document.querySelectorAll('.reqore-menu-item')).find((element) =>
          element.textContent?.includes('Edit fullscreen')
        );
        expect(fsItem).toBeTruthy();
      },
      { timeout: 10000 }
    );
    await fireEvent.click(fsItem as Element);
    // The modal mounts, carrying the field's long description with it.
    await waitFor(() => expect(document.querySelector('.reqore-modal')).toBeTruthy(), {
      timeout: 10000,
    });
    await _testsWaitForText(/unique identifier for this interface/i);
  },
};

export const CompactEditingShowsDescription: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the compact form with the descriptions toggle off — a collapsed row hides its short description, and opening the row for editing reveals it on a line of its own under the row, with the `?` help affordance still beside the field name.',
      },
    },
  },
  args: {
    ...Compact.args,
    options: CompactHelpSchema,
  },
  play: async () => {
    // Collapsed: the global descriptions toggle is off, so no short_desc on the
    // read row (the label carries it as a title attribute only).
    await _testsWaitForText('order-fulfilment');
    await _testsWaitForTextToNotExist('Unique identifier for this interface');
    // Open it: the short description appears without the user clicking anything…
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
    await _testsWaitForText('Unique identifier for this interface');
    // …and the `?` (long-form help) stays reachable while editing.
    await waitFor(() =>
      expect(
        document.querySelector('.options-readfirst-inline .options-readfirst-help')
      ).toBeTruthy()
    );
  },
};

/** An open row's (?) and its own controls, measured: one height. */
const expectHelpAsTallAsTheControls = async () => {
  await _testsWaitForText('order-fulfilment');
  // At rest the read row's (?) is already the open editor's size: one control, drawn the same way in both.
  const restingHelp = await waitFor(() => {
    const el = document.querySelector<HTMLElement>(
      '.readfirst-row[data-field="name"] .options-readfirst-help'
    );
    expect(el).toBeTruthy();
    return el as HTMLElement;
  });
  expect(Math.round(restingHelp.getBoundingClientRect().height)).toBe(32);
  await _testsClickText('order-fulfilment');
  await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
  const row = await waitFor(() => {
    const el = document.querySelector<HTMLElement>('.options-readfirst-inline');
    expect(el?.querySelector('.options-readfirst-help')).toBeTruthy();
    expect(el?.querySelector('.options-readfirst-done')).toBeTruthy();
    return el as HTMLElement;
  });
  const height = (selector: string) =>
    Math.round(row.querySelector<HTMLElement>(selector)!.getBoundingClientRect().height);
  // the row's controls: Done, and the clear where the field has one of its own
  const controls = ['.options-readfirst-done', '.options-readfirst-clear', '.options-readfirst-cancel'].filter(
    (selector) => row.querySelector(selector)
  );
  for (const control of controls) {
    expect(height('.options-readfirst-help'), `the (?) beside ${control}`).toBe(height(control));
  }
  expect(height('.options-readfirst-help')).toBe(32);
  // it takes no more of the label column than the 26px button it replaced: more wrapped a name in a narrow column
  const help = row.querySelector<HTMLElement>('.options-readfirst-help')!;
  const { marginLeft, marginRight } = getComputedStyle(help);
  expect(
    Math.round(help.getBoundingClientRect().width + parseFloat(marginLeft) + parseFloat(marginRight))
  ).toBe(26);
};

export const CompactEditingHelpIsTheSizeOfTheControls: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the open row with its (?) is pictured by
    // `CompactEditingShowsDescription`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders the compact form: the read row's (?) is 32px at rest, and once the field is opened it is as tall as the row's Done (32px), where it used to be 26px beside it.",
      },
    },
  },
  args: {
    ...Compact.args,
    options: CompactHelpSchema,
  },
  play: expectHelpAsTallAsTheControls,
};

export const CompactEditingHelpIsTheSizeOfTheControlsOnATouchScreen: Story = {
  ...CompactEditingHelpIsTheSizeOfTheControls,
  parameters: {
    // Interaction-only: on a touch screen the (?) was already `small`; the play is the guard that it stays even.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders the same form where the pointer is a finger and opens the field: the (?) and Done stay one height (32px).",
      },
    },
  },
  decorators: [withCoarsePointer],
};

export const CompactWithPanelProps: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the Compact fixture with `compactPanelProps` — the read-first form's outer ReqorePanel is dressed from the outside with a label, icon, intent and an extra header action. The engine's own toolbar survives: `actions` append after it and `contentStyle` merges over the engine's flex-column layout instead of replacing either.",
      },
    },
  },
  args: {
    ...Compact.args,
    compactPanelProps: {
      label: 'Connection settings',
      icon: 'Settings3Line',
      intent: 'info',
      actions: [{ label: 'Docs', icon: 'BookLine', responsive: false }],
    },
  },
  play: async () => {
    // The outside-supplied panel chrome renders…
    await _testsWaitForText('Connection settings');
    await _testsWaitForText('Docs');
    // …and the engine's own toolbar + rows are untouched by it.
    await _testsWaitForText('order-fulfilment');
  },
};

/**
 * The outside-dressed panel, its toolbar and its rows all fit the width they
 * are given: nothing scrolls sideways, the label, the host's action and the
 * toolbar are on screen, and every row's label and value lie inside the form.
 */
const assertPanelPropsFitNarrowWidth = async (canvasElement: HTMLElement) => {
  await _testsWaitForText('Connection settings');
  await _testsWaitForText('order-fulfilment');
  const form = canvasElement.querySelector<HTMLElement>('.options-readfirst-scroll')!;
  await waitFor(() => expect(form.querySelector('.readfirst-narrow')).toBeTruthy());
  const formRect = form.getBoundingClientRect();
  // No sideways scroll: not the page, not the form.
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    document.documentElement.clientWidth
  );
  expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth + 1);
  const inside = (element: Element | null, what: string) => {
    expect(element, what).toBeTruthy();
    const rect = element!.getBoundingClientRect();
    expect(rect.width, `${what} is drawn`).toBeGreaterThan(0);
    expect(rect.left, `${what} starts inside the form`).toBeGreaterThanOrEqual(formRect.left - 1);
    expect(rect.right, `${what} ends inside the form`).toBeLessThanOrEqual(formRect.right + 1);
  };
  // The panel chrome supplied from outside, and the engine's own toolbar.
  const panelTitle = [...canvasElement.querySelectorAll<HTMLElement>('.reqore-panel-title')].find(
    (title) => (title.textContent || '').includes('Connection settings')
  )!;
  inside(panelTitle, 'the panel header');
  // The label keeps its width: squeezed to nothing was how it went missing.
  inside(panelTitle.querySelector('.reqore-panel-title-label-row'), 'the panel label');
  expect(
    panelTitle.querySelector('.reqore-panel-title-label-row')!.getBoundingClientRect().width
  ).toBeGreaterThan(100);
  inside(
    [...panelTitle.querySelectorAll('.reqore-button')].find((button) =>
      (button.textContent || '').includes('Docs')
    ) ?? null,
    'the Docs action'
  );
  inside(form.querySelector('.options-readfirst-completion'), 'the readiness line');
  // Every row's label and value.
  const rows = [...form.querySelectorAll<HTMLElement>('.readfirst-row')];
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    inside(row, `row ${row.dataset.field}`);
  }
};

export const CompactWithPanelPropsPhone: Story = {
  ...CompactWithPanelProps,
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'Compact With Panel Props on a 390px phone: the dressed panel header, its Docs action, the toolbar and every row fit the screen, the rows stack their values under their names, and nothing scrolls sideways.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    // The capture is taken at 390px after the play; the play narrows the
    // viewport itself so it asserts the layout that is captured.
    await _testsWithViewport(390, 844, async (narrowed) => {
      await _testsWaitForText('Connection settings');
      if (narrowed) {
        await assertPanelPropsFitNarrowWidth(canvasElement);
      }
    });
  },
};

export const CompactWithPanelPropsNarrow: Story = {
  ...CompactWithPanelProps,
  parameters: {
    docs: {
      description: {
        story:
          'Compact With Panel Props in a 360px column on a wide screen (a side panel or drawer): the same narrow layout as on a phone, decided by the width the form is given rather than by the screen.',
      },
    },
  },
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div style={{ maxWidth: 360, margin: '0 auto', border: '1px dashed #ffffff22' }}>
        <StoryComponent />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await assertPanelPropsFitNarrowWidth(canvasElement);
  },
};

/**
 * A narrow header dressed with actions alone (a side panel's Refresh): the action ends the
 * toolbar's line, beside the search, never alone on a line of its own above it.
 */
const assertActionsEndTheToolbarLine = async (canvasElement: HTMLElement) => {
  await _testsWaitForText('order-fulfilment');
  const form = canvasElement.querySelector<HTMLElement>('.options-readfirst-scroll')!;
  await waitFor(() => expect(form.querySelector('.readfirst-narrow')).toBeTruthy());
  const refresh = await waitFor(() => {
    const button = canvasElement.querySelector<HTMLElement>('[aria-label="Refresh options"]');
    expect(button, 'the host action').toBeTruthy();
    return button!;
  });
  const search = form.querySelector<HTMLElement>('.options-readfirst-toolbar input')!;
  expect(search, 'the search').toBeTruthy();
  const middle = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    return rect.top + rect.height / 2;
  };
  // one line: the action's middle within a few pixels of the search's
  expect(Math.abs(middle(refresh) - middle(search)), 'the action is on the search line').toBeLessThan(
    8
  );
  expect(refresh.getBoundingClientRect().left, 'after the search').toBeGreaterThan(
    search.getBoundingClientRect().right - 1
  );
  const formRect = form.getBoundingClientRect();
  expect(refresh.getBoundingClientRect().right, 'inside the form').toBeLessThanOrEqual(
    formRect.right + 1
  );
  expect(search.getBoundingClientRect().width, 'the search keeps its room').toBeGreaterThan(150);
  expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth + 1);
};

export const CompactWithPanelActionsOnlyNarrow: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "A compact form in a 480px side panel whose host adds one header action (Refresh options) and no label: the action ends the toolbar's line, beside the search and its help button, instead of sitting alone on a line above them.",
      },
    },
  },
  args: {
    ...Compact.args,
    compactPanelProps: {
      actions: [{ icon: 'RefreshLine', tooltip: 'Refresh options', 'aria-label': 'Refresh options' }],
    },
  },
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div style={{ maxWidth: 480, margin: '0 auto', border: '1px dashed #ffffff22' }}>
        <StoryComponent />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await assertActionsEndTheToolbarLine(canvasElement);
  },
};

export const CompactWithPanelActionsOnlyPhone: Story = {
  ...CompactWithPanelActionsOnlyNarrow,
  decorators: [],
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          "The same form on a 390px phone: the host's Refresh options ends the toolbar's line beside the search, and nothing scrolls sideways.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    await _testsWithViewport(390, 844, async (narrowed) => {
      await _testsWaitForText('order-fulfilment');
      if (narrowed) {
        await assertActionsEndTheToolbarLine(canvasElement);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          document.documentElement.clientWidth
        );
      }
    });
  },
};

const revealOutside = fn();

export const CompactOutsideAttention: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A compact form whose fields are all set, while its host has found one thing wrong outside them (an API operation whose path names a parameter the table under the form does not declare). The readiness line says "1 need attention → · 2 of 2 set", not "Everything required is set", and its link takes the reader to the problem, since no field of the form needs anything.',
      },
    },
  },
  args: {
    compact: true,
    options: {
      operationId: { type: 'string', display_name: 'Operation id', required: true },
      summary: { type: 'string', display_name: 'Summary', required: true },
    },
    value: {
      operationId: { type: 'string', value: 'getOrder' },
      summary: { type: 'string', value: 'Read one order' },
    },
    outsideAttention: { count: 1, onReveal: revealOutside },
  },
  play: async () => {
    const line = await waitFor(() => {
      const element = document.querySelector('.options-readfirst-completion');
      expect(element).toBeTruthy();
      return element!;
    });
    await waitFor(() => expect(line.textContent).toBe('1 need attention →·2 of 2 set'));
    const link = document.querySelector<HTMLElement>('.options-readfirst-attention-link')!;
    await expect(link.textContent).toContain('1 need attention');
    await fireEvent.click(link);
    await expect(revealOutside).toHaveBeenCalled();
  },
};

/** The share of the meter's track a run covers, from its pseudo-element's width. */
const meterRunShare = (pseudo: '::before' | '::after'): number => {
  const meter = document.querySelector<HTMLElement>('.options-readfirst-completion-bar')!;
  const run = parseFloat(getComputedStyle(meter, pseudo).width);
  return run / meter.getBoundingClientRect().width;
};

export const CompactOutsideAttentionIsNotComplete: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The classic look of a compact form whose two fields are both set while its host has found one thing missing outside them. The readiness line reads "Incomplete · 2 of 2 set · 67% · 1 need attention", never 100%, and the meter is not full: the outside problem takes its own amber share of the track. (The calm look draws no meter: `Compact Outside Attention`.)',
      },
    },
  },
  args: { ...CompactOutsideAttention.args, appearance: 'classic' },
  play: async () => {
    const pct = await waitFor(() => {
      const element = document.querySelector<HTMLElement>('.options-readfirst-pct');
      expect(element).toBeTruthy();
      return element!;
    });
    await waitFor(() => expect(pct.textContent).toContain('67%'));
    await expect(document.querySelector('.options-readfirst-completion')?.textContent).not.toContain(
      '100%'
    );
    // the done run stops short of the end, and the outside problem fills the rest in amber
    await waitFor(() => expect(meterRunShare('::before')).toBeLessThan(0.7));
    await expect(meterRunShare('::after')).toBeGreaterThan(0.3);
  },
};

export const CompactReadOnly: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Compact fixture with readOnly enabled — no readiness line, no Needs attention / Set / Optional boxes and no required asterisks; every set field is one flat list of inert rows: nothing is a button, a click opens nothing, and a value that does not fit its line wraps instead of being cut.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    ...Compact.args,
    readOnly: true,
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');
    // Nothing that reports progress: no readiness line, no boxes.
    expect(document.querySelector('.options-readfirst-completion')).toBeNull();
    expect(document.querySelector('.options-readfirst-group')).toBeNull();
    await _testsWaitForTextToNotExist('Incomplete');
    await _testsWaitForTextToNotExist('Draft');
    await _testsWaitForTextToNotExist('Needs attention');
    await _testsWaitForTextToNotExist('To fill in');
    await _testsWaitForTextToNotExist('Optional');
    // A required field nobody set is listed, unset, with no amber dot.
    await _testsWaitForText('Description');
    expect(
      document.querySelector(
        '.readfirst-row[data-field="description"] .options-readfirst-statusdot-slot > *'
      )
    ).toBeNull();
    // Rows are not controls: no button role, and a click opens nothing — not
    // an editor, not a view.
    expect(document.querySelector('.readfirst-row[role="button"]')).toBeNull();
    await _testsClickText('order-fulfilment');
    await _testsClickText('Python');
    await sleep(400);
    expect(
      document.querySelector(
        '.options-readfirst-inline, .options-readfirst-card, .options-readfirst-done'
      )
    ).toBeNull();
    expect(
      document.querySelector(
        '.options-readfirst-read input, .options-readfirst-read textarea, .options-readfirst-read select, .options-readfirst-read [contenteditable]'
      )
    ).toBeNull();
  },
};

/**
 * The schema SHRINKS under a mounted form: a field the form has a value for
 * stops existing. A host does this whenever one choice decides which other
 * fields exist — qorus-ide's model editor drops `composedOf` when the
 * composition kind goes back to "none" — and for a render the form still
 * holds the value while the schema no longer describes it. The row for it
 * used to throw from the default-value lookup and take the whole form to the
 * error boundary.
 */
const SchemaShrinksHarness = (args: IFormEngineProps) => {
  const [shrunk, setShrunk] = useState(false);
  const options = useMemo<IOptionsSchema>(
    () =>
      shrunk ? CompactSchema : (
        {
          ...CompactSchema,
          composedOf: {
            type: 'list',
            ui_type: 'list',
            display_name: 'Composed of',
            short_desc: 'Only exists while the composition kind says so',
            preselected: true,
            group: 'info',
          },
        }
      ),
    [shrunk]
  );
  return (
    <div>
      <button type='button' onClick={() => setShrunk(true)}>
        Shrink the schema
      </button>
      <FormEngine {...args} options={options} />
    </div>
  );
};

export const SchemaShrinksWhileMounted: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Compact fixture with one extra list field that holds an empty value, then removes that field from the schema while mounted — what a host does when one choice decides which other fields exist. The form keeps rendering: the orphaned value has no schema and therefore no default, and the row it briefly still has draws an em-dash instead of throwing.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    ...Compact.args,
    value: { ...CompactValue, composedOf: { type: 'list', value: [] } },
  },
  render: (args) => <SchemaShrinksHarness {...args} />,
  play: async () => {
    await _testsWaitForText('Composed of');
    await _testsClickText('Shrink the schema');
    await _testsWaitForTextToNotExist('Composed of');
    await _testsWaitForText('order-fulfilment');
    await _testsWaitForTextToNotExist('Something went wrong');
  },
};

export const CompactEmpty: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Compact fixture with no value — the two empty required fields say "Required · add a value" where the value would be, the four empty optional fields render a dash placeholder, and those four sit in the collapsed Optional box.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: {},
    groups: CompactGroups,
  },
  play: async () => {
    // The four empty OPTIONAL fields live in the (collapsed) Optional box — open
    // it so all six empty fields are on screen.
    await _expandOptionalBox();
    // Both required fields say what they need; the four optional ones read as a dash.
    await _testsWaitForTextsCount(CALM_REQUIRED_LABEL, undefined, 2);
    await _testsWaitForTextsCount('—', undefined, 4);
  },
};

// Compact mode on the EXACT shared fixture behind `Basic` — every option and
// state the classic layout exercises.
export const CompactBasic: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders FormEngine in compact mode over the full Basic fixture — every value renders in its read-first form (templates by name, colors as hex, hashes as field-count summaries), disabled rows stay non-interactive, and a field whose dependency does not hold is not in the form until it does. The play scrolls the richtext editor into view to type into it, so the captured frame sits mid-form.",
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: getOptions(),
    value: basicFormValue,
  },
  play: async () => {
    // Unresolved required/invalid fields → the readiness line links to what needs
    // attention. Never "Draft": nobody has changed this form, and Draft means
    // unsaved changes.
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-attention-link')).toBeTruthy()
    );
    await _testsWaitForTextToNotExist('Everything required is set');
    await _testsWaitForTextToNotExist('Draft');
    // Several asserted/clicked fields (Disabled option, …) are empty optionals in
    // the collapsed Optional box — open it so they're on screen.
    await _expandOptionalBox();
    // Values resolve in read-first rows: a template shows its display name (from
    // the supplied templates list), color as hex, hash as a field-count summary.
    await _testsWaitForText('Test (local)');
    await _testsWaitForText('#0000FF');
    await _testsWaitForText('Selected option'); // multilevel hash option
    await _testsWaitForText('Schema Option'); // nested arg_schema hash option
    await _testsWaitForText('Read only option with default value');
    await _testsWaitForText('Disabled option');

    // A disabled field cannot be opened: clicking does nothing, a lock with
    // the reason replaces the edit affordance. (Same for unmet dependencies.)
    const disabledRow = document.querySelector(
      '.readfirst-row[data-field="disabledOption"]'
    ) as HTMLElement;
    await expect(disabledRow.className).toContain('readfirst-row-disabled');
    await expect(disabledRow.querySelector('.options-readfirst-locked')).toBeTruthy();
    await fireEvent.click(disabledRow);
    await sleep(400);
    await expect(
      document.querySelector(
        '[data-field="disabledOption"].options-readfirst-inline, .options-readfirst-card[data-field="disabledOption"]'
      )
    ).toBeFalsy();

    // A field whose dependency does not hold is not in the form: it depends on basicOption,
    // which is empty, so it has no row, in any box.
    await expect(compactRow('optionWithShortDescription')).toBeNull();

    // Fulfilling the dependency brings the dependent row in (and flashes it).
    await _testsClickText('basicOption');
    await waitFor(
      () =>
        expect(
          document.querySelector('.options-readfirst-card[data-field="basicOption"]')
        ).toBeTruthy(),
      { timeout: 10000 }
    );
    // _testsChangeRichText only targets the classic layout — type directly.
    // Double click + generous sleeps: a quick single click leaves Slate without
    // a selection in the headless runner and keystrokes drop silently.
    const richtextEditor = document.querySelector(
      '.options-readfirst-card[data-field="basicOption"] [contenteditable="true"]'
    ) as HTMLElement;
    await richtextEditor.scrollIntoView();
    await sleep(500);
    await userEvent.click(richtextEditor);
    await sleep(500);
    await userEvent.click(richtextEditor);
    await sleep(500);
    await userEvent.keyboard('unlock-me');
    await sleep(500);
    // The live (debounced) change's flash can expire mid-typing — assert the
    // durable outcome instead: the row is there before Done is pressed.
    await waitFor(() => expect(compactRow('optionWithShortDescription')).toBeTruthy(), {
      timeout: 10000,
    });
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await waitFor(() => expect(compactRow('optionWithShortDescription')).toBeTruthy(), {
      timeout: 10000,
    });

    // A scalar row (Number option = 42, ui_type number) edits inline. (The
    // '123' options are ui_type richtext — complex — and open the card.) 42 is its default: an ordinary row.
    await _testsClickText('42');
    await waitFor(() => expect(document.querySelector('.options-readfirst-inline')).toBeTruthy(), {
      timeout: 10000,
    });
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await waitFor(
      () => expect(document.querySelectorAll('.options-readfirst-inline')).toHaveLength(0),
      { timeout: 10000 }
    );

    // Revert the dependency edit so the visual snapshot is the deterministic
    // initial form — the compact-card richtext editor types char-by-char, which
    // the headless runner can render inconsistently.
    await pickFromTheFieldMenu(
      document.querySelector('.readfirst-row[data-field="basicOption"]')!,
      'options-readfirst-revert'
    );
    // the dependency is empty again: the dependent leaves the form
    await waitFor(() => expect(compactRow('optionWithShortDescription')).toBeNull());
    // and there is nothing left to revert
    expect(
      await fieldMenuOffers(
        document.querySelector('.readfirst-row[data-field="basicOption"]')!,
        'options-readfirst-revert'
      )
    ).toBe(false);
  },
};

// Read-only richtext + template. A read-only form mounts no editing surface at
// all: a richtext value reads as its text with its template chips (an earlier
// fix had left a Slate instance mounted with contenteditable="false", which is
// still an editor wearing a lock), and a field whose value is a template
// ($local:…) reads as the resolved-name chip. Regression cover for the review
// note "this should show as a readonly richtext or a readonly template picker".
export const CompactReadOnlyRichText: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the CompactBasic fixture with readOnly enabled — the Rich Text row reads as its text with its template chip and mounts no editor, the Template row reads as a chip showing the resolved template name (never the raw $local reference), and clicking either opens nothing. Validation messages show as they do in an editable form.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    ...CompactBasic.args,
    readOnly: true,
  },
  play: async () => {
    await _testsWaitForText('Rich Text option');
    // A read view says what is wrong with the record, as an editable one does:
    // the fixture's invalid value and its empty required fields say so.
    await _testsWaitForText('Value must be text');
    await _testsWaitForText(CALM_REQUIRED_READ_LABEL);

    const row = (name: string) => document.querySelector(`.readfirst-row[data-field="${name}"]`);
    // Richtext: the text and its chip, no Slate.
    expect(row('richTextOption')?.textContent).toContain('This is a rich text option');
    expect(row('richTextOption')?.querySelector('.reqore-tag')?.textContent).toContain(
      'Richtext Template'
    );
    // Template: the resolved-name chip. The raw value is tooltip-only
    // (portalled, not in the tag), so the visible label is the resolved name.
    const tag = row('templateOption')?.querySelector('.reqore-tag');
    expect(tag?.textContent).toContain('Test (local)');
    expect(tag?.textContent).not.toContain('$local:test');

    // Clicking either opens nothing.
    await _testsClickText('Rich Text option');
    await _testsClickText('Template option');
    await sleep(400);
    expect(
      document.querySelector(
        '.options-readfirst-card, .options-readfirst-inline, .options-readfirst-done'
      )
    ).toBeNull();
    expect(
      document.querySelector(
        '.options-readfirst-read [contenteditable], .options-readfirst-read input, .options-readfirst-read textarea'
      )
    ).toBeNull();
  },
};

// Read mode as a fact sheet. Every kind of value the engine can hold, set,
// plus one optional field nobody set (`notes`) and one required field nobody
// set (`owner`): the first must not appear at all, the second appears unset
// with no amber and says it is required. Every value is drawn in full in the
// row itself; nothing on the page is a control.
const ReadModeSchema: Record<string, TCompactField> = {
  id: {
    type: 'string',
    ui_type: 'string',
    display_name: 'ID',
    short_desc: 'Assigned by Qorus when the schema is created',
    desc: 'The identifier is allocated by the server and is what every reference to this schema uses. It never changes, even when the schema is renamed.',
    required: true,
    preselected: true,
    readonly: true,
    group: 'identity',
  },
  audience: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Who can call this',
    short_desc: 'Which callers the gateway admits',
    required: true,
    preselected: true,
    group: 'identity',
    allowed_values: [
      {
        value: { type: 'string', value: 'anyone' },
        display_name: 'Anyone',
        short_desc: 'No credentials are checked.',
      },
      {
        value: { type: 'string', value: 'authenticated' },
        display_name: 'Authenticated users',
        desc: 'Callers must present a valid token; the gateway rejects anonymous requests before they reach the handler.',
      },
    ],
  },
  summary: {
    type: 'string',
    ui_type: 'long-string',
    display_name: 'Summary',
    short_desc: 'What this API is for',
    preselected: true,
    group: 'identity',
  },
  owner: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Owner',
    short_desc: 'The team that answers for this API',
    required: true,
    preselected: true,
    group: 'identity',
  },
  handler: {
    type: 'string',
    ui_type: 'code-editor',
    display_name: 'Handler',
    short_desc: 'Runs on every call',
    preselected: true,
    group: 'behaviour',
  },
  retry: {
    type: 'hash',
    ui_type: 'hash',
    display_name: 'Retry policy',
    preselected: true,
    group: 'behaviour',
    arg_schema: {
      attempts: { type: 'number', ui_type: 'number', display_name: 'Attempts' },
      backoff: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Backoff',
        allowed_values: [
          { value: { type: 'string', value: 'exponential' }, display_name: 'Exponential' },
          { value: { type: 'string', value: 'fixed' }, display_name: 'Fixed' },
        ],
      },
    },
  },
  tags: {
    type: 'list',
    ui_type: 'list',
    display_name: 'Tags',
    preselected: true,
    group: 'behaviour',
  },
  enabled: {
    type: 'bool',
    ui_type: 'bool',
    display_name: 'Enabled',
    preselected: true,
    group: 'behaviour',
  },
  notes: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Notes',
    short_desc: 'Free-form notes',
    group: 'behaviour',
  },
};

const ReadModeValue: IOptions = {
  id: { type: 'string', value: 'api-schema-7f3c' },
  audience: { type: 'string', value: 'authenticated' },
  summary: {
    type: 'string',
    value:
      'Customer master data for the storefront: the record of who a customer is, where they are billed and where they are shipped, kept once and read by every channel.\n\nEvery operation is idempotent; clients retry freely. A write carries the revision it was based on, and a stale revision is refused rather than merged, so two channels editing the same customer cannot silently overwrite each other.\n\nResponses are cached at the edge for sixty seconds, so a write is visible to readers within a minute — the "eventually" in eventually consistent is short here, but it is not zero.',
  },
  handler: {
    type: 'string',
    value:
      // Qore, the language the handler is written in (it was JavaScript)
      '%new-style\n' +
      '# rejects a call without a tenant header before it reaches the service\n' +
      'hash<auto> sub handler(hash<auto> ctx, hash<string, hash<auto>> customers) {\n' +
      '    if (!ctx.headers."x-tenant") {\n' +
      '        return {"status": 400, "body": {"error": "tenant required"}};\n' +
      '    }\n' +
      '    *hash<auto> customer = customers{ctx.params.id};\n' +
      '    if (!customer) {\n' +
      '        return {"status": 404};\n' +
      '    }\n' +
      '    return {"status": 200, "body": customer};\n' +
      '}\n',
  },
  retry: { type: 'hash', value: { attempts: 3, backoff: 'exponential' } },
  tags: { type: 'list', value: ['customers', 'public'] },
  enabled: { type: 'bool', value: true },
};

export const CompactReadOnlyValues: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Read-only as a fact sheet, not a disabled editor: no readiness line, no Needs attention / Set / Optional boxes, no required asterisks; an optional field nobody set is not listed, a required one nobody set is listed and says "Required · not set"; every value is drawn in full in its row — long text wrapped under a Show more cap, the whole code block, every field of the hash, the chosen option with its description — and no row is a control: nothing is a button, and a click opens nothing.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: ReadModeSchema,
    value: ReadModeValue,
    groups: {
      identity: { icon: 'IdCardLine', subtitle: 'What this is and who may use it', sort: 0 },
      behaviour: { icon: 'FlashlightLine', sort: 1 },
    },
    readOnly: true,
    // the host's code editor, as a host gives Monaco: it draws code read-only too
    componentOverrides: { 'code-editor': CodeEditorStandinNoSyntax },
  },
  play: async () => {
    await _testsWaitForText('api-schema-7f3c');
    // No progress, no boxes, no offers.
    expect(document.querySelector('.options-readfirst-completion')).toBeNull();
    expect(document.querySelector('.options-readfirst-group')).toBeNull();
    await _testsWaitForTextToNotExist('Needs attention');
    await _testsWaitForTextToNotExist('To fill in');
    await _testsWaitForTextToNotExist('Optional');
    // An optional field nobody set is not listed at all…
    await _testsWaitForTextToNotExist('Notes');
    // …a required one nobody set is, as unset, with no amber dot, and says so.
    await _testsWaitForText('Owner');
    expect(
      document.querySelector(
        '.readfirst-row[data-field="owner"] .options-readfirst-statusdot-slot > *'
      )
    ).toBeNull();
    expect(document.querySelector('.readfirst-row[data-field="owner"]')?.textContent).toContain(
      CALM_REQUIRED_READ_LABEL
    );

    const row = (name: string) =>
      document.querySelector(`.readfirst-row[data-field="${name}"]`) as HTMLElement;
    // A choice reads as the option and what it means — not a select.
    expect(row('audience').textContent).toContain('Authenticated users');
    expect(row('audience').textContent).toContain('Callers must present a valid token');
    // A server-set id reads as the value — no lock, no disabled input.
    expect(row('id').textContent).toContain('api-schema-7f3c');
    expect(row('id').querySelector('.options-readfirst-locked')).toBeNull();
    // Long text is drawn in full under the row, capped by Show more.
    expect(row('summary').querySelector('.options-readfirst-text')?.textContent).toContain(
      'but it is not zero.'
    );
    await waitFor(() =>
      expect(row('summary').querySelector('.options-readfirst-viewmore')).toBeTruthy()
    );
    // Code is the whole block.
    expect(row('handler').querySelector('.options-readfirst-code')?.textContent).toContain(
      'return {"status": 200, "body": customer};'
    );
    // drawn by the host's code editor, read-only: highlighted, a line per line
    expect(
      row('handler').querySelector('.options-readfirst-code-editor .code-editor-standin')
    ).toBeTruthy();
    expect(row('handler').querySelector('.options-readfirst-code-editor textarea')).toBeNull();
    // A hash is every field, by name.
    expect(row('retry').textContent).toMatch(/Attempts/);
    expect(row('retry').textContent).toMatch(/Exponential|exponential/);

    // Nothing is a control: no row is a button, a click opens nothing, and
    // there is no editor anywhere in the list.
    expect(document.querySelector('.readfirst-row[role="button"]')).toBeNull();
    await _testsClickText('Who can call this');
    await _testsClickText('Handler');
    await sleep(400);
    expect(
      document.querySelector(
        '.options-readfirst-inline, .options-readfirst-card, .options-readfirst-done'
      )
    ).toBeNull();
    expect(
      document.querySelector(
        '.options-readfirst-read input, .options-readfirst-read textarea, .options-readfirst-read select, .options-readfirst-read [contenteditable]'
      )
    ).toBeNull();
  },
};

// A raw (NON-envelope) order-style payload, contrasting the fixture's
// envelope-encoded hashes: no LIST chips, JS-type coloring, opaque YAML string.
const ORDER_STATE_SAMPLE = {
  stage: 'enriching',
  retries: 3,
  validated: false,
  progress: 0.6667,
  errors: [
    {
      code: 'ENRICH-TIMEOUT',
      severity: 'warning',
      at: '2026-06-10T12:55:00Z',
      context: { service: 'geo-lookup', ms: 5031 },
    },
  ],
  checkpoints: {
    ingest: '2026-06-10T12:50:00Z',
    normalize: '2026-06-10T12:52:30Z',
    enrich: null,
  },
  scalar_list: [10, 20, 30, 40],
  embedded_yaml: 'status: partial\nremaining:\n  - geo\n  - tax\nretryable: true\n',
};

// Hash rows render the IDE workflow-orders `StructuredDataView` under the
// fade/"Show more" wrapper; doubles as the raw-vs-envelope data contrast.

export const CompactHashStructuredView: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders CompactBasic with an extra orderState hash option holding a raw payload — the hash row uses the StructuredDataView tree renderer with type-aware value cells; clicking a value chip opens the hash editor.',
      },
    },
  },
  args: {
    ...CompactBasic.args,
    options: {
      ...getOptions(),
      orderState: {
        type: 'hash',
        ui_type: 'hash',
        display_name: 'Order state',
        short_desc: 'Raw order-style payload (no typed envelopes)',
        preselected: true,
      },
    } as IOptionsSchema,
    value: {
      ...basicFormValue,
      orderState: { type: 'hash', value: ORDER_STATE_SAMPLE },
    } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Selected option');
    // The structured tree (ReqoreDataView) renders type-aware value cells in
    // place of the flat sub-rows.
    await waitFor(
      () =>
        expect(
          document.querySelectorAll('.options-readfirst-structured .reqore-data-view-value').length
        ).toBeGreaterThan(0),
      { timeout: 10000 }
    );
    // The raw order-style payload renders too: scalars from the un-enveloped
    // hash appear as plain value cells.
    await _testsWaitForText('Order state');
    await _testsWaitForText('enriching');

    // "Show field types" (Fields menu) also drives the per-scalar type chips
    // inside the structured tree.
    await expect(document.querySelectorAll('.reqore-data-view-type')).toHaveLength(
      document.querySelectorAll('.options-readfirst-structured .reqore-data-view-type').length
    );
    await clickFieldsMenuItem('Show field types');
    await waitFor(
      () =>
        expect(
          document.querySelectorAll('.options-readfirst-structured .reqore-data-view-type').length
        ).toBeGreaterThan(1),
      { timeout: 10000 }
    );

    // Clicking a VALUE chip in the structured tree opens the hash's editor —
    // parity with the flat sub-rows' click-to-edit. (ReqoreTag attaches the
    // click handler to the inner .reqore-tag-content span, not the tag root.)
    const valueChip = document.querySelector(
      '[data-field="orderState"] .reqore-data-view-value .reqore-tag-content'
    ) as HTMLElement;
    await fireEvent.click(valueChip);
    await waitFor(
      () =>
        expect(
          document.querySelector('.options-readfirst-card[data-field="orderState"]')
        ).toBeTruthy(),
      { timeout: 10000 }
    );

    // Close the editor (Done); the hash row re-mounts read-first with its
    // "Show more" fade reset to collapsed. Press it so the play ends on the
    // FULLY-REVEALED structured tree — Chromatic snapshots that terminal state,
    // so the story's hero shot shows the structured view, not the editor it
    // briefly opened, nor the clipped/faded preview.
    await fireEvent.click(
      document.querySelector(
        '.options-readfirst-card[data-field="orderState"] .options-readfirst-done'
      ) as HTMLElement
    );
    // The reveal button is measure-gated (appears once the tree overflows 96px),
    // so wait for it before clicking.
    await waitFor(
      () =>
        expect(
          document.querySelector('[data-field="orderState"] .options-readfirst-viewmore')
        ).toBeInTheDocument(),
      { timeout: 10000 }
    );
    await fireEvent.click(
      document.querySelector('[data-field="orderState"] .options-readfirst-viewmore') as HTMLElement
    );
    await _testsWaitForText('Show less of the value'); // fade expanded → full tree on screen

    // The hash sits low in the (tall) Basic form, so frame it: scroll the open
    // structured value into view so Chromatic's snapshot lands on the expanded
    // tree, not the top of the form.
    document.querySelector('[data-field="orderState"]')?.scrollIntoView({ block: 'center' });
  },
};

// batched commit mode
// Edits stage as a draft: changed rows get a Draft chip, the sticky header
// grows a Save/Discard bar, Save emits `onCommit` (gated on validity), and
// every staged edit still emits `onChange` flagged `meta.draft`.
export const CompactBatchedCommit: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a valid form in commitMode='batched'. Staging an edit adds the Draft chip and 'unsaved changes' bar without committing; Save fires onCommit and clears the chips; Discard reverts the staged edit.",
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    commitMode: 'batched',
    onCommit: fn(),
    minColumnWidth: '300px',
    options: CompactSchema,
    // `description` is filled so the whole form is VALID — Save is enabled.
    value: { ...CompactValue, description: { type: 'string', value: 'All set' } } as IOptions,
    groups: CompactGroups,
  },
  play: async ({ args }) => {
    await _testsWaitForText('order-fulfilment');

    // Stage an edit: the row becomes a draft, the bar appears, nothing commits.
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'staged-name',
    });
    await sleep(300);
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('staged-name');
    await _testsWaitForText('1 unsaved change');
    await waitFor(() => expect(document.querySelector('.options-readfirst-draft')).toBeTruthy());

    // The staged edit was emitted via onChange, flagged as a draft…
    await waitFor(() => {
      const calls = (args.onChange as ReturnType<typeof fn>).mock.calls;
      const last = calls[calls.length - 1];
      expect((last[1] as IOptions)?.name?.value).toBe('staged-name');
      expect((last[2] as { draft?: boolean })?.draft).toBe(true);
    });
    // …but NOT committed.
    await expect((args.onCommit as ReturnType<typeof fn>).mock.calls).toHaveLength(0);

    // Save: onCommit fires with the staged form; chips + bar clear.
    await _testsClickButton({ selector: '.options-readfirst-save' });
    await waitFor(() => {
      const calls = (args.onCommit as ReturnType<typeof fn>).mock.calls;
      expect(calls).toHaveLength(1);
      expect((calls[0][1] as IOptions)?.name?.value).toBe('staged-name');
    });
    await _testsWaitForTextToNotExist('1 unsaved change');
    await waitFor(() => expect(document.querySelector('.options-readfirst-draft')).toBeFalsy());

    // Discard: stage another edit, discard it — value reverts, no new commit.
    await _testsClickText('staged-name');
    await _testsWaitForInputValue('staged-name', '.options-readfirst-inline .reqore-textarea');
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'throwaway',
    });
    await sleep(300);
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('1 unsaved change');
    await _testsClickButton({ selector: '.options-readfirst-discard' });
    await _testsWaitForText('staged-name');
    await _testsWaitForTextToNotExist('throwaway');
    await expect((args.onCommit as ReturnType<typeof fn>).mock.calls).toHaveLength(1);
  },
};

// While any field is invalid, the bar shows but Save refuses to commit.
export const CompactBatchedCommitInvalid: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders an invalid form in commitMode='batched' — staging an edit shows the unsaved-changes bar but Save is disabled and onCommit never fires.",
      },
    },
  },
  args: {
    compact: true,
    commitMode: 'batched',
    onCommit: fn(),
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue, // `description` (required) is empty → form invalid
    groups: CompactGroups,
  },
  play: async ({ args }) => {
    await _testsWaitForText('order-fulfilment');
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'blocked-name',
    });
    await sleep(300);
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('1 unsaved change');

    // Save is disabled — clicking it must NOT commit.
    const save = document.querySelector('.options-readfirst-save') as HTMLElement;
    await fireEvent.click(save);
    await sleep(400);
    await expect((args.onCommit as ReturnType<typeof fn>).mock.calls).toHaveLength(0);
    await _testsWaitForText('1 unsaved change'); // still staged

    // …and says why where it can be read, not only on a hover a phone does not have: the field that
    // blocks it, by the name the form shows it under.
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-commit-blocked')?.textContent).toMatch(
        /Description/
      )
    );
  },
};

// On a phone the reason is there to read without a hover, inside the screen.
export const CompactBatchedCommitInvalidOnAPhone: Story = {
  ...CompactBatchedCommitInvalid,
  decorators: [withCoarsePointer],
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          "The invalid batched form on a phone (390 px, touch): Save refuses, and the reason beside it - which field, and what is wrong with it - is text on the screen, wrapped within it, not a tooltip a finger cannot raise.",
      },
    },
  },
  play: async (context) => {
    await CompactBatchedCommitInvalid.play!(context);
    const reason = context.canvasElement.ownerDocument.querySelector<HTMLElement>(
      '.options-readfirst-commit-blocked'
    );
    expect(reason).toBeTruthy();
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async (narrowed) => {
      if (narrowed) {
        await waitFor(() => {
          const box = reason!.getBoundingClientRect();
          expect(box.width).toBeGreaterThan(0);
          expect(box.right).toBeLessThanOrEqual(PHONE_VIEWPORT.width + 1);
        });
      }
    });
  },
};

// An optional list field holding no values is not set, not invalid: it does not block Save.
export const CompactBatchedCommitWithAnEmptyOptionalList: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a valid form in commitMode='batched' whose optional Authors field (a select-array) holds an empty list. An empty list is no value: the field is not invalid, nothing says it needs attention, and Save commits the staged edit.",
      },
    },
  },
  args: {
    compact: true,
    commitMode: 'batched',
    onCommit: fn(),
    minColumnWidth: '300px',
    options: {
      ...CompactSchema,
      authors: {
        type: 'select-array',
        ui_type: 'select-array',
        display_name: 'Authors',
        short_desc: 'Who wrote this interface',
        preselected: true,
        group: 'general',
      } as TCompactField,
    },
    value: {
      ...CompactValue,
      description: { type: 'string', value: 'All set' },
      authors: { type: 'select-array', value: [] },
    } as IOptions,
    groups: CompactGroups,
  },
  play: async ({ args }) => {
    await _testsWaitForText('order-fulfilment');
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'staged-name',
    });
    await sleep(300);
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('1 unsaved change');

    // nothing blocks the save, and nothing says something does
    expect(document.querySelector('.options-readfirst-commit-blocked')).toBeNull();
    await _testsClickButton({ selector: '.options-readfirst-save' });
    await waitFor(() => {
      const calls = (args.onCommit as ReturnType<typeof fn>).mock.calls;
      expect(calls).toHaveLength(1);
      expect((calls[0][1] as IOptions)?.authors?.value).toEqual([]);
    });
  },
};

// parity-gap coverage (design/COMPACT_PARITY.md)

// `sensitive`: the read row masks the value (and its hover title) — the secret
// never renders as page text, in read or edit state.
export const CompactSensitive: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with a sensitive: true API-token field — the read row masks the value (and its hover title) and the edit input renders as type=password.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      apiToken: {
        type: 'string',
        ui_type: 'string',
        display_name: 'API token',
        sensitive: true,
        preselected: true,
      },
    } as IOptionsSchema,
    value: { apiToken: { type: 'string', value: 'super-secret-token' } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('API token');
    await _testsWaitForText('••••••');
    await _testsWaitForTextToNotExist('super-secret-token');
    // Editing must not leak the secret as page TEXT either. The editor's own
    // textarea is exempt: it reflects its VALUE as a text child, which is how
    // the user edits the secret — anything else holding the text is a leak.
    await _testsClickText('••••••');
    await waitFor(() => expect(document.querySelector('.options-readfirst-inline')).toBeTruthy(), {
      timeout: 10000,
    });
    await _testsWaitForTextToNotExist('super-secret-token', ':not(textarea)');

    // Close the editor so the story's hero shot is the MASKED read row — not the
    // open editor, whose textarea necessarily shows the secret in the clear (the
    // one state where a "sensitive" story would leak it into a Chromatic snap).
    await fireEvent.click(document.querySelector('.options-readfirst-done') as HTMLElement);
    await _testsWaitForText('••••••'); // back to the masked read row
    await _testsWaitForTextToNotExist('super-secret-token'); // …and nothing holds the secret now
  },
};

// `rules: ['valid_identifier']` flows from the schema into validation: a bad
// identifier marks the form invalid (banner + "1 need attention" on the readiness line).
export const CompactValidIdentifierRule: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactReadFirstRichtextStringList`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with an option that carries a valid-identifier validation rule — invalid input surfaces the identifier-format error inline.',
      },
    },
  },
  args: {
    // a one-field form whose play is about the triage chrome, which a form of one field leaves out by default
    compactPlainUpTo: 0,
    compact: true,
    minColumnWidth: '300px',
    options: {
      varName: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Variable name',
        rules: ['valid_identifier'],
        preselected: true,
      },
    } as unknown as IOptionsSchema,
    value: { varName: { type: 'string', value: '1-bad-identifier' } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Variable name');
    await _testsWaitForText('1-bad-identifier');
    // The rules-driven validation marks the form as needing attention — the
    // dedicated "Needs attention" box (and the readiness line's link) signal it.
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-completion')?.textContent).toContain(
        '1 need attention →'
      )
    );
    await _testsWaitForText(FIRST_BOX);
  },
};

// Operators (filter/mapper-style forms): the `operators` prop renders the
// operator selector + the sentence that says the comparison, in the card editor.
export const CompactOperators: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form whose Status and Priority options are compared by operators, as a search form does. Closed, each row says its condition in words beside its name: equals (==) "COMPLETE", and logical not (!) equals (==) 5 for a chain, the operators by the server\'s names for them and text in quotes. Opened, the Status row shows the operator select reading "equals (==)" above the value, and under it the sentence Status equals (==) "COMPLETE".',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    // as the server sends its search operators: keyed by symbol, each with its name
    operators: {
      '==': { name: '==', display_name: 'equals (==)' },
      '!=': { name: '!=', display_name: 'not equals (!=)' },
      '!': { name: '!', display_name: 'logical not (!)', supports_nesting: true },
    } as never,
    options: {
      status: { type: 'string', ui_type: 'string', display_name: 'Status', preselected: true },
      priority: { type: 'int', ui_type: 'int', display_name: 'Priority', preselected: true },
    } as IOptionsSchema,
    value: {
      status: { type: 'string', value: 'COMPLETE', op: '==' },
      priority: { type: 'int', value: 5, op: ['!', '=='] },
    } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Status');
    // closed, each row says its condition in words: the operators by name, text in quotes, a chain whole
    const rowValue = (field: string) =>
      document.querySelector(`[data-field="${field}"] .options-readfirst-valuetext`)?.textContent;
    await waitFor(() => expect(rowValue('status')).toBe('equals (==) "COMPLETE"'), {
      timeout: 10000,
    });
    await expect(rowValue('priority')).toBe('logical not (!) equals (==) 5');
    // Operator-bearing forms always card-edit (never inline).
    await _testsClickText('equals (==) "COMPLETE"');
    await waitFor(() => expect(document.querySelector('.options-readfirst-card')).toBeTruthy(), {
      timeout: 10000,
    });
    await expect(document.querySelectorAll('.options-readfirst-inline')).toHaveLength(0);
    // the operator row, and the sentence under the value: in names, with no keyword, key or JSON
    await _testsWaitForText('equals (==)');
    await waitFor(() =>
      expect(document.querySelector('.options-operator-summary')?.textContent).toBe(
        'Status equals (==) "COMPLETE"'
      )
    );

    // Single clear: a single-value card hides the editor's own input ✕ (it has
    // no Reqore prop, so the card marks itself `-single` and CSS hides it) and
    // its ⋯ offers Clear value instead.
    const card = document.querySelector(
      '.options-readfirst-card[data-field="status"]'
    ) as HTMLElement;
    await expect(card.className).toContain('options-readfirst-card-single');
    await expect(await fieldMenuOffers(card, 'options-readfirst-clear')).toBe(true);
    const builtInClear = card.querySelector('.reqore-clear-input-button') as HTMLElement | null;
    if (builtInClear) {
      await expect(getComputedStyle(builtInClear).display).toBe('none');
    }
  },
};

// focusedEditing in compact: the card's fullscreen affordance opens the same
// focused-editing modal the classic layout has, with the field's descriptions.
export const CompactFocusedEditing: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the compact form, opens the Tags list and picks "Edit fullscreen" from its More menu — the Focused editing window opens with each tag as a row the width of the window.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async () => {
    await _testsWaitForText('Tags');
    // `tags` is a list → card editor with the fullscreen button.
    await _testsClickText('Tags');
    await waitFor(() => expect(document.querySelector('.options-readfirst-card')).toBeTruthy(), {
      timeout: 10000,
    });
    // Fullscreen now lives in the card's "More" (⋮) menu, before the Done ✓.
    await _testsClickButton({ selector: '.options-readfirst-more' });
    let fsItem: Element | undefined;
    await waitFor(
      () => {
        fsItem = Array.from(document.querySelectorAll('.reqore-menu-item')).find((element) =>
          element.textContent?.includes('Edit fullscreen')
        );
        expect(fsItem).toBeTruthy();
      },
      { timeout: 10000 }
    );
    await fireEvent.click(fsItem as Element);
    await waitFor(() => expect(document.querySelector('.reqore-modal')).toBeTruthy(), {
      timeout: 10000,
    });
    // Each value is as wide as the window it is edited in, not as wide as its words.
    await waitFor(
      () => {
        const modal = document.querySelector<HTMLElement>('.reqore-modal');
        const item = modal?.querySelector<HTMLElement>('.array-auto-item');
        expect(item).toBeTruthy();
        expect(item!.getBoundingClientRect().width).toBeGreaterThan(
          modal!.getBoundingClientRect().width * 0.8
        );
      },
      { timeout: 10000 }
    );
  },
};

// Multi-select editing: a list with element_allowed_values opens the real
// multi-select editor in the card.
export const CompactMultiSelectEditing: Story = {
  // chromatic off: ends with an open multi-select editor card (live editor state).
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with a multi-select option — editing the row exposes the chip picker and multiple values can be added and removed.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      audiences: {
        type: 'list',
        ui_type: 'list',
        display_name: 'Audiences',
        preselected: true,
        element_allowed_values: [
          { display_name: 'Orders', value: { type: 'string', value: 'orders' } },
          { display_name: 'Batch', value: { type: 'string', value: 'batch' } },
          { display_name: 'Billing', value: { type: 'string', value: 'billing' } },
        ],
        element_allowed_values_creatable: false,
      },
    } as unknown as IOptionsSchema,
    value: { audiences: { type: 'list', value: ['orders'] } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Audiences');
    // Read row joins the selected items, labelled the way the picker labels
    // them (`Orders`) rather than the way they are stored (`orders`).
    await _testsWaitForText('Orders');
    await _testsClickText('Orders');
    await waitFor(() => expect(document.querySelector('.options-readfirst-card')).toBeTruthy(), {
      timeout: 10000,
    });
    // The real multi-select editor mounts with the selection.
    await _testsWaitForText('Orders');
  },
};

// Field-level `sort` orders compact rows (schema declared out of order).
export const CompactSortOrder: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactLoneOptionalStaysOpenByDefault`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form whose options carry sort ordinals — the rows render in sort order rather than schema-declaration order.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      third: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Third',
        sort: 3,
        preselected: true,
      },
      first: {
        type: 'string',
        ui_type: 'string',
        display_name: 'First',
        sort: 1,
        preselected: true,
      },
      second: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Second',
        sort: 2,
        preselected: true,
      },
    } as unknown as IOptionsSchema,
    value: {} as IOptions,
  },
  play: async () => {
    // All three fields are empty + optional, so they sit in the (collapsed)
    // Optional box — open it to read their order.
    await _expandOptionalBox();
    await _testsWaitForText('First');
    const order = Array.from(document.querySelectorAll('.readfirst-row[data-field]')).map(
      (element) => element.getAttribute('data-field')
    );
    await expect(order).toEqual(['first', 'second', 'third']);
  },
};

export const CompactReadFirstEditing: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the compact form and opens a row for editing — the row transitions from the read-first summary to the inline or card editor.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async ({ args }) => {
    // Read-first: each set option shows its formatted value as a row, and the
    // real editor is NOT mounted until a row is expanded.
    await _testsWaitForText('order-fulfilment');
    // Booleans render as Yes/No, allowed_values as their display label.
    await _testsWaitForText('Yes');
    await _testsWaitForText('Python');
    // The required-but-empty field says so instead of showing an editor.
    await _testsWaitForText(CALM_REQUIRED_LABEL);
    // No field editor (textarea) is mounted while everything is collapsed.
    await expect(document.querySelectorAll('.reqore-textarea')).toHaveLength(0);

    // Group headers are rendered from each option's `group`.
    await _testsWaitForText('Identity and core settings');
    await _testsWaitForText('Scaling');

    // Expanding the Name row reveals the real editor IN PLACE (scalar fields
    // edit inline in the row — no expanded card), pre-filled with the value.
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');

    // Editing flows through the real onChange pipeline.
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'updated-name',
    });
    await waitFor(() => {
      const calls = (args.onChange as ReturnType<typeof fn>).mock.calls;
      const last = calls[calls.length - 1];
      expect((last[1] as IOptions)?.name?.value).toBe('updated-name');
    });

    // "Done" collapses the row back to read-first, showing the new value.
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('updated-name');
  },
};

// Following a field across boxes: an empty optional field filled in stays in the Optional
// box while the person types in it; closing it with Done is leaving it, so it moves to Set
// at once and the engine scrolls to + flashes its new row so it's easy to keep track of.
// The flash is the observable signal that the engine followed the move (the scroll itself,
// scrollIntoView, isn't assertable in the runner).
export const CompactPanelChangeScroll: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with an empty required field (Req) and an empty optional one (Opt). Opt, typed in, stays in the Optional box; closed with Done, it moves to Set at once and is flashed there.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      req: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Req',
        required: true,
        preselected: true,
      },
      opt: { type: 'string', ui_type: 'string', display_name: 'Opt', preselected: true },
    } as IOptionsSchema,
    value: {} as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Req');
    // 'opt' is an empty optional → the (collapsed) Optional box. Open it, fill the
    // field, collapse — it jumps to Set.
    await _expandOptionalBox();
    await _testsClickText('Opt');
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'hello',
    });
    await sleep(300);
    const boxOfOpt = () =>
      document
        .querySelector('.readfirst-row[data-field="opt"]')
        ?.closest('.options-readfirst-group')
        ?.querySelector('.reqore-panel-title')?.textContent ?? '';
    // typed in, it stays where it is…
    await expect(boxOfOpt()).toMatch(/^\s*Optional/);
    // …and Done, which closes it, is leaving it: it now lives in the Set box…
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await waitFor(() => expect(boxOfOpt()).toContain('Set'), { timeout: 5000 });
    // …and flashed, signalling the engine located/scrolled to its new panel.
    await waitFor(
      () =>
        expect(document.querySelector('.readfirst-row[data-field="opt"]')?.className).toContain(
          'readfirst-row-flash'
        ),
      { timeout: 4000 }
    );
  },
};

export const CompactRequiredOnlyAndSearch: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with the required-only filter and the search input enabled — filtering by requirement and typing a query narrows the visible rows.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async () => {
    // All groups/fields listed to start.
    await _testsWaitForText('Language');
    await _testsWaitForText('Scaling');

    // "Required only" (in the Fields menu) narrows the list to required fields
    // (Name, Description); optional fields and any now-empty group disappear.
    await clickFieldsMenuItem('Required only');
    await _testsWaitForTextToNotExist('Language');
    await _testsWaitForTextToNotExist('Scaling');
    await _testsWaitForText('Name');
    await _testsWaitForText('Description');

    // Toggle it back off — everything returns.
    await clickFieldsMenuItem('Required only');
    await _testsWaitForText('Language');

    // The search box filters rows by label.
    await _testsChangeStringField({
      selector: 'input[placeholder="Filter fields..."]',
      value: 'remote',
    });
    await _testsWaitForText('Remote');
    await _testsWaitForTextToNotExist('Name');
    await _testsWaitForTextToNotExist('Language');
  },
};

export const CompactFieldsMenu: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form and opens the Fields menu — the menu exposes show-types, show-descriptions and required-only toggles.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactFieldsMenuSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async () => {
    await _testsWaitForText('Tags');
    // 'Notes' is optional + unset → it lives in the folded Optional box: no row of it is drawn, and the box's line
    // names it among what the box holds.
    expect(document.querySelector('.readfirst-row[data-field="notes"]')).toBeNull();
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-folded')?.textContent).toContain('Notes')
    );

    // "Select all" adds every optional field. Reveal the (collapsed) Optional box
    // — Notes is now an ADDED row (the normal variant, not the hidden/addable one).
    await clickFieldsMenuItem('Select all');
    await _expandOptionalBox();
    await _testsWaitForText('Notes');
    await waitFor(() =>
      expect(
        document.querySelector('.readfirst-row[data-field="notes"]:not(.readfirst-row-hidden)')
      ).toBeTruthy()
    );

    // "Default fields" drops the user-added optional fields — Notes reverts to a
    // HIDDEN (addable) row in the still-open Optional box (it's always browsable
    // now, just not added).
    await clickFieldsMenuItem('Default fields');
    await waitFor(() =>
      expect(document.querySelector('.readfirst-row-hidden[data-field="notes"]')).toBeTruthy()
    );

    // The delete affordance now lives in the expanded editor's "More" (⋮) menu:
    // re-add Notes, open it, then Remove field via More → the confirm modal →
    // Confirm.
    await clickFieldsMenuItem('Select all');
    await _testsWaitForText('Notes');
    await _testsClickText('Notes');
    // Only Notes is expanded, so the single More (⋮) menu in the DOM is its own.
    // (ReqoreDropdown's trigger isn't a DOM descendant of the row, so don't scope
    // the selector to [data-field].)
    await waitFor(() => expect(document.querySelector('.options-readfirst-more')).toBeTruthy(), {
      timeout: 10000,
    });
    await _testsClickButton({ selector: '.options-readfirst-more' });
    let removeItem: Element | undefined;
    await waitFor(
      () => {
        removeItem = Array.from(document.querySelectorAll('.reqore-menu-item')).find((element) =>
          element.textContent?.includes('Remove field')
        );
        expect(removeItem).toBeTruthy();
      },
      { timeout: 10000 }
    );
    await fireEvent.click(removeItem as Element);
    await _testsClickButton({ label: 'Confirm' });
    // Removing the field reverts it to a HIDDEN (addable) row in the still-open
    // Optional box (it's always browsable now, just no longer added) — and its
    // editor closes.
    await waitFor(() =>
      expect(document.querySelector('.readfirst-row-hidden[data-field="notes"]')).toBeTruthy()
    );
  },
};

// Toolbar ⓘ: a global toggle that reveals every field's short_desc at once,
// without opening each row's info panel by hand.
export const CompactDescriptionsToggle: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form and toggles show-descriptions from the Fields menu — every row picks up its short_desc / desc text under the label.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      host: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Host',
        short_desc: 'The server hostname or IP address',
        preselected: true,
      },
      port: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Port',
        short_desc: 'TCP port to connect on',
        preselected: true,
      },
    } as IOptionsSchema,
    value: {
      host: { type: 'string', value: 'db.local' },
      port: { type: 'string', value: '5432' },
    } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Host');
    // Descriptions are hidden until the toolbar ⓘ is toggled on.
    await _testsWaitForTextToNotExist('The server hostname or IP address');
    await _testsClickButton({ selector: '.options-readfirst-descriptions' });
    // One toggle reveals the short_desc on every field that has one.
    await _testsWaitForText('The server hostname or IP address');
    await _testsWaitForText('TCP port to connect on');

    // Regression: opening a field for INLINE editing must keep its description
    // visible while the global toggle is on — it used to vanish because the
    // inline editor's label dropped the short_desc.
    await _testsClickText('Host');
    await waitFor(
      () =>
        expect(
          document.querySelector(
            '.readfirst-row-editing[data-field="host"] .options-readfirst-label-desc'
          )
        ).toBeTruthy(),
      { timeout: 10000 }
    );
    await _testsWaitForText('The server hostname or IP address');
    // Collapse back to the read row (Done) before toggling descriptions off.
    await _testsClickButton({ selector: '[data-field="host"] .options-readfirst-done' });
    await waitFor(
      () => expect(document.querySelector('.readfirst-row-editing[data-field="host"]')).toBeFalsy(),
      { timeout: 10000 }
    );

    // Toggling off hides them again.
    await _testsClickButton({ selector: '.options-readfirst-descriptions' });
    await _testsWaitForTextToNotExist('The server hostname or IP address');
  },
};

// An open field's description: under the row, as wide as it, never cut.
export const CompactOpenFieldDescriptionRunsUnderTheRow: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with a Delay field whose description is two sentences long, and opens it. The description runs under the open row across its whole width, every word shown, where it was clamped to three lines of a few words in the label column beside the input.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      delay: {
        type: 'int',
        ui_type: 'int',
        display_name: 'Delay',
        short_desc:
          'How long to wait before the transition runs, in seconds, counted from the moment its trigger fires instead of when it was scheduled. Leave it empty to run the transition at once.',
        preselected: true,
      },
    } as IOptionsSchema,
    value: { delay: { type: 'int', value: 30 } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Delay');
    await _testsClickText('30');
    const row = await waitFor(
      () => {
        const element = document.querySelector<HTMLElement>(
          '.readfirst-row-editing[data-field="delay"]'
        );
        expect(element).toBeTruthy();
        return element as HTMLElement;
      },
      { timeout: 10000 }
    );
    const description = await waitFor(() => {
      const element = row.querySelector<HTMLElement>('.options-readfirst-open-desc');
      expect(element).toBeTruthy();
      return element as HTMLElement;
    });
    // under the row: below the editor, not in the label column beside it
    const editor = row.querySelector<HTMLElement>('.options-readfirst-row-editor') as HTMLElement;
    await expect(description.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      editor.getBoundingClientRect().bottom - 1
    );
    // as wide as the row's content, not the label column
    const label = row.querySelector<HTMLElement>('.options-readfirst-label-block') as HTMLElement;
    await expect(description.getBoundingClientRect().width).toBeGreaterThan(
      label.getBoundingClientRect().width * 2
    );
    // every word shown: nothing clamped or cut
    await expect(getComputedStyle(description).webkitLineClamp).not.toBe('3');
    await expect(description.scrollHeight).toBeLessThanOrEqual(description.clientHeight + 1);
    await expect(description.textContent).toContain(
      'Leave it empty to run the transition at once.'
    );
  },
};

export const CompactSearchHidden: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactRequiredOnlyAndSearch`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with searchHidden set — the search input and header search action are hidden from the toolbar.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactFieldsMenuSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async () => {
    await _testsWaitForText('Tags');
    // 'Notes' is an optional, unset field — not listed among the rows (the folded Optional box's line names it).
    expect(document.querySelector('.readfirst-row[data-field="notes"]')).toBeNull();

    // The top search spans hidden fields too: typing 'notes' surfaces it as an
    // add-able row even though it isn't part of the form yet.
    await _testsChangeStringField({
      selector: 'input[placeholder="Filter fields..."]',
      value: 'notes',
    });
    await _testsWaitForText('Notes');
    await waitFor(() =>
      expect(document.querySelector('.readfirst-row-hidden[data-field="notes"]')).toBeTruthy()
    );

    // Rows are keyboard-operable (role=button + Enter): focusing the hidden row
    // and pressing Enter adds the field and opens its inline editor.
    const row = document.querySelector('[data-field="notes"]') as HTMLElement;
    row.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(
      () =>
        expect(
          document.querySelectorAll('.options-readfirst-inline .reqore-textarea').length
        ).toBeGreaterThan(0),
      { timeout: 10000 }
    );
  },
};

// CompactSchema plus several optional fields, so the form is taller and there
// are "additional options" to surface (used to show the sticky add bar).
const CompactScrollableSchema: Record<string, TCompactField> = {
  ...CompactSchema,
  notes: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Notes',
    short_desc: 'Free-form notes',
    group: 'general',
  },
  order_keys: {
    type: 'list',
    ui_type: 'list',
    display_name: 'Order keys',
    short_desc: 'Workflow order keys',
    group: 'general',
  },
  sla_warning: {
    type: 'number',
    ui_type: 'number',
    display_name: 'SLA warning',
    short_desc: 'SLA warning threshold (seconds)',
    group: 'scaling',
  },
  alert_on_error: {
    type: 'bool',
    ui_type: 'bool',
    display_name: 'Alert on error',
    short_desc: 'Raise an alert when the workflow errors',
    group: 'scaling',
  },
};

// Repro for the "r.map is not a function" crash when opening a `list` field with
// no element constraints (e.g. a connection's `oauth2_scopes`) that carries a
// `default` array. Exact shape from the live server's protocol options.
const OAuth2ScopesSchema = {
  name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Name',
    preselected: true,
  },
  oauth2_scopes: {
    type: 'list',
    display_name: 'OAuth2 Scopes',
    short_desc: 'List of OAuth2 scopes to request',
    desc: 'List of OAuth2 scope strings to request',
    default: [
      'https://www.googleapis.com/auth/youtube.force-ssl',
      'https://www.googleapis.com/auth/youtube',
      'email',
      'profile',
      'openid',
    ],
  },
} as any;

export const CompactListYamlField: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with a list option whose value arrives as its own YAML source: the row summarizes the scopes, never the raw source, and opening it shows them as rows the width of the editor’s column beside the field’s name, a scope each.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      ...OAuth2ScopesSchema,
      oauth2_scopes: { ...OAuth2ScopesSchema.oauth2_scopes, preselected: true },
    },
    value: {
      name: { type: 'string', value: 'youtube' },
      // The real shape the IDE hands the field: the list serialized as a YAML
      // string. The read row must SUMMARISE it (not print `%YAML 1.2 --- …`), and
      // opening it must not crash (see __tests__/common.test.ts + readFirst.test.ts).
      oauth2_scopes: {
        type: 'list',
        value:
          '%YAML 1.2\n---\n["https://www.googleapis.com/auth/youtube.force-ssl", "https://www.googleapis.com/auth/youtube.upload", "email", "profile"]\n' as any,
      },
    },
  },
  play: async () => {
    await _testsWaitForText('youtube');
    // The YAML-serialized list reads as a joined summary, never raw source.
    await _testsWaitForText(/youtube\.force-ssl/);
    await expect(document.body.textContent?.includes('%YAML')).toBe(false);
    // Opening the card must not crash on the serialized value (the regression).
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="oauth2_scopes"]') as HTMLElement
    );
    await waitFor(
      () =>
        expect(
          document.querySelector('.options-readfirst-card[data-field="oauth2_scopes"]')
        ).toBeTruthy(),
      { timeout: 10000 }
    );
    // the scopes the source holds, as rows: not one string, and not a row per character
    await waitFor(
      () => {
        const rows = document.querySelectorAll(
          '.options-readfirst-card[data-field="oauth2_scopes"] .array-auto-item'
        );
        expect(rows).toHaveLength(4);
        expect(rows[2].textContent).toContain('email');
      },
      { timeout: 10000 }
    );
    // …each as wide as the editor's column that holds it (beside the name), not as wide as its words
    const card = document.querySelector<HTMLElement>(
      '.options-readfirst-card[data-field="oauth2_scopes"]'
    )!;
    const column = card.querySelector<HTMLElement>(':scope > .options-readfirst-card-body')!;
    const row = card.querySelector<HTMLElement>('.array-auto-item')!;
    await expect(row.getBoundingClientRect().width).toBeGreaterThan(
      column.getBoundingClientRect().width * 0.8
    );
  },
};

// Regression guard: a long unbroken value forced a page h-scrollbar before the
// value column became `minmax(0, 1fr)` + `min-width: 0`; plus the sticky
// completion + search + Fields toolbar.
export const CompactOverflowAndStickyHeader: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with `compactScroll="own"` — the form caps at the host height and scrolls its own body, and its toolbar stays pinned to the top of that body.',
      },
    },
    chromatic: { disable: true },
  },
  // A fixed-height scroll host so the sticky behaviour is observable (and
  // testable) regardless of viewport size.
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div style={{ height: 400, overflow: 'auto' }} data-testid='compact-scroll-host'>
        <StoryComponent />
      </div>
    ),
  ],
  args: {
    compact: true,
    // The opt-in branch: this story is about the form owning its scroll, so it
    // asks for it. The default is `'host'` — see CompactHostOwnedScroll.
    compactScroll: 'own' as const,
    minColumnWidth: '300px',
    options: CompactScrollableSchema,
    groups: CompactGroups,
    value: {
      ...CompactValue,
      notes: {
        type: 'string',
        value:
          'tsrest-youtube://www.googleapis.com/youtube/v3/very/long/path/segment/that/keeps/going/and/going/without/any/spaces/to/break/on',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');
    // (a) The long unbroken value must not force horizontal overflow (the
    // regression was a page-wide h-scrollbar); whether it *visually* truncates
    // depends on the viewport, so assert the invariant parts: the full value is
    // preserved in the hover title and the page gains no horizontal scrollbar.
    const notesCell = document.querySelector(
      '.readfirst-row[data-field="notes"] > :nth-child(2)'
    ) as HTMLElement;
    await expect(notesCell.getAttribute('title')).toContain('tsrest-youtube://');
    await expect(document.body.scrollWidth).toBeLessThanOrEqual(document.body.clientWidth);
    // (b) The completion + search toolbar stays pinned while the form scrolls.
    // The engine owns its scroll body (`.options-readfirst-scroll`, an unpadded
    // box), so it — not the bounding host div — is what scrolls; the sticky
    // toolbar pins flush to its top.
    const scroller = document.querySelector('.options-readfirst-scroll') as HTMLElement;
    scroller.scrollTop = scroller.scrollHeight;
    await waitFor(() => {
      expect(scroller.scrollTop).toBeGreaterThan(0);
      const search = document.querySelector('input[placeholder="Filter fields..."]') as HTMLElement;
      const scrollerTop = scroller.getBoundingClientRect().top;
      expect(search.getBoundingClientRect().top).toBeGreaterThanOrEqual(scrollerTop - 1);
      expect(search.getBoundingClientRect().top).toBeLessThan(scrollerTop + 150);
    });
  },
};

// The default branch of `compactScroll`. Two compact forms inside one scrolling
// host is the shape that exposed this: each form used to cap at the host height
// and scroll its own body, so a page with two of them showed three scrollbars in
// two styles and the reader could not tell which moved what.
export const CompactHostOwnedScroll: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders two compact forms inside one scrolling host. With the default `compactScroll="host"` neither form scrolls itself — the host owns the only scrollbar — and each form\'s toolbar still pins to the top of the host as it scrolls.',
      },
    },
    chromatic: { disable: true },
  },
  // A COLUMN FLEX host with a definite height — the shape real consumers use
  // (qorus-ide's ContentWrapper is exactly this). It matters: a plain block
  // host does not exercise the flex shrink allowance, so the zero-height
  // collapse assertion below cannot fail there and the test would be worthless.
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div
        style={{ height: 400, overflow: 'auto', display: 'flex', flexFlow: 'column' }}
        data-testid='compact-scroll-host'
      >
        <StoryComponent />
        <StoryComponent />
      </div>
    ),
  ],
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactScrollableSchema,
    groups: CompactGroups,
    value: CompactValue,
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');
    const host = document.querySelector('[data-testid="compact-scroll-host"]') as HTMLElement;
    const wraps = Array.from(
      document.querySelectorAll('.options-readfirst-scroll')
    ) as HTMLElement[];
    await expect(wraps.length).toBe(2);

    // (a) No form owns a scroll context — `overflow-x: clip` rather than
    // `hidden` matters here: `hidden` would coerce `overflow-y: visible` back
    // to `auto`, leaving each form a scroll container whose sticky toolbar
    // silently stops pinning to the host.
    for (const wrap of wraps) {
      await expect(getComputedStyle(wrap).overflowY).toBe('visible');
      await expect(wrap.scrollHeight).toBeLessThanOrEqual(wrap.clientHeight + 1);
    }

    // (b) Each form still OCCUPIES its content. Releasing the scroll without
    // also releasing the flex shrink allowance collapses the wrap to zero
    // height: the rows paint outside it, so it looks correct while the host
    // sizes and scrolls to nothing. Assert the box, not just the pixels.
    for (const wrap of wraps) {
      const child = wrap.firstElementChild as HTMLElement;
      await expect(wrap.getBoundingClientRect().height).toBeGreaterThan(0);
      await expect(wrap.getBoundingClientRect().height).toBeCloseTo(
        child.getBoundingClientRect().height,
        0
      );
    }

    // (c) Exactly one element on the page scrolls, and it is the host.
    const scrollers = (Array.from(document.querySelectorAll('*')) as HTMLElement[]).filter(
      (el) =>
        /(auto|scroll)/.test(getComputedStyle(el).overflowY) &&
        el.scrollHeight > el.clientHeight + 4 &&
        el.clientHeight > 80
    );
    await expect(scrollers).toEqual([host]);

    // (d) The toolbar still pins — the guarantee the self-scroll existed for.
    host.scrollTop = 300;
    await waitFor(() => {
      const search = document.querySelector('input[placeholder="Filter fields..."]') as HTMLElement;
      const hostTop = host.getBoundingClientRect().top;
      expect(search.getBoundingClientRect().top).toBeGreaterThanOrEqual(hostTop - 1);
    });
  },
};

// The PADDED twin of CompactHostOwnedScroll. It is a separate story because the
// unpadded one cannot fail for this: `position: sticky; top: 0` resolves against
// a scrollport's CONTENT box, so only a host WITH padding can reveal a toolbar
// pinning below it. Needs reqore >= 0.74.1, which measures that padding and
// compensates the sticky line (reqore#648).
export const CompactHostOwnedScrollPaddedHost: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "The same two compact forms in one scrolling host, but the host carries its own 24px padding. The host still owns the only scrollbar, and each form's toolbar still pins flush to the host's visible top edge rather than below its padding.",
      },
    },
    chromatic: { disable: true },
  },
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div
        style={{
          height: 400,
          overflow: 'auto',
          display: 'flex',
          flexFlow: 'column',
          padding: 24,
        }}
        data-testid='compact-scroll-host'
      >
        <StoryComponent />
        <StoryComponent />
      </div>
    ),
  ],
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactScrollableSchema,
    groups: CompactGroups,
    value: CompactValue,
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');
    const host = document.querySelector('[data-testid="compact-scroll-host"]') as HTMLElement;
    const wraps = Array.from(
      document.querySelectorAll('.options-readfirst-scroll')
    ) as HTMLElement[];
    await expect(wraps.length).toBe(2);

    // Still exactly one scroller, and no form owns one — the padding must not
    // buy a flush toolbar back by handing the scroll to the form.
    for (const wrap of wraps) {
      await expect(getComputedStyle(wrap).overflowY).toBe('visible');
      await expect(wrap.getBoundingClientRect().height).toBeGreaterThan(0);
    }
    const scrollers = (Array.from(document.querySelectorAll('*')) as HTMLElement[]).filter(
      (el) =>
        /(auto|scroll)/.test(getComputedStyle(el).overflowY) &&
        el.scrollHeight > el.clientHeight + 4 &&
        el.clientHeight > 80
    );
    await expect(scrollers).toEqual([host]);

    // The toolbar pins to the host's VISIBLE top edge, not to its padding box.
    // Measure the STICKY ELEMENT — the panel title. The "Filter fields..." input
    // lives inside that header with the readiness line, so it sits lower
    // lower by design; asserting on it measures the header's own internals and
    // says nothing about where the header pinned.
    const stickyHeader = wraps[0].firstElementChild!.querySelector(
      '.reqore-panel-title'
    ) as HTMLElement;
    host.scrollTop = 300;
    await waitFor(() => {
      const line =
        host.getBoundingClientRect().top + (parseFloat(getComputedStyle(host).borderTopWidth) || 0);
      // Two-sided: a `>=` bound passes at +24, which is exactly the bug.
      expect(Math.abs(stickyHeader.getBoundingClientRect().top - line)).toBeLessThanOrEqual(2);
    });
  },
};

// on_change/refetch + has_dependents flow through the same handleValueChange
// as classic — the read-first editor must fire and reset the same way.
export const CompactOnChangeAndDependents: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactEditingShowsDescription`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with dependency chains — editing a parent option resets its dependents and the dependent rows re-render in their fresh state.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      source: {
        type: 'string',
        ui_type: 'long-string',
        display_name: 'Source',
        short_desc: 'Changing this refetches options and resets its dependents',
        has_dependents: true,
        on_change: ['refetch'],
        required: true,
        preselected: true,
      },
      target: {
        type: 'string',
        ui_type: 'long-string',
        display_name: 'Target',
        short_desc: 'Depends on Source',
        depends_on: ['source'],
        required: true,
        preselected: true,
      },
    } as IOptionsSchema,
    value: {
      source: { type: 'long-string', value: 'orders' },
      target: { type: 'long-string', value: 'staging' },
    } as IOptions,
  },
  play: async ({ args }) => {
    // Read-first: both fields show their values as rows.
    await _testsWaitForText('orders');
    await _testsWaitForText('staging');

    // Expand the Source row and change it.
    await _testsClickText('orders');
    await _testsWaitForInputValue('orders', '.options-readfirst-card .reqore-textarea');
    await _testsChangeStringField({
      selector: '.options-readfirst-card .reqore-textarea',
      value: 'invoices',
    });

    // The change must (a) carry the on_change 'refetch' event and (b) reset the
    // dependent 'target' — exactly as in the classic layout.
    await waitFor(() => {
      const calls = (args.onChange as ReturnType<typeof fn>).mock.calls;
      const refetchCall = calls.find((call) => (call[2] as any)?.events?.includes('refetch'));
      expect(refetchCall).toBeTruthy();
      const value = refetchCall![1] as IOptions;
      expect(value?.source?.value).toBe('invoices');
      expect(value?.target?.value).not.toBe('staging');
    });
  },
};

export const CompactRevertAndShowTypes: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form and exercises the per-row revert action alongside the show-types Fields menu toggle.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');

    // Edit Name, then collapse — because it now differs from the loaded value, a
    // per-field revert (↺) appears on the row.
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'changed-name',
    });
    await sleep(300); // settle: let the edit propagate before collapsing
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('changed-name'); // gate

    // Per-field revert restores the loaded value: Revert changes, in the field's ⋯.
    await pickFromTheFieldMenu(
      document.querySelector('.readfirst-row[data-field="name"]')!,
      'options-readfirst-revert'
    );
    await _testsWaitForText('order-fulfilment');
    await _testsWaitForTextToNotExist('changed-name');

    // "Show field types" (Fields menu) annotates each row with its type, in words: not `<string>`
    await clickFieldsMenuItem('Show field types');
    await waitFor(() =>
      expect(
        document.querySelector('[data-field="name"] .options-readfirst-type')?.textContent
      ).toBe('Text')
    );
    expect(document.body.textContent).not.toContain('<string>');

    // Edit again, then the global "Revert all changes" restores everything.
    await _testsClickText('order-fulfilment');
    await _testsWaitForInputValue('order-fulfilment', '.options-readfirst-inline .reqore-textarea');
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'edited-again',
    });
    await sleep(300); // settle
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('edited-again'); // gate

    await clickFieldsMenuItem('Revert all changes');
    await _testsWaitForText('order-fulfilment');
  },
};

// compact parity with the classic story matrix

// The WHOLE `TQorusType` union as a literal catalog grouped by family —
// renderable types show real read-first values; reference/special types are
// documented rows. Keep in sync when a field type is added.
const FieldTypeCatalogGroups: Record<string, IFormEngineGroup> = {
  text: { label: 'Text & string', sort: 0 },
  number: { label: 'Numbers', sort: 1 },
  choice: { label: 'Choice & toggles', sort: 2 },
  structured: { label: 'Structured (list / hash)', sort: 3 },
  visual: { label: 'Color & file', sort: 4 },
  special: { label: 'Any & special', sort: 5 },
  interface: { label: 'Linked workflows and services', sort: 6 },
  chrome: { label: 'Field chrome (icon / image / intent / badge / actions / tags)', sort: 7 },
  info: { label: 'Descriptions & messages', sort: 8 },
  meta: { label: 'Meta (sensitive / rules / defaults)', sort: 9 },
  fieldstack: { label: 'Field stack (merged: byte-size / url / schema-definition)', sort: 10 },
};

/**
 * Expression fields in compact. The read-first row renders the offline DPQL
 * summary of the `{exp,args}` AST (`renderExpressionToText`); drilling in opens
 * the full `ExpressionField` in the card — the Visual builder (catalogue offline
 * via `mockExpressions`) plus the Text/DPQL editor, whose seed + Explain are
 * served by the story language server every story gets. No instance required.
 */
export const CompactExpressions: Story = {
  // chromatic off: ends with the live ExpressionField editor (Text mode) open.
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with an expression-supporting option — the row opens the ExpressionField shell on its Text view, the first of the Text · Visual toggle; Visual shows the builder, and Text the expression again.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    name: 'exprForm',
    compact: true,
    options: {
      condition: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Condition',
        supports_expressions: true,
        expressions: mockExpressions,
      },
    } as unknown as IOptionsSchema,
    value: {
      condition: {
        type: 'string',
        is_expression: true,
        value: {
          exp: '==',
          args: [
            { type: 'string', value: '$local:name' },
            { type: 'string', value: 'John' },
          ],
        },
      },
    } as unknown as IOptions,
  },
  play: async () => {
    // Read-first: the summary of the AST reads as DPQL, through the same
    // rendering the Explain panel and Preview use — the template reference a
    // chip rather than its raw `$local:name` token, the literal as the text it is.
    await waitFor(() => {
      const summary = document.querySelector(
        '.readfirst-row[data-field="condition"] .dpql-rendering'
      );
      expect(summary, 'the collapsed row renders its summary as DPQL').toBeTruthy();
      expect(summary?.textContent).toContain('local: name');
      expect(summary?.textContent).toContain('== "John"');
    });

    // Drill in → the card hosts the ExpressionField, on its Text view (no builder drawn).
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="condition"]') as HTMLElement
    );
    const toggle = (name: string) =>
      Array.from(
        document.querySelectorAll(
          '.options-readfirst-card[data-field="condition"] .expression-field button'
        )
      ).find((b) => b.textContent?.trim() === name) as HTMLElement;
    await waitFor(
      () =>
        expect(
          document.querySelector(
            '.options-readfirst-card[data-field="condition"] .expression-field [data-slate-editor]'
          )
        ).toBeInTheDocument(),
      { timeout: 10000 }
    );
    expect(
      document.querySelector('.options-readfirst-card[data-field="condition"] .expression')
    ).toBeNull();
    // Visual → the builder, which resolves the operator from the offline catalogue.
    await fireEvent.click(toggle('Visual'));
    await waitFor(
      () =>
        expect(
          document.querySelector('.options-readfirst-card[data-field="condition"] .expression')
        ).toBeInTheDocument(),
      { timeout: 10000 }
    );
    // the operation named as the calm look says it (the catalog's name in sentence case)
    await _testsWaitForText(/^logical equals$/i);

    // Text/DPQL tab — seeded from the AST via the mock LSP (dpql/serialize).
    await fireEvent.click(toggle('Text'));
    const card = '.options-readfirst-card[data-field="condition"]';
    // the text is the seeded expression, written by the session once it is ready
    await waitFor(
      () =>
        expect(
          document.querySelector(`${card} .expression-field [data-slate-editor]`)?.textContent
        ).toContain('John'),
      { timeout: 10000 }
    );
    /* The Preview (the server's rendering of the expression) reads exactly as that text, so it is not
       drawn beside it: the field says why (`data-preview="repeats"`). It used to be caught drawn beside
       an EMPTY editor, rendered before the text was seeded - the state that rule is there to prevent. */
    await waitFor(
      () =>
        expect(
          document.querySelector(`${card} .expression-field`)?.getAttribute('data-preview')
        ).toBe('repeats'),
      { timeout: 10000 }
    );
    expect(document.querySelector(`${card} [data-testid="expression-preview"]`)).toBeNull();
    // `$local:name` is the local context's, whose keys are written freely: it is not said to name nothing
    expect(document.querySelector(card)?.textContent ?? '').not.toContain('No template here is called');
  },
};

const langImg = (color: string, letter: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${color}"/><text x="16" y="23" font-size="20" fill="white" text-anchor="middle" font-family="sans-serif">${letter}</text></svg>`
  )}`;

const assertFixedChoiceCanCloseWithoutClearing = async (field: string, expectedLabel: string) => {
  const cardSelector = `.options-readfirst-card[data-field="${field}"]`;
  const rowSelector = `.readfirst-row[data-field="${field}"]`;

  let card: HTMLElement | null = null;
  await waitFor(
    () => {
      card = document.querySelector(cardSelector);
      expect(card).toBeTruthy();
    },
    { timeout: 10000 }
  );

  // The field closes by the words under it (nothing could be typed in a fixed choice, so it says Close field and
  // has no Cancel); Clear value is in its ⋯.
  const closeButton = card!.querySelector(
    '.options-readfirst-edit-foot .options-readfirst-done'
  ) as HTMLElement;
  await expect(closeButton).toHaveTextContent('Close field');
  await expect(card!.querySelector('.options-readfirst-cancel')).toBeNull();
  await fireEvent.click(card!.querySelector('.options-readfirst-field-menu') as HTMLElement);
  const clearItem = await waitFor(() => {
    const item = document.querySelector<HTMLElement>('.reqore-popover-content .options-readfirst-clear');
    expect(item).toBeTruthy();
    return item!;
  });
  // Clearing does not change the value until the Reqore confirmation is
  // accepted; cancelling keeps both the value and expanded editor intact.
  await fireEvent.click(clearItem);
  await waitFor(() => expect(document.querySelector('.reqore-confirmation-modal')).toBeTruthy(), {
    timeout: 10000,
  });
  await expect(document.querySelector('.reqore-confirmation-modal')?.textContent).toContain(
    'Clear value'
  );
  await _testsClickButton({ label: 'Cancel' });
  await waitFor(() => expect(document.querySelector('.reqore-confirmation-modal')).toBeNull());
  await expect(document.querySelector(cardSelector)).toBeTruthy();

  await fireEvent.click(closeButton);
  await waitFor(() => expect(document.querySelector(cardSelector)).toBeNull(), {
    timeout: 10000,
  });

  const row = document.querySelector(rowSelector) as HTMLElement;
  expect(row?.textContent).toContain(expectedLabel);

  // Re-open so the story's visual snapshot still covers the expanded fixed-choice card.
  await fireEvent.click(row);
  await waitFor(() => expect(document.querySelector(cardSelector)).toBeTruthy(), {
    timeout: 10000,
  });
};

/**
 * Enum field with per-value images (the IDE `language` field shape: `type:
 * 'enum'` + `items: [{ value, title, image }]`). Read-first shows the selected
 * value's label + logo on the VALUE side (not the field name); drilling in
 * lists every choice in the radio editor. Regression guard for both: the enum
 * editor previously read only `allowed_values` (empty for `items`), and the
 * value cell never rendered the option image.
 */
export const CompactEnumWithImages: Story = {
  // chromatic off: ends with the radio editor open in the card.
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactEnumRichtextValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with an enum option whose allowed values carry images — the read row shows the image alongside the label and the picker mounts the images in the collection.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    name: 'langForm',
    compact: true,
    options: {
      lang: {
        type: 'enum',
        ui_type: 'enum',
        display_name: 'Language',
        items: [
          { value: 'qore', title: 'Qore', image: langImg('#c0007a', 'Q') },
          { value: 'python', title: 'Python', image: langImg('#3776ab', 'P') },
          { value: 'java', title: 'Java', image: langImg('#e76f00', 'J') },
        ],
      },
    } as unknown as IOptionsSchema,
    value: {
      lang: { type: 'enum', value: 'qore' },
    } as unknown as IOptions,
  },
  play: async () => {
    // Bug 1: read-first shows the selected option's label + its logo on the VALUE
    // side (collapsed — a choice with logos cards rather than splaying inline).
    await waitFor(
      () => {
        const row = document.querySelector('.readfirst-row[data-field="lang"]');
        expect(row?.textContent).toContain('Qore');
        expect(row?.querySelector('.reqore-icon img')).toBeTruthy();
      },
      { timeout: 10000 }
    );

    // Bug 2: drilling in lists every enum choice WITH its logo (the editor was
    // empty before — it only read `allowed_values`, never the IDE `items`).
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="lang"]') as HTMLElement
    );
    await waitFor(
      () => {
        const card = document.querySelector('.options-readfirst-card[data-field="lang"]');
        // labels are title-case in the DOM; the uppercase look is CSS only.
        expect(card?.textContent).toContain('Python');
        expect(card?.textContent).toContain('Java');
        expect(card?.querySelectorAll('.reqore-checkbox img').length).toBeGreaterThan(0);
        // each logo beside its name, evenly laid out, the others gray
        expectPictureChoiceLayout(card as HTMLElement, 'Qore');
      },
      { timeout: 10000 }
    );
    await assertFixedChoiceCanCloseWithoutClearing('lang', 'Qore');
  },
};

/**
 * The REAL IDE `lang` shape: `ui_type: 'enum'` whose values are richtext-wrapped
 * (`{ type: 'richtext', value: 'qore' }`) and `allowed_values` carry per-option
 * images. Regression guard: the editor must dispatch by the schema's `enum`,
 * not the value's `richtext` type — otherwise drilling in shows a rich-text box
 * instead of the language radio.
 */
export const CompactEnumRichtextValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with an enum option whose value is a richtext template — the read row shows the resolved template chip rather than the raw reference.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    name: 'langForm',
    compact: true,
    options: {
      lang: {
        type: 'enum',
        ui_type: 'enum',
        display_name: 'Language',
        required: true,
        default_value: { type: 'richtext', value: 'qore' },
        allowed_values: [
          {
            display_name: 'Qore',
            value: { type: 'richtext', value: 'qore' },
            image: langImg('#c0007a', 'Q'),
          },
          {
            display_name: 'Python',
            value: { type: 'richtext', value: 'python' },
            image: langImg('#3776ab', 'P'),
          },
          {
            display_name: 'Java',
            value: { type: 'richtext', value: 'java' },
            image: langImg('#e76f00', 'J'),
          },
        ],
      },
    } as unknown as IOptionsSchema,
    value: {
      lang: { type: 'richtext', value: 'qore' },
    } as unknown as IOptions,
  },
  play: async () => {
    // Read-first resolves the richtext-wrapped value to its label + logo (Qore is the field's default: an
    // ordinary row).
    await waitFor(
      () => {
        const row = document.querySelector('.readfirst-row[data-field="lang"]');
        expect(row?.textContent).toContain('Qore');
        expect(row?.querySelector('.reqore-icon img')).toBeTruthy();
      },
      { timeout: 10000 }
    );
    // Drill in → the RADIO renders (not a rich-text box) with every language.
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="lang"]') as HTMLElement
    );
    await waitFor(
      () => {
        const card = document.querySelector('.options-readfirst-card[data-field="lang"]');
        expect(card?.textContent).toContain('Python');
        expect(card?.textContent).toContain('Java');
        expect(card?.querySelectorAll('.reqore-checkbox').length).toBeGreaterThan(0);
      },
      { timeout: 10000 }
    );
    await assertFixedChoiceCanCloseWithoutClearing('lang', 'Qore');
  },
};

const expandModeFixture = {
  options: {
    alpha: { type: 'string', ui_type: 'string', display_name: 'Alpha' },
    beta: { type: 'string', ui_type: 'string', display_name: 'Beta' },
  } as unknown as IOptionsSchema,
  value: {
    alpha: { type: 'string', value: 'one' },
    beta: { type: 'string', value: 'two' },
  } as unknown as IOptions,
};
const _isRowOpen = (field: string): boolean =>
  !!document.querySelector(
    `.readfirst-row[data-field="${field}"].readfirst-row-editing, .options-readfirst-card[data-field="${field}"]`
  );

/**
 * `expandMode: 'single'` (the default): opening a second row collapses the
 * first — the accordion model that keeps the read-first list scannable.
 */
export const CompactSingleExpand: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactMultiExpand`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders a compact form with expandMode='single' — opening one row automatically collapses whichever row was open before.",
      },
    },
    chromatic: { disable: true },
  },
  args: { name: 'expandSingle', compact: true, ...expandModeFixture },
  play: async () => {
    await waitFor(
      () => expect(document.querySelector('.readfirst-row[data-field="beta"]')).toBeTruthy(),
      { timeout: 10000 }
    );
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="alpha"]') as HTMLElement
    );
    await waitFor(() => expect(_isRowOpen('alpha')).toBe(true), { timeout: 10000 });
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="beta"]') as HTMLElement
    );
    await waitFor(
      () => {
        expect(_isRowOpen('beta')).toBe(true);
        expect(_isRowOpen('alpha')).toBe(false); // collapsed by opening beta
      },
      { timeout: 10000 }
    );
  },
};

/** `expandMode: 'multi'`: several rows can stay open at once (form-fill flow). */
export const CompactMultiExpand: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a compact form with expandMode='multi' — every opened row stays open until it is explicitly done, so several editors can be on screen at once.",
      },
    },
    chromatic: { disable: true },
  },
  args: { name: 'expandMulti', compact: true, expandMode: 'multi', ...expandModeFixture },
  play: async () => {
    await waitFor(
      () => expect(document.querySelector('.readfirst-row[data-field="beta"]')).toBeTruthy(),
      { timeout: 10000 }
    );
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="alpha"]') as HTMLElement
    );
    await waitFor(() => expect(_isRowOpen('alpha')).toBe(true), { timeout: 10000 });
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="beta"]') as HTMLElement
    );
    await waitFor(
      () => {
        expect(_isRowOpen('beta')).toBe(true);
        expect(_isRowOpen('alpha')).toBe(true); // stays open
      },
      { timeout: 10000 }
    );
  },
};

// A stand-in for a host-injected editor. Qorus-domain types (interface
// selectors, the data-provider browser, …) have no toolkit editor — the IDE
// maps them to its own components via `componentOverrides`. The toolkit
// Storybook has no Qorus backend, so this plain input stands in to demonstrate
// the seam end-to-end rather than faking each domain editor.
const HostProvidedEditor = ({
  value,
  onChange,
  size,
}: {
  value?: unknown;
  onChange?: (value: string) => void;
  size?: TSizes;
}) => (
  <ReqoreInput
    fluid
    size={size}
    icon='PlugLine'
    placeholder='Host-provided editor (injected via componentOverrides)'
    value={typeof value === 'string' ? value : ''}
    onChange={(event: ChangeEvent<HTMLInputElement>) => onChange?.(event.target.value)}
  />
);

export const CompactFieldTypes: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a compact form that exercises the full catalog of ui_type renderers — every type (string, richtext, hash, list, file, color, byte-size, cron, connection, enum, etc.) is present with a representative value. The play leaves the `String` row expanded with its editor focused; the form leaves scrolling to its host (`compactScroll` defaults to `'host'`), so that focus scrolls the page — the captured frame sits mid-form with the toolbar pinned over the rows, not at the top of the form.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    groups: FieldTypeCatalogGroups,
    // The host supplies editors for Qorus-domain types it doesn't ship; the
    // toolkit renders the rest natively. (Demonstrated here for `mapper` and
    // `data-provider` — see HostProvidedEditor.)
    componentOverrides: { mapper: HostProvidedEditor, 'data-provider': HostProvidedEditor },
    options: {
      // Text & string
      text: { type: 'string', ui_type: 'string', display_name: 'String', group: 'text' },
      longText: {
        type: 'string',
        ui_type: 'long-string',
        display_name: 'Long string',
        group: 'text',
      },
      markdownText: {
        type: 'string',
        ui_type: 'markdown',
        display_name: 'Markdown',
        group: 'text',
      },
      richText: { type: 'richtext', ui_type: 'richtext', display_name: 'Rich text', group: 'text' },
      template: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Template (templated string)',
        supports_templates: true,
        group: 'text',
        // the configuration items its host lists: a reference its catalogue does not list is drawn as a warning
        templates: {
          items: [
            {
              label: 'Configuration items',
              items: [{ label: 'Billing URL', value: '$config:billing_url', badge: 'string' }],
            },
          ],
        },
      },
      schedule: { type: 'string', ui_type: 'cron', display_name: 'Cron', group: 'text' },
      when: { type: 'date', ui_type: 'date', display_name: 'Date', group: 'text' },
      endpoint: { type: 'string', ui_type: 'url', display_name: 'URL', group: 'text' },
      payload: { type: 'binary', ui_type: 'binary', display_name: 'Binary', group: 'text' },
      raw: { type: 'data', ui_type: 'data', display_name: 'Data', group: 'text' },
      // Numbers
      count: { type: 'int', ui_type: 'number', display_name: 'Integer', group: 'number' },
      ratio: { type: 'float', ui_type: 'number', display_name: 'Float', group: 'number' },
      amount: { type: 'number', ui_type: 'number', display_name: 'Number', group: 'number' },
      // Choice & toggles
      enabled: { type: 'bool', ui_type: 'bool', display_name: 'Boolean', group: 'choice' },
      language: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Select (allowed_values)',
        group: 'choice',
        allowed_values: [
          { display_name: 'Qore', value: { type: 'string', value: 'qore' }, image: qoreLogo },
          { display_name: 'Python', value: { type: 'string', value: 'python' }, image: pythonLogo },
        ],
      },
      severity: {
        type: 'string',
        ui_type: 'enum',
        display_name: 'Enum (select-string)',
        group: 'choice',
        allowed_values: [
          { display_name: 'Low', value: { type: 'string', value: 'low' } },
          { display_name: 'Medium', value: { type: 'string', value: 'medium' } },
          { display_name: 'High', value: { type: 'string', value: 'high' } },
        ],
      },
      tags: {
        type: 'list',
        ui_type: 'list',
        display_name: 'Multi-select (element_allowed_values)',
        group: 'choice',
        element_allowed_values: [
          { display_name: 'Orders', value: { type: 'string', value: 'orders' } },
          { display_name: 'Batch', value: { type: 'string', value: 'batch' } },
        ],
        element_allowed_values_creatable: false,
      },
      // Structured (list / hash)
      items: { type: 'list', ui_type: 'list', display_name: 'List', group: 'structured' },
      itemsYaml: {
        type: 'list',
        ui_type: 'list',
        display_name: 'List (YAML-serialized)',
        group: 'structured',
      },
      typedItems: {
        type: 'list',
        ui_type: 'list',
        ui_element_type: 'string',
        display_name: 'List (typed elements)',
        group: 'structured',
      },
      config: { type: 'hash', ui_type: 'hash', display_name: 'Hash', group: 'structured' },
      connectionInfo: {
        type: 'hash',
        ui_type: 'hash',
        display_name: 'Hash (structured / arg_schema)',
        group: 'structured',
        arg_schema: {
          host: { type: 'string', display_name: 'Host' },
          port: { type: 'int', display_name: 'Port' },
          secure: { type: 'bool', display_name: 'Secure' },
        },
      },
      // The list counterpart of `connectionInfo`: a list of hashes whose fields
      // are declared. This is the shape the schema preview was built for, and the
      // catalogue was missing it — it covered the described HASH but not the
      // described LIST, which is the case that was actually reported.
      routes: {
        type: 'list',
        ui_type: 'list',
        element_type: 'hash',
        display_name: 'List of hashes (arg_schema)',
        group: 'structured',
        arg_schema: {
          method: {
            type: 'string',
            display_name: 'Method',
            allowed_values: [
              { value: 'get', display_name: 'GET' },
              { value: 'post', display_name: 'POST' },
            ],
          },
          path: { type: 'string', display_name: 'Path' },
          handler: { type: 'string', ui_type: 'code-editor', display_name: 'Handler' },
        },
      },
      freeConfig: {
        type: 'free-hash',
        ui_type: 'free-hash',
        display_name: 'Free hash',
        group: 'structured',
      },
      bigConfig: {
        type: 'hash',
        ui_type: 'hash',
        display_name: 'Hash (many fields)',
        group: 'structured',
      },
      // Color & file
      color: { type: 'rgbcolor', ui_type: 'rgbcolor', display_name: 'Color', group: 'visual' },
      tint: {
        type: 'rgbcolor',
        ui_type: 'rgbcolor',
        display_name: 'Color (with alpha)',
        group: 'visual',
      },
      upload: { type: 'file', ui_type: 'file', display_name: 'File', group: 'visual' },
      // Any & special
      dynamic: { type: 'any', ui_type: 'any', display_name: 'Any', group: 'special' },
      detected: { type: 'auto', ui_type: 'auto', display_name: 'Auto', group: 'special' },
      // Qorus-domain type with no toolkit editor — rendered by the host via
      // componentOverrides (see this story's args), one representative.
      provider: {
        type: 'data-provider',
        ui_type: 'data-provider',
        display_name: 'Data provider',
        group: 'special',
      },
      // Interface references: host-injected selectors via componentOverrides.
      // One representative — the other 17 (workflow/service/job/…) render
      // identically, so the showcase no longer repeats them.
      mapperRef: { type: 'mapper', ui_type: 'mapper', display_name: 'Mapper', group: 'interface' },
      // Field chrome
      // Rows show icon/image + the intent stripe; badge/actions/tags get
      // their room on the expanded edit card (list-typed here so the card
      // opens and shows them).
      chromeIcon: { ...chromeFieldBases.chromeIcon, group: 'chrome' },
      chromeImage: { ...chromeFieldBases.chromeImage, group: 'chrome' },
      chromeIntent: { ...chromeFieldBases.chromeIntent, group: 'chrome' },
      chromeBadge: {
        type: 'list',
        ui_type: 'list',
        display_name: 'With badges (on the card)',
        badge: ['beta', 2],
        group: 'chrome',
      },
      chromeActions: {
        type: 'list',
        ui_type: 'list',
        display_name: 'With actions (on the card)',
        actions: [{ label: 'Test connection', icon: 'PlayLine' }],
        group: 'chrome',
      },
      chromeTags: {
        type: 'list',
        ui_type: 'list',
        display_name: 'With tags (on the card)',
        tags: [{ label: 'advanced' }, { label: 'networking' }],
        group: 'chrome',
      },
      chromeEverything: {
        type: 'list',
        ui_type: 'list',
        display_name: 'Full chrome',
        icon: 'Settings3Line',
        intent: 'info',
        badge: 'beta',
        actions: [{ label: 'Inspect', icon: 'SearchLine' }],
        tags: [{ label: 'demo' }],
        group: 'chrome',
      },
      // Descriptions & messages
      // One capability per row (the catalog idiom); the combined stress story
      // is CompactShowcase. Tier 1 (danger/warning) auto-opens the row's
      // info panel + stripes the edge; Tier 2 (info/success) waits behind ⓘ.
      infoShortDesc: {
        type: 'string',
        ui_type: 'string',
        display_name: 'short_desc (ⓘ under name + hover title)',
        short_desc: 'A one-line summary shown under the field name and in the hover title.',
        group: 'info',
      },
      infoLongDesc: {
        type: 'string',
        ui_type: 'string',
        display_name: 'desc (? help dialog)',
        desc: 'Full **markdown** documentation, opened via the `?` icon.',
        group: 'info',
      },
      infoBothDescs: {
        type: 'string',
        ui_type: 'string',
        display_name: 'short_desc + desc',
        short_desc: 'Summary line shown under the name.',
        desc: 'And the long-form markdown behind the `?`.',
        group: 'info',
      },
      infoMsgCritical: {
        type: 'string',
        ui_type: 'string',
        display_name: 'messages: danger + warning (auto-open)',
        messages: [
          { intent: 'danger', title: 'Broken', content: 'This value fails validation upstream.' },
          { intent: 'warning', content: 'Deprecated — migrate before 2026-09.' },
        ],
        group: 'info',
      },
      infoMsgQuiet: {
        type: 'string',
        ui_type: 'string',
        display_name: 'messages: info + success (behind ⓘ)',
        messages: [
          { intent: 'info', content: 'Requests are signed automatically.' },
          { intent: 'success', content: 'Connection verified.' },
        ],
        group: 'info',
      },
      // Meta
      metaSensitive: { ...metaFieldBases.metaSensitive, group: 'meta' },
      metaRule: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Rule: valid_identifier',
        rules: ['valid_identifier'],
        group: 'meta',
      },
      metaDefault: { ...metaFieldBases.metaDefault, group: 'meta' },
      // Field stack (merged from dpql): the upgraded field types compact now
      // wraps. `url` is already covered above (the `endpoint` row).
      byteSize: {
        type: 'byte-size',
        ui_type: 'byte-size',
        display_name: 'Byte size',
        group: 'fieldstack',
      },
      schemaDef: {
        type: 'hash',
        ui_type: 'schema-definition',
        display_name: 'Schema definition',
        group: 'fieldstack',
      },
      expr: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Expression',
        supports_expressions: true,
        group: 'fieldstack',
      },
      // cast through `unknown`: this set spans the whole TQorusType union, far
      // more ui_types than the IOptionsSchema literal union models, though the
      // engine renders them all at runtime.
    } as unknown as IOptionsSchema,
    value: {
      // Text & string
      text: { type: 'string', value: 'hello' },
      longText: {
        type: 'string',
        value: 'A longer paragraph of text that wraps across more than one line in the editor.',
      },
      markdownText: { type: 'string', value: '# Heading\nSome **bold** text' },
      richText: {
        type: 'richtext',
        value: [{ type: 'paragraph', children: [{ text: 'rich note' }] }],
      },
      template: { type: 'string', value: '$config:billing_url' },
      schedule: { type: 'string', value: '0 0 * * *' },
      when: { type: 'date', value: '2026-06-09' },
      endpoint: { type: 'string', value: 'https://example.com/webhook' },
      payload: { type: 'binary', value: 'DEADBEEF' },
      raw: { type: 'data', value: 'raw-bytes' },
      // Numbers
      count: { type: 'int', value: 42 },
      ratio: { type: 'float', value: 0.75 },
      amount: { type: 'number', value: 7 },
      // Choice & toggles
      enabled: { type: 'bool', value: true },
      language: { type: 'string', value: 'python' },
      severity: { type: 'string', value: 'medium' },
      tags: {
        type: 'list',
        value: [
          { type: 'string', value: 'orders' },
          { type: 'string', value: 'batch' },
        ],
      },
      // Structured
      items: { type: 'list', value: ['a', 'b'] },
      itemsYaml: { type: 'list', value: '%YAML 1.2\n---\n["x", "y", "z"]\n' },
      typedItems: {
        type: 'list',
        value: [
          { type: 'string', value: 'one' },
          { type: 'string', value: 'two' },
        ],
      },
      config: { type: 'hash', value: { region: 'eu', tier: 'gold' } },
      connectionInfo: {
        type: 'hash',
        value: {
          host: { type: 'string', value: 'db.local' },
          port: { type: 'int', value: 5432 },
          secure: { type: 'bool', value: true },
        },
      },
      routes: {
        type: 'list',
        value: [
          // One item complete, one with the optional field unset — the empty
          // state stays exercised rather than being filled in everywhere.
          {
            type: 'hash',
            value: {
              method: 'get',
              path: '/orders',
              handler: 'sub get_orders() {\n    return orders.all();\n}',
            },
          },
          { type: 'hash', value: { method: 'post', path: '/orders' } },
        ],
      },
      freeConfig: { type: 'free-hash', value: '%YAML 1.2\n---\nretries: 3\ntimeout: 30\n' },
      bigConfig: {
        type: 'hash',
        value: {
          region: 'eu-west',
          tier: 'gold',
          retries: 3,
          timeout: 30,
          ssl: true,
          pool_size: 10,
          namespace: 'orders',
          shard: 'a',
          replica: 'r2',
          backoff: 'expo',
        },
      },
      // Color & file
      color: { type: 'rgbcolor', value: { r: 0, g: 0, b: 255, a: 1 } },
      tint: { type: 'rgbcolor', value: { r: 255, g: 0, b: 0, a: 0.5 } },
      upload: { type: 'file', value: { name: 'config.txt', size: 1234, content: 'data' } },
      // Any & special
      dynamic: { type: 'any', value: 'auto-detected' },
      detected: { type: 'auto', value: 7 },
      provider: { type: 'data-provider', value: 'factory/db-connection' },
      // Interface references (one representative; host-injected via overrides)
      mapperRef: { type: 'mapper', value: 'order-to-invoice' },
      // Field chrome
      chromeIcon: { type: 'string', value: 'db.local' },
      chromeImage: { type: 'string', value: 'qorus-app' },
      chromeIntent: { type: 'string', value: 'needs attention' },
      chromeBadge: { type: 'list', value: ['one', 'two'] },
      chromeActions: { type: 'list', value: ['ping'] },
      chromeTags: { type: 'list', value: ['a'] },
      chromeEverything: { type: 'list', value: ['x', 'y'] },
      // Descriptions & messages
      infoShortDesc: { type: 'string', value: 'plain value' },
      infoLongDesc: { type: 'string', value: 'documented value' },
      infoBothDescs: { type: 'string', value: 'fully described value' },
      infoMsgCritical: { type: 'string', value: 'failing value' },
      infoMsgQuiet: { type: 'string', value: 'quiet value' },
      // Meta
      metaSensitive: { type: 'string', value: 'hunter2-token' },
      metaRule: { type: 'string', value: 'valid_name' },
      metaDefault: { type: 'number', value: 30 },
      // Field stack (merged)
      byteSize: { type: 'byte-size', value: '512MiB' },
      schemaDef: { type: 'hash', value: mockPopulatedDefinition as never },
      expr: {
        type: 'string',
        is_expression: true,
        value: {
          exp: '==',
          args: [
            { type: 'string', value: '$local:name' },
            { type: 'string', value: 'John' },
          ],
        },
      } as never,
    } as unknown as IOptions,
  },
  play: async () => {
    // Each type renders a read-first value (no editor mounted yet). Representative
    // assertions across the display behaviours: scalars, Yes/No, allowed-value
    // labels, list joins, richtext flattening, color hex/rgba, filename, and
    // the hash "N fields" summary.
    await _testsWaitForText('hello'); // string
    await _testsWaitForText('Billing URL'); // templated string, by the name its catalogue gives it
    await _testsWaitForText('rich note'); // richtext flattened to plain text
    await _testsWaitForText('https://example.com/webhook'); // url
    await _testsWaitForText('42'); // integer
    await _testsWaitForText('0.75'); // float
    await _testsWaitForText('Yes'); // bool → Yes/No
    await _testsWaitForText('2026-06-09'); // date
    await _testsWaitForText('0 0 * * *'); // cron
    await _testsWaitForText('Python'); // select → allowed_value display label
    await _testsWaitForText('Medium'); // enum → allowed_value display label
    // multi-select joined, labelled the way the picker labels them
    await _testsWaitForText('Orders, Batch');
    await _testsWaitForText('a, b'); // list joined
    await _testsWaitForText('x, y, z'); // YAML-serialized list summarised
    await _testsWaitForText('#0000FF'); // color → uppercase hex
    await _testsWaitForText('rgba(255, 0, 0, 0.5)'); // color with alpha → rgba()
    await _testsWaitForText('config.txt'); // file → filename
    // a file is a gray reference, never blue
    expectGrayChip(document.querySelector('[data-field="upload"] .reqore-tag'), 'the file chip');
    // A hash the schema DESCRIBES needs no count: its preview names every field,
    // so "3 fields" above "Host / Port / Secure" would be the same fact twice.
    // A hash it does not describe keeps the count — the untyped tree beneath it
    // says nothing about what the value means, so the count is the only line
    // that does. Both halves asserted here: the distinction IS the behaviour.
    await _testsWaitForText('2 fields'); // undescribed hash → field count summary
    await _testsWaitForText('Host'); // described hash → its fields, by name
    await _testsWaitForTextToNotExist('3 fields');

    // Described LIST of hashes: numbered items, labels by display_name, and the
    // allowed value read back as its label rather than the stored `get`.
    await _testsWaitForText('Path');
    await _testsWaitForText('/orders');
    await _testsWaitForText('GET');
    // A code sub-field renders AS code, not as a flattened mono line.
    await _testsWaitForText('Handler');
    await _testsWaitForText(/sub get_orders/);
    await _testsWaitForText('order-to-invoice'); // interface reference → raw value

    // Field stack (merged from dpql): byte-size shows its value string; the
    // schema-definition summarises as the schema name (+ table count) rather
    // than a raw hash key-count.
    await _testsWaitForText('512MiB');
    await _testsWaitForText(/example_customer_addresses/);
    // Expression field → read-first shows the offline DPQL summary of the AST
    // as DPQL, with the template reference inside it chipped rather than
    // printed raw.
    await waitFor(() => {
      const summary = document.querySelector('.readfirst-row[data-field="expr"] .dpql-rendering');
      const chip = Array.from(summary?.querySelectorAll('.reqore-tag') ?? []).find((tag) =>
        tag.textContent?.includes('name')
      );
      expect(chip, 'the reference in the summary renders as a chip').toBeTruthy();
      expect(summary?.textContent).toContain('== "John"');
      expect(summary?.textContent).not.toContain('$local:name');
    });
    await expect(document.querySelectorAll('.options-readfirst-card')).toHaveLength(0);

    // A hash renders its read-first preview (the structured tree by default)
    // beneath the row. A short hash shows in full; a tall one clips behind the
    // "Show more" gradient fade (the clipped content stays in the DOM).
    await _testsWaitForText('db.local'); // hash sub-value rendered in the tree
    await _testsWaitForText('Show the whole value'); // the many-field hash clips + fades

    // Field chrome: icon/image render before the label, intent stripes the row,
    // sensitive masks, the default-value note number shows.
    await waitFor(() =>
      expect(
        document.querySelectorAll('[data-field="chromeIcon"] .options-readfirst-row-icon').length +
          document.querySelectorAll('[data-field="chromeImage"] .reqore-icon img').length
      ).toBeGreaterThan(1)
    );
    await waitFor(() => {
      const intentRow = document.querySelector('[data-field="chromeIntent"]') as HTMLElement;
      // Intent stripe = the value surface's left border, fed by --readfirst-stripe.
      expect(intentRow?.style?.getPropertyValue('--readfirst-stripe')).toBeTruthy();
    });
    await _testsWaitForText('••••••');
    await _testsWaitForTextToNotExist('hunter2-token');

    // Descriptions & messages: Tier-1 messages auto-open the row's info panel
    // (visible without interaction); Tier-2 messages wait behind the ⓘ toggle,
    // and a field's short_desc renders UNDER the name when toggled. NB: opening a
    // message panel rebuilds the row's DOM (the info-row wrapper appears) — query
    // fresh nodes per click.
    await _testsWaitForText('This value fails validation upstream.');
    await _testsWaitForText('Deprecated — migrate before 2026-09.');
    // Dedicated schema messages render as panels, visible WITHOUT interaction
    // (the per-row ⓘ is gone — descriptions are revealed by the global toggle or
    // by expanding the field).
    await _testsWaitForText('Requests are signed automatically.');
    await _testsWaitForText('Connection verified.');
    // The global descriptions toggle reveals each field's short_desc under its name.
    await fireEvent.click(document.querySelector('.options-readfirst-descriptions') as HTMLElement);
    await _testsWaitForText(
      'A one-line summary shown under the field name and in the hover title.'
    );
    // A field with a long desc still exposes the ? help affordance.
    await expect(
      document.querySelector('.readfirst-row[data-field="infoLongDesc"] .options-readfirst-help')
    ).toBeTruthy();

    // badge / actions / tags surface on the expanded edit card.
    await _testsClickText('Full chrome');
    await waitFor(
      () =>
        expect(
          document.querySelector('.options-readfirst-card[data-field="chromeEverything"]')
        ).toBeTruthy(),
      { timeout: 10000 }
    );
    await _testsWaitForText('beta'); // badge
    await _testsWaitForText('Inspect'); // action button
    await _testsWaitForText('demo'); // tag
    await _testsClickButton({ selector: '.options-readfirst-done' });

    // Expanding a scalar row mounts the real editor in place (inline row).
    await _testsClickText('hello');
    await waitFor(() => expect(document.querySelector('.options-readfirst-inline')).toBeTruthy(), {
      timeout: 10000,
    });
  },
};

// The catalog with EVERY field open for edit at once (scalars inline, complex
// as cards) — one screen for editor chrome/alignment, and a canary for editors
// that break when mounted together.
// Activate one row per pass, re-querying each time: expanding REBUILDS the
// row's DOM, so captured nodes go stale. Shared by both everything-open stories.
const _compactExpandAllRows = async () => {
  const readRows = () =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '.readfirst-row:not(.readfirst-row-editing):not(.readfirst-row-disabled):not(.readfirst-row-hidden)'
      )
      // An arg_schema field opens a NESTED compact sub-form (recursive compact);
      // its rows live inside the parent's edit card — don't count those as
      // top-level read rows to expand.
    ).filter((r) => !r.closest('.options-readfirst-card'));
  // Generous guard: the catalog has ~70 fields.
  for (let guard = 0; guard < 120; guard++) {
    const remaining = readRows();
    if (!remaining.length) break;
    await fireEvent.click(remaining[0]);
    await waitFor(() => expect(readRows().length).toBeLessThan(remaining.length), {
      timeout: 10000,
    });
  }
  // Everything is open: no read rows remain, and the editor count (inline
  // rows + cards) covers the trimmed catalog (~49 fields).
  await expect(readRows()).toHaveLength(0);
  const editors =
    document.querySelectorAll('.options-readfirst-inline').length +
    document.querySelectorAll('.options-readfirst-card').length;
  await expect(editors).toBeGreaterThan(40);
};

/**
 * The colors of `CompactColorRows`: three stored as a color is, `{ r, g, b, a? }`, and two stored as hex codes,
 * which a stored color is not but which are still drawn.
 */
const COMPACT_COLOUR_VALUES = {
  color: { r: 100, g: 149, b: 237, a: 1 },
  noOpacity: { r: 46, g: 125, b: 50 },
  seeThrough: { r: 255, g: 0, b: 0, a: 0.5 },
  hexObject: { hex: '#7b1fa2' },
  shortHex: { hex: '#f80' },
};

export const CompactColorRows: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form of five colors. Three are stored as a color is, { r, g, b, a? }: cornflower blue { r, g, b, a } (#6495ED), { r, g, b } (#2E7D32) and a see-through { r, g, b, a } (rgba(255, 0, 0, 0.5)). Two are stored as hex codes, which a color is not: { hex } (#7B1FA2) and a three-digit { hex } (#F80). Each row draws its color as ReqraftColorValue does at its compact size - a 12px swatch beside the color written out, on a wash of the color, the swatch named for it - so a color stored the wrong way is still seen; the two hex rows need attention, each saying what is wrong: "A color is stored as its red, green and blue values (r, g, b), not as the hex code “#7b1fa2”."',
      },
    },
  },
  args: {
    compact: true,
    options: {
      color: { type: 'rgbcolor', ui_type: 'rgbcolor', display_name: 'Color' },
      noOpacity: { type: 'rgbcolor', ui_type: 'rgbcolor', display_name: 'Color without opacity' },
      seeThrough: { type: 'rgbcolor', ui_type: 'rgbcolor', display_name: 'See-through color' },
      hexObject: { type: 'rgbcolor', ui_type: 'rgbcolor', display_name: 'Hex code' },
      shortHex: { type: 'rgbcolor', ui_type: 'rgbcolor', display_name: 'Three-digit hex code' },
    },
    value: Object.fromEntries(
      Object.entries(COMPACT_COLOUR_VALUES).map(([name, value]) => [
        name,
        { type: 'rgbcolor', value },
      ])
    ),
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('#6495ED');
    await _testsWaitForText('rgba(255, 0, 0, 0.5)');
    const colors = Array.from(
      canvasElement.querySelectorAll<HTMLElement>('.readfirst-row .reqraft-color-value')
    );
    // in the form's own order
    await expect(colors.map((color) => color.getAttribute('data-color')).sort()).toEqual([
      '#2E7D32',
      '#6495ED',
      '#7B1FA2',
      '#F80',
      'rgba(255, 0, 0, 0.5)',
    ]);
    for (const color of colors) {
      await expect(color).toHaveAttribute('data-size', 'compact');
      const swatch = color.querySelector<HTMLElement>('[role="img"]')!;
      await expect(swatch).toHaveAccessibleName(`Color ${color.getAttribute('data-color')}`);
      await expect(swatch.getBoundingClientRect().width).toBe(12);
    }
    // the two hex codes need attention, each saying what is wrong; the three stored colors do not
    await waitFor(() =>
      expect(canvasElement.textContent).toContain(storedColorProblem(COMPACT_COLOUR_VALUES.hexObject))
    );
    await expect(canvasElement.textContent).toContain(storedColorProblem(COMPACT_COLOUR_VALUES.shortHex));
    await expect(canvasElement.textContent).not.toMatch(/must be a whole number|is missing|opacity \(a\)/i);
  },
};

export const CompactFieldTypesEditing: Story = {
  // chromatic off: every catalog editor mounts live (async) — flaky and snapshot-heavy.
  parameters: {
    // The schema-definition editor, opened with every other, loads its option catalogue.
    mockData: [
      {
        url: storyApiUrl('schemas?action=options'),
        method: 'GET',
        status: 200,
        response: mockSchemaCatalog,
      },
    ],
    docs: {
      description: {
        story:
          'Renders CompactFieldTypes and opens every row — the edit surface for each ui_type mounts; a text input keeps its own clear, and the toggle’s Clear value, in its ⋯, asks first and then leaves Cancel under the field.',
      },
    },
    chromatic: { disable: true },
  },
  // multi: this story expands every row at once (single-open would collapse them).
  //
  // `compactScroll: 'own'` bounds the form's height. With every editor open the
  // document is long, and the play clicks its way down all of them — each click
  // scrolling and hit-testing a taller page. Measured at ~8.5s bounded against
  // ~12.5s unbounded, and this story already spent 17.2s of its 30s budget in
  // CI, so the unbounded cost times it out. Nothing here is about scroll
  // ownership, so bounding it loses no coverage; the default is exercised by
  // CompactHostOwnedScroll.
  args: { ...CompactFieldTypes.args, expandMode: 'multi' as const, compactScroll: 'own' as const },
  play: async () => {
    await _testsWaitForText('hello');
    await _compactExpandAllRows();

    // Clear-value affordance: Clear value is in every field's ⋯; text/number inputs
    // keep ReqoreInput's own ✕ besides, and nothing on the row is a second one.
    const editRow = (field: string) =>
      document.querySelector(`[data-field="${field}"].readfirst-row-editing`)!;

    // A text input relies on its own built-in clear, and nothing on the row adds another.
    await expect(editRow('text').querySelectorAll('.reqore-clear-input-button')).toHaveLength(1);
    await expect(editRow('text').querySelectorAll('.options-readfirst-clear')).toHaveLength(0);

    // The boolean (value: true) has no built-in clear: its ⋯ offers Clear value, and no Revert
    // yet (the value matches the original).
    await expect(editRow('enabled').querySelectorAll('.reqore-clear-input-button')).toHaveLength(0);
    await expect(await fieldMenuOffers(editRow('enabled'), 'options-readfirst-revert')).toBe(false);

    // Clear is destructive: cancelling its Reqore confirmation leaves the
    // value untouched, while confirming empties it.
    await pickFromTheFieldMenu(editRow('enabled'), 'options-readfirst-clear');
    await waitFor(() => expect(document.querySelector('.reqore-confirmation-modal')).toBeTruthy(), {
      timeout: 10000,
    });
    await userEvent.click(
      within(document.querySelector<HTMLElement>('.reqore-confirmation-modal')!).getByRole('button', {
        name: 'Cancel',
      })
    );
    await waitFor(() => expect(document.querySelector('.reqore-confirmation-modal')).toBeNull());
    await expect(await fieldMenuOffers(editRow('enabled'), 'options-readfirst-clear')).toBe(true);

    await pickFromTheFieldMenu(editRow('enabled'), 'options-readfirst-clear');
    let confirmationModal: HTMLElement | null = null;
    await waitFor(
      () => {
        confirmationModal = document.querySelector('.reqore-confirmation-modal');
        expect(confirmationModal).toBeTruthy();
      },
      { timeout: 10000 }
    );
    await userEvent.click(within(confirmationModal!).getByRole('button', { name: 'Clear value' }));
    // The undo of the clear in an OPEN field is Cancel, under it: the field was opened holding its
    // form-load value, so undoing this edit and reverting the field are the same thing and only one
    // is offered. The form-load revert is in the ⋯ only when the field was already modified before
    // it was opened.
    await waitFor(() =>
      expect(editRow('enabled').querySelector('.options-readfirst-edit-foot .options-readfirst-cancel')).toBeInTheDocument()
    );
    await expect(await fieldMenuOffers(editRow('enabled'), 'options-readfirst-clear')).toBe(false);
    await expect(await fieldMenuOffers(editRow('enabled'), 'options-readfirst-revert')).toBe(false);
  },
};

// required_groups linkage: every member shows a PERSISTENT chip — amber "One of"
// while unmet (tap-popover → scroll + flash siblings, hover highlights), flipping
// to a muted-green "Instead of …" / "Covered by <X>" once satisfied. Members live in
// DIFFERENT panels to prove cross-panel linkage.
export const CompactRequiredGroups: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a compact form whose options belong to required_groups — the group's one-of-required indicator appears in the row rail and clears once any member is filled. Hovering a member of the satisfied group lights its members in a neutral wash, not amber.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    groups: {
      general: { label: 'General', sort: 0 },
      connection: { label: 'Connection', sort: 1 },
    },
    options: {
      byUrl: {
        type: 'string',
        ui_type: 'string',
        display_name: 'By URL',
        required_groups: ['target'],
        preselected: true,
        group: 'general',
      },
      byHost: {
        type: 'string',
        ui_type: 'string',
        display_name: 'By host',
        required_groups: ['target'],
        preselected: true,
        group: 'connection',
      },
      byFile: {
        type: 'string',
        ui_type: 'string',
        display_name: 'By file',
        required_groups: ['target'],
        preselected: true,
        group: 'connection',
      },
    } as IOptionsSchema,
    value: {} as IOptions,
  },
  play: async () => {
    // All three members show the required placeholder, and the line has one to fill in. The two
    // contiguous members (byHost/byFile in Connection) cluster into a rail, which
    // carries the grouping in place of a chip; only the lone member (byUrl in
    // General) keeps a "One of" chip — so exactly one chip, not three.
    await _testsWaitForTextsCount('—', undefined, 3);
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-completion')?.textContent).toContain(
        'to fill in'
      )
    );
    await _testsWaitForTextsCount('One of', undefined, 1);

    // The chip is a ReqoreDropdown listing the siblings; selecting one flashes
    // its row (cross-panel: byUrl sits in General, byHost in Connection).
    const groupSelector = document.querySelector(
      '.readfirst-row[data-field="byUrl"] .options-readfirst-required-group'
    ) as HTMLElement;
    // userEvent keeps the dropdown popover open (fireEvent's synthetic click
    // closes it via the outside-click handler in the Vitest browser).
    await userEvent.click(groupSelector);
    const memberEntry = await waitFor(
      () => {
        const item = Array.from(document.querySelectorAll('.reqore-menu-item')).find((element) =>
          element.textContent?.includes('By host')
        ) as HTMLElement;
        expect(item).toBeTruthy();
        return item;
      },
      { timeout: 10000 }
    );
    await userEvent.click(memberEntry);
    await waitFor(
      () =>
        expect(
          document
            .querySelector('.readfirst-row[data-field="byHost"]')
            ?.className.includes('readfirst-row-flash')
        ).toBe(true),
      { timeout: 10000 }
    );

    // Setting one member: expand it, type a value, collapse — its value shows.
    await _testsClickText('By URL');
    await waitFor(
      () =>
        expect(document.querySelector('.options-readfirst-inline .reqore-textarea')).toBeTruthy(),
      { timeout: 10000 }
    );
    // Capture the editor node BEFORE the value lands. Satisfying the group clears
    // byUrl's required message → infoBlock flips to null; the editing row's wrapper
    // must stay stable so this SAME node survives the transition. A remount here is
    // what used to steal focus mid-type (regression guard).
    const editorBeforeSatisfy = document.querySelector(
      '.options-readfirst-inline .reqore-textarea'
    );
    await _testsChangeStringField({
      selector: '.options-readfirst-inline .reqore-textarea',
      value: 'https://example.com',
    });
    await sleep(300);
    expect(document.contains(editorBeforeSatisfy)).toBe(true);
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await _testsWaitForText('https://example.com');

    // One fulfilled member satisfies the group → everything required is set.
    // Once satisfied: the filled member keeps a chip saying what it is set instead of; the
    // empty siblings show their "Covered by 'By URL'" note INLINE (not a chip), and no "One of"
    // remains. So exactly one required-group chip stays (the coverer's).
    await _testsWaitForText('Everything required is set');
    await _testsWaitForTextsCount('Covered by “By URL”', undefined, 2);
    await _testsWaitForText('Instead of 2 others');
    await _testsWaitForTextToNotExist('One of');
    await expect(document.querySelectorAll('.options-readfirst-required-group')).toHaveLength(1);

    // A satisfied group under the pointer lights its members in the text color's wash, as a hovered row is lit:
    // not amber, which says the group still needs something
    await userEvent.hover(document.querySelector<HTMLElement>('.readfirst-row[data-field="byHost"]')!);
    const lit = await waitFor(() => {
      const rows = Array.from(
        document.querySelectorAll<HTMLElement>('.readfirst-row-group-highlight')
      );
      expect(rows.length).toBeGreaterThan(0);
      return rows;
    });
    for (const row of lit) {
      const [r, g, b] = channelsOf(getComputedStyle(row).backgroundColor);
      // a grey: its channels within a few steps of each other
      await expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(6);
    }
    await userEvent.unhover(lit[0]);
  },
};

export const TheFieldThatCoversItsGroupSaysWhatItReplaces: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with a one-of group of two fields in different sections, one of them set. The set field says what it is set instead of, by name: Instead of “Webhook URL”.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    groups: {
      general: { label: 'General', sort: 0 },
      advanced: { label: 'Advanced', sort: 1 },
    },
    options: {
      connection: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Connection',
        required_groups: ['target'],
        preselected: true,
        group: 'general',
      },
      webhookUrl: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Webhook URL',
        required_groups: ['target'],
        preselected: true,
        group: 'advanced',
      },
    } as IOptionsSchema,
    value: { connection: { type: 'string', value: 'discord-alerts' } } as unknown as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Instead of “Webhook URL”');
    const chip = document.querySelector<HTMLElement>(
      '.readfirst-row[data-field="connection"] .options-readfirst-required-group'
    );
    await expect(chip?.textContent).toContain('Instead of “Webhook URL”');
    await _testsWaitForText('Covered by “Connection”');
    await _testsWaitForTextToNotExist('Covers');
  },
};

// compact mirrors of the classic dependency × required-group stories

// Compact members must be listed to be visible (classic shows every option).
const CompactRequiredGroupMembers = Object.fromEntries(
  Object.entries(TestOptionsWithRequiredGroups).map(([name, schema]) => [
    name,
    { ...schema, preselected: true },
  ])
) as IOptionsSchema;

// Helper: type into an open compact card's richtext editor (the classic
// _testsChangeRichText helper targets div.system-option, which compact cards
// don't have). Mirrors that helper's double click + generous sleeps: a single
// quick click leaves the Slate editor without an internal selection in the
// headless test-runner and every keystroke is silently dropped.
const _compactTypeIntoCardRichText = async (field: string, value: string) => {
  const editor = document.querySelector(
    `.options-readfirst-card[data-field="${field}"] [contenteditable="true"]`
  ) as HTMLElement;
  await editor.scrollIntoView();
  await sleep(500);
  await userEvent.click(editor);
  await sleep(500);
  await userEvent.click(editor);
  await sleep(500);
  await userEvent.keyboard(value);
  await sleep(500);
};

/** A compact form's row for an option, when the form shows it. */
const compactRow = (field: string) => document.querySelector(`.readfirst-row[data-field="${field}"]`);

// Mirror of `OptionDependsOnOptionOrAnotherOption`: an ANY-OF dependency (`[[a, b]]`) leaves the row out of the
// form; fulfilling EITHER brings it in (and flashes it).
export const CompactOptionDependsOnOptionOrAnotherOption: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactOptionDependsOnOptionInRequiredGroup`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with an option that depends on A OR B: it is not in the form until either holds a value (a field that cannot be used yet is left out, not shown waiting). Filling B brings it in; taking B\'s value back leaves it out again.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      ...CompactRequiredGroupMembers,
      RequiredOption6: {
        type: 'richtext',
        ui_type: 'richtext',
        display_name: 'Required Option 6',
        desc: 'I depend on RequiredOption2 OR RequiredOption5',
        depends_on: [['RequiredOption2', 'RequiredOption5']],
        required: true,
        preselected: true,
      },
    } as IOptionsSchema,
    value: {} as IOptions,
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('Required Option 5');
    // neither holds a value: Required Option 6 is not in the form
    await expect(compactRow('RequiredOption6')).toBeNull();

    // Fulfilling EITHER side of the any-of brings the dependent row in.
    await _testsClickText('Required Option 5');
    await waitFor(
      () =>
        expect(
          document.querySelector('.options-readfirst-card[data-field="RequiredOption5"]')
        ).toBeTruthy(),
      { timeout: 10000 }
    );
    await _compactTypeIntoCardRichText('RequiredOption5', 'ok');
    // The change is LIVE (debounced): the row appears while the card is still open.
    await waitFor(() => expect(compactRow('RequiredOption6')).toBeTruthy(), { timeout: 10000 });
    await _testsClickButton({ selector: '.options-readfirst-done' });
    await waitFor(() => expect(compactRow('RequiredOption6')).toBeTruthy(), { timeout: 10000 });

    // Settle to a deterministic snapshot: revert the fulfilling edit, which leaves the dependent out again.
    await pickFromTheFieldMenu(
      document.querySelector('.readfirst-row[data-field="RequiredOption5"]')!,
      'options-readfirst-revert'
    );
    await waitFor(() => expect(compactRow('RequiredOption6')).toBeNull());
    // each member's asterisk on its name's line, and its (?) at the column's right edge
    expectLabelChromeInPlace(canvasElement);
  },
};

// The dependency targets a required-group MEMBER: fulfilling it brings the dependent row in AND satisfies the
// group - both linkage systems on one form.
export const CompactOptionDependsOnOptionInRequiredGroup: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with an option that depends on a required-group member: it is not in the form until the required-group option holds a value, and filling it brings the row in and satisfies the group. Reverted, the group someone has been to says what it needs on all four members, in amber, and their section reads Needs attention; the other group, which nobody has been to, says nothing yet, and the readiness line counts the section in its own words, "5 need attention".',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      ...CompactRequiredGroupMembers,
      RequiredOption6: {
        type: 'string',
        ui_type: 'richtext',
        display_name: 'Required Option 6',
        desc: 'I depend on RequiredOption2',
        depends_on: ['RequiredOption2'],
        required: true,
        preselected: true,
      },
    } as IOptionsSchema,
    value: {} as IOptions,
  },
  play: async ({ canvasElement }) => {
    // the group's chips are on its members; the dependent is not in the form
    await _testsWaitForText('One of');
    await expect(compactRow('RequiredOption6')).toBeNull();
    /* a member's help is on its name's line, in a narrow label column too: inline after the name, the button went
       to a line of its own and made each row a line taller */
    const member = compactRow('RequiredOption1') as HTMLElement;
    expect(
      onTheNamesLine(
        member,
        'Required Option 1',
        member.querySelector('.options-readfirst-help') as HTMLElement
      ),
      "the help on its name's line"
    ).toBe(true);

    // Fulfil the group member: the dependent row comes in...
    await _testsClickText('Required Option 2');
    await waitFor(
      () =>
        expect(
          document.querySelector('.options-readfirst-card[data-field="RequiredOption2"]')
        ).toBeTruthy(),
      { timeout: 10000 }
    );
    await _compactTypeIntoCardRichText('RequiredOption2', 'I have value');
    // The live (debounced) change can land seconds after the last keystroke under test-runner load - give it
    // the suite-standard 10s.
    await waitFor(() => expect(compactRow('RequiredOption6')).toBeTruthy(), { timeout: 10000 });
    await _testsClickButton({ selector: '.options-readfirst-done' });

    // ...and the required group is satisfied: empty siblings' chips explain why.
    await _testsWaitForText('Covered by “Required Option 2”');

    // Settle to a deterministic snapshot: revert the fulfilling edit, which leaves the dependent out again.
    await pickFromTheFieldMenu(
      document.querySelector('.readfirst-row[data-field="RequiredOption2"]')!,
      'options-readfirst-revert'
    );
    await waitFor(() => expect(compactRow('RequiredOption6')).toBeNull());
    // each member's asterisk on its name's line, and its (?) at the column's right edge
    expectLabelChromeInPlace(canvasElement);

    /* The readiness line and the rows agree: a person has been to the group of options 1-4 (to
       Option 2), so all four say what it needs in amber, and their section reads "Needs attention". Option 5's other
       group nobody has been to says nothing yet, quietly; it is in that section too, and the line counts the section
       in its own words: 5 need attention. */
    const said = (field: string) =>
      compactRow(field)?.querySelector<HTMLElement>('.options-readfirst-valuetext') ?? null;
    const amber = (element: HTMLElement) => {
      const [r, , b] = (getComputedStyle(element).color.match(/[\d.]+/g) || []).map(Number);
      return r - b > 40;
    };
    await waitFor(() => {
      const line = document.querySelector('.options-readfirst-completion')?.textContent ?? '';
      expect(line).toMatch(/^5 need attention →/);
      expect(line).not.toContain('to fill in');
    });
    const members = ['RequiredOption1', 'RequiredOption2', 'RequiredOption3', 'RequiredOption4'];
    for (const field of members) {
      expect(said(field)?.textContent).toBe('One of these · add a value');
    }
    expect(members.filter((field) => amber(said(field)!))).toEqual(members);
    expect(said('RequiredOption5')?.textContent).toBe('—');
    expect(amber(said('RequiredOption5')!)).toBe(false);
  },
};

// A field whose dependency stops holding while it holds a value: hidden, its value kept, and said.
export const HiddenFieldKeepsItsValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form whose scheme is Permissive, with a Redirect URL saved while it was Cookie, and a Port that is not a number. Both apply to the Cookie scheme alone, so neither is in the form. Their values are kept, not dropped silently: the form says so in a note, and that the port is not valid; neither holds the form back, as neither applies.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      scheme: {
        type: 'string',
        display_name: 'Scheme',
        preselected: true,
        allowed_values: [
          { display_name: 'Permissive', value: { type: 'string', value: 'permissive' } },
          { display_name: 'Cookie', value: { type: 'string', value: 'cookie' } },
        ],
      },
      redirect_url: { type: 'string', display_name: 'Redirect URL', depends_on: ['scheme=cookie'] },
      port: { type: 'int', display_name: 'Port', depends_on: ['scheme=cookie'] },
    } as IOptionsSchema,
    value: {
      scheme: { type: 'string', value: 'permissive' },
      redirect_url: { type: 'string', value: 'https://example.com/login' },
      port: { type: 'int', value: 'eighty' },
    } as IOptions,
  },
  play: async () => {
    const note = (field: string) =>
      document.querySelector(`.form-hidden-field-notes [data-field-hidden="${field}"]`);
    await waitFor(() => expect(note('redirect_url')).toBeTruthy(), { timeout: 10000 });
    await expect(note('redirect_url')?.textContent).toBe(
      '"Redirect URL" is hidden until it applies ("Scheme" must be "Cookie"). Its value is kept, and not used until then.'
    );
    await expect(note('port')?.textContent).toMatch(
      /^"Port" is hidden until it applies \("Scheme" must be "Cookie"\)\. Its value is kept, but it is not valid: /
    );
    await expect(compactRow('redirect_url')).toBeNull();
    await expect(compactRow('port')).toBeNull();
  },
};

// An `any`-typed option shows its value and expands to the type-aware editor.
export const CompactAnyType: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with any-typed options — the read rows summarize the current value and the editor lets the operator pick the concrete type through the More menu.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      dynamic: { type: 'any', ui_type: 'any', display_name: 'Dynamic', preselected: true },
    } as IOptionsSchema,
    value: { dynamic: { type: 'string', value: 'flexible' } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('flexible');
    await _testsClickText('flexible');
    await waitFor(() => expect(document.querySelector('.options-readfirst-card')).toBeTruthy(), {
      timeout: 10000,
    });
  },
};

// A schema-level `readonly` field whose value differs from its default is fixed
// back to the default (engine `fixOptions`); the read row shows the default.
export const CompactReadonlyDefaultFix: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with a read-only option whose value differs from default_value — the value auto-corrects to the default at mount without the wrong value ever rendering.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      fixed: {
        type: 'number',
        ui_type: 'number',
        display_name: 'Fixed',
        readonly: true,
        default_value: { type: 'number', value: 123 },
        preselected: true,
      },
    } as IOptionsSchema,
    value: { fixed: { type: 'number', value: 999 } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('123');
    await _testsWaitForTextToNotExist('999');
  },
};

// Values for options that aren't in the schema are filtered out, not rendered.
export const CompactNonExistentFiltered: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders a compact form with a value carrying an extra field that isn't in the schema — the extra field is filtered out and no row is rendered for it.",
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      real: { type: 'string', ui_type: 'string', display_name: 'Real', preselected: true },
    } as IOptionsSchema,
    value: {
      real: { type: 'string', value: 'shown' },
      ghost: { type: 'string', value: 'should-not-show' },
    } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('shown');
    await _testsWaitForTextToNotExist('should-not-show');
  },
};

// A field with a long `desc` shows a help affordance that opens the help dialog.
export const CompactHelpDialog: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a compact form and clicks a row's Help action — the help dialog opens with the option's long-form description, drawn as markdown (bold words, code).",
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      helped: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Helped',
        short_desc: 'Short description',
        desc: 'A longer **help** description shown in the dialog, with `code` in it.',
        preselected: true,
      },
    } as IOptionsSchema,
    value: { helped: { type: 'string', value: 'value' } } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('Helped');
    // Clicking the row's help affordance opens the help dialog with the long desc.
    await fireEvent.click(document.querySelector('.options-readfirst-help')!);
    // the description is markdown, drawn as such: bold words and code, not asterisks and backticks
    await waitFor(() => {
      const bold = Array.from(document.querySelectorAll('strong, b')).find(
        (element) => element.textContent === 'help'
      );
      expect(bold).toBeTruthy();
      expect(
        Array.from(document.querySelectorAll('code')).some((element) => element.textContent === 'code')
      ).toBe(true);
      expect(document.body.textContent).not.toContain('**help**');
    });
  },
};

// Read-first rendering is render-stable — it doesn't emit a storm of onChanges.
export const CompactDoesNotCauseInfiniteRerenders: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with a refetch-triggering parent and a list-of-hash dependent — mounting and interacting with the form does not trigger runaway re-renders.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
  },
  play: async ({ args }) => {
    await _testsWaitForText('order-fulfilment');
    await sleep(800); // settle — let any render loop manifest
    const calls = (args.onChange as ReturnType<typeof fn>).mock.calls.length;
    expect(calls).toBeLessThan(10);
  },
};

// optionsLoader (async, transport-agnostic schema source)

// Resolve the schema after a short delay so the skeleton/loading state is
// genuinely exercised before the rows render.
const loadCompactSchemaAsync = (): Promise<IQorusFormSchema> =>
  new Promise((resolve) => setTimeout(() => resolve(CompactSchema as IQorusFormSchema), 60));

// Compact engine with NO `options` prop — the engine fetches the schema itself
// via `optionsLoader`, owning the loading lifecycle, then renders read-first.
// Snapshot disabled: once resolved this looks like any other compact form, so
// the story earns its keep through the play test (the resolve path), not a
// snapshot — the loading state has its own story below.
export const CompactOptionsLoader: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form whose options are fetched via a url — the loader skeleton is shown until the schema resolves, then the compact rows mount.',
      },
    },
    chromatic: { disable: true },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    value: CompactValue,
    groups: CompactGroups,
    optionsLoader: loadCompactSchemaAsync,
  },
  play: async ({ args }) => {
    // Rows appear only after the async load resolves, and `onOptionsLoaded`
    // fires with the loaded schema.
    await _testsWaitForText('Name');
    await waitFor(() => expect(args.onOptionsLoaded).toHaveBeenCalled());
  },
};

// A rejected load surfaces the engine's error state instead of the form.
export const CompactOptionsLoaderError: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form whose options fetch fails — the loader resolves into an error message rather than crashing.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    value: CompactValue,
    groups: CompactGroups,
    optionsLoader: () =>
      new Promise<IQorusFormSchema>((_resolve, reject) =>
        setTimeout(() => reject(new Error('Could not load options from the server')), 60)
      ),
  },
  play: async () => {
    await _testsWaitForText('Could not load options from the server');
  },
};

// The loading state of `optionsLoader`. The loader never resolves, so the engine
// stays in its skeleton gate — this is what the story name promises (a loader),
// and the snapshot Chromatic captures. The resolve path (load → form →
// `onOptionsLoaded`) is exercised by `CompactOptionsLoader` above.
export const OptionsLoader: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the classic FormEngine whose options are fetched via a url — the loader is shown until the schema resolves.',
      },
    },
  },
  args: {
    minColumnWidth: '300px',
    value: CompactValue,
    optionsLoader: () => new Promise<IQorusFormSchema>(() => undefined),
  },
  play: async ({ canvasElement }) => {
    // The skeleton is shown and the form rows never render.
    await waitFor(() =>
      expect(canvasElement.querySelector('.options-loading-skeleton')).toBeInTheDocument()
    );
    await expect(canvasElement.querySelector('.readfirst-row')).not.toBeInTheDocument();
  },
};

// The decided "stripe-expand" info display (design/COMPACT_INFO_DISPLAY.md,
// 2026-06-11): intent stripe on Tier-1 rows + a per-row expandable panel
// (auto-open on Tier 1, ⓘ otherwise). Stress fields on top of the Basic fixture.

const INFO_STRESS_OPTIONS = {
  apiEndpoint: {
    type: 'string',
    ui_type: 'string',
    display_name: 'API endpoint',
    short_desc:
      'The upstream REST endpoint this service calls; supports environment templates and is validated against the allow-list on save.',
    preselected: true,
    messages: [
      {
        intent: 'warning',
        title: 'Deprecation',
        content: 'v1 endpoints are deprecated — migrate to /v2 before 2026-09.',
      },
      { intent: 'info', content: 'Requests are signed automatically.' },
    ],
  },
  // field chrome, so the display is exercised with it present
  chromeIcon: { ...chromeFieldBases.chromeIcon, preselected: true },
  chromeImage: { ...chromeFieldBases.chromeImage, preselected: true },
  // Schema intent AND a warning message on one field — the schema stripe and
  // the message-severity stripe interact (message wins).
  chromeIntent: {
    ...chromeFieldBases.chromeIntent,
    display_name: 'With intent (danger) + message',
    preselected: true,
    messages: [{ intent: 'warning', content: 'This field also carries a warning message.' }],
  },
  chromeCard: {
    type: 'list',
    ui_type: 'list',
    display_name: 'Full chrome (card)',
    icon: 'Settings3Line',
    badge: 'beta',
    actions: [{ label: 'Inspect', icon: 'SearchLine' }],
    tags: [{ label: 'demo' }],
    preselected: true,
  },
  // required-group pair: "One of" chips + covered-by notes coexist with the
  // info affordances
  authToken: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Auth token',
    required_groups: ['auth'],
    preselected: true,
  },
  authCertFile: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Auth cert file',
    required_groups: ['auth'],
    preselected: true,
  },
  // meta
  metaSensitive: { ...metaFieldBases.metaSensitive, preselected: true },
  metaDefault: { ...metaFieldBases.metaDefault, preselected: true },
} as unknown as IOptionsSchema;

// Every option carries a short_desc AND a (markdown) desc — full description
// coverage is the worst case for crowding. Existing fixture descriptions are
// kept; only missing ones are filled in.
const withFullDescriptions = (schema: IOptionsSchema): IOptionsSchema =>
  Object.fromEntries(
    Object.entries(schema).map(([name, option]) => {
      const label = ((option as { display_name?: string }).display_name || name).toLowerCase();
      return [
        name,
        {
          ...(option as object),
          short_desc:
            (option as { short_desc?: string }).short_desc ||
            `Configures ${label} — affects how the interface behaves at runtime.`,
          desc:
            (option as { desc?: string }).desc ||
            `Detailed documentation for **${label}**.\n\nSupports markdown:\n\n- when to set it\n- what the default does\n- related fields and \`templates\``,
        },
      ];
    })
  ) as IOptionsSchema;

const infoDisplayArgs = {
  compact: true,
  minColumnWidth: '300px',
  options: withFullDescriptions({ ...getOptions(), ...INFO_STRESS_OPTIONS } as IOptionsSchema),
  value: {
    ...basicFormValue,
    apiEndpoint: { type: 'string', value: 'https://api.example.com/v1' },
    chromeIcon: { type: 'string', value: 'db.local' },
    chromeImage: { type: 'string', value: 'qorus-app' },
    chromeIntent: { type: 'string', value: 'needs attention' },
    chromeCard: { type: 'list', value: ['x', 'y'] },
    metaSensitive: { type: 'string', value: 'hunter2-token' },
    metaDefault: { type: 'number', value: 30 },
  } as IOptions,
};

// The flagship "real form" story: the Basic fixture + stress fields with full
// descriptions — how compact mode looks and feels in actual use.
export const CompactShowcase: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the flagship compact-mode showcase — the Basic fixture plus every stress field type across a real-form layout, used as the compact-mode reference screenshot.',
      },
    },
  },
  args: infoDisplayArgs,
  play: async () => {
    await _testsWaitForText('API endpoint');
    // Tier-1 panels auto-open: the warning is visible without any interaction.
    await _testsWaitForText('v1 endpoints are deprecated — migrate to /v2 before 2026-09.');
    await expect(document.querySelectorAll('.options-readfirst-info-panel').length).toBeGreaterThan(
      0
    );
    // A field whose dependency does not hold is not in the form: no row, in any box.
    await expect(document.querySelector('[data-field="optionWithShortDescription"]')).toBeNull();
    // ONE info mechanism: no subtitle lines, no badge — just the panel + ⓘ.
    await expect(document.querySelectorAll('.options-readfirst-subtitle')).toHaveLength(0);
    await expect(document.querySelectorAll('.options-readfirst-info-badge')).toHaveLength(0);

    // Field chrome coexists: icon/logo before labels, the schema-intent row
    // striped, sensitive masked, the intent field's own warning auto-open.
    await expect(
      document.querySelector('[data-field="chromeIcon"] .options-readfirst-row-icon')
    ).toBeTruthy();
    await expect(
      document.querySelector('[data-field="chromeImage"] .reqore-icon img')
    ).toBeTruthy();
    await waitFor(() => {
      // The intent stripe rides the value surface's left border, fed by
      // --readfirst-stripe on the field's BLOCK root. Schema messages now render
      // inside the value cell, so the block root is the row itself.
      const intentRow = document.querySelector(
        '.readfirst-row[data-field="chromeIntent"]'
      ) as HTMLElement;
      expect(intentRow?.style?.getPropertyValue('--readfirst-stripe')).toBeTruthy();
    });
    await _testsWaitForText('••••••');
    await _testsWaitForText('This field also carries a warning message.');
    // The unmet auth one-of group (authToken/authCertFile) renders the
    // "One of the below is required" cluster box, saying so in words.
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-required-cluster')?.textContent).toContain(
        'One of the below is required'
      )
    );

    // Schema message panels render inside the value cell of the row itself,
    // directly beneath the value.
    const infoPanel = (field: string) =>
      document.querySelector(`.readfirst-row[data-field="${field}"] .options-readfirst-info-panel`);

    // Default-value notes and validation/dependency hints now render as a compact
    // INLINE reason (no ⓘ, no panel) — visible without any interaction.
    await _testsWaitForText('Default: thirty — Falls back to 30 seconds when unset.');
    // Dedicated schema messages stay prominent PANELS, also always visible.
    await expect(infoPanel('apiEndpoint')).toBeTruthy();
    await _testsWaitForText('v1 endpoints are deprecated — migrate to /v2 before 2026-09.');

    // short_desc renders UNDER the field name when the global descriptions toggle
    // is engaged (the per-row ⓘ is gone).
    const labelDesc = (field: string) =>
      document.querySelector(`.readfirst-row[data-field="${field}"] .options-readfirst-label-desc`);
    await expect(labelDesc('chromeIcon')).toBeNull();
    await fireEvent.click(document.querySelector('.options-readfirst-descriptions') as HTMLElement);
    await waitFor(() => expect(labelDesc('chromeIcon')).toBeTruthy());
  },
};

// The same stress form in a 360 px container — stacked rows, panels full-width.
export const CompactShowcaseMobile: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the compact showcase at a ~390px mobile viewport — the compact rows collapse into a single-column stack.',
      },
    },
  },
  args: infoDisplayArgs,
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div style={{ maxWidth: 360, margin: '0 auto', border: '1px dashed #ffffff22' }}>
        <StoryComponent />
      </div>
    ),
  ],
  play: async () => {
    await _testsWaitForText('API endpoint');
    await _testsWaitForText('v1 endpoints are deprecated — migrate to /v2 before 2026-09.');
  },
};

// Required-group "connection rails": members of a one-of group are pulled into a
// contiguous cluster joined by a rail, each with a status node. A 2-member
// credential pair (one provided → green node + Provided badge) and a 4-member
// notification group (none set → violet, pending).
export const CompactRequiredGroupRails: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactFieldSortWithinGroups`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders a compact form with several required_groups — each group's rail sits alongside its rows so the operator can see which one-of-required set the row belongs to.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '320px',
    groups: {
      connection: { label: 'Connection', sort: 0 },
      notify: { label: 'Notification target', sort: 1 },
    },
    options: {
      apiKey: {
        type: 'string',
        ui_type: 'string',
        display_name: 'API key',
        required_groups: ['credential'],
        group: 'connection',
        short_desc: 'Server-to-server key used to authenticate requests.',
      },
      oauthToken: {
        type: 'string',
        ui_type: 'string',
        display_name: 'OAuth token',
        required_groups: ['credential'],
        group: 'connection',
        short_desc: 'Bearer token for delegated access.',
      },
      email: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Email address',
        required_groups: ['target'],
        group: 'notify',
      },
      slack: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Slack channel',
        required_groups: ['target'],
        group: 'notify',
      },
      webhook: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Webhook URL',
        required_groups: ['target'],
        group: 'notify',
      },
      sms: {
        type: 'string',
        ui_type: 'string',
        display_name: 'SMS number',
        required_groups: ['target'],
        group: 'notify',
      },
    } as IOptionsSchema,
    value: {
      apiKey: { type: 'string', value: 'sk_live_••••4f2a' },
    } as IOptions,
  },
  play: async () => {
    await _testsWaitForText('API key');
    // The unmet `target` group (email/slack/webhook/sms, none set) renders the
    // "One of the below is required" cluster box.
    await waitFor(() =>
      expect(document.querySelector('.options-readfirst-required-cluster')).toBeTruthy()
    );
    // The met `credential` group needs no box: apiKey satisfies it, so its empty
    // alternative oauthToken reads as covered by its sibling.
    await _testsWaitForText('Covered by “API key”');
  },
};

// Field sorting (Fields menu → "Sort by") reorders fields WITHIN each group and
// keeps required-group clusters contiguous (rails intact) — never interleaving
// across groups. Regression cover for the compact sort.
export const CompactFieldSortWithinGroups: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with grouped options that carry sort ordinals — rows within each group render in sort order, not schema-declaration order. The unmet one-of group nobody has been to says so once, on its own line; its members show only their dashes.',
      },
    },
    chromatic: { disable: true },
  },
  args: CompactRequiredGroupRails.args,
  play: async () => {
    await _testsWaitForText('API key');
    const order = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.readfirst-row[data-field]:not(.readfirst-row-editing)'
        )
      ).map((row) => row.getAttribute('data-field'));

    // Rows are bucketed into status boxes (Needs attention → Set → Optional);
    // within a box, schema order holds. The `target` group is unmet (attention),
    // the `credential` group is met by apiKey (set), so the attention members
    // come first, then the set members.
    await waitFor(() =>
      expect(order()).toEqual(['email', 'slack', 'webhook', 'sms', 'apiKey', 'oauthToken'])
    );
    // Nobody has been to the unmet group yet: its members say nothing under their dashes - the group's own line
    // says it once, quietly - where each said "A value is required here, or in …" in amber
    for (const field of ['email', 'slack', 'webhook', 'sms']) {
      await expect(
        document.querySelector(`.readfirst-row[data-field="${field}"] .options-readfirst-reason`)
      ).toBeNull();
    }
    await expect(document.body.textContent).not.toContain('This field or');

    // Open the Fields menu, drill into the (collapsed) "Sort by" submenu, then
    // pick "Name A→Z". Match the exact LEAF — the menu wraps items, so a
    // substring search can land on a container.
    await fireEvent.click(document.querySelector('.options-readfirst-fields') as HTMLElement);
    const menuItem = (label: string): HTMLElement | null => {
      const leaf = Array.from(document.querySelectorAll<HTMLElement>('*')).find(
        (el) => el.children.length === 0 && el.textContent?.trim() === label
      );
      return (leaf?.closest('button, .reqore-menu-item') as HTMLElement) || leaf || null;
    };
    await waitFor(() => expect(menuItem('Sort by')).toBeTruthy());
    await fireEvent.click(menuItem('Sort by') as HTMLElement);
    await waitFor(() => expect(menuItem('Name A→Z')).toBeTruthy());
    await fireEvent.click(menuItem('Name A→Z') as HTMLElement);

    // Sorted by display name inside each group; the status boxes stay separate
    // (attention: email/slack/sms/webhook | set: apiKey/oauthToken).
    await waitFor(() =>
      expect(order()).toEqual(['email', 'slack', 'sms', 'webhook', 'apiKey', 'oauthToken'])
    );
    // The required-group clusters survive the re-sort (both groups keep their
    // first-member marker, used to anchor the cluster box).
    await expect(document.querySelectorAll('.readfirst-cluster-first')).toHaveLength(2);
  },
};

// `autoFocusFirstRequired` drops the user straight into the first field they
// must fill. Here `name` is required-but-filled and `description` is
// required-but-empty, so the engine expands the `description` row on mount and
// its editor takes focus — no click, no DOM scraping.
export const CompactAutoFocusFirstRequired: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactEditingShowsDescription`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with autoFocus enabled — the first unfilled required row opens for editing automatically on mount.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
    autoFocusFirstRequired: true,
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');

    // The first empty required field (`description`) auto-expands into its
    // inline editor without any interaction.
    await waitFor(
      () =>
        expect(
          document.querySelector(
            '[data-field="description"] input, [data-field="description"] textarea'
          )
        ).toBeTruthy(),
      { timeout: 10000 }
    );

    // …and that editor receives focus (CompactRow focuses the expanded row's
    // control). `name` is required but already filled, so it is skipped.
    await waitFor(
      () => {
        const active = document.activeElement as HTMLElement | null;
        const field = document.querySelector('[data-field="description"]');
        expect(!!active && !!field && field.contains(active)).toBe(true);
      },
      { timeout: 10000 }
    );

    // The already-satisfied required field is NOT expanded/focused.
    const nameField = document.querySelector('[data-field="name"]');
    expect(nameField?.contains(document.activeElement)).toBeFalsy();
  },
};

// `initialExpandedOptions` opens rows the CALLER names, for the case where the
// expanded row is part of an address rather than a click: a field that renders
// its own routable surface can restore the pane from the URL, but not the row
// that has to be open for the pane to exist. Here `description` starts expanded
// with no interaction, while a row the caller did not name stays collapsed.
export const CompactInitialExpandedOptions: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactEditingShowsDescription`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with initialExpandedOptions — the caller-named row is already open on mount, and rows it did not name stay collapsed.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
    initialExpandedOptions: ['description'],
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');

    // The caller-named row is open on mount, with no click.
    await waitFor(
      () =>
        expect(
          document.querySelector(
            '[data-field="description"] input, [data-field="description"] textarea'
          )
        ).toBeTruthy(),
      { timeout: 10000 }
    );

    // A row the caller did not name is NOT expanded.
    expect(
      document.querySelector('[data-field="name"] input, [data-field="name"] textarea')
    ).toBeFalsy();
  },
};

// An unknown name must not throw or expand anything — a stale link naming a
// field this schema no longer has just lands on the collapsed form.
export const CompactInitialExpandedOptionsUnknownName: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form whose initialExpandedOptions names a field that does not exist — the form renders normally with every row collapsed.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactSchema,
    value: CompactValue,
    groups: CompactGroups,
    initialExpandedOptions: ['no-such-field'],
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');
    await sleep(300);
    expect(
      document.querySelector(
        '[data-field="description"] input, [data-field="description"] textarea'
      )
    ).toBeFalsy();
  },
};

// A required field can be FILLED yet INVALID — here `endpoint` has a value that
// fails its own `validation_regex` (it must be an http(s) URL). It still "needs
// attention", so autofocus must land on IT and not skip ahead to the empty
// `description` (which the old empty-only selector would have chosen). This is
// the regression guard for the "filled-but-invalid" drift.
const CompactInvalidFilledSchema: Record<string, TCompactField> = {
  endpoint: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Endpoint URL',
    required: true,
    group: 'info',
    // Real format constraint: the value must be an http(s) URL. `validation_regex`
    // is read by the engine's own validation (helpers/validations.ts); it's not on
    // the base schema type, so cast. The example is what a server gives an option.
    validation_regex: '^https?://',
    example_value: 'https://api.example.com/orders',
  } as TCompactField,
  description: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Description',
    required: true,
    group: 'general',
  },
};

const CompactInvalidFilledValue: IOptions = {
  endpoint: { type: 'string', value: 'bad-endpoint' }, // filled, but not an http(s) URL → fails validation_regex
  // description left empty
};

export const CompactAutoFocusTargetsInvalidFilledField: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ANewFormSaysWhatIsRequired`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with autoFocus enabled and a required field holding an invalid value — the autofocus targets the invalid filled field rather than the next empty required. The field says why the value is refused: "Must match the expected form, for example https://api.example.com/orders.", with its pattern after it as a detail.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactInvalidFilledSchema,
    value: CompactInvalidFilledValue,
    groups: CompactGroups,
    autoFocusFirstRequired: true,
  },
  play: async () => {
    await _testsWaitForText('Endpoint URL');

    // Sanity: the value genuinely fails the field's own validation (it isn't an
    // http(s) URL), using the very same validator the engine runs — so this is a
    // real filled-but-INVALID field, not a synthetically-flagged one.
    expect(validateField('string', 'bad-endpoint', { validation_regex: '^https?://' })).toBe(false);

    // `endpoint` has a value but is invalid, so it needs attention and must be
    // the target — even though `description` is the empty required field the old
    // empty-only logic would have picked.
    await waitFor(
      () =>
        expect(
          document.querySelector('[data-field="endpoint"] input, [data-field="endpoint"] textarea')
        ).toBeTruthy(),
      { timeout: 10000 }
    );

    await waitFor(
      () => {
        const active = document.activeElement as HTMLElement | null;
        const field = document.querySelector('[data-field="endpoint"]');
        expect(!!active && !!field && field.contains(active)).toBe(true);
      },
      { timeout: 10000 }
    );

    // The empty `description` is NOT the one expanded/focused.
    const descField = document.querySelector('[data-field="description"]');
    expect(descField?.contains(document.activeElement)).toBeFalsy();

    // why it is refused, in words the author can act on (what does not match, and what the pattern is): the
    // form a value must have, by its example, and the pattern as a detail
    await waitFor(() =>
      expect(document.querySelector('[data-field="endpoint"]')?.textContent).toContain(
        'Must match the expected form, for example https://api.example.com/orders. Pattern: ^https?://'
      )
    );
  },
};

// The first "needs attention" field is a BOOLEAN, whose compact editor is a
// focusable icon (ReqoreCheckbox) — not an input/textarea/contenteditable. Both
// `enabled` and `name` are required and unset, so both need attention;
// `enabled` is first. The row's scan used to look for text controls alone, so
// autofocus targeted the boolean, opened its row, and left the caret nowhere —
// this story was the playground that documented the gap. The row now focuses
// whatever control it offers, so the caret is ON the boolean.
const CompactNonFocusableFirstSchema: Record<string, TCompactField> = {
  enabled: {
    type: 'bool',
    ui_type: 'bool',
    display_name: 'Enabled',
    short_desc: 'A boolean — the first field that needs attention',
    required: true,
    preselected: true,
    group: 'info',
  },
  name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Name',
    short_desc: 'A focusable text field — comes second',
    required: true,
    preselected: true,
    group: 'general',
  },
};

const CompactNonFocusableFirstValue: IOptions = {}; // both unset → both need attention

export const CompactAutoFocusNonFocusableFirstField: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ANewFormSaysWhatIsRequired`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form with autoFocus enabled where the first needs-attention field is a boolean, whose editor is not a text box — the caret lands on the boolean itself rather than being left nowhere.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactNonFocusableFirstSchema,
    value: CompactNonFocusableFirstValue,
    groups: CompactGroups,
    autoFocusFirstRequired: true,
  },
  play: async () => {
    await _testsWaitForText('Enabled');
    await _testsWaitForText('Name');

    // The caret is inside the boolean's row — the field the engine targeted.
    await waitFor(
      () => {
        const active = document.activeElement as HTMLElement | null;
        expect(document.querySelector('[data-field="enabled"]')?.contains(active!)).toBe(true);
      },
      { timeout: 10000 }
    );
    // On the control itself, which is not a text box: that is the whole case. Since reqore 0.78 the switch
    // is a native checkbox input.
    const active = document.activeElement as HTMLElement;
    expect(active.tagName).not.toBe('TEXTAREA');
    expect((active as HTMLInputElement).type).toBe('checkbox');
    // It did not settle for the focusable text field further down instead.
    expect(document.querySelector('[data-field="name"]')?.contains(active)).toBe(false);
  },
};

// The first question most forms ask is "which kind?", and a pick-one is a set
// of buttons: with ≤ 3 candidates the engine renders reqore checkboxes, which
// are native checkboxes (focusable icons before reqore 0.78), not text boxes. The engine opened this row and the
// caret stayed on whatever opened the form.
const CompactPickOneFirstSchema: Record<string, TCompactField> = {
  kind: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Kind',
    short_desc: 'Which kind of interface is this? — the first required question',
    required: true,
    preselected: true,
    group: 'general',
    allowed_values: [
      { display_name: 'Service', value: { type: 'string', value: 'service' } },
      { display_name: 'Job', value: { type: 'string', value: 'job' } },
      { display_name: 'Workflow', value: { type: 'string', value: 'workflow' } },
    ],
  } as TCompactField,
  name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Name',
    short_desc: 'A text field — comes second',
    required: true,
    preselected: true,
    group: 'general',
  },
};

export const CompactAutoFocusPickOneFirstQuestion: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with autoFocus enabled whose first required question is a pick-one — the caret lands on the first choice, so the answer can be given from the keyboard.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactPickOneFirstSchema as IOptionsSchema,
    value: {},
    groups: CompactGroups,
    autoFocusFirstRequired: true,
  },
  play: async () => {
    await _testsWaitForText('Service');

    await waitFor(
      () => {
        const active = document.activeElement as HTMLElement | null;
        expect(document.querySelector('[data-field="kind"]')?.contains(active!)).toBe(true);
      },
      { timeout: 10000 }
    );
    const active = document.activeElement as HTMLElement;
    // The control the row actually offers: a choice, not a text box.
    // the first choice, a native radio: one choice of a few
    expect(active.tagName).not.toBe('TEXTAREA');
    expect((active as HTMLInputElement).type).toBe('radio');
  },
};

/**
 * A host editor that cannot draw its control on the first frame — it resolves
 * its catalogue first, the way the host's connection and interface selectors do.
 * The row the engine opens is empty for the first commits, and the control is
 * the LAST thing to arrive.
 */
const LateMountingEditor = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return ready ?
      <ReqoreButton className='late-editor-control'>Choose a connection…</ReqoreButton>
    : <ReqoreP effect={{ opacity: 0.5 }}>Loading connections…</ReqoreP>;
};

const CompactLateEditorSchema = {
  connection: {
    type: 'string',
    // A host `ui_type`: the editor is injected, exactly as a host injects its
    // connection and interface selectors.
    ui_type: 'late-editor',
    display_name: 'Connection',
    short_desc: 'A host editor that resolves its catalog before it can draw a control',
    required: true,
  },
} as unknown as IOptionsSchema;

export const CompactAutoFocusLateMountingEditor: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `ANewFormSaysWhatIsRequired`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders a compact form whose first required question is drawn by a host editor that mounts its control after the form has rendered — the caret follows the control when it arrives, instead of being spent on a row that was still empty.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactLateEditorSchema,
    value: {},
    autoFocusFirstRequired: true,
    componentOverrides: { 'late-editor': LateMountingEditor },
  },
  render: (args) => <FormEngine {...(args as IFormEngineProps)} />,
  play: async () => {
    // Nothing to focus yet: the row is open and its editor is still loading.
    await _testsWaitForText('Loading connections…');
    expect(document.activeElement).toBe(document.body);

    await _testsWaitForText('Choose a connection…');
    await waitFor(
      () => {
        const active = document.activeElement as HTMLElement | null;
        expect(active?.closest('.late-editor-control')).toBeTruthy();
      },
      { timeout: 10000 }
    );
  },
};

// A required field that arrives with the schema, the host's pipeline processor: the processor is chosen, and
// the schema that arrives after the form mounts makes its field mappings required. The host waits behind the
// skeleton and hands the value through `fixOptions`, as the host's read-first options form does.
const ArrivingProcessorSchema: IOptionsSchema = {
  processor: {
    type: 'string',
    display_name: 'Processor Class',
    required: true,
    // as the server sends a choice: its name, and its value in its envelope
    allowed_values: [
      { display_name: 'ProcessorTypeTest', value: { type: 'string', value: 'ProcessorTypeTest' } },
      {
        display_name: 'qogcompatibilitytest',
        value: { type: 'string', value: 'qogcompatibilitytest' },
      },
    ],
    sort: 1,
  },
  mappings: {
    type: 'list',
    ui_type: 'list',
    display_name: 'Field Mappings',
    required: true,
    depends_on: ['processor'],
    sort: 2,
  },
} as unknown as IOptionsSchema;

const ArrivingProcessorValue = {
  processor: { type: 'string', value: 'qogcompatibilitytest' },
} as unknown as IOptions;

/** One object for "no schema yet", as a host keeps it. */
const NoSchemaYet: IOptionsSchema = {};

/** A host whose schema arrives after the form mounts: on the render after the first, as an answer would. */
const SchemaArrivesAfterMount = (args: IFormEngineProps) => {
  const [schema, setSchema] = useState<IOptionsSchema | undefined>();
  useEffect(() => {
    setSchema(ArrivingProcessorSchema);
  }, []);
  const value = useMemo(() => fixOptions(ArrivingProcessorValue, schema) as IOptions, [schema]);

  return <FormEngine {...args} skeleton={!schema} value={value} options={schema ?? NoSchemaYet} />;
};

export const CompactRequiredFieldLoadedLateOpensByItself: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form whose fields are loaded after it is drawn, as a host loads them from a server. One of them, Field Mappings, needs an answer that the value does not hold yet: when the fields arrive, its row opens by itself under To fill in, saying "Required · add a value", and Processor Class, already set, stays closed under Set.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    autoFocusFirstRequired: true,
    expandFirstRequired: true,
  },
  render: (args) => <SchemaArrivesAfterMount {...(args as IFormEngineProps)} />,
  play: async () => {
    await waitFor(() => expect(document.querySelector('[data-field="mappings"]')).toBeTruthy(), {
      timeout: 10000,
    });
    // an open row is drawn as its edit card, a closed one as its read row
    await waitFor(
      () =>
        expect(
          document.querySelector('[data-field="mappings"]')!.className.includes('readfirst-row')
        ).toBe(false),
      { timeout: 10000 }
    );
    expect(
      document.querySelector('[data-field="processor"]')!.className.includes('readfirst-row')
    ).toBe(true);
    // what the open row says: the field needs an answer
    await expect(document.querySelector('[data-field="mappings"]')!).toHaveTextContent(
      CALM_REQUIRED_LABEL
    );
  },
};

// A richtext value whose prose is interleaved with template chips — the shape an
// alert rule's message body has. The read-first summary renders the chips inline
// with the surrounding words, so the two have to sit on the same baseline.
const RichtextTemplateSchema: IOptionsSchema = {
  body: {
    type: 'richtext',
    ui_type: 'richtext',
    display_name: 'Message Body',
    required: true,
    // the alert's values, as the host lists them for a message body: a reference its catalogue does not list is
    // drawn as a warning
    templates: {
      items: [
        {
          label: 'Alert',
          items: [
            { label: 'alert_code', value: '$alert:code', badge: 'string' },
            { label: 'severity', value: '$alert:severity', badge: 'string' },
            { label: 'rule_name', value: '$alert:rule', badge: 'string' },
          ],
        },
      ],
    },
  } as never,
};

const RichtextTemplateValue: IOptions = {
  body: {
    type: 'richtext',
    value: [
      {
        type: 'paragraph',
        children: [
          { text: 'Alert: ' },
          { type: 'tag', value: '$alert:code', label: 'alert_code', children: [{ text: '' }] },
          { text: ' Severity: ' },
          { type: 'tag', value: '$alert:severity', label: 'severity', children: [{ text: '' }] },
          { text: ' Rule: ' },
          { type: 'tag', value: '$alert:rule', label: 'rule_name', children: [{ text: '' }] },
        ],
      },
    ],
  },
} as unknown as IOptions;

export const CompactReadFirstRichtextTemplateBaseline: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactExpressionTemplateChips`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Read-first summary of a richtext value that mixes prose with template chips. The chips must sit on the same baseline as the words around them.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: RichtextTemplateSchema,
    value: RichtextTemplateValue,
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('alert_code');

    const textRect = (predicate: (text: string) => boolean): DOMRect | undefined => {
      const walker = document.createTreeWalker(canvasElement, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (predicate((node.textContent || '').trim())) {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getBoundingClientRect();
        }
        node = walker.nextNode();
      }
      return undefined;
    };

    const chipRect = textRect((text) => text === 'alert_code');
    const proseRect = textRect((text) => text.startsWith('Alert:'));
    await expect(chipRect).toBeTruthy();
    await expect(proseRect).toBeTruthy();

    const chipEl = Array.from(canvasElement.querySelectorAll('span')).find(
      (element) => element.children.length === 0 && element.textContent?.trim() === 'alert_code'
    ) as HTMLElement;
    const proseEl = Array.from(canvasElement.querySelectorAll('span')).find(
      (element) => element.children.length === 0 && element.textContent?.startsWith('Alert:')
    ) as HTMLElement;

    // The wrapper centers its items, so the chip's label and the prose share a
    // baseline only while they are the same size — half-leading is symmetric, so
    // equal type centered against itself lines up. A smaller chip label centered in
    // a taller box rides above the words, which is what this guards against;
    // asserting the boxes alone would pass either way, because the BOXES were
    // always centered.
    await expect(getComputedStyle(chipEl).fontSize).toBe(getComputedStyle(proseEl).fontSize);

    const centreOffset = Math.abs(
      chipRect!.top + chipRect!.height / 2 - (proseRect!.top + proseRect!.height / 2)
    );
    await expect(centreOffset).toBeLessThanOrEqual(1);
  },
};

/**
 * The same summary, built from the value the server actually sends.
 *
 * `CompactReadFirstRichtextTemplateBaseline` above separates its chips with
 * SPACES, and that is why it kept passing while the row stayed broken: an alert
 * rule's Gmail message body is five `\n`-separated lines, and the newline is the
 * whole difference. The richtext branch is the only read-first value that opts
 * into `white-space: pre` — it has to, or the space between a word and the chip
 * beside it is dropped — and `pre` honours the newlines too. Every prose segment
 * after the first then rendered a blank first line, measured 30px against the
 * chips' 14px, and the wrapper's `align-items: center` put each word 12px below
 * the chip next to it. The row read as a staircase (supah, 2026-08-28).
 *
 * The row is a single line by construction; every other value type reaches that
 * through `nowrap`, which eats newlines for free. So the fix is to collapse them
 * here as well, and this story holds the two things that prove it: the prose
 * boxes are one line tall, not two, and they still share a center with the chips.
 */
const RichtextMultilineTemplateValue: IOptions = {
  body: {
    type: 'richtext',
    value: [
      {
        type: 'paragraph',
        children: [
          { text: 'Alert: ' },
          {
            type: 'tag',
            value: '$fsminput:alert_code',
            label: 'alert_code',
            children: [{ text: '' }],
          },
          { text: '\nSeverity: ' },
          { type: 'tag', value: '$fsminput:severity', label: 'severity', children: [{ text: '' }] },
          { text: '\nRule: ' },
          {
            type: 'tag',
            value: '$fsminput:rule_name',
            label: 'rule_name',
            children: [{ text: '' }],
          },
        ],
      },
    ],
  },
} as unknown as IOptions;

export const CompactReadFirstRichtextMultilineTemplate: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactExpressionTemplateChips`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "A multi-line richtext value in the read-first row. The row is one line, so the value's newlines must collapse rather than break — and the row must not also hover the raw template source, which is what the chips are there to replace.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: RichtextTemplateSchema,
    value: RichtextMultilineTemplateValue,
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('alert_code');

    const proseSpans = Array.from(canvasElement.querySelectorAll('span')).filter(
      // the collapsed newline leaves the segment with a leading space
      (element) =>
        element.children.length === 0 &&
        /^\s*(Alert|Severity|Rule):/.test(element.textContent || '')
    ) as HTMLElement[];
    await expect(proseSpans.length).toBe(3);

    // No hard break survives into the summary: a segment that still carried its
    // newline would render a blank first line and measure two lines tall.
    for (const span of proseSpans) {
      await expect(span.textContent).not.toContain('\n');
    }

    const chipEl = Array.from(canvasElement.querySelectorAll('span')).find(
      (element) => element.children.length === 0 && element.textContent?.trim() === 'alert_code'
    ) as HTMLElement;
    const chipHeight = chipEl.getBoundingClientRect().height;

    // One line tall, like the chip beside it -- this is the assertion that fails
    // on the unfixed code, where the blank line doubled it.
    for (const span of proseSpans) {
      await expect(span.getBoundingClientRect().height).toBeLessThan(chipHeight * 1.6);
    }

    // ...and they still sit on the chips' center line, which is what the earlier
    // baseline fix bought and this must not give back.
    const chipRect = chipEl.getBoundingClientRect();
    for (const span of proseSpans) {
      const rect = span.getBoundingClientRect();
      const offset = Math.abs(rect.top + rect.height / 2 - (chipRect.top + chipRect.height / 2));
      await expect(offset).toBeLessThanOrEqual(1.5);
    }

    // The row draws the value in full as chips, so it must not ALSO carry a
    // native tooltip of the raw source: hovering a chip fired that and the chip's
    // own popover together, and only the popover is visible in a screenshot.
    const valueCell = chipEl.closest('[title]');
    await expect(valueCell).toBeNull();
  },
};

/**
 * A list of template-capable STRINGS, which is what an email `To` field is.
 *
 * Gmail's `to` is `type: "list"`, `element_type: "string"`,
 * `supports_templates: true`, so each element is edited with a rich-text editor
 * and its value arrives wrapped: `{type: "richtext", value: [{type:
 * "paragraph", …}]}`. The hash-list test unwrapped `item.value`, found the Slate
 * document — an object — and classed a list of addresses as a list of hashes, so
 * the row drew an expandable `type / children / text` tree instead of the
 * address (supah, 2026-08-29).
 *
 * A rich-text envelope is a string in a coat. The row reads it as one.
 */
const RichtextListSchema: IOptionsSchema = {
  to: {
    type: 'list',
    element_type: 'string',
    supports_templates: true,
    display_name: 'To',
    required: true,
  } as never,
};

const RichtextListValue: IOptions = {
  to: {
    type: 'list',
    value: [
      { type: 'richtext', value: [{ type: 'paragraph', children: [{ text: 'ops@example.com' }] }] },
      { type: 'richtext', value: [{ type: 'paragraph', children: [{ text: 'sre@example.com' }] }] },
    ],
  },
} as unknown as IOptions;

export const CompactReadFirstRichtextStringList: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A list of template-capable string elements reads as its strings, not as a structured-data tree: the rich-text envelope each element arrives in is a string in a coat.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: RichtextListSchema,
    value: RichtextListValue,
  },
  play: async ({ canvasElement }) => {
    // The row itself, not a global text search: the addresses have to be IN the
    // `to` row, which is the whole point.
    await waitFor(
      () => {
        const row = canvasElement.querySelector('[data-field="to"]');
        expect(row).toBeTruthy();
        // The addresses themselves, not a bare "2 items" count.
        expect(row?.textContent ?? '').toContain('ops@example.com');
      },
      { timeout: 10000 }
    );

    const text = canvasElement.querySelector('[data-field="to"]')?.textContent ?? '';
    await expect(text).toContain('sre@example.com');

    // ...and none of the document's internals leak into the row. These are the
    // labels the structured-data tree prints, and they are what the operator saw.
    await expect(text).not.toContain('paragraph');
    await expect(text).not.toContain('children');
  },
};

/**
 * The other half of the markdown contract: with NO host renderer there is no
 * inset at all. The row is not left empty though — its one line still carries
 * the document's prose, summarised. Losing the RENDERING without a renderer is
 * the design; losing the CONTENT would be a bug.
 */
export const CompactRowMarkdownWithoutRenderer: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the same compact markdown rows with no host renderer supplied — no rendered document mounts under the row, so the prose IS the value and the row keeps showing it (markers stripped, not raw markdown source). The line count still sits under the field name.',
      },
    },
  },
  args: {
    ...CompactRowMarkdownPreview.args,
    markdownRenderer: undefined,
  },
  play: async ({ canvasElement }) => {
    const descRow = await waitFor(() => {
      const row = canvasElement.querySelector('[data-field="desc"]');
      expect(row).toBeTruthy();
      return row!;
    });

    // No renderer, no inset — reqraft does not fall back to a dialect the host
    // never chose.
    expect(descRow.querySelector('.options-readfirst-markdown')).toBeNull();

    // ...but the prose survives: the markers are stripped, not the content.
    const descText = descRow.querySelector('.options-readfirst-valuetext')?.textContent ?? '';
    expect(descText).toContain('Order intake');
    expect(descText).not.toContain('##');
    expect(descText).not.toContain('**');
  },
};

/**
 * The auth-profile scheme sub-schema, which is where all three of the list-row
 * affordances below were reported. One required choice with named allowed
 * values, one field that belongs to a single choice.
 */
const AuthSchemeArgSchema = {
  type: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Scheme Type',
    short_desc: 'Authentication scheme type',
    required: true,
    allowed_values: [
      { value: 'default', display_name: 'Default RBAC' },
      { value: 'cookie', display_name: 'Cookie' },
      { value: 'oauth2', display_name: 'OAuth2' },
    ],
  },
  cookie_name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Session Cookie Name',
    short_desc: 'Applies to the Cookie scheme alone',
    depends_on: ['type=cookie'],
  },
} as unknown as IOptionsSchema;

const AuthSchemeOptions = {
  schemes: {
    type: 'list',
    ui_type: 'list',
    element_type: 'hash',
    display_name: 'Authentication Schemes',
    short_desc: 'Schemes tried in order, first match wins',
    required: true,
    arg_schema: AuthSchemeArgSchema,
  },
} as unknown as IOptionsSchema;

/**
 * A list-of-hash row reads back in the words the form asked for the value.
 *
 * Reported on an auth profile: the row summarised as "2 items" and its preview
 * printed a data tree — "Object · 1 field" over `type: default`. Both are
 * exactly what is stored, and neither is a string the author has ever seen: the
 * form calls that key "Scheme Type" and that value "Default RBAC". A row meant
 * to confirm a choice showed a value nobody had chosen, in a shape nobody had
 * asked about.
 *
 * A generic data view has to announce what it found, because inference is all it
 * has. A field with an `arg_schema` needs none of that — the shape, the names and
 * the choices are known before the value arrives — so the preview renders
 * THROUGH the schema (`SchemaDataView`) and the summary resolves through the
 * same one. The row, the preview and the editor cannot describe a value three
 * ways.
 */
export const CompactListOfHashReadsInSchemaWords: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A list-of-hash option whose sub-schema names its fields and values. The collapsed row summarizes by those names ("Default RBAC, Cookie") and the preview renders as labeled schema rows — "Scheme Type · Default RBAC" per numbered item — instead of an untyped data tree over the stored `type: default`.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: AuthSchemeOptions,
    value: {
      schemes: {
        type: 'list',
        value: [
          { type: 'hash', value: { type: 'default' } },
          { type: 'hash', value: { type: 'cookie', cookie_name: 'qorus-session' } },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    // The preview IS the value here — the row prints no summary line above it.
    // A joined "Default RBAC, Cookie" directly over a preview that names both
    // items is the same facts twice, the lossy version first.
    const preview = await waitFor(() => {
      const element = canvasElement.querySelector('.schema-data-view');
      expect(element).toBeTruthy();
      return element!;
    });
    const text = preview.textContent ?? '';
    // Each item is headed by its first value, so the list reads by name; the
    // remaining fields keep their labels.
    const titles = [...preview.querySelectorAll('.schema-view-item-title')].map((element) =>
      (element.textContent ?? '').trim()
    );
    expect(titles).toEqual(['Default RBAC', 'Cookie']);
    expect(text).toContain('Session Cookie Name');

    // Nothing announces the container's shape — that is the tell of a renderer
    // guessing at data it has not been told about.
    expect(text).not.toMatch(/Object\b/);
    expect(text).not.toMatch(/\d+ fields?\b/);

    // The joined summary is gone from the row, and it is the ROW that has to be
    // checked: the same words still exist inside the preview, so asserting on
    // the whole canvas would pass whether or not the line was removed.
    const valueLine = canvasElement.querySelector(
      '[data-field="schemes"] .options-readfirst-valuetext'
    );
    expect(valueLine?.textContent ?? '').not.toBe('Default RBAC, Cookie');

    // A literal the author typed is set in mono; a chosen label is not.
    const mono = [...preview.querySelectorAll('.schema-view-data')].map((el) =>
      (el.textContent ?? '').trim()
    );
    expect(mono).toContain('qorus-session');
    expect(mono).not.toContain('Default RBAC');

    // The stored spellings are what the author never chose, so they must not be
    // in the preview at all. Substring checks cannot say this — "Scheme Type"
    // contains "type" and "Default RBAC" contains "default" — so the assertion
    // is on whole leaf elements: no chip or cell reads exactly `type`,
    // `cookie_name` or `default`. A substring assertion here passed against a
    // preview that was still rendering the raw pair.
    const leafTexts = [...preview.querySelectorAll('*')]
      .filter((element) => element.children.length === 0)
      .map((element) => (element.textContent ?? '').trim());
    expect(leafTexts).toContain('Default RBAC');
    for (const stored of ['type', 'cookie_name', 'default']) {
      expect(leafTexts).not.toContain(stored);
    }
    expect(canvasElement.textContent ?? '').not.toContain('[object Object]');
  },
};

/**
 * Adding a list item opens the field the item cannot be saved without.
 *
 * `+ Add new item for "Authentication Scheme"` added a row whose one required
 * field sat collapsed, so the author had to find it and click it before the
 * form could be completed — a second click to reach the only thing the first
 * click could have meant.
 *
 * The engine already had `autoFocusFirstRequired`, and it could not fire here:
 * it waits for focus to be free so it never steals a caret, and a form mounted
 * BY a click never sees free focus — the button that mounted it still holds it.
 * Opening a row and moving the caret are separate decisions, so they are now
 * separate flags; this one only opens.
 */
export const CompactAddedListRowOpensItsRequiredField: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Clicks "Add new item" on a list-of-hash option and shows the new row with its required "Scheme Type" field already open. Rows that were already in the value stay collapsed — only the row just added is opened. The line counts the list\'s new, empty item at once ("1 need attention → · 0 of 1 set"), while the list stays in Set as long as the person is at work in it; a click beside the form moves it to Needs attention, the same row, with the item just added still open.',
      },
    },
  },
  args: {
    // a one-field form whose play is about the triage chrome, which a form of one field leaves out by default
    compactPlainUpTo: 0,
    compact: true,
    minColumnWidth: '300px',
    options: AuthSchemeOptions,
    value: {
      schemes: {
        type: 'list',
        value: [{ type: 'hash', value: { type: 'default' } }],
      },
    },
  },
  play: async ({ canvasElement }) => {
    // Open the list itself, which mounts the rows and the Add button. Clicked by
    // FIELD, not by its text: the row no longer prints a summary line, and the
    // words that remain live inside the preview.
    await _testsClickText('Authentication Schemes');
    await waitFor(() => expect(canvasElement.querySelectorAll('.array-auto-item')).toHaveLength(1));

    // The row that was already there is collapsed — this is the state the new
    // row must NOT be confused with.
    const isOpen = (element: Element | null | undefined) =>
      !!element &&
      (element.classList.contains('readfirst-row-editing') ||
        element.classList.contains('options-readfirst-card'));
    const typeRows = () => canvasElement.querySelectorAll('[data-field="type"]');
    expect([...typeRows()].some(isOpen)).toBe(false);
    // the list's own row, open: the one element it is drawn in for as long as it is in the form
    const listRow = () =>
      canvasElement.querySelector<HTMLElement>(
        '.readfirst-row[data-field="schemes"], .options-readfirst-card[data-field="schemes"]'
      );
    const listRowBefore = listRow();
    expect(listRowBefore).toBeTruthy();
    const boxOf = () =>
      listRow()?.closest('.options-readfirst-group')?.querySelector('.reqore-panel-title')?.textContent ??
      '';
    const line = () => canvasElement.querySelector('.options-readfirst-completion')?.textContent ?? '';
    expect(boxOf()).toMatch(/^Set/);

    await _testsClickButton({ label: 'Add new item for "Authentication Schemes"' });

    await waitFor(() => expect(canvasElement.querySelectorAll('.array-auto-item')).toHaveLength(2));
    // Exactly one open required field: the one belonging to the row just added.
    await waitFor(() => expect([...typeRows()].filter(isOpen)).toHaveLength(1));

    /* Its new item is empty, so the list needs attention, and the line says so at once. The person is at work in
       the list (the Add button they pressed has the focus), so it stays where it is until they leave it. */
    await waitFor(() => expect(line()).toContain('1 need attention'));
    expect(line()).toContain('0 of 1 set');
    expect(boxOf()).toMatch(/^Set/);
    expect(listRow()).toBe(listRowBefore);

    // a press beside the form: the list moves to Needs attention, the same row, not drawn anew, so the item just
    // added stays open
    await userEvent.click(canvasElement);
    await waitFor(() => expect(boxOf()).toMatch(/^Needs attention\s*1/));
    expect(line()).toContain('1 need attention');
    expect(listRow()).toBe(listRowBefore);
    expect([...typeRows()].filter(isOpen)).toHaveLength(1);
  },
};

/** A set name and a required title nobody has typed: once typed in, the title belongs in Set. */
const MOVES_BOX_OPTIONS = {
  name: { type: 'string', ui_type: 'string', display_name: 'Name', required: true },
  title: { type: 'string', ui_type: 'string', display_name: 'Title', required: true },
} as IOptionsSchema;

const MovesBoxWhenLeftForm = ({
  appearance,
  width,
}: {
  appearance?: TFormEngineAppearance;
  width?: number;
}) => {
  const [value, setValue] = useState<IOptions>({
    name: { type: 'string', value: 'order-sync' },
  } as IOptions);
  return (
    <div style={width ? { width } : undefined}>
      <FormEngine
        compact
        name='moves-box'
        appearance={appearance}
        options={MOVES_BOX_OPTIONS}
        value={value}
        initialExpandedOptions={['title']}
        expandFirstRequired={false}
        onChange={(_name, next) => setValue((next ?? {}) as IOptions)}
      />
    </div>
  );
};

/**
 * The readiness line joins its pieces with one separator each: none starts or ends the line, two never touch, and no
 * piece carries a dot of its own. An offer to go to what is left ("1 to fill in →") starts the calm line, before how
 * much is set, and ends the classic one (which pins its percentage after it). A dot written into each piece read
 * "· 0/5 set ·  5 to fill in → · 0%", the dots hugging one neighbour and one hanging after the arrow.
 */
const expectReadinessLineIsJoined = (root: ParentNode, calm = true) => {
  const line =
    calm ?
      root.querySelector('.options-readfirst-completion')
    : root.querySelector('.options-readfirst-status')?.parentElement;
  expect(line, 'the readiness line is drawn').toBeTruthy();
  const items = Array.from(line!.children) as HTMLElement[];
  const isSeparator = (item?: HTMLElement) => !!item?.classList.contains('options-readfirst-separator');
  items.forEach((item, index) => {
    if (isSeparator(item)) {
      expect(index, 'a separator never starts the line').toBeGreaterThan(0);
      expect(isSeparator(items[index - 1]), 'two separators never touch').toBe(false);
      expect(
        index < items.length - 1 && !isSeparator(items[index + 1]),
        'a separator is followed by a piece'
      ).toBe(true);
    } else {
      expect(item.textContent?.trim(), 'a piece carries no dot of its own').not.toMatch(/^·|·$/);
    }
  });
  const offer = items.findIndex((item) => item.textContent?.includes('→'));
  if (offer >= 0 && calm) {
    expect(offer, 'the offer to go to what is left starts the line').toBe(0);
  } else if (offer >= 0) {
    expect(
      items.slice(offer + 1).every((item) => item.classList.contains('options-readfirst-pct')),
      'the offer to go to what is left ends the line'
    ).toBe(true);
  }
};

/**
 * Types "Order sync" into the open, empty, required Title. The readiness line counts it set from the first
 * character, and it stays where it is while the caret is in it: the same text box, the caret in it, every character
 * kept. `leave` goes to the Name row: the Title then moves to Set, the same field, and the Name row the person went to
 * opens. `focusIn` puts the caret in the box (a click, or a finger's tap).
 */
const typeThenLeaveTheRow = async (
  canvasElement: HTMLElement,
  focusIn: (box: HTMLElement) => Promise<void>,
  leave: (nameRow: HTMLElement) => Promise<void>,
  calm = true
) => {
  const textBox = () =>
    canvasElement.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      '[data-field="title"] input, [data-field="title"] textarea'
    );
  const box = await waitFor(() => {
    expect(textBox()).toBeTruthy();
    return textBox()!;
  });
  const boxOf = (field: string) =>
    canvasElement
      .querySelector(`[data-field="${field}"]`)
      ?.closest('.options-readfirst-group')
      ?.querySelector('.reqore-panel-title')?.textContent ?? '';
  const line = () => canvasElement.querySelector('.options-readfirst-completion')?.textContent ?? '';
  // the node the Title is drawn in, for as long as it is in the form (`rowPlaces`)
  const titleHost = () => canvasElement.querySelector('.readfirst-row-host[data-row="title"]');
  const hostBefore = titleHost();
  await expect(hostBefore).toBeTruthy();
  // the empty required title is still to fill in; the name is set
  await expect(boxOf('title')).not.toMatch(/^Set/);
  await expect(boxOf('name')).toMatch(/^Set/);
  // and the line says so in pieces joined once each, the offer to fill it in where its look puts it
  expectReadinessLineIsJoined(canvasElement, calm);

  await focusIn(box);
  await waitFor(() => expect(document.activeElement).toBe(box));
  await userEvent.keyboard('O');
  // one character, and the title is set: the line counts it, and it stays where it is, the caret in it
  await waitFor(() => expect(line()).toContain(calm ? 'Everything required is set' : '2 of 2 set'));
  await expect(boxOf('title')).not.toMatch(/^Set/);
  await expect(textBox()).toBe(box);
  await expect(document.activeElement).toBe(box);
  await expect([box.value, box.selectionStart, box.selectionEnd]).toEqual(['O', 1, 1]);
  await userEvent.keyboard('rder sync');
  await waitFor(() => expect(box.value).toBe('Order sync'));
  await expect(boxOf('title')).not.toMatch(/^Set/);
  await expect(document.activeElement).toBe(box);
  await expect(box.selectionStart).toBe('Order sync'.length);
  await expect(line()).toContain(calm ? 'Everything required is set' : 'Ready');

  // left for the Name row: the title moves to Set, the same field, and the press on Name opened it
  await leave(canvasElement.querySelector<HTMLElement>('.readfirst-row[data-field="name"]')!);
  await waitFor(() => expect(boxOf('title')).toMatch(/^Set/));
  await expect(titleHost()).toBe(hostBefore);
  await waitFor(() =>
    expect(
      canvasElement.querySelector(
        '.readfirst-row-editing[data-field="name"], .options-readfirst-card[data-field="name"]'
      )
    ).toBeTruthy()
  );
  // and nothing is left to fill in: no such box, and the line says so
  await expect(
    Array.from(canvasElement.querySelectorAll('.options-readfirst-group .reqore-panel-title')).map(
      (title) => (title.textContent ?? '').trim()
    )
  ).not.toContainEqual(expect.stringMatching(/^(To fill in|Needs attention)/));
  await expect(line()).toContain(calm ? 'Everything required is set' : 'Ready');
  expectReadinessLineIsJoined(canvasElement, calm);
  await expect(canvasElement.querySelector('[data-field="title"]')?.textContent).toContain('Order sync');
};

export const CompactRowMovesBoxWhenLeft: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard; the end state is a plain set form.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Types "Order sync" into an open, empty, required Title. The readiness line counts it set from the first character, and it stays in its box while the caret is in it - the same text box, the caret in it, every character kept. Clicking the Name row then moves it to Set, the same field, and opens Name. The readiness line joins its pieces with one dot each and, while the Title is empty, ends with "1 to fill in →".',
      },
    },
  },
  render: () => <MovesBoxWhenLeftForm />,
  play: async ({ canvasElement }) => {
    await typeThenLeaveTheRow(
      canvasElement,
      (box) => userEvent.click(box),
      (nameRow) => userEvent.click(nameRow)
    );
    // the calm rows: a full-width line above each, and no inset hairline under any
    const rows = Array.from(canvasElement.querySelectorAll<HTMLElement>('.readfirst-row[data-field]'));
    await expect(rows.length).toBeGreaterThan(0);
    await expect(rows.map((row) => getComputedStyle(row, '::after').display)).not.toContain('block');
  },
};

export const CompactRowMovesBoxWhenLeftClassic: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The same in the classic look: the Title stays in its box while it is typed in and moves to Set when the Name row is clicked. A hairline runs under each closed row but the last in its box, so none under Title, the last; Name, open, is a band of its own.',
      },
    },
  },
  render: () => <MovesBoxWhenLeftForm appearance='classic' />,
  play: async ({ canvasElement }) => {
    await typeThenLeaveTheRow(
      canvasElement,
      (box) => userEvent.click(box),
      (nameRow) => userEvent.click(nameRow),
      false
    );
    // the classic rows' hairline: under each closed row but the last in its box (Title, closed, is last now); the
    // open row (Name) is its own band and draws none
    const rowsOfSet = Array.from(
      canvasElement
        .querySelector('.readfirst-row-host[data-row="title"]')!
        .closest('.options-readfirst-group')!
        .querySelectorAll<HTMLElement>('.readfirst-row[data-field]')
    );
    await expect(rowsOfSet.map((row) => row.getAttribute('data-field'))).toEqual(['name', 'title']);
    await expect(rowsOfSet.map((row) => getComputedStyle(row, '::after').display)).toEqual(
      rowsOfSet.map((row, index) =>
        row.classList.contains('readfirst-row-editing') || index === rowsOfSet.length - 1 ? 'none' : 'block'
      )
    );
    await expect(rowsOfSet[0]).toHaveClass('readfirst-row-editing');
  },
};

export const CompactRowMovesBoxWhenLeftOnAPhone: Story = {
  tags: ['touch'],
  decorators: [withCoarsePointer],
  parameters: {
    // Interaction-only: the play assertions are the guard.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The same on a phone (390px, touch): the Title, tapped and typed in, stays in its box with the caret in it, and moves to Set when the Name row is tapped.',
      },
    },
  },
  render: () => <MovesBoxWhenLeftForm width={390} />,
  play: async ({ canvasElement }) => {
    await withTouchScreen(async (touch) => {
      await typeThenLeaveTheRow(
        canvasElement,
        async (box) => {
          await touch.tap(box);
          // a tap the page dispatched itself does not move the focus: the finger's would
          if (document.activeElement !== box) box.focus();
        },
        (nameRow) => touch.tap(nameRow)
      );
    });
  },
};

/**
 * The same schema-worded row at a phone-class width.
 *
 * The narrow branch is what makes this worth its own story: below 480px the row
 * stacks the value under the label, so a summary and a preview that were both
 * rewritten to be READ (rather than decoded) have to survive the stacking
 * without wrapping into an unreadable column. `compactNarrow` comes from
 * `useMeasure` on the form's own wrapper, not from a media query, so a narrow
 * container is the honest way to reach the branch here — the viewport-parameter
 * rule applies to media-query components, which this is not.
 */
export const CompactListOfHashReadsInSchemaWordsMobile: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The schema-worded list-of-hash row at a ~360px width: the summary and the renamed preview stack under the field name and stay legible in one column.',
      },
    },
  },
  args: CompactListOfHashReadsInSchemaWords.args,
  decorators: [
    (StoryComponent: React.ComponentType) => (
      <div style={{ maxWidth: 360, margin: '0 auto', border: '1px dashed #ffffff22' }}>
        <StoryComponent />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await _testsWaitForText('Default RBAC');

    // The narrow branch is actually engaged — otherwise this is the desktop
    // story with a border round it, and it would pass while proving nothing.
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-narrow')).toBeTruthy());

    const preview = await waitFor(() => {
      const element = canvasElement.querySelector('.schema-data-view');
      expect(element).toBeTruthy();
      return element!;
    });
    const leafTexts = [...preview.querySelectorAll('*')]
      .filter((element) => element.children.length === 0)
      .map((element) => (element.textContent ?? '').trim());
    expect(leafTexts).toContain('Session Cookie Name');
    for (const stored of ['type', 'cookie_name', 'default']) {
      expect(leafTexts).not.toContain(stored);
    }
  },
};

/** Whether the server's hover of `trim` is shown: what the function is, in its own words. */
const trimHoverShown = () =>
  Array.from(document.querySelectorAll('.reqore-popover-content')).some((popover) =>
    popover.textContent?.includes('Trims whitespace from both sides of a string')
  );

/**
 * The read-first summary of an EXPRESSION: it reads as DPQL, and a template
 * reference inside it used to print as its own raw token — the same reference
 * the editor shows as a named chip. This is the Save Reply row of the Discord
 * assistant template, whose value is
 * `trim($data:{dc_ai_reply.choices[0].message.content})`.
 */
export const CompactExpressionTemplateChips: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact read-first row whose value is an expression wrapping a template reference — the summary reads as DPQL and the reference inside it is a chip named from the template catalog of the form, trim(Choices[0].message.content), rather than its raw $data token or its path. The mouse resting on trim in the open editor shows what the server says of it (Trims whitespace from both sides of a string), and, the row closed, resting on trim in the read-only summary shows the same: the capture leaves that one open.',
      },
    },
    chromatic: { disable: true },
  },
  render: () => (
    <FormEngine
      compact
      name='exprChips'
      stringTemplates={
        {
          items: [
            {
              label: 'Generate AI Reply',
              items: [
                {
                  label: 'Choices',
                  value: '$data:{3.choices}',
                  metadata: { aliasValues: ['$data:{dc_ai_reply.choices}'] },
                },
              ],
            },
          ],
        } as any
      }
      options={
        {
          reply: {
            type: 'string',
            display_name: 'Value',
            desc: 'The new value for the variable',
            supports_expressions: true,
            required: true,
          },
        } as unknown as IQorusFormSchema
      }
      value={
        {
          reply: {
            type: 'string',
            is_expression: true,
            value: {
              exp: 'trim',
              args: [{ type: 'string', value: '$data:{dc_ai_reply.choices[0].message.content}' }],
            },
          },
        } as any
      }
      onChange={fn()}
    />
  ),
  play: async (context) => {
    const { canvasElement } = context;
    await waitFor(() => {
      const summary = canvasElement.querySelector('.readfirst-row .dpql-rendering');
      // The summary keeps its literal text…
      expect(summary?.textContent, 'the row summarizes the expression as DPQL').toContain('trim(');
      // …and the reference inside it is a chip named from the catalogue.
      const chip = Array.from(summary?.querySelectorAll('.reqore-tag') ?? []).find((tag) =>
        tag.textContent?.includes('Choices[0].message.content')
      );
      expect(chip, 'the reference renders as a named chip in the summary').toBeTruthy();
      // Named, so neither the raw token nor the path it resolves.
      expect(summary?.textContent).not.toContain('$data:{');
      expect(summary?.textContent).not.toContain('dc_ai_reply');
    });

    // the frame at the size it is captured at: the mouse is on what it hovers when the hover is captured
    await atTheCaptureSize(context.parameters);
    // a function says what it is: in the editor, the row opened...
    await userEvent.click(canvasElement.querySelector<HTMLElement>('.readfirst-row')!);
    const editor = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(
        '[data-field="reply"] [contenteditable="true"]'
      );
      expect(element, 'the open editor').toBeTruthy();
      return element!;
    });
    await waitFor(() => expect(editor.textContent).toContain('trim'));
    await restMouseOn(editor, middleOf(editor, 'trim'));
    await waitFor(() => expect(trimHoverShown(), 'in the editor').toBe(true), { timeout: 10000 });
    await mouseOffThePage();
    await waitFor(() => expect(trimHoverShown()).toBe(false));
    fireEvent.click(canvasElement.querySelector<HTMLElement>('.options-readfirst-done')!);

    // ...and in the summary, read-only, where the capture leaves it open
    const summaryText = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(
        '.readfirst-row .dpql-rendering [data-slate-editor]'
      );
      expect(element, 'the summary').toBeTruthy();
      return element!;
    });
    await restMouseOn(summaryText, middleOf(summaryText, 'trim'));
    await waitFor(() => expect(trimHoverShown(), 'in the summary').toBe(true), {
      timeout: 10000,
    });
  },
};

/**
 * The same row on a surface with NO template catalogue — the Automation Hub
 * template preview, which never fetches one. There is no name to resolve the
 * reference to, so the chip carries the reference's own path: the wrapper still
 * reads as `trim("…")` text, and the reference stops reading as code.
 */
// titled in American English; the export keeps its name, so the story keeps its id (and its qlip baseline)
export const CompactExpressionWithoutCatalogue: Story = {
  name: 'Compact Expression Without Catalog',
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactExpressionTemplateChips`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact read-first row whose value is an expression wrapping a template reference, with no templates supplied — the summary reads as DPQL and the reference still renders as a chip carrying its own path (data: dc_ai_reply.choices[0].message.content) rather than the raw $data token.',
      },
    },
    chromatic: { disable: true },
  },
  render: () => (
    <FormEngine
      compact
      name='exprNoCatalogue'
      options={
        {
          reply: {
            type: 'string',
            display_name: 'Value',
            desc: 'The new value for the variable',
            supports_expressions: true,
            required: true,
          },
        } as unknown as IQorusFormSchema
      }
      value={
        {
          reply: {
            type: 'string',
            is_expression: true,
            value: {
              exp: 'trim',
              args: [{ type: 'string', value: '$data:{dc_ai_reply.choices[0].message.content}' }],
            },
          },
        } as any
      }
      onChange={fn()}
    />
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      const summary = canvasElement.querySelector('.readfirst-row .dpql-rendering');
      expect(summary?.textContent, 'the row summarizes the expression as DPQL').toContain('trim(');
      const chip = Array.from(summary?.querySelectorAll('.reqore-tag') ?? []).find((tag) =>
        tag.textContent?.includes('dc_ai_reply.choices[0].message.content')
      );
      expect(chip, 'the reference chips even with no catalog').toBeTruthy();
      expect(summary?.textContent, 'the row prints no raw token').not.toContain('$data:{');
    });
  },
};

// --- PR #99: compactCollapsedGroups + compactToolbar --------------------------

/** Find a status box (`Needs attention` / `Set` / `Optional`) by its title.
 *  A collapsed ReqorePanel unmounts its content, so "has no
 *  `.reqore-panel-content`" IS the collapsed assertion. */
const findStatusBox = (title: string) =>
  Array.from(document.querySelectorAll('.options-readfirst-group')).find((panel) => {
    const heading = panel.querySelector('.reqore-panel-title')?.textContent ?? '';
    // The first box is "To fill in" until something in it is a fault.
    return title === 'Needs attention' ? FIRST_BOX_PREFIX.test(heading) : heading.includes(title);
  });

const expectBoxCollapsed = async (title: string) => {
  await waitFor(
    () => {
      const box = findStatusBox(title);
      expect(box, `the "${title}" box renders`).toBeTruthy();
      expect(
        box!.querySelector('.reqore-panel-content'),
        `the "${title}" box is collapsed (content unmounted)`
      ).toBeFalsy();
    },
    { timeout: 10000 }
  );
};

const expectBoxOpen = async (title: string) => {
  await waitFor(
    () => {
      const box = findStatusBox(title);
      expect(box, `the "${title}" box renders`).toBeTruthy();
      expect(
        box!.querySelector('.reqore-panel-content'),
        `the "${title}" box is open (content mounted)`
      ).toBeTruthy();
    },
    { timeout: 10000 }
  );
};

/**
 * The template drawer's combination: a form that is one item in a longer list,
 * where the reader chooses WHICH form to open rather than reading this one.
 */
export const CompactChosenCollapsedBoxes: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a compact form with `compactCollapsedGroups={['set', 'optional']}` — the Set and Optional boxes start collapsed while Needs attention stays open, and typing a search query forces every box open (a collapsed panel unmounts its content, so a match inside one would be unreachable); clearing the query collapses them again.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactFieldsMenuSchema,
    value: CompactValue,
    groups: CompactGroups,
    compactCollapsedGroups: ['set', 'optional'],
  },
  play: async () => {
    // Needs attention is not in the collapse list — its row is on screen.
    await expectBoxOpen('Needs attention');
    await _testsWaitForText('Description');

    // Set and Optional start collapsed: headers present, rows unmounted.
    await expectBoxCollapsed('Set');
    await expectBoxCollapsed('Optional');
    await _testsWaitForTextToNotExist('order-fulfilment');

    // A search overrides the collapse list — the matching Set row surfaces…
    await _testsChangeStringField({
      selector: 'input[placeholder="Filter fields..."]',
      value: 'name',
    });
    await expectBoxOpen('Set');
    await _testsWaitForText('order-fulfilment');

    // …and clearing the query hands control back to the collapse list.
    await _testsChangeStringField({
      selector: 'input[placeholder="Filter fields..."]',
      value: '',
    });
    await expectBoxCollapsed('Set');
    await _testsWaitForTextToNotExist('order-fulfilment');
  },
};

export const CompactToolbarHidden: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a compact form with `compactToolbar={false}` — the readiness line, search, field picker and help button are all gone, and the header carries only the consumer's own `compactPanelProps.actions`; the rows themselves are untouched.",
      },
    },
  },
  args: {
    ...Compact.args,
    compactToolbar: false,
    compactPanelProps: {
      label: 'Save Reply',
      actions: [{ label: 'Apply', icon: 'CheckLine', responsive: false }],
    },
  },
  play: async () => {
    // The rows and the consumer's own header action render…
    await _testsWaitForText('order-fulfilment');
    await _testsWaitForText('Apply');

    // …and none of the engine's toolbar does.
    await waitFor(() => {
      expect(document.querySelector('.options-readfirst-completion')).toBeFalsy();
      expect(document.querySelector('input[placeholder="Filter fields..."]')).toBeFalsy();
      expect(document.querySelector('.options-readfirst-fields')).toBeFalsy();
      expect(document.querySelector('.options-readfirst-descriptions')).toBeFalsy();
    });
  },
};

export const CompactToolbarTrimmed: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with `compactToolbar={{ completion: false, help: false }}` — the keys listed turn their parts off (no readiness line, no help button) while the unlisted ones keep their defaults (search and the field picker still render), proving the object form merges over all-on rather than replacing it.',
      },
    },
  },
  args: {
    ...Compact.args,
    options: CompactFieldsMenuSchema,
    compactToolbar: { completion: false, help: false },
  },
  play: async () => {
    await _testsWaitForText('order-fulfilment');

    // Listed parts are off…
    await waitFor(() => {
      expect(document.querySelector('.options-readfirst-completion')).toBeFalsy();
      expect(document.querySelector('.options-readfirst-descriptions')).toBeFalsy();
    });

    // …unlisted parts keep rendering.
    await waitFor(() => {
      expect(document.querySelector('input[placeholder="Filter fields..."]')).toBeTruthy();
      expect(document.querySelector('.options-readfirst-fields')).toBeTruthy();
    });
  },
};

export const CompactLoneOptionalStaysOpenByDefault: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders an all-optional compact form with NO `compactCollapsedGroups` — the Optional box is the whole form, so it stays open. Collapsing the only box would render a titled card containing one collapsed strip and nothing else, which reads as broken rather than as tidy. This is the default half of the contract; its pair below is what an explicit collapse list changes.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      alpha: { type: 'string', ui_type: 'string', display_name: 'Alpha' },
      beta: { type: 'string', ui_type: 'string', display_name: 'Beta' },
    } as unknown as IOptionsSchema,
    value: {} as IOptions,
  },
  play: async () => {
    // No collapse list was passed, so the invariant holds and the rows are on
    // screen with no click.
    await expectBoxOpen('Optional');
    await _testsWaitForText('Alpha');
    await _testsWaitForText('Beta');
  },
};

export const CompactCollapseListCollapsesLoneOptional: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the same all-optional form with an explicit `compactCollapsedGroups={['optional']}` — and this time the Optional box IS collapsed. Passing the prop waives the \"never collapse the sole box\" invariant: it is a default, not a law. A host that supplies its own heading and explanation around the form — a run-options panel headed \"Change a setting for this run\", say — has already told the reader what the card is, and has asked for the settings to start folded away. The default (the story above) is unchanged for every caller that says nothing.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      alpha: { type: 'string', ui_type: 'string', display_name: 'Alpha' },
      beta: { type: 'string', ui_type: 'string', display_name: 'Beta' },
    } as unknown as IOptionsSchema,
    value: {} as IOptions,
    compactCollapsedGroups: ['optional'],
  },
  play: async () => {
    // The caller asked for it folded, so it is folded even though it is the
    // only box: `ReqorePanel` unmounts collapsed content, so the rows are gone.
    await expectBoxCollapsed('Optional');
  },
};

/** Ten optional text fields: a form that is all Optional, taller than the box it scrolls in. */
const ALL_OPTIONAL_OPTIONS = Object.fromEntries(
  [
    ['description', 'Description'],
    ['owner', 'Owner'],
    ['team', 'Team'],
    ['region', 'Region'],
    ['schedule', 'Schedule'],
    ['contact', 'Contact'],
    ['notes', 'Notes'],
    ['label', 'Label'],
    ['source', 'Source'],
    ['target', 'Target'],
  ].map(([name, display_name]) => [name, { type: 'string', ui_type: 'string', display_name }])
) as unknown as IOptionsSchema;

const AllOptionalScrollingForm = () => {
  const [value, setValue] = useState<IOptions>({} as IOptions);
  return (
    <div style={{ height: 320, overflow: 'auto' }}>
      <FormEngine
        compact
        name='all-optional'
        expandMode='multi'
        minColumnWidth='300px'
        options={ALL_OPTIONAL_OPTIONS}
        value={value}
        onChange={(_name, next) => setValue((next ?? {}) as IOptions)}
      />
    </div>
  );
};

export const CompactOptionalRowStaysWhileTyped: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard; the end state is an ordinary form with a Set box
    // above an open Optional box.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a form that is all optional, open as one Optional box. "Nightly export" typed into Description stays in the Optional box while the caret is in it, and the box stays open. Clicking Owner then moves Description to Set: Owner stays where it was on the screen, opens with the caret in it, and the Optional box stays open.',
      },
    },
  },
  render: () => <AllOptionalScrollingForm />,
  play: async ({ canvasElement }) => {
    const readRow = (field: string) =>
      canvasElement.querySelector<HTMLElement>(`.readfirst-row[data-field="${field}"]`);
    const textBoxOf = (field: string) =>
      canvasElement.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[data-field="${field}"] input, [data-field="${field}"] textarea`
      );
    const boxOf = (field: string) =>
      canvasElement
        .querySelector(`[data-field="${field}"]`)
        ?.closest('.options-readfirst-group')
        ?.querySelector('.reqore-panel-title')?.textContent ?? '';
    const host = (field: string) =>
      canvasElement.querySelector(`.readfirst-row-host[data-row="${field}"]`);
    await expectBoxOpen('Optional');
    await waitFor(() => expect(readRow('description')).toBeTruthy());
    const descriptionHost = host('description');

    await userEvent.click(readRow('description')!);
    const box = await waitFor(() => {
      expect(textBoxOf('description')).toBeTruthy();
      expect(document.activeElement).toBe(textBoxOf('description'));
      return textBoxOf('description')!;
    });
    await userEvent.keyboard('Nightly export');
    await waitFor(() => expect(box.value).toBe('Nightly export'));
    // set, and still where it was typed, the caret in it, the Optional box open and no Set box yet
    await expect(boxOf('description')).toMatch(/^Optional/);
    await expect(document.activeElement).toBe(box);
    await expect(box.selectionStart).toBe('Nightly export'.length);
    await expect(findStatusBox('Set')).toBeFalsy();
    await expectBoxOpen('Optional');

    // the person goes to Owner: Description moves to Set, and Owner stays where it was on the screen
    const ownerTop = readRow('owner')!.getBoundingClientRect().top;
    await userEvent.click(readRow('owner')!);
    await waitFor(() => expect(boxOf('description')).toMatch(/^Set/));
    await expect(host('description')).toBe(descriptionHost);
    const owner = await waitFor(() => {
      expect(textBoxOf('owner')).toBeTruthy();
      expect(document.activeElement).toBe(textBoxOf('owner'));
      return textBoxOf('owner')!;
    });
    await expect(boxOf('owner')).toMatch(/^Optional/);
    await expectBoxOpen('Optional');
    const ownerRow = canvasElement.querySelector<HTMLElement>('[data-field="owner"]')!;
    await waitFor(() =>
      expect(Math.abs(ownerRow.getBoundingClientRect().top - ownerTop)).toBeLessThan(2)
    );
    await userEvent.keyboard('Data team');
    await waitFor(() => expect(owner.value).toBe('Data team'));
  },
};

export const CompactNoSearchCollapseIsFinal: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactChosenCollapsedBoxes`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders a compact form with `compactToolbar={{ search: false }}` and `compactCollapsedGroups={['set']}` — with the search gone there is no query to force a box open, so the collapse list fully determines what is open: Set stays collapsed, and Optional (not listed — the list replaces the default rather than adding to it) renders open.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: CompactFieldsMenuSchema,
    value: CompactValue,
    groups: CompactGroups,
    compactCollapsedGroups: ['set'],
    compactToolbar: { search: false },
  },
  play: async () => {
    await _testsWaitForText('Description');

    // No search input — nothing can override the collapse list.
    await waitFor(() =>
      expect(document.querySelector('input[placeholder="Filter fields..."]')).toBeFalsy()
    );

    // Set is collapsed for good; Optional is NOT in the list, so it is open —
    // the list replaces the `['optional']` default rather than extending it.
    await expectBoxCollapsed('Set');
    await expectBoxOpen('Optional');
    await _testsWaitForTextToNotExist('order-fulfilment');
  },
};

/**
 * A field that opens as a CARD can be cancelled.
 *
 * Which shape an open field takes is decided by its type: `COMPACT_COMPLEX_TYPES`
 * includes `any`, so an `any`-typed option — a test assertion's Expected Value, a
 * Qog action state option — never edits inline and always opens the card below.
 *
 * The card's action strip had no Cancel and no Revert, and the Escape handler
 * lives on the inline row's editor, so a card ignored it. Every way out of a
 * card therefore COMMITTED: Done, clicking away, and Escape. There was no way to
 * abandon an edit and get the original value back.
 */
export const CompactCardCancelDiscardsTheEdit: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Opens an `any`-typed option (which always opens as a card), edits it, then cancels — the original value comes back. Cancel appears only once there is something to discard.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      expected_value: {
        type: 'any',
        display_name: 'Expected Value',
        short_desc: 'What the checked value should be',
      },
    } as never,
    value: {
      expected_value: { type: 'string', value: 'original' },
    } as never,
  },
  play: async ({ canvasElement }) => {
    await _testsClickText('Expected Value');
    // the card, not the inline row - this is the shape the bug lived in
    await waitFor(() =>
      expect(canvasElement.querySelector('.options-readfirst-card')).toBeTruthy()
    );

    // Nothing typed yet: Cancel would do exactly what Done does, so it is not
    // offered. Two buttons differing in name but not in effect are worse than one.
    expect(canvasElement.querySelector('.options-readfirst-cancel')).toBeNull();

    await _testsChangeStringField({
      selector: '.options-readfirst-card .reqore-textarea',
      value: 'edited',
    });
    await waitFor(() =>
      expect(canvasElement.querySelector('.options-readfirst-cancel')).toBeTruthy()
    );

    await _testsClickButton({ selector: '.options-readfirst-cancel' });
    await _testsWaitForText('original');
    await _testsWaitForTextToNotExist('edited');
  },
};

/**
 * Escape discards from a card, exactly as it does from the inline row.
 *
 * Escape is the one keystroke every editor treats as "get me out of this without
 * saving". The card ignored it entirely, which made the keystroke a silent
 * commit — the quietest possible way to keep something the author was trying to
 * throw away.
 */
export const CompactCardEscapeDiscardsTheEdit: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Edits an `any`-typed option in its card and presses Escape — the edit is discarded rather than kept, matching the inline row.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      expected_value: {
        type: 'any',
        display_name: 'Expected Value',
        short_desc: 'What the checked value should be',
      },
    } as never,
    value: {
      expected_value: { type: 'string', value: 'original' },
    } as never,
  },
  play: async ({ canvasElement }) => {
    await _testsClickText('Expected Value');
    await waitFor(() =>
      expect(canvasElement.querySelector('.options-readfirst-card')).toBeTruthy()
    );

    await _testsChangeStringField({
      selector: '.options-readfirst-card .reqore-textarea',
      value: 'edited',
    });
    await _testsWaitForText('edited');

    // Fired on the editor itself, which is where the key actually lands: the
    // handler sits on a wrapper around the editor, and events bubble UP.
    const editor = canvasElement.querySelector(
      '.options-readfirst-card .reqore-textarea'
    ) as HTMLElement;
    fireEvent.keyDown(editor, { key: 'Escape' });

    await _testsWaitForText('original');
    await _testsWaitForTextToNotExist('edited');
  },
};

/**
 * An unset field shows the default the server will use, not an em-dash.
 *
 * A field with no value of its own but a declared `default_value` is not
 * unanswered — the default is what the server will apply if the field is left
 * alone. The row used to say the opposite, rendering the same em-dash as a
 * field with no default at all, so the only place a default surfaced was a
 * `Default: …` line behind the info toggle, and only when the schema also
 * supplied `default_value_desc`.
 *
 * Both halves have to hold together, which is why they share one frame here:
 * the default is VISIBLE, and the field is still NOT SET. Author keeps the
 * dimmed italic treatment of an unanswered row and stays in the Optional box —
 * if it ever moved to Set, the change would have achieved nothing.
 *
 * The motivating case is Qorus's `author` field, which every create form
 * carries. It was served the current username as its VALUE, so Author occupied
 * a row in the Set box of every create form to say only what the server was
 * going to do anyway. Serving it as a default fixes the bucketing; without this
 * change it would have made the information disappear instead.
 */
export const CompactUnsetFieldShowsItsDefault: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form holding the three value treatments side by side: Author and Mode are unset but declare a default, so each row shows the default it will contribute; Notes has no default and keeps the em-dash; Name carries a real value. The defaulted rows stay dimmed and stay in the Optional box — showing a default does not make a field count as answered.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    // This story is about what a rendered row SAYS, so every box is open.
    // `compactCollapsedGroups` is a default parameter, so passing a value
    // REPLACES the ['optional'] default rather than adding to it.
    compactCollapsedGroups: [],
    options: {
      name: { type: 'string', display_name: 'Name', required: true },
      // the shape the server sends: `default_value` UI-wrapped as {type, value}
      author: {
        type: 'string',
        display_name: 'Author',
        short_desc: 'Who the object will be attributed to',
        default_value: { type: 'string', value: 'dnichols' },
      },
      // a bare default, with no envelope, is equally valid
      mode: {
        type: 'string',
        display_name: 'Mode',
        short_desc: 'How the run treats side effects',
        default_value: 'simulate',
      },
      // no default at all — the em-dash is the honest answer for this one
      notes: { type: 'string', display_name: 'Notes' },
    } as never,
    value: {
      name: { type: 'string', value: 'my-test' },
    } as never,
  },
  play: async ({ canvasElement }) => {
    const rowText = (field: string) =>
      canvasElement
        .querySelector(`[data-field="${field}"] .options-readfirst-valuetext`)
        ?.textContent?.trim();

    await waitFor(() => expect(canvasElement.querySelector('[data-field="author"]')).toBeTruthy());

    // The default is what the row shows, through the same formatter a real
    // value goes through
    await waitFor(() => expect(rowText('author')).toBe('dnichols'));
    expect(rowText('mode')).toBe('simulate');

    // …and a field with nothing to fall back on still says so
    expect(rowText('notes')).toBe('—');

    // The other half of the fix: visible, but still NOT answered. Author must
    // stay in Optional — landing in Set is the regression this guards.
    const authorBox = canvasElement
      .querySelector('[data-field="author"]')
      ?.closest('.options-readfirst-group');
    expect(authorBox?.textContent).toContain('Optional');
  },
};

/**
 * A capped box folds its remainder behind a row, not a scrap of text.
 *
 * `maxFieldsShown` caps how many rows any status box shows — Needs attention,
 * Set and Optional alike — so a long form stays scannable instead of making the
 * reader page past one box to reach the next.
 *
 * The control that reveals the rest IS a field row: same grid, same padding,
 * same hover, so it lines up with the rows above rather than floating in the
 * box's corner. A dashed edge and a chevron are what say it is not itself a
 * field — nothing on it can be set.
 */
export const CompactMaxFieldsShown: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with `maxFieldsShown: 3`, so each status box shows three rows and folds the rest behind a quiet "N more fields" last row. Clicking that row reveals the remainder and the label becomes "Show fewer".',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    compactCollapsedGroups: [],
    maxFieldsShown: 3,
    options: {
      alpha: { type: 'string', display_name: 'Alpha' },
      bravo: { type: 'string', display_name: 'Bravo' },
      charlie: { type: 'string', display_name: 'Charlie' },
      delta: { type: 'string', display_name: 'Delta' },
      echo: { type: 'string', display_name: 'Echo' },
      foxtrot: { type: 'string', display_name: 'Foxtrot' },
    } as never,
    value: {} as never,
  },
  play: async ({ canvasElement }) => {
    // Three shown, three folded — the control counts what is not on screen
    await _testsWaitForText('3 more optional fields');
    await _testsWaitForText('Alpha');
    await _testsWaitForTextToNotExist('Foxtrot');

    // It is a ROW, not a bare line of text: it carries the row class, so it
    // inherits the grid and padding the fields above it use
    const more = canvasElement.querySelector('.options-readfirst-more') as HTMLElement;
    expect(more).toBeTruthy();
    expect(more.classList.contains('readfirst-row')).toBe(true);
    expect(more.getAttribute('aria-expanded')).toBe('false');

    // A quiet last row: the same 1px hairline above it as between the fields, and
    // no dashed box around it (the classic look draws one).
    const edge = getComputedStyle(more);
    expect(edge.borderTopStyle).toBe('solid');
    expect(edge.borderTopWidth).toBe('1px');
    expect(edge.borderBottomStyle).toBe('none');
    // …and it inherits the rows' geometry rather than inventing its own
    expect(edge.paddingLeft).toBe(
      getComputedStyle(
        canvasElement.querySelector('.readfirst-row:not(.readfirst-more-row)') as HTMLElement
      ).paddingLeft
    );

    fireEvent.click(more);

    await _testsWaitForText('Foxtrot');
    await _testsWaitForText('Show fewer');
    expect(
      (canvasElement.querySelector('.options-readfirst-more') as HTMLElement).getAttribute(
        'aria-expanded'
      )
    ).toBe('true');
  },
};

/**
 * An uncapped form is unchanged.
 *
 * `maxFieldsShown` is opt-in: without it every box shows every row it holds and
 * no control renders at all. The story exists so that stays true — a default
 * that quietly started folding rows would hide fields from every consumer that
 * never asked for it.
 */
export const CompactNoMaxFieldsShown: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactLoneOptionalStaysOpenByDefault`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the same form with no `maxFieldsShown` — every row shows and no "more fields" control appears.',
      },
    },
  },
  args: {
    ...CompactMaxFieldsShown.args,
    maxFieldsShown: undefined,
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('Foxtrot');
    expect(canvasElement.querySelector('.options-readfirst-more')).toBeNull();
  },
};

/**
 * A test's cases read as chips on the collapsed row.
 *
 * `test-cases` is a renderer-only `ui_type`, so it reached none of the typed
 * branches in `renderReadFirstValue` and fell through to the generic summary,
 * which flattens the array of case hashes to `"case_1, resolved_expected_values"`.
 * The table the row opens already draws each name as a chip, so the collapsed
 * row was the only surface still printing an identifier as prose.
 *
 * The fall-throughs are the point of the other two fields: chips are all-or-
 * nothing, because a partly-chipped row reads as though the unnamed cases were
 * missing entirely.
 */
export const CompactRowTestCaseChips: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a collapsed `test-cases` row: every case name is a chip, matching the cases table the row opens. A value whose entries are not all named, and an empty value, keep the plain summary instead — chips are all-or-nothing.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: {
      cases: {
        type: 'list',
        value: [
          { name: 'case_1', desc: 'the happy path' },
          { name: 'resolved_expected_values', desc: 'reference resolution' },
        ],
      },
      mixed: {
        type: 'list',
        value: [{ name: 'case_1' }, { desc: 'a case that has no name yet' }],
      },
      none: { type: 'list', value: [] },
    },
    // Cast for the same reason the markdown/cron/dpql stories need one: a
    // renderer-only `ui_type` names an EDITOR, and ts-toolkit's `TQorusType`
    // enumerates STORAGE types, so it has no member for one.
    options: {
      cases: { type: 'list', ui_type: 'test-cases', display_name: 'Cases' },
      mixed: { type: 'list', ui_type: 'test-cases', display_name: 'Mixed' },
      none: { type: 'list', ui_type: 'test-cases', display_name: 'None' },
    } as never,
  },
  play: async ({ canvasElement }) => {
    // (a) Every case name is a chip, in order.
    await waitFor(
      () => {
        const chips = canvasElement.querySelectorAll(
          '[data-field="cases"] .options-readfirst-case-tag'
        );
        expect(chips.length).toBe(2);
        expect(Array.from(chips).map((chip) => chip.textContent?.trim())).toEqual([
          'case_1',
          'resolved_expected_values',
        ]);
      },
      { timeout: 5000 }
    );

    // (b) …and the comma-joined prose they replace is gone. Asserting the text
    //     rather than only the chip count: the first cut rendered the chips
    //     BESIDE the summary, which is the same identifiers twice.
    const casesText =
      canvasElement
        .querySelector('[data-field="cases"] .options-readfirst-valuetext')
        ?.textContent?.trim() ?? '';
    expect(casesText).not.toContain('case_1,');

    // (c) NEGATIVE: one entry has no name, so no entry is chipped — a
    //     half-chipped row would read as though that case were missing.
    const mixedRow = canvasElement.querySelector('[data-field="mixed"]');
    expect(mixedRow?.querySelectorAll('.options-readfirst-case-tag').length).toBe(0);

    // (d) NEGATIVE: an empty value is not a SET value, so it never reaches
    //     this branch at all — its row sits in the collapsed optional group and
    //     is not in the DOM. Counting canvas-wide says the same thing more
    //     strongly than probing for a row that does not exist: the only chips
    //     on the whole form are the two named cases, so neither the unnamed nor
    //     the empty field contributed one.
    expect(canvasElement.querySelectorAll('.options-readfirst-case-tag').length).toBe(2);

    // (e) a case's name is a gray reference, never blue (blue says only that a filter is on)
    for (const chip of canvasElement.querySelectorAll('.options-readfirst-case-tag')) {
      expectGrayChip(chip, `the case ${chip.textContent?.trim()}`);
    }
  },
};

/**
 * Clear-value is offered only when there is something to clear.
 *
 * `[]` is neither `undefined`, `null` nor `''`, so a list field whose last item
 * had just been removed went on showing the red clear button, and confirming it
 * cleared nothing. It is visible wherever a list field stays open — a test's
 * cases table sits above exactly such a button once its last case is deleted.
 *
 * Both fields here are lists with the same schema; only the value differs, so
 * the button's presence is decided by the value alone.
 */
export const ClearValueOnlyWhenThereIsAValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Two list fields open: the one with items offers Clear value in its ⋯; the same field with an empty list does not, because there is nothing to clear.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    /* Both rows OPEN, as a consumer that opens a field by default puts it
       permanently on screen; the item under test is in each one's ⋯. */
    initialExpandedOptions: ['filled', 'emptied'],
    value: {
      filled: { type: 'list', value: ['alpha', 'beta'] },
      emptied: { type: 'list', value: [] },
    },
    options: {
      /* Both REQUIRED, like a test's `cases`. An unset optional field folds
         into the collapsed Optional box and is not in the DOM at all, so an
         empty list only stays on screen — where this button can be misclicked —
         when the field is one the form insists on. */
      filled: {
        type: 'list',
        ui_type: 'list',
        element_type: 'string',
        display_name: 'Filled',
        required: true,
      },
      emptied: {
        type: 'list',
        ui_type: 'list',
        element_type: 'string',
        display_name: 'Emptied',
        required: true,
      },
    } as never,
  },
  play: async ({ canvasElement }) => {
    await waitFor(
      () => {
        expect(canvasElement.querySelector('[data-field="filled"]')).toBeTruthy();
      },
      { timeout: 5000 }
    );

    // (a) items present -> its ⋯ offers Clear value
    const filled = canvasElement.querySelector('[data-field="filled"]')!;
    expect(await fieldMenuOffers(filled, 'options-readfirst-clear')).toBe(true);

    // (b) empty list -> nothing to clear, so no item and no dialog to reach
    const emptied = canvasElement.querySelector('[data-field="emptied"]');
    expect(emptied).toBeTruthy();
    expect(await fieldMenuOffers(emptied!, 'options-readfirst-clear')).toBe(false);
  },
};

/**
 * A creatable picker is ONE control, not two.
 *
 * `rendersCreatableValueSelect` exists so that exactly one of the two renderers
 * draws the value: the chip picker holds it and offers the candidates, and the
 * raw editor stands down. It asked for `type === 'string'` — but a picker field
 * declares a storage type (`*string`) AND a `ui_type` (`select-string`), and by
 * the time the schema arrives the two are flattened to `type: 'select-string'`.
 * So neither renderer stood down: the picker drew the value, and the
 * saved-and-suggested list drew the same candidates again beneath it.
 *
 * It showed on a test's service-method step, where Service and Method offered
 * 183 and 7 values twice over in two controls that set one value each.
 */
export const CreatablePickerIsOneControl: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A creatable select-string with candidates renders a single picker that both holds the value and offers the list — not a picker plus a second "Saved & suggested values" control listing the same items.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    initialExpandedOptions: ['method'],
    value: { method: { type: 'select-string', value: 'init' } },
    options: {
      method: {
        type: 'select-string',
        ui_type: 'select-string',
        display_name: 'Method',
        required: true,
        allowed_values_creatable: true,
        allowed_values: [
          { display_name: 'init', value: { type: 'string', value: 'init' } },
          { display_name: 'start', value: { type: 'string', value: 'start' } },
          { display_name: 'stop', value: { type: 'string', value: 'stop' } },
        ],
      },
    } as never,
  },
  play: async ({ canvasElement }) => {
    const row = await waitFor(
      () => {
        const el = canvasElement.querySelector('[data-field="method"]');
        expect(el).toBeTruthy();
        return el as HTMLElement;
      },
      { timeout: 5000 }
    );

    // The value is still shown and still editable — one control, not none.
    expect(row.textContent).toContain('init');

    // …and the second way to set the same field is gone. Asserting the label
    // rather than a count: it is what the duplicate control announces itself as,
    // and what a reader saw twice.
    expect(row.textContent).not.toContain('Saved & suggested values');
  },
};

/** A creatable field's own placeholder reaches the one control that holds its value. */
export const CreatablePickerShowsTheFieldsPlaceholder: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the empty creatable picker with its placeholder is
    // pictured by `Components/Form/Auto · String With Creatable Allowed Values Shows Its Placeholder`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A form with an empty creatable App field whose schema gives a placeholder: opened, its picker says "Pick an app, or type another" in place of the general prompt.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    initialExpandedOptions: ['app'],
    value: {},
    options: {
      app: {
        type: 'string',
        display_name: 'App',
        required: true,
        placeholder: 'Pick an app, or type another',
        allowed_values_creatable: true,
        allowed_values: [
          { display_name: 'Billing', value: { type: 'string', value: 'billing' } },
          { display_name: 'Inventory', value: { type: 'string', value: 'inventory' } },
          { display_name: 'Shipping', value: { type: 'string', value: 'shipping' } },
        ],
      },
    } as never,
  },
  play: async ({ canvasElement }) => {
    await waitFor(
      () =>
        expect(
          canvasElement.querySelector(
            '[data-field="app"] input[placeholder="Pick an app, or type another"]'
          )
        ).toBeTruthy(),
      { timeout: 5000 }
    );
  },
};

/**
 * A chosen template hovers ONCE, and says what the value is.
 *
 * Two defects met on the same row. The chip carries its own popover and the row
 * carried a native `title` as well, so hovering fired both — in two places, and
 * only the popover appears in a screenshot, which is what makes the pair hard to
 * report. `showsTemplateChips` had already closed this for prose with templates
 * embedded in it; a value that IS one template was left open.
 *
 * And both of them showed the reference — `$._case.title` — which is the
 * grammar's business, not the author's. The catalogue already carries what they
 * want: the entry's name and the prose describing it. The reference stays in the
 * field's own help and in the picker, where it is genuinely needed.
 */
export const TemplateValueHoversOnceAndDescribesItself: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactExpressionTemplateChips`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A row whose value is a chosen template shows one hover — the chip’s own — carrying the value’s name and description rather than the raw reference, and the row adds no second browser tooltip.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: { expected: { type: 'string', value: '$._case.title' } },
    options: {
      expected: {
        type: 'string',
        display_name: 'Expected Value',
        supports_templates: true,
        templates: {
          items: [
            {
              label: 'Values this case captures',
              items: [
                {
                  value: '$._case.title',
                  label: 'title (this case)',
                  // its kind in the catalogue's badge, said in words on hover ("Text.")
                  badge: 'string',
                  description: 'A short line naming what this case verifies.',
                },
              ],
            },
          ],
        },
      },
    } as never,
  },
  play: async ({ canvasElement }) => {
    const row = await waitFor(
      () => {
        const el = canvasElement.querySelector('[data-field="expected"]');
        expect(el).toBeTruthy();
        return el as HTMLElement;
      },
      { timeout: 5000 }
    );

    // (a) The row draws the friendly name, not the reference.
    expect(row.textContent).toContain('title (this case)');

    // (b) ONE hover on the value. The row must not add a native `title`
    //     alongside the chip's own popover — the label keeps its own, which is
    //     a different element and a different thing to say.
    const nativeTitles = Array.from(row.querySelectorAll('[title]')).map((el) =>
      el.getAttribute('title')
    );
    expect(nativeTitles).not.toContain('$._case.title');
  },
};

/** The grammar a Qorus test writes its references in — `$.step.field`, which
 *  carries no `$key:` and so matches none of reqraft's own token grammar. */
const SKIP_WHEN_GRAMMAR = /(\$\.[A-Za-z_][\w]*(?:(?:\.[A-Za-z_][\w]*)|(?:\[\d+\]))*)/g;

/** What that case's own picker offers, and the names it offers them under. */
/** The chips under `root` drawn as references nothing names, by what they read, and what each says on hover. */
const expectUnlisted = async (root: HTMLElement, expected: string[]) => {
  await waitFor(() =>
    expect(
      Array.from(root.querySelectorAll<HTMLElement>('.reqraft-reference-unlisted')).map((chip) =>
        chip.textContent?.trim()
      )
    ).toEqual(expected)
  );
  for (const chip of Array.from(
    root.querySelectorAll<HTMLElement>('.reqraft-reference-unlisted')
  )) {
    await userEvent.hover(chip);
    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('.reqore-popover-content')).some((popover) =>
          popover.textContent?.includes('Not a value this case captures')
        )
      ).toBe(true)
    );
    await userEvent.unhover(chip);
  }
};

/** Rests the mouse on an element and returns its hover card, left open. */
const hoverCard = async (element: HTMLElement) => {
  await restMouseOn(element, middleOfElement(element));
  return waitFor(() => {
    const card = Array.from(
      document.querySelectorAll<HTMLElement>('.reqore-popover-content')
    ).pop();
    expect(card, 'the hover card').toBeTruthy();
    return card as HTMLElement;
  });
};

/** What an element's hover card says; the card is put away again. */
const hoverCardOf = async (element: HTMLElement) => {
  const text = (await hoverCard(element)).textContent ?? '';
  await userEvent.unhover(element);
  await mouseOffThePage();
  await waitFor(() => expect(document.querySelector('.reqore-popover-content')).toBeNull());
  return text;
};

/**
 * Allowed values as help shows them: a bold "Allowed values" heading, then a table, a
 * row a value - the exact value as data, its name, its description - in one font size, every cell inside the help.
 */
const expectAllowedValuesHelp = async (root: HTMLElement, values: [string, string, string][]) => {
  const help = await waitFor(() => {
    const el = root.querySelector<HTMLElement>('.allowed-values-help');
    expect(el, 'the allowed values').toBeTruthy();
    return el as HTMLElement;
  });
  const heading = help.querySelector<HTMLElement>('.allowed-values-heading') as HTMLElement;
  expect(heading.textContent).toBe('Allowed values');
  expect(Number(getComputedStyle(heading).fontWeight)).toBeGreaterThanOrEqual(600);
  const table = help.querySelector<HTMLTableElement>('table') as HTMLTableElement;
  expect(table, 'a table, not a list').toBeTruthy();
  expect(Array.from(table.querySelectorAll('th')).map((th) => th.textContent)).toEqual([
    'Value',
    'Name',
    'Description',
  ]);
  const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr'));
  expect(rows.map((row) => Array.from(row.cells).map((cell) => cell.textContent))).toEqual(values);
  // data styling: the exact value in a monospaced face, at the size of the rest
  const code = table.querySelector('code.allowed-value') as HTMLElement;
  expect(getComputedStyle(code).fontFamily).toMatch(/mono|Menlo|Consolas/i);
  const sizes = new Set(
    [heading, ...Array.from(table.querySelectorAll<HTMLElement>('th, td, code'))].map(
      (element) => getComputedStyle(element).fontSize
    )
  );
  expect([...sizes], 'one font size').toHaveLength(1);
  // nothing runs together: a description is its own cell, apart from its value
  for (const row of rows) {
    expect(row.cells[2].getBoundingClientRect().left).toBeGreaterThan(
      (row.cells[0].querySelector('code') as HTMLElement).getBoundingClientRect().right
    );
  }
  // and it fits where it is shown: no cell runs out of the help
  const box = help.getBoundingClientRect();
  for (const cell of Array.from(table.querySelectorAll<HTMLElement>('th, td'))) {
    expect(cell.getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 0.5);
  }
  expect(box.right).toBeLessThanOrEqual(window.innerWidth + 0.5);
};

const SKIP_WHEN_TEMPLATES = {
  items: [
    {
      label: 'Values this case captures',
      items: [
        {
          value: '$._case.mode',
          label: 'mode (this case)',
          badge: 'string',
          description: 'How this case runs.',
          // the values it is one of: its hover lists them, as help lists allowed values
          allowed_values: [
            {
              display_name: 'Live',
              short_desc: 'Calls the real services',
              value: { type: 'string', value: 'live' },
            },
            {
              display_name: 'Simulated',
              short_desc: 'Calls stand-ins; nothing leaves the test',
              value: { type: 'string', value: 'simulate' },
            },
          ],
        },
      ],
    },
  ],
};

/**
 * A value that MENTIONS a reference reads as a sentence, not as a token.
 *
 * The story above closed the case where the value IS one template. This is the
 * one next to it, and it is the shape a condition actually arrives in: a
 * comparison the author wrote with a reference inside it. It matched neither the
 * whole-value template branch nor the rich-text one, so it fell all the way
 * through to the plain string and the row printed `$._case.mode != 'simulate'` —
 * the engine's spelling of a value the author had picked by name, on a surface
 * whose only job is to show them what they wrote.
 *
 * Reported against a test case's **Skip when** field, where the case list above
 * the drawer already named the reference and the drawer beneath it did not.
 *
 * Both halves matter. The reference becomes the chip the picker offered; the
 * comparison is the author's own text and survives exactly as typed.
 */
export const AValueThatMentionsATemplateReadsAsOne: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A row whose value holds a reference inside the author’s own text — a skip-when predicate — draws the reference as the chip the picker names it by and leaves the comparison beside it exactly as written, instead of printing the raw token. Each option says what it is with its (?) help, as the Qorus IDE describes Skip when (an option without its description has no help to open).',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    value: {
      skip_when: { type: 'string', value: "$._case.mode != 'simulate'" },
      // The same value one level down, so the row's own line and the preview it
      // opens are compared against each other in one story.
      guard: {
        type: 'hash',
        value: { when: { type: 'string', value: "$._case.mode != 'simulate'" } },
      },
    },
    options: {
      skip_when: {
        type: 'string',
        display_name: 'Skip when',
        // help in the author's words: what the option does and how to fill it in, never its grammar (the
        // host's CaseDrawer gets the same words)
        short_desc: 'Skip this case when the condition holds',
        desc: 'Choose a value this case captures and what it must be. When that holds, the whole case (its setup, checks and clean-up) is skipped instead of run. Leave it empty to always run the case.',
        supports_templates: true,
        // The grammar this host writes its references in — `$.step.field`, which
        // carries no `$key:` and so matches none of reqraft's own token grammar.
        // A field that speaks one says so, exactly as it hands down its list.
        templateToken: SKIP_WHEN_GRAMMAR,
        templates: SKIP_WHEN_TEMPLATES,
      },
      guard: {
        type: 'hash',
        display_name: 'Guard',
        short_desc: 'The conditions this case runs under',
        desc: 'Add a condition for each thing that must hold for the case to run. The case runs only while every one of them holds.',
        arg_schema: {
          when: {
            type: 'string',
            display_name: 'When',
            short_desc: 'A condition the case runs under',
            desc: 'Choose a value this case captures and what it must be. The case runs only while that holds.',
            supports_templates: true,
            templateToken: SKIP_WHEN_GRAMMAR,
            templates: SKIP_WHEN_TEMPLATES,
          },
        },
      },
    } as never,
  },
  play: async ({ canvasElement }) => {
    const row = await waitFor(
      () => {
        const el = canvasElement.querySelector('[data-field="skip_when"]');
        expect(el).toBeTruthy();
        return el as HTMLElement;
      },
      { timeout: 5000 }
    );

    // (a) The reference wears the name it was chosen by, on a chip.
    const chip = await waitFor(() => {
      const el = row.querySelector('.reqraft-template-chip');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    expect(chip.textContent).toContain('mode (this case)');

    // (b) The author's comparison is still there, word for word.
    expect(row.textContent).toContain("!= 'simulate'");

    // Each option offers its help, as an option the Qorus IDE describes does.
    expect(row.querySelector('.options-readfirst-help'), 'the help of Skip when').toBeTruthy();
    expect(
      canvasElement.querySelector('[data-field="guard"] .options-readfirst-help'),
      'the help of Guard'
    ).toBeTruthy();

    // (c) And the engine's own spelling is nowhere on the row — not in its text,
    //     and not in a native tooltip hovering the very thing the chip replaced.
    expect(row.textContent).not.toContain('$._case.mode');
    const nativeTitles = Array.from(row.querySelectorAll('[title]')).map((el) =>
      el.getAttribute('title')
    );
    expect(nativeTitles.some((title) => title?.includes('$._case.mode'))).toBe(false);

    // (d) The schema preview under the hash row is the same value one level
    //     down, and it used to reach the mono cell as a raw string — a row
    //     disagreeing with its own inset about what its value is.
    const preview = await waitFor(() => {
      const el = canvasElement.querySelector('[data-field="guard"] .schema-data-view');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    expect(preview.querySelector('.reqraft-template-chip')?.textContent).toContain(
      'mode (this case)'
    );
    expect(preview.textContent).toContain("!= 'simulate'");
    expect(preview.textContent).not.toContain('$._case.mode');
  },
};

/** Whether the words `name` in `element` are drawn on one line, not broken over two. */
const onOneLine = (element: HTMLElement, name: string) => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = node.textContent?.indexOf(name) ?? -1;
    if (at >= 0) {
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + name.length);
      return (
        new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size === 1
      );
    }
  }
  return false;
};

/** Whether `control` is on the line of the name `name` in `label`: their middles a line's height apart or less. */
const onTheNamesLine = (label: HTMLElement, name: string, control: HTMLElement) => {
  const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = node.textContent?.indexOf(name) ?? -1;
    if (at >= 0) {
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + name.length);
      const text = range.getBoundingClientRect();
      const box = control.getBoundingClientRect();
      return Math.abs(text.top + text.height / 2 - (box.top + box.height / 2)) <= text.height / 2;
    }
  }
  return false;
};

export const AnOptionsHelpIsAButton: Story = {
  ...AValueThatMentionsATemplateReadsAsOne,
  parameters: {
    docs: {
      description: {
        story:
          "Renders the Skip when form. An option's (?) is a button: Tab from the row reaches it, Enter opens the option's help and not the row, and Escape puts the help away. It is the size of the row's other controls (reqore's `small`, 32px), and the focus left on it shows its ring in the capture.",
      },
    },
  },
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    const row = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-field="skip_when"]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    const help = row.querySelector<HTMLElement>('.options-readfirst-help') as HTMLElement;
    expect(help.tagName, 'a button').toBe('BUTTON');
    // on the line of the name it is beside: a button is a block, which put it on a line of its own
    expect(onTheNamesLine(row, 'Skip when', help), "on the name's line").toBe(true);
    expect(help.getAttribute('aria-label')).toBe('Help: Skip when');
    // Tab from the row reaches it
    row.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(help);
    // Enter opens the help, and not the row
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(document.querySelector('.reqore-modal')?.textContent).toContain(
        'Choose a value this case captures and what it must be.'
      )
    );
    expect(row.classList.contains('readfirst-row-editing'), 'the row stays closed').toBe(false);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('.reqore-modal')).toBeFalsy());
    // the size of the row's other controls, reqore's `small`, as on a touch screen (On A Touch Screen)
    expect(Math.round(help.getBoundingClientRect().height)).toBe(32);
    // its focus is seen: a ring
    help.focus();
    await waitFor(() => expect(getComputedStyle(help).outlineStyle).toBe('solid'));
    expect(parseFloat(getComputedStyle(help).outlineWidth)).toBeGreaterThanOrEqual(2);
  },
};

export const AnOptionsHelpIsAButtonOnATouchScreen: Story = {
  ...AnOptionsHelpIsAButton,
  parameters: {
    ...AnOptionsHelpIsAButton.parameters,
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          "The same form on a phone, where the pointer is a finger: the (?) is a finger's size (`small`), and a tap on it opens the help and not the row.",
      },
    },
  },
  decorators: [withCoarsePointer],
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    const row = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-field="skip_when"]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    const help = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.options-readfirst-help');
      expect(el).toBeTruthy();
      // a finger's size, reqore's `small`
      expect(Math.round((el as HTMLElement).getBoundingClientRect().height)).toBe(32);
      return el as HTMLElement;
    });
    expect(onTheNamesLine(row, 'Skip when', help), "on the name's line").toBe(true);
    await userEvent.click(help);
    await waitFor(() =>
      expect(document.querySelector('.reqore-modal')?.textContent).toContain(
        'Choose a value this case captures and what it must be.'
      )
    );
    expect(row.classList.contains('readfirst-row-editing'), 'the row stays closed').toBe(false);
  },
};

/**
 * The editor a row opens recognises the SAME references the row does.
 *
 * The story above asserts the two READ surfaces — the collapsed row and the
 * schema preview under a hash row. Neither of them opens anything, and the
 * editor was the surface that disagreed: `templateTextSegments` took the
 * field's declared grammar, while `templateTextToNodes` had no grammar
 * parameter at all and knew only reqraft's built-in `$key:{path}`. So a host's
 * own spelling was a named chip on the row and raw text the moment the author
 * clicked it — the same defect as before, pointing the other way.
 *
 * Both now resolve references through one `lineReferenceSpans`, and the field's
 * `templateToken` reaches the editor as a prop. This opens the row and asserts
 * the chip is still a chip, with the author's comparison beside it.
 */
export const AHostGrammarSurvivesTheEditorTheRowOpens: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Opens the Skip when row whose field declares its own token grammar — the reference stays the chip the picker names it by inside the editor, with the author’s comparison beside it, instead of reverting to its raw spelling. The second reference, $._case.attempt, is one the case does not capture and its host does not know: its chip says so, in warning colors and with the hover "Not a value this case captures", on the row and in the editor.',
      },
    },
  },
  args: {
    ...AValueThatMentionsATemplateReadsAsOne.args,
    // the host's words for a reference nothing names (the Qorus IDE: a test case's values)
    templateReferences: { unlistedHint: 'Not a value this case captures' },
    /* A SECOND reference the catalogue does not list. It is the one that
       separates the two mechanisms: `$._case.mode` is an offered value and
       would be found by matching the catalogue's literals alone, while
       `$._case.attempt` exists only as far as the declared grammar says it
       does. A surface that has not been given the grammar draws one chip
       here and the raw spelling of the other. */
    value: {
      skip_when: {
        type: 'string',
        value: "$._case.mode != 'simulate' && $._case.attempt == 1",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const row = await waitFor(
      () => {
        const el = canvasElement.querySelector('[data-field="skip_when"]');
        expect(el).toBeTruthy();
        return el as HTMLElement;
      },
      { timeout: 5000 }
    );

    // The collapsed row draws BOTH — the named one and the one only the
    // grammar knows the extent of.
    await waitFor(() =>
      expect(
        Array.from(row.querySelectorAll('.reqraft-template-chip')).map((chip) =>
          chip.textContent?.trim()
        )
      ).toEqual(['mode (this case)', '$._case.attempt'])
    );
    // the one nothing names says so: a chip is there to keep the technical format from the reader
    await expectUnlisted(row, ['$._case.attempt']);

    // Open the row.
    fireEvent.click(row);
    await waitFor(() => expect(canvasElement.querySelector('.readfirst-row-editing')).toBeTruthy(), {
      timeout: 5000,
    });

    // The editor draws the same reference as the same name.
    const editor = await waitFor(
      () => {
        const el = canvasElement.querySelector<HTMLElement>(
          '[data-field="skip_when"] [contenteditable="true"]'
        );
        expect(el).toBeTruthy();
        return el!;
      },
      { timeout: 10000 }
    );
    await waitFor(
      () =>
        expect(
          Array.from(editor.querySelectorAll('.reqore-tag')).map((chip) => chip.textContent?.trim())
        ).toEqual(['mode (this case)', '$._case.attempt']),
      { timeout: 10000 }
    );

    // And the comparison the author wrote is beside them, unchanged — while
    // the engine's own spelling of the NAMED reference is nowhere in the
    // editor. (`$._case.attempt` has no name to wear: an unnamed reference is
    // its own honest label, and it is a chip either way.)
    expect(editor.textContent).toContain("!= 'simulate'");
    expect(editor.textContent).toContain('== 1');
    expect(editor.textContent).not.toContain('$._case.mode');
    // and the editor says of the unnamed one what the row says
    await expectUnlisted(editor, ['$._case.attempt']);
  },
};

export const AReferenceItsHostKnowsWearsItsName: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The same Skip when value, from a host that knows $._case.attempt though the case does not list it: it names it "attempt (this case)" and says what it is, so the row reads mode (this case) != \'simulate\' && attempt (this case) == 1, with no reference in its raw spelling and none drawn as a warning. The hover of attempt says what it is; the hover of mode says what it is and lists its allowed values under a bold "Allowed values": live (Live) and simulate (Simulated), each value as data, with its description. The capture leaves that hover open.',
      },
    },
  },
  args: {
    ...AHostGrammarSurvivesTheEditorTheRowOpens.args,
    templateReferences: {
      label: (reference: string) =>
        reference === '$._case.attempt' ? 'attempt (this case)' : undefined,
      describe: (reference: string) =>
        reference === '$._case.attempt' ?
          'How many times this case has run, this run included.'
        : undefined,
      unlistedHint: 'Not a value this case captures',
    },
  },
  play: async ({ canvasElement, parameters }) => {
    // at the size it is captured at: a resize after the play would put the hover it leaves open away
    await atTheCaptureSize(parameters);
    const row = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-field="skip_when"]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await waitFor(() =>
      expect(
        Array.from(row.querySelectorAll('.reqraft-template-chip')).map((chip) =>
          chip.textContent?.trim()
        )
      ).toEqual(['mode (this case)', 'attempt (this case)'])
    );
    await expectUnlisted(row, []);

    const chip = (name: string) =>
      Array.from(row.querySelectorAll<HTMLElement>('.reqraft-template-chip')).find(
        (item) => item.textContent?.trim() === name
      ) as HTMLElement;
    // attempt: what the host says it is
    expect(await hoverCardOf(chip('attempt (this case)'))).toContain(
      'How many times this case has run, this run included.'
    );
    // mode: what it is, and its allowed values, each exact value as data, by its name, described
    const card = await hoverCard(chip('mode (this case)'));
    expect(card.textContent).toContain('How this case runs.');
    // what it is and its allowed values in one size
    const sizes = new Set(
      Array.from(card.querySelectorAll<HTMLElement>('.reference-hover *'))
        .filter((element) => element.children.length === 0 && !!element.textContent?.trim())
        .map((element) => getComputedStyle(element).fontSize)
    );
    expect([...sizes], 'one font size in the hover').toHaveLength(1);
    await expectAllowedValuesHelp(card, [
      ['live', 'Live', 'Calls the real services'],
      ['simulate', 'Simulated', 'Calls stand-ins; nothing leaves the test'],
    ]);
  },
};

/**
 * A choice whose author has to click twice to change it.
 *
 * Read-first is the collapsed row's job: the row prints the value, and clicking
 * it mounts the editor. A PICKER's editor is a closed trigger printing that
 * same value — so the row opened, nothing on screen changed, and the author had
 * to click again to see the list. Reported on a test case's Kind row:
 * "clicking on a closed option like 'Kind' opens the option, but the same
 * chosen value is displayed … the user has to click twice to edit the option".
 *
 * A row the AUTHOR opens now opens its picker with it. A row the FORM opens
 * still does not — see `CompactInitialExpandedOptions` and
 * `CompactAutoFocusFirstRequired`, where the host is showing a row rather than
 * asking the question, and a list thrown over it would cover what it came to
 * show.
 */
const CompactPickerRowSchema: Record<string, TCompactField> = {
  kind: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Kind',
    short_desc: 'Which kind of assertion is this?',
    required: true,
    preselected: true,
    group: 'general',
    allowed_values: [
      {
        display_name: 'Process coverage',
        short_desc: 'Which Qorus process ran the code',
        value: { type: 'string', value: 'process_coverage' },
      },
      {
        display_name: 'Log match',
        short_desc: 'A line the run had to log',
        value: { type: 'string', value: 'log_match' },
      },
      {
        display_name: 'Value equals',
        short_desc: 'A captured value, compared',
        value: { type: 'string', value: 'value_equals' },
      },
      {
        display_name: 'Row count',
        short_desc: 'How many rows a query returned',
        value: { type: 'string', value: 'row_count' },
      },
      {
        display_name: 'Raises error',
        short_desc: 'The error the step had to raise',
        value: { type: 'string', value: 'raises_error' },
      },
    ],
  } as TCompactField,
  name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Name',
    short_desc: 'A text field — its editor is the text box itself',
    required: true,
    preselected: true,
    group: 'general',
  },
};

export const CompactRowOpensItsPicker: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Clicking a closed row whose value is a choice lands the author in the list of choices, in one click, instead of opening the row onto a closed picker showing the value it already had.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    options: CompactPickerRowSchema as IOptionsSchema,
    value: { kind: { type: 'string', value: 'log_match' } },
    groups: CompactGroups,
  },
  play: async () => {
    await _testsWaitForText('Kind');
    // Read-first: the row prints the chosen kind, and no other kind is on screen.
    await _testsWaitForTextToNotExist('Row count');

    await _testsClickButton({ selector: '[data-field="kind"].readfirst-row' });

    // ONE click, and the choices the author came for are in front of them.
    await _testsWaitForText('Row count');
    await _testsWaitForText('Raises error');

    /* ...in ONE picker. The collection modal is rendered beside the trigger
       rather than as one of its branches, so it is not mutually exclusive with
       the anchored list, and `forceDropdown` defaults to true — so asking for
       the choices used to open a dialog ON TOP of the list, both offering the
       same five items. Asserting the items alone did not catch it: they were
       present twice. Reported in a Qlip review. */
    await _testsWaitForTextToNotExist('Select from items');
  },
};

export const CompactTextRowOpensItsTextBox: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactEditingShowsDescription`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The other half of the same rule: a row whose editor is a text box opens straight into it with the caret, and opens nothing over the form.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    options: CompactPickerRowSchema as IOptionsSchema,
    value: { name: { type: 'string', value: 'the assertion' } },
    groups: CompactGroups,
  },
  play: async () => {
    await _testsWaitForText('Name');
    await _testsClickButton({ selector: '[data-field="name"].readfirst-row' });

    await waitFor(() => {
      const active = document.activeElement as HTMLElement;
      expect(['INPUT', 'TEXTAREA']).toContain(active.tagName);
      expect(document.querySelector('[data-field="name"]')?.contains(active)).toBe(true);
    });
    // Nothing was opened over the form — the text box IS the editor.
    expect(document.querySelector('.reqraft-select-dialog')).toBeNull();
  },
};

/**
 * A select's choices in groups, as the host's assertion-kind picker lists its kinds: the most used first, then by what
 * is checked, and the whole-run checks last and folded. The field says how its groups are drawn
 * (`allowed_values_groups`: a place and a fold each), each value which groups it is in (`groups`), and a search finds a
 * value inside a folded group: the group opens while the search runs.
 */
const GroupedKindChoice = (display_name: string, value: string, groups: string[], short_desc: string) => ({
  display_name,
  short_desc,
  value: { type: 'string', value },
  groups,
});

const GroupedChoicesSchema = {
  kind: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Kind',
    short_desc: 'What the step checks',
    required: true,
    preselected: true,
    allowed_values: [
      GroupedKindChoice('Equals', 'equals', ['Most used', 'Payload checks'], 'The value is exactly this'),
      GroupedKindChoice('Contains', 'contains', ['Payload checks'], 'The value holds this text'),
      GroupedKindChoice('Matches a pattern', 'matches', ['Payload checks'], 'The value fits a pattern'),
      GroupedKindChoice('Finished in time', 'in_time', ['Most used', 'Timing checks'], 'The step ended in time'),
      GroupedKindChoice('Waited at most', 'waited', ['Timing checks'], 'No wait was longer than this'),
      GroupedKindChoice(
        'Process coverage',
        'process_coverage',
        ['Whole-run coverage'],
        'The process you name ran code'
      ),
      GroupedKindChoice(
        'Simulated services only',
        'simulated',
        ['Whole-run coverage'],
        'Nothing left the test'
      ),
    ],
    allowed_values_groups: {
      'Most used': { sort: -1 },
      'Payload checks': { sort: 1 },
      'Timing checks': { sort: 2 },
      'Whole-run coverage': { sort: 10, collapsed: true },
    },
  },
} as unknown as IOptionsSchema;

const groupedDialogHeadings = () =>
  [
    ...document.querySelectorAll<HTMLElement>(
      '.reqraft-select-dialog .reqore-collection-group > .reqore-panel-title'
    ),
  ].map((title) => title.textContent?.trim());

const groupedDialogRow = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('.reqraft-select-dialog .reqore-collection-item')].find(
    (row) => row.querySelector('.reqore-panel-title')?.textContent?.includes(name)
  );

/** Opens the Kind row's picker, checks the groups at rest, then searches into the folded one. */
const playGroupedChoices = async () => {
  await _testsWaitForText('Kind');
  await _testsClickButton({ selector: '[data-field="kind"].readfirst-row' });

  await waitFor(
    () => {
      expect(groupedDialogHeadings()).toEqual([
        'Most used',
        'Payload checks',
        'Timing checks',
        'Whole-run coverage',
      ]);
      expect(groupedDialogRow('Equals'), 'a value listed under Most used').toBeTruthy();
    },
    { timeout: 10000 }
  );
  // folded: its heading is listed, its values are not
  expect(groupedDialogRow('Process coverage')).toBeUndefined();

  const search = document.querySelector<HTMLInputElement>('.reqraft-select-dialog input')!;
  await userEvent.type(search, 'process');

  await waitFor(
    () => {
      expect(groupedDialogRow('Process coverage'), 'the match in the folded group').toBeTruthy();
      expect(groupedDialogHeadings()).toEqual(['Whole-run coverage']);
    },
    { timeout: 5000 }
  );
};

export const SelectChoicesInGroups: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a Kind picker whose choices are listed in groups: Most used first, then Payload checks and Timing checks, and Whole-run coverage last and folded. Searching "process" opens the folded group on its one match; clearing the search folds it again.',
      },
    },
  },
  args: {
    compact: true,
    forceDropdown: false,
    minColumnWidth: '360px',
    options: GroupedChoicesSchema,
    value: {},
  },
  play: async () => {
    await playGroupedChoices();

    await userEvent.clear(document.querySelector<HTMLInputElement>('.reqraft-select-dialog input')!);
    await waitFor(
      () => {
        expect(groupedDialogHeadings()).toHaveLength(4);
        expect(groupedDialogRow('Process coverage'), 'folded again').toBeUndefined();
      },
      { timeout: 5000 }
    );
  },
};

export const SelectChoicesInGroupsOnAPhone: Story = {
  ...SelectChoicesInGroups,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The grouped Kind picker on a phone (390 px), searched for "process": the folded Whole-run coverage group is open on its one match, inside the screen.',
      },
    },
  },
  play: async () => {
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async (narrowed) => {
      await playGroupedChoices();

      if (narrowed) {
        const box = groupedDialogRow('Process coverage')!.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(PHONE_VIEWPORT.width + 1);
      }
    });
  },
};

/** The reported case behind the object-value preview: the Qog variables editor,
 *  read-only, with a data-provider variable selected. Its "Initial value" row
 *  used to read `11 fields` — a count that looks like a string and says nothing
 *  about WHICH provider the value is. */
const ReadOnlyDataProviderSchema = {
  name: { type: 'string', ui_type: 'string', display_name: 'Name' },
  value: { type: 'data-provider', ui_type: 'data-provider', display_name: 'Initial value' },
} as never;

const ReadOnlyDataProviderValue = {
  name: { type: 'string', value: 'var2' },
  value: {
    type: 'data-provider',
    value: {
      type: 'datasource',
      name: 'omquser',
      transaction_management: true,
      path: '/bb_local',
      supports_read: true,
      descriptions: ['Record-based data provider for db table `public.bb_local`'],
    },
  },
} as never;

/** What the picker caches beside a provider when it is chosen: never part of the preview. */
const PROVIDER_CAPABILITY_CACHE_KEYS = [
  'transaction_management',
  'record_requires_search_options',
  'supports_read',
  'supports_create',
  'descriptions',
];

/** A provider row's preview shows the provider and its description, not the picker's cache or markdown marks. */
const expectProviderPreview = async (row: HTMLElement, description: string) => {
  await waitFor(() =>
    expect(row.querySelector('.options-readfirst-structured')).toBeTruthy()
  );
  const preview = row.querySelector('.options-readfirst-structured') as HTMLElement;
  expect(preview.textContent).toContain('datasource');
  expect(preview.textContent).toContain('/bb_local');
  for (const cached of PROVIDER_CAPABILITY_CACHE_KEYS) {
    expect(preview.textContent).not.toContain(cached);
  }
  await waitFor(() =>
    expect(preview.querySelector('.options-readfirst-provider-desc')).toHaveTextContent(description)
  );
  expect(preview.textContent).not.toContain('`');
  return preview;
};

export const CompactReadOnlyDataProvider: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a read-only row whose value is a data provider, in a host that draws no markdown: it names the provider ("datasource · omquser · /bb_local") and previews what it is (type, name, path) with its description as plain text ("Record-based data provider for db table public.bb_local"), no backticks, and none of the capabilities the picker cached. The string row beside it stays one line.',
      },
    },
  },
  args: {
    compact: true,
    readOnly: true,
    name: 'variable',
    options: ReadOnlyDataProviderSchema,
    value: ReadOnlyDataProviderValue,
  },
  play: async () => {
    await _testsWaitForText('datasource · omquser · /bb_local');
    const row = (name: string) =>
      document.querySelector(`.readfirst-row[data-field="${name}"]`) as HTMLElement;
    // The summary names the provider; the count is gone.
    expect(row('value').textContent).not.toContain('fields');
    // The provider is one disclosure away, and its description reads as the prose it renders to.
    const preview = await expectProviderPreview(
      row('value'),
      'Record-based data provider for db table public.bb_local'
    );
    expect(preview.querySelector('.options-readfirst-provider-desc code')).toBeNull();
    // The counterweight: a scalar row gets no preview.
    expect(row('name').querySelector('.options-readfirst-structured')).toBeNull();
  },
};

/** The reported case: a Qog action's data_provider option, with the description the server gave the datasource. */
const ReadOnlyDataProviderDescribedValue = {
  data_provider: {
    type: 'data-provider',
    value: {
      type: 'datasource',
      name: 'omquser',
      path: '/bb_local',
      transaction_management: true,
      record_requires_search_options: false,
      supports_read: true,
      supports_create: true,
      descriptions: ['Data provider for database `pgsql:omquser@omquser`'],
    },
  },
} as never;

export const CompactReadOnlyDataProviderDescriptionDrawn: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a read-only data-provider row in a host that draws markdown: the preview shows the provider (type, name, path) and its description drawn by the host, "pgsql:omquser@omquser" as code with no backticks, and none of the capabilities the picker cached.',
      },
    },
  },
  args: {
    compact: true,
    readOnly: true,
    name: 'action',
    options: {
      data_provider: {
        type: 'data-provider',
        ui_type: 'data-provider',
        display_name: 'Data provider',
      },
    } as never,
    value: ReadOnlyDataProviderDescribedValue,
    markdownRenderer: defaultMarkdownRenderer,
  } as never,
  play: async () => {
    await _testsWaitForText('datasource · omquser · /bb_local');
    const preview = await expectProviderPreview(
      document.querySelector('.readfirst-row[data-field="data_provider"]') as HTMLElement,
      'Data provider for database pgsql:omquser@omquser'
    );
    await waitFor(() =>
      expect(preview.querySelector('.options-readfirst-provider-desc code')).toHaveTextContent(
        'pgsql:omquser@omquser'
      )
    );
  },
};

/** Options as the server writes them: a field's, a choice's and a default's descriptions in markdown. */
const ReadOnlyMarkdownDescriptionsSchema = {
  mode: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Mode',
    short_desc: 'How the endpoint answers: one **conversation** per `POST`',
    allowed_values: [
      {
        value: 'chat',
        display_name: 'Chat',
        desc: 'Each `POST /conversations` starts a **new** thread.',
      },
      { value: 'completion', display_name: 'Completion', desc: 'One answer per request.' },
    ],
  },
  timeout: {
    type: 'number',
    ui_type: 'number',
    display_name: 'Timeout',
    default_value: { type: 'number', value: 30 },
    default_value_display_name: 'thirty',
    default_value_desc: 'Falls back to `30` seconds, **per** request.',
  },
} as never;

const readOnlyMarkdownDescriptionsArgs: Record<string, unknown> = {
  compact: true,
  readOnly: true,
  options: ReadOnlyMarkdownDescriptionsSchema,
  // a read-only form shows what is set
  value: { mode: { type: 'string', value: 'chat' }, timeout: { type: 'number', value: 45 } },
};

const readFirstRow = (name: string) =>
  document.querySelector(`.readfirst-row[data-field="${name}"]`) as HTMLElement | null;

/** A read row says what its descriptions say, never their markdown marks. */
const expectNoMarkdownMarks = (element: Element | null | undefined) => {
  expect(element).toBeTruthy();
  expect(element!.textContent).not.toMatch(/[`*]/);
};

/** The default's description, in the reason under the value, and the field's, under its name. */
const expectProseReasonAndLabel = async () => {
  await waitFor(() =>
    expect(readFirstRow('timeout')?.querySelector('.options-readfirst-reason')).toHaveTextContent(
      'Default: thirty — Falls back to 30 seconds, per request.'
    )
  );
  await _testsClickButton({ selector: '.options-readfirst-descriptions' });
  await waitFor(() =>
    expect(readFirstRow('mode')?.querySelector('.options-readfirst-label-desc')).toHaveTextContent(
      'How the endpoint answers: one conversation per POST'
    )
  );
  expectNoMarkdownMarks(readFirstRow('mode')?.querySelector('.options-readfirst-label-desc'));
};

const playChoiceDescriptionDrawn = async () => {
  await waitFor(() =>
    expect(
      readFirstRow('mode')?.querySelector('.options-readfirst-choice-desc code')
    ).toHaveTextContent('POST /conversations')
  );
  const choice = readFirstRow('mode')!.querySelector('.options-readfirst-choice-desc');
  expect(choice?.querySelector('strong')).toHaveTextContent('new');
  expectNoMarkdownMarks(choice);
  await expectProseReasonAndLabel();
};

export const CompactReadOnlyChoiceDescriptionDrawn: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a read-only compact form in a host that draws markdown, whose descriptions the server wrote in markdown. The chosen option\'s description ("Each POST /conversations starts a new thread.") is drawn under its value, POST /conversations as code and "new" in bold. The default\'s description in the reason under Timeout, and the field\'s description under Mode (descriptions shown), read as prose. No backtick or asterisk shows.',
      },
    },
  },
  args: { ...readOnlyMarkdownDescriptionsArgs, markdownRenderer: defaultMarkdownRenderer } as never,
  play: playChoiceDescriptionDrawn,
};

export const CompactReadOnlyChoiceDescriptionDrawnOnAPhone: Story = {
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'Renders the same read-only form on a phone (390 px): the chosen option\'s description is drawn under its value and stays inside its row, and no description shows a markdown mark.',
      },
    },
  },
  args: { ...readOnlyMarkdownDescriptionsArgs, markdownRenderer: defaultMarkdownRenderer } as never,
  play: async () =>
    _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async (narrowed) => {
      await playChoiceDescriptionDrawn();
      if (narrowed) {
        const row = readFirstRow('mode')!.getBoundingClientRect();
        const choice = readFirstRow('mode')!
          .querySelector('.options-readfirst-choice-desc')!
          .getBoundingClientRect();
        expect(choice.right).toBeLessThanOrEqual(row.right + 0.5);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth + 1);
      }
    }),
};

export const CompactReadOnlyChoiceDescriptionWithoutRenderer: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the same read-only form where the host draws no markdown: the chosen option\'s description reads as the prose it renders to ("Each POST /conversations starts a new thread."), and the other descriptions read as prose too, with no backtick or asterisk.',
      },
    },
  },
  args: { ...readOnlyMarkdownDescriptionsArgs, markdownRenderer: undefined } as never,
  play: async () => {
    await waitFor(() =>
      expect(readFirstRow('mode')?.querySelector('.options-readfirst-choice-desc')).toHaveTextContent(
        'Each POST /conversations starts a new thread.'
      )
    );
    const choice = readFirstRow('mode')!.querySelector('.options-readfirst-choice-desc');
    expect(choice?.querySelector('code')).toBeNull();
    expectNoMarkdownMarks(choice);
    await expectProseReasonAndLabel();
  },
};

/** The AI endpoint's Tools field as the Qorus IDE hands it to the form: a
 *  `tool-catalog` editor storing tool SELECTORS, with the tool catalogue's
 *  SOURCES (fetched by its `get_message`) hung on `allowed_values`. */
const AiEndpointToolsSchema = {
  tools: {
    type: 'list',
    display_name: 'Tools',
    short_desc: 'Which tools the AI can call during chat',
    ui_type: 'tool-catalog',
    element_type: 'string',
    default_value: { type: 'tool-catalog', value: ['*'] },
    preselected: true,
    required: true,
    get_message: { action: 'creator-get-objects', object_type: 'tool-catalog' },
    return_message: {
      action: 'creator-return-objects',
      object_type: 'tool-catalog',
      return_value: 'objects',
    },
    allowed_values: [
      { display_name: 'Qorus system tools', value: { type: 'string', value: 'system' } },
      { display_name: 'salesforce-prod', value: { type: 'string', value: 'salesforce-prod' } },
    ],
  },
  channel: {
    type: 'string',
    display_name: 'Channel',
    required: true,
    allowed_values: [
      { display_name: 'Ops', value: { type: 'string', value: 'ops' } },
      { display_name: 'Dev', value: { type: 'string', value: 'dev' } },
    ],
  },
};

export const ToolSelectorsAreNotJudgedAsChoices: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactReadFirstRichtextStringList`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "An AI endpoint's Tools field holds the server's default, `*` (all tools), and needs no attention: its tool-catalog editor stores selectors, and the catalog sources listed beside it are not choices the value must be one of. The Channel field below has fixed choices and a value that is none of them, so it alone needs attention, and says to pick one from the list.",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    options: AiEndpointToolsSchema as IOptionsSchema,
    value: {
      tools: { type: 'tool-catalog', value: ['*'] },
      channel: { type: 'string', value: 'gone' },
    },
  },
  play: async ({ args }) => {
    await _testsWaitForText('Tools');
    // The closed-choice field still flags its value...
    await _testsWaitForText('"gone" is not one of the choices · pick one from the list');
    // ...and the selector is never reported as a value that is not a choice.
    await _testsWaitForTextToNotExist('"*" is not one of the choices · pick one from the list');
    await waitFor(() => {
      const calls = (args.onValidityChange as ReturnType<typeof fn>).mock.calls;
      expect(calls.length).toBeGreaterThan(0);
      const [, data] = calls[calls.length - 1] as [boolean, IFormValidityData];
      expect(data.invalidFields.map((field) => field.fieldName)).toEqual(['channel']);
    });
  },
};

const RequiredMessageSchema = {
  title: { type: 'string', display_name: 'Title', required: true },
  owner: { type: 'string', display_name: 'Owner', required: true },
  kind: {
    type: 'string',
    display_name: 'Kind',
    allowed_values: [
      { display_name: 'Inbound', value: { type: 'string', value: 'inbound' } },
      { display_name: 'Outbound', value: { type: 'string', value: 'outbound' } },
    ],
  },
};

export const ANewFormSaysWhatIsRequired: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A brand-new form with two empty required fields. Each says "Required · add a value" from the start, including the first one, which opens for editing, without waiting for the author to visit it. Saying what is required is not saying something is wrong: the first box reads "To fill in", in the quiet color, until a field has been visited and left empty.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    options: RequiredMessageSchema as IOptionsSchema,
    value: {},
    expandFirstRequired: true,
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('To fill in');
    await _testsWaitForTextToNotExist('Needs attention');
    await waitFor(() => {
      const title = canvasElement.querySelector('[data-field="title"]');
      const owner = canvasElement.querySelector('[data-field="owner"]');
      expect(title?.textContent).toContain(CALM_REQUIRED_LABEL);
      expect(owner?.textContent).toContain(CALM_REQUIRED_LABEL);
    });
  },
};

export const AReadOnlyFormShowsWhatIsWrong: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactReadOnly`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A read-only form shows the same validation messages as an editable one: the empty required Title and Owner say "Required · not set" where the value would be, and Kind says its stored value is not one of the choices. Each requirement is stated once.',
      },
    },
  },
  args: {
    compact: true,
    readOnly: true,
    minColumnWidth: '360px',
    options: RequiredMessageSchema as IOptionsSchema,
    value: { kind: { type: 'string', value: 'sideways' } },
  },
  play: async ({ canvasElement }) => {
    await _testsWaitForText('"sideways" is not one of the choices');
    await waitFor(() => {
      const title = canvasElement.querySelector('[data-field="title"]');
      expect(title?.textContent?.split(CALM_REQUIRED_READ_LABEL)).toHaveLength(2);
      expect(title?.querySelector('.options-readfirst-valuetext')?.textContent).toBe(
        CALM_REQUIRED_READ_LABEL
      );
      expect(canvasElement.querySelector('[data-field="owner"]')?.textContent).toContain(
        CALM_REQUIRED_READ_LABEL
      );
    });
    // What is wrong can be read: the failure's red as a word, not the theme's fill.
    const reason = [...canvasElement.querySelectorAll<HTMLElement>('[data-field="kind"] *')].find(
      (element) =>
        !element.children.length && element.textContent?.includes('is not one of the choices')
    );
    expect(reason).toBeTruthy();
    _testsExpectReadable(reason!);
  },
};

/** A form taller than its 400px scroller: one empty required field, a required
 *  Owner that is set, and a dozen set fields below them. */
const MovedRowSchema: IOptionsSchema = {
  title: { type: 'string', display_name: 'Title', required: true },
  owner: { type: 'string', display_name: 'Owner', required: true },
  ...Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => [
      `detail${index + 1}`,
      { type: 'string', display_name: `Detail ${index + 1}` },
    ])
  ),
};
const MovedRowValue: IOptions = {
  owner: { type: 'string', value: 'ops-team' },
  ...Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => [
      `detail${index + 1}`,
      { type: 'string', value: `value ${index + 1}` },
    ])
  ),
};

/** Renders the form with buttons that change a value from outside it, the way a
 *  host's save or a server update does — which is what moves a collapsed row. */
const MovedRowRender = ({ onChange, ...rest }: IFormEngineProps) => {
  const [val, setValue] = useState<IOptions>(MovedRowValue);
  return (
    <>
      <button type='button' onClick={() => setValue((v) => ({ ...v, title: { type: 'string', value: 'Quarterly report' } }))}>
        Fill title
      </button>
      <button type='button' onClick={() => setValue((v) => ({ ...v, owner: { type: 'string', value: '' } }))}>
        Clear owner
      </button>
      <div style={{ height: 400, overflow: 'hidden', display: 'flex', flexFlow: 'column' }}>
        <FormEngine
          {...rest}
          value={val}
          onChange={(_n, v, m) => {
            setValue(v as IOptions);
            onChange?.(_n, v, m);
          }}
        />
      </div>
    </>
  );
};

/** Counts `scrollIntoView` calls on rows while a play runs. */
const watchRowScrolls = () => {
  const original = HTMLElement.prototype.scrollIntoView;
  const scrolled: string[] = [];
  HTMLElement.prototype.scrollIntoView = function (this: HTMLElement, arg?: boolean | ScrollIntoViewOptions) {
    scrolled.push(this.getAttribute('data-field') || '');
    return original.call(this, arg);
  };
  return { scrolled, restore: () => (HTMLElement.prototype.scrollIntoView = original) };
};

const movedRowScroller = () =>
  document.querySelector<HTMLElement>('.options-readfirst-scroll')!;
const clickHostButton = (label: string) =>
  fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent === label)!);
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export const AMovedRowInViewIsNotScrolled: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `CompactBatchedCommit`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Title is empty, so it sits under Needs attention. "Fill title" sets it from outside the form, and the row moves into Set, where it is already in plain view. The form follows the row with a flash but does not scroll, because nothing needs bringing into view.',
      },
    },
  },
  render: MovedRowRender,
  args: {
    compact: true,
    compactScroll: 'own' as const,
    minColumnWidth: '300px',
    options: MovedRowSchema,
  },
  play: async () => {
    await _testsWaitForText(FIRST_BOX);
    const watch = watchRowScrolls();
    try {
      const scroller = movedRowScroller();
      const before = scroller.scrollTop;
      clickHostButton('Fill title');
      // The move is followed by a flash in the frame the reveal runs in: wait
      // for it, then one more frame so the reveal has certainly run.
      await waitFor(() =>
        expect(document.querySelector('.readfirst-row-flash[data-field="title"]')).toBeTruthy()
      );
      await nextFrame();
      expect(watch.scrolled).not.toContain('title');
      expect(scroller.scrollTop).toBe(before);
    } finally {
      watch.restore();
    }
  },
};

export const AMovedRowLandsClearOfThePinnedHeader: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `Compact`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The form is scrolled to its end, then "Clear owner" empties Owner, so its row moves up into Needs attention, out of view. The form scrolls the least distance that shows it, and the row stops just below the pinned "Needs attention" header instead of underneath it.',
      },
    },
  },
  render: MovedRowRender,
  args: {
    compact: true,
    compactScroll: 'own' as const,
    minColumnWidth: '300px',
    options: MovedRowSchema,
  },
  play: async () => {
    await _testsWaitForText('Detail 12');
    const scroller = movedRowScroller();
    const scrollEnd = () =>
      new Promise<void>((resolve) =>
        scroller.addEventListener('scrollend', () => resolve(), { once: true })
      );
    // Even an instant scroll ends with a `scrollend`; consume it here, or it
    // would be taken for the end of the reveal below.
    const atBottom = scrollEnd();
    scroller.scrollTop = scroller.scrollHeight;
    await atBottom;
    expect(scroller.scrollTop).toBeGreaterThan(0);
    const watch = watchRowScrolls();
    try {
      // The reveal is a smooth scroll; its end is the `scrollend` event, armed
      // before the click so it cannot be missed.
      const scrolled = scrollEnd();
      clickHostButton('Clear owner');
      await waitFor(() => expect(watch.scrolled).toContain('owner'));
      await scrolled;
      const row = document.querySelector<HTMLElement>('.readfirst-row[data-field="owner"]')!;
      const attention = [...document.querySelectorAll<HTMLElement>('.options-readfirst-group')].find(
        (group) => FIRST_BOX_PREFIX.test(group.textContent || '')
      )!;
      const header = attention.querySelector<HTMLElement>(':scope > .reqore-panel-title')!;
      const rowRect = row.getBoundingClientRect();
      const viewRect = scroller.getBoundingClientRect();
      // Clear of the pinned header — and right below it, the least scroll that
      // shows the row, not centered in the scroller — and inside the scroller.
      // Right below it, or where its card starts: a calm section's card sits a
      // little under its heading, and the first section of a form scrolled to
      // its top can come no higher.
      const headerBottom = header.getBoundingClientRect().bottom;
      const card = row.closest<HTMLElement>('.reqore-panel-content')!;
      const cardStart =
        card.getBoundingClientRect().top + (Number.parseFloat(getComputedStyle(card).borderTopWidth) || 0);
      expect(rowRect.top).toBeGreaterThanOrEqual(headerBottom - 1);
      expect(rowRect.top).toBeLessThanOrEqual(Math.max(headerBottom, cardStart) + 2);
      expect(rowRect.bottom).toBeLessThanOrEqual(viewRect.bottom + 1);
    } finally {
      watch.restore();
    }
  },
};

/**
 * Scrolls the form so the end of its Needs attention box passes up through the
 * pinned toolbar, and asserts at each step that the toolbar stays on top: the
 * box header pinned below it is pushed up as its box scrolls away, and must
 * slide UNDER the toolbar, never over it. Each step waits on `scrollend`.
 */
const assertBoxHeaderSlidesUnderToolbar = async (scroller: HTMLElement) => {
  await _testsWaitForText(FIRST_BOX);
  const toolbar = document.querySelector<HTMLElement>(
    '.options-readfirst-scroll > .reqore-panel > .reqore-panel-title'
  )!;
  const box = [...document.querySelectorAll<HTMLElement>('.options-readfirst-group')].find(
    (group) => FIRST_BOX_PREFIX.test(group.textContent || '')
  )!;
  const header = box.querySelector<HTMLElement>(':scope > .reqore-panel-title')!;
  const scrollBy = async (delta: number) => {
    const ended = new Promise<void>((resolve) =>
      scroller.addEventListener('scrollend', () => resolve(), { once: true })
    );
    scroller.scrollTop += delta;
    await ended;
  };
  // Box fully in view first: its header sits clear below the toolbar.
  expect(header.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    toolbar.getBoundingClientRect().bottom - 1
  );
  // Bring the end of the box up to the toolbar's bottom edge, then past it.
  await scrollBy(box.getBoundingClientRect().bottom - toolbar.getBoundingClientRect().bottom);
  for (const step of [12, 12, 12]) {
    await scrollBy(step);
    const toolbarRect = toolbar.getBoundingClientRect();
    const headerRect = header.getBoundingClientRect();
    // Where the pushed-up header and the toolbar overlap, the toolbar is on top.
    const overlapTop = Math.max(toolbarRect.top, headerRect.top);
    const overlapBottom = Math.min(toolbarRect.bottom, headerRect.bottom);
    expect(overlapBottom).toBeGreaterThan(overlapTop);
    const hit = document.elementFromPoint(
      toolbarRect.left + toolbarRect.width / 2,
      (overlapTop + overlapBottom) / 2
    );
    expect(toolbar.contains(hit), 'the toolbar is painted over the box header').toBe(true);
  }
};

/** How many unanswered steps the sticky stories' Needs attention box holds besides its three. */
const STICKY_BOX_STEPS = 21;

/**
 * A form whose Needs attention box is long: 24 unanswered questions, well over one and a half
 * scrollers tall, which is what a box needs for its header to pin (Reqore's
 * STICKY_HEADER_TALL_SCREENS). A shorter box keeps its header in the flow.
 */
const StickyBoxesSchema: IOptionsSchema = {
  ...MovedRowSchema,
  summary: { type: 'string', display_name: 'Summary', required: true },
  reviewer: { type: 'string', display_name: 'Reviewer', required: true },
  ...Object.fromEntries(
    Array.from({ length: STICKY_BOX_STEPS }, (_, index) => [
      `step${index + 1}`,
      { type: 'string', display_name: `Step ${index + 1}`, required: true },
    ])
  ),
};

const stickyBoxesStory = (layout: 'own' | 'host' | 'padded-host'): Story => ({
  parameters: {
    docs: {
      description: {
        story: `${
          layout === 'own' ? 'The form owns its scroller'
          : layout === 'host' ? 'The host scrolls the form'
          : 'A padded host scrolls the form'
        }. Its Needs attention box holds 24 unanswered questions, long enough for the box's header to pin. Scrolling the end of that box up past the pinned toolbar pushes the box's pinned header up with it, and the header slides under the toolbar: the toolbar stays fully visible.`,
      },
    },
  },
  render: ({ value, ...rest }: IFormEngineProps) => (
    <div
      data-testid='sticky-host'
      style={{
        height: 420,
        overflow: layout === 'own' ? 'hidden' : 'auto',
        padding: layout === 'padded-host' ? 20 : 0,
        display: 'flex',
        flexFlow: 'column',
      }}
    >
      <FormEngine {...rest} value={value} />
    </div>
  ),
  args: {
    compact: true,
    compactScroll: layout === 'own' ? 'own' : 'host',
    minColumnWidth: '300px',
    options: StickyBoxesSchema,
    value: MovedRowValue,
  },
  play: async () => {
    await _testsWaitForText('Detail 12');
    const scroller =
      layout === 'own' ?
        document.querySelector<HTMLElement>('.options-readfirst-scroll')!
      : document.querySelector<HTMLElement>('[data-testid="sticky-host"]')!;
    await assertBoxHeaderSlidesUnderToolbar(scroller);
  },
});

// Interaction-only: the play assertions are the guard, and the end state
// is already pictured by `BoxHeaderSlidesUnderToolbarHostScroll`.
export const BoxHeaderSlidesUnderToolbarOwnScroll: Story = noSnapshot(stickyBoxesStory('own'));
export const BoxHeaderSlidesUnderToolbarHostScroll: Story = stickyBoxesStory('host');
export const BoxHeaderSlidesUnderToolbarPaddedHost: Story = stickyBoxesStory('padded-host');

const ROW_FIELDS = {
  items: [
    {
      label: 'Fields of the row',
      items: [
        { label: 'pos', value: '$record:{pos}', badge: 'int' },
        { label: 'bezeichnung', value: '$record:{bezeichnung}', badge: 'string' },
      ],
    },
  ],
};

/** A whole-number option holding a field of the row, and whether the form can be saved. */
const TextAroundATemplateForm = ({ initial, type = 'int' }: { initial: unknown; type?: string }) => {
  const [value, setValue] = useState<any>({ quantity: { type, value: initial } });
  const [valid, setValid] = useState<boolean>();
  return (
    <>
      <FormEngine
        name='textAround'
        stringTemplates={ROW_FIELDS as any}
        options={
          {
            quantity: {
              type,
              display_name: 'Quantity',
              required: true,
              preselected: true,
              supports_templates: true,
            },
          } as unknown as IQorusFormSchema
        }
        value={value}
        onChange={(_n, v) => setValue(v)}
        onValidityChange={(isValid) => setValid(isValid)}
      />
      <code className='form-validity' data-valid={String(valid)}>
        {valid ? 'can be saved' : 'cannot be saved'}
      </code>
    </>
  );
};

const TEXT_AROUND = '"Stk." makes this text, not a whole number. Delete it to keep the template alone.';

export const WholeNumberWithTextAroundATemplate: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a whole-number option holding the field pos, written as text. Text written after the field ("$record:{pos} Stk.") is not a whole number: while it is being typed the option says which text makes it text and that deleting it keeps the template alone, and the form cannot be saved. Deleting the text makes it the field alone again: the message goes and the form can be saved.',
      },
    },
  },
  render: () => <TextAroundATemplateForm initial='$record:{pos}' />,
  play: async ({ canvasElement }) => {
    const validity = () => canvasElement.querySelector('.form-validity')?.getAttribute('data-valid');
    const editor = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('[data-slate-editor]');
      expect(el, 'the whole number, written as text').toBeTruthy();
      return el as HTMLElement;
    });
    await waitFor(() => expect(editor.textContent).toContain('pos'));
    await waitFor(() => expect(validity()).toBe('true'));
    expect(canvasElement.textContent).not.toContain(TEXT_AROUND);
    await userEvent.click(editor);
    await userEvent.keyboard(' Stk.');
    await waitFor(() => expect(canvasElement.textContent).toContain(TEXT_AROUND));
    await waitFor(() => expect(validity()).toBe('false'));
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}');
    await waitFor(() => expect(canvasElement.textContent).not.toContain(TEXT_AROUND));
    await waitFor(() => expect(validity()).toBe('true'));
  },
};

export const WholeNumberLiteralAndExpressionStayValid: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the same whole-number option holding 12, a literal of its type: valid, and no message. A template alone and an expression are valid too; only text around a template is not.',
      },
    },
  },
  render: () => <TextAroundATemplateForm initial={12} />,
  play: async ({ canvasElement }) => {
    const validity = () => canvasElement.querySelector('.form-validity')?.getAttribute('data-valid');
    await waitFor(() => expect(validity()).toBe('true'));
    expect(canvasElement.textContent).not.toContain(TEXT_AROUND);
  },
};

/** A required list, and a required group of two lists: one of Tags and Labels has to hold something. */
const EMPTY_LISTS_SCHEMA = {
  recipients: {
    type: 'list',
    element_type: 'string',
    display_name: 'Recipients',
    required: true,
    preselected: true,
  },
  tags: {
    type: 'list',
    element_type: 'string',
    display_name: 'Tags',
    required_groups: ['labels'],
    preselected: true,
  },
  labels: {
    type: 'list',
    element_type: 'string',
    display_name: 'Labels',
    required_groups: ['labels'],
    preselected: true,
  },
} as unknown as IQorusFormSchema;

/** A form of `EMPTY_LISTS_SCHEMA` holding `value`, and whether it can be saved. */
const ListsForm = ({ name, value }: { name: string; value: Record<string, unknown> }) => {
  const [valid, setValid] = useState<boolean>();
  return (
    <div className={name} style={{ width: 420 }}>
      <FormEngine
        name={name}
        compact
        options={EMPTY_LISTS_SCHEMA}
        value={value as any}
        onChange={() => undefined}
        onValidityChange={(isValid) => setValid(isValid)}
      />
      <code className='form-validity' data-valid={String(valid)}>
        {valid ? 'can be saved' : 'cannot be saved'}
      </code>
    </div>
  );
};

export const AnEmptyListIsNoValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders two forms with a required Recipients list and a required group of Tags and Labels. In the first every list holds nothing: Recipients and the Tags or Labels group are in the To fill in box, and the form cannot be saved. In the second Recipients holds an address and Labels a label: Tags stays empty and reads as covered by Labels, and the form can be saved.',
      },
    },
  },
  render: () => (
    <ReqoreControlGroup vertical>
      <ListsForm
        name='lists-empty'
        value={{
          recipients: { type: 'list', value: [] },
          tags: { type: 'list', value: [] },
          labels: { type: 'list', value: [] },
        }}
      />
      <ListsForm
        name='lists-filled'
        value={{
          recipients: { type: 'list', value: ['ops@example.com'] },
          tags: { type: 'list', value: [] },
          labels: { type: 'list', value: ['urgent'] },
        }}
      />
    </ReqoreControlGroup>
  ),
  play: async ({ canvasElement }) => {
    const validity = (form: string) =>
      canvasElement.querySelector(`.${form} .form-validity`)?.getAttribute('data-valid');
    await waitFor(() => expect(validity('lists-empty')).toBe('false'), { timeout: 10000 });
    await waitFor(() => expect(validity('lists-filled')).toBe('true'), { timeout: 10000 });

    // the empty form's first box holds all three: an empty list is no value
    await waitFor(
      () => {
        const firstBox = [
          ...canvasElement.querySelectorAll<HTMLElement>('.lists-empty .options-readfirst-group'),
        ].find((group) => FIRST_BOX_PREFIX.test(group.textContent || ''));
        expect(firstBox, 'the empty form has a box of what it needs').toBeTruthy();
        for (const label of ['Recipients', 'Tags', 'Labels']) {
          expect(firstBox!.textContent).toContain(label);
        }
      },
      { timeout: 10000 }
    );
  },
};

/** A question's form: a required list whose items are typed in. */
const QUESTION_SCHEMA = {
  partition_fields: {
    type: 'list',
    element_type: 'string',
    display_name: 'Partition fields',
    required: true,
    preselected: true,
  },
} as unknown as IQorusFormSchema;

/**
 * A question as a chat asks one: a form, and an Answer that sends the form's value as its host was told it. The host
 * makes a pending-edit scope around the form and sends what the fields still hold before it reads the value.
 */
const QuestionForm = () => {
  const edits = usePendingEdits();
  const told = useRef<Record<string, { value?: unknown }> | undefined>(undefined);
  const [value, setValue] = useState<Record<string, unknown> | undefined>(undefined);
  const [sent, setSent] = useState<string>();
  return (
    <PendingEditsContext.Provider value={edits}>
      <div className='question' style={{ width: 420 }}>
        <FormEngine
          name='question'
          options={QUESTION_SCHEMA}
          value={value as any}
          onChange={(_name, next) => {
            told.current = next as typeof told.current;
            setValue(next as typeof value);
          }}
        />
        <ReqoreButton
          className='question-answer'
          onClick={() => {
            flushPendingEdits(edits);
            const items = (told.current?.partition_fields?.value as unknown[] | undefined) ?? [];
            setSent(JSON.stringify(items.map((item: any) => item?.value ?? item)));
          }}
        >
          Answer
        </ReqoreButton>
        <code className='question-sent'>{sent ?? 'not answered'}</code>
      </div>
    </PendingEditsContext.Provider>
  );
};

export const AnAnswerSendsTheItemJustTyped: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a question: a required list of partition fields and an Answer button that sends what the form holds. When an item is added, "Region" typed into it and Answer pressed at once, the answer holds ["Region"]: Answer sends what the fields still hold back before it reads the form.',
      },
    },
  },
  render: () => <QuestionForm />,
  play: async ({ canvasElement }) => {
    const add = await waitFor(
      () => {
        const found = canvasElement.querySelector<HTMLElement>('.question .array-auto-add');
        expect(found).toBeTruthy();
        return found!;
      },
      { timeout: 10000 }
    );
    await userEvent.click(add);
    const item = await waitFor(
      () => {
        const found = canvasElement.querySelector<HTMLTextAreaElement>(
          '.question .array-auto-item textarea'
        );
        expect(found).toBeTruthy();
        return found!;
      },
      { timeout: 10000 }
    );

    // typed and answered inside the field's pause: nothing waits between the two
    fireEvent.change(item, { target: { value: 'Region' } });
    fireEvent.click(canvasElement.querySelector('.question-answer')!);

    await waitFor(() =>
      expect(canvasElement.querySelector('.question-sent')?.textContent).toBe('["Region"]')
    );
  },
};

/** An option of `type`, which takes `sentence` (the type's sentence form), holding text around a template. */
const textAroundOf = (type: string, sentence: string, message: string): Story => ({
  parameters: {
    docs: {
      description: {
        story: `Renders an option that takes ${sentence}, holding "$record:{pos} Stk.", text around the field pos. It is not ${sentence}: the option says which text makes it so and how to fix it - "${message}" - and the form cannot be saved.`,
      },
    },
  },
  render: () => <TextAroundATemplateForm type={type} initial='$record:{pos} Stk.' />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.textContent).toContain(message));
    await waitFor(() => expect(canvasElement.querySelector('.form-validity')?.getAttribute('data-valid')).toBe('false'));
  },
});

export const NumberWithTextAroundATemplate = textAroundOf(
  'number',
  'an exact number',
  '"Stk." makes this text, not an exact number. Delete it to keep the template alone.'
);
export const TrueOrFalseWithTextAroundATemplate = textAroundOf(
  'bool',
  'true or false',
  '"Stk." makes this text, not true or false. Delete it to keep the template alone.'
);
export const DateWithTextAroundATemplate = textAroundOf(
  'date',
  'a date and time',
  '"Stk." makes this text, not a date and time. Delete it to keep the template alone.'
);

/** A whole-number option whose host says, in its own words, what is wrong with it. */
const HostReasonForm = ({ initial, reason }: { initial: unknown; reason?: string }) => {
  const [value, setValue] = useState<any>({ quantity: { type: 'int', value: initial } });
  const [valid, setValid] = useState<boolean>();
  return (
    <>
      <FormEngine
        name='hostReason'
        stringTemplates={ROW_FIELDS as any}
        options={
          {
            quantity: {
              type: 'int',
              display_name: 'Quantity',
              required: true,
              preselected: true,
              supports_templates: true,
              ...(reason ? { invalid_reason: reason } : {}),
            },
          } as unknown as IQorusFormSchema
        }
        value={value}
        onChange={(_n, v) => setValue(v)}
        onValidityChange={(isValid) => setValid(isValid)}
      />
      <code className='form-validity' data-valid={String(valid)}>
        {valid ? 'can be saved' : 'cannot be saved'}
      </code>
    </>
  );
};

/* The host's reason says, as a field's own does, why the value is wrong and how to fix it (qlip build
   20261008-083118: "How does the user fix this? Why has this happened?"). */
const HOST_REASON = 'Quantity counts pieces: delete "Stk." so that it holds pos alone';

export const HostReasonInPlaceOfTheFieldsOwn: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a whole-number option holding "$record:{pos} Stk." whose host gives its own reason (`invalid_reason`), in its own words, saying why and what to do: "Quantity counts pieces: delete "Stk." so that it holds pos alone". The field says the host\'s reason, once, in place of its own, and the form cannot be saved.',
      },
    },
  },
  render: () => (
    <HostReasonForm initial='$record:{pos} Stk.' reason={HOST_REASON} />
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.textContent).toContain(HOST_REASON));
    expect(canvasElement.textContent).not.toContain('makes this text, not a whole number');
    await waitFor(() => expect(canvasElement.querySelector('.form-validity')?.getAttribute('data-valid')).toBe('false'));
  },
};

export const HostReasonInPlaceOfRequired: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the same option empty, with the host\'s reason "Enter a value or an expression": said in place of "A value is required", not beside it.',
      },
    },
  },
  render: () => <HostReasonForm initial={undefined} reason='Enter a value or an expression' />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.textContent).toContain('Enter a value or an expression'));
    expect(canvasElement.textContent).not.toContain('A value is required');
  },
};

export const YesNoHoldingATemplateRead: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form whose yes/no option holds the field pos. Its collapsed row shows the field, pos, as a chip: it used to read "Yes", because the row read any value that is not empty as true.',
      },
    },
  },
  render: () => (
    <FormEngine
      compact
      name='yesNoTemplate'
      stringTemplates={ROW_FIELDS as any}
      options={{ flag: { type: 'bool', display_name: 'Flag', supports_templates: true } } as unknown as IQorusFormSchema}
      value={{ flag: { type: 'bool', value: '$record:{pos}' } } as any}
      onChange={fn()}
    />
  ),
  play: async ({ canvasElement }) => {
    const row = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>('.readfirst-row');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await waitFor(() => expect(row.textContent).toContain('pos'));
    expect(row.textContent).not.toContain('Yes');
  },
};

// --- Always an input ----------------------------------------------------------------------------------------------
// A form option is one input, with a small insert button at its end opening the list the input opens: its own
// choices, its values, an expression written or built, and the way back. Text, numbers, whole numbers and a yes / no
// are written in the input (templates as chips, a yes / no's Yes and No offered from inside it, expressions
// detected); fixed choices, a date and binary data keep their own control.

const TEMPLATE_OR_EXPRESSION_OPTIONS = {
  quantity: { type: 'int', display_name: 'Quantity', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  price: { type: 'number', display_name: 'Price', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  active: { type: 'bool', display_name: 'Active', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  due: { type: 'date', display_name: 'Due', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  status: {
    type: 'string',
    display_name: 'Status',
    supports_templates: true,
    supports_expressions: true,
    expressions: mockExpressions,
    allowed_values: [
      { name: 'open', display_name: 'Open', value: { type: 'string', value: 'open' } },
      { name: 'closed', display_name: 'Closed', value: { type: 'string', value: 'closed' } },
    ],
  },
  note: { type: 'string', display_name: 'Note', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  saved_template: { type: 'int', display_name: 'Saved template', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  flag_template: { type: 'bool', display_name: 'Flag template', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  computed: { type: 'int', display_name: 'Computed', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  converted: { type: 'int', display_name: 'Converted', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  template_only: { type: 'int', display_name: 'Template only', supports_templates: true },
} as unknown as IQorusFormSchema;

const TEMPLATE_OR_EXPRESSION_VALUE = {
  quantity: { type: 'int', value: 12 },
  price: { type: 'number', value: 3.5 },
  active: { type: 'bool', value: true },
  due: { type: 'date', value: '2026-11-02T00:00:00Z' },
  status: { type: 'string', value: 'open' },
  note: { type: 'string', value: 'SUP-$record:{pos}' },
  saved_template: { type: 'int', value: '$record:{pos}' },
  flag_template: { type: 'bool', value: '$record:{pos}' },
  computed: {
    type: 'int',
    is_expression: true,
    value: { exp: '+', args: [{ type: 'int', value: '$record:{pos}' }, { type: 'int', value: 1 }] },
  },
  converted: { type: 'int', value: '$record:{bezeichnung}' },
  template_only: { type: 'int', value: '$record:{pos}' },
};

/** The form, and what each option holds - its value, and whether it is an expression. */
const TemplateOrExpressionForm = ({ size }: { size?: TSizes } = {}) => {
  const [value, setValue] = useState<any>(TEMPLATE_OR_EXPRESSION_VALUE);
  return (
    <>
      <FormEngine
        compact
        size={size}
        name='templateOrExpression'
        stringTemplates={ROW_FIELDS as any}
        options={TEMPLATE_OR_EXPRESSION_OPTIONS}
        value={value}
        onChange={(_n, v) => setValue(v)}
      />
      <code className='form-held' data-held={JSON.stringify(value)} style={{ display: 'none' }} />
    </>
  );
};

/** What the form holds for an option. */
const heldOption = (canvasElement: HTMLElement, field: string) =>
  JSON.parse(canvasElement.querySelector('.form-held')?.getAttribute('data-held') ?? '{}')[field];

/** An option's row, read or being edited. */
const optionRow = (field: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-field="${field}"]`)].pop() as HTMLElement;

/** Open an option's editor, as a click on its row does. */
const editOption = async (field: string) => {
  const row = await waitFor(() => {
    const el = optionRow(field);
    expect(el, field).toBeTruthy();
    return el;
  });
  const editing = () =>
    document.querySelector<HTMLElement>(
      `[data-field="${field}"].readfirst-row-editing, [data-field="${field}"].options-readfirst-card`
    );
  if (!editing()) await userEvent.click(row);
  return waitFor(() => {
    const el = editing();
    expect(el, `${field} being edited`).toBeTruthy();
    return el as HTMLElement;
  });
};

/* An option has no value tabs: it is one input, and its insert button opens the input's list - its choices, its
   values, an expression written or built, and the way back to the input. The view it is on is its `data-view`. */
const VIEW_ITEM: Record<string, string> = {
  expression: '.dynamic-value-write',
  visual: '.dynamic-value-visual',
  value: '.dynamic-value-plain',
};
const valueButtonOf = (row: HTMLElement) => row.querySelector<HTMLElement>('.dynamic-value-button');
const openValueMenu = async (row: HTMLElement) => {
  await userEvent.click(valueButtonOf(row) as HTMLElement);
  await waitFor(() => expect(document.querySelector('.reqore-popover-content')).toBeTruthy());
};
/** Puts the button's menu away with Escape, which also cancels the row's edit (as it does anywhere in a row): the row
 *  is opened again, as a reader who only looked at the menu would have it. */
const closeValueMenu = async (row: HTMLElement) => {
  const field = row.getAttribute('data-field') as string;
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(document.querySelector('.reqore-popover-content')).toBeNull());
  await editOption(field);
};
/** What an option's button offers: its values (`values`) and the items of its menu. */
const optionOffer = async (row: HTMLElement) => {
  if (!valueButtonOf(row)) return [];
  await openValueMenu(row);
  const offered = [
    ...(document.querySelector('.reqore-popover-content .template-picker') ? ['values'] : []),
    ...Object.entries(VIEW_ITEM)
      .filter(([, selector]) => document.querySelector(selector))
      .map(([key]) => key),
  ];
  await closeValueMenu(row);
  return offered;
};
/** The text of an item of an option's menu, read with the menu open and put away again. */
const optionMenuItem = async (row: HTMLElement, view: string) => {
  await openValueMenu(row);
  const text = document.querySelector<HTMLElement>(VIEW_ITEM[view])?.textContent?.trim();
  await closeValueMenu(row);
  return text;
};
const optionActiveTab = (row: HTMLElement) =>
  row.querySelector<HTMLElement>('.value-field')?.getAttribute('data-view');
/** Puts an option on a view through its button's menu. */
const chooseTab = async (row: HTMLElement, tab: string) => {
  const field = row.getAttribute('data-field') as string;
  await openValueMenu(row);
  const item = await waitFor(() => {
    const el = document.querySelector<HTMLElement>(VIEW_ITEM[tab]);
    expect(el, `${tab} in the menu`).toBeTruthy();
    return el as HTMLElement;
  });
  await userEvent.click(item);
  await waitFor(() => expect(optionActiveTab(optionRow(field))).toBe(tab));
};

export const ValuePerOptionType: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form whose options take templates and expressions, and opens each: a whole number, a number, text and a yes / no are each one input (templates as chips, a yes / no\'s Yes and No offered from inside it, expressions detected); the date and the fixed choices keep their own control (the choices as radios, the button right after them). Beside each is the small insert button, with no tabs: it opens the row\'s values, then Write an expression and Build it visually - the fixed choices, which take no expression, offer their values only.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    for (const [field, asText, offers] of [
      ['quantity', true, ['values', 'expression', 'visual']],
      ['price', true, ['values', 'expression', 'visual']],
      ['note', true, ['values', 'expression', 'visual']],
      ['active', true, ['values', 'expression', 'visual']],
      ['due', false, ['values', 'expression', 'visual']],
      // a value that must be one of the choices takes no expression: its button offers its values
      ['status', false, ['values']],
    ] as const) {
      const row = await editOption(field);
      await waitFor(() => expect(valueButtonOf(row)).toBeTruthy());
      expect(await optionOffer(row)).toEqual(offers);
      expect(optionActiveTab(row)).toBe('value');
      expect(row.querySelector('.value-tab[data-tab]'), `${field} has no tabs`).toBeNull();
      expect(!!row.querySelector('.value-tab-text [data-slate-editor]'), `${field} written as text`).toBe(asText);
      if (asText) {
        // the text takes the room its row gives it, beside the button - not a small box beside nothing
        const text = row.querySelector<HTMLElement>('.value-tab-text.reqore-control-wrapper, .value-tab-text [data-slate-editor]')!
          .closest('.reqore-control-wrapper') as HTMLElement;
        const tabsRow = row.querySelector<HTMLElement>('.value-tabs-field') as HTMLElement;
        const button = valueButtonOf(row) as HTMLElement;
        expect(text.getBoundingClientRect().width, `${field} text width`).toBeGreaterThan(
          (tabsRow.getBoundingClientRect().width - button.getBoundingClientRect().width) * 0.8
        );
      }
      if (!asText) expect(row.querySelector('input, .reqore-checkbox'), `${field} has its own control`).toBeTruthy();
      // a yes / no is the one input: no switch
      if (field === 'active') expect(row.querySelector('.reqore-checkbox'), 'the yes / no has no switch').toBeNull();
      if (field === 'status') {
        // its radios keep their size: the button comes right after them, not at the row's far end
        const valueRow = (row.querySelector<HTMLElement>('.value-tabs-field') as HTMLElement).getBoundingClientRect();
        const button = (valueButtonOf(row) as HTMLElement).getBoundingClientRect();
        expect(button.left - valueRow.left, 'the button after the radios').toBeLessThan(valueRow.width * 0.4);
      }
    }
  },
};

/** A form with a condition field (its host marks it one) holding an expression, and a yes / no value. */
const ConditionOptionForm = () => {
  const [value, setValue] = useState<any>({
    // @pos >= 10, as a saved expression is held
    rule: {
      type: 'bool',
      is_expression: true,
      value: {
        exp: '>=',
        args: [
          { type: 'int', value: '$record:{pos}' },
          { type: 'int', value: 10 },
        ],
      },
    },
    active: { type: 'bool', value: true },
  });
  return (
    <FormEngine
      compact
      name='conditionOption'
      stringTemplates={ROW_FIELDS as any}
      options={
        {
          rule: {
            type: 'bool',
            display_name: 'Rule',
            supports_templates: true,
            supports_expressions: true,
            expressions: mockExpressions,
            metadata: { condition: true },
          },
          active: TEMPLATE_OR_EXPRESSION_OPTIONS.active,
        } as any
      }
      value={value}
      onChange={(_n, v) => setValue(v)}
    />
  );
};

export const ConditionOptionSaysExpression: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form with a condition field (Rule; its host marks it one) holding the expression @pos >= 10, and a yes / no value (Active), and opens each. The end of the condition\'s list says what it is written as: "Write the condition as an expression" and "Build the condition visually"; Active\'s says "Write an expression" and "Build it visually".',
      },
    },
  },
  render: () => <ConditionOptionForm />,
  play: async () => {
    const rule = await editOption('rule');
    await waitFor(() => expect(valueButtonOf(rule)).toBeTruthy());
    expect(await optionOffer(rule)).toEqual(['values', 'expression', 'visual', 'value']);
    expect(await optionMenuItem(rule, 'expression')).toBe('Write the condition as an expression');
    expect(await optionMenuItem(rule, 'visual')).toBe('Build the condition visually');
    const active = await editOption('active');
    await waitFor(() => expect(valueButtonOf(active)).toBeTruthy());
    expect(await optionMenuItem(active, 'expression')).toBe('Write an expression');
    expect(await optionMenuItem(active, 'visual')).toBe('Build it visually');
  },
};

export const ConditionOptionSaysExpressionOnAPhone: Story = {
  ...ConditionOptionSaysExpression,
  parameters: {
    ...ConditionOptionSaysExpression.parameters,
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'The same form on a phone (390 px): the condition\'s insert button stays inside its row, and its list says "Write the condition as an expression".',
      },
    },
  },
  play: async () => {
    await _testsWithViewport(390, 844, async (narrowed) => {
      const rule = await editOption('rule');
      await waitFor(() => expect(valueButtonOf(rule)).toBeTruthy());
      if (narrowed) {
        expect(valueButtonOf(rule)!.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth + 0.5);
      }
      expect(await optionMenuItem(rule, 'expression')).toBe('Write the condition as an expression');
    });
  },
};

export const ValueToExpressionAndVisual: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the form and opens Quantity (12) as expression text: the value written as expression text (12), with the form's templates offered beside it ($); the form still holds 12. A click in the text lists what can be written at the caret, in the one completion list: after 12 only an operator can, so no template is listed, and the templates beside the text cannot be used, saying why. With ` + ` typed, a click offers Browse all templates, which opens the picker with the row's fields (no `12 pos`). Visual shows the expression built from it - 12 its first operand.",
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    await chooseTab(row, 'expression');
    const field = await waitFor(() => {
      const el = optionRow('quantity').querySelector<HTMLElement>('.expression-field');
      expect(el, 'the expression editor').toBeTruthy();
      return el as HTMLElement;
    });
    await waitFor(() =>
      expect(field.querySelector('[data-slate-editor]')?.textContent?.replace(/\uFEFF/g, '').trim()).toBe('12')
    );
    const picker = field.querySelector<HTMLElement>('.smart-editor-template-button');
    expect(picker, 'the templates offered').toBeTruthy();
    // beside the text, as tall as it: the controls of a row are as tall as each other
    const text = field.querySelector<HTMLElement>('[data-slate-editor]') as HTMLElement;
    const textBox = (text.closest('.reqore-control-wrapper, .reqore-textarea') as HTMLElement) ?? text;
    const height = (el: HTMLElement) => Math.round(el.getBoundingClientRect().height);
    await waitFor(() => expect(height(picker as HTMLElement)).toBe(height(textBox)));
    // and centered on the editor beside it, which is no taller than the text it shows
    const editor = picker!.previousElementSibling as HTMLElement;
    const center = (el: HTMLElement) => {
      const box = el.getBoundingClientRect();
      return Math.round(box.top + box.height / 2);
    };
    expect(center(editor)).toBe(center(picker as HTMLElement));
    expect(heldOption(canvasElement, 'quantity')).toEqual({ type: 'int', value: 12 });
    /* A click in the text lists what can be written at the caret (one completion list, opened by a click as by
       typing). After 12 a value cannot be written - `12 pos` is refused - so no template is
       listed there, and the picker beside the text, which puts one at the end, says why it cannot be used. */
    const listed = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.reqore-popover-content .completion-menu .reqore-menu-item'
        )
      ).map((item) => item.textContent ?? '');
    await userEvent.click(text);
    await completionSettled(text);
    expect(listed()).toEqual([]);
    expect(isDisabled(picker as HTMLElement), 'the templates beside the text, after 12').toBe(true);
    // where a value can be written, a click offers the row that opens the templates, the row's fields among them
    await userEvent.keyboard(' + ');
    await userEvent.click(text);
    await waitFor(() => expect(listed().some((item) => item.includes('Browse all templates'))).toBe(true));
    await userEvent.click(
      Array.from(
        document.querySelectorAll<HTMLElement>('.reqore-popover-content .completion-menu .reqore-menu-item')
      ).find((item) => item.textContent?.includes('Browse all templates')) as HTMLElement
    );
    // the row's fields under their group, beside what the language server completes
    await waitFor(() => expect(pickerLabels()).toEqual(expect.arrayContaining(['Fields of the row'])));
    await userEvent.click(await pickerRow('Fields of the row'));
    await waitFor(() => expect(pickerLabels()).toEqual(expect.arrayContaining(['pos', 'bezeichnung'])));
    await userEvent.keyboard('{Escape}');
    /* Listed on keyboard focus too, and put away by Escape alone, with reqore 0.78.5 (#708): checked where
       that reqore is used, in its own tests and the host's review stories. */
    await chooseTab(optionRow('quantity'), 'visual');
    await waitFor(() => expect(optionRow('quantity').querySelector('.expression')).toBeTruthy());
  },
};

/** Whether a control cannot be used: disabled itself, or a disabled button. */
const isDisabled = (control: HTMLElement) =>
  control.matches(':disabled, [aria-disabled="true"]') ||
  !!control.querySelector('button:disabled, [aria-disabled="true"]');

/** The background an element is seen on: its own, or the first one painted behind it. */
const seenBackground = (el: HTMLElement | null | undefined) => {
  for (let node = el; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color && color !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(color)) return color;
  }
  return undefined;
};

/** The open list's look, and where the keyboard is, as an author meets them. */
const openList = () => {
  const menu = document.querySelector<HTMLElement>('.reqore-popover-content .reqore-menu');
  const row = menu?.querySelector<HTMLElement>('.reqore-menu-item');
  return {
    menu,
    background: seenBackground(menu),
    rowFont: row ? getComputedStyle(row).fontFamily : undefined,
    focused: menu?.querySelector('.reqore-menu-item[aria-selected="true"], .reqore-menu-item.active, [data-focused="true"]')
      ?.textContent,
  };
};

export const ListsLookAndBehaveAlike: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the form and opens Note: a click in its text opens the list its templates are browsed in, and `$` typed in Computed's Text view the completion list. The two are one family: the same color and row font, the focus left in the text, the arrow keys moving through the rows, and Escape putting the list away and nothing else.",
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    // the browse list: a click in a value's text
    const note = await editOption('note');
    const text = await waitFor(() => {
      const el = note.querySelector<HTMLElement>('.value-tab-text [data-slate-editor], [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(text);
    const browse = await waitFor(() => {
      const list = openList();
      expect(list.menu, 'the browse list').toBeTruthy();
      return list;
    });
    expect(text.contains(document.activeElement), 'the focus stays in the text').toBe(true);
    expect(browse.rowFont).toMatch(/monospace/);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(openList().menu).toBeFalsy());
    /* That Escape leaves the row open, putting away only the list, comes with reqore 0.78.5 (#708): checked in
       reqore's own tests and in the Qorus IDE, which uses it. The completion list's Escape is checked below. */

    // the completion list: `$` typed in an expression's Text view
    const computed = await editOption('computed');
    const dpql = await waitFor(() => {
      const el = computed.querySelector<HTMLElement>('.expression-field [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(dpql);
    // typing puts the browse list the click opened away, and `$` opens the completion list in its place
    await userEvent.keyboard(' + $');
    const complete = await waitFor(() => {
      const list = openList();
      expect(list.menu?.classList.contains('completion-menu'), 'the completion list').toBe(true);
      return list;
    });
    expect(dpql.contains(document.activeElement), 'the focus stays in the text').toBe(true);
    // one family: the same color, the same row font
    expect(complete.background).toBe(browse.background);
    expect(complete.rowFont).toBe(browse.rowFont);
    // the arrow keys move through the rows
    const first = openList().focused;
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(openList().focused).not.toBe(first));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(openList().menu).toBeFalsy());
    expect(optionRow('computed').querySelector('.expression-field [data-slate-editor]'), 'Escape leaves the row open').toBeTruthy();
  },
};

/** What the editor of an option's expression says is wrong with its text, in the server's words. */
const expressionErrorsOf = (field: string) =>
  Array.from(
    optionRow(field).querySelectorAll<HTMLElement>('.expression-field [data-severity="danger"]')
  ).map((message) => message.textContent?.trim() ?? '');

/** How many times the expression an option holds names the template `value`. */
const timesHeld = (canvasElement: HTMLElement, field: string, value: string) =>
  JSON.stringify(heldOption(canvasElement, field) ?? null).split(JSON.stringify(value)).length - 1;

export const TemplatePickedAfterADollarInAnExpression: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the form and opens Computed (pos + 1) on its Text view. ` + $` typed there does not parse, and the editor says what the server says of it: an incomplete template reference. Escape puts the completion list away; a click after the `$` lists what can follow a `$` - templates, not the row's field pos, which is written with an `@`. pos picked from the templates offered beside the text takes the `$`'s place: the text is pos + 1 + pos, which the server reads, and the form holds it (the `$` used to stay in front of the chip, pos + 1 + $pos, and nothing said it was wrong). ` + @` lists the row's fields, and Tab takes pos: pos + 1 + pos + pos.",
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const computed = await editOption('computed');
    const text = await waitFor(() => {
      const el = computed.querySelector<HTMLElement>('.expression-field [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await waitFor(() => expect(expressionTextOf('computed')).toBe('pos + 1'));
    const rows = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')
      );
    const askForATemplate = async (time: string) => {
      // a click past the text puts the caret at its end
      await userEvent.click(text);
      await userEvent.keyboard(' + $');
      await waitFor(() =>
        expect(
          openList().menu?.classList.contains('completion-menu'),
          `the completion list, ${time}: ${expressionTextOf('computed')}`
        ).toBe(true)
      );
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(openList().menu).toBeFalsy());
    };

    // a `$` alone does not parse: the editor says so, as the server does
    await askForATemplate('first');
    await waitFor(() =>
      expect(expressionErrorsOf('computed')).toEqual([
        'A `$` starts a template: pick one from the list, or remove the `$`.',
      ])
    );
    expect(timesHeld(canvasElement, 'computed', '$record:{pos}')).toBe(1);

    /* After a `$` only a template can follow: the row's field is not listed there - it is written with an `@`
       Picked from the templates offered beside the text, it takes the `$`'s place. */
    await userEvent.click(text);
    await waitFor(() => expect(openList().menu?.classList.contains('completion-menu')).toBe(true));
    expect(rows().some((item) => item.textContent?.startsWith('pos'))).toBe(false);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(
      optionRow('computed').querySelector<HTMLElement>('.smart-editor-template-button') as HTMLElement
    );
    await userEvent.click(await pickerRow('Fields of the row'));
    const besidePos = await waitFor(() => {
      const row = rows().find((item) => item.textContent?.startsWith('pos'));
      expect(row, 'pos offered beside the text').toBeTruthy();
      return row as HTMLElement;
    });
    await userEvent.click(besidePos);
    await waitFor(() => expect(expressionTextOf('computed')).toBe('pos + 1 + pos'));
    await waitFor(() => expect(timesHeld(canvasElement, 'computed', '$record:{pos}')).toBe(2));
    await waitFor(() => expect(expressionErrorsOf('computed')).toEqual([]));
    await waitFor(() => expect(openList().menu).toBeFalsy());

    // after an `@` the row's fields are listed, and the one taken with Tab is written
    await userEvent.click(text);
    await userEvent.keyboard(' + @');
    await waitFor(() =>
      expect(rows().some((item) => item.textContent?.startsWith('pos'))).toBe(true)
    );
    await userEvent.keyboard('{Tab}');
    await waitFor(() => expect(expressionTextOf('computed')).toBe('pos + 1 + pos + pos'));
    await waitFor(() => expect(timesHeld(canvasElement, 'computed', '$record:{pos}')).toBe(3));
    await waitFor(() => expect(expressionErrorsOf('computed')).toEqual([]));
  },
};

export const SavedTemplateOpensOnValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens "Saved template", a whole number holding the field pos: it opens on its own control, the field a chip in the text it is written in; the form holds the bare template.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('saved_template');
    expect(optionActiveTab(row)).toBe('value');
    await waitFor(() => expect(row.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain('pos'));
    expect(heldOption(canvasElement, 'saved_template')).toEqual({ type: 'int', value: '$record:{pos}' });
  },
};

/** A whole number with nothing in it yet, taking a template or an expression. */
const EmptyWholeNumberForm = () => {
  const [value, setValue] = useState<any>({});
  return (
    <>
      <FormEngine
        compact
        name='emptyWholeNumber'
        stringTemplates={ROW_FIELDS as any}
        options={
          {
            count: {
              type: 'int',
              display_name: 'Count',
              preselected: true,
              supports_templates: true,
              supports_expressions: true,
              expressions: mockExpressions,
            },
          } as unknown as IQorusFormSchema
        }
        value={value}
        onChange={(_n, v) => setValue(v)}
      />
      <code className='form-held' data-held={JSON.stringify(value)} style={{ display: 'none' }} />
    </>
  );
};

/** The background a chip is drawn with. */
const chipPaint = (root: Element | null | undefined) => {
  const chip = root?.querySelector<HTMLElement>('.reqore-tag');
  return chip ? getComputedStyle(chip).backgroundColor : undefined;
};

/** The rows of the one completion list open at an editor's caret. */
/** Every animation and transition on the page that ends has ended: what a capture shows is drawn in full. */
const animationsSettled = () =>
  Promise.all(
    document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
      .map((animation) => animation.finished.catch(() => undefined))
  );

/** The rows of the list a value's text opens on a click: its templates, browsed. */
const browseRows = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')
  ).filter((item) => !item.closest('.completion-menu'));

/** What the pointer is on: a chip's name, where a click lands (a click's target is the innermost element). */
const nameOf = (chip: HTMLElement) =>
  (Array.from(chip.querySelectorAll<HTMLElement>('*')).find(
    (part) => part.children.length === 0 && !!part.textContent?.trim()
  ) ?? chip) as HTMLElement;

const completionRows = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      '.reqore-popover-content .completion-menu .reqore-menu-item'
    )
  );

/** The completion row starting with `label`, waited for. */
const completionRow = (label: string) =>
  waitFor(() => {
    const row = completionRows().find((item) => item.textContent?.startsWith(label));
    expect(
      row,
      `${label} in the completion list (listed: ${completionRows()
        .map((item) => item.textContent)
        .join(
          ', '
        )}; text: ${document.querySelector('.expression-field [data-slate-editor]')?.textContent})`
    ).toBeTruthy();
    return row as HTMLElement;
  });

/** The editor's completion list has answered: open, or not opened because nothing can be written there. */
const completionSettled = (editor: HTMLElement) =>
  waitFor(() =>
    expect(editor.closest('.smart-editor-row')?.getAttribute('data-completion')).not.toBe('asking')
  );

export const TheTextListsWhatCanBeWrittenAtTheCaret: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a whole number with nothing in it and opens it as expression text. A click in the empty text opens the template picker with the row's fields (a click in an empty field shows its templates) - and no template context alone ($data:), which is no value - and so does Tab into it; pos picked from it is the text. A click after pos lists what can follow a value, operators, and no template (`pos pos` is refused); the templates beside the text cannot be used there, saying why. == picked from it goes after pos, which stays (an operator used to take pos's place). A click offers Browse all templates, and bezeichnung picked in the picker it opens makes pos == bezeichnung. A click on pos opens the picker at its group with pos chosen, and bezeichnung picked takes its place (a click on pos used to list nothing). Once the field holds bezeichnung == bezeichnung it says the expression gives true or false, and draws no Preview, which would only repeat the text - never an earlier expression's; the capture leaves the picker a click on a chip opens open.",
      },
    },
  },
  render: () => <EmptyWholeNumberForm />,
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    await chooseTab(await editOption('count'), 'expression');
    const text = await waitFor(() => {
      const el = optionRow('count').querySelector<HTMLElement>(
        '.expression-field [data-slate-editor]'
      );
      expect(el, 'the Text view').toBeTruthy();
      return el as HTMLElement;
    });
    const picker = () =>
      optionRow('count').querySelector<HTMLElement>(
        '.smart-editor-template-button'
      ) as HTMLElement;

    /* a click in the empty text opens the template picker with the row's fields (a click in an empty field shows
       its templates), the focus left in the text */
    await userEvent.click(text);
    // the row's fields under their group, beside what the language server completes
    await pickerRow('Fields of the row');
    expect(text.contains(document.activeElement), 'the focus stays in the text').toBe(true);
    expect(pickerLabels().filter((label) => label?.startsWith('$'))).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('.template-picker')).toBeNull());

    // and so does Tab into it
    await userEvent.tab({ shift: true });
    await waitFor(() => expect(text.contains(document.activeElement)).toBe(false));
    await userEvent.tab();
    await waitFor(() => expect(text.contains(document.activeElement)).toBe(true));
    await userEvent.click(await pickerRow('Fields of the row'));
    await userEvent.click(await pickerRow('pos'));
    await waitFor(() => expect(expressionTextOf('count')).toBe('pos'));
    await waitFor(() => expect(timesHeld(canvasElement, 'count', '$record:{pos}')).toBe(1));

    // after a value, what can follow one - no template - and the templates beside the text cannot be used
    await userEvent.click(text);
    await completionRow('==');
    expect(
      completionRows().filter((row) => /^(pos|bezeichnung)/.test(row.textContent ?? ''))
    ).toEqual([]);
    expect(isDisabled(picker()), 'the templates beside the text, after pos').toBe(true);

    // an operator picked goes after the value, which stays
    await userEvent.click(await completionRow('=='));
    await waitFor(() => expect(expressionTextOf('count')).toBe('pos =='));
    await waitFor(() => expect(isDisabled(picker())).toBe(false));

    /* where a value can be written, the row that opens every template - and no template context alone, which is
       no value; bezeichnung is picked from the picker it opens */
    await userEvent.click(text);
    await userEvent.click(await completionRow('Browse all templates'));
    expect(completionRows().filter((row) => row.textContent?.startsWith('$'))).toEqual([]);
    await userEvent.click(await pickerRow('Fields of the row'));
    await userEvent.click(await pickerRow('bezeichnung'));
    await waitFor(() => expect(expressionTextOf('count')).toBe('pos == bezeichnung'));

    // a click on a chip opens the picker at its group, the chip's row chosen, and the pick takes its place
    const chips = () =>
      Array.from(
        optionRow('count').querySelectorAll<HTMLElement>(
          '.expression-field [data-slate-editor] .reqore-tag'
        )
      );
    await userEvent.click(
      nameOf(chips().find((chip) => chip.textContent?.includes('pos')) as HTMLElement)
    );
    await waitFor(() => expect(pickerFocused()).toBe('pos'));
    await userEvent.click(await pickerRow('bezeichnung'));
    await waitFor(() => expect(expressionTextOf('count')).toBe('bezeichnung == bezeichnung'));
    /* the field holds it and has its rendering: the Preview, which would only repeat the text, is not drawn, and
       what is said of its fit is said of it - never of an earlier expression (an earlier capture
       drew the Preview of pos, "record: pos", under this text) */
    await waitFor(
      () =>
        expect(
          optionRow('count').querySelector('.expression-field')?.getAttribute('data-preview')
        ).toBe('repeats'),
      { timeout: 10000 }
    );
    expect(optionRow('count').querySelector('[data-testid="expression-preview"]')).toBeNull();
    expect(optionRow('count').textContent).toContain('The expression gives true or false');

    // the picker a click on a chip opens, left open for the capture
    await userEvent.click(nameOf(chips()[0]));
    await pickerRow('pos');
  },
};

export const TheTextListsWhatCanBeWrittenAtTheCaretOnAPhone: Story = {
  ...TheTextListsWhatCanBeWrittenAtTheCaret,
  parameters: {
    ...TheTextListsWhatCanBeWrittenAtTheCaret.parameters,
    qlip: { viewport: { width: 390, height: 844 } },
  },
};

export const TemplatePickedAfterAnAtSign: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a whole number with nothing in it, on its own control. `@` typed in its text opens the list of the row's fields and templates, and Enter picks the first, pos: the chip takes the `@`'s place, and the form holds the template alone. On the expression text the chip is drawn in the same color as on its own control (the `@` used to stay in front of the chip, and the expression text drew it in a color of its own).",
      },
    },
  },
  render: () => <EmptyWholeNumberForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('count');
    const text = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(text);
    await userEvent.keyboard('@');
    await waitFor(() =>
      expect(document.querySelector('.reqore-popover-content .completion-menu')?.textContent).toContain('pos')
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(heldOption(canvasElement, 'count')).toEqual({ type: 'int', value: '$record:{pos}' }));
    const valueText = optionRow('count').querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
    expect(valueText?.textContent).not.toContain('@');
    const valuePaint = chipPaint(valueText);
    expect(valuePaint).toBeTruthy();

    await chooseTab(optionRow('count'), 'expression');
    const expressionText = await waitFor(() => {
      const el = optionRow('count').querySelector<HTMLElement>('.expression-field [data-slate-editor]');
      expect(el?.textContent).toContain('pos');
      return el as HTMLElement;
    });
    expect(expressionText.textContent).not.toContain('@');
    await waitFor(() => expect(chipPaint(expressionText)).toBe(valuePaint));
  },
};

export const SavedTemplateOnAYesNoIsItsChipInTheInput: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens "Flag template", a yes / no holding the field pos: it is one input, its chip showing pos. Its insert button lists Yes and No first; picking Yes replaces the template, the form holds true, and the row closes on that answer, reading Yes.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    const row = await editOption('flag_template');
    expect(optionActiveTab(row)).toBe('value');
    await waitFor(() =>
      expect(row.querySelector('.value-tab-text [data-slate-editor]')?.textContent).toContain('pos')
    );
    expect(row.querySelector('.expression-field')).toBeNull();
    await openValueMenu(row);
    await waitFor(() => expect(browseRows().slice(0, 2).map((item) => item.getAttribute('data-label'))).toEqual(['Yes', 'No']));
    await userEvent.click(browseRows()[0]);
    await waitFor(() => expect(heldOption(document.body, 'flag_template')).toEqual({ type: 'bool', value: true }));
    // Yes is an answer: the row closes on it and reads it
    await waitFor(() => expect(optionRow('flag_template').querySelector('.value-tab-text')).toBeNull());
    expect(optionRow('flag_template').textContent).toContain('Yes');
  },
};

// --- A control of its own takes its templates on Template ---------------------------------------
// Binary data and a date take templates and expressions, but their own control takes no template: a previous state's
// output was reachable only by writing it as an expression. The insert button at the end of their editor lists it.

/** Fields of the row a binary and a date option can take. */
const OWN_CONTROL_ROW_FIELDS = {
  items: [
    {
      label: 'Fields of the row',
      items: [
        { label: 'contents', value: '$record:{contents}', badge: 'binary' },
        { label: 'received', value: '$record:{received}', badge: 'date' },
      ],
    },
  ],
};

const OWN_CONTROL_OPTIONS = {
  file_data: {
    type: 'binary',
    display_name: 'File data',
    supports_templates: true,
    supports_expressions: true,
    expressions: mockExpressions,
  },
  due: { type: 'date', display_name: 'Due', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
} as unknown as IQorusFormSchema;

/** The form, empty, and what each option holds. */
const OwnControlTemplateForm = () => {
  const [value, setValue] = useState<any>({});
  return (
    <>
      <FormEngine
        compact
        name='ownControlTemplates'
        stringTemplates={OWN_CONTROL_ROW_FIELDS as any}
        options={OWN_CONTROL_OPTIONS}
        value={value}
        onChange={(_n, v) => setValue(v)}
      />
      <code className='form-held' data-held={JSON.stringify(value)} style={{ display: 'none' }} />
    </>
  );
};

/** Open an option and pick a field of the row from its insert button. */
const pickFromTheValueButton = async (canvasElement: HTMLElement, field: string, type: string, pick: string) => {
  const row = await editOption(field);
  await waitFor(() => expect(valueButtonOf(row)).toBeTruthy());
  expect(optionActiveTab(row)).toBe('value');
  // its values, beside the expression: its own control takes no template
  expect(await optionOffer(row)).toEqual(['values', 'expression', 'visual']);
  await openValueMenu(row);
  await userEvent.click(await pickerRow(pick));
  await waitFor(() => expect(heldOption(canvasElement, field)).toEqual({ type, value: `$record:{${pick}}` }));
  await waitFor(() => expect(optionRow(field).querySelector('.template-selector')?.textContent).toContain(pick));
  // it is the template, shown as its chip, not an expression written around it
  expect(optionActiveTab(optionRow(field))).toBe('template');
  expect(optionRow(field).querySelector('.expression-field')).toBeNull();
};

export const BinaryOptionTakesATemplateFromItsButton: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form with "File data", binary data that takes templates and expressions, empty. Its own control is a box for Base64, hex or a data: URL that takes no template; the insert button at its end offers the row\'s fields, then the expression. The field contents is picked there, and the form holds that template, shown as its chip.',
      },
    },
  },
  render: () => <OwnControlTemplateForm />,
  play: async ({ canvasElement }) => {
    await pickFromTheValueButton(canvasElement, 'file_data', 'binary', 'contents');
  },
};

export const BinaryOptionTakesATemplateFromItsButtonOnAPhone: Story = {
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'The same form on a phone (390 px): the box and its insert button stay inside the row. contents is picked from the button, and the form holds that template.',
      },
    },
  },
  render: () => <OwnControlTemplateForm />,
  play: async ({ canvasElement }) => {
    await _testsWithViewport(390, 844, async (narrowed) => {
      await pickFromTheValueButton(canvasElement, 'file_data', 'binary', 'contents');
      if (narrowed) {
        const button = valueButtonOf(optionRow('file_data')) as HTMLElement;
        expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth + 0.5);
      }
    });
  },
};

export const DateOptionTakesATemplateFromItsButton: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form with "Due", a date that takes templates and expressions, empty. Its own control is a date picker that takes no template; the row\'s field received is picked from its insert button, and the form holds that template, shown as its chip.',
      },
    },
    // Interaction-only: `BinaryOptionTakesATemplateFromItsButton` pictures the same end state on another type.
    qlip: { skip: true },
  },
  render: () => <OwnControlTemplateForm />,
  play: async ({ canvasElement }) => {
    await pickFromTheValueButton(canvasElement, 'due', 'date', 'received');
  },
};

/** How a reference's chip is drawn in an editor: its label's font, the text's around it, and its height. */
const chipLook = (editor: HTMLElement) => {
  const chip = editor.querySelector<HTMLElement>('.reqore-tag') as HTMLElement;
  expect(chip, 'a chip in the editor').toBeTruthy();
  return {
    label: getComputedStyle(chip.querySelector('.reqore-tag-content') as HTMLElement).fontSize,
    text: getComputedStyle(chip.parentElement as HTMLElement).fontSize,
    height: chip.getBoundingClientRect().height,
  };
};

export const ReferenceIsTheSameChipOnValueAndExpression: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a small form and opens Note, text holding "SUP-" and the field pos, on its own control and then as expression text. When either shows it, the field is the same chip: its label the size of the text around it, and as tall in both.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm size='small' />,
  play: async () => {
    const row = await editOption('note');
    const onValue = chipLook(
      await waitFor(() => {
        const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
        expect(el?.querySelector('.reqore-tag')).toBeTruthy();
        return el as HTMLElement;
      })
    );
    await chooseTab(row, 'expression');
    const onExpression = chipLook(
      await waitFor(() => {
        const el = optionRow('note').querySelector<HTMLElement>(
          '.expression-field [data-slate-editor]'
        );
        expect(el?.querySelector('.reqore-tag')).toBeTruthy();
        return el as HTMLElement;
      })
    );

    expect(onValue.label).toBe(onValue.text);
    expect(onExpression.label).toBe(onExpression.text);
    expect(onExpression.label).toBe(onValue.label);
    expect(Math.abs(onExpression.height - onValue.height)).toBeLessThanOrEqual(1);
  },
};

export const SavedTextWithTemplatesStaysText: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens Note, text holding "SUP-" and the field pos: it opens on its own control, the field a chip in the text. As expression text it reads concat("SUP-", pos).',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    const row = await editOption('note');
    expect(optionActiveTab(row)).toBe('value');
    const editor = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await waitFor(() => expect(editor.textContent).toContain('pos'));
    expect(editor.textContent).toContain('SUP-');
    await chooseTab(row, 'expression');
    await waitFor(() =>
      expect(optionRow('note').querySelector('.expression-field [data-slate-editor]')?.textContent).toContain('concat')
    );
  },
};

export const SavedExpressionOpensOnExpression: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens Computed, a whole number holding the expression pos + 1: it opens as expression text (DPQL). Asked for a plain value it says it cannot show this expression as a value and offers to replace it - the expression is kept until it is replaced. Replaced, it is a value: the field pos chosen on its own control is that field, not an expression - kept when the expression text is opened straight after the pick, and shown there as its chip, with no Preview under it: the server’s rendering of it is the same chip.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    const row = await editOption('computed');
    expect(optionActiveTab(row)).toBe('expression');
    // the open option's name stays whole, on a phone too: beside its type it broke in two ("Compute d")
    expect(onOneLine(row, 'Computed'), 'the name on one line').toBe(true);
    await waitFor(() => expect(row.querySelector('.expression-field [data-slate-editor]')?.textContent).toContain('+'));
    await chooseTab(row, 'value');
    await waitFor(() => expect(optionRow('computed').querySelector('.value-tab-cannot-show')).toBeTruthy());
    expect(heldOption(canvasElement, 'computed').is_expression).toBe(true);
    await userEvent.click(optionRow('computed').querySelector('.value-tab-replace') as HTMLElement);
    await waitFor(() => expect(heldOption(canvasElement, 'computed')?.value).toBeUndefined());
    // replaced, it is a value: a field chosen on its own control is that field, not an expression
    const text = await waitFor(() => {
      const el = optionRow('computed').querySelector<HTMLElement>('[data-slate-editor].value-tab-text');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(text);
    const field = await waitFor(() => {
      const el = [...document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')].find(
        (item) => item.textContent?.startsWith('pos')
      );
      expect(el, 'the fields on offer').toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(field);
    // and the expression text opened straight after the pick, before the field has sent it: the pick is kept
    await chooseTab(optionRow('computed'), 'expression');
    await waitFor(() => expect(heldOption(canvasElement, 'computed')).toEqual({ type: 'int', value: '$record:{pos}' }));
    await waitFor(() =>
      expect(optionRow('computed').querySelector('.expression-field [data-slate-editor]')?.textContent).toContain('pos')
    );
    /* the server's rendering of it reads as the same chip, whether the text shown is the template or the server's
       @pos: no Preview repeats it, whichever of the two arrives first */
    await expect(
      optionRow('computed').querySelector('.expression-field')?.getAttribute('data-preview')
    ).not.toBe('shown');
    await expect(
      optionRow('computed').querySelector('[data-testid="expression-preview"]')
    ).toBeNull();
    // and its name is still whole beside what it takes
    expect(onOneLine(optionRow('computed'), 'Computed'), 'the name on one line, at the end').toBe(
      true
    );
  },
};

export const TemplateOnlyOptionIsItsValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens "Template only", a whole number that takes templates and no expressions, holding pos. Its value is written as text, which takes templates as chips; its insert button offers the row\'s values and no expression. The text shows pos as its chip, and a click in it lists the row\'s fields, pos and bezeichnung, to pick from.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement, parameters }) => {
    // at the size it is captured at: on a phone its row is below the fold
    await atTheCaptureSize(parameters);
    const row = await editOption('template_only');
    // the last row: the capture is of it
    row.scrollIntoView({ block: 'center' });
    const editor = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el?.querySelector('.reqore-tag')?.textContent).toContain('pos');
      return el as HTMLElement;
    });
    // the same insert button as every field, offering the row's values; no expression
    expect(await optionOffer(row)).toEqual(['values']);
    expect(row.querySelector('.expression-field')).toBeNull();
    expect(heldOption(canvasElement, 'template_only')).toEqual({ type: 'int', value: '$record:{pos}' });
    // its templates are picked in the text: a click in it lists the row's fields
    await userEvent.click(editor);
    // the fields of its type: pos, a whole number
    await waitFor(() =>
      expect(browseRows().some((item) => item.textContent?.startsWith('pos'))).toBe(true)
    );
    await animationsSettled();
    /* The picker leaves the field it was opened in to be read: it is below it or above it, never inside it over what it
       holds (on a phone it used to cover the input, inset inside the field). */
    await waitFor(() => {
      const text = editor.getBoundingClientRect();
      const picker = document.querySelector('.reqore-popover-content')!.getBoundingClientRect();
      expect(
        picker.top >= text.bottom - 1 || picker.bottom <= text.top + 1,
        `the picker (${picker.top}-${picker.bottom}) is off the text (${text.top}-${text.bottom})`
      ).toBe(true);
    });
  },
};

export const ExpressionTypedOnValueIsOfferedWithUndo: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Quantity, a whole number, on its own control and writes 12 + 2: it is not a whole number, and the field says so, and offers it as an expression to the right of the text - "Use as expression", or the cross to keep it as text. It is offered, not switched to (an expression typed used to become one without asking). Used as one, it moves to expression text, with an Undo that puts the text back on Value; put back, it is offered again.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    const editor = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(editor);
    await userEvent.keyboard(' + 2');
    // offered, not switched to: the tab stays, and the field holds no expression
    const offered = await waitFor(
      () => {
        const button = optionRow('quantity').querySelector<HTMLElement>('.dpql-detected-offer');
        expect(button, 'the offer of an expression').toBeTruthy();
        return button!;
      },
      { timeout: 10000 }
    );
    expect(optionActiveTab(optionRow('quantity'))).toBe('value');
    expect(heldOption(canvasElement, 'quantity').is_expression).toBeFalsy();
    await userEvent.click(offered);
    await waitFor(() => expect(optionActiveTab(optionRow('quantity'))).toBe('expression'));
    await waitFor(() => expect(heldOption(canvasElement, 'quantity').is_expression).toBe(true));
    await userEvent.click(optionRow('quantity').querySelector('.dpql-detected-undo') as HTMLElement);
    await waitFor(() => expect(optionActiveTab(optionRow('quantity'))).toBe('value'));
    // the text put back is no whole number: it is offered again as an expression, beside the refusal
    const offer = await waitFor(() => {
      const button = optionRow('quantity').querySelector<HTMLElement>('.dpql-detected-offer');
      expect(button, 'the offer of an expression').toBeTruthy();
      return button!;
    });
    await expect(optionRow('quantity')).toHaveTextContent('Value must be a whole number');
    await expect(offer).toHaveTextContent('Use as expression');
    /* Less to read before the value: the offer is to the right of the text it is of, on its
       line, and nothing says where the row moves when it is closed */
    const text = optionRow('quantity').querySelector<HTMLElement>('.value-tab-text') as HTMLElement;
    const field = text.getBoundingClientRect();
    const beside = offer.getBoundingClientRect();
    expect(beside.left, 'the offer right of the text').toBeGreaterThanOrEqual(field.right);
    expect((beside.top + beside.bottom) / 2, "the offer on the text's line").toBeGreaterThan(field.top);
    expect((beside.top + beside.bottom) / 2, "the offer on the text's line").toBeLessThan(field.bottom);
    expect(canvasElement.textContent).not.toContain('when you close it');
    // every reference chip of the form is the one chip: the expression's, in Computed, too
    expectOneChipShape(canvasElement, ['pos', 'bezeichnung']);
  },
};

/** An untyped option (`any`): its own control takes any text, and an expression typed there is one. */
const UntypedValueForm = () => {
  const [value, setValue] = useState<IOptions>({
    anything: { type: 'any', value: 12 },
  } as IOptions);
  return (
    <div data-held={JSON.stringify(value)} className='untyped-value-form'>
      <FormEngine
        compact
        name='untypedValue'
        stringTemplates={ROW_FIELDS}
        options={
          {
            anything: {
              type: 'any',
              display_name: 'Anything',
              desc: 'A value of any type: text, a number, a yes or no, or an expression.',
              supports_templates: true,
              supports_expressions: true,
              expressions: mockExpressions,
            },
          } as unknown as IQorusFormSchema
        }
        value={value}
        onChange={(_name, next) => setValue(next as IOptions)}
      />
    </div>
  );
};

export const ExpressionTypedOnAnUntypedValueIsOfferedToo: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders an untyped option (any) holding 12 and writes 12 + 2 on its own control: as on every option that takes an expression, it is offered as one, and used as one it moves to expression text, with an Undo. It used to be kept as the text "12 + 2", and offered as nothing: detection did not run where an untyped option takes its value.',
      },
    },
  },
  render: () => <UntypedValueForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('anything');
    const editor = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(editor);
    await userEvent.keyboard(' + 2');
    // offered, and used as one
    await userEvent.click(
      await waitFor(
        () => {
          const button = optionRow('anything').querySelector<HTMLElement>('.dpql-detected-offer');
          expect(button, 'the offer of an expression').toBeTruthy();
          return button!;
        },
        { timeout: 10000 }
      )
    );
    await waitFor(() => expect(optionActiveTab(optionRow('anything'))).toBe('expression'));
    await waitFor(() =>
      expect(
        JSON.parse(canvasElement.querySelector('.untyped-value-form')!.getAttribute('data-held')!)
          .anything.is_expression
      ).toBe(true)
    );
    await expect(optionRow('anything').querySelector('.dpql-detected-undo')).toBeTruthy();
  },
};

export const ExpressionTypedOnValueAfterTheExpressionTabShowsWhatWasTyped: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Quantity (12) as expression text and goes back to a plain value, then writes " + 2" there and uses it as an expression, as offered: it moves to expression text, and the Text view shows 12 + 2, the expression the option now holds. The Text view showed 12, what it had shown on the first visit, and leaving the tab saved that: what was typed was lost.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    await chooseTab(row, 'expression');
    await waitFor(() =>
      expect(
        optionRow('quantity')
          .querySelector('.expression-field [data-slate-editor]')
          ?.textContent?.replace(/\uFEFF/g, '')
          .trim()
      ).toBe('12')
    );
    await chooseTab(optionRow('quantity'), 'value');
    const editor = await waitFor(() => {
      const el = optionRow('quantity').querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(editor);
    await userEvent.keyboard(' + 2');
    await userEvent.click(
      await waitFor(
        () => {
          const button = optionRow('quantity').querySelector<HTMLElement>('.dpql-detected-offer');
          expect(button, 'the offer of an expression').toBeTruthy();
          return button!;
        },
        { timeout: 10000 }
      )
    );
    await waitFor(() => expect(optionActiveTab(optionRow('quantity'))).toBe('expression'));
    await waitFor(() => expect(heldOption(canvasElement, 'quantity').is_expression).toBe(true));
    // the Text view shows what the option holds: what was typed, not the first visit's text
    await waitFor(() =>
      expect(
        optionRow('quantity')
          .querySelector('.expression-field [data-slate-editor]')
          ?.textContent?.replace(/\uFEFF/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      ).toBe('12 + 2')
    );
    // and leaving the tab keeps it
    await chooseTab(optionRow('quantity'), 'visual');
    await chooseTab(optionRow('quantity'), 'expression');
    await waitFor(() => expect(heldOption(canvasElement, 'quantity').is_expression).toBe(true));
    expect(JSON.stringify(heldOption(canvasElement, 'quantity').value)).toMatch(/"value":2\b/);
  },
};

/** The expression text's text, without the marks a chip leaves in it. */
const expressionTextOf = (field: string) =>
  optionRow(field)
    .querySelector('.expression-field [data-slate-editor]')
    ?.textContent?.replace(/\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const UnparsedExpressionKeptAcrossTabs: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Quantity (12) as expression text and writes "12 +", which does not parse. The field keeps 12: its own control shows it, and says the expression text holds text that does not parse. When the expression text is opened again, directly or after the visual builder, the text is "12 +" as written, not the 12 the field holds.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    await chooseTab(row, 'expression');
    await waitFor(() => expect(expressionTextOf('quantity')).toBe('12'));
    const editor = optionRow('quantity').querySelector<HTMLElement>(
      '.expression-field [data-slate-editor]'
    ) as HTMLElement;
    await userEvent.click(editor);
    // a click past the text puts the caret at its end
    await userEvent.keyboard(' +');
    await waitFor(() => expect(expressionTextOf('quantity')).toBe('12 +'));

    // the text does not parse: the field still holds 12
    await chooseTab(optionRow('quantity'), 'value');
    expect(heldOption(canvasElement, 'quantity')).toEqual({ type: 'int', value: 12 });
    await waitFor(() =>
      expect(
        optionRow('quantity').querySelector('.value-tab-text [data-slate-editor]')?.textContent
      ).toContain('12')
    );
    // and says why it is still 12
    expect(
      optionRow('quantity').querySelector('.value-tab-expression-draft')?.textContent
    ).toContain('does not parse');

    // the expression text gives back what was written there
    await chooseTab(optionRow('quantity'), 'expression');
    await waitFor(() => expect(expressionTextOf('quantity')).toBe('12 +'));

    // and so does a round through the visual builder
    await chooseTab(optionRow('quantity'), 'visual');
    await chooseTab(optionRow('quantity'), 'expression');
    await waitFor(() => expect(expressionTextOf('quantity')).toBe('12 +'));
    expect(heldOption(canvasElement, 'quantity')).toEqual({ type: 'int', value: 12 });
  },
};

/** A font stack as a browser writes it back, to compare: no quotes, no spaces. */
const fontStack = (family: string) => family.replace(/["'\s]/g, '');

export const ExpressionTabTextInTheMonoStackAtTheFieldsSize: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the form and opens Quantity (12) on its own control, then as expression text. The expression is written in reqore's mono stack (ui-monospace, SFMono-Regular, …), not the browser's default fixed-width font, and at the size and line height its own control's text is written in: nothing in the editor is drawn larger (\"202\" used to be larger as expression text).",
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    const row = await editOption('quantity');
    const valueText = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el, 'its own control text').toBeTruthy();
      return el as HTMLElement;
    });
    const { fontSize, lineHeight } = getComputedStyle(valueText);
    const valueFrameHeight = Math.round(
      (valueText.closest('.reqore-panel') as HTMLElement).getBoundingClientRect().height
    );

    await chooseTab(row, 'expression');
    await waitFor(() => expect(expressionTextOf('quantity')).toBe('12'));
    const editor = optionRow('quantity').querySelector<HTMLElement>(
      '.expression-field [data-slate-editor]'
    ) as HTMLElement;
    const drawn = getComputedStyle(editor);

    expect(fontStack(drawn.fontFamily)).toBe(fontStack(ReqoreFonts.mono));
    expect({ fontSize: drawn.fontSize, lineHeight: drawn.lineHeight }).toEqual({
      fontSize,
      lineHeight,
    });
    // its frame as tall as its own control's, for the one line both hold
    const frameHeight = (el: HTMLElement) =>
      Math.round((el.closest('.reqore-panel') as HTMLElement).getBoundingClientRect().height);
    expect(frameHeight(editor)).toBe(valueFrameHeight);
    // and nothing the editor holds or is framed by is written larger than its text
    const panel = editor.closest<HTMLElement>('.reqore-panel') as HTMLElement;
    const larger = [panel, ...panel.querySelectorAll<HTMLElement>('*')]
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) > parseFloat(fontSize))
      .map((el) => `${el.className || el.tagName}: ${getComputedStyle(el).fontSize}`);
    expect(larger).toEqual([]);
  },
};

export const ExpressionClearedEmptiesTheValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens Quantity (12) as expression text, then clears the text with its ×. Quantity holds nothing, as clearing its own control leaves it: the control is empty, and so is the expression text when it is opened again.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    await chooseTab(row, 'expression');
    await waitFor(() => expect(expressionTextOf('quantity')).toBe('12'));
    const clear = await waitFor(() => {
      const el = optionRow('quantity').querySelector<HTMLElement>(
        '.expression-field .reqore-clear-input-button'
      );
      expect(el, "the text's clear button").toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(clear);

    await waitFor(() => expect(heldOption(canvasElement, 'quantity')?.value).toBeUndefined());
    await chooseTab(optionRow('quantity'), 'value');
    await waitFor(() =>
      expect(
        optionRow('quantity')
          .querySelector('.value-tab-text [data-slate-editor]')
          ?.textContent?.replace(/\uFEFF/g, '')
          .trim()
      ).toBe('')
    );
    await chooseTab(optionRow('quantity'), 'expression');
    await waitFor(() => expect(expressionTextOf('quantity')).toBe(''));
  },
};

export const ExpressionWrittenOnExpressionShowsWhenTheTabIsBack: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Quantity (12) as expression text and writes " + 1", then goes to a plain value and back: the Text view shows 12 + 1, the expression the option holds - not 12, the value it was opened on.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const textView = () =>
      optionRow('quantity')
        .querySelector('.expression-field [data-slate-editor]')
        ?.textContent?.replace(/\uFEFF/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    const row = await editOption('quantity');
    await chooseTab(row, 'expression');
    await waitFor(() => expect(textView()).toBe('12'));
    await userEvent.click(optionRow('quantity').querySelector('.expression-field [data-slate-editor]') as HTMLElement);
    await userEvent.keyboard(' + 1');
    await waitFor(() => expect(heldOption(canvasElement, 'quantity')?.is_expression).toBe(true));
    await chooseTab(optionRow('quantity'), 'value');
    await chooseTab(optionRow('quantity'), 'expression');
    await waitFor(() => expect(textView()).toBe('12 + 1'));
    expect(heldOption(canvasElement, 'quantity')?.is_expression).toBe(true);
  },
};

/** A reference chip's look: its label, colors and icon. */
const referenceChipLook = (chip: HTMLElement) => ({
  label: (chip.textContent ?? '').replace(/\uFEFF/g, '').trim(),
  background: getComputedStyle(chip).backgroundColor,
  color: getComputedStyle(chip.querySelector('.reqore-tag-content') ?? chip).color,
  icon: chip.querySelector('svg')?.innerHTML,
});

/** The reference chips in `root` that say `label`. */
const chipsSaying = (root: Element, label: string) =>
  Array.from(root.querySelectorAll<HTMLElement>('.reqore-tag')).filter(
    (chip) => (chip.textContent ?? '').replace(/\uFEFF/g, '').trim() === label
  );

export const ARecordFieldIsTheSameChipOnEveryTab: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens Computed (the expression pos + 1) as expression text, where the server writes the field as @pos, then built visually, where it is the operand $record:{pos}. The field pos is the same chip on both: the same label, color and icon (one chip for one record field). Before, the expression text drew it light blue with black text.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    const row = await editOption('computed');
    await waitFor(() => expect(optionActiveTab(row)).toBe('expression'));
    // as expression text, the field of `@pos + 1`
    const onExpression = await waitFor(() => {
      const chip = optionRow('computed').querySelector<HTMLElement>(
        '.expression-field [data-slate-editor] .reqore-tag'
      );
      expect(chip, 'the field as expression text').toBeTruthy();
      return referenceChipLook(chip!);
    });
    await expect(onExpression.label).toBe('pos');
    // built visually, the operand $record:{pos}: the same chip
    await chooseTab(optionRow('computed'), 'visual');
    const onVisual = await waitFor(() => {
      const [chip] = chipsSaying(optionRow('computed'), onExpression.label);
      expect(chip, 'the operand built visually').toBeTruthy();
      return referenceChipLook(chip);
    });
    await expect(onExpression).toEqual(onVisual);
  },
};

/** Computed as the form was given it: the expression pos + 1. */
const COMPUTED_EXPRESSION = TEMPLATE_OR_EXPRESSION_VALUE.computed;

/** Opens Computed (the expression pos + 1) as expression text and clears it with the text's ×: it holds nothing. */
const clearComputed = async (canvasElement: HTMLElement) => {
  const row = await editOption('computed');
  await waitFor(() => expect(optionActiveTab(row)).toBe('expression'));
  const clear = await waitFor(() => {
    const el = optionRow('computed').querySelector<HTMLElement>(
      '.expression-field .reqore-clear-input-button'
    );
    expect(el, "the text's clear button").toBeTruthy();
    return el as HTMLElement;
  });
  await userEvent.click(clear);
  await waitFor(() => expect(heldOption(canvasElement, 'computed')?.value).toBeUndefined());
};

/** Opens Computed (the expression pos + 1) as a plain value, replaces it with a value and writes 5 there: it holds 5. */
const replaceComputedWithFive = async (canvasElement: HTMLElement) => {
  const row = await editOption('computed');
  await chooseTab(row, 'value');
  await userEvent.click(
    await waitFor(() => {
      const el = optionRow('computed').querySelector<HTMLElement>('.value-tab-replace');
      expect(el, 'Replace it with a value').toBeTruthy();
      return el as HTMLElement;
    })
  );
  await waitFor(() => expect(heldOption(canvasElement, 'computed')?.value).toBeUndefined());
  await userEvent.click(
    await waitFor(() => {
      const el = optionRow('computed').querySelector<HTMLElement>(
        '[data-slate-editor].value-tab-text, .value-tab-text [data-slate-editor]'
      );
      expect(el, 'its own control is written in').toBeTruthy();
      return el as HTMLElement;
    })
  );
  await userEvent.keyboard('5');
  await waitFor(
    () => expect(heldOption(canvasElement, 'computed')).toEqual({ type: 'int', value: 5 }),
    {
      timeout: 10000,
    }
  );
};

/** Computed holds its expression again, marked as one, and its read row says it - not a hash of exp and args. */
const expectComputedIsItsExpression = async (canvasElement: HTMLElement) => {
  await waitFor(() => expect(heldOption(canvasElement, 'computed')).toEqual(COMPUTED_EXPRESSION));
  await waitFor(() => {
    const read = optionRow('computed');
    expect(read.classList.contains('readfirst-row-editing')).toBe(false);
    expect(read.textContent).toContain('pos');
    expect(read.textContent).not.toMatch(/\bargs\b|\bexp\b|2 fields/);
  });
};

export const CancelingAClearedExpressionPutsItBack: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Computed (the expression pos + 1), clears it as expression text and cancels the edit: Computed holds pos + 1 again, as an expression, and its row says it. Before, the expression came back without what marks it as one: the row said "2 fields", exp and args, and it was stored as that hash.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    await clearComputed(canvasElement);
    await userEvent.click(
      await waitFor(() => {
        const el = optionRow('computed').querySelector<HTMLElement>('.options-readfirst-cancel');
        expect(el, 'Cancel edit, once the field changed').toBeTruthy();
        return el as HTMLElement;
      })
    );
    await expectComputedIsItsExpression(canvasElement);
  },
};

export const EscapeOnAClearedExpressionPutsItBack: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Computed (the expression pos + 1), clears it as expression text and presses Escape: as Cancel edit, Computed holds pos + 1 again, as an expression.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    await clearComputed(canvasElement);
    // from the field's button: a key pressed in the text is the text's first (its list closes on it)
    (optionRow('computed').querySelector('.dynamic-value-button') as HTMLElement).focus();
    await userEvent.keyboard('{Escape}');
    await expectComputedIsItsExpression(canvasElement);
  },
};

export const RevertingAClearedExpressionPutsItBack: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Computed (the expression pos + 1), replaces it with a plain value, 5, and closes it with Done, then reverts it from its row’s ⋯: Computed holds pos + 1 again, as an expression, and its row says it. Before, it came back as a hash of exp and args.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    await replaceComputedWithFive(canvasElement);
    await userEvent.click(
      optionRow('computed').querySelector('.options-readfirst-done') as HTMLElement
    );
    await waitFor(() =>
      expect(optionRow('computed').classList.contains('readfirst-row-editing')).toBe(false)
    );
    // Revert changes, in the read row's ⋯
    await pickFromTheFieldMenu(optionRow('computed'), 'options-readfirst-revert');
    await expectComputedIsItsExpression(canvasElement);
  },
};

export const RevertInTheEditorPutsBackTheExpression: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, replaces Computed (the expression pos + 1) with a plain value, 5, and closes it with Done, then opens it again and reverts it from its ⋯ there: the revert of an open field takes it back to the expression the form was given, marked as one.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    await replaceComputedWithFive(canvasElement);
    await userEvent.click(
      optionRow('computed').querySelector('.options-readfirst-done') as HTMLElement
    );
    await waitFor(() =>
      expect(optionRow('computed').classList.contains('readfirst-row-editing')).toBe(false)
    );
    const row = await editOption('computed');
    // Revert changes, in the open field's ⋯
    await pickFromTheFieldMenu(row, 'options-readfirst-revert');
    await waitFor(() => expect(heldOption(canvasElement, 'computed')).toEqual(COMPUTED_EXPRESSION));
  },
};

export const CancelingAnEditThatMadeAnExpressionPutsBackTheValue: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Quantity (12) on its own control and writes " + 2", which it offers as an expression; used as one, the edit is canceled: Quantity holds 12 again, a value, not marked as an expression.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    await userEvent.click(
      await waitFor(() => {
        const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
        expect(el).toBeTruthy();
        return el as HTMLElement;
      })
    );
    await userEvent.keyboard(' + 2');
    // offered, and used as an expression (it is never switched to without asking)
    await userEvent.click(
      await waitFor(
        () => {
          const button = optionRow('quantity').querySelector<HTMLElement>('.dpql-detected-offer');
          expect(button, 'the offer of an expression').toBeTruthy();
          return button as HTMLElement;
        },
        { timeout: 10000 }
      )
    );
    await waitFor(() => expect(heldOption(canvasElement, 'quantity')?.is_expression).toBe(true), {
      timeout: 10000,
    });
    await userEvent.click(
      await waitFor(() => {
        const el = optionRow('quantity').querySelector<HTMLElement>('.options-readfirst-cancel');
        expect(el, 'Cancel edit').toBeTruthy();
        return el as HTMLElement;
      })
    );
    await waitFor(() =>
      expect(heldOption(canvasElement, 'quantity')).toEqual({ type: 'int', value: 12 })
    );
    // every row's (?) at the label column's right edge, not a step after each name
    expectLabelChromeInPlace(canvasElement);
  },
};

/** Computed (the expression pos + 1) alone, in the form that is not compact, and what the form holds for it. */
const ClassicExpressionForm = () => {
  const [value, setValue] = useState<any>({ computed: COMPUTED_EXPRESSION });
  return (
    <>
      <FormEngine
        name='classicExpression'
        stringTemplates={ROW_FIELDS as any}
        options={
          { computed: TEMPLATE_OR_EXPRESSION_OPTIONS.computed } as unknown as IQorusFormSchema
        }
        value={value}
        onChange={(_n, v) => setValue(v)}
      />
      <code className='form-held' data-held={JSON.stringify(value)} style={{ display: 'none' }} />
    </>
  );
};

export const RevertingARemovedExpressionPutsItBack: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders Computed (the expression pos + 1) in the form that is not compact, removes its value and reverts it from its row's ⋯ menu: Computed holds pos + 1 again, as an expression, and its expression text shows it (it stayed empty).",
      },
    },
  },
  render: () => <ClassicExpressionForm />,
  play: async ({ canvasElement }) => {
    await openOptionRowMenu(0);
    await _testsClickButton({ selector: '.options-item-remove', nth: 0 });
    await waitFor(() => expect(heldOption(canvasElement, 'computed')?.value).toBeUndefined());
    await openOptionRowMenu(0);
    await _testsClickButton({ selector: '.options-item-revert', nth: 0 });
    await waitFor(() => expect(heldOption(canvasElement, 'computed')).toEqual(COMPUTED_EXPRESSION));
    // and the editor shows what the form holds: the text was emptied with the value and stayed empty
    await waitFor(() =>
      expect(
        (canvasElement.querySelector('[data-slate-editor]')?.textContent ?? '').replace(/\uFEFF/g, '')
      ).toMatch(/pos\s*\+\s*1/)
    );
  },
};

/** Options each holding a field of the row as an expression that is that one field: value(...) and template(...). */
const REFERENCE_OPTIONS = {
  by_value: {
    type: 'string',
    display_name: 'By value',
    supports_templates: true,
    supports_expressions: true,
    expressions: mockExpressions,
  },
  by_template: {
    type: 'int',
    display_name: 'By template',
    supports_templates: true,
    supports_expressions: true,
    expressions: mockExpressions,
  },
} as unknown as IQorusFormSchema;

const REFERENCE_VALUE = {
  by_value: {
    type: 'string',
    is_expression: true,
    value: { exp: 'value', args: [{ type: 'string', value: '$record:{bezeichnung}' }] },
  },
  by_template: {
    type: 'int',
    is_expression: true,
    value: { exp: 'template', args: [{ type: 'int', value: '$record:{pos}' }] },
  },
};

/** The form holding the two references, and what it holds. */
const ReferenceForm = () => {
  const [value, setValue] = useState<any>(REFERENCE_VALUE);
  return (
    <>
      <FormEngine
        compact
        name='reference'
        stringTemplates={ROW_FIELDS as any}
        options={REFERENCE_OPTIONS}
        value={value}
        onChange={(_n, v) => setValue(v)}
      />
      <code className='form-held' data-held={JSON.stringify(value)} style={{ display: 'none' }} />
    </>
  );
};

/** The chips its own control's text holds. */
const valueTabChips = (field: string) =>
  [...(optionRow(field)?.querySelectorAll<HTMLElement>('.value-tab-text .reqore-tag') ?? [])].map(
    (chip) => chip.textContent?.trim()
  );

/** A dark theme whose `info` is a dark blue: what a link in a help text was drawn in, barely readable on it. */
const DARK_BLUE_INFO_THEME = { main: '#18181b', intents: { info: '#1d3b8b' } } as const;

export const AHelpTextsLinkReadsOnADarkTheme: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form, on a dark theme whose info color is a dark blue, with Shop domain, whose help text ends in a link written as a bare address. Its (?) opens the help, and the link is drawn in a lighter shade of that blue that reads on the dark dialog (at least 4.5:1), underlined.',
      },
    },
  },
  render: () => (
    <ReqoreThemeProvider customTheme={DARK_BLUE_INFO_THEME as any}>
      <FormEngine
        compact
        name='shop'
        value={{ shop_domain: { type: 'string', value: 'example-store' } } as any}
        options={
          {
            shop_domain: {
              type: 'string',
              display_name: 'Shop domain',
              short_desc: 'The address of your shop',
              desc: 'The address of your shop, without https. Where to find it: <https://example.com/shop-domain>',
              required: true,
            },
          } as any
        }
        onChange={() => undefined}
      />
    </ReqoreThemeProvider>
  ),
  play: async () => {
    const row = await editOption('shop_domain');
    await userEvent.click(row.querySelector('.options-readfirst-help') as HTMLElement);
    const link = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('.reqore-modal a[href="https://example.com/shop-domain"]');
      expect(found, 'the link in the help').toBeTruthy();
      return found!;
    });
    expect(contrastRatio(getComputedStyle(link).color, DARK_BLUE_INFO_THEME.main)).toBeGreaterThanOrEqual(4.5);
  },
};

export const AnOptionSaysWhatItTakesInItsHoverAndHelp: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens Quantity, a whole number: what it takes is in its name\'s hover - "Takes a whole number." - and in its help, opened from its (?), above its description; not beside its name (type information goes on hover, in the (?) help, or with "Show all field information"). With all field information shown, it is beside the name: Whole number, a quiet word, not a chip. The capture leaves that on.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    const row = await editOption('quantity');
    expect(
      row.querySelector('.options-readfirst-type'),
      'no type beside the name by default'
    ).toBeNull();
    expect(row.querySelector('[title*="Takes"]')?.getAttribute('title')).toContain(
      'Takes a whole number.'
    );
    // the help says it, every option having one
    await userEvent.click(row.querySelector('.options-readfirst-help') as HTMLElement);
    await waitFor(() =>
      expect(document.querySelector('.reqore-modal .options-help-type')?.textContent).toBe(
        'Takes a whole number.'
      )
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('.reqore-modal')).toBeFalsy());
    // with all field information shown, beside the name
    await userEvent.click(document.querySelector('.options-readfirst-descriptions') as HTMLElement);
    await waitFor(() =>
      expect(optionRow('quantity').querySelector('.options-readfirst-type')?.textContent).toBe(
        'Whole number'
      )
    );
    // a quiet word in the open row as in a read row, never a chip with an edge
    const typeWord = optionRow('quantity').querySelector<HTMLElement>('.options-readfirst-type')!;
    expect(typeWord.closest('.reqore-tag'), 'the type is a word, not a tag').toBeNull();
    expect(getComputedStyle(typeWord).borderTopStyle).toBe('none');
  },
};

/** Options of types the type catalogue does not list: a user type with its base type, and a type with none. */
const UNLISTED_TYPE_OPTIONS = {
  order_ref: {
    type: 'qoretechnologies/order-ref',
    base_type: 'string',
    display_name: 'Order reference',
    short_desc: 'The order the payment is for.',
  },
  legacy_code: {
    type: 'legacy-code',
    display_name: 'Legacy code',
    short_desc: 'The code the old system gave the payment.',
  },
} as never;

export const AFieldOfAnUnlistedTypeIsNamedByItsBaseType: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form whose Order reference is a user type the type catalog does not list, qoretechnologies/order-ref, with its base type, text; and whose Legacy code is a type with neither. Order reference\'s help says "Takes text.", as its base type, and with all field information shown it says Text beside its name; Legacy code says no type rather than its code.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    value: {
      order_ref: { type: 'qoretechnologies/order-ref', value: 'SO-1042' },
      legacy_code: { type: 'legacy-code', value: 'A7' },
    },
    options: UNLISTED_TYPE_OPTIONS,
  },
  play: async ({ parameters }) => {
    await atTheCaptureSize(parameters);
    await waitFor(() => expect(optionRow('order_ref')).toBeTruthy(), { timeout: 10000 });
    // its help says what it takes, as its base type
    await userEvent.click(
      optionRow('order_ref')?.querySelector('.options-readfirst-help') as HTMLElement
    );
    await waitFor(() =>
      expect(document.querySelector('.reqore-modal .options-help-type')?.textContent).toBe(
        'Takes text.'
      )
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('.reqore-modal')).toBeFalsy());
    await userEvent.click(document.querySelector('.options-readfirst-descriptions') as HTMLElement);
    await waitFor(() =>
      expect(optionRow('order_ref')?.querySelector('.options-readfirst-type')?.textContent).toBe(
        'Text'
      )
    );
    // a type named by nothing is not named by its code
    expect(optionRow('legacy_code')?.querySelector('.options-readfirst-type')).toBeNull();
    expect(optionRow('legacy_code')?.textContent).not.toContain('legacy-code');
  },
};

export const AFieldOfAnUnlistedTypeIsNamedByItsBaseTypeOnAPhone: Story = {
  ...AFieldOfAnUnlistedTypeIsNamedByItsBaseType,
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
    docs: {
      description: {
        story:
          'The same form at phone width (390 px): Order reference says Text, as its base type, and Legacy code says no type rather than its code.',
      },
    },
  },
};

/** Options of types the form has no editor of: a string format type and a user type, each with its base type. */
const BASE_TYPE_EDITED_OPTIONS = {
  contact: {
    type: 'email',
    base_type: 'string',
    display_name: 'Contact',
    short_desc: 'Who hears about the payment.',
  },
  order_ref: {
    type: 'qoretechnologies/order-ref',
    base_type: 'string',
    display_name: 'Order reference',
    short_desc: 'The order the payment is for.',
  },
} as never;

export const AFieldOfATypeWithNoEditorIsEditedAsItsBaseType: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form whose Contact is an email address - a string format type, which the type catalog lists but no field draws - and whose Order reference is a user type, qoretechnologies/order-ref; both are text by their base type. With all field information shown Contact says Email address beside its name, and each opens on a text field holding its value, where it said "Unknown type!" and could not be set.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    value: {
      contact: { type: 'email', value: 'ops@example.com' },
      order_ref: { type: 'qoretechnologies/order-ref', value: 'SO-1042' },
    },
    options: BASE_TYPE_EDITED_OPTIONS,
  },
  play: async ({ parameters }) => {
    await atTheCaptureSize(parameters);
    await waitFor(() => expect(optionRow('contact')).toBeTruthy(), { timeout: 10000 });
    // named by the catalogue
    await userEvent.click(document.querySelector('.options-readfirst-descriptions') as HTMLElement);
    await waitFor(() =>
      expect(optionRow('contact')?.querySelector('.options-readfirst-type')?.textContent).toBe(
        'Email address'
      )
    );
    // edited as text, its base type
    for (const [field, value] of [
      ['order_ref', 'SO-1042'],
      ['contact', 'ops@example.com'],
    ]) {
      const row = await editOption(field);
      await waitFor(() =>
        expect(
          [...row.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')].map(
            (input) => input.value
          )
        ).toContain(value)
      );
      expect(row.textContent).not.toContain('Unknown type');
    }
  },
};

export const AFieldOfATypeWithNoEditorIsEditedAsItsBaseTypeOnAPhone: Story = {
  ...AFieldOfATypeWithNoEditorIsEditedAsItsBaseType,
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
    docs: {
      description: {
        story:
          'The same form at phone width (390 px): Contact says Email address, and each field opens on a text field holding its value.',
      },
    },
  },
};

/** Lists of types the form has no editor of, email addresses and order references, with their elements' base type. */
const ELEMENT_BASE_TYPE_OPTIONS = {
  recipients: {
    type: 'list',
    ui_element_type: 'email',
    element_base_type: 'string',
    display_name: 'Recipients',
    short_desc: 'Who hears about the payment.',
  },
  order_refs: {
    type: 'list',
    ui_element_type: 'qoretechnologies/order-ref',
    element_base_type: 'string',
    display_name: 'Order references',
    short_desc: 'The orders the payment is for.',
  },
} as never;

export const AListOfATypeWithNoEditorIsEditedAsItsElementsBaseType: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a form whose Recipients is a list of email addresses and whose Order references is a list of qoretechnologies/order-ref, a user type; the elements of both are text by their base type. With all field information shown they say List (email address) and List (text), and each opens on a text field for every element, holding its value, where every element said \"Unknown type!\".",
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    value: {
      recipients: {
        type: 'list',
        value: [
          { type: 'email', value: 'ops@example.com' },
          { type: 'email', value: 'billing@example.com' },
        ],
      },
      order_refs: {
        type: 'list',
        value: [{ type: 'qoretechnologies/order-ref', value: 'SO-1042' }],
      },
    },
    options: ELEMENT_BASE_TYPE_OPTIONS,
  },
  play: async ({ parameters }) => {
    await atTheCaptureSize(parameters);
    await waitFor(() => expect(optionRow('recipients')).toBeTruthy(), { timeout: 10000 });
    // named by the catalogue, a list's elements by their base type
    await userEvent.click(document.querySelector('.options-readfirst-descriptions') as HTMLElement);
    await waitFor(() =>
      expect(optionRow('recipients')?.querySelector('.options-readfirst-type')?.textContent).toBe(
        'List (email address)'
      )
    );
    expect(optionRow('order_refs')?.querySelector('.options-readfirst-type')?.textContent).toBe(
      'List (text)'
    );
    // each element edited as text, its base type: an element's text field takes templates, so it is the editor
    // that writes them as chips
    for (const [field, values] of [
      ['order_refs', ['SO-1042']],
      ['recipients', ['ops@example.com', 'billing@example.com']],
    ] as const) {
      const row = await editOption(field);
      await waitFor(() =>
        expect(
          [...row.querySelectorAll<HTMLElement>('[data-slate-editor]')].map((editor) =>
            editor.textContent?.trim()
          )
        ).toEqual(expect.arrayContaining([...values]))
      );
      expect(row.textContent).not.toContain('Unknown type');
    }
  },
};

export const AListOfATypeWithNoEditorIsEditedAsItsElementsBaseTypeOnAPhone: Story = {
  ...AListOfATypeWithNoEditorIsEditedAsItsElementsBaseType,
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
    docs: {
      description: {
        story:
          'The same form at phone width (390 px): the lists say List (email address) and List (text), and each element opens on a text field holding its value.',
      },
    },
  },
};

export const ALoneFieldReadsAsTheFieldInEveryView: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form whose By template holds template($record:{pos}) - how the server parses a field written alone - and opens it: the read row says pos, the Text view pos, and the Visual view the value pos. Nowhere template(...), nor "Qorus has no operation template.": the server\'s wrapper of a lone reference is the lone value it is.',
      },
    },
  },
  render: () => <ReferenceForm />,
  play: async () => {
    const said = () => document.body.textContent ?? '';
    // the read row
    await waitFor(() => expect(optionRow('by_template')?.textContent).toContain('pos'));
    expect(said()).not.toContain('template(');
    expect(said()).not.toContain('has no operation');
    // the Text view
    const row = await editOption('by_template');
    await waitFor(() => expect(optionActiveTab(row)).toBe('expression'));
    await waitFor(() => expect(expressionTextOf('by_template')).toBe('pos'));
    // the Visual view
    await chooseTab(optionRow('by_template'), 'visual');
    await waitFor(() => expect(optionRow('by_template').querySelector('.expression')).toBeTruthy());
    expect(said()).not.toContain('has no operation');
    expect(said()).not.toContain('template(');
  },
};

export const ValueTabDrawsAReferencedFieldAsItsChip: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form whose options each hold a field of the row as an expression that is that one field - value($record:{bezeichnung}) and template($record:{pos}), as a host may hold a reference. Each opens as expression text; as a plain value it is that field\'s chip, not "can\'t be shown as a value". Looking at it keeps value(...) as it is; template(...) is stored as the bare template once the expression text is left, as the expression text stores a lone template.',
      },
    },
  },
  render: () => <ReferenceForm />,
  play: async ({ canvasElement }) => {
    for (const [field, name, held] of [
      ['by_value', 'bezeichnung', REFERENCE_VALUE.by_value],
      ['by_template', 'pos', { type: 'int', value: '$record:{pos}' }],
    ] as const) {
      const row = await editOption(field);
      await waitFor(() => expect(optionActiveTab(row)).toBe('expression'));
      await chooseTab(row, 'value');
      await waitFor(() => expect(valueTabChips(field)).toEqual([expect.stringContaining(name)]));
      expect(optionRow(field).querySelector('.value-tab-cannot-show')).toBeNull();
      // and back as expression text it is the same field
      await chooseTab(optionRow(field), 'expression');
      await chooseTab(optionRow(field), 'value');
      await waitFor(() => expect(valueTabChips(field)).toEqual([expect.stringContaining(name)]));
      expect(heldOption(canvasElement, field)).toEqual(held);
      await userEvent.click(
        optionRow(field).querySelector('.options-readfirst-done') as HTMLElement
      );
    }
  },
};

export const ValueTabPickReplacesAReferencedField: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the form holding value($record:{bezeichnung}), opens it on its own control, empties the text with its × and picks pos from the fields the text offers: it holds the field pos, a value written on its own control, and its chip says pos. A field picked into the text goes where the caret is, as into any text. The option's name says, on hover, what it takes: text (in the hover and the help, not by default beside the name). The mouse resting on the chip shows what the field is: pos, a whole number (the hover says the field's type); the capture leaves it open.",
      },
    },
  },
  render: () => <ReferenceForm />,
  play: async ({ canvasElement, parameters }) => {
    await atTheCaptureSize(parameters);
    const row = await editOption('by_value');
    // what the open option takes, in its name's hover: not beside the name by default
    expect(row.querySelector('[title*="Takes"]')?.getAttribute('title')).toContain('Takes text.');
    expect(row.querySelector('.options-readfirst-type')).toBeNull();
    await chooseTab(row, 'value');
    await waitFor(() =>
      expect(valueTabChips('by_value')).toEqual([expect.stringContaining('bezeichnung')])
    );
    await userEvent.click(
      await waitFor(() => {
        const el = optionRow('by_value').querySelector<HTMLElement>(
          '.value-tabs-field .reqore-clear-input-button'
        );
        expect(el, "the text's clear button").toBeTruthy();
        return el as HTMLElement;
      })
    );
    await waitFor(() => expect(heldOption(canvasElement, 'by_value')?.value).toBeUndefined());
    await userEvent.click(
      optionRow('by_value').querySelector<HTMLElement>(
        '.value-tab-text [data-slate-editor], [data-slate-editor].value-tab-text'
      ) as HTMLElement
    );
    const field = await waitFor(() => {
      const el = [
        ...document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item'),
      ].find((item) => item.textContent?.startsWith('pos'));
      expect(el, 'the fields on offer').toBeTruthy();
      return el as HTMLElement;
    });
    await userEvent.click(field);
    await waitFor(() =>
      expect(heldOption(canvasElement, 'by_value')).toEqual({
        type: 'string',
        value: '$record:{pos}',
      })
    );
    await waitFor(() =>
      expect(valueTabChips('by_value')).toEqual([expect.stringContaining('pos')])
    );

    // the field's hover says what kind of value it is
    const chip = optionRow('by_value').querySelector<HTMLElement>(
      '.value-tab-text .reqore-tag'
    ) as HTMLElement;
    await restMouseOn(chip, middleOfElement(chip));
    await waitFor(() => {
      const card = Array.from(document.querySelectorAll('.reqore-popover-content')).find(
        (popover) => popover.textContent?.includes('pos')
      );
      expect(card?.textContent, "the field's hover").toContain('A whole number.');
    });
  },
};

export const AnExpressionTypedAsTextIsOffered: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form holding value($record:{bezeichnung}) in By value, a text, opens it on its own control, empties the text and writes @pos + @bezeichnung: it reads as an expression, and is offered as one - "Use as expression", or the cross to keep it as text - under the text, which the field keeps (it used to become an expression without asking).',
      },
    },
  },
  render: () => <ReferenceForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('by_value');
    await chooseTab(row, 'value');
    await userEvent.click(
      await waitFor(() => {
        const el = optionRow('by_value').querySelector<HTMLElement>(
          '.value-tabs-field .reqore-clear-input-button'
        );
        expect(el, "the text's clear button").toBeTruthy();
        return el as HTMLElement;
      })
    );
    const text = optionRow('by_value').querySelector<HTMLElement>(
      '.value-tab-text [data-slate-editor], [data-slate-editor].value-tab-text'
    ) as HTMLElement;
    await userEvent.click(text);
    await userEvent.keyboard('@pos + @bezeichnung');
    await waitFor(
      () =>
        expect(
          optionRow('by_value').querySelector('.dpql-detected-offer'),
          `the offer of an expression (holds ${JSON.stringify(heldOption(canvasElement, 'by_value'))}, tab ${optionActiveTab(optionRow('by_value'))})`
        ).toBeTruthy(),
      { timeout: 10000 }
    );
    // offered, not switched to
    expect(optionActiveTab(optionRow('by_value'))).toBe('value');
    expect(heldOption(canvasElement, 'by_value')?.is_expression).toBeFalsy();
  },
};

/** A host's summary for an editor that reports a status: field mappings, set but incomplete, or not set. */
const MappingStatusSummary = ({ value }: { value: unknown }) => {
  const set = Array.isArray(value) && value.length > 0;
  return (
    <ReqoreTag
      className='mapping-status-summary'
      size='small'
      minimal
      icon={set ? 'AlarmWarningLine' : 'ErrorWarningLine'}
      intent={set ? 'warning' : 'danger'}
      label={set ? 'Field mappings incomplete' : 'Field mappings required'}
    />
  );
};

export const HostValueLabels: Story = {
  parameters: {
    docs: { description: { story: 'The host names the stored team and region codes. The form shows the team in its collapsed list and the region in a read-only row. An unmapped field keeps its original value.' } },
  },
  args: {
    compact: true,
    readOnly: true,
    name: 'delivery',
    options: {
      teams: { type: 'select-array', display_name: 'Teams', required: true },
      region: { type: 'string', display_name: 'Region', readonly: true },
      route: { type: 'string', display_name: 'Route' },
    } as never,
    value: {
      teams: { type: 'select-array', value: ['t17', 'retired'] },
      region: { type: 'string', value: 'r12' },
      route: { type: 'string', value: 'R-8' },
    } as never,
    formatValue: (name, value) => name === 'teams' ? value === 't17' ? 'Delivery team' : ''
      : name === 'region' ? 'North district' : undefined,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('Delivery team')).toBeVisible();
    await expect(await canvas.findByText('North district')).toBeVisible();
    await expect(await canvas.findByText('R-8')).toBeVisible();
    expect(canvasElement.textContent).not.toMatch(/t17|retired|r12/);
  },
};

export const ReadSummaryFromItsHost: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form whose host draws the collapsed summary of one ui_type: Field Mappings says what its editor reports - "Field mappings incomplete" - where it read "2 items". The form is still ready, as the summary changes nothing.',
      },
    },
  },
  args: {
    compact: true,
    name: 'readSummaries',
    options: {
      mappings: { type: 'list', ui_type: 'mapping-status', display_name: 'Field Mappings', required: true },
      processor: { type: 'string', display_name: 'Processor Class', required: true },
    } as never,
    value: {
      mappings: { type: 'list', value: [{ from: 'size' }, { from: 'name' }] },
      processor: { type: 'string', value: 'Qog Compatibility Test' },
    } as never,
    readSummaries: { 'mapping-status': MappingStatusSummary },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('.mapping-status-summary')?.textContent).toContain(
        'Field mappings incomplete'
      )
    );
    expect(canvasElement.querySelector('.readfirst-row[data-field="mappings"]')?.textContent).not.toContain(
      '2 items'
    );
  },
};

/** A sheet contract as a host's editor holds it: the columns it names, and its rules. */
interface ISheetContract {
  columns?: string[];
  rules?: string[];
}

/** A host's editor for a sheet contract, as the Qorus IDE has one: a name to edit for each column. */
const SheetContractEditor = ({
  value,
  onChange,
  readOnly,
  disabled,
}: {
  value?: ISheetContract;
  onChange?: (value: ISheetContract) => void;
  readOnly?: boolean;
  disabled?: boolean;
}) => {
  const columns = value?.columns ?? [];
  return (
    <div
      className='sheet-contract-editor'
      style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
    >
      {columns.map((column, index) => (
        <ReqoreInput
          key={index}
          fluid
          className='sheet-contract-column'
          aria-label={`Column ${index + 1}`}
          value={column}
          readOnly={readOnly}
          disabled={disabled || readOnly}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            onChange?.({
              ...value,
              columns: columns.map((each, at) => (at === index ? event.target.value : each)),
            })
          }
        />
      ))}
    </div>
  );
};

/** What the host says of a sheet contract on its closed row. */
const SheetContractSummary = ({ value }: { value: unknown }) => {
  const contract = (value ?? {}) as ISheetContract;
  const rules = contract.rules?.length ?? 0;
  return (
    <ReqoreTag
      className='sheet-contract-summary'
      size='small'
      minimal
      icon='Table2'
      label={`${contract.columns?.length ?? 0} columns · ${rules} rule${rules === 1 ? '' : 's'}`}
    />
  );
};

const SHEET_CONTRACT_OPTIONS = {
  contract: { type: 'hash', ui_type: 'sheet-contract', display_name: 'Sheet Contract' },
  name: { type: 'string', display_name: 'Name' },
} as unknown as IQorusFormSchema;

const SHEET_CONTRACT_VALUE = {
  contract: {
    type: 'hash',
    value: { columns: ['Order ID', 'Unit.Price', 'Quantity', 'Customer'], rules: ['Quantity > 0'] },
  },
  name: { type: 'string', value: 'Orders import' },
};

/** A form with a sheet contract the host edits and summarizes, and names as an editor that opens in the card. */
const SheetContractForm = ({ readOnly }: { readOnly?: boolean }) => {
  const [value, setValue] = useState<any>(SHEET_CONTRACT_VALUE);
  return (
    <FormEngine
      compact
      name='sheetContract'
      readOnly={readOnly}
      options={SHEET_CONTRACT_OPTIONS}
      value={value}
      onChange={(_n, v) => setValue(v)}
      componentOverrides={{ 'sheet-contract': SheetContractEditor }}
      readSummaries={{ 'sheet-contract': SheetContractSummary }}
      cardEditorTypes={['sheet-contract']}
    />
  );
};

/**
 * The sheet contract's row, read or open. It fails while the row is not drawn yet, so `waitFor` waits for it: a
 * play that ran before the form drew its rows clicked nothing (the stories failed in a served Storybook).
 */
const contractRow = () => {
  const row = [...document.querySelectorAll<HTMLElement>('[data-field="contract"]')].pop();
  expect(row, 'the sheet contract row').toBeTruthy();
  return row!;
};

/** The sheet contract's open card, once it has opened. */
const contractCard = () =>
  waitFor(() => {
    const card = document.querySelector<HTMLElement>(
      '.options-readfirst-card[data-field="contract"]'
    );
    expect(card, 'the card under the row').toBeTruthy();
    expect(card!.querySelector('.sheet-contract-editor'), 'the host editor in it').toBeTruthy();
    return card!;
  });

export const AHostEditorOpensAsTheCard: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders a form whose host edits a sheet contract with an editor of its own and names it among the editors that open in the card (`cardEditorTypes`). Clicked, the row opens its editor in the card below it, the full width of the form, not in the row's value column (the host's sheet contract opened in the row, about 240px wide).",
      },
    },
  },
  render: () => <SheetContractForm />,
  play: async () => {
    await userEvent.click(await waitFor(() => contractRow()));
    const card = await contractCard();
    await expect(
      document.querySelector('.options-readfirst-inline[data-field="contract"]')
    ).toBeNull();
    // the four columns, each its own input, in a card as wide as the form
    await expect(card.querySelectorAll('.sheet-contract-editor input')).toHaveLength(4);
  },
};

export const NoPreviewUnderAHostSummary: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form whose host draws the closed summary of a sheet contract, "4 columns · 1 rule". The row draws no preview of its own under it - before, it added "columns · List · 4 items" and a Show more, the same value again in other words. The card is where the contract is read in full.',
      },
    },
  },
  render: () => <SheetContractForm />,
  play: async () => {
    const row = await waitFor(() => {
      const el = contractRow();
      expect(el?.querySelector('.sheet-contract-summary')?.textContent).toContain(
        '4 columns · 1 rule'
      );
      return el;
    });
    await expect(row.querySelector('.options-readfirst-inset')).toBeNull();
    await expect(row.textContent).not.toContain('Show more');
  },
};

/** The read-only sheet contract opened to be read: its card, its editor with every control disabled. */
const expectContractOpenToRead = async () => {
  const card = await contractCard();
  const inputs = Array.from(
    card.querySelectorAll<HTMLInputElement>('.sheet-contract-editor input')
  );
  await expect(inputs).toHaveLength(4);
  for (const input of inputs) {
    await expect(input.disabled || input.readOnly).toBe(true);
  }
  // nothing to save or discard: closed, not done
  await expect(card.querySelector('.options-readfirst-done')).toHaveTextContent('Close field');
  await expect(card.querySelector('.options-readfirst-cancel')).toBeNull();
  await expect(card.querySelector('.options-readfirst-clear')).toBeNull();
  return card;
};

/** The fullscreen view the card's ⋯ menu offers in a read-only form: "View fullscreen", not "Edit fullscreen". */
const viewFullscreen = async (press: (element: HTMLElement) => Promise<void>) => {
  const card = await contractCard();
  await press(card.querySelector<HTMLElement>('.options-readfirst-more')!);
  const item = await waitFor(() => {
    const items = Array.from(
      document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')
    );
    expect(items.map((each) => each.textContent?.trim())).not.toContain('Edit fullscreen');
    const found = items.find((each) => each.textContent?.trim() === 'View fullscreen');
    expect(found, 'View fullscreen').toBeTruthy();
    return found!;
  });
  await press(item);
  const modal = await waitFor(() => {
    const el = Array.from(document.querySelectorAll<HTMLElement>('.reqore-modal')).find((each) =>
      each.textContent?.includes('Focused view')
    );
    expect(el, 'the fullscreen view').toBeTruthy();
    return el!;
  });
  const inputs = Array.from(
    modal.querySelectorAll<HTMLInputElement>('.sheet-contract-editor input')
  );
  await expect(inputs).toHaveLength(4);
  for (const input of inputs) {
    await expect(input.disabled || input.readOnly).toBe(true);
  }
};

export const AReadOnlyFormOpensAHostEditorToRead: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the sheet contract in a read-only form. Its row says "4 columns · 1 rule" and draws no preview, so it opens to be read: clicked, it opens its card with the host editor read-only (every column disabled, Close instead of Done), and the card\'s ⋯ menu offers View fullscreen, which shows the editor full size, read-only too. Before, a read-only row opened nothing, and the contract could not be read at all once the preview went.',
      },
    },
  },
  render: () => <SheetContractForm readOnly />,
  play: async () => {
    const row = await waitFor(() => contractRow());
    await expect(row.getAttribute('aria-label')).toBe('View Sheet Contract');
    await userEvent.click(row);
    await expectContractOpenToRead();
    await viewFullscreen((element) => userEvent.click(element));
  },
};

export const AReadOnlyFormOpensAHostEditorToReadOnAPhone: Story = {
  tags: ['touch'],
  decorators: [withCoarsePointer],
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The read-only sheet contract on a phone (390px, touch): a tap on its row opens the card with the editor read-only, inside the screen, and a tap on View fullscreen in its ⋯ menu shows it full size, read-only.',
      },
    },
  },
  render: () => <SheetContractForm readOnly />,
  play: async () => {
    await withTouchScreen(async (touch) => {
      await touch.tap(await waitFor(() => contractRow()));
      const card = await expectContractOpenToRead();
      if (touch.narrowed) {
        const box = card.getBoundingClientRect();
        await expect(box.left).toBeGreaterThanOrEqual(-0.5);
        await expect(box.right).toBeLessThanOrEqual(window.innerWidth + 0.5);
      }
      await viewFullscreen((element) => touch.tap(element));
    });
  },
};

export const ExpressionKeptWhenTheTabIsLeftAtOnce: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form, opens Quantity (12) as expression text, writes "12 + 1" and asks for a plain value at once - before the text has been read: what was written is read first and is the expression the option holds, so its own control says it cannot show it.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    await chooseTab(row, 'expression');
    const text = await waitFor(() => {
      const el = optionRow('quantity').querySelector<HTMLElement>('.expression-field [data-slate-editor]');
      expect(el?.textContent?.replace(/\uFEFF/g, '').trim()).toBe('12');
      return el as HTMLElement;
    });
    await userEvent.click(text);
    await userEvent.keyboard(' + 1');
    // at once, not waiting for the text to be read
    await chooseTab(optionRow('quantity'), 'value');
    await waitFor(() => expect(heldOption(canvasElement, 'quantity')?.is_expression).toBe(true));
    await waitFor(() => expect(optionRow('quantity').querySelector('.value-tab-cannot-show')).toBeTruthy());
  },
};

export const TemplateOfAnotherTypeWarns: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the form and opens Converted, a whole number holding the text field bezeichnung: whether it converts depends on the data, so it is a warning - "Text is converted to a whole number when the value is used" - and the form can still be saved.',
      },
    },
  },
  render: () => <TemplateOrExpressionForm />,
  play: async () => {
    const row = await editOption('converted');
    await waitFor(() =>
      expect(row.querySelector('.value-tab-conversion')?.textContent).toContain('Text is converted to a whole number')
    );
  },
};

// --- Saved values and a template's badge: host seams of the template field ----------------------------------

const SAVED_VALUES_OPTIONS = {
  quantity: { type: 'int', display_name: 'Quantity', supports_templates: true, supports_expressions: true, expressions: mockExpressions },
  // as a server sends a text option: it takes templates and expressions (`supports_expressions` is on by default)
  source: {
    type: 'string',
    display_name: 'Source',
    supports_templates: true,
    supports_expressions: true,
    expressions: mockExpressions,
  },
} as unknown as IQorusFormSchema;

/** The form with values the host keeps for reuse: "Save this value" adds one, named as the host names it. */
const SavedValuesForm = () => {
  const [value, setValue] = useState<any>({
    quantity: { type: 'int', value: 12 },
    source: { type: 'string', value: '$record:{pos}' },
  });
  const [items, setItems] = useState<ITemplateFieldSavedValue[]>([
    { id: 'pallet', label: 'A pallet', description: '48 pieces', type: 'int', value: 48 },
    { id: 'note', label: 'Supplier note', type: 'string', value: 'SUP-17' },
  ]);
  return (
    <>
      <FormEngine
        compact
        name='savedValues'
        stringTemplates={ROW_FIELDS as any}
        options={SAVED_VALUES_OPTIONS}
        value={value}
        onChange={(_n, v) => setValue(v)}
        templateFieldProps={{
          savedValues: {
            items,
            onSave: (saved, type) =>
              setItems((previous) => [
                ...previous,
                { id: `saved-${previous.length}`, label: `Saved ${saved}`, type, value: saved },
              ]),
            onRemove: (id) => setItems((previous) => previous.filter((item) => item.id !== id)),
          },
          // where a template comes from, as a host knows it: here, the record's fields
          templateBadge: (template) =>
            String(template.value ?? '').startsWith('$record:') ? { label: 'Row field' } : undefined,
        }}
      />
      <code className='form-held' data-held={JSON.stringify(value)} style={{ display: 'none' }} />
      <code className='saved-held' data-held={JSON.stringify(items)} style={{ display: 'none' }} />
    </>
  );
};

/** The row's ⋮ of an option being edited, opened. */
const openRowMenu = async (row: HTMLElement) => {
  await userEvent.click(row.querySelector('.options-readfirst-more') as HTMLElement);
  return waitFor(() => {
    const el = document.querySelector<HTMLElement>('.reqore-popover-content');
    expect(el).toBeTruthy();
    return el as HTMLElement;
  });
};

export const SavedValuesInTheFieldMenu: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a form whose host keeps values for reuse, and opens Quantity (12). Its ⋮ offers "Save this value": the host keeps 12 (here it names it "Saved 12"). "Use a saved value" lists the values saved for a whole number - A pallet, Saved 12, not the supplier note - and A pallet is the value at once: 48.',
      },
    },
  },
  render: () => <SavedValuesForm />,
  play: async ({ canvasElement }) => {
    const row = await editOption('quantity');
    let popover = await openRowMenu(row);
    await userEvent.click(within(popover).getByText('Save this value'));
    await waitFor(() =>
      expect(canvasElement.querySelector('.saved-held')?.getAttribute('data-held')).toContain('Saved 12')
    );
    popover = await openRowMenu(optionRow('quantity'));
    await userEvent.click(within(popover).getByText('Use a saved value'));
    await waitFor(() => expect(document.body.textContent).toContain('A pallet'));
    expect(document.body.textContent).toContain('Saved 12');
    expect([...document.querySelectorAll('.reqore-popover-content')].map((el) => el.textContent).join(' ')).not.toContain('Supplier note');
    await userEvent.click(screen.getAllByText('A pallet').pop() as HTMLElement);
    await waitFor(() => expect(heldOption(canvasElement, 'quantity')).toEqual({ type: 'int', value: 48 }));
    await waitFor(() =>
      expect(optionRow('quantity').querySelector('[data-slate-editor].value-tab-text')?.textContent).toContain('48')
    );
  },
};

export const TemplateBadgeFromTheHost: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the same form and opens Source, a text option holding the field pos, which takes templates and expressions (one input, its insert button at its end), as a server\'s text option does. A click in its text lists the row\'s fields, and each says where it comes from as its host names it - "Row field" (it was said only on a Template tab such an option does not have); the capture leaves the list open.',
      },
    },
  },
  render: () => <SavedValuesForm />,
  play: async () => {
    const row = await editOption('source');
    // what a server's text option takes, expressions included
    await waitFor(() => expect(valueButtonOf(row)).toBeTruthy());
    expect(await optionOffer(row)).toEqual(['values', 'expression', 'visual']);
    const editor = await waitFor(() => {
      const el = row.querySelector<HTMLElement>('.value-tab-text [data-slate-editor]');
      expect(el?.querySelector('.reqore-tag')).toBeTruthy();
      return el as HTMLElement;
    });
    // a click in the text lists the row's fields, each saying where it comes from
    await userEvent.click(editor);
    await waitFor(() => {
      const rows = browseRows().filter((item) => /^(pos|bezeichnung)/.test(item.textContent ?? ''));
      expect(rows, `listed: ${browseRows().map((item) => item.textContent)}`).toHaveLength(2);
      for (const row of rows) {
        expect(row.textContent).toContain('Row field');
        // each can be picked: a row given an `items` with no members was drawn disabled
        expect((row as HTMLButtonElement).disabled, `${row.textContent} can be picked`).toBe(false);
      }
    });
    await animationsSettled();
  },
};

export const SavedValuesInTheFieldMenuOnAPhone: Story = {
  ...SavedValuesInTheFieldMenu,
  parameters: { ...SavedValuesInTheFieldMenu.parameters, qlip: { viewport: { width: 390, height: 844 } } },
};

export const ValueToExpressionAndVisualOnAPhone: Story = {
  ...ValueToExpressionAndVisual,
  parameters: { ...ValueToExpressionAndVisual.parameters, qlip: { viewport: { width: 390, height: 844 } } },
};

export const SavedExpressionOpensOnExpressionOnAPhone: Story = {
  ...SavedExpressionOpensOnExpression,
  parameters: { ...SavedExpressionOpensOnExpression.parameters, qlip: { viewport: { width: 390, height: 844 } } },
};

export const TemplateOnlyOptionIsItsValueOnAPhone: Story = {
  ...TemplateOnlyOptionIsItsValue,
  parameters: {
    ...TemplateOnlyOptionIsItsValue.parameters,
    qlip: { viewport: { width: 390, height: 844 } },
  },
};

// A value picked from a set row's allowed values is a value, not an expression.
export const PickFromSetAllowedValuesRow: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form whose Field, a field that may be left empty, is set to "status", one of its allowed values, and picks "paid (bool)" from them, then "Other field...", which the Path field depends on. The Qorus IDE got a pick back as an expression, which it reads as no value, so the row fell back to "Please select" and Path never appeared. The row shows each pick, the form is given it as a plain value, and Path appears for "Other field...".',
      },
    },
  },
  args: {
    compact: true,
    flat: true,
    transparent: true,
    padded: false,
    showTypeToggle: false,
    wrapperPadding: 'none',
    minColumnWidth: '300px',
    size: 'small',
    compactToolbar: { completion: false },
    options: {
      field: {
        type: '*string',
        display_name: 'Field',
        short_desc: "A field of what the step's target returned; leave empty to check the whole result",
        preselected: true,
        allowed_values: [
          {
            value: { type: 'string', value: 'total' },
            display_name: 'total (number)',
            desc: 'the order total',
          },
          { value: { type: 'string', value: 'status' }, display_name: 'status (string)' },
          { value: { type: 'string', value: 'customer' }, display_name: 'customer (*hash<auto>)' },
          { value: { type: 'string', value: 'paid' }, display_name: 'paid (bool)' },
          {
            value: { type: 'string', value: '__other__' },
            display_name: 'Other field...',
            desc: 'Name a part that is not in the list by its path',
          },
        ],
      },
      path: {
        type: '*string',
        display_name: 'Path',
        preselected: true,
        depends_on: ['field=__other__'],
      },
      // nullable types (`*string`), as the server sends them; the schema's type union does not name them
    } as unknown as IOptionsSchema,
    value: {
      field: { type: '*string', value: 'status' },
    } as unknown as IOptions,
  },
  play: async ({ args }) => {
    const lastField = () =>
      (args.onChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[1]?.field as
        | Record<string, unknown>
        | undefined;
    const pick = async (shown: string, item: string) => {
      await userEvent.click(within(compactRow('field') as HTMLElement).getByText(shown));
      await waitFor(() =>
        expect(compactRow('field')?.querySelector('.reqore-dropdown-control')).toBeTruthy()
      );
      await userEvent.click(
        compactRow('field')?.querySelector('.reqore-dropdown-control') as HTMLElement
      );
      await userEvent.click(
        await screen.findByText(item, { selector: '.reqore-popover-content *' })
      );
    };

    await waitFor(() => expect(compactRow('field')).toBeTruthy(), { timeout: 10000 });
    await pick('status (string)', 'paid (bool)');
    // a plain value of the field's type: no expression flag
    await waitFor(() => expect(lastField()).toEqual({ type: 'string', value: 'paid' }));
    await expect(compactRow('field')?.textContent).toContain('paid (bool)');

    await pick('paid (bool)', 'Other field...');
    await waitFor(() => expect(lastField()).toEqual({ type: 'string', value: '__other__' }));
    await waitFor(() => expect(compactRow('path')).toBeTruthy());
  },
};

/**
 * A rich-text option's choices are picked from "Saved & suggested values",
 * and picking one writes the choice's value: an author who chose the Slack
 * channel "general" read `C07ERBFS0P6` in the editor. The value is what the
 * server resolves, so it stays the value; the editor draws it by the name it
 * was picked by. These two stories are the guard: one opens on the stored
 * value, one performs the pick.
 */
const RICH_TEXT_CHOICE_OPTIONS = {
  channel: {
    type: 'richtext',
    ui_type: 'richtext',
    display_name: 'Channel',
    short_desc: 'The channel to send the message to',
    required: true,
    allowed_values_creatable: true,
    allowed_values: [
      {
        display_name: 'general',
        short_desc: 'Company-wide announcements',
        value: { type: 'richtext', value: 'C07ERBFS0P6' },
      },
      {
        display_name: 'random',
        short_desc: 'Anything goes',
        value: { type: 'richtext', value: 'C07RANDOM01' },
      },
    ],
  },
} as never;

/** The open list of Saved & suggested values: the popover that offers the channels. */
const suggestionList = (): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('.reqore-popover-content')].find(
    (popover) => !!within(popover).queryByText('random', { exact: true })
  );

/** Picks a channel from Saved & suggested values, opening the list unless it is open. */
const pickSuggestion = async (name: string, { listOpen = false } = {}) => {
  if (!listOpen) {
    await _testsClickText('Saved & suggested values');
  }
  await waitFor(() => expect(suggestionList()).toBeTruthy(), { timeout: 10000 });
  await fireEvent.click(within(suggestionList()!).getByText(name, { exact: true }));
  await waitFor(() => expect(suggestionList()).toBeUndefined());
};

/** Opens Saved & suggested values and checks that it ticks the channel held, and only that one. */
const expectSuggestionTicked = async (held: string) => {
  await _testsClickText('Saved & suggested values');
  await waitFor(
    () => {
      const list = suggestionList();
      expect(list).toBeTruthy();
      // a channel row has no icon of its own: the one it can carry is the tick
      const ticked = ['general', 'random'].filter(
        (name) =>
          !!within(list!)
            .getByText(name, { exact: true })
            .closest('.reqore-menu-item')
            ?.querySelector('.reqore-icon')
      );
      expect(ticked).toEqual([held]);
    },
    { timeout: 10000 }
  );
};

const expectChannelChip = async (canvasElement: HTMLElement) => {
  await waitFor(
    () => {
      const row = canvasElement.querySelector('[data-field="channel"]') as HTMLElement | null;
      expect(row).toBeTruthy();
      // the value's chip, not the tag saying what the open option takes
      expect(row?.querySelector('.reqore-tag:not(.options-readfirst-type)')?.textContent).toContain(
        'general'
      );
      expect(row?.textContent).not.toContain('C07ERBFS0P6');
    },
    { timeout: 10000 }
  );
};

export const RichTextChoiceIsShownByName: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `PickingARichTextChoiceShowsItsName`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form whose rich-text Channel option holds the stored id of one of its choices, C07ERBFS0P6 — the editor shows one chip reading "general", and the id is not shown anywhere on the row.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    initialExpandedOptions: ['channel'],
    value: { channel: { type: 'richtext', value: 'C07ERBFS0P6' } },
    options: RICH_TEXT_CHOICE_OPTIONS,
  },
  play: async ({ canvasElement }) => {
    await expectChannelChip(canvasElement);
  },
};

export const PickingARichTextChoiceShowsItsName: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a compact form with an empty rich-text Channel option. When "general" is picked from Saved & suggested values, the editor shows a chip reading "general" rather than the channel id it stores. The option takes one channel: opened again, the list ticks "general" as the one held, a pick of "random" replaces it (the chip reads "random", the form holds its id and the list ticks "random"), and a pick of "general" puts it back.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    initialExpandedOptions: ['channel'],
    value: {},
    options: RICH_TEXT_CHOICE_OPTIONS,
  },
  play: async ({ args, canvasElement }) => {
    await pickSuggestion('general');
    await expectChannelChip(canvasElement);

    // one channel: the list ticks the one held, and a pick of another replaces it
    await expectSuggestionTicked('general');
    await pickSuggestion('random', { listOpen: true });
    await waitFor(
      () => {
        const row = canvasElement.querySelector('[data-field="channel"]') as HTMLElement | null;
        const chips = [...(row?.querySelectorAll('.reqore-tag:not(.options-readfirst-type)') ?? [])]
          .map((chip) => chip.textContent)
          .filter((text) => text === 'general' || text === 'random');
        expect(chips).toEqual(['random']);
      },
      { timeout: 10000 }
    );
    await waitFor(() =>
      expect(JSON.stringify((args.onChange as ReturnType<typeof fn>).mock.lastCall)).toContain(
        'C07RANDOM01'
      )
    );
    await expectSuggestionTicked('random');
    await pickSuggestion('general', { listOpen: true });
    await expectChannelChip(canvasElement);
  },
};

export const ARichTextChoiceRetypedReturnsToItsChip: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `RichTextChoiceIsShownByName`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form whose rich-text Channel option shows its stored choice as the chip "general". A click opens the chip into C07ERBFS0P6 as text; Backspace makes the form emit C07ERBFS0P and a typed 6 makes it emit C07ERBFS0P6 again, each as a document and still shown as text while the author types; Tab out of the editor draws the chip "general" again and emits nothing further, since that document already stands for the choice.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    initialExpandedOptions: ['channel'],
    value: { channel: { type: 'richtext', value: 'C07ERBFS0P6' } },
    options: RICH_TEXT_CHOICE_OPTIONS,
  },
  play: async ({ args, canvasElement }) => {
    await expectChannelChip(canvasElement);
    const row = canvasElement.querySelector('[data-field="channel"]') as HTMLElement;
    const editor = row.querySelector('[contenteditable="true"]') as HTMLElement;

    await userEvent.click(within(row).getByText('general'));
    await waitFor(() => {
      expect(editor.querySelector('.reqore-tag')).toBeNull();
      expect(editor.contains(document.activeElement)).toBe(true);
    });

    const channelValue = (text: string) =>
      expect.objectContaining({
        channel: expect.objectContaining({ value: [{ type: 'paragraph', children: [{ text }] }] }),
      });

    // One key at a time, each emitted before the next: typed within the
    // field's debounce, the two would settle as the value the field started
    // with, and nothing would be emitted at all.
    await userEvent.keyboard('{Backspace}');
    await waitFor(() =>
      expect(args.onChange).toHaveBeenLastCalledWith('test', channelValue('C07ERBFS0P'), undefined)
    );
    await userEvent.keyboard('6');
    await waitFor(() =>
      expect(args.onChange).toHaveBeenLastCalledWith('test', channelValue('C07ERBFS0P6'), undefined)
    );
    await expect(editor.querySelector('.reqore-tag')).toBeNull();

    await userEvent.tab();
    await expectChannelChip(canvasElement);
    // Leaving the row changed nothing: the chip stands for what was emitted.
    await expect(args.onChange).toHaveBeenLastCalledWith('test', channelValue('C07ERBFS0P6'), undefined);
  },
};

export const ClickingARichTextChoiceEditsItsValue: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by the compact rich-text rows.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders a compact form whose rich-text Channel option shows its stored choice as the chip "general". A click on the chip opens it into its value as editable text: the row shows C07ERBFS0P6 and no chip, with the cursor at the end, so Backspace and a typed 7 make it C07ERBFS0P7 — the value the form then emits for the option.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '360px',
    initialExpandedOptions: ['channel'],
    value: { channel: { type: 'richtext', value: 'C07ERBFS0P6' } },
    options: RICH_TEXT_CHOICE_OPTIONS,
  },
  play: async ({ args, canvasElement }) => {
    await expectChannelChip(canvasElement);
    const row = canvasElement.querySelector('[data-field="channel"]') as HTMLElement;
    const editor = row.querySelector('[contenteditable="true"]') as HTMLElement;

    // The chip's label: a tag binds its click to its content, not its frame.
    await userEvent.click(within(row).getByText('general'));
    await waitFor(() => {
      expect(editor.querySelector('.reqore-tag')).toBeNull();
      expect(editor.textContent).toBe('C07ERBFS0P6');
      expect(editor.contains(document.activeElement)).toBe(true);
    });

    await userEvent.keyboard('{Backspace}7');
    await waitFor(() => expect(editor.textContent).toBe('C07ERBFS0P7'));
    await waitFor(() =>
      expect(args.onChange).toHaveBeenLastCalledWith(
        'test',
        expect.objectContaining({
          channel: expect.objectContaining({
            value: [{ type: 'paragraph', children: [{ text: 'C07ERBFS0P7' }] }],
          }),
        }),
        undefined
      )
    );
  },
};

/* The narrow-row rule, in every story: on a narrow screen the wide value goes on a line below its label, slightly
   indented. A row stacks where its value would have under 320px
   beside the label column, which is measured from the form's labels: long labels stack a form under about 600px,
   short ones under about 500px. Stacked, the value is indented 12px under its label. It was one cut for every form,
   480px, whatever its labels: a form of long labels 500-600px wide squeezed its values into 200-300px. */
const narrowRuleSchema = (labels: 'long' | 'short'): Record<string, TCompactField> => ({
  url: {
    type: 'string',
    ui_type: 'string',
    display_name: labels === 'long' ? 'Address of the remote service' : 'URL',
    preselected: true,
  },
  timeout: {
    type: 'number',
    ui_type: 'number',
    display_name: labels === 'long' ? 'Seconds to wait for its reply' : 'Timeout',
    preselected: true,
  },
  note: {
    type: 'string',
    ui_type: 'string',
    display_name: labels === 'long' ? 'What the service is for' : 'Note',
    preselected: true,
  },
});

/** A note longer than three lines of any of the forms' value columns. */
const NARROW_RULE_NOTE =
  "Batches the day's fulfilled orders and posts them to the warehouse at the end of each shift. A batch that " +
  'fails is kept and sent again with the next one, so nothing is lost when the warehouse is down for ' +
  'maintenance or its queue is full, and the night shift sees every order the day shift packed.';

const narrowRuleValue: IOptions = {
  url: {
    type: 'string',
    value: 'https://orders.example.com/api/v2/fulfilment/batches?region=eu-west&shift=night',
  },
  timeout: { type: 'number', value: 30 },
  note: { type: 'string', value: NARROW_RULE_NOTE },
};

/** A compact form `width` wide, named `name`, over the long- or short-labelled schema. */
const NarrowRuleForm = ({
  name,
  width,
  labels,
}: {
  name: string;
  width: number;
  labels: 'long' | 'short';
}) => (
  <div
    className={`story-narrow-rule-${name}`}
    style={{ width, maxWidth: '100%', boxSizing: 'border-box', border: '1px dashed #ffffff22' }}
  >
    <FormEngine
      name={`narrow-rule-${name}`}
      compact
      options={narrowRuleSchema(labels)}
      value={narrowRuleValue}
      onChange={() => undefined}
    />
  </div>
);

const narrowRuleRow = (name: string, field: string) =>
  document.querySelector<HTMLElement>(
    `.story-narrow-rule-${name} .readfirst-row[data-field="${field}"]`
  );

/**
 * Whether the form `name` stacks its rows, and, when it does, its value under its label, 12px in; when it does not,
 * the value beside its label, in a column at least 320px wide.
 */
const expectNarrowRule = async (name: string, stacked: boolean) => {
  await waitFor(() => expect(narrowRuleRow(name, 'url')).toBeTruthy());
  const form = document.querySelector<HTMLElement>(`.story-narrow-rule-${name}`)!;
  await waitFor(() => expect(!!form.querySelector('.readfirst-narrow')).toBe(stacked));
  const row = narrowRuleRow(name, 'url')!;
  const [label, value] = [row.children[0], row.children[1]].map((cell) =>
    cell.getBoundingClientRect()
  );
  const valueContent = row.children[1].firstElementChild!.getBoundingClientRect();

  if (stacked) {
    await expect(value.top).toBeGreaterThanOrEqual(label.bottom - 1);
    await expect(Math.round(valueContent.left - label.left)).toBe(12);
    // each name's (?) follows the name: a stacked label has no column for it to line up in, and at the row's
    // right edge it floated alone, away from its label on a phone
    for (const help of form.querySelectorAll<HTMLElement>('.readfirst-row .options-readfirst-help')) {
      const text = help.parentElement!.querySelector('.options-readfirst-label-text')!;
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()];
      const nameEnd = Math.max(
        ...lines.filter((line) => line.top < lines[0].bottom).map((line) => line.right)
      );
      await expect(help.getBoundingClientRect().left - nameEnd, 'the (?) right after its name').toBeLessThan(8);
    }
  } else {
    await expect(value.left).toBeGreaterThanOrEqual(label.right);
    await expect(value.width).toBeGreaterThanOrEqual(320);
  }
};

/**
 * The form `name`'s address is a link to it, whole, that opens a new tab, and a click on it or Enter on it follows
 * it and leaves its row closed; its note wraps to three lines and stops there. `press` is how the link is pressed:
 * a mouse's click, or a finger's tap. The page is kept where it is: the click's own following of the link is
 * cancelled here.
 */
const expectLinkAndWrappedText = async (
  name: string,
  press: (link: HTMLElement) => Promise<void>
) => {
  const row = narrowRuleRow(name, 'url')!;
  const link = await waitFor(() => {
    const anchor = row.querySelector<HTMLAnchorElement>('a.options-readfirst-link');
    expect(anchor, 'the address is a link').toBeTruthy();
    return anchor!;
  });
  const address = (narrowRuleValue.url as { value: string }).value;
  await expect(link.getAttribute('href')).toBe(address);
  await expect(link.getAttribute('target')).toBe('_blank');
  await expect(link.getAttribute('rel')).toContain('noopener');
  await expect(link).toHaveAccessibleName(`${address} (opens in a new tab)`);
  // all of it drawn: on as many lines as it takes, none of it cut off
  await expect(link.textContent).toBe(address);
  const shown = link.parentElement!;
  await expect(shown.scrollHeight).toBeLessThanOrEqual(shown.clientHeight + 1);
  await expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(
    row.getBoundingClientRect().right + 0.5
  );

  const stayOnThePage = (event: Event) => {
    if ((event.target as Element | null)?.closest?.('a.options-readfirst-link')) {
      event.preventDefault();
    }
  };
  window.addEventListener('click', stayOnThePage, true);
  try {
    await press(link);
    // reached by the keyboard: its own ring shows where the focus is
    link.focus();
    if (link.matches(':focus-visible')) {
      await expect(getComputedStyle(link).outlineStyle).toBe('solid');
    }
    fireEvent.keyDown(link, { key: 'Enter' });
  } finally {
    window.removeEventListener('click', stayOnThePage, true);
    // the capture shows the row at rest
    link.blur();
  }
  // the row was not opened by either: it is still its read row
  await expect(narrowRuleRow(name, 'url')).toBeTruthy();

  const note = narrowRuleRow(name, 'note')!.querySelector<HTMLElement>(
    '.options-readfirst-valuetext span'
  )!;
  // a line is as tall as its first character's box
  const first = document.createRange();
  first.setStart(note.firstChild!, 0);
  first.setEnd(note.firstChild!, 1);
  const lineHeight = first.getBoundingClientRect().height;
  await expect(Math.round(note.getBoundingClientRect().height / lineHeight)).toBe(3);
  // and there is more of it than is shown
  await expect(note.scrollHeight).toBeGreaterThan(note.clientHeight + 1);
};

export const ARowStacksWhereItsValueWouldBeNarrow: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the same two fields in compact forms of two widths and two kinds of label. A form whose value column would be under 320px beside its labels and the ⋯ every row ends with stacks its rows, each value on the line below its label, 12px in: long labels at 600px. A form with room enough keeps the value beside its label: short labels at 600px, long labels at 700px. Before, every form stacked under 480px and no other, so long labels at 560px squeezed the value into about 270px, and a stacked value was flush under its label.',
      },
    },
  },
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <NarrowRuleForm name='long-600' width={600} labels='long' />
      <NarrowRuleForm name='short-600' width={600} labels='short' />
      <NarrowRuleForm name='long-700' width={700} labels='long' />
    </div>
  ),
  play: async () => {
    await expectNarrowRule('long-600', true);
    await expectNarrowRule('short-600', false);
    await expectNarrowRule('long-700', false);
    await expectLinkAndWrappedText('long-700', (link) => userEvent.click(link));
  },
};

export const ARowStacksOnANarrowFormEvenWithShortLabels: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the short-labelled form at 440px, where even beside its narrowest label column the value would have under 320px: it stacks, each value 12px in under its label. The note is opened: its editor shows all of it, wrapped onto as many lines as it takes, and offers no resize grip (it is a one-line field, and its height is the height of its text).',
      },
    },
  },
  render: () => <NarrowRuleForm name='short-440' width={440} labels='short' />,
  play: async () => {
    await expectNarrowRule('short-440', true);
    // the note opened: its editor shows all of it, wrapped, with no grip that a drag could not move
    await userEvent.click(narrowRuleRow('short-440', 'note')!);
    const editor = await waitFor(() => {
      const textarea = document.querySelector<HTMLTextAreaElement>(
        '.story-narrow-rule-short-440 [data-field="note"] textarea'
      );
      expect(textarea, 'the editor of the note').toBeTruthy();
      return textarea!;
    });
    await expect(getComputedStyle(editor).resize).toBe('none');
    // all of its text inside the box (reqore's autosize leaves the box's own 2px border out of its height)
    await waitFor(() => expect(editor.scrollHeight).toBeLessThanOrEqual(editor.offsetHeight));
  },
};

export const ARowStacksOnAPhone: Story = {
  tags: ['touch'],
  decorators: [withCoarsePointer],
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The long-labelled form on a phone (390px, touch): each value is on the line below its label, 12px in, inside the screen. The address is a link, drawn whole on two lines, that opens in a new tab; a tap on it follows it and does not open its row. The note wraps to three lines, and the rest is in its editor.',
      },
    },
  },
  render: () => <NarrowRuleForm name='phone' width={390} labels='long' />,
  play: async () => {
    await withTouchScreen(async (touch) => {
      await expectNarrowRule('phone', true);
      if (touch.narrowed) {
        const value = narrowRuleRow('phone', 'url')!.children[1].getBoundingClientRect();
        await expect(value.right).toBeLessThanOrEqual(window.innerWidth + 0.5);
      }
      const row = narrowRuleRow('phone', 'url')!;
      const atRest = getComputedStyle(row).backgroundColor;
      await expectLinkAndWrappedText('phone', (link) => touch.tap(link));
      // a finger does not hover: the row it tapped is not left lit as if it were chosen (once whatever it
      // started has run its course: the hover's background came in through a transition)
      await Promise.all(row.getAnimations().map((animation) => animation.finished));
      await expect(getComputedStyle(row).backgroundColor).toBe(atRest);
    });
  },
};

/* A click on a row while the form is opening it (the host's Schema "Draft Is Saved"). A read-first
   form with `autoFocusFirstRequired` opens its first row that needs an answer with an update of its own. A click on
   that row, still drawn closed, landed on top of the update: a toggle read its direction from the latest state, and
   closed the row the user had just opened. On a busy page (the host's suite, a slow machine) a user's click lands
   just there, between the form's update and its next drawing. */

const DRAWN_CLOSED_OPTIONS = {
  display_name: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Display name',
    required: true,
    sort: 1,
  },
  description: {
    type: 'string',
    ui_type: 'string',
    display_name: 'Description',
    preselected: true,
    sort: 2,
  },
} as never;

const drawnClosedRow = (field: string) =>
  document.querySelector<HTMLElement>(`.drawn-closed-form [data-field="${field}"]`);
const drawnClosedEditor = () =>
  document.querySelector<HTMLElement>(
    '.drawn-closed-form .readfirst-row-editing[data-field="display_name"]'
  );

export const AClickOnARowAsTheFormOpensItKeepsItOpen: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a read-first form opened from a button, whose first row, Display name, needs an answer (`autoFocusFirstRequired`). Coming into the form from the keyboard opens that row, with an update of the form\'s own; in the same moment, before the form is drawn again, Display name - still drawn closed - is clicked, as a user on a busy page clicks it. The row opens, and stays open with the caret in it. Before, the click closed the row the form had just opened: a click was a toggle that read its direction from the latest state, not from the row it was made on (the host\'s Schema "Draft Is Saved").',
      },
    },
  },
  render: () => (
    <div className='drawn-closed-form'>
      <ReqoreButton id='drawn-closed-opener' autoFocus>
        Add a field
      </ReqoreButton>
      <FormEngine
        compact
        autoFocusFirstRequired
        name='drawn-closed'
        options={DRAWN_CLOSED_OPTIONS}
        value={{} as never}
        onChange={fn()}
      />
    </div>
  ),
  play: async () => {
    // the form is drawn, every row closed: it waits for the user's first move
    await waitFor(() => expect(drawnClosedRow('display_name')).toBeTruthy());
    await waitFor(() => expect(drawnClosedRow('description')).toBeTruthy());
    await expect(drawnClosedEditor()).toBeNull();

    // In one task: a Tab into the form opens Display name with the form's own update, and before that is drawn,
    // Display name - still drawn closed - is clicked.
    // (No await between the two: the form's update would be drawn in between.)
    const displayName = drawnClosedRow('display_name')!;
    drawnClosedRow('description')!.focus();
    displayName.click();

    // it is open, with the caret in it
    await waitFor(() => expect(drawnClosedEditor()).toBeTruthy());
    await waitFor(() => expect(drawnClosedEditor()?.contains(document.activeElement)).toBe(true));
    // and it stays open once everything the click and the form set off has been drawn
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    await expect(drawnClosedEditor()).toBeTruthy();
  },
};

/* ------------------------------------------------------------------------------------------------
 * a field whose editor is always open (`alwaysExpandedOptions`, the host's test cases)
 * ---------------------------------------------------------------------------------------------- */

/** A host's list editor that opens in the card, one line per item: the shape of the host's test Cases field. */
const AlwaysOpenCasesStandin = ({ value }: { value?: string[] }) => (
  <div className='always-open-cases' style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    {(value ?? []).map((name) => (
      <div
        key={name}
        className='always-open-case'
        style={{ padding: '6px 10px', border: '1px solid #ffffff1a', borderRadius: 6, fontSize: 13 }}
      >
        {name}
      </div>
    ))}
  </div>
);

/** What a field's open row or card draws to close it, empty it, or throw its edits away. */
const closingControls = (field: string) =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      [
        `.readfirst-row[data-field="${field}"] .options-readfirst-done`,
        `.readfirst-row[data-field="${field}"] .options-readfirst-clear`,
        `.readfirst-row[data-field="${field}"] .options-readfirst-cancel`,
        `.options-readfirst-card[data-field="${field}"] .options-readfirst-done`,
        `.options-readfirst-card[data-field="${field}"] .options-readfirst-clear`,
        `.options-readfirst-card[data-field="${field}"] .options-readfirst-cancel`,
      ].join(', ')
    )
  ).map((control) => control.className);

export const AFieldThatIsAlwaysOpen: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A compact form whose Cases list (a host editor drawn in the card) and Note are named in `alwaysExpandedOptions`, and an Owner row that is not. Cases and Note are open from the start and draw no Done (✓), no Clear value (bin) and no Cancel: the editor is the field\'s content. Opening Owner (one row at a time, the default) leaves both open; a click on Note\'s label and Escape in it leave it open with what was typed. Owner keeps its Done. The host\'s test Cases field drew the engine\'s bin and ✓ on a list that is the page.',
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      cases: {
        type: 'list',
        ui_type: 'case-list',
        display_name: 'Cases',
        short_desc: 'Ordered test cases',
        preselected: true,
      },
      note: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Note',
        short_desc: 'What the test is for',
        preselected: true,
      },
      owner: {
        type: 'string',
        ui_type: 'string',
        display_name: 'Owner',
        preselected: true,
      },
    } as unknown as IOptionsSchema,
    value: {
      cases: {
        type: 'list',
        value: ['An order that ships', 'An order on hold', 'A canceled order'],
      },
      note: { type: 'string', value: 'Checks the order flow' },
      owner: { type: 'string', value: 'ops' },
    } as unknown as IOptions,
    componentOverrides: { 'case-list': AlwaysOpenCasesStandin } as never,
    cardEditorTypes: ['case-list'],
    alwaysExpandedOptions: ['cases', 'note'],
  },
  play: async () => {
    await waitFor(
      () => {
        expect(document.querySelector('.always-open-case'), 'the cases list').toBeTruthy();
        expect(_isRowOpen('cases')).toBe(true);
        expect(_isRowOpen('note')).toBe(true);
        expect(_isRowOpen('owner')).toBe(false);
      },
      { timeout: 10000 }
    );
    expect(closingControls('cases')).toEqual([]);
    expect(closingControls('note')).toEqual([]);

    // another row opening, one at a time, leaves them open; it keeps its own Done
    await fireEvent.click(document.querySelector('.readfirst-row[data-field="owner"]') as HTMLElement);
    await waitFor(
      () => {
        expect(_isRowOpen('owner')).toBe(true);
        expect(_isRowOpen('cases')).toBe(true);
        expect(_isRowOpen('note')).toBe(true);
        expect(
          document.querySelector('.readfirst-row[data-field="owner"] .options-readfirst-done')
        ).toBeTruthy();
      },
      { timeout: 10000 }
    );

    // a click on its label and Escape in it leave it open, with what was typed
    const note = document.querySelector<HTMLInputElement>(
      '.readfirst-row[data-field="note"] input, .readfirst-row[data-field="note"] textarea'
    )!;

    await userEvent.type(note, ' and its holds');
    await fireEvent.keyDown(note, { key: 'Escape' });
    await fireEvent.click(
      document.querySelector('.readfirst-row[data-field="note"] .options-readfirst-label-block')!
        .firstElementChild as HTMLElement
    );
    await sleep(300);
    await waitFor(() => {
      expect(_isRowOpen('note')).toBe(true);
      expect(
        document.querySelector<HTMLInputElement>(
          '.readfirst-row[data-field="note"] input, .readfirst-row[data-field="note"] textarea'
        )!.value
      ).toBe('Checks the order flow and its holds');
      expect(closingControls('note')).toEqual([]);
    });
  },
};

/** A host's panel that only reports why it has nothing to show yet: the shape of a processor's field mappings. */
const AlwaysOpenMappingsStandin = () => (
  <div className='always-open-mappings' style={{ fontSize: 13, opacity: 0.7 }}>
    No fields to map yet.
  </div>
);

export const AnAlwaysOpenFieldInsideOptional: Story = {
  parameters: {
    docs: {
      description: {
        story: `A compact form with a required Name and an optional Field mappings panel that is disabled, carries a message saying why, and is named in \`alwaysExpandedOptions\`. The value does not hold Field mappings. The Optional box, folded by default, opens for it, so the panel and its message ("Nothing leads into this processor yet…") are on show from the start instead of behind "Optional 1".`,
      },
    },
  },
  args: {
    compact: true,
    minColumnWidth: '300px',
    options: {
      name: { type: 'string', display_name: 'Name', required: true },
      mappings: {
        type: 'hash',
        ui_type: 'mappings-panel',
        display_name: 'Field mappings',
        short_desc: 'How the incoming record becomes the processor input',
        disabled: true,
        messages: [
          {
            intent: 'info',
            content: 'Nothing leads into this processor yet. Connect a step to it to map its fields.',
          },
        ],
      },
    } as unknown as IOptionsSchema,
    value: { name: { type: 'string', value: 'Normalize orders' } } as unknown as IOptions,
    componentOverrides: { 'mappings-panel': AlwaysOpenMappingsStandin } as never,
    cardEditorTypes: ['mappings-panel'],
    alwaysExpandedOptions: ['mappings'],
  },
  play: async () => {
    await waitFor(
      () => {
        expect(document.querySelector('.always-open-mappings'), 'the mappings panel').toBeTruthy();
        expect(_isRowOpen('mappings')).toBe(true);
      },
      { timeout: 10000 }
    );
    await expect(
      document.querySelector('[data-field="mappings"]')?.textContent ?? ''
    ).toContain('Nothing leads into this processor yet.');
  },
};

/** A question asked as a field's name, as a chat asks it, with two answers to choose from or one of your own. */
const QuestionAsAFieldSchema = {
  answer: {
    type: 'string',
    display_name:
      "These requirements cannot all be satisfied at the same time. Which should the design follow? A payment over its payer's limit cannot be both held for review and released the day it arrives.",
    required: true,
    preselected: true,
    allowed_values_creatable: true,
    allowed_values: [
      {
        display_name: 'Keep the review hold; drop the same-day release rule',
        value: { type: 'string', value: 'option-1' },
      },
      {
        display_name: 'Release within the limit the same day; hold the rest',
        value: { type: 'string', value: 'option-2' },
      },
    ],
  },
} as unknown as IOptionsSchema;

/** The open row of the form in the box `width` wide: its label, its editor and its actions. */
const openRowParts = (width: number) => {
  const row = document.querySelector<HTMLElement>(`.question-form-${width} .readfirst-row-editing`)!;
  const [label, editor, actions] = [...row.children].map((child) => child.getBoundingClientRect());

  return { row: row.getBoundingClientRect(), label, editor, actions };
};

export const AQuestionKeepsItsLineInACrampedForm: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a question asked as a field name, its long answer chosen and the field open, in a 190px form and a 330px one. At 190px the question takes the whole first line and the field\'s Done and Clear go to a line of their own after the editor; at 330px they stay beside the question.',
      },
    },
  },
  render: (args) => (
    <ReqoreControlGroup vertical>
      {[190, 330].map((width) => (
        <div key={width} className={`question-form-${width}`} style={{ width }}>
          <FormEngine
            {...args}
            name={`question-${width}`}
            compact
            options={QuestionAsAFieldSchema}
            value={{ answer: { type: 'string', value: 'option-1' } }}
            initialExpandedOptions={['answer']}
          />
        </div>
      ))}
    </ReqoreControlGroup>
  ),
  play: async () => {
    await waitFor(
      () => {
        expect(document.querySelector('.question-form-190 .readfirst-cramped')).toBeTruthy();
        expect(document.querySelector('.question-form-190 .readfirst-row-editing')).toBeTruthy();
        expect(document.querySelector('.question-form-330 .readfirst-row-editing')).toBeTruthy();
      },
      { timeout: 10000 }
    );

    const cramped = openRowParts(190);
    // the question has the row's width, not a word's: its actions are on a line after the editor
    expect(cramped.label.width).toBeGreaterThan(cramped.row.width * 0.75);
    expect(cramped.actions.top).toBeGreaterThanOrEqual(cramped.editor.bottom - 1);
    expect(cramped.actions.right).toBeLessThanOrEqual(cramped.row.right + 1);

    // a form with room keeps them beside the question
    expect(document.querySelector('.question-form-330 .readfirst-cramped')).toBeNull();
    const roomy = openRowParts(330);
    expect(roomy.actions.top).toBeLessThan(roomy.editor.top);
  },
};

export const AnOpenQuestionsListStaysOpenUnderAFingerInACrampedForm: Story = {
  tags: ['touch'],
  decorators: [withCoarsePointer],
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'Renders a question asked as a field name in a 278px form on a phone (touch), its field open and its picker focused. A tap on the picker\'s text box opens its list, and a second tap keeps the list open and the caret in the box: nothing of the cramped row lies over the box, and a tap does not close what it lands on.',
      },
    },
  },
  render: (args) => (
    <div className='question-cramped-touch' style={{ width: 278 }}>
      <FormEngine
        {...args}
        name='question-cramped-touch'
        compact
        compactFlush
        compactToolbar={false}
        expandMode='multi'
        options={QuestionAsAFieldSchema}
        value={{ answer: { type: 'string', value: 'option-2' } }}
        initialExpandedOptions={['answer']}
      />
    </div>
  ),
  play: async () => {
    const box = () => document.querySelector<HTMLElement>('.question-cramped-touch')!;
    const listOpen = () =>
      screen
        .queryAllByText('Keep the review hold; drop the same-day release rule')
        .some((element) => !element.closest('.question-cramped-touch'));
    await withTouchScreen(async (touch) => {
      const input = await waitFor(
        () => {
          expect(box().querySelector('.readfirst-cramped')).toBeTruthy();
          const found = box().querySelector<HTMLInputElement>('.readfirst-row-editing input');
          expect(found).toBeTruthy();
          return found!;
        },
        { timeout: 10000 }
      );
      input.focus();
      await sleep(250);
      // focus alone opens nothing; the finger asks for the list
      expect(listOpen(), 'the list is closed before a tap').toBe(false);
      await touch.tap(input);
      await waitFor(() => expect(listOpen()).toBe(true), { timeout: 10000 });
      await sleep(250);

      // nothing lies over the box where a finger lands on it
      const at = input.getBoundingClientRect();
      const top = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2);
      expect(top === input || input.contains(top) || !!top?.closest('.readfirst-row-editing > :nth-child(2)'),
        `the center of the text box is under ${top?.tagName}.${String(top?.className).slice(0, 80)}`
      ).toBe(true);

      await touch.tap(input);
      await sleep(500);
      expect(listOpen(), 'the list is still open after a second tap').toBe(true);
      expect(document.activeElement, 'the caret is still in the box').toBe(input);
    });
  },
};

/** A field whose message says what is wrong in words and keeps the code that goes with it behind a reveal. */
const MessageWithDetailsSchema = {
  address: {
    type: 'string',
    display_name: 'Database address',
    required: true,
    preselected: true,
    messages: [
      {
        intent: 'danger',
        title: 'The database did not answer',
        content: 'Check the address and that the database is running, then try again.',
        details: 'ECONNREFUSED 10.0.0.5:5432 (connect timed out after 3000 ms)',
      },
    ],
  },
} as unknown as IOptionsSchema;

export const AMessageKeepsItsCodeBehindAReveal: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders an open field whose message says in words that the database did not answer and what to do; its code is behind "Show the error details". Opening it shows the code in the code font, and "Hide the error details" puts it back.',
      },
    },
  },
  args: {
    compact: true,
    options: MessageWithDetailsSchema,
    value: { address: { type: 'string', value: 'db.example.com:5432' } },
    initialExpandedOptions: ['address'],
  },
  play: async () => {
    const toggle = await waitFor(
      () => {
        const found = document.querySelector<HTMLElement>('.options-message-details-toggle');
        expect(found).toBeTruthy();
        return found as HTMLElement;
      },
      { timeout: 10000 }
    );
    // the sentence is there, the code is not
    await _testsWaitForText('Check the address and that the database is running, then try again.');
    expect(document.querySelector('.options-message-details-text')).toBeNull();
    expect(toggle.textContent).toContain('Show the error details');

    await userEvent.click(toggle);
    const code = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('.options-message-details-text');
      expect(found?.textContent).toContain('ECONNREFUSED 10.0.0.5:5432');
      return found as HTMLElement;
    });
    expect(getComputedStyle(code).fontFamily.toLowerCase()).toMatch(/mono/);
    expect(toggle.textContent).toContain('Hide the error details');
  },
};
