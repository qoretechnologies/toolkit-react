import { StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';
import { StoryMeta } from '../../../../types';
import { TimeoutFormField } from './Timeout';

const meta = {
  component: TimeoutFormField,
  title: 'Components/Form/Timeout',
  args: {
    onChange: fn(),
    'aria-label': 'Timeout amount',
  },
  render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <TimeoutFormField
        {...args}
        value={value}
        onChange={(v) => {
          args.onChange?.(v);
          setValue(v);
        }}
      />
    );
  },
} as StoryMeta<typeof TimeoutFormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Timeout field with no value — the unit selector sits on seconds. Typing 42 fires onChange with 42 seconds in milliseconds.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText('Timeout amount');
    await expect(input).toBeInTheDocument();
    await expect(canvas.getByText('seconds')).toBeInTheDocument();
    await userEvent.type(input, '42');
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith(42000), { timeout: 5000 });
  },
};

export const WithValue: Story = {
  args: {
    value: 45000,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Timeout field pre-populated with 45000 milliseconds — shown as 45 with the seconds unit selected, the largest unit that represents the value exactly.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue('45')).toBeInTheDocument();
    await expect(canvas.getByText('seconds')).toBeInTheDocument();
  },
};

export const Mobile: Story = {
  args: {
    value: 45000,
    // The phone presentation is prop-forced so the play is deterministic at
    // any test-browser width; without the prop the field switches on the
    // viewport's own phone-width flag.
    abbreviateUnits: true,
  },
  parameters: {
    // Capture at phone size; the selector abbreviation is prop-forced above.
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'Renders the phone presentation of the Timeout field with 45000 milliseconds — the closed unit selector reads "s", while the open picker keeps the full seconds/minutes/hours names.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue('45')).toBeInTheDocument();
    await fireEvent.click(canvas.getByText('s'));
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByText('minutes')).toBeInTheDocument(), { timeout: 5000 });
    await expect(body.getByText('hours')).toBeInTheDocument();
  },
};

export const WithInexactValue: Story = {
  args: {
    value: 90500,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Timeout field with 90500 milliseconds — no larger unit divides it evenly, so it stays 90500 on the ms unit instead of rounding to 90.5 seconds.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue('90500')).toBeInTheDocument();
    await expect(canvas.getByText('milliseconds')).toBeInTheDocument();
  },
};

export const UnitSwitch: Story = {
  args: {
    value: 45000,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Timeout field with 45000 milliseconds (45 seconds). Switching the unit to minutes re-interprets the shown amount and fires onChange with 45 minutes in milliseconds.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await fireEvent.click(await canvas.findByText('seconds'));
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByText('minutes')).toBeInTheDocument(), { timeout: 5000 });
    await fireEvent.click(body.getByText('minutes'));
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith(2700000), { timeout: 5000 });
    await expect(canvas.getByDisplayValue('45')).toBeInTheDocument();
  },
};

export const TypingConverts: Story = {
  args: {
    value: 45000,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Timeout field with 45000 milliseconds (45 seconds). Clearing the amount and typing 90 fires onChange with 90 seconds converted to milliseconds.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = await canvas.findByDisplayValue('45');
    await userEvent.clear(input);
    await userEvent.type(input, '90');
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith(90000), { timeout: 5000 });
    await expect(canvas.getByText('seconds')).toBeInTheDocument();
  },
};

export const KeepsUnitWhileTyping: Story = {
  args: {
    value: 45000,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Timeout field with 45 seconds. Typing 120 — a minute-exact amount — keeps the seconds unit instead of auto-promoting to 2 minutes, and emits 120 seconds in milliseconds.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = await canvas.findByDisplayValue('45');
    await userEvent.clear(input);
    await userEvent.type(input, '120');
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith(120000), { timeout: 5000 });
    await expect(canvas.getByDisplayValue('120')).toBeInTheDocument();
    await expect(canvas.getByText('seconds')).toBeInTheDocument();
  },
};

export const ClearResetsToZero: Story = {
  args: {
    value: 45000,
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          "Renders the Timeout field with 45 seconds. Clicking the amount input's clear icon resets the value to 0 milliseconds while the seconds unit stays selected.",
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await canvas.findByDisplayValue('45');
    const clearButton = canvasElement.querySelector('.reqore-clear-input-button');
    await expect(clearButton).toBeInTheDocument();
    await fireEvent.click(clearButton!);
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith(0), { timeout: 5000 });
    await expect(canvas.getByDisplayValue('0')).toBeInTheDocument();
    await expect(canvas.getByText('seconds')).toBeInTheDocument();
  },
};

export const ReadOnly: Story = {
  args: {
    value: 45000,
    readOnly: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Timeout field with 45 seconds in read-only mode — the amount input is marked readonly and the unit selector is disabled.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = await canvas.findByDisplayValue('45');
    await expect(input).toHaveAttribute('readonly');
    await expect(canvas.getByText('seconds').closest('button')).toBeDisabled();
  },
};

export const OffersOnlyLargerUnits: Story = {
  args: {
    value: 30000,
    units: ['seconds', 'minutes', 'hours'],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Timeout field for a number stored in seconds, with its unit picker open: 30 seconds, and only seconds, minutes and hours on offer, so no choice can turn the value into a fraction of a second. The list is short, so it has no search box.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue('30')).toBeInTheDocument();
    await fireEvent.click(canvas.getByText('seconds'));
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByText('minutes')).toBeInTheDocument(), { timeout: 5000 });
    await expect(body.getByText('hours')).toBeInTheDocument();
    await expect(body.queryByText('milliseconds')).toBeNull();
    await expect(body.queryByPlaceholderText(/search/i)).toBeNull();
  },
};

export const SmallerValueKeepsItsUnit: Story = {
  args: {
    value: 500,
    units: ['seconds', 'minutes', 'hours'],
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the open picker
    // of offered units is pictured by `OffersOnlyLargerUnits`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Timeout field offering seconds and up with a value of 500 milliseconds, which no offered unit divides evenly: it is shown as 500 milliseconds, as it is, rather than rounded to a whole second, and the open picker lists milliseconds beside the offered units as the one in use.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue('500')).toBeInTheDocument();
    await fireEvent.click(canvas.getByText('milliseconds'));
    const body = within(canvasElement.ownerDocument.body);
    // the unit in use is listed with the offered ones, so the open picker can mark it
    await waitFor(() => expect(body.getByText('seconds')).toBeInTheDocument(), { timeout: 5000 });
    await expect(body.getAllByText('milliseconds').length).toBeGreaterThan(1);
  },
};
