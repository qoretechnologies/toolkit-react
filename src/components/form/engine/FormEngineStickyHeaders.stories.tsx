// Copyright 2026 Qore Technologies, s.r.o.
/**
 * The status-box headers, on a form long enough to scroll.
 *
 * `Needs attention`, `Set` and `Optional` are the only thing that says which
 * bucket a row is in. On a form that fits, that is a label at the top of a
 * short list. On a form that does not, it leaves the screen after the first
 * few rows and every row under it reads as an undifferentiated list — which is
 * what these stories measure: the header's `getBoundingClientRect().top` while
 * the scroller is scrolled past it, not a class name that claims it is sticky.
 */
import { IQorusFormSchema } from '@qoretechnologies/ts-toolkit';
import { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, waitFor } from 'storybook/test';
import { FormEngine, IFormEngineProps, IOptions } from './FormEngine';
import { PINNED_OVERLAP_PX } from './compactRowStyles';

/** The scroller the form is pinned against — one element, padded like a real host. */
const SCROLLER = 'sticky-story-scroller';

/**
 * A schema long enough that a box header leaves the screen.
 *
 * Every bucket is populated: `required` with no value buckets to
 * `Needs attention`, a field with a value to `Set`, and the rest to `Optional`.
 * Enough rows per bucket that scrolling lands INSIDE a box rather than between
 * two of them — a header pinned at the boundary proves nothing.
 */
/**
 * Rows in the Set box, and in the Optional box unless a story asks for more. Enough that each box is
 * well over 1.5 times the scroller's 70vh: Reqore pins a box's header only while its box is that tall, clearly
 * taller than the screen (reqore#715), and these stories are about boxes long enough to read
 * with their header pinned. 12 rows (~430px) pinned only on a Reqore that pinned every header; at a 1080px screen a box needs about
 * 1,090px (1.5 x a 756px scroller less its padding).
 */
const BOX_ROWS = 40;

const longSchema = (optional = BOX_ROWS): IQorusFormSchema => {
  const schema: IQorusFormSchema = {};
  for (let i = 1; i <= 4; i++) {
    schema[`attention_${i}`] = {
      type: 'string',
      ui_type: 'string',
      display_name: `Needs a value ${i}`,
      required: true,
    };
  }
  for (let i = 1; i <= BOX_ROWS; i++) {
    schema[`set_${i}`] = {
      type: 'string',
      ui_type: 'string',
      display_name: `Already set ${i}`,
    };
  }
  for (let i = 1; i <= optional; i++) {
    schema[`optional_${i}`] = {
      type: 'string',
      ui_type: 'string',
      display_name: `Could be set ${i}`,
    };
  }
  return schema;
};

const longValue = (): IOptions => {
  const value: IOptions = {};
  for (let i = 1; i <= BOX_ROWS; i++) {
    value[`set_${i}`] = { type: 'string', value: `value ${i}` } as never;
  }
  return value;
};

