// Copyright 2026 Qore Technologies, s.r.o.
import { afterEach, describe, expect, it } from 'vitest';
import { guardUnhandledRejections } from '../src/stories/unhandledRejectionGuard';

/**
 * A story fails on a promise rejection it leaves unhandled (qorus#1544).
 *
 * The story setup's listener, there to swallow the empty rejections React Query's cancellations raise, also
 * stopped Vitest from failing on any other one: with a listener on the page, it only logs them. A story whose
 * component leaked a rejection passed.
 */

const STORY = 'Composer.stories.tsx > Failed Send Keeps The Draft';

let release: (() => void) | undefined;

afterEach(() => {
  release?.();
  release = undefined;
});

const guarded = (currentStory: () => string | undefined = () => STORY) => {
  const guard = guardUnhandledRejections(window, currentStory);
  release = guard.release;
  return guard;
};

/** What the browser fires for a promise rejected with `reason` and no handler. */
const leave = (reason: unknown) => {
  const event = Object.assign(new Event('unhandledrejection', { cancelable: true }), { reason });
  window.dispatchEvent(event);
  return event;
};

describe('a promise rejection a story leaves unhandled', () => {
  it('fails the story when it says something, named by the story, and only once', () => {
    const guard = guarded();
    const event = leave(new Error('The connection dropped'));

    expect(event.defaultPrevented).toBe(false);
    expect(() => guard.check()).toThrow(
      /1 promise rejection\(s\) unhandled:\n\[Composer\.stories\.tsx > Failed Send Keeps The Draft\] Error: The connection dropped/
    );
    expect(() => guard.check()).not.toThrow();
  });

  it('fails the story on a value that is no error, and names one left between stories', () => {
    const guard = guarded(() => undefined);
    leave('Request failed');

    expect(() => guard.check()).toThrow(
      '1 promise rejection(s) unhandled:\n[between stories] Request failed'
    );
  });

  it("lets the empty ones pass: React Query's cancellation of an unmounted story's request", () => {
    const guard = guarded();
    const events = [leave({ revert: true, silent: true }), leave({}), leave(undefined), leave(null)];

    expect(events.map((event) => event.defaultPrevented)).toEqual([true, true, true, true]);
    expect(() => guard.check()).not.toThrow();
  });

  it('keeps nothing once released', () => {
    const guard = guarded();
    guard.release();
    leave(new Error('The connection dropped'));

    expect(() => guard.check()).not.toThrow();
  });
});
