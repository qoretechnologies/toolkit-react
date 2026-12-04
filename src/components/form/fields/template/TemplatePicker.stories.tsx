// Copyright 2026 Qore Technologies, s.r.o.
import { StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import { buildTemplates } from '../../../../helpers/templates';
import {
  ITemplateCatalogueRow,
  ITemplateNode,
  templateTree,
} from '../../../../helpers/templateTree';
import { withCoarsePointer } from '../../../../stories/coarsePointer';
import {
  expectRowsFit,
  pickerCrumbs,
  pickerFocused,
  pickerLabels,
  pickerRow,
  pickerSearch,
} from '../../../../stories/templatePicker';
import { withTouchScreen } from '../../../../stories/touchScreen';
import { PHONE_VIEWPORT } from '../../../../stories/tracking';
import { StoryMeta } from '../../../../types';
import qorusAppLogo from '../../../../stories/Data/qorusAppLogo.svg';
import {
  CONTEXT_DATA_PAYLOAD,
  GROUPED_TEMPLATE_PAYLOAD,
  QOG_FIELD_TEMPLATES,
  RECORD_FIELDS,
} from './__fixtures__/qogTemplatePayloads';
import { TemplatePicker } from './TemplatePicker';

interface ITemplatePickerStoryArgs {
  templates?: { items?: unknown[] };
  fields?: typeof RECORD_FIELDS;
  onPick?: (value: string) => void;
  focusFilter?: boolean;
}

/** The picker as a host opens it, and what was picked last under it. */
const TemplatePickerStory = ({
  templates,
  fields,
  onPick,
  focusFilter = true,
}: ITemplatePickerStoryArgs) => {
  const roots = useMemo(() => templateTree(templates, { fields }), [templates, fields]);
  const [picked, setPicked] = useState<string>();
  return (
    <div style={{ padding: 16 }}>
      <TemplatePicker
        id='story-template-picker'
        roots={roots}
        focusFilter={focusFilter}
        onPick={(node: ITemplateNode, written?: string) => {
          const value = written ?? node.value;
          setPicked(value);
          onPick?.(value);
        }}
      />
      <p className='story-picked'>{picked ? `Picked: ${picked}` : 'Nothing picked'}</p>
    </div>
  );
};

const meta = {
  component: TemplatePickerStory,
  title: 'Components/Form/TemplatePicker',
  args: { templates: QOG_FIELD_TEMPLATES, fields: RECORD_FIELDS, onPick: fn() },
} as StoryMeta<typeof TemplatePickerStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The top of a Qog field's templates: its context data, each state before it, and the record's fields. */
export const QogTemplates: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "The picker at the top of a Qog field's templates: Context data, Look up customer, Receive order and " +
          'Record fields, each a group that opens into its members; a state says it is State data.',
      },
    },
  },
  play: async () => {
    await waitFor(() =>
      expect(pickerLabels()).toEqual([
        'Context data',
        'Look up customer',
        'Receive order',
        'Record fields',
      ])
    );
    expect((await pickerRow('Receive order')).textContent).toContain('State data');
    await userEvent.click(await pickerRow('Receive order'));
    await pickerRow('Customer');
    // every row fits the picker: its name whole, its badges and description inside it
    expectRowsFit(
      Array.from(document.querySelectorAll<HTMLElement>('.template-picker .template-picker-row'))
    );
  },
};

/** A group opened level by level, the way back above the rows, and back again. */
export const DrillDownAndBack: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Opens Receive order, then Customer, then Address: the way back reads Templates › Receive order › ' +
          'Customer › Address. Back goes up to Customer; the crumb Templates goes back to the top.',
      },
    },
  },
  play: async () => {
    await userEvent.click(await pickerRow('Receive order'));
    await userEvent.click(await pickerRow('Customer'));
    await userEvent.click(await pickerRow('Address'));
    await waitFor(() => expect(pickerCrumbs()).toBe('Values› Receive order› Customer› Address'));
    expect(pickerLabels()).toEqual(['City', 'ZIP code']);
    await userEvent.click(document.querySelector<HTMLElement>('.template-picker-back')!);
    await waitFor(() => expect(pickerLabels()).toEqual(['Address', 'Name']));
    const top = Array.from(document.querySelectorAll<HTMLElement>('.template-picker-crumb')).find(
      (crumb) => crumb.textContent === 'Values'
    )!;
    await userEvent.click(top);
    await waitFor(() => expect(pickerLabels()).toContain('Context data'));
  },
};

/** How far a computed color is from a grey: the spread of its channels (0 for a grey). */
const colorfulness = (color: string): number => {
  const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+/g) || []).map(Number);
  return a === 0 ? 0 : Math.max(r, g, b) - Math.min(r, g, b);
};