const meta: Meta<typeof FormEngine> = {
  component: FormEngine,
  title: 'Form/Engine/Sticky Headers',
  args: {
    name: 'sticky',
    compact: true,
    options: longSchema(),
    value: longValue(),
    onChange: fn(),
    /* Open, so there is something to scroll through. The Optional box is
       collapsed by default and a collapsed box has no body to scroll past. */
    compactCollapsedGroups: [],
  },
  parameters: { chromatic: { viewports: [2560] } },
  render: ({ value, onChange, ...rest }: IFormEngineProps, { parameters }) => {
    const [val, setValue] = useState(value);
    return (
      /* A real host: one padded, height-capped scroller, which is the shape
         every panel, drawer and page body in the product has. The padding is
         deliberate — reqore compensates a sticky header for the scrollport's
         inset, and a story on an unpadded scroller would not exercise it. */
      <div
        id={SCROLLER}
        /* 70vh, not a fixed 420: what a pinned band COSTS is a fraction of the
           screen it is charged against, so a story that measures the cost on a
           box of its own choosing measures nothing. This is the share of a
           viewport a page body actually gets. */
        style={{
          height: '70vh',
          /* The engine's narrow breakpoint is the FORM's measured width, not
             the window's — deliberately, so a narrow panel on a wide screen
             lays out like a phone. So a story that wants the narrow layout
             sets the width here and gets it whatever the viewport does, rather
             than depending on the viewport addon having resized the iframe. */
          width: (parameters.stickyScrollerWidth as number | undefined) ?? undefined,
          overflowY: 'auto',
          padding: 16,
          background: '#0a0a0a',
        }}
      >
        <FormEngine
          {...rest}
          value={val}
          onChange={(name, next, meta) => {
            setValue(next);
            onChange?.(name, next, meta);
          }}
        />
      </div>
    );
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The scroller, by the id the render put on it. */
const scroller = () => document.getElementById(SCROLLER) as HTMLElement;

/** One box's header element, found by the label it carries. */
const boxHeader = (label: string): HTMLElement => {
  // The first box is "To fill in" until something in it is a fault (a new form).
  const labels = label === 'Needs attention' ? ['Needs attention', 'To fill in'] : [label];
  const box = Array.from(document.querySelectorAll('.options-readfirst-group')).find((el) =>
    labels.some((name) =>
      (el.querySelector(':scope > .reqore-panel-title')?.textContent ?? '').includes(name)
    )
  );
  if (!box) {
    throw new Error(`no status box labeled ${label}`);
  }
  return box.querySelector(':scope > .reqore-panel-title') as HTMLElement;
};

/** The form's own toolbar — the thing the box headers must never cover. */
const toolbar = () =>
  document.querySelector(
    '.options-readfirst-scroll > .reqore-panel > .reqore-panel-title'
  ) as HTMLElement;

/**
 * The line a status-box header pins at.
 *
 * Not simply the top of the body: the form's toolbar pins there first on a wide
 * form, and the box headers are offset below it. On a narrow one the toolbar
 * gives up its pin and the line IS the top. Reading it from the DOM is what
 * lets one story hold at both widths.
 */
const pinLine = () => {
  const top = scroller().getBoundingClientRect().top;
  const bar = toolbar();
  if (!bar || getComputedStyle(bar).position !== 'sticky') {
    return top;
  }
  /* A pinned toolbar whose own panel has scrolled away sits above the body's
     top edge and pins nothing; the line is the body's top again. */
  return Math.max(top, bar.getBoundingClientRect().bottom);
};

/**
 * Scrolls the host and waits for the sticky positions to settle.
 *
 * The browser CLAMPS a scrollTop past the end, so what is waited for is the
 * position the scroller actually took, not the one it was asked for — a story
 * that scrolls to `scrollHeight` and then waits to read `scrollHeight` back
 * waits forever.
 */
const scrollTo = async (top: number) => {
  const el = scroller();
  el.scrollTop = top;
  const landed = el.scrollTop;
  await waitFor(() => expect(scroller().scrollTop).toBe(landed));
  /* Reqore reads sticky positions in a rAF on scroll; one more frame after the
     scroll lands is what the measurements below are taken from. */
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
};

/**
 * Scrolls until one box's top has gone `past` pixels over the line it pins at.
 *
 * A fixed scrollTop is the wrong instrument: `position: sticky` cannot outlive
 * its containing block, so a box header pins for exactly the height of its own
 * box minus its own height — and where that window falls depends on the
 * viewport, which differs between the browser someone is looking at and the one
 * the test runner opens. Aiming at the box lands inside the window at any size.
 */
const scrollIntoBox = async (label: string, past: number) => {
  const box = boxHeader(label).parentElement as HTMLElement;
  const delta = box.getBoundingClientRect().top - pinLine() + past;
  await scrollTo(scroller().scrollTop + delta);
};

/**
 * Waits until what pins has been decided: the box's header, and on a wide form the toolbar.
 *
 * Reqore pins a header only once it has measured its panel against the scroller (reqore#715), after the form is
 * drawn, and the box headers take the toolbar's height as their offset once the toolbar pins. A play that scrolled
 * as soon as the form was drawn aimed at a line the toolbar did not hold yet, and on a busy machine measured a box
 * header pinned where the toolbar was.
 */
const pinsDecided = async (label: string, { toolbarPins }: { toolbarPins: boolean }) => {
  await waitFor(
    () => {
      expect(boxHeader(label).getAttribute('data-pins-header')).toBe('true');
      if (toolbarPins) {
        expect(toolbar().getAttribute('data-pins-header')).toBe('true');
      }
    },
    { timeout: 10000 }
  );
};

/**
 * Scrolled deep into the Set box, its header is still on screen.
 *
 * Measured, not asserted about CSS: the header's own rect has to sit inside the
 * scroller's visible band while rows that started below it have gone past.
 */
export const BoxHeaderStaysWhileItsBoxIsRead: Story = {
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `BoxHeaderClearsTheToolbar`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A form long enough to scroll, with all three status boxes open. Scrolling into the Set box leaves its header pinned inside the scroller’s visible band rather than above it, so the reader can still tell which bucket the rows under the pointer belong to.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(boxHeader('Set')).toBeInTheDocument());
    await pinsDecided('Set', { toolbarPins: true });
    const scrollerTop = scroller().getBoundingClientRect().top;
    const restingTop = boxHeader('Set').getBoundingClientRect().top;
    expect(restingTop).toBeGreaterThan(scrollerTop);

    await scrollIntoBox('Set', 40);

    const pinnedTop = boxHeader('Set').getBoundingClientRect().top;
    /* It MOVED — a header that never moves is one the scroll never reached,
       and the story would pass on a form that simply fits. */
    expect(pinnedTop).toBeLessThan(restingTop);
    /* …and it is still visible: inside the scroller, not above its top edge. */
    expect(pinnedTop).toBeGreaterThanOrEqual(scrollerTop);
    expect(pinnedTop).toBeLessThan(scroller().getBoundingClientRect().bottom);
    /* The rows it heads have gone past it, which is the condition that makes
       the pin worth anything. */
    const firstRow = document.querySelectorAll<HTMLElement>('.readfirst-row')[0];
    expect(firstRow.getBoundingClientRect().top).toBeLessThan(pinnedTop);
  },
};

