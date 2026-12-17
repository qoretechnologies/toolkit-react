import { ReqoreButton, ReqoreTag, ReqoreUIProvider } from '@qoretechnologies/reqore';
import { StoryObj } from '@storybook/react-vite';
import { expect, fn, mocked, userEvent, waitFor, within } from 'storybook/test';
import { sleep } from '../../stories/Tests/utils';
import { StoryMeta } from '../../types';
import { Composer } from './Composer';

const meta = {
  component: Composer,
  title: 'Components/Composer',
  args: {
    onSend: fn(),
  },
} as StoryMeta<typeof Composer>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The default: the rich, Qonsole-style editor (`ReqoreRichTextEditor`). It renders
 * a Slate contenteditable (not a `<textarea>`), an attach button, and Send.
 */
export const Rich: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the default rich editor — a Slate contenteditable (not a textarea) with an attach button and Send, seeded with a multi-line draft.',
      },
    },
  },
  args: {
    placeholder: 'Write a message…',
    defaultText: 'A rich, multi-line draft.\nSecond paragraph survives as a newline.',
  },
  async play({ canvasElement }) {
    await expect(canvasElement.querySelector('[contenteditable="true"]')).not.toBeNull();
    await expect(canvasElement.querySelector('textarea')).toBeNull();
    await expect(within(canvasElement).getByText('Send')).toBeInTheDocument();
  },
};

/**
 * The `plain` variant — a `ReqoreTextarea`, used where a simple text field is
 * enough (and for deterministic tests). Send is always pressable; with text,
 * `onSend` with the plain body and the staged files.
 */
export const Plain: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the plain textarea variant: after typing, clicking Send calls onSend with the plain body and the staged files.',
      },
    },
  },
  args: { editor: 'plain' },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const textarea = canvasElement.querySelector('textarea');
    await expect(textarea).not.toBeNull();

    await userEvent.type(textarea!, 'hello there');
    await userEvent.click(canvas.getByText('Send'));
    await waitFor(() =>
      expect(args.onSend).toHaveBeenCalledWith(
        'hello there',
        expect.objectContaining({ files: [] })
      )
    );
  },
};

/**
 * A send that went out clears the composer; one that did not (`onSend` answers `false`
 * or rejects) keeps its text and its staged files for another try.
 */
export const FailedSendKeepsTheDraft: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and a draft with a staged
    // file is already pictured by `TicketReplyBox › WithScreenshotAndReferences`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the plain composer with a drafted message and a staged log file. Sending it clears the composer; the next message fails to send twice, answered false and then rejected, and its text and its file stay in place for another try.',
      },
    },
  },
  args: {
    editor: 'plain',
    defaultText: 'Here is the log from the nightly run.',
    defaultFiles: [new File(['started 02:00'], 'nightly-run.log', { type: 'text/plain' })],
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const textarea = canvasElement.querySelector('textarea')!;

    await userEvent.click(canvas.getByText('Send'));
    await waitFor(() => expect(textarea).toHaveValue(''));
    await expect(canvas.queryByText('nightly-run.log')).not.toBeInTheDocument();

    mocked(args.onSend).mockResolvedValueOnce(false);
    await userEvent.type(textarea, 'And the trace from the retry.');
    await userEvent.upload(
      canvasElement.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['retried 02:05'], 'retry-trace.log', { type: 'text/plain' })
    );
    await userEvent.click(canvas.getByText('Send'));
    await waitFor(() =>
      expect(args.onSend).toHaveBeenLastCalledWith('And the trace from the retry.', {
        files: [expect.objectContaining({ name: 'retry-trace.log' })],
        action: undefined,
      })
    );
    // A composer that cleared on the failure would have done so by now.
    await sleep(200);
    await expect(textarea).toHaveValue('And the trace from the retry.');
    await expect(canvas.getByText('retry-trace.log')).toBeInTheDocument();

    mocked(args.onSend).mockRejectedValueOnce(new Error('The connection dropped'));
    const sends = mocked(args.onSend).mock.calls.length;
    await userEvent.click(canvas.getByText('Send'));
    await waitFor(() => expect(args.onSend).toHaveBeenCalledTimes(sends + 1));
    await sleep(200);
    await expect(textarea).toHaveValue('And the trace from the retry.');
    await expect(canvas.getByText('retry-trace.log')).toBeInTheDocument();
  },
};

/**
 * The staged files are drawn by `AttachmentChips`, as every staged file is: a renamed file
 * is a copy under its new name, and that copy is what Send hands over.
 */