/**
 * In the calm look a row's kind chip (Context, State data, Field) carries no color of its own: its word says what the
 * row is, blue is for a filter that is on, and purple only for an AI or Qonsole action. Context data's rows were
 * tagged "Context" in purple inside the neutral list.
 */
export const KindChipsCarryNoColor: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard; the list is pictured by the stories around it.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Opens Context data and Receive order: a row carries a kind chip ("Context", "State data") only where the ' +
          'rows shown are of more than one kind - the same chip on every row says nothing the group does not - and a ' +
          'chip that shows is drawn neutral, with no purple or blue of its own, as the rest of the calm list is.',
      },
    },
  },
  play: async () => {
    const kindChips = () =>
      Array.from(document.querySelectorAll<HTMLElement>('.template-picker-row .reqore-tag'));
    for (const group of ['Context data', 'Receive order']) {
      await userEvent.click(await pickerRow(group));
      await waitFor(() => expect(pickerLabels()).not.toContain(group));
      const labels = new Set(kindChips().map((chip) => chip.textContent?.trim()));
      expect(kindChips().length === 0 || labels.size > 1, 'a kind chip only where the rows mix kinds').toBe(true);
      for (const chip of kindChips()) {
        await expect(colorfulness(getComputedStyle(chip).backgroundColor)).toBeLessThanOrEqual(12);
        await expect(colorfulness(getComputedStyle(chip).color)).toBeLessThanOrEqual(24);
      }
      await userEvent.click(document.querySelector<HTMLElement>('.template-picker-back')!);
      await waitFor(() => expect(pickerLabels()).toContain(group));
    }
  },
};

/**
 * A value's type is said in words under its name, never as its badge: "Epoch Seconds" read "int" in a chip beside
 * it. The type stays the value's, what a field matches it by.
 */
export const AValuesTypeIsSaidInWords: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Opens Context data. "Epoch Seconds" ends what it says under its name with "Whole number", and no chip on any row names a ' +
          'type: a chip, where one shows, says what a row is, never "int" or "Whole number". A type tag was a machine ' +
          'word in front of a reader choosing "the order\'s date".',
      },
    },
  },
  play: async () => {
    await userEvent.click(await pickerRow('Context data'));
    const epoch = await pickerRow('Epoch Seconds');
    // at the end of what the row says, on its line
    await waitFor(() =>
      expect(epoch.querySelector('.template-picker-row-type')?.textContent?.trim()).toMatch(/Whole number$/)
    );
    const what = epoch.querySelector<HTMLElement>('.template-picker-row-what');
    if (what) expect(what.contains(epoch.querySelector('.template-picker-row-type'))).toBe(true);
    const chips = Array.from(
      document.querySelectorAll<HTMLElement>('.template-picker .template-picker-row .reqore-tag')
    ).map((chip) => chip.textContent?.trim());
    for (const word of ['int', 'Whole number', 'date', 'Date', 'bool', 'Yes or no', 'any']) {
      expect(chips).not.toContain(word);
    }
    expectRowsFit(
      Array.from(document.querySelectorAll<HTMLElement>('.template-picker .template-picker-row'))
    );
  },
};

/** A search finds a template at any depth by its name, and says where it is. */
export const SearchReachesDeepPaths: Story = {
  args: { onPick: fn() },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `SearchInAGroupOrEverywhere`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Types "zip" in the search box at the top: ZIP code is found, in Receive order › Customer › Address, and ' +
          'picked with Enter.',
      },
    },
  },
  play: async ({ args }) => {
    const search = await pickerSearch();
    await userEvent.type(search, 'zip');
    const zip = await pickerRow('ZIP code');
    expect(pickerLabels()).toEqual(['ZIP code']);
    expect(zip.textContent).toContain('in Receive order › Customer › Address');
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(args.onPick).toHaveBeenLastCalledWith('$data:{receive_order.customer.address.zip}')
    );
  },
};

/** A search in a group searches the group, and can search everywhere. */
export const SearchInAGroupOrEverywhere: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Opens Look up customer and searches "customer": only Customer ID, the group\'s own. "Search everywhere" ' +
          'finds the state Look up customer itself and Customer, the record in Receive order (a group found is ' +
          'listed, not its members beside it).',
      },
    },
  },
  play: async () => {
    await userEvent.click(await pickerRow('Look up customer'));
    const search = await pickerSearch();
    await userEvent.type(search, 'customer');
    await waitFor(() => expect(pickerLabels()).toEqual(['Customer ID']));
    await userEvent.click(document.querySelector<HTMLElement>('.template-picker-scope')!);
    await waitFor(() => expect(pickerLabels()).toEqual(['Look up customer', 'Customer']));
  },
};