/**
 * The box header pins BELOW the form's own toolbar, never over it.
 *
 * Both are sticky in the same scroller, and two things asking for the same
 * `top` land on each other. The toolbar loses that fight — it renders first —
 * and it carries the search, which is the only control that forces a collapsed
 * box open.
 */
export const BoxHeaderClearsTheToolbar: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The form’s toolbar and the status-box headers are both pinned in the same scroller. The box header is offset by the toolbar’s measured height, so the two stack instead of overlapping and the search stays reachable. The pinned toolbar is opaque, in the host’s color, so the rows scrolled under it do not read through the readiness line and the search.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(toolbar()).toBeInTheDocument());
    await pinsDecided('Set', { toolbarPins: true });
    await scrollIntoBox('Set', 40);

    /* The box header takes the toolbar's measured height as its offset, a render after the toolbar pins. */
    await waitFor(() => {
      const bar = toolbar().getBoundingClientRect();
      const box = boxHeader('Set').getBoundingClientRect();
      /* No overlap, in the only terms that matter: the box header starts at or
         below the toolbar's bottom edge. */
      expect(box.top).toBeGreaterThanOrEqual(Math.floor(bar.bottom) - 1);
      /* And the toolbar is itself still pinned, not scrolled away. */
      expect(bar.top).toBeGreaterThanOrEqual(scroller().getBoundingClientRect().top - 1);
    });
    /* What scrolls under it does not read through it: it paints an opaque surface. At 88% the rows showed through
       crisply wherever the blur behind it did not apply. */
    const [, , , alpha = 1] = (getComputedStyle(toolbar()).backgroundColor.match(/[\d.]+/g) || []).map(
      Number
    );
    expect(alpha).toBe(1);
  },
};

/**
 * Only ONE box header is pinned at a time.
 *
 * Sticky is bounded by its containing block, so a header cannot outlive its own
 * box: by the time Optional's header is pinned, Set's has left with its box.
 * That is what keeps the cost of this one header's height rather than three.
 */
