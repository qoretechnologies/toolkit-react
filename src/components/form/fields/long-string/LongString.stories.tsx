import { StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';

import { StoryMeta } from '../../../../types';
import { LongStringFormField } from './LongString';
import { ReqoreControlGroup } from '@qoretechnologies/reqore';

const meta = {
  component: LongStringFormField,
  title: 'Components/Form/LongString',
  args: {
    onChange: fn(),
    onClearClick: fn(),
    'aria-label': 'LongString',
  },
  render(args) {
    const [value, setValue] = useState(args.value);

    return (
      <ReqoreControlGroup>
        <LongStringFormField
          {...args}
          value={value}
          onChange={(value) => {
            args.onChange?.(value);
            setValue(value);
          }}
        />
      </ReqoreControlGroup>
    );
  },
} as StoryMeta<typeof LongStringFormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithValue: Story = {
  args: {
    value: 'Hello world',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the LongString field pre-populated with "Hello world". Clicking clear empties the textarea and fires onChange; typing new content updates the value after the debounce.',
      },
    },
  },
  async play({ canvasElement, args, step }) {
    const canvas = within(canvasElement);
    const textarea = canvas.getByLabelText('LongString');

    await step('Initial value is displayed', async () => {
      await expect(textarea).toBeInTheDocument();
      await expect(textarea).toHaveValue('Hello world');
    });

    await step('Clear resets the field', async () => {
      await userEvent.click(textarea.nextElementSibling);
      await expect(textarea).toHaveValue('');
      // onChange fires immediately on clear (no debounce)
      await expect(args.onChange).toHaveBeenLastCalledWith('');
    });

    await step('Typing updates the value after debounce', async () => {
      await userEvent.type(textarea, 'Qore');
      await expect(textarea).toHaveValue('Qore');
      await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith('Qore'), {
        timeout: 500,
      });
    });
  },
};

export const Empty: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `WithValue`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the LongString field with no value. Typing into the empty textarea updates the value and fires onChange after the debounce.',
      },
    },
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const textarea = canvas.getByLabelText('LongString');

    await expect(textarea).toBeInTheDocument();
    await expect(textarea).toHaveValue('');

    await userEvent.type(textarea, 'New content');
    await expect(textarea).toHaveValue('New content');
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith('New content'), {
      timeout: 500,
    });
  },
};

export const Disabled: Story = {
  args: {
    value: 'Cannot edit this',
    disabled: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the LongString field with a value but disabled — the textarea shows the value and rejects further edits.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const textarea = canvas.getByLabelText('LongString');

    await expect(textarea).toBeDisabled();
    await expect(textarea).toHaveValue('Cannot edit this');
  },
};

/**
 * `debounceMs={0}` passes every change on at once. A form submitted by Enter (a Qonsole
 * question) reads the value the moment the key goes down; with the usual wait it would
 * submit the text as it was before the last few keys.
 */
export const PassedOnAtOnce: Story = {
  args: {
    debounceMs: 0,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the LongString field with no wait before a change is passed on, so each key reaches the form immediately — what a form submitted by Enter needs.',
      },
    },
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const textarea = canvas.getByLabelText('LongString');

    await userEvent.type(textarea, 'abc');
    // no waitFor: the last key is already with the form
    await expect(args.onChange).toHaveBeenLastCalledWith('abc');
  },
};

export const SecretOfOneLine: Story = {
  args: {
    type: 'string',
    sensitive: true,
    value: 'not-a-real-secret',
    'aria-label': 'API secret',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a one-line secret (`sensitive`) as a masked box with a button that shows it. Pressing the button shows the value; pressing it again hides it.',
      },
    },
  },
  async play({ canvasElement, step }) {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText('API secret') as HTMLInputElement;
    const toggle = () =>
      canvasElement.querySelector<HTMLButtonElement>('.reqore-input-password-toggle') as HTMLButtonElement;

    await step('The value is masked, with a button to show it', async () => {
      await expect(input.tagName).toBe('INPUT');
      await expect(input).toHaveAttribute('type', 'password');
      await expect(input).toHaveValue('not-a-real-secret');
      await expect(toggle()).toHaveAttribute('aria-label', 'Show the value');
    });

    await step('Show the value, then hide it again', async () => {
      await userEvent.click(toggle());
      await waitFor(() => expect(input).toHaveAttribute('type', 'text'));
      await expect(toggle()).toHaveAttribute('aria-label', 'Hide the value');
      await userEvent.click(toggle());
      await waitFor(() => expect(input).toHaveAttribute('type', 'password'));
    });
  },
};