/** The keyboard alone: the arrows move, → opens, ← goes back, Enter picks, in the search box as in the rows. */
export const KeyboardOnly: Story = {
  args: { onPick: fn() },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `QogTemplates`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'From the search box, with the keyboard only: ↓ ↓ → opens Receive order, ← goes back to it at the top, ' +
          '→ again and ↓ Enter picks Event type.',
      },
    },
  },
  play: async ({ args }) => {
    const search = await pickerSearch();
    await userEvent.click(search);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
    await waitFor(() => expect(pickerCrumbs()).toContain('Receive order'));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(pickerFocused()).toBe('Context data'));
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}{ArrowDown}{Enter}');
    await waitFor(() =>
      expect(args.onPick).toHaveBeenLastCalledWith('$data:{receive_order.event_type}')
    );
  },
};

/** A large group is paged: its first rows, and "Show more". */
export const ALargeGroupIsPaged: Story = {
  args: {
    templates: {
      items: [
        {
          label: 'Big record',
          items: Array.from({ length: 120 }, (_, index) => ({
            label: `Field ${String(index + 1).padStart(3, '0')}`,
            value: `$data:{big.field_${index + 1}}`,
            badge: 'string',
          })),
        },
        { label: 'Other', items: [{ label: 'One', value: '$local:one' }] },
      ],
    },
    fields: undefined,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `SearchInAGroupOrEverywhere`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Opens a group of 120 templates: it shows the first 50 and "Show 50 more of 70"; pressed, 100 are shown. ' +
          'A search reaches all of them: "Field 119" finds it.',
      },
    },
  },
  play: async () => {
    await userEvent.click(await pickerRow('Big record'));
    await waitFor(() => expect(pickerLabels()).toHaveLength(50));
    const more = document.querySelector<HTMLElement>('.template-picker-more')!;
    expect(more.textContent).toContain('Show 50 more of 70');
    await userEvent.click(more);
    await waitFor(() => expect(pickerLabels()).toHaveLength(100));
    const search = await pickerSearch();
    await userEvent.type(search, 'Field 119');
    await waitFor(() => expect(pickerLabels()).toEqual(['Field 119']));
  },
};

/** A group whose members its host gives only when asked: they are asked for when it is opened. */
export const MembersLoadedWhenOpened: Story = {
  args: {
    templates: {
      items: [
        {
          label: 'Slow state',
          loadItems: () =>
            new Promise<ITemplateCatalogueRow[]>((resolve) =>
              setTimeout(
                () =>
                  resolve([
                    { label: 'Loaded value', value: '$data:{slow.loaded}', badge: 'string' },
                  ]),
                300
              )
            ),
        },
        { label: 'Other', items: [{ label: 'One', value: '$local:one' }] },
      ],
    },
    fields: undefined,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `QogTemplates`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Opens Slow state, whose host gives its members only when asked: the picker says Loading… and then ' +
          'lists Loaded value.',
      },
    },
  },
  play: async () => {
    await userEvent.click(await pickerRow('Slow state'));
    await waitFor(() => expect(pickerLabels()).toEqual(['Loaded value']));
  },
};

/** A group whose members cannot be loaded says which, says why and offers Try again; the picker around it stays usable. */
export const MembersThatCannotBeLoaded: Story = {
  args: {
    templates: {
      items: [
        {
          label: 'Order data',
          loadItems: () => Promise.reject(new Error('The server did not answer.')),
        },
        { label: 'Other', items: [{ label: 'One', value: '$local:one' }] },
      ],
    },
    fields: undefined,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Opens Order data, whose members cannot be loaded: the picker says it could not load them and why, with ' +
          'Try again, and its way back and search box stay usable. Back returns to the other groups.',
      },
    },
  },
  play: async () => {
    await userEvent.click(await pickerRow('Order data'));
    const failure = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('.template-picker-load-failed');
      expect(found).toBeTruthy();
      return found!;
    });
    await expect(failure.textContent).toContain('Order data');
    await expect(failure.textContent).toContain('The server did not answer.');
    // only what failed is said: the groups above it are behind Back
    await expect(pickerLabels()).toEqual([]);
    await expect(document.querySelector('.template-picker-empty')).toBeNull();
    await expect(document.querySelector('.template-picker-retry')).toBeTruthy();
    await expect(document.querySelector('.template-picker-back')).toBeTruthy();
  },
};

let cameOnRetry = 0;

