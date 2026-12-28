// Copyright 2026 Qore Technologies, s.r.o.
import { StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { PHONE_VIEWPORT } from '../../../../stories/tracking';
import { StoryMeta } from '../../../../types';
import { ReqraftFileAsStringFormField } from './FileAsString';

const PHONE_STORY_GLOBALS = { viewport: { value: 'phone' } } as const;
const PHONE_STORY_VIEWPORT_PARAMS = {
  viewport: {
    options: {
      phone: {
        name: 'Phone',
        styles: { width: `${PHONE_VIEWPORT.width}px`, height: `${PHONE_VIEWPORT.height}px` },
      },
    },
  },
  qlip: { viewport: PHONE_VIEWPORT },
} as const;

const SAMPLE_OPENAPI = `openapi: 3.0.3
info:
  title: Orders API
  version: "1.0.0"
paths:
  /orders:
    get:
      summary: List orders
`;

const SAMPLE_PRIVATE_KEY =
  'data://-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCexampleKeyBody\n-----END PRIVATE KEY-----\n ';

const meta = {
  component: ReqraftFileAsStringFormField,
  title: 'Components/Form/FileAsString',
  args: {
    onChange: fn(),
  },
  render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <ReqraftFileAsStringFormField
        {...args}
        value={value}
        onChange={(nextValue) => {
          args.onChange?.(nextValue);
          setValue(nextValue);
        }}
      />
    );
  },
} as StoryMeta<typeof ReqraftFileAsStringFormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the text-file upload field when empty — the drop zone lists the 5 MB limit and a path or address input sits below it.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Click or drop a text file here')).toBeInTheDocument();
    await expect(canvas.getByText('Text files up to 5 MB')).toBeInTheDocument();
    await expect(canvas.getByPlaceholderText('Or enter an address')).toBeInTheDocument();
  },
};

export const EmptyPhone: Story = {
  tags: ['touch'],
  globals: PHONE_STORY_GLOBALS,
  parameters: {
    ...PHONE_STORY_VIEWPORT_PARAMS,
    docs: {
      description: {
        story:
          'Renders the empty text-file upload field on a touch screen at phone width (390 px) — prompts "Choose a text file" (no drag-and-drop wording) with readable size hint and address input stacked inside the frame.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(async () => {
      await expect(canvas.getByText('Choose a text file')).toBeInTheDocument();
    });
    await expect(canvas.getByText('Text files up to 5 MB')).toBeInTheDocument();
    await expect(canvas.getByPlaceholderText('Or enter an address')).toBeInTheDocument();
  },
};

export const ChosenTextFile: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Uploads a plain-text OpenAPI schema file and emits its inline data:// string with a trailing space — the chosen file card shows its name, size badge, replace prompt, and remove button.',
      },
    },
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const input = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;
    await expect(input).not.toBeNull();

    const file = new File([SAMPLE_OPENAPI], 'openapi.yaml', { type: 'text/yaml' });
    await userEvent.upload(input, file);

    await waitFor(async () => {
      await expect(canvas.getByText('openapi.yaml')).toBeInTheDocument();
    });
    await expect(args.onChange).toHaveBeenLastCalledWith(`data://${SAMPLE_OPENAPI} `);
  },
};

export const ChosenTextFilePhone: Story = {
  tags: ['touch'],
  globals: PHONE_STORY_GLOBALS,
  parameters: {
    ...PHONE_STORY_VIEWPORT_PARAMS,
    docs: {
      description: {
        story:
          'Uploads a plain-text OpenAPI schema file at phone width (390 px) and keeps the chosen file button and clear control inside the viewport.',
      },
    },
  },
  play: ChosenTextFile.play,
};

export const StoredPath: Story = {
  args: {
    value: 'https://api.example.com/schemas/orders-v3.yaml',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders an existing stored file path or address as a visible, editable text input with an Upload a file button beside it.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const input = canvas.getByDisplayValue(
      'https://api.example.com/schemas/orders-v3.yaml'
    ) as HTMLInputElement;
    await expect(input).toBeInTheDocument();
    await expect(canvas.getByText('Upload a file')).toBeInTheDocument();
  },
};

export const StoredPathPhone: Story = {
  tags: ['touch'],
  args: StoredPath.args,
  globals: PHONE_STORY_GLOBALS,
  parameters: {
    ...PHONE_STORY_VIEWPORT_PARAMS,
    docs: {
      description: {
        story:
          'Renders an existing stored file path or address at phone width (390 px), wrapping the Upload a file control cleanly when needed.',
      },
    },
  },
  play: StoredPath.play,
};

export const RefusedNonTextFile: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Drops a binary PNG image into the text-file upload field — the field refuses it with an inline danger message and does not call onChange.',
      },
    },
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const input = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;
    await expect(input).not.toBeNull();

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
    const file = new File([pngBytes], 'diagram.png', { type: 'image/png' });
    await userEvent.upload(input, file);

    await waitFor(async () => {
      await expect(
        canvas.getByText('"diagram.png" is not a text file. Choose a plain text file.')
      ).toBeInTheDocument();
    });
    await expect(args.onChange).not.toHaveBeenCalled();
  },
};

export const RefusedNonTextFilePhone: Story = {
  tags: ['touch'],
  globals: PHONE_STORY_GLOBALS,
  parameters: {
    ...PHONE_STORY_VIEWPORT_PARAMS,
    docs: {
      description: {
        story:
          'Refuses a binary PNG upload at phone width (390 px) with the inline danger message wrapping cleanly inside the screen.',
      },
    },
  },
  play: RefusedNonTextFile.play,
};

export const SensitivePrivateKey: Story = {
  args: {
    sensitive: true,
    value: SAMPLE_PRIVATE_KEY,
    'aria-label': 'Private key file',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders a sensitive private key file masked like a password with Replace file and remove controls — key bytes never enter the DOM and no reveal toggle is offered.',
      },
    },
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const passwordInput = canvasElement.querySelector('input[type="password"]') as HTMLInputElement;
    await expect(passwordInput).not.toBeNull();
    await expect(passwordInput.readOnly).toBe(true);
    await expect(canvasElement.innerHTML).not.toContain('BEGIN PRIVATE KEY');
    await expect(canvasElement.innerHTML).not.toContain('exampleKeyBody');
    await expect(canvasElement.querySelector('.reqore-input-password-toggle')).toBeNull();
    await expect(canvas.getByText('Upload a different file')).toBeInTheDocument();
  },
};

export const SensitivePrivateKeyPhone: Story = {
  tags: ['touch'],
  args: SensitivePrivateKey.args,
  globals: PHONE_STORY_GLOBALS,
  parameters: {
    ...PHONE_STORY_VIEWPORT_PARAMS,
    docs: {
      description: {
        story:
          'Renders a sensitive private key file at phone width (390 px), keeping the masked box, Replace file button, and remove button within the screen.',
      },
    },
  },
  play: SensitivePrivateKey.play,
};
