// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreControlGroup, ReqoreInput } from '@qoretechnologies/reqore';
import { StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import { StoryMeta } from '../../../../types';
import { DynamicValueButton, dynamicValueOffer } from './DynamicValueButton';

/** What a step's field can use: the order's data and an earlier step's output, grouped by where they come from. */
const VALUES = {
  items: [
    {
      label: 'Order data',
      items: [
        { label: 'Order ID', value: '$data:{order_id}', badge: 'int' },
        { label: 'Customer', value: '$data:{customer}', badge: 'string' },
      ],
    },
    {
      label: 'Validate order',
      items: [{ label: 'Total', value: '$local:{total}', badge: 'number' }],
    },
  ],
};

interface IStoryArgs {
  hasValues: boolean;
  takesExpressions: boolean;
  holdsOther: boolean;
  onPickValue: (value: string) => void;
  onWriteExpression: () => void;
  onBuildVisually: () => void;
  onUsePlainValue: () => void;
  /** Where given, the button opens the field's own list instead of one of its own. */
  onOpen?: () => void;
  /** The field holds an expression, whose place a picked value takes. */
  replaces?: boolean;
}

/** A text control, and at its end the small insert button: the one way to anything else. */
const DynamicValueStory = ({ hasValues, takesExpressions, holdsOther, ...handlers }: IStoryArgs) => {
  const [value, setValue] = useState('SUP-1042');
  return (
    <div style={{ padding: 16, maxWidth: 560 }}>
      <ReqoreControlGroup fluid>
        <ReqoreInput value={value} onChange={(event: any) => setValue(event.target.value)} />
        <DynamicValueButton
          offer={dynamicValueOffer({ hasValues, takesExpressions, holdsOther })}
          templates={VALUES as never}
          {...handlers}
          onPickValue={(picked) => {
            handlers.onPickValue(picked);
            setValue(picked);
          }}
        />
      </ReqoreControlGroup>
    </div>
  );
};

const meta = {
  title: 'Components/Form/Dynamic Value Button',
  component: DynamicValueStory,
  args: {
    hasValues: true,
    takesExpressions: true,
    holdsOther: false,
    onPickValue: fn(),
    onWriteExpression: fn(),
    onBuildVisually: fn(),
    onUsePlainValue: fn(),
  },
} as StoryMeta<typeof DynamicValueStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const openIt = async (canvasElement: HTMLElement) => {
  const button = await waitFor(() => {
    const found = canvasElement.querySelector<HTMLElement>('.dynamic-value-button');
    expect(found).toBeTruthy();
    return found!;
  });
  await userEvent.click(button);
  await waitFor(() => expect(document.querySelector('.reqore-popover-content')).toBeTruthy());
};

export const ValuesAndExpressions: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders a text control with the small insert button ({ }) at its end, open: the values grouped by where they come from (Order data, Validate order), then "Write an expression" and "Build it visually". Choosing "Write an expression" puts the picker away and hands the choice to the field.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    // an icon, named in words for a screen reader and on hover
    const button = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('.dynamic-value-button');
      expect(found).toBeTruthy();
      return found!;
    });
    expect(button.getAttribute('aria-label') ?? button.querySelector('[aria-label]')?.getAttribute('aria-label')).toBe(
      'Insert a value'
    );
    expect(button.textContent?.trim()).toBe('');
    await openIt(canvasElement);
    await waitFor(() => expect(document.querySelector('.reqore-popover-content .template-picker')).toBeTruthy());
    expect(document.querySelector('.dynamic-value-plain')).toBeNull();
    await userEvent.click(document.querySelector<HTMLElement>('.dynamic-value-write')!);
    await waitFor(() => expect(args.onWriteExpression).toHaveBeenCalled());
    await waitFor(() => expect(document.querySelector('.reqore-popover-content')).toBeNull());
  },
};

export const ExpressionsOnly: Story = {
  args: { hasValues: false, holdsOther: true, replaces: true },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the button of a field that has no values to offer and holds an expression, two arrows for "Replace with a value": its menu is "Write an expression", "Build it visually" and "Type a plain value", with no picker.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await openIt(canvasElement);
    await waitFor(() => expect(document.querySelector('.dynamic-value-plain')).toBeTruthy());
    expect(document.querySelector('.reqore-popover-content .template-picker')).toBeNull();
  },
};

export const OpensTheFieldsOwnList: Story = {
  args: { onOpen: fn() },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the button of a field written as text, whose input opens its own list: clicking the button asks the field to open that list, and the button opens nothing of its own.',
      },
    },
    // Interaction-only: `ValuesAndExpressions` ends on the same closed control and button.
    qlip: { skip: true },
  },
  play: async ({ canvasElement, args }) => {
    const button = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('.dynamic-value-button');
      expect(found).toBeTruthy();
      return found!;
    });
    await userEvent.click(button);
    await waitFor(() => expect(args.onOpen).toHaveBeenCalled());
    expect(document.querySelector('.reqore-popover-content .template-picker')).toBeNull();
  },
};

export const NothingToOffer: Story = {
  args: { hasValues: false, takesExpressions: false },
  parameters: {
    docs: {
      description: {
        story: 'Renders a field with no values and no expression to offer: there is no button, only the field\'s own control.',
      },
    },
    // Interaction-only: the control alone is pictured by every field story with no templates.
    qlip: { skip: true },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('input')).toBeTruthy());
    expect(canvasElement.querySelector('.dynamic-value-button')).toBeNull();
  },
};