export const OnlyOneBoxHeaderIsEverPinned: Story = {
  /* The last box is longer than the scroller at any screen height, so it can be scrolled past the line it pins at:
     with 12 rows, at a 1080px screen (a 756px scroller) the scroll ended before the box reached the line, and the
     story failed in Storybook's UI at that size while passing in the test runner's smaller window. */
  args: { options: longSchema(BOX_ROWS + 4) },
  parameters: {
    docs: {
      description: {
        story:
          'Scrolled to the bottom of a long form, only the box being read has its header on screen — the earlier boxes’ headers left with their boxes, so the pinned band never grows past one header however many boxes the form has.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(boxHeader('Optional')).toBeInTheDocument());
    await pinsDecided('Optional', { toolbarPins: true });
    await scrollIntoBox('Optional', 40);

    await waitFor(() => {
      const line = pinLine();
      /* PINNED, not merely visible. A box that has not been reached yet is on
         screen too — lower down, in the flow — and counting that would make this
         a story about how tall the boxes happen to be. What is pinned is what
         sits AT the line, which is what costs the reader the top of the page. */
      const atThePinLine = ['Needs attention', 'Set', 'Optional'].filter(
        (label) => Math.abs(boxHeader(label).getBoundingClientRect().top - line) < 2
      );
      expect(atThePinLine).toEqual(['Optional']);
    });
  },
};

/**
 * A phone, where a pinned band is charged against a much smaller screen.
 *
 * The box header still pins — a phone scrolls further than anything, so it is
 * where knowing which bucket you are in is worth most — but the form's OWN
 * toolbar gives up its pin to pay for it. Measured at this width the two are
 * 124px and 48px, which together is a third of the body before the form has
 * drawn a line, and only one of them can be afforded: the toolbar is chrome you
 * go to and the box header is chrome you read.
 */
export const StickyHeadersOnAPhone: Story = {
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  parameters: {
    /* 380px, the width the phone checks use. Set on the container rather than
       left to the viewport, because the engine measures the FORM. */
    stickyScrollerWidth: 380,
    docs: {
      description: {
        story:
          'At a phone width the status-box header keeps its pin and the form’s toolbar gives up its own, so what is pinned is one row rather than a third of the screen. The toolbar is still there at the top of the form; it just scrolls with it.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(boxHeader('Set')).toBeInTheDocument());
    /* The narrow layout, which the form takes once it has measured its own width: scrolled before it, the play aimed
       at where the box was in the wide layout, and the rows that stack on a phone then pushed it down (in
       Storybook's UI, whose play starts as soon as the form is drawn). */
    await waitFor(() => expect(document.querySelector('.readfirst-narrow')).toBeTruthy());
    await pinsDecided('Set', { toolbarPins: false });
    await scrollIntoBox('Set', 40);

    const band = scroller().getBoundingClientRect();
    const box = boxHeader('Set').getBoundingClientRect();

    /* The box header is pinned: at the top of the body, not merely visible. */
    expect(Math.round(box.top)).toBe(Math.round(band.top));
    /* ONE row — it does not stack into a block when the width runs out. */
    expect(box.height).toBeLessThanOrEqual(56);
    /* And the toolbar has given up its pin, so it is not sitting above it. */
    expect(getComputedStyle(toolbar()).position).not.toBe('sticky');
    /* The whole cost, against the screen it is charged to. */
    expect(box.bottom - band.top).toBeLessThan(band.height / 5);
  },
};

/**
 * A host's list editor that opens in the card (`cardEditorTypes`), one line per item: the shape of the host's
 * test Cases field, whose card is a list a few screens long.
 */
const CaseListStandin = ({ value }: { value?: string[] }) => (
  <div className='case-list-standin' style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    {(value ?? []).map((name) => (
      <div
        key={name}
        className='case-list-standin-row'
        style={{
          padding: '6px 10px',
          border: '1px solid #ffffff1a',
          borderRadius: 6,
          color: '#d6d6d6',
          fontSize: 13,
        }}
      >
        {name}
      </div>
    ))}
  </div>
);

/** A form whose Cases field holds `count` cases, opened, among the long form's other rows. */
const casesArgs = (count: number): Partial<IFormEngineProps> => {
  const cases = Array.from({ length: count }, (_, index) => `Case ${index + 1}: an order that ships`);
  return {
    options: {
      cases: {
        type: 'list',
        ui_type: 'case-list',
        display_name: 'Cases',
        short_desc: 'Ordered test cases',
      },
      ...longSchema(),
    } as unknown as IQorusFormSchema,
    value: { cases: { type: 'list', value: cases } as never, ...longValue() },
    componentOverrides: { 'case-list': CaseListStandin } as never,
    cardEditorTypes: ['case-list'],
    initialExpandedOptions: ['cases'],
  };
};

/** The Cases card, once it has opened with its list in it. */
const casesCard = () =>
  waitFor(() => {
    const card = document.querySelector<HTMLElement>('.options-readfirst-card[data-field="cases"]');
    expect(card, 'the Cases card').toBeTruthy();
    expect(card!.querySelector('.case-list-standin-row'), 'its list').toBeTruthy();
    return card!;
  });

/** The card's heading: a band over its body on a phone, a box of no size of its own beside its editor. */
const cardHeading = (card: HTMLElement) =>
  card.querySelector(':scope > .options-readfirst-card-header') as HTMLElement;
/** The card's name: what pins, in either layout. */
const cardName = (card: HTMLElement) =>
  cardHeading(card).querySelector('.options-readfirst-card-label') as HTMLElement;
/** The card's actions, at the end of its heading. */
const cardActions = (card: HTMLElement) =>
  cardHeading(card).querySelector(':scope > :last-child') as HTMLElement;

/**
 * A card many screens long keeps its name on screen while its body is read.
 *
 * Measured, as the box headers are: the name's rect, and its actions', have to sit at the line the pinned chrome
 * above them ends at, while the rows that started beside them have gone past. Beside its editor nothing of the body
 * goes under the name, so it needs no surface of its own.
 */
export const ALongCardKeepsItsHeadingWhileItsBodyIsRead: Story = {
  args: casesArgs(80),
  parameters: {
    docs: {
      description: {
        story:
          'An open Cases field whose list is several screens long, in a long form. Its name is in the label column beside the list, its actions at the end of the row. Scrolled into the list, the name and the actions stay pinned under the form’s toolbar and the Set box’s header while the list scrolls beside them, so the reader keeps the name of what they are reading. They pin only because the card is more than one and a half times its scroll area.',
      },
    },
  },
  play: async () => {
    const card = await casesCard();
    await waitFor(() => expect(card.getAttribute('data-pins-header')).toBe('true'));
    const list = card.querySelector<HTMLElement>('.case-list-standin')!;
    /* Beside the list, not over it. */
    expect(cardName(card).getBoundingClientRect().right).toBeLessThanOrEqual(list.getBoundingClientRect().left);
    expect(cardActions(card).getBoundingClientRect().left).toBeGreaterThanOrEqual(
      list.getBoundingClientRect().right
    );
    const restingTop = cardName(card).getBoundingClientRect().top;

    /* Into the middle of the list, well past the name's place in the flow. */
    await scrollTo(scroller().scrollTop + card.getBoundingClientRect().top - pinLine() + 600);

    const name = cardName(card).getBoundingClientRect();
    /* It moved with the scroll, and then stopped: the scroll reached it. */
    expect(name.top).toBeLessThan(restingTop);
    /* Under the Set box's pinned header, not over it and not behind it; its actions on the same line. */
    const box = boxHeader('Set').getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(Math.floor(pinLine()) - 1);
    expect(Math.abs(name.top - box.bottom)).toBeLessThan(1.5);
    expect(Math.abs(cardActions(card).getBoundingClientRect().top - box.bottom)).toBeLessThan(1.5);
    /* The rows that started beside it have gone past, which is what the pin is for. */
    const firstRow = card.querySelector<HTMLElement>('.case-list-standin-row')!;
    expect(firstRow.getBoundingClientRect().top).toBeLessThan(name.top);
    expect(cardName(card).textContent).toContain('Cases');
  },
};

/**
 * On a phone the name is above its editor, so the whole heading pins as a band, and the rows go under it.
 */
export const ALongCardKeepsItsHeadingOnAPhone: Story = {
  args: casesArgs(80),
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  parameters: {
    // As `StickyHeadersOnAPhone`: the engine measures the form, so the width is set on the container.
    stickyScrollerWidth: 380,
    docs: {
      description: {
        story:
          'The long Cases card at a phone width, where its name is above the list. Scrolled into the list, the card’s heading (its name, its description and its actions) stays pinned under the Set box’s header as an opaque band, and the rows go under it.',
      },
    },
  },
  play: async () => {
    const card = await casesCard();
    await waitFor(() => expect(document.querySelector('.readfirst-narrow')).toBeTruthy());
    await waitFor(() => expect(card.getAttribute('data-pins-header')).toBe('true'));
    const restingTop = cardHeading(card).getBoundingClientRect().top;

    await scrollTo(scroller().scrollTop + card.getBoundingClientRect().top - pinLine() + 600);

    const heading = cardHeading(card).getBoundingClientRect();
    expect(heading.top).toBeLessThan(restingTop);
    const box = boxHeader('Set').getBoundingClientRect();
    expect(Math.abs(heading.top - box.bottom)).toBeLessThan(1.5);
    /* The rows it heads have gone under it, and do not read through it. */
    const firstRow = card.querySelector<HTMLElement>('.case-list-standin-row')!;
    expect(firstRow.getBoundingClientRect().top).toBeLessThan(heading.top);
    expect(getComputedStyle(cardHeading(card)).backgroundImage).toContain('linear-gradient');
    expect(cardHeading(card).textContent).toContain('Cases');
  },
};

/**
 * A card that fits on the screen never pins its heading: pinned for the few pixels it overhung, it would draw a band
 * with nothing under it to label.
 */
export const AShortCardNeverPinsItsHeading: Story = {
  args: casesArgs(6),
  parameters: {
    // Interaction-only: a card that does not pin looks as every open card did before.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'An open Cases field with six cases, in a long form. The card is shorter than its scroll area, so scrolled past, its heading leaves with it instead of pinning.',
      },
    },
  },
  play: async () => {
    const card = await casesCard();
    await waitFor(() => expect(card.getAttribute('data-pins-header')).toBe('false'));
    /* Scrolled until the card's last row is at the top of the scroller. */
    const last = [...card.querySelectorAll<HTMLElement>('.case-list-standin-row')].pop()!;
    await scrollTo(scroller().scrollTop + last.getBoundingClientRect().top - pinLine());

    expect(getComputedStyle(cardName(card)).position).not.toBe('sticky');
    expect(cardName(card).getBoundingClientRect().bottom).toBeLessThan(pinLine());
  },
};

/**
 * Pinned chrome stacks with no seam: each pin's `top` is the height of what is pinned above it, measured, and a
 * height is rarely a whole number of pixels. Rounded to the nearest pixel, a 72.6px toolbar put the box header 0.4px
 * below it, and every row scrolled under them showed through that sliver as a line across the form. Each `top` is
 * rounded down, so a pin overlaps the one above it by less than a pixel and never leaves a gap. Flush in layout is
 * not flush on screen at a fractional zoom, where each pinned layer is rounded to device pixels on its own, so a
 * pinned header also paints its surface over the edge above it (`PINNED_OVERLAP_PX`).
 */
export const PinnedHeadersLeaveNoSeam: Story = {
  args: casesArgs(80),
  parameters: {
    // Interaction-only: the pinned toolbar, box header and card name are pictured by
    // `ALongCardKeepsItsHeadingWhileItsBodyIsRead`; here they are a fraction of a pixel taller.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The long form with an open Cases card, its toolbar and the Set box’s header each made a fraction of a pixel taller than a whole pixel. Scrolled into the card, the box header sits flush under the toolbar and the card’s name flush under the box header, with no gap for the rows under them to show through, and the box header paints its surface a little over the toolbar’s edge, so a zoomed view does not open one either.',
      },
    },
  },
  play: async () => {
    const card = await casesCard();
    await waitFor(() => expect(card.getAttribute('data-pins-header')).toBe('true'));
    /* A height that is not a whole number of pixels, as a toolbar's or a header's often is at another width. */
    const fractional = (element: HTMLElement) => {
      element.style.minHeight = `${Math.round(element.getBoundingClientRect().height) + 0.6}px`;
    };
    fractional(toolbar());
    fractional(boxHeader('Set'));
    await scrollTo(scroller().scrollTop + card.getBoundingClientRect().top - pinLine() + 600);
    /* One more pixel, so every pin has measured the new heights. */
    await scrollTo(scroller().scrollTop + 1);

    await waitFor(() => {
      const bar = toolbar().getBoundingClientRect();
      const box = boxHeader('Set').getBoundingClientRect();
      const name = cardName(card).getBoundingClientRect();
      // the heights this checks are not whole pixels, or it checks nothing
      expect(bar.height % 1).toBeGreaterThan(0.1);
      expect(box.height % 1).toBeGreaterThan(0.1);
      // flush: no gap, and no more than a fraction of a pixel of overlap
      expect(box.top - bar.bottom).toBeLessThanOrEqual(0);
      expect(box.top - bar.bottom).toBeGreaterThan(-1);
      expect(name.top - box.bottom).toBeLessThanOrEqual(0);
      expect(name.top - box.bottom).toBeGreaterThan(-1);
    });
    /* And the box header paints its own surface a little over the toolbar's edge: flush in layout, the two are still
       rounded to device pixels each on its own at a fractional zoom, which opened a row between them. */
    const boxStyle = getComputedStyle(boxHeader('Set'));
    expect(boxStyle.boxShadow).toContain(`0px -${PINNED_OVERLAP_PX}px 0px 0px`);
    expect(boxStyle.boxShadow).toContain(boxStyle.backgroundColor);
  },
};