export const StagedFileRenamedAndRemoved: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the plain composer with two staged log files. The first is renamed from its chip\'s pencil and the second removed from its chip\'s ✕; Send hands over the one file under its new name.',
      },
    },
    // Interaction-only: the composer draws its staged files with AttachmentChips, whose `WithImages` pictures a
    // file's chip, and `TicketReplyBox › WithScreenshotAndReferences` pictures one staged in a composer.
    qlip: { skip: true },
  },
  args: {
    editor: 'plain',
    defaultText: 'Two logs from the nightly run.',
    defaultFiles: [
      new File(['started 02:00'], 'run.log', { type: 'text/plain' }),
      new File(['retried 02:05'], 'retry.log', { type: 'text/plain' }),
    ],
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const chips = () =>
      Array.from(canvasElement.querySelectorAll<HTMLElement>('.composer-attachments .attachment-file-chip'));

    await waitFor(() => expect(chips()).toHaveLength(2));
    await userEvent.click(within(chips()[0]).getByRole('button', { name: 'Rename “run.log”' }));
    const input = canvasElement.querySelector<HTMLInputElement>('.composer-attachments input')!;
    await userEvent.clear(input);
    await userEvent.type(input, 'nightly-run.log{Enter}');
    await waitFor(() => expect(canvas.getByText('nightly-run.log')).toBeInTheDocument());

    await userEvent.click(within(chips()[1]).getByRole('button', { name: 'Remove “retry.log”' }));
    await waitFor(() => expect(chips()).toHaveLength(1));
    await expect(canvas.queryByText('retry.log')).not.toBeInTheDocument();

    await userEvent.click(canvas.getByText('Send'));
    await waitFor(() =>
      expect(args.onSend).toHaveBeenLastCalledWith('Two logs from the nightly run.', {
        files: [expect.objectContaining({ name: 'nightly-run.log', type: 'text/plain' })],
        action: undefined,
      })
    );
  },
};

/**
 * Multiple `sendActions` split the send button — a primary button plus a caret
 * dropdown. The primary is the first action; its `id` is echoed back to `onSend`.
 */
export const SplitSend: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the composer with multiple sendActions, splitting Send into a primary Send button plus a caret dropdown (Save draft). Both are disabled while the field is empty; once something is written, sending echoes the chosen action's id back to onSend.",
      },
    },
  },
  args: {
    editor: 'plain',
    sendActions: [
      { id: 'send', label: 'Send', icon: 'SendPlane2Line' },
      { id: 'draft', label: 'Save draft', icon: 'FileLine' },
    ],
    sendMenuClassName: 'composer-send-more',
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const send = canvas.getByText('Send').closest('button')!;
    // nothing written: neither Send nor its caret can be pressed
    await expect(send).toBeDisabled();
    const caret = canvasElement.querySelector<HTMLElement>('.composer-send-more')!;
    await expect(caret.closest('button') ?? caret.querySelector('button')).toBeDisabled();
    const textarea = canvasElement.querySelector('textarea');
    await userEvent.type(textarea!, 'ship it');
    await waitFor(() => expect(send).not.toBeDisabled());
    await userEvent.click(send);
    await waitFor(() =>
      expect(args.onSend).toHaveBeenCalledWith(
        'ship it',
        expect.objectContaining({ action: 'send' })
      )
    );
  },
};

/**
 * A map of the composer's injection slots. The same Composer becomes the Qonsole
 * input or the helpdesk reply box by filling these — so here every slot renders a
 * tag naming itself, to show exactly where each one lands:
 *
 * - `attachMenuItems` — turns the `+` into a dropdown (open it for the entry)
 * - `toolbarStart` — after `+` on the left
 * - `footerActions` — after `toolbarStart`
 * - `rightActions` — just left of Send
 * - `aboveInput` — on top of the editor, inside the bar (an assistant's reference chips)
 * - `belowInput` — under the whole bar
 */
const slotTag = (name: string) => <ReqoreTag label={name} size='small' intent='info' />;

export const WithSlots: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders every composer injection slot — attachMenuItems, toolbarStart, footerActions, rightActions, aboveInput, and belowInput — each filled with a self-naming tag, so the story reads as a legible map of where each slot lands. Nothing is written, so Send is disabled.',
      },
    },
  },
  args: {
    editor: 'plain',
    attachMenuItems: () => [
      { label: 'attachMenuItems entry', icon: 'CameraAiLine', onClick: fn() },
    ],
    toolbarStart: slotTag('toolbarStart'),
    footerActions: slotTag('footerActions'),
    rightActions: slotTag('rightActions'),
    aboveInput: slotTag('aboveInput'),
    belowInput: slotTag('belowInput'),
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    // every slot renders its own marker, so the story is a legible slot map
    for (const slot of [
      'toolbarStart',
      'footerActions',
      'rightActions',
      'aboveInput',
      'belowInput',
    ]) {
      await expect(canvas.getByText(slot)).toBeInTheDocument();
    }
    // nothing written: Send cannot be pressed
    await expect(canvas.getByText('Send').closest('button')).toBeDisabled();
  },
};

