// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composer, IComposerProps } from '../src/components/composer/Composer';
import { ITicketReplyBoxProps, TicketReplyBox } from '../src/components/supportTicket/TicketReplyBox';

/**
 * A send that did not go out keeps what was typed and the files picked (qorus#1517).
 *
 * The composer cleared whenever `onSend` resolved, and the apps resolve after catching a failure, so a reply
 * the server refused was erased together with its attachments. `onSend` now answers `false`, or rejects, when
 * the message did not go out, and only a send that went out clears the composer. A rejection stops in the
 * composer: the Enter key sends with `void handleSend()`, so one that escaped was unhandled.
 */

const DRAFT = 'Here is the log from the nightly run.';
const LOG = 'nightly-run.log';
const logFile = () => new File(['started 02:00'], LOG, { type: 'text/plain' });
const dropped = () => new Error('The connection dropped');

let unhandled: unknown[] = [];
const recordUnhandled = (reason: unknown) => unhandled.push(reason);

beforeEach(() => {
  unhandled = [];
  process.on('unhandledRejection', recordUnhandled);
});

afterEach(() => {
  process.off('unhandledRejection', recordUnhandled);
});

const renderComposer = (onSend: IComposerProps['onSend']) =>
  render(
    <ReqoreUIProvider>
      <Composer editor='plain' defaultText={DRAFT} defaultFiles={[logFile()]} onSend={onSend} />
    </ReqoreUIProvider>
  );

const renderReplyBox = (props: Pick<ITicketReplyBoxProps, 'onSend' | 'fileToAttachment'>) =>
  render(
    <ReqoreUIProvider>
      <TicketReplyBox editor='plain' defaultText={DRAFT} defaultFiles={[logFile()]} {...props} />
    </ReqoreUIProvider>
  );

const textarea = () => document.querySelector('textarea') as HTMLTextAreaElement;

/** Past the send's own promise and the composer's answer to it, to where an unhandled rejection is told. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const expectTheDraftKept = () => {
  expect(textarea().value).toBe(DRAFT);
  expect(screen.getByText(LOG)).toBeTruthy();
  expect(unhandled).toEqual([]);
};

const expectTheComposerCleared = () => {
  expect(textarea().value).toBe('');
  expect(screen.queryByText(LOG)).toBeNull();
};

describe('a send that did not go out keeps the text and the files', () => {
  it.each<[string, IComposerProps['onSend']]>([
    ['answers false', () => false],
    ['resolves false', async () => false],
    ['rejects', () => Promise.reject(dropped())],
    [
      'throws',
      () => {
        throw dropped();
      },
    ],
  ])('when onSend %s', async (_, answer) => {
    const onSend = vi.fn(answer);
    renderComposer(onSend);

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    await settle();

    expect(onSend).toHaveBeenCalledWith(DRAFT, { files: [expect.objectContaining({ name: LOG })], action: undefined });
    expectTheDraftKept();
  });

  it('when it was sent with Enter', async () => {
    const onSend = vi.fn(() => Promise.reject(dropped()));
    renderComposer(onSend);

    fireEvent.keyDown(textarea(), { key: 'Enter' });
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    await settle();

    expectTheDraftKept();
  });
});

describe('a send that went out clears the composer', () => {
  it.each<[string, IComposerProps['onSend']]>([
    ['answers nothing', () => undefined],
    ['resolves', async () => undefined],
    ['resolves true', async () => true],
  ])('when onSend %s', async (_, answer) => {
    const onSend = vi.fn(answer);
    renderComposer(onSend);

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(expectTheComposerCleared);
  });
});

describe('the ticket reply box answers for the app', () => {
  it.each<[string, ITicketReplyBoxProps['onSend']]>([
    ['answers false', async () => false],
    ['rejects', () => Promise.reject(dropped())],
  ])('keeps the reply when the app %s', async (_, answer) => {
    const onSend = vi.fn(answer);
    renderReplyBox({ onSend });

    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    await settle();

    expect(onSend).toHaveBeenCalledWith(DRAFT, {
      internal: false,
      attachments: [{ filename: LOG, content_type: 'text/plain', content: btoa('started 02:00') }],
    });
    expectTheDraftKept();
  });

  it('clears the reply once the app has sent it', async () => {
    const onSend = vi.fn(async () => undefined);
    renderReplyBox({ onSend });

    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    await waitFor(expectTheComposerCleared);
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('keeps the reply, and sends nothing, when a file cannot be read', async () => {
    const onSend = vi.fn(async () => undefined);
    const fileToAttachment = vi.fn(() => Promise.reject(new Error(`Could not read ${LOG}`)));
    renderReplyBox({ onSend, fileToAttachment });

    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(fileToAttachment).toHaveBeenCalledTimes(1));
    await settle();

    expect(onSend).not.toHaveBeenCalled();
    expectTheDraftKept();
  });
});