/** Try again asks again: the members that come are listed, and what failed is no longer said. */
export const RetryLoadsTheMembers: Story = {
  args: {
    templates: {
      items: [
        {
          label: 'Order data',
          loadItems: () =>
            cameOnRetry++ ?
              Promise.resolve([{ label: 'Order ID', value: '$data:{order.id}', badge: 'string' }])
            : Promise.reject(new Error('The server did not answer.')),
        },
      ],
    },
    fields: undefined,
  },
  beforeEach: () => {
    cameOnRetry = 0;
  },
  parameters: {
    // Interaction-only: the play assertions are the guard; the failure is pictured by `MembersThatCannotBeLoaded`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Opens Order data, whose first load fails, and clicks Try again: Order ID is listed and the failure is gone.',
      },
    },
  },
  play: async () => {
    // a lone group is opened: its load is asked for at once
    await waitFor(() => expect(document.querySelector('.template-picker-retry')).toBeTruthy());
    await userEvent.click(document.querySelector<HTMLElement>('.template-picker-retry')!);
    await waitFor(() => expect(pickerLabels()).toEqual(['Order ID']));
    await expect(document.querySelector('.template-picker-load-failed')).toBeNull();
  },
};

/** The picker at a phone's width: as wide as the screen less its margins, tall rows for a finger. */
export const OnAPhone: Story = {
  tags: ['touch'],
  args: { templates: buildTemplates(CONTEXT_DATA_PAYLOAD), fields: undefined, onPick: fn() },
  decorators: [withCoarsePointer],
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The picker on a phone (390 px, touch): it fits the screen less 16px each side, each row is at least ' +
          '44px tall, and a tap picks a row.',
      },
    },
  },
  play: async ({ args }) => {
    await withTouchScreen(async (touch) => {
      const row = await pickerRow('Auth Enabled?');
      expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      if (touch.narrowed) {
        await waitFor(() => {
          const { left, right } = document
            .querySelector<HTMLElement>('.template-picker')!
            .getBoundingClientRect();
          expect(left).toBeGreaterThanOrEqual(0);
          expect(right).toBeLessThanOrEqual(window.innerWidth);
          expect(right - left).toBeLessThanOrEqual(window.innerWidth - 32 + 1);
          expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
        });
      }
      await touch.tap(row);
    });
    await waitFor(() => expect(args.onPick).toHaveBeenLastCalledWith('$local:auth_enabled'));
  },
};

/** A server's values in the groups it puts them in, in its order, and the values for tests last. */
export const GroupedByTheServersGroups: Story = {
  args: { templates: buildTemplates(GROUPED_TEMPLATE_PAYLOAD), fields: undefined, onPick: fn() },
  parameters: {
    docs: {
      description: {
        story:
          "A Qog field's templates from a server that groups its values: The event that started the Qog, Earlier steps " +
          '(a list per step), Dates and times, This run, Data it keeps while it runs, Variables, Settings, and Values ' +
          'for tests last, closed. Inside Dates and times the values keep the server order, Unix time last.',
      },
    },
  },
  play: async () => {
    await waitFor(() =>
      expect(pickerLabels()).toEqual([
        'The event that started the Qog',
        'Earlier steps',
        'Dates and times',
        'This run',
        'Data it keeps while it runs',
        'Variables',
        'Settings',
        'Values for tests',
      ])
    );
    await userEvent.click(await pickerRow('Dates and times'));
    await waitFor(() => expect(pickerLabels()).toEqual(['Now', 'Start of today', 'Unix time']));
    await userEvent.click(document.querySelector<HTMLElement>('.template-picker-back')!);
    await userEvent.click(await pickerRow('Earlier steps'));
    await waitFor(() => expect(pickerLabels()).toEqual(['Look up customer']));
  },
};


/** A group from an app shows the app's logo, and an example is said as written. */
export const AGroupShowsItsAppsLogo: Story = {
  args: {
    templates: buildTemplates({
      choice: {
        display_name: 'Pick a reply',
        app: 'Qorus',
        logo: qorusAppLogo,
        items: [
          {
            display_name: 'Reply',
            value: '$data:{choice.reply}',
            type: 'string',
            example_value: '__other__',
          },
        ],
      },
      // a group from no app: a folder
      kept: {
        display_name: 'Kept values',
        items: [{ display_name: 'Count', value: '$data:{kept.count}', type: 'int' }],
      },
    }),
    fields: undefined,
    onPick: fn(),
  },
  parameters: {
    docs: {
      description: {
        story:
          "Two groups of templates: Pick a reply, from an app, drawn with the app's logo, and Kept values, from none, " +
          'drawn as a folder. Opened, Reply says Example value: __other__ as written, never as bold text.',
      },
    },
  },
  play: async () => {
    const group = await pickerRow('Pick a reply');
    await waitFor(() =>
      expect(group.querySelector('img')?.getAttribute('src')).toBe(qorusAppLogo)
    );
    expect((await pickerRow('Kept values')).querySelector('img')).toBeNull();
    await userEvent.click(group);
    const reply = await pickerRow('Reply');
    await waitFor(() => expect(reply.textContent).toContain('Example value: __other__'));
    expect(reply.querySelector('strong, b')).toBeNull();
  },
};