/**
 * With nothing of the form's pinned above it (the toolbar's pin off, the box headers' off: a host whose form is one
 * long field, as the host's Cases are), the name pins at the scroller's visible top edge, its padding taken
 * off as Reqore takes it off a panel's header.
 */
export const ALongCardPinsAtTheTopWithNothingAboveIt: Story = {
  args: {
    ...casesArgs(80),
    compactStickyBoxHeaders: false,
    compactPanelProps: { stickyHeader: false },
  },
  parameters: {
    // Interaction-only: the pinned name is pictured by `ALongCardKeepsItsHeadingWhileItsBodyIsRead`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The long Cases card in a form whose toolbar and box headers do not pin. Scrolled into the list, the card’s name pins at the very top of the scroller, inside its padding, not a padding’s height below it.',
      },
    },
  },
  play: async () => {
    const card = await casesCard();
    await waitFor(() => expect(card.getAttribute('data-pins-header')).toBe('true'));
    const restingTop = cardName(card).getBoundingClientRect().top;
    const edge = () => {
      const box = scroller();

      return box.getBoundingClientRect().top + (parseFloat(getComputedStyle(box).borderTopWidth) || 0);
    };

    await scrollTo(scroller().scrollTop + card.getBoundingClientRect().top - edge() + 600);

    const name = cardName(card).getBoundingClientRect();

    expect(name.top).toBeLessThan(restingTop);
    expect(Math.abs(name.top - edge())).toBeLessThan(1.5);
    expect(getComputedStyle(toolbar()).position).not.toBe('sticky');
  },
};

