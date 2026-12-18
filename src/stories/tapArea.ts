// Copyright 2026 Qore Technologies, s.r.o.
import { REQORE_TAP_AREA } from '@qoretechnologies/reqore/dist/styles';
import { expect } from 'storybook/test';

/*
 * A small action's tap area, checked in a story's play on a touch screen (`withTouchScreen`). Not in touchScreen.ts:
 * the story setup imports that before Reqore is loaded, and Reqore's styles imported first meet an import cycle that
 * leaves one of its components undefined.
 */

/** An element as a failed check names it: its tag and classes, and its parent's. */
const describeElement = (element: Element | null): string =>
  element ?
    [element, element.parentElement]
      .filter((each): each is Element => !!each)
      .map((each) => `${each.tagName.toLowerCase()}.${[...each.classList].join('.')}`)
      .join(' in ')
  : 'nothing';

/** What scrolls `element` up and down: its nearest box that scrolls (not one that only clips), else the page. */
const scrollerOf = (element: Element): Element => {
  for (let each = element.parentElement; each; each = each.parentElement) {
    if (
      /^(auto|scroll)$/.test(getComputedStyle(each).overflowY) &&
      each.scrollHeight > each.clientHeight
    ) {
      return each;
    }
  }
  return document.scrollingElement ?? document.documentElement;
};

/** The sides of a small action a finger may land on. */
type TBeside = 'left of' | 'right of' | 'above' | 'below';
const ALL_SIDES: TBeside[] = ['left of', 'right of', 'above', 'below'];

/**
 * A finger that lands just beside a small action still reaches it: a point past its edges, inside the 44px its tap
 * area gives it (Reqore's `tapArea`, on a touch screen only), lands on it, or on `pressedBy`, what does the same where
 * it is pressed. On the `sides` that face no other action: where two actions' areas meet, the gap between them is
 * shared.
 */
export const expectReachedBeside = (
  element: HTMLElement,
  what: string,
  sides: TBeside[] = ALL_SIDES,
  pressedBy: Element = element
) => {
  // a point off the screen lands on nothing: what scrolls the form is scrolled to it, and back after. Only that:
  // `scrollIntoView` also scrolls a clipped box it is in (a panel's header), which stays scrolled.
  const scroller = scrollerOf(element);
  const scrolled = scroller.scrollTop;
  const drawn = element.getBoundingClientRect();
  scroller.scrollTop += drawn.top - (window.innerHeight - drawn.height) / 2;
  try {
    const box = element.getBoundingClientRect();
    const x = (box.left + box.right) / 2;
    const y = (box.top + box.bottom) / 2;
    // past the drawn edge by up to 6px, and never past the 44px area
    const beside = (half: number) =>
      half + Math.max(1, Math.min(6, REQORE_TAP_AREA / 2 - half - 1));
    const points: Record<TBeside, [number, number]> = {
      'left of': [x - beside(box.width / 2), y],
      'right of': [x + beside(box.width / 2), y],
      above: [x, y - beside(box.height / 2)],
      below: [x, y + beside(box.height / 2)],
    };
    for (const side of sides) {
      const hit = document.elementFromPoint(...points[side]);
      const landsOn = hit && pressedBy.contains(hit) ? 'it' : describeElement(hit);
      expect(landsOn, `a tap just ${side} ${what}`).toBe('it');
    }
  } finally {
    scroller.scrollTop = scrolled;
  }
};
