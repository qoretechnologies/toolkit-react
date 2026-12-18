import { StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';

import { markdown } from '../../../../../mock/fields';
import { StoryMeta } from '../../../../types';
import { MarkdownFormField } from './Markdown';
import { PHONE_VIEWPORT } from '../../../../stories/tracking';
import { _testsWithViewport } from '../../../../stories/Tests/utils';

const meta = {
  component: MarkdownFormField,
  title: 'Components/Form/Markdown',
  args: {
    onChange: fn(),
    value: markdown,
  },
  render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <MarkdownFormField
        {...args}
        value={value}
        onChange={(value) => {
          args.onChange?.(value);
          setValue(value);
        }}
      />
    );
  },
} as StoryMeta<typeof MarkdownFormField>;

export default meta;
type Story = StoryObj<typeof meta>;

const writeSegment = (canvasElement: HTMLElement) =>
  within(canvasElement).getByRole('radio', { name: 'Write' });
const previewSegment = (canvasElement: HTMLElement) =>
  within(canvasElement).getByRole('radio', { name: 'Preview' });

export const Default: Story = {
  args: {
    'aria-label': 'MarkdownEditor',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the Markdown field with the sample markdown: a Write | Preview switch at its right edge over the editor, which takes the whole width. Preview shows the rendered document (headings, bold) in the editor’s place; Write brings the editor back with the text unchanged.',
      },
    },
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const editor = canvas.getByLabelText('MarkdownEditor');

    await expect(editor).toHaveValue(args.value);
    await expect(writeSegment(canvasElement)).toHaveAttribute('aria-checked', 'true');
    await expect(canvas.queryByLabelText('Preview')).toBeNull();
    // the editor takes the field's whole width: nothing beside it
    const field = canvasElement.querySelector<HTMLElement>('.reqraft-markdown-field')!;
    await expect(editor.getBoundingClientRect().width).toBeGreaterThan(
      field.getBoundingClientRect().width * 0.95
    );
    // the switch ends on the field's right edge
    const switchBox = canvas.getByRole('radiogroup').getBoundingClientRect();
    await expect(Math.abs(switchBox.right - field.getBoundingClientRect().right)).toBeLessThanOrEqual(1);

    await userEvent.click(previewSegment(canvasElement));
    const preview = await canvas.findByLabelText('Preview');
    await expect(preview.querySelector('h1, h2, h3')).toBeTruthy();
    await expect(preview.querySelector('strong')).toBeTruthy();
    await expect(canvas.queryByLabelText('MarkdownEditor')).toBeNull();

    await userEvent.click(writeSegment(canvasElement));
    await expect(await canvas.findByLabelText('MarkdownEditor')).toHaveValue(args.value);
    await expect(canvas.queryByLabelText('Preview')).toBeNull();
  },
};

export const PreviewHidden: Story = {
  args: {
    'aria-label': 'MarkdownEditor',
    hidePreview: true,
  },
  parameters: {
    // Interaction-only: the editor alone is the Default story's Write view without its switch.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the Markdown field with no preview: the editor alone, with no Write | Preview switch. A host asks for it when it shows the rendered text elsewhere.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);

    await expect(canvas.getByLabelText('MarkdownEditor')).toBeInTheDocument();
    await expect(canvas.queryByRole('radiogroup')).toBeNull();
    await expect(canvas.queryByLabelText('Preview')).toBeNull();
  },
};

export const AnEmptyFieldHasNoPreview: Story = {
  args: {
    'aria-label': 'MarkdownEditor',
    value: '',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders an empty Markdown field: its Preview is off, as there is nothing to render yet. Typing the first words turns it on without moving the editor, and the caret stays where it was typing.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const editor = canvas.getByLabelText('MarkdownEditor');

    await expect(previewSegment(canvasElement)).toBeDisabled();
    const top = editor.getBoundingClientRect().top;

    await userEvent.click(editor);
    await userEvent.keyboard('Hello **there**');
    await waitFor(() => expect(previewSegment(canvasElement)).toBeEnabled());
    await expect(document.activeElement).toBe(canvas.getByLabelText('MarkdownEditor'));
    await expect(canvas.getByLabelText('MarkdownEditor')).toHaveValue('Hello **there**');
    await expect(canvas.getByLabelText('MarkdownEditor').getBoundingClientRect().top).toBe(top);

    await userEvent.click(previewSegment(canvasElement));
    await expect(await canvas.findByLabelText('Preview')).toHaveTextContent('Hello there');
  },
};

export const OnAPhone: Story = {
  args: {
    'aria-label': 'MarkdownEditor',
  },
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The Markdown field on a phone (390px), showing its Preview: the switch at its right edge and the rendered document across the whole width. Nothing runs off the screen.',
      },
    },
  },
  async play({ canvasElement }) {
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async () => {
      const canvas = within(canvasElement);
      await userEvent.click(previewSegment(canvasElement));
      const preview = await canvas.findByLabelText('Preview');
      await expect(preview.querySelector('strong')).toBeTruthy();
      await waitFor(() =>
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          document.documentElement.clientWidth
        )
      );
      await expect(preview.getBoundingClientRect().right).toBeLessThanOrEqual(PHONE_VIEWPORT.width);
    });
  },
};
