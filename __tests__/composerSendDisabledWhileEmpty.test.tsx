// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Composer, IComposerProps } from '../src/components/composer/Composer';
import { TicketReplyBox } from '../src/components/supportTicket/TicketReplyBox';

/**
 * A message box's Send is disabled while there is nothing to send.
 *
 * An empty message is not a message, so its Send is not offered; a form's Submit is different and says what is
 * left. Enter in the empty field still says why nothing went out ("Write a message first"), and a staged file is
 * something to send on its own. The ticket reply box is the composer, so it keeps the rule with it.
 */

const renderComposer = (props: Partial<IComposerProps> = {}) =>
  render(
    <ReqoreUIProvider>
      <Composer editor='plain' onSend={vi.fn()} {...props} />
    </ReqoreUIProvider>
  );

const send = () => document.querySelector<HTMLButtonElement>('.composer-send')!;
const textarea = () => document.querySelector('textarea') as HTMLTextAreaElement;

describe('a message box with nothing written', () => {
  it('offers no Send until something is written', async () => {
    renderComposer();

    expect(send().disabled).toBe(true);
    fireEvent.change(textarea(), { target: { value: '   ' } });
    expect(send().disabled).toBe(true);
    fireEvent.change(textarea(), { target: { value: 'The run failed at 02:00' } });
    await waitFor(() => expect(send().disabled).toBe(false));
  });

  it('says why on Enter, and sends nothing', async () => {
    const onSend = vi.fn();
    renderComposer({ onSend });

    fireEvent.keyDown(textarea(), { key: 'Enter' });

    await waitFor(() => expect(screen.getByText('Write a message first')).toBeTruthy());
    expect(onSend).not.toHaveBeenCalled();
  });

  it('sends a staged file on its own', () => {
    renderComposer({ defaultFiles: [new File(['x'], 'run.log', { type: 'text/plain' })] });

    expect(send().disabled).toBe(false);
  });

  it('keeps the split send’s other actions closed too', () => {
    renderComposer({
      sendActions: [
        { id: 'send', label: 'Send' },
        { id: 'draft', label: 'Save draft' },
      ],
      sendMenuClassName: 'composer-send-more',
    });

    const caret = document.querySelector('.composer-send-more');
    const caretButton = (caret?.closest('button') ?? caret?.querySelector('button')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    expect(caretButton.disabled).toBe(true);
  });

  it('is not offered by a ticket reply box either', () => {
    render(
      <ReqoreUIProvider>
        <TicketReplyBox editor='plain' onSend={vi.fn()} />
      </ReqoreUIProvider>
    );

    expect(send().disabled).toBe(true);
  });

  it('is offered where a host lets an empty message go (`allowEmptySend`)', () => {
    renderComposer({ allowEmptySend: true });

    expect(send().disabled).toBe(false);
  });
});
