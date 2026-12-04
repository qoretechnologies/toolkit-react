// Copyright 2026 Qore Technologies, s.r.o.
/**
 * A story fails on a promise rejection it leaves unhandled (qorus#1544).
 *
 * Vitest's browser runner fails the run on one only while the page has no `unhandledrejection` listener of its
 * own; once it has one, it logs the rejection and nothing fails. The story setup needs a listener: React Query
 * cancels a request still in flight when a story unmounts, and that surfaces as an empty rejection (no message,
 * no stack) which is no failure. So this guard swallows the empty ones and keeps every other one, named by the
 * story it happened in, and the setup fails that story with them.
 */

/** A rejection with no message and no stack: React Query's cancellation of an unmounted story's request. */
const isEmpty = (reason: unknown): boolean => {
  if (reason == null) {
    return true;
  }
  const { message, stack } = reason as { message?: unknown; stack?: unknown };
  return typeof reason === 'object' && !message && !stack;
};

/** What a rejection says: its stack, its message, or the value itself. */
const described = (reason: unknown): string => {
  const { message, stack } = Object(reason) as { message?: unknown; stack?: unknown };
  if (typeof stack === 'string' && stack) {
    return stack;
  }
  if (typeof message === 'string' && message) {
    return message;
  }
  return String(reason);
};

/** Swallows the empty rejections of `win` and keeps every other one, with the story `currentStory` names. */
export const guardUnhandledRejections = (
  win: Pick<Window, 'addEventListener' | 'removeEventListener'>,
  currentStory: () => string | undefined
) => {
  const left: string[] = [];
  const listener = (event: PromiseRejectionEvent) => {
    if (isEmpty(event.reason)) {
      event.preventDefault();
      return;
    }
    left.push(`[${currentStory() ?? 'between stories'}] ${described(event.reason)}`);
  };
  win.addEventListener('unhandledrejection', listener);

  return {
    /** Fails with the rejections left unhandled since the last check, if there were any, and forgets them. */
    check: () => {
      const rejections = left.splice(0);
      if (rejections.length) {
        throw new Error(
          `The story left ${rejections.length} promise rejection(s) unhandled:\n${rejections.join('\n')}`
        );
      }
    },
    /** Takes the listener off (for a test of the guard itself). */
    release: () => win.removeEventListener('unhandledrejection', listener),
  };
};