/**
 * Proof that the composer is configurable enough to *be* the qorus-ide Qonsole
 * input — no fork. Wrapped in qorus-ide's Reqore theme (`main #121212`,
 * `custom1 #762f7e`) and given the same effect + controls the real QonsoleInput
 * uses: the `custom1:darken` gradient bar, an icon-only `custom1` send, and the
 * `+` / `/` / compass controls in the slots. Compare against
 * :6006 story `qonsole-ui-components--business-impact`.
 */
export const QonsoleReplica: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the composer configured to replicate qorus-ide's QonsoleInput — a dark custom1 theme, gradient bar, icon-only send, and the slash-commands and design-session compass controls in its slots.",
      },
    },
  },
  decorators: [
    (Story) => (
      <ReqoreUIProvider theme={{ main: '#121212', intents: { custom1: '#762f7e' } }}>
        <div style={{ padding: 20, background: '#121212' }}>
          <Story />
        </div>
      </ReqoreUIProvider>
    ),
  ],
  args: {
    placeholder: "Tell Qorus what you're trying to do…",
    // the exact QonsoleInput bar effect (a custom1 gradient border + fill)
    effect: { gradient: { direction: 'to bottom right', colors: 'custom1:darken:1:0.9' } },
    // icon-only, custom1-themed, minimal — the Qonsole send
    sendActions: [{ id: 'send', icon: 'SendPlane2Line', customTheme: { main: 'custom1' }, minimal: true }],
    // `+` becomes a dropdown once it has extra items (screenshot / capture), like Qonsole
    attachMenuItems: () => [
      { label: 'Take screenshot', icon: 'CameraAiLine', onClick: fn() },
      { label: 'Capture area', icon: 'CropLine', onClick: fn() },
    ],
    // the `/` slash-commands control (a stand-in for the Qonsole completions dropdown)
    toolbarStart: (
      <ReqoreButton
        icon='SlashCommands2'
        minimal
        flat
        size='small'
        customTheme={{ main: 'custom1' }}
        tooltip='Slash commands'
      />
    ),
    // the design-session compass, left of send — exactly where QonsoleInput puts it
    rightActions: (
      <ReqoreButton
        icon='Compass3Line'
        minimal
        flat
        size='small'
        customTheme={{ main: 'custom1' }}
        tooltip='Start a design session'
      />
    ),
  },
  async play({ canvasElement }) {
    // rich editor + the icon-only send (no "Send" label) render
    await expect(canvasElement.querySelector('[contenteditable="true"]')).not.toBeNull();
    await expect(within(canvasElement).queryByText('Send')).not.toBeInTheDocument();
  },
};

/** `disabled` replaces the whole composer with a muted notice. */
export const Disabled: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Renders the disabled state, where the whole composer is replaced by a muted notice showing the disabledReason.',
      },
    },
  },
  args: { disabled: true, disabledReason: 'This channel is read-only.' },
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByText('This channel is read-only.')).toBeInTheDocument();
    await expect(canvasElement.querySelector('textarea')).toBeNull();
  },
};

/**
 * Send is never disabled (BRAND_DESIGN "The Submit says what is left before it is pressed"): pressed
 * with nothing written, it sends nothing, turns the composer's edge amber, says why under it and puts
 * the caret in it. The line goes as soon as something is written.
 */
export const NothingWrittenSaysWhy: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Renders the plain composer after Enter was pressed with nothing written: nothing was sent, the composer's edge is amber, 'Write a message first' sits under it and the caret is in the field. Send is disabled while there is nothing to send.",
      },
    },
  },
  args: { editor: 'plain' },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const send = canvas.getByText('Send').closest('button')!;
    const textarea = canvasElement.querySelector('textarea')!;

    // nothing to send: Send cannot be pressed
    await expect(send).toBeDisabled();
    await userEvent.click(textarea);
    await userEvent.keyboard('{Enter}');

    const line = await canvas.findByRole('alert');
    await expect(line).toHaveTextContent('Write a message first');
    await expect(line.hasAttribute('data-field-problem')).toBe(true);
    await expect(args.onSend).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(textarea));
  },
};

