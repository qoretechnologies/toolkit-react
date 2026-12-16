// Copyright 2026 Qore Technologies, s.r.o.
/**
 * A field holding its default is a field of the form like any other.
 *
 * A field the person has not touched whose value is its default is a row in the form, showing its value, in the box
 * its value puts it in; nothing about it is said on a line of its own. It is the form's value, and counted as one.
 */
import { IQorusFormSchema } from '@qoretechnologies/ts-toolkit';
import { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, waitFor } from 'storybook/test';
import { FormEngine, IFormEngineProps, IOptions } from './FormEngine';

const NEW_WORKFLOW: IQorusFormSchema = {
  name: { type: 'string', display_name: 'Name', required: true },
  lang: {
    type: 'string',
    display_name: 'Language',
    required: true,
    default_value: 'qore',
    allowed_values: [
      { value: 'qore', display_name: 'Qore' },
      { value: 'python', display_name: 'Python' },
      { value: 'java', display_name: 'Java' },
    ],
  } as never,
  timeout: { type: 'int', display_name: 'Timeout', default_value: 30 } as never,
};

const meta: Meta<typeof FormEngine> = {
  component: FormEngine,
  title: 'Form/Engine/Defaults',
  args: {
    name: 'new-workflow',
    compact: true,
    options: NEW_WORKFLOW,
    value: { timeout: { type: 'int', value: 30 } } as unknown as IOptions,
    onChange: fn(),
  },
  render: ({ value, onChange, ...rest }: IFormEngineProps) => {
    const [val, setValue] = useState(value);
    return (
      <div style={{ maxWidth: 640, padding: 16 }}>
        <FormEngine
          {...rest}
          value={val}
          onChange={(name, next, info) => {
            setValue(next);
            onChange?.(name, next, info);
          }}
        />
      </div>
    );
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

const row = (name: string) => document.querySelector<HTMLElement>(`.readfirst-row[data-field="${name}"]`);

/** Each of `names` is a row of the form, and nothing is said of a default on a line of its own. */
const expectDefaultsAreRows = async (names: string[]) => {
  for (const name of names) {
    await waitFor(() => expect(row(name), `${name} is a row of the form`).toBeTruthy());
  }
  await expect(document.querySelector('.form-default-notes, [data-field-default]')).toBeNull();
};

export const ADefaultIsAFieldOfTheForm: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A new workflow: Name still to fill in, Language holding its default (Qore) and Timeout its default (30), neither touched. Language and Timeout are rows of the form like any field, showing their values.',
      },
    },
  },
  play: async () => {
    await expectDefaultsAreRows(['lang', 'timeout']);
    await waitFor(() => expect(row('lang')?.textContent).toContain('Qore'));
    await expect(row('timeout')?.textContent).toContain('30');
  },
};

const CONNECTION: IQorusFormSchema = {
  name: { type: 'string', display_name: 'Name', required: true },
  enabled: { type: 'bool', display_name: 'Enabled?', default_value: true } as never,
  monitor: { type: 'bool', display_name: 'Monitored?', default_value: false } as never,
};

export const AYesNoDefaultIsAFieldOfTheForm: Story = {
  args: {
    options: CONNECTION,
    value: {
      name: { type: 'string', value: 'warehouse' },
      enabled: { type: 'bool', value: true },
      monitor: { type: 'bool', value: false },
    } as unknown as IOptions,
  },
  parameters: {
    docs: {
      description: {
        story:
          'A connection whose two yes/no fields hold their defaults, untouched: Enabled? and Monitored? are rows of the form like Name, each showing its value.',
      },
    },
  },
  play: async () => {
    await expectDefaultsAreRows(['name', 'enabled', 'monitor']);
    await expect(row('enabled')?.textContent).toContain('Enabled?');
    await expect(row('monitor')?.textContent).toContain('Monitored?');
  },
};
