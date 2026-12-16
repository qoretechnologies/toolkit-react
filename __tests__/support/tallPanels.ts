// Copyright 2026 Qore Technologies, s.r.o.
import { afterEach, beforeEach } from 'vitest';

/** As many pixels as a long form spans: far more than one and a half of any scroll area. */
const TALL_PANEL_PX = 100_000;

/**
 * Every Reqore panel measures as a long form does; every other box keeps jsdom's 0.
 *
 * Reqore pins a panel's sticky header only while the panel is clearly taller than its scroll area
 * (`STICKY_HEADER_TALL_SCREENS`, reqore#715), and jsdom lays nothing out, so every panel measures 0px and no
 * header would pin. A form long enough to scroll is the case a pinned header is for, so a test of what pins
 * gives the panels that height. The headers, toolbars and rows inside them keep their 0, as the offsets they
 * add up assume.
 *
 * It replaces the method by assignment rather than `vi.spyOn`, so a test can still spy on the method over
 * it, and restoring that spy leaves the tall panels in place for the rest of the test.
 */
export const measurePanelsAsALongForm = () => {
  const ownBefore = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'getBoundingClientRect');
  const measure = HTMLElement.prototype.getBoundingClientRect;

  beforeEach(() => {
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      const rect = measure.call(this);
      if (!this.classList.contains('reqore-panel')) {
        return rect;
      }
      const { x, y, width, top, left } = rect;
      return {
        x,
        y,
        width,
        top,
        left,
        right: left + width,
        bottom: top + TALL_PANEL_PX,
        height: TALL_PANEL_PX,
        toJSON: () => ({}),
      } as DOMRect;
    };
  });

  afterEach(() => {
    if (ownBefore) {
      HTMLElement.prototype.getBoundingClientRect = measure;
    } else {
      // the method is Element's; the stand-in only shadowed it
      delete (HTMLElement.prototype as Partial<HTMLElement>).getBoundingClientRect;
    }
  });
};