/**
 * A host editor that pins a band of its own, as the host's open test case pins its case's name and Run case
 * at the top of the page while the case is read.
 */
const BandedListStandin = ({ value }: { value?: string[] }) => (
  <div className='banded-list-standin'>
    <div
      className='banded-list-standin-band'
      style={{ position: 'sticky', top: 0, zIndex: 5, padding: '8px 10px', background: '#262626' }}
    >
      Case 1 · Run case
    </div>
    <CaseListStandin value={value} />
  </div>
);

/**
 * With every pin of the form's off (its toolbar, its box headers, its card headings), a host editor's own band still
 * pins at the top of the page: nothing between it and the page clips. A box whose header did not pin was clipped by
 * Reqore, and a clipping box is where a sticky element inside it pins, so the host's case band scrolled away with
 * the page when it turned the form's box headers off.
 */
export const AHostEditorsOwnBandPinsWithTheFormsPinsOff: Story = {
  args: {
    ...casesArgs(80),
    componentOverrides: { 'case-list': BandedListStandin } as never,
    compactStickyBoxHeaders: false,
    compactStickyCardHeaders: false,
    compactPanelProps: { stickyHeader: false },
  },
  parameters: {
    // Interaction-only: what it draws is a stand-in.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'A Cases field whose editor pins a band of its own, in a form with its toolbar, box headers and card headings all left unpinned. Scrolled into the list, the band stays at the top of the scroller.',
      },
    },
  },
  play: async () => {
    const card = await casesCard();
    const band = () => card.querySelector<HTMLElement>('.banded-list-standin-band')!;
    await waitFor(() => expect(band()).toBeTruthy());
    const restingTop = band().getBoundingClientRect().top;
    const box = scroller();
    // a sticky `top: 0` pins inside the scroller's padding
    const line =
      box.getBoundingClientRect().top +
      (parseFloat(getComputedStyle(box).borderTopWidth) || 0) +
      (parseFloat(getComputedStyle(box).paddingTop) || 0);

    await scrollTo(box.scrollTop + card.getBoundingClientRect().top - line + 600);

    expect(band().getBoundingClientRect().top).toBeLessThan(restingTop);
    expect(Math.abs(band().getBoundingClientRect().top - line)).toBeLessThan(1.5);
  },
};
