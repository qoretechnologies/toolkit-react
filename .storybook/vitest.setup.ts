import { setProjectAnnotations } from '@storybook/react-vite';
import { createElement } from 'react';
import { afterEach, beforeAll, beforeEach, expect, TestRunner } from 'vitest';
import { server } from 'vitest/browser';
import { guardRealNetwork } from '../src/stories/realNetworkGuard';
import { TOUCH_STORY_PROJECT } from '../src/stories/touchScreen';
import { guardUnhandledRejections } from '../src/stories/unhandledRejectionGuard';
import * as previewAnnotations from './preview';
// storybook-addon-mock drives `parameters.mockData` through `faker`, which
// patches window.fetch/XHR. Its own `withRoundTrip` decorator only (re)configures
// faker on the FIRST story or on Storybook's `STORY_CHANGED` channel event —
// neither of which happens per-story in the Vitest browser (no manager firing
// STORY_CHANGED). So only the first mockData story is mocked and the rest hit the
// real network and 401/time out. Re-map faker on EVERY story here instead, from
// the same data the addon would use — `mockAddonConfigs.globalMockData` followed
// by the story's `mockData` — so a previous story's mock can't leak into the next.
// @ts-expect-error — deep import; the addon ships no types for this entry.
import faker from 'storybook-addon-mock/dist/esm/utils/faker';

// Registers the React renderer plus the project's global decorators/parameters
// from .storybook/preview for the Storybook Vitest project.
const annotations = setProjectAnnotations([
  previewAnnotations,
  {
    decorators: [
      (Story: any, context: any) => {
        const globalMockData = context?.parameters?.mockAddonConfigs?.globalMockData;
        const mockData = context?.parameters?.mockData;
        // Same order as the addon: a story entry for the same request replaces
        // the global one.
        faker.makeInitialRequestMap([
          ...(Array.isArray(globalMockData) ? globalMockData : []),
          ...(Array.isArray(mockData) ? mockData : []),
        ]);
        return Story();
      },
      // The vitest tester mounts stories into an auto-height <div> under <body>,
      // unlike the dev preview where .storybook/preview-body.html gives the
      // html/body/#storybook-root chain `height: 100%`. Without a definite
      // height, height-filling stories cannot resolve their 100% heights. A
      // 100vh frame resolves regardless of parent.
      (Story: any) => createElement('div', { style: { height: '100vh' } }, createElement(Story)),
    ],
  },
]);

beforeAll(annotations.beforeAll);

// No story reaches a real server: what no mock answers is blocked, and the story fails naming it (see
// realNetworkGuard). Installed after `faker` above, whose fall-through for unmocked requests it wraps.
const network = guardRealNetwork(window as never);
afterEach(() => {
  const blocked = network.take();
  if (blocked.length) {
    throw new Error(
      `The story requested what no mock answers (mock it: src/stories/storyNetwork.ts):\n${blocked.join('\n')}`
    );
  }
});

// A story fails on a promise rejection it leaves unhandled, except the empty ones React Query's cancellations
// raise (see unhandledRejectionGuard). Vitest would fail the run on them itself, but not once the page has an
// `unhandledrejection` listener of its own, as it does here. A rejection is told in a task of its own, after the
// microtasks that left it unhandled, so the check waits for one.
const rejections = guardUnhandledRejections(window, () => {
  const story = TestRunner.getCurrentTest();
  return story && `${story.file.name.split('/').pop()} > ${story.name}`;
});
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  rejections.check();
});

// Font parity with .storybook/preview-body.html.
const style = document.createElement('style');
// No text caret in a capture: it blinks, so a story ending with the cursor in a field was captured with it on
// or off at random, and qlip flagged the same frame as changed (Template › Template Value, qorus#646).
style.textContent = `
  html,
  body {
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
  }
  *,
  *::before,
  *::after {
    caret-color: transparent !important;
  }
`;
document.head.appendChild(style);

/* Each story's browser is the one its project promises (vitest.config.ts): a desktop with a mouse, or, for
   the stories tagged `touch`, a phone. The phone's stories run first, so every desktop story checks, after
   them, that it still has its mouse: a touch screen that left a desktop page without one (qorus#646) fails
   the next story here. */
beforeEach(() => {
  // a project's browser runs as a project of its own, named after both: "storybook-touch (chromium)"
  const project = server.config.name ?? '';
  const phone = project === TOUCH_STORY_PROJECT || project.startsWith(`${TOUCH_STORY_PROJECT} (`);
  const promised = phone ? '(hover: none) and (pointer: coarse)' : '(hover: hover) and (pointer: fine)';

  expect(matchMedia(promised).matches, `the "${project}" project's browser matches ${promised}`).toBe(true);
});
