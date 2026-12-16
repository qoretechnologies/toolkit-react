import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';
import { PHONE_VIEWPORT } from '../../../stories/tracking';
import { FormEngine, type IOptions } from './FormEngine';

const meta = {
  title: 'Form/Engine/Completion',
  component: FormEngine,
  args: {
    name: 'supplier',
    compact: true,
    compactToolbar: { completion: 'concise' },
    options: {
      name: { type: 'string', display_name: 'Name', required: true },
      address: { type: 'string', display_name: 'Address', required: true },
      contact: { type: 'string', display_name: 'Contact', preselected: true },
      delivery: { type: 'string', display_name: 'Delivery instructions' },
    },
  },
  render: (args) => {
    const [value, setValue] = useState<IOptions>({});
    return <FormEngine {...args} value={value} onChange={(_, next) => setValue(next)} />;
  },
} satisfies Meta<typeof FormEngine>;

export default meta;
type Story = StoryObj<typeof meta>;

const checkCompletion = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const attention = await canvas.findByRole('button', { name: '2 required fields left' });
  expect(attention.closest('.options-readfirst-completion')?.textContent).toBe(
    '2 required fields left'
  );
  await userEvent.click(attention);
  await waitFor(() => expect(attention).toHaveAttribute('aria-pressed', 'true'));
  expect(canvas.queryByText('Contact')).toBeNull();
  await userEvent.click(attention);
  const more = await canvas.findByRole('button', { name: '1 more optional field' });
  const chevron = more.querySelector('.readfirst-more-chevron')!.getBoundingClientRect();
  const row = more.getBoundingClientRect();
  const label = more.firstElementChild!.getBoundingClientRect();
  expect(chevron.width).toBeGreaterThan(0);
  expect(chevron.left).toBeGreaterThanOrEqual(label.right - 1);
  expect(chevron.right).toBeLessThanOrEqual(row.right);
  expect(Math.abs((label.top + label.bottom - chevron.top - chevron.bottom) / 2)).toBeLessThan(3);
  await userEvent.click(more);
  expect(await canvas.findByText('Delivery instructions')).toBeVisible();
  await userEvent.click(more);
};

export const Concise: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A supplier form counts the two required fields still to fill in. Press the count to see just those fields, or expand the optional fields to add delivery instructions.',
      },
    },
  },
  play: ({ canvasElement }) => checkCompletion(canvasElement),
};

export const ConciseOnAPhone: Story = {
  tags: ['touch'],
  globals: { viewport: { value: 'phone', isRotated: false } },
  parameters: {
    viewport: {
      options: { phone: { name: 'Phone', styles: { width: '390px', height: '844px' } } },
    },
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'On a phone the remaining work fits in one line. The optional fields have a chevron beside their label, within the same tap target.',
      },
    },
  },
  play: ({ canvasElement }) => checkCompletion(canvasElement),
};
