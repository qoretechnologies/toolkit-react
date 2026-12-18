import { ReqoreUIProvider, useReqoreTheme } from '@qoretechnologies/reqore';
import { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import {
  _testsClickText,
  _testsWaitForText,
  _testsExpectReadable,
  _testsWaitForTextToNotExist,
  _testsWithViewport,
} from '../../../stories/Tests/utils';
import {
  FormEngine,
  IFormEngineGroup,
  IFormEngineProps,
  IOptions,
  IOptionsSchema,
  IOptionsSchemaArg,
} from './FormEngine';
import {
  CALM_REQUIRED_LABEL,
  CALM_REQUIRED_READ_LABEL,
  getCalmPanelSurface,
} from './formAppearance';
import { IConditionalFieldMessage } from './OptionFieldMessages';
import { TAP_TARGET_PX } from '../fields/color/Color';
import { SHORT_CONTROL_MAX_WIDTH } from '../fields/shortControl';
import { withCoarsePointer } from '../../../stories/coarsePointer';
import { expectReachedBeside } from '../../../stories/tapArea';
import { withTouchScreen } from '../../../stories/touchScreen';
import { PHONE_VIEWPORT } from '../../../stories/tracking';

/*
 * The calm appearance (the default) against the classic one, over the fields a workflow
 * creator actually serves (display names, groups and descriptions as the Qorus
 * server's workflow metadata gives them), so the comparison is about the look
 * and nothing else.
 */

const groups: Record<string, IFormEngineGroup> = {
  info: { label: 'Info', sort: 1 },
  resources: { label: 'Resources', sort: 2 },
  scaling: { label: 'Scaling', sort: 3 },
  business: { label: 'Business', sort: 4 },
};

// `group` is server-supplied metadata not yet in the typed schema; widen locally.
type TAppearanceField = IOptionsSchemaArg & { group?: string };

const options: Record<string, TAppearanceField> = {
  name: {
    type: 'string',
    display_name: 'Internal Name',
    short_desc: 'The internal technical name of the object',
    group: 'info',
    preselected: true,
  },
  display_name: {
    type: 'string',
    display_name: 'Name',
    short_desc: 'The display name of the object',
    required: true,
    group: 'info',
  },
  desc: {
    type: 'long-string',
    display_name: 'Description',
    short_desc: 'The markdown description of the object',
    required: true,
    group: 'info',
  },
  version: {
    type: 'string',
    display_name: 'Version',
    short_desc: 'The object’s version',
    required: true,
    group: 'info',
  },
  lang: {
    type: 'string',
    display_name: 'Language',
    required: true,
    group: 'info',
    messages: [
      {
        intent: 'info',
        content: 'Changing the language later generates a new source skeleton.',
      },
    ],
    allowed_values: [
      { value: { type: 'string', value: 'qore' }, display_name: 'Qore' },
      { value: { type: 'string', value: 'python' }, display_name: 'Python' },
      { value: { type: 'string', value: 'java' }, display_name: 'Java' },
    ],
  },
  classes: {
    type: 'string',
    display_name: 'Classes',
    short_desc: 'Any classes used by the object',
    group: 'resources',
    preselected: true,
  },
  autostart: {
    type: 'int',
    display_name: 'Autostart',
    short_desc: 'The number of execution instances started automatically for the workflow',
    group: 'scaling',
    preselected: true,
  },
  max_instances: {
    type: 'int',
    display_name: 'Maximum Instances',
    short_desc: 'The maximum number of workflow execution instances that can be started',
    group: 'scaling',
    preselected: true,
  },
  remote: {
    type: 'bool',
    display_name: 'Remote?',
    short_desc: 'Should this interface run in a dedicated process?',
    group: 'scaling',
    preselected: true,
  },
  business_category: {
    type: 'string',
    display_name: 'Business Category',
    short_desc: 'Automation intelligence category for this interface',
    group: 'business',
    preselected: true,
  },
  author: {
    type: 'string',
    display_name: 'Author',
    short_desc: 'The author of the object',
    group: 'info',
  },
  sla_threshold: {
    type: 'int',
    display_name: 'SLA Threshold',
    short_desc: 'The time in seconds before which workflow orders should get a final status',
    group: 'scaling',
  },
};

const filledValue: IOptions = {
  name: { type: 'string', value: 'supplier-payment-release' },
  display_name: { type: 'string', value: 'Supplier Payment Release' },
  desc: {
    type: 'long-string',
    value: 'Reconciles inbound orders with supplier confirmations and payment holds before release.',
  },
  version: { type: 'string', value: '1.0' },
  lang: { type: 'string', value: 'qore' },
  classes: { type: 'string', value: 'SupplyChainReconciler' },
  autostart: { type: 'int', value: 1 },
  max_instances: { type: 'int', value: 20 },
  remote: { type: 'bool', value: false },
  business_category: { type: 'string', value: 'Supply Chain' },
};

const newFormValue: IOptions = {
  lang: { type: 'string', value: 'qore' },
};

const meta: Meta<typeof FormEngine> = {
  component: FormEngine,
  title: 'Form/Engine/FormEngine Appearance',
  args: {
    name: 'workflow',
    compact: true,
    options,
    groups,
    value: filledValue,
    onChange: fn(),
  },
  parameters: {
    layout: 'fullscreen',
  },
  render: ({ value, onChange, ...rest }: IFormEngineProps) => {
    const [val, setValue] = useState(value);

    return (
      <div
        className='appearance-host'
        style={{
          padding: '24px 16px',
          width: '100%',
          maxWidth: 1040,
          margin: '0 auto',
          boxSizing: 'border-box',
        }}
      >
        <FormEngine
          {...rest}
          value={val}
          onChange={(name, next, info) => {
            setValue(next);
            onChange?.(name, next, info);
          }}
        />
      </div>
    );
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/* --------------------------------------------------------------------------
 * Measurements the calm look depends on
 * ------------------------------------------------------------------------ */

const rgbOf = (color: string): number[] =>
  (color.match(/[\d.]+/g) || []).slice(0, 3).map((channel) => Number(channel));

/** Amber: red well above blue (the warning color), as opposed to a quiet gray. */
const isAmber = (color: string): boolean => {
  const [r, , b] = rgbOf(color);
  return r - b > 60;
};

/** A gray: no channel more than a few steps from the others. */
const isGrey = (color: string): boolean => {
  const [r, g, b] = rgbOf(color);
  return Math.max(r, g, b) - Math.min(r, g, b) <= 8;
};

const box = (key: 'attention' | 'set' | 'optional'): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('.options-readfirst-group')].find((element) => {
    const heading = element.querySelector('.reqore-panel-title')?.textContent ?? '';
    // The first box is "To fill in" until something in it is a fault (a new form).
    return key === 'attention' ? /^(Needs attention|To fill in)/.test(heading)
      : heading.startsWith(key === 'set' ? 'Set' : 'Optional');
  });

const row = (field: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`.readfirst-row[data-field="${field}"]`);

/** The line a folded section shows in its card's place, saying what it holds; none while it is open. */
const foldedLine = (key: 'attention' | 'set' | 'optional'): HTMLElement | null =>
  box(key)?.querySelector<HTMLElement>('.options-readfirst-folded') ?? null;

/** A section's card: its content, which a calm section draws as the card under its heading. */
const cardOf = (element: HTMLElement): HTMLElement | null =>
  // the first in document order: the section's own, before any panel drawn in one of its rows. Folded, Reqore
  // unmounts the content and draws the line saying what it holds in the same card (`collapsedContent`); a classic
  // section draws none.
  element.querySelector<HTMLElement>('.reqore-panel-content, .reqore-panel-collapsed-content');

/**
 * A calm section: its heading on the page, 15px semibold gray with a quiet count, and under it the card, a plain
 * panel - a gray surface, a gray edge, and no tint. The section itself draws nothing around the two.
 */
const expectCalmSection = (element: HTMLElement | undefined) => {
  expect(element).toBeTruthy();
  const section = getComputedStyle(element!);
  expect(Number.parseFloat(section.borderTopWidth) || 0).toBe(0);
  const heading = element!.querySelector<HTMLElement>('.options-readfirst-group-heading')!;
  expect(getComputedStyle(heading).fontSize).toBe('15px');
  expect(getComputedStyle(heading).fontWeight).toBe('600');
  expect(isGrey(getComputedStyle(heading).color)).toBe(true);
  const cardElement = cardOf(element!);
  // a folded section is its heading alone
  if (!cardElement) return;
  const card = getComputedStyle(cardElement);
  expect(isGrey(card.backgroundColor)).toBe(true);
  expect(card.backgroundImage).toBe('none');
  expect(isGrey(card.borderTopColor)).toBe(true);
  expect(Number.parseFloat(card.borderTopWidth)).toBe(1);
  // above its card, not inside it
  expect(heading.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    cardElement.getBoundingClientRect().top
  );
  // The count is a quiet number, not a tag.
  expect(element!.querySelector('.reqore-panel-title .reqore-tag')).toBeNull();
  expect(element!.querySelector('.options-readfirst-group-count')).toBeTruthy();
};

/**
 * How far in a scaled element is drawn from its own box: Reqore draws a panel's icon at 85% of its box, about its
 * center, and an icon is placed by its box (a glyph's own bearing differs from icon to icon anyway).
 */
const scaledInset = (element: Element, rect: DOMRect): number => {
  const scale = Number(/^matrix\(([^,]+),/.exec(getComputedStyle(element).transform)?.[1] ?? 1);
  return scale && scale !== 1 ? (rect.width / scale - rect.width) / 2 : 0;
};

/** Where a box's title starts: the leftmost thing drawn in its bar (an icon's box, a dot, a word). */
const titleStart = (element: HTMLElement): number => {
  const bar = element.querySelector<HTMLElement>('.reqore-panel-title')!;
  const lefts: number[] = [];
  const walker = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    // an icon is its box, not the glyph drawn inside it
    acceptNode: (node) =>
      node.parentElement?.closest('.reqore-icon') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      lefts.push(range.getBoundingClientRect().left);
    } else if (
      (node as Element).classList.contains('reqore-icon') ||
      !(node as Element).childElementCount
    ) {
      const rect = (node as Element).getBoundingClientRect();
      if (rect.width && rect.height) lefts.push(rect.left - scaledInset(node as Element, rect));
    }
  }
  expect(lefts.length).toBeGreaterThan(0);
  return Math.min(...lefts);
};

/**
 * A classic box has one left edge: its title starts where its rows' labels do, within 1px. Reqore #715 pads a title
 * clear of its corner, and the box's title took that and an inset of its own on top - 22px in, its rows' labels 17px
 * in (a host's form, at a 14px corner). Every open box with a row is checked.
 *
 * A calm section has two, each shared: its heading is on the page, on its card's edge, where the filter and the
 * readiness line start; its rows' labels are the card's inset (16px) in from the card's edge.
 */
const expectBoxesHaveOneLeftEdge = ({ calm = false }: { calm?: boolean } = {}) => {
  const boxes = [...document.querySelectorAll<HTMLElement>('.options-readfirst-group')].filter((element) =>
    element.querySelector('.options-readfirst-label-text')
  );
  expect(boxes.length).toBeGreaterThan(0);
  for (const element of boxes) {
    const label = element.querySelector<HTMLElement>('.options-readfirst-label-text')!;
    const range = document.createRange();
    range.selectNodeContents(label);
    const labelLeft = range.getBoundingClientRect().left;
    if (!calm) {
      expect(Math.abs(titleStart(element) - labelLeft)).toBeLessThanOrEqual(1);
      continue;
    }
    const cardLeft = cardOf(element)!.getBoundingClientRect().left;
    expect(Math.abs(titleStart(element) - cardLeft), 'the heading is on its card\'s edge').toBeLessThanOrEqual(1);
    expect(Math.abs(labelLeft - cardLeft - 1 - 16), 'the rows are the card\'s inset in').toBeLessThanOrEqual(1);
    const filter = document.querySelector<HTMLElement>('.options-readfirst-search');
    if (filter) {
      expect(
        Math.abs(filter.getBoundingClientRect().left - cardLeft),
        'the heading and the card start where the filter does'
      ).toBeLessThanOrEqual(1);
    }
  }
};

/**
 * A box's rows reach its edges and no further: their bands and hairlines meet the box's sides, within 1px. The rows
 * took a fixed 16px inset back while Reqore #715 pads a small box's content by as much as clears its corner (13px
 * under a 14px radius), so they ran 3px past both sides and the box clipped them (admin portal, OAuth2 client
 * drawer's Set and Optional boxes). The body now takes back the inset Reqore says it padded (`--reqore-panel-inset-x`).
 * Checked where Reqore says it (reqore#715 on); an older Reqore keeps the old 16px bleed, which its box clips.
 */
const expectBoxRowsMeetTheirEdges = () => {
  const boxes = [...document.querySelectorAll<HTMLElement>('.options-readfirst-group')].filter((element) =>
    element.querySelector('.readfirst-row')
  );
  expect(boxes.length).toBeGreaterThan(0);
  for (const element of boxes) {
    const content = cardOf(element)!;
    // A Reqore that does not say its inset is bled by the old 16px, as before; nothing to check.
    if (!getComputedStyle(content).getPropertyValue('--reqore-panel-inset-x').trim()) {
      continue;
    }
    const edge = content.getBoundingClientRect();
    const borderLeft = Number.parseFloat(getComputedStyle(content).borderLeftWidth) || 0;
    const borderRight = Number.parseFloat(getComputedStyle(content).borderRightWidth) || 0;
    for (const rowElement of element.querySelectorAll<HTMLElement>('.readfirst-row')) {
      const rect = rowElement.getBoundingClientRect();
      expect(Math.abs(rect.left - (edge.left + borderLeft))).toBeLessThanOrEqual(1);
      expect(Math.abs(rect.right - (edge.right - borderRight))).toBeLessThanOrEqual(1);
    }
  }
};

/**
 * Every status box draws the theme's corner - Reqore's, the one the form's own panel has - and its title starts at
 * least that corner's radius in from the box's edge (admin portal review #44: "the panel label is too close to the border radius"; Reqore #715 pads a
 * title clear of its corner). A box that drew a 10px corner of its own kept a title padded for a smaller one.
 * In the calm look the corner is the card's, under a heading on the page that no corner reaches; the rows reach
 * the card's edges, and the last row's bottom corners are the card's, so its band meets the curve.
 */
const expectBoxTitlesClearTheirCorners = ({ calm }: { calm: boolean }) => {
  const boxes = [...document.querySelectorAll<HTMLElement>('.options-readfirst-group')];
  expect(boxes.length).toBeGreaterThan(0);
  // the theme's corner: what Reqore gives the form's own panel, a panel of the same size
  const formPanel = document.querySelector<HTMLElement>('.options-readfirst-scroll > .reqore-panel')!;
  const themeRadius = getComputedStyle(formPanel).borderTopLeftRadius;
  for (const element of boxes) {
    const frame = calm ? cardOf(element) : element;
    // a folded calm section is its heading alone: no card, no corner
    if (!frame) continue;
    expect(getComputedStyle(frame).borderTopLeftRadius).toBe(themeRadius);
    if (!calm) {
      const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius);
      const inset = titleStart(element) - element.getBoundingClientRect().left;
      expect(inset).toBeGreaterThanOrEqual(radius);
      continue;
    }
    // a row's band and hairline reach the card's edges: the row runs to them (the card clips it there)
    const anyRow = element.querySelector<HTMLElement>('.readfirst-row');
    if (anyRow) {
      const border = Number.parseFloat(getComputedStyle(frame).borderLeftWidth) || 0;
      const outer = frame.getBoundingClientRect();
      const inner = { left: outer.left + border, right: outer.right - border };
      expect(anyRow.getBoundingClientRect().left).toBeLessThanOrEqual(inner.left + 1);
      expect(anyRow.getBoundingClientRect().right).toBeGreaterThanOrEqual(inner.right - 1);
      expect(getComputedStyle(frame).overflowX).toBe('clip');
    }
    const lastRow = element.querySelector<HTMLElement>(
      '.reqore-panel-content > div > .readfirst-row-place:last-child .readfirst-row'
    );
    if (lastRow) {
      expect(getComputedStyle(lastRow).borderBottomLeftRadius).toBe(
        getComputedStyle(frame).borderBottomLeftRadius
      );
    }
  }
};

const expectNoUppercase = (selector: string) => {
  const elements = [...document.querySelectorAll<HTMLElement>(selector)];
  expect(elements.length).toBeGreaterThan(0);
  for (const element of elements) {
    expect(getComputedStyle(element).textTransform).not.toBe('uppercase');
  }
};

/** The color the form sits on: the first ancestor that paints a background. */
const hostColour = (element: HTMLElement): number[] => {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const [r, g, b, alpha = 1] = (
      getComputedStyle(node).backgroundColor.match(/[\d.]+/g) || []
    ).map(Number);
    if (alpha > 0) {
      return [r, g, b];
    }
  }
  return [];
};

/** The pinned toolbar is glass in its host's own color, not nothing: rows and a
 *  box header leaving its box scroll UNDER it rather than through the meter and the
 *  search. Nearly opaque, and the host's color, so at rest it draws no band. */
const expectToolbarGlassOverHost = () => {
  const toolbar = document
    .querySelector('.options-readfirst-toolbar')!
    .closest<HTMLElement>('.reqore-panel-title')!;
  const glass = getComputedStyle(toolbar);
  /* Reqore pins a header only while its panel is clearly taller than its scroller
     (reqore#715), and says so in `data-pins-header`; a form this short scrolls away with its toolbar.
     A Reqore that does not say pins every header. */
  if (toolbar.getAttribute('data-pins-header') !== 'false') {
    expect(glass.position).toBe('sticky');
  }
  const [r, g, b, alpha = 1] = (glass.backgroundColor.match(/[\d.]+/g) || []).map(Number);
  expect(alpha).toBeGreaterThanOrEqual(0.85);
  expect(hostColour(toolbar)).toEqual([r, g, b]);
};

/** No status dot on a row that is filled and fine. */
const expectNoDot = (field: string) => {
  expect(row(field)).toBeTruthy();
  expect(row(field)!.querySelector('.options-readfirst-status-dot')).toBeNull();
};

/* --------------------------------------------------------------------------
 * Stories
 * ------------------------------------------------------------------------ */

export const ClassicLook: Story = {
  args: {
    appearance: 'classic',
  },
  parameters: {
    docs: {
      description: {
        story:
          '`appearance="classic"` over a filled workflow form, for comparison with **Calm**: tinted Set box, a green Ready and meter, a green dot on every filled row, upper-case group labels and a red/green Yes/No chip. Only a form that asks for it looks like this.',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    // The classic look is the one asked for: the tinted box and its count tag.
    await waitFor(() => expect(box('set')).toBeTruthy());
    expect(box('set')!.querySelector('.reqore-panel-title .reqore-tag')).toBeTruthy();
    expect(row('display_name')!.querySelector('.options-readfirst-status-dot')).toBeTruthy();
    expectBoxTitlesClearTheirCorners({ calm: false });
    expectBoxesHaveOneLeftEdge();
  },
};

export const Calm: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The default appearance (calm) over the same filled form, with no `appearance` passed: each section’s heading is on the page, 15px semibold gray with a quiet count, over its card on the theme’s panel surface; in the card a group is a small gray label and the rows are split by hairlines, names 14px gray beside 14px values, help text on the panel surface, no dot on a healthy row, a quiet ⋯ at the end of every row, No as a word, under the filter one gray line, "Everything required is set", with no meter and no percentage; and the folded Optional section says what it holds in its card’s place, "Author and SLA Threshold", as the quiet last row a capped section ends with.',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    await waitFor(() => expect(box('set')).toBeTruthy());

    // Sections are calm panels — no green tint, no recessed Optional box.
    expectCalmSection(box('set'));
    expectCalmSection(box('optional'));
    // …with the theme's corner, their titles clear of it and on their rows' left edge.
    expectBoxTitlesClearTheirCorners({ calm: true });
    expectBoxesHaveOneLeftEdge({ calm: true });
    // every section is drawn alike: none recessed
    expect(getComputedStyle(box('optional')!).backgroundColor).toBe(
      getComputedStyle(box('set')!).backgroundColor
    );
    // Folded, Optional says what it holds in its card's place, its fields' names on one line, as the row a capped
    // section ends with: its words start where the rows' names do. An open section shows no such line.
    const holds = foldedLine('optional')!;
    expect(holds.classList).toContain('readfirst-more-row');
    expect(holds.textContent).toBe('Author and SLA Threshold');
    // with no chevron of its own: its heading's, just above it, says it opens
    expect(holds.querySelector('.readfirst-more-chevron')).toBeNull();
    const words = holds.firstElementChild!.getBoundingClientRect();
    expect(
      Math.abs(
        words.left -
          row('display_name')!.querySelector('.options-readfirst-label-text')!.getBoundingClientRect().left
      )
    ).toBeLessThanOrEqual(1);
    expect(words.height).toBeLessThan(24);
    expect(foldedLine('set')).toBeNull();

    // Rows are split by one full-width hairline each, and there is no gap
    // between them.
    const rows = [...box('set')!.querySelectorAll<HTMLElement>('.readfirst-row')];
    expect(rows.length).toBeGreaterThan(4);
    const second = rows[2];
    expect(Number.parseFloat(getComputedStyle(second).borderTopWidth)).toBe(1);

    // Sentence case everywhere, gray labels.
    expectNoUppercase('.options-readfirst-group-label');
    expect(document.querySelector('.options-readfirst-group-label')?.textContent).toBe('Resources');
    const label = row('display_name')!.querySelector<HTMLElement>('.options-readfirst-label-text')!;
    const value = row('display_name')!.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
    expect(getComputedStyle(label).color).not.toBe(getComputedStyle(value).color);

    // Three heading levels, three looks: the section's heading on the page (15px semibold, checked with the
    // section), a group's 12px gray label in the card, and the fields' names, 14px regular gray, beside 14px values.
    const heading = document.querySelector<HTMLElement>('.options-readfirst-group-label')!;
    expect(getComputedStyle(heading).fontSize).toBe('12px');
    expect(isGrey(getComputedStyle(heading).color)).toBe(true);
    const nameRun = label.closest<HTMLElement>('.options-readfirst-label-block > *')!;
    expect(getComputedStyle(nameRun).fontSize).toBe('14px');
    expect(getComputedStyle(nameRun).fontWeight).toBe('400');
    expect(isGrey(getComputedStyle(label).color)).toBe(true);
    expect(getComputedStyle(value).fontSize).toBe('14px');

    // In the card, its group headings and its rows' labels start on one left edge (the section's heading is on the
    // card's own edge, outside it: `expectBoxesHaveOneLeftEdge`).
    expect(
      Math.abs(
        heading.getBoundingClientRect().left +
          Number.parseFloat(getComputedStyle(heading).paddingLeft) -
          label.getBoundingClientRect().left
      )
    ).toBeLessThanOrEqual(1);

    // No dot on a filled row, no asterisk on a required one: its help `?` is the only mark it carries, and its ⋯,
    // always there, the one control beside it.
    expectNoDot('display_name');
    expectNoDot('version');
    expect(row('display_name')!.querySelector('.options-readfirst-required')).toBeNull();
    expect(row('display_name')!.querySelector('.options-readfirst-field-menu')).toBeVisible();
    expect(
      [...row('display_name')!.querySelectorAll('svg')].filter(
        (svg) => !svg.closest('.options-readfirst-help, .options-readfirst-field-menu')
      ).length
    ).toBe(0);

    // A note that only informs is a grey line under the value: not blue, and no box.
    const note = row('lang')!.querySelector<HTMLElement>(
      '.options-readfirst-info-panel .options-field-message-line'
    )!;
    expect(note).toBeTruthy();
    expect(note.dataset.intent).toBe('note');
    expect(isGrey(getComputedStyle(note).color)).toBe(true);
    expect(getComputedStyle(note).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(note).borderTopStyle).toBe('none');

    // Yes/No is a word, not a colored chip.
    expect(row('remote')!.textContent).toContain('No');
    expect(row('remote')!.querySelector('.reqore-tag')).toBeNull();

    // The readiness line, under the filter: one gray sentence, no meter and no percentage.
    const status = document.querySelector<HTMLElement>('.options-readfirst-status')!;
    expect(status.textContent).toBe('Everything required is set');
    expect(isGrey(getComputedStyle(status).color)).toBe(true);
    expect(getComputedStyle(status).fontSize).toBe('14px');
    expect(document.querySelector('.options-readfirst-completion-bar')).toBeNull();
    expect(document.querySelector('.options-readfirst-pct')).toBeNull();
    const filter = document.querySelector<HTMLElement>('.options-readfirst-search')!;
    expect(status.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      filter.getBoundingClientRect().bottom
    );

    expectToolbarGlassOverHost();
  },
};

export const CalmNeedsAttention: Story = {
  args: {
    value: newFormValue,
    // After a submit attempt: every empty required field is now a fault. A form nobody
    // has been to yet reads "To fill in" instead (CalmNewForm).
    revealRequired: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'A form after a submit attempt (`revealRequired`) in the calm look: the Needs attention section carries one amber dot and a word, each empty required field says **Required · add a value** in amber where its value would be (no red asterisk, no red message), and the readiness line under the filter reads "3 need attention → · 1 of 4 set", only the link amber. Opening a required field shows the same words under the editor as plain amber text.',
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(box('attention')).toBeTruthy(), { timeout: 10000 });
    expectCalmSection(box('attention'));
    expect(box('attention')!.querySelector('.options-readfirst-group-dot')).toBeTruthy();

    // The missing values are amber words in the value column.
    await waitFor(() =>
      expect(
        [...document.querySelectorAll('.options-readfirst-valuetext')].filter(
          (element) => element.textContent === CALM_REQUIRED_LABEL
        ).length
      ).toBe(3)
    );
    await _testsWaitForTextToNotExist('A value is required');
    const word = row('display_name')!.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
    expect(isGrey(getComputedStyle(word).color)).toBe(false);
    expect(getComputedStyle(word).fontStyle).toBe('normal');
    // Amber that can be read: a word, not the theme's fill.
    _testsExpectReadable(word);
    // The amber word is the row's one signal: no dot beside it.
    expectNoDot('display_name');

    // Only the outstanding part of the readiness line is colored, and it says no word for the state.
    const completion = document.querySelector<HTMLElement>('.options-readfirst-completion')!;
    expect(completion.textContent).not.toContain('Incomplete');
    const link = document.querySelector<HTMLElement>('.options-readfirst-attention-link')!;
    expect(link.textContent).toBe('3 need attention →');
    expect(isGrey(getComputedStyle(link).color)).toBe(false);
    const count = [...completion.children].at(-1) as HTMLElement;
    expect(count.textContent).toMatch(/^\d+ of \d+ set$/);
    expect(isGrey(getComputedStyle(count).color)).toBe(true);

    // Inside an open required field the requirement is plain amber text.
    await _testsClickText('Name');
    await waitFor(() =>
      expect(document.querySelector('.options-field-message')?.textContent).toBe(
        CALM_REQUIRED_LABEL
      )
    );
    expect(document.querySelector('.options-field-message')?.closest('.reqore-tag')).toBeNull();
    _testsExpectReadable(document.querySelector<HTMLElement>('.options-field-message')!);
  },
};

export const CalmChoiceUnderItsLabel: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A choice field opened in the calm look: its three choices sit straight under the row’s “Language” label, with no heading of their own — a “Language:” over them only repeated the label beside it.',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    await _testsClickText('Qore');
    // The choices are open…
    await waitFor(() => expect(document.querySelectorAll('.reqore-checkbox').length).toBeGreaterThan(1));
    // …and say nothing the row's label has not.
    expect(document.querySelector('.reqraft-choice-group-heading')).toBeNull();
  },
};

/**
 * A theme with rounder panels, as a host's may be: Reqore pads a title clear of a 14px corner (#715), and pads the content
 * by as much, so the box's title and its rows still share one left edge. On a Reqore without `panel.radius` the box
 * keeps its size's radius and this is the Calm form again.
 */
export const CalmUnderARoundCorner: Story = {
  decorators: [
    (StoryComponent) => (
      <ReqoreUIProvider theme={{ main: '#121212', panel: { radius: 14 } } as never}>
        <StoryComponent />
      </ReqoreUIProvider>
    ),
  ],
  parameters: {
    // Interaction-only: the play assertions are the guard, and the look is the Calm story's.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The calm form in a theme whose panels have a 14px corner: each box’s title starts as far in as Reqore puts it to clear the corner, and its rows start there too, on one left edge. Each box’s rows reach its sides and no further, whatever inset Reqore gives the box.',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    await waitFor(() => expect(box('set')).toBeTruthy());
    expectBoxTitlesClearTheirCorners({ calm: true });
    expectBoxesHaveOneLeftEdge({ calm: true });
    expectBoxRowsMeetTheirEdges();
  },
};

export const CalmRowFocusRing: Story = {
  parameters: {
    // Interaction-only: the look is the Calm story's, with a ring on one row.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'The calm form with a filled row that has no problem reached by the keyboard: it draws the one focus ring every control draws, the text color at 0.7, inside its edge. It drew it in the warning amber, which says a field needs a look, so a good row read as a fault (admin portal).',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    const target = await waitFor(() => {
      const element = row('display_name');
      expect(element).toBeTruthy();
      return element!;
    });

    target.focus();
    await waitFor(() => expect(getComputedStyle(target).outlineStyle).toBe('solid'));
    const ring = getComputedStyle(target).outlineColor;
    expect(isAmber(ring), `the ring is ${ring}`).toBe(false);
    // The text color at 0.7: a light gray on this dark theme, as every Reqore control draws it.
    const [r, g, b, alpha = 1] = (ring.match(/[\d.]+/g) || []).map(Number);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(8);
    expect(alpha).toBeCloseTo(0.7, 2);
  },
};

export const CalmReadOnly: Story = {
  args: {
    readOnly: true,
    value: { ...filledValue, version: { type: 'string', value: '' } },
  },
  parameters: {
    docs: {
      description: {
        story:
          'The calm look in read mode: one list of label/value rows split by hairlines, flush with the host’s edge and with no card of its own (a read view usually sits in one already); an unset required value reads **Required · not set**, because a reader cannot add it.',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    expect(document.querySelector('.options-readfirst-group')).toBeNull();
    const first = document.querySelector<HTMLElement>('.readfirst-read-list > *')!;
    expect(Number.parseFloat(getComputedStyle(first).borderTopWidth)).toBe(0);
    expect(Number.parseFloat(getComputedStyle(row('display_name')!).borderTopWidth)).toBe(1);
    expect(document.querySelectorAll('.options-readfirst-status-dot').length).toBe(0);
    expect(row('version')!.textContent).toContain(CALM_REQUIRED_READ_LABEL);
    expect(row('remote')!.querySelector('.reqore-tag')).toBeNull();
  },
};

export const CalmNewForm: Story = {
  args: {
    value: newFormValue,
  },
  parameters: {
    docs: {
      description: {
        story:
          `A brand-new form in the calm look. Each empty required field says **Required · add a value** in amber from the start (under its editor too, while it is open for typing), so it never reads as a value; but a new form is not already wrong, so the section reads **To fill in**, with no dot, and the readiness line says "3 to fill in". Opening a required field and leaving it empty makes it a fault: the section becomes **Needs attention**, with its amber dot, and the readiness line counts the section in the same words, "3 need attention".`,
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(box('attention')).toBeTruthy(), { timeout: 10000 });
    const heading = () => box('attention')!.querySelector('.reqore-panel-title')!.textContent ?? '';
    expect(heading()).toContain('To fill in');
    // a new form is not already wrong: the one amber dot is Needs attention's
    expect(box('attention')!.querySelector('.options-readfirst-group-dot')).toBeNull();
    const word = () =>
      row('display_name')!.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
    await waitFor(() => expect(word().textContent).toBe(CALM_REQUIRED_LABEL));
    // amber from the start: an empty required field is never drawn like a value
    expect(isAmber(getComputedStyle(word()).color)).toBe(true);
    const link = document.querySelector<HTMLElement>('.options-readfirst-attention-link')!;
    expect(link.textContent).toContain('to fill in');
    expect(isAmber(getComputedStyle(link).color)).toBe(false);

    // Open Name: the line under its editor says what it needs, in the same amber; the
    // section still reads "To fill in" (an open field is not yet a left one).
    await _testsClickText('Name');
    const openMessage = await waitFor(() => {
      // An open row is no longer a read-first row, so it is found by its field alone.
      const found = Array.from(
        document.querySelectorAll<HTMLElement>('[data-field="display_name"] .options-field-message')
      ).find((el) => el.textContent === CALM_REQUIRED_LABEL);
      expect(found).toBeTruthy();
      return found!;
    });
    expect(isAmber(getComputedStyle(openMessage).color)).toBe(true);
    expect(heading()).toContain('To fill in');

    // Then open another field: Name has been visited and left empty.
    await _testsClickText('Version');
    await waitFor(() => expect(heading()).toContain('Needs attention'));
    // The visited field is a fault, so the section reads Needs attention, and the line counts it in the same words:
    // all three of its fields, not "1 need attention · 2 to fill in" under a heading that says otherwise.
    const line = document.querySelector<HTMLElement>('.options-readfirst-completion')!.textContent;
    expect(line).toMatch(/^3 need attention →/);
    expect(line).not.toContain('to fill in');
    expect(box('attention')!.querySelector('.options-readfirst-group-dot')).toBeTruthy();
    await waitFor(() => expect(isAmber(getComputedStyle(word()).color)).toBe(true));
  },
};

export const CalmSetAndOptionalEmpty: Story = {
  args: {
    value: {
      ...newFormValue,
      display_name: { type: 'string', value: 'Supplier Payment Release' },
    },
  },
  parameters: {
    docs: {
      description: {
        story: `The calm look beside the amber of an empty required field: a set value (Name) is drawn in the value color, and an empty optional field keeps its muted dash.`,
      },
    },
  },
  play: async () => {
    const valueOf = (field: string) =>
      row(field)?.querySelector<HTMLElement>('.options-readfirst-valuetext');
    await waitFor(() => expect(valueOf('display_name')?.textContent).toBe('Supplier Payment Release'), {
      timeout: 10000,
    });
    expect(isAmber(getComputedStyle(valueOf('display_name')!).color)).toBe(false);
    // an empty required one beside it is amber
    expect(isAmber(getComputedStyle(valueOf('desc')!).color)).toBe(true);
    // an empty optional one, opened from its section, keeps a muted dash with no dot
    const optional = box('optional');
    if (optional) {
      const empties = [...optional.querySelectorAll<HTMLElement>('.readfirst-row')].filter(
        (element) => !element.querySelector('.options-readfirst-valuetext')?.textContent?.trim().length ||
          element.querySelector('.options-readfirst-valuetext')?.textContent?.trim() === '—'
      );
      for (const empty of empties) {
        const text = empty.querySelector<HTMLElement>('.options-readfirst-valuetext');
        if (text) expect(isAmber(getComputedStyle(text).color)).toBe(false);
      }
    }
  },
};

export const CalmFoldedSectionOpensFromItsLine: Story = {
  parameters: {
    // Interaction-only: the play is the guard; `Calm` pictures a folded section's line and `Calm Set And Optional
    // Empty` an open Optional of empty rows.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders the calm form with Optional folded. Folding Set at its heading leaves a line naming four of its fields and counting the rest; pressing Optional’s line opens Optional and leaves Set folded, and pressing Set’s line opens Set again.',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    await waitFor(() => expect(foldedLine('optional')).toBeTruthy());
    // folded at its heading, Set says what it holds: past five names, four and how many more
    await userEvent.click(box('set')!.querySelector<HTMLElement>('.reqore-panel-title')!);
    await waitFor(() =>
      expect(foldedLine('set')?.textContent).toBe(
        'Internal Name, Name, Description, Version and 6 more'
      )
    );
    // Optional's line opens Optional, and only it: what the reader folded stays folded
    await userEvent.click(foldedLine('optional')!);
    await waitFor(() => expect(row('author')).toBeTruthy());
    expect(foldedLine('optional')).toBeNull();
    expect(foldedLine('set')).toBeTruthy();
    // and Set's line opens Set, with Optional still open
    await userEvent.click(foldedLine('set')!);
    await waitFor(() => expect(row('display_name')).toBeTruthy());
    expect(foldedLine('set')).toBeNull();
    expect(row('author')).toBeTruthy();
  },
};

const kindChoices = Array.from({ length: 12 }, (_, index) => ({
  value: { type: 'string', value: `kind-${index + 1}` },
  display_name: `Kind ${index + 1}`,
}));

/** No readiness line, no meter, no search and no sections: only the rows. */
const expectPlainForm = () => {
  expect(document.querySelector('.options-readfirst-completion')).toBeNull();
  expect(document.querySelector('.options-readfirst-toolbar')).toBeNull();
  expect(document.querySelector('.options-readfirst-group')).toBeNull();
};

export const CalmOneFieldIsPlain: Story = {
  args: {
    options: {
      kind: {
        type: 'string',
        display_name: 'Kind',
        required: true,
        allowed_values: kindChoices,
        short_desc: 'What this step does.',
      },
    } as unknown as IFormEngineProps['options'],
    groups: undefined,
    value: {},
  },
  parameters: {
    docs: {
      description: {
        story: `A calm form of one field: no readiness line, meter or search and no "To fill in" section, only the field with its label, whose empty value says "Required · add a value" in amber.`,
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(row('kind')).toBeTruthy(), { timeout: 10000 });
    expectPlainForm();
    const word = row('kind')!.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
    expect(word.textContent).toBe(CALM_REQUIRED_LABEL);
    expect(isAmber(getComputedStyle(word).color)).toBe(true);
  },
};

export const CalmThreeFieldsArePlain: Story = {
  args: {
    options: {
      display_name: options.display_name,
      desc: options.desc,
      author: options.author,
    } as unknown as IFormEngineProps['options'],
    groups: undefined,
    compactPlainUpTo: 4,
    value: { display_name: { type: 'string', value: 'Supplier Payment Release' } },
  },
  parameters: {
    docs: {
      description: {
        story: `A calm form of three fields whose host draws forms of up to four fields plainly (\`compactPlainUpTo={4}\`; the default is one field) renders plainly: the three rows one under another with their labels, the set Name in the value color, and the empty required Description in amber (the optional Author stays to add, as on a nested form); no readiness line, search or sections. A larger form (the other stories here) keeps them.`,
      },
    },
  },
  play: async () => {
    await waitFor(() => expect(row('desc')).toBeTruthy(), { timeout: 10000 });
    expectPlainForm();
    expect(row('display_name')).toBeTruthy();
    const desc = row('desc')!.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
    expect(isAmber(getComputedStyle(desc).color)).toBe(true);
  },
};

export const CalmPlainFormSaysADefaultOnce: Story = {
  args: {
    options: {
      display_name: options.display_name,
      desc: options.desc,
      enabled: {
        type: 'bool',
        display_name: 'Enabled',
        required: true,
        default_value: { type: 'bool', value: true },
      },
    } as unknown as IFormEngineProps['options'],
    groups: undefined,
    compactPlainUpTo: 4,
    value: { display_name: { type: 'string', value: 'Supplier Payment Release' } },
  },
  parameters: {
    docs: {
      description: {
        story: `A plain calm form (\`compactPlainUpTo={4}\`) of three fields, one a yes / no still at its default: all three are rows, the yes / no showing its value like any field, said once and nowhere else.`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(row('desc')).toBeTruthy(), { timeout: 10000 });
    expectPlainForm();
    await waitFor(() => expect(row('enabled'), 'the default is a row like any field').toBeTruthy());
    expect(canvasElement.querySelector('[data-field-default]'), 'and nothing else says it').toBeNull();
    expect(
      [...canvasElement.querySelectorAll('[data-field]')].map((el) => el.getAttribute('data-field'))
    ).toEqual(['display_name', 'desc', 'enabled']);
  },
};

/** A plain form's rows: their words on the form's own edge, their band 12px out into the host's margin. */
const PLAIN_EDGE_ARGS: Partial<IFormEngineProps> = {
  options: {
    display_name: options.display_name,
    desc: options.desc,
    author: options.author,
  } as unknown as IFormEngineProps['options'],
  groups: undefined,
  compactPlainUpTo: 4,
  value: {
    display_name: { type: 'string', value: 'Supplier Payment Release' },
    author: { type: 'string', value: 'Finance operations' },
  } as never,
};

/** How far a plain form's row band reaches past the form's edge: into the host's margin, which is at least this. */
const PLAIN_BLEED_PX = 12;

/** The host's content edges: where the form it holds starts and ends. */
const hostEdge = (canvasElement: HTMLElement) => {
  const host = canvasElement.querySelector<HTMLElement>('.appearance-host')!;
  const bounds = host.getBoundingClientRect();
  const style = getComputedStyle(host);
  return {
    left: bounds.left + parseFloat(style.paddingLeft),
    right: bounds.right - parseFloat(style.paddingRight),
  };
};

const expectRowsOnTheFormsEdge = async (canvasElement: HTMLElement) => {
  await waitFor(() => expect(row('author')).toBeTruthy(), { timeout: 10000 });
  expectPlainForm();
  const edge = hostEdge(canvasElement);
  for (const field of ['display_name', 'desc', 'author']) {
    const label = row(field)!.querySelector<HTMLElement>('.options-readfirst-label-text')!;
    expect(label.getBoundingClientRect().left - edge.left, `${field}: its name on the form's edge`).toBeCloseTo(0, 0);
    const band = row(field)!.getBoundingClientRect();
    expect(edge.left - band.left, `${field}: its band reaches out on the left`).toBeCloseTo(PLAIN_BLEED_PX, 0);
    expect(band.right - edge.right, `${field}: and on the right`).toBeCloseTo(PLAIN_BLEED_PX, 0);
    const menu = row(field)!.querySelector<HTMLElement>('.options-readfirst-field-menu-slot');
    if (menu) {
      expect(edge.right - menu.getBoundingClientRect().right, `${field}: its ⋯ on the form's edge`).toBeCloseTo(0, 0);
    }
  }
  return edge;
};

export const CalmPlainFormSitsOnItsEdge: Story = {
  args: PLAIN_EDGE_ARGS,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a plain calm form of three fields, drawn without a section box. Its rows’ names start where the form starts, on its host’s content edge, and each ⋯ ends on the right edge; the hovered Name row’s band reaches 12px past both edges, into the host’s margin.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const edge = await expectRowsOnTheFormsEdge(canvasElement);
    // the band is drawn out there, not clipped at the form's edge
    await userEvent.hover(row('display_name')!.querySelector<HTMLElement>('.options-readfirst-label-text')!);
    const band = row('display_name')!.getBoundingClientRect();
    const middle = band.top + band.height / 2;
    expect(document.elementFromPoint(edge.left - PLAIN_BLEED_PX / 2, middle)?.closest('.readfirst-row')).toBe(
      row('display_name')
    );
    expect(document.elementFromPoint(edge.right + PLAIN_BLEED_PX / 2, middle)?.closest('.readfirst-row')).toBe(
      row('display_name')
    );
  },
};

export const CalmPlainFormSitsOnItsEdgeOnAPhone: Story = {
  args: PLAIN_EDGE_ARGS,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The plain three-field form on a phone (390px): each row’s name starts on the form’s left edge and its ⋯ ends on the right edge, and nothing runs off the screen.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async () => {
      await waitFor(() => expect(canvasElement.querySelector('.readfirst-narrow')).toBeTruthy(), {
        timeout: 10000,
      });
      await expectRowsOnTheFormsEdge(canvasElement);
      await waitFor(() =>
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          document.documentElement.clientWidth
        )
      );
    });
  },
};

const deliveryNote = 'More choices appear after a value is entered.';
const conditionalNote = 'Use the dispatch desk address for this label.';
const guidedOptions: Record<
  string,
  TAppearanceField & { validation_regex?: string; validation_regex_desc?: string }
> = {
  title: {
    type: 'string',
    display_name: 'Title',
    required: true,
    group: 'info',
    validation_regex: '^D',
    validation_regex_desc: 'A title beginning with D',
    short_desc: 'The name printed on the label.',
  },
  address: {
    type: 'long-string',
    display_name: 'Address',
    required: true,
    group: 'other',
    short_desc: 'The destination for deliveries.',
    messages: [
      { intent: 'info', content: deliveryNote },
      { intent: 'info', content: conditionalNote, when: ['title=Dispatch'] },
    ],
  },
};

/**
 * The required editors a new form opens together. `beside`: at a width with a label column, each name sits in it,
 * its editor beside it on the name's line and its ⋯ at the end, its description under the editor across the
 * row; otherwise (a phone) the name, its description and its editor stack. Nothing beside a name closes its field:
 * Cancel and Done are under the one field being worked in, so at most one of them has them.
 */
const checkOpenEditors = async (canvas: HTMLElement, { beside }: { beside: boolean }) => {
  const card = (name: string) =>
    canvas.querySelector<HTMLElement>(`.options-readfirst-card[data-field="${name}"]`)!;
  await waitFor(() => expect(card('address')).toBeVisible());
  const bounds = (element: Element) => element.getBoundingClientRect();
  const center = (element: Element) => bounds(element).top + bounds(element).height / 2;
  const labels = ['title', 'address'].map((name) => {
    const header = card(name).querySelector(':scope > .options-readfirst-card-header')!;
    const label = header.querySelector('.options-readfirst-card-label')!;
    const description = header.querySelector('.options-readfirst-card-desc')!;
    const collapse = header.querySelector('.options-readfirst-field-menu')!;
    expect(collapse).toBeVisible();
    expect(header.querySelector('.options-readfirst-done, .options-readfirst-cancel')).toBeNull();
    expect(card(name).textContent).toContain('Required');
    const input = within(card(name)).getByRole('textbox');
    expect(bounds(description).left).toBeCloseTo(bounds(label).left, 0);
    if (beside) {
      // the name's words, not its cell: the cell reaches down to the editor's first line
      const words = label.querySelector('.options-readfirst-label-text')!;
      expect(bounds(input).left).toBeGreaterThanOrEqual(bounds(label).right);
      expect(Math.abs(center(input) - center(words))).toBeLessThanOrEqual(2);
      expect(Math.abs(center(collapse) - center(words))).toBeLessThanOrEqual(2);
      expect(bounds(description).top).toBeGreaterThanOrEqual(bounds(input).bottom);
    } else {
      expect(bounds(description).top).toBeGreaterThanOrEqual(bounds(label).bottom);
      expect(bounds(input).top).toBeGreaterThanOrEqual(bounds(description).bottom);
      expect(Math.abs(center(collapse) - center(label))).toBeLessThanOrEqual(1);
    }
    return {
      left: bounds(label).left,
      inputLeft: bounds(input).left,
      opacity: getComputedStyle(description).opacity,
    };
  });
  expect(labels[0]).toEqual(labels[1]);
  expect(canvas.querySelectorAll('.options-readfirst-edit-foot').length).toBeLessThanOrEqual(1);
  expect(canvas.querySelector('.options-readfirst-group-label')).toBeNull();
  expect(canvas.textContent).not.toContain(deliveryNote);
};

export const RequiredEditorsOpenTogether: Story = {
  args: { options: guidedOptions, value: {}, expandRequiredFields: true, expandMode: 'multi' },
  parameters: {
    docs: {
      description: {
        story:
          'A new form opens a short text field and a multiline address together. Each name sits in the label column beside its editor, on the editor’s first line, with its ⋯ at the end of the row and its description under the editor; the two names, help and ⋯ align. Typing in the title puts Cancel and Close field under it and nothing under the address; once the title is valid the button says Done, and Done closes it.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await checkOpenEditors(canvasElement, { beside: true });
    const name = canvasElement.querySelector<HTMLElement>('[data-field="title"]')!;
    const input = within(name).getByRole('textbox');
    const done = () => name.querySelector<HTMLElement>('.options-readfirst-edit-foot .options-readfirst-done');
    await userEvent.type(input, 'x');
    await waitFor(() => expect(name.textContent).toContain('A title beginning with D'));
    // the field being worked in ends with Cancel and a close that is not yet Done; the address carries neither
    await waitFor(() => expect(done()).toHaveTextContent('Close field'));
    expect(name.querySelector('.options-readfirst-edit-foot .options-readfirst-cancel')).toHaveTextContent('Cancel');
    expect(canvasElement.querySelector('[data-field="address"] .options-readfirst-edit-foot')).toBeNull();
    // under the editor and its description, at the value column's end
    const foot = name.querySelector('.options-readfirst-edit-foot')!.getBoundingClientRect();
    expect(foot.top).toBeGreaterThanOrEqual(input.getBoundingClientRect().bottom);
    const valueColumn = name.querySelector('.options-readfirst-card-body')!.getBoundingClientRect();
    expect(Math.abs(foot.right - valueColumn.right)).toBeLessThanOrEqual(1);
    expect(foot.left).toBeGreaterThanOrEqual(valueColumn.left - 1);
    await userEvent.clear(input);
    await userEvent.type(input, 'Dispatch');
    await waitFor(() => expect(done()).toHaveTextContent('Done'));
    await _testsWaitForText(conditionalNote);
    await userEvent.click(done()!);
    await waitFor(() =>
      expect(
        canvasElement.querySelector('[data-field="title"] .options-readfirst-card-header')
      ).toBeNull()
    );
    expect(
      canvasElement.querySelector('[data-field="address"] .options-readfirst-card-header')
    ).toBeVisible();
  },
};

export const RequiredEditorsOnAPhone: Story = {
  args: RequiredEditorsOpenTogether.args,
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'On a phone each input starts under its name and muted description. Additional documentation is available from the field’s Help button.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await _testsWithViewport(390, 844, async (narrowed) => {
      if (narrowed) {
        await waitFor(() => expect(document.querySelector('.readfirst-narrow')).toBeTruthy());
      }
      await checkOpenEditors(canvasElement, { beside: !narrowed });
      await userEvent.click(
        canvasElement.querySelector('[data-field="address"] .options-readfirst-help')!
      );
      await _testsWaitForText(deliveryNote);
      await userEvent.keyboard('{Escape}');
      await _testsWaitForTextToNotExist(deliveryNote);
    });
  },
};

/** The words of a menu item, as drawn. */
const menuItemWords = (): string[] =>
  [...document.querySelectorAll<HTMLElement>('.reqore-popover-content .reqore-menu-item')].map(
    (item) => item.textContent?.trim() ?? ''
  );

export const OneMenuPerField: Story = {
  args: {
    // Version is set by the server: a locked row, with nothing in its ⋯
    options: { ...options, version: { ...options.version, readonly: true } as TAppearanceField },
    value: { ...filledValue, author: { type: 'string', value: 'Payments team' } },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the calm filled form with Author changed and opened again, its ⋯ open: Edit fullscreen, Clear value, Revert changes and, after a drawn rule, Remove field, the only red item. Every row ends with that one ⋯ and nothing else that acts on the field; Version, set by the server, has nothing in it and shows none, its dot where every other row’s is; the open field ends with Done under its editor.',
      },
    },
  },
  play: async () => {
    await _testsWaitForText('Payments team');
    // every field's row ends with one ⋯, and with no bin, tick or revert beside it; the locked Version has none
    const rows = [...document.querySelectorAll<HTMLElement>('.readfirst-row[data-field]')];
    expect(rows.length).toBeGreaterThan(4);
    for (const element of rows) {
      expect(element.querySelectorAll('.options-readfirst-field-menu')).toHaveLength(
        element.dataset.field === 'version' ? 0 : 1
      );
      expect(
        element.querySelector('.options-readfirst-clear, .options-readfirst-revert, .options-readfirst-done')
      ).toBeNull();
    }
    // and keeps the ⋯'s place, so its dot is at the same x as every other row's
    const dotSlotEnds = rows.map((element) =>
      Math.round(element.querySelector('.options-readfirst-statusdot-slot')!.getBoundingClientRect().right)
    );
    expect(new Set(dotSlotEnds).size).toBe(1);

    // Author changed and closed with Done, then opened again: what the form loaded is now a step back
    await _testsClickText('Payments team');
    const input = await waitFor(() => {
      const open = document.querySelector<HTMLElement>('[data-field="author"].readfirst-row-editing');
      expect(open).toBeTruthy();
      return within(open!).getByRole('textbox');
    });
    await userEvent.clear(input);
    await userEvent.type(input, 'Payments desk');
    const foot = () => document.querySelector<HTMLElement>('[data-field="author"] .options-readfirst-edit-foot');
    // edited since it was opened: Cancel and Done, in words
    await waitFor(() => expect(foot()?.querySelector('.options-readfirst-cancel')).toBeTruthy());
    await userEvent.click(foot()!.querySelector<HTMLElement>('.options-readfirst-done')!);
    await waitFor(() => expect(row('author')?.textContent).toContain('Payments desk'));
    await _testsClickText('Payments desk');
    // opened again, with nothing typed yet: Done alone
    await waitFor(() => expect(foot()?.querySelector('.options-readfirst-done')).toBeTruthy());
    expect(foot()!.querySelector('.options-readfirst-cancel')).toBeNull();

    const menu = document.querySelector<HTMLElement>('[data-field="author"] .options-readfirst-field-menu')!;
    await userEvent.click(menu);
    await waitFor(() =>
      expect(menuItemWords()).toEqual(['Edit fullscreen', 'Clear value', 'Revert changes', 'Remove field'])
    );
    // only Remove field is red: its words are, and Clear value's are not
    const words = (itemClass: string) =>
      document.querySelector<HTMLElement>(`.reqore-popover-content .${itemClass}`)!;
    const redness = (element: HTMLElement) => {
      const [r, g, b] = rgbOf(getComputedStyle(element).color);
      return r - Math.max(g, b);
    };
    expect(redness(words('options-readfirst-remove'))).toBeGreaterThan(40);
    expect(redness(words('options-readfirst-clear'))).toBeLessThan(20);
    // and a rule sets it apart
    const rule = document.querySelector<HTMLElement>('.reqore-popover-content .reqore-menu-divider')!;
    expect(rule).toBeTruthy();
    const ruleBox = rule.getBoundingClientRect();
    expect(ruleBox.top).toBeGreaterThan(words('options-readfirst-revert').getBoundingClientRect().bottom - 1);
    expect(ruleBox.bottom).toBeLessThan(words('options-readfirst-remove').getBoundingClientRect().top + 1);
    // a rule a few pixels tall: without `line` the divider was an empty row about 20px tall
    expect(ruleBox.height).toBeLessThanOrEqual(4);
  },
};

export const CalmOnAPhone: Story = {
  args: {
    value: newFormValue,
  },
  parameters: {
    qlip: { viewport: { width: 390, height: 844 } },
    docs: {
      description: {
        story:
          'The calm look on a 390px phone: the readiness line under the filter wraps where it must, each row stacks its value under its name inside the section, and nothing scrolls sideways.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await _testsWithViewport(390, 844, async (narrowed) => {
      await waitFor(() => expect(box('attention')).toBeTruthy(), { timeout: 10000 });
      if (!narrowed) return;
      await waitFor(() =>
        expect(document.querySelector('.readfirst-narrow')).toBeTruthy()
      );
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth
      );
      // what a row shows stays in its section (a row's band runs to the section's edges, which clip it)
      const section = box('attention')!.getBoundingClientRect();
      for (const element of canvasElement.querySelectorAll<HTMLElement>(
        '.options-readfirst-group .readfirst-row > *'
      )) {
        const rect = element.getBoundingClientRect();
        if (!rect.width) continue;
        expect(rect.left).toBeGreaterThanOrEqual(section.left - 1);
        expect(rect.right).toBeLessThanOrEqual(section.right + 1);
      }
      expectBoxTitlesClearTheirCorners({ calm: true });
      expectBoxesHaveOneLeftEdge({ calm: true });
    });
  },
};

/** A host that paints the panel surface around the form, as a drawer does. */
const PanelSurfaceHost = ({ value, onChange, ...rest }: IFormEngineProps) => {
  const theme = useReqoreTheme();
  const [val, setValue] = useState(value);

  return (
    <div
      className='panel-surface-host'
      style={{ padding: '24px 16px', background: getCalmPanelSurface(theme), minHeight: '100vh' }}
    >
      <FormEngine
        {...rest}
        value={val}
        onChange={(name, next, info) => {
          setValue(next);
          onChange?.(name, next, info);
        }}
      />
    </div>
  );
};

export const CalmOnAPanelSurface: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The calm form inside a host painted in the panel surface, as a drawer is. The pinned toolbar’s glass takes the color of whatever the form sits on, so it draws no band across the drawer at rest.',
      },
    },
  },
  render: (args) => <PanelSurfaceHost {...args} />,
  play: async () => {
    await _testsWaitForText('Supplier Payment Release');
    const host = document.querySelector<HTMLElement>('.panel-surface-host')!;
    // The host really is another color than what is around it…
    expect(hostColour(host)).not.toEqual(hostColour(host.firstElementChild as HTMLElement));
    // …and the toolbar follows the host, not the page.
    expectToolbarGlassOverHost();
  },
};

/** One question with two answers to pick from, or one of the reader's own, as an assistant asks it. */
const conflictOptions: Record<string, IOptionsSchemaArg> = {
  answer: {
    type: 'string',
    display_name: 'Answer',
    required: true,
    allowed_values: [
      {
        display_name: 'Keep the review hold; drop the same-day release rule',
        value: { type: 'string', value: 'option-1' },
        short_desc: 'Payments over the limit are held for review. req-4 is removed.',
      },
      {
        display_name: 'Release within the limit the same day; hold the rest',
        value: { type: 'string', value: 'option-2' },
        short_desc: "Same-day release applies only to payments within the payer's limit.",
      },
    ],
    allowed_values_creatable: true,
  },
};

/** The list of choices, while it is open. */
const openChoices = () => document.querySelector('.reqore-popover-content');

/**
 * A host 190px wide that puts the cursor in its form's first control as soon as the form is there,
 * on the task after it mounts - as an assistant's chat does with a question it asks.
 */
const FocusesItsFirstControl = ({ children }: { children: React.ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      ref.current?.querySelector<HTMLElement>('input:not([disabled])')?.focus();
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div ref={ref} data-narrow-form style={{ width: 190 }}>
      {children}
    </div>
  );
};

/** Whether the narrow form's first row was laid out as a narrow one when it first appeared. */
let firstRowLaidOutNarrow: boolean | undefined;

export const ANarrowFormOpensItsPickerInsideItsRow: Story = {
  /* Watched from before the form renders: the first row's layout is what a control focused as
     the form appears is laid out in, and a later look sees only the layout it settled on. */
  beforeEach: () => {
    firstRowLaidOutNarrow = undefined;
    const observer = new MutationObserver(() => {
      const row = document.querySelector('[data-narrow-form] .readfirst-row');

      if (row && firstRowLaidOutNarrow === undefined) {
        firstRowLaidOutNarrow = !!row.closest('.readfirst-narrow');
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => observer.disconnect();
  },
  args: {
    compact: true,
    options: conflictOptions,
    value: {},
    initialExpandedOptions: ['answer'],
  },
  decorators: [
    (StoryFn) => (
      <FocusesItsFirstControl>
        <StoryFn />
      </FocusesItsFirstControl>
    ),
  ],
  parameters: {
    docs: {
      description: {
        story:
          "A form 190px wide, as a question in a phone's chat is, whose one field is a picker that opens with the form, and which its host focuses as soon as it is there. The form is narrow from the first frame it has a row in, so the picker sits inside its row. The focus alone opens no list; the Down arrow asks for the answers, and the list opens and stays open. A first frame laid out for a wide form - a 220px name column - put the picker past the row's right edge, where an open list was closed as hidden.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const form = () => canvasElement.querySelector('[data-narrow-form]') as HTMLElement;

    // narrow from the first frame it has a row in
    await waitFor(() => expect(firstRowLaidOutNarrow).toBeDefined(), { timeout: 10000 });
    await expect(firstRowLaidOutNarrow).toBe(true);

    // the host's focus lands in the picker, and opens no list by itself
    const picker = () => form().querySelector<HTMLInputElement>('.readfirst-row-editing input');
    await waitFor(() => expect(document.activeElement).toBe(picker()), { timeout: 10000 });
    await expect(openChoices()).toBeNull();

    // the Down arrow asks for the answers
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(openChoices()).toBeTruthy(), { timeout: 10000 });
    // and it stays open: nothing closes it as the form settles
    await new Promise((resolve) => setTimeout(resolve, 500));
    await expect(openChoices()).toBeTruthy();

    const row = form().querySelector('.readfirst-row-editing') as HTMLElement;
    const input = form().querySelector('.readfirst-row-editing input') as HTMLElement;
    const rowBox = row.getBoundingClientRect();
    const inputBox = input.getBoundingClientRect();
    await expect(inputBox.width).toBeGreaterThan(0);
    await expect(inputBox.left).toBeGreaterThanOrEqual(rowBox.left - 1);
    await expect(inputBox.right).toBeLessThanOrEqual(rowBox.right + 1);
  },
};

/** A case's expectations: each a step, an outcome and its checks; each check a field, a check and a value. */
const NESTED_OPTIONS = {
  expectations: {
    type: 'list',
    ui_type: 'list',
    element_type: 'hash',
    display_name: 'What it expects',
    arg_schema: {
      step: { type: 'string', ui_type: 'string', display_name: 'Step' },
      outcome: { type: 'string', ui_type: 'string', display_name: 'Expected to' },
      checks: {
        type: 'list',
        ui_type: 'list',
        element_type: 'hash',
        display_name: 'Checks',
        arg_schema: {
          path: { type: 'string', ui_type: 'string', display_name: 'Field' },
          kind: { type: 'string', ui_type: 'string', display_name: 'Check' },
          expected: { type: 'string', ui_type: 'string', display_name: 'Expected value' },
        },
      },
    },
  },
} as unknown as Record<string, IOptionsSchemaArg>;

const NESTED_VALUE = {
  expectations: {
    type: 'list',
    value: [
      {
        type: 'hash',
        value: {
          step: 'price the order',
          outcome: 'Succeed',
          checks: [
            { path: 'total', kind: 'Greater than', expected: '0' },
            { path: 'status', kind: 'One of', expected: 'priced' },
          ],
        },
      },
    ],
  },
} as unknown as IOptions;

/** The words of the text node of `element` that reads `text` which are drawn across two lines. */
const wordsBrokenIn = (element: Element, text: string): string[] => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.trim() !== text) continue;
    const broken: string[] = [];
    for (const word of node.textContent.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) {
        broken.push(word[0]);
      }
    }
    return broken;
  }
  throw new Error(`No text "${text}" in the row`);
};

export const NestedFormsTakeThePhonesWidth: Story = {
  args: {
    options: NESTED_OPTIONS,
    groups: undefined,
    value: NESTED_VALUE,
    alwaysExpandedOptions: ['expectations'],
  },
  parameters: {
    qlip: { viewport: { width: 380, height: 844 } },
    docs: {
      description: {
        story:
          'Three forms inside one another on a 380px phone: a case expects things of a step, and each expectation holds checks, each check a form of its own. A form inside an open field takes the open card\'s whole width under its heading instead of being inset again at every level, so a check\'s form three levels down starts near the edge of the first, and a label that wraps (Expected value) breaks between its words, never inside one.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await _testsWithViewport(380, 844, async (narrowed) => {
      const checksRow = await waitFor(
        () => {
          const row = canvasElement.querySelector<HTMLElement>(
            '.array-auto-item [data-field="checks"]'
          );
          expect(row).toBeTruthy();
          return row!;
        },
        { timeout: 10000 }
      );
      checksRow.click();
      const expectedRows = await waitFor(
        () => {
          const found = [...canvasElement.querySelectorAll<HTMLElement>('.readfirst-row')].filter(
            (row) =>
              row.getBoundingClientRect().width > 0 &&
              /^Expected value/.test(row.textContent?.trim() ?? '')
          );
          expect(found.length).toBe(2);
          return found;
        },
        { timeout: 10000 }
      );
      if (!narrowed) return;

      const topCard = canvasElement
        .querySelector('.options-readfirst-card')!
        .getBoundingClientRect();
      for (const row of expectedRows) {
        const box = row.getBoundingClientRect();
        // inset at every level, it started 46px in
        await expect(
          box.left - topCard.left,
          'a check three levels down starts near the edge of the first'
        ).toBeLessThanOrEqual(30);
        await expect(
          wordsBrokenIn(row, 'Expected value'),
          'its label breaks between words, never inside one'
        ).toEqual([]);
        // ...also where its column is narrower than a word: \`anywhere\` broke "Expect / ed" in one
        const label = [...row.querySelectorAll('*')].find(
          (element) => element.childElementCount === 0 && element.textContent === 'Expected value'
        )!;
        await expect(getComputedStyle(label).overflowWrap, 'a label never breaks a word it can fit').toBe(
          'break-word'
        );
      }
      // nothing runs off the phone, and no record's box runs out of the card it is in
      await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth
      );
      for (const item of canvasElement.querySelectorAll('.array-auto-item')) {
        await expect(item.getBoundingClientRect().right).toBeLessThanOrEqual(topCard.right + 1);
      }
    });
  },
};

/* --------------------------------------------------------------------------
 * A field message that offers a value, and a name that keeps its line
 * ------------------------------------------------------------------------ */

const NAME_TAKEN = 'Another rule already uses this name. orders-1 is free.';

/** What a taken name gets: the message, and the free name it offers; said only while the field holds the taken one. */
const NAME_TAKEN_MESSAGE: IConditionalFieldMessage = {
  intent: 'danger',
  content: NAME_TAKEN,
  when: ['internal_name=orders'],
  offers: [{ value: 'orders-1', label: 'Use orders-1', icon: 'CheckLine' }],
};

const OFFER_OPTIONS = {
  display_name: { type: 'string', display_name: 'Name', required: true },
  internal_name: {
    type: 'string',
    display_name: 'Internal name',
    short_desc: 'How the API refers to the rule.',
    required: true,
    messages: [NAME_TAKEN_MESSAGE],
  },
} as unknown as IOptionsSchema;

const OFFER_VALUE: IOptions = {
  display_name: { type: 'string', value: 'Orders' },
  internal_name: { type: 'string', value: 'orders' },
};

const OFFER_ARGS: Partial<IFormEngineProps> = {
  options: OFFER_OPTIONS,
  groups: undefined,
  value: OFFER_VALUE,
  expandRequiredFields: true,
  alwaysExpandedOptions: ['internal_name'],
};

const offerRow = (canvasElement: HTMLElement) =>
  canvasElement.querySelector<HTMLElement>('[data-field="internal_name"]')!;

/** The offer: a button inside the message it answers. */
const offerButton = (canvasElement: HTMLElement) =>
  waitFor(
    () => {
      const message = [
        ...offerRow(canvasElement).querySelectorAll<HTMLElement>('.options-field-message-line'),
      ].find(
        (element) => element.textContent?.includes(NAME_TAKEN)
      );
      const button = message?.querySelector<HTMLElement>('.options-message-offer');
      expect(button?.textContent).toContain('Use orders-1');
      return button!;
    },
    { timeout: 10000 }
  );

export const AMessageOffersAValue: Story = {
  args: OFFER_ARGS,
  parameters: {
    docs: {
      description: {
        story:
          'Renders an open Internal name holding a name another rule uses. Its danger message says so and offers the free name as a button under its words, Use orders-1.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const offer = await offerButton(canvasElement);
    await expect(offer).toBeVisible();
  },
};

export const UsingAMessageOfferPutsItsValue: Story = {
  args: OFFER_ARGS,
  parameters: {
    // Interaction-only: the play is the guard; `AMessageOffersAValue` pictures the offer.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders Internal name with the taken name and clicks Use orders-1 under its message: the field holds orders-1, and the message, which was about the taken name, goes.',
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(await offerButton(canvasElement));
    // the form hands the offered value back through onChange, the same as when it is typed
    await waitFor(() => {
      const calls = (args.onChange as ReturnType<typeof fn>).mock.calls;
      const form = calls.at(-1)?.[1] as IOptions | undefined;
      expect(form?.internal_name?.value).toBe('orders-1');
    });
    await _testsWaitForTextToNotExist(NAME_TAKEN);
  },
};

/** Two actions a host puts beside every field, kept as labeled buttons: with them a phone has no room beside a name. */
const WIDE_ACTIONS = [
  { icon: 'MagicLine' as const, label: 'Suggest one', onClick: fn() },
  { icon: 'FileCopyLine' as const, label: 'Copy', onClick: fn() },
];

/** How many lines the text node of `element` that reads `text` is drawn on. */
const linesOf = (element: Element, text: string): number => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.trim() !== text) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
  }
  throw new Error(`No text "${text}" in the row`);
};

export const AMessageOfferAndANameOnAPhone: Story = {
  tags: ['touch'],
  decorators: [withCoarsePointer],
  args: { ...OFFER_ARGS, optionActions: WIDE_ACTIONS, optionActionsCollapse: 'never' },
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The open Internal name on a phone (390px, touch), with two labeled actions beside it that leave no room for its name: the name stays on one line and the actions take the line under it. The danger message keeps its offer, Use orders-1, as a button under its words, not in a menu.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await withTouchScreen(async (touch) => {
      const offer = await offerButton(canvasElement);
      await expect(offer).toBeVisible();
      // the offer is the message's, never one of the row's menu items
      await expect(offer.closest('.options-field-message-line')).toBeTruthy();
      if (!touch.narrowed) return;

      const header = offerRow(canvasElement).querySelector<HTMLElement>('.options-readfirst-card-header')!;
      const label = header.querySelector<HTMLElement>('.options-readfirst-card-label')!;
      const actions = header.lastElementChild as HTMLElement;
      await expect(linesOf(label, 'Internal name'), 'a two-word name is never broken').toBe(1);
      await expect(
        actions.getBoundingClientRect().top,
        'the actions that do not fit beside the name go on the line under it'
      ).toBeGreaterThanOrEqual(label.getBoundingClientRect().bottom - 1);
      await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth
      );
    });
  },
};

/* --------------------------------------------------------------------------
 * Messages under their field
 * ------------------------------------------------------------------------ */

const MESSAGE_OPTIONS = {
  provider: {
    type: 'string',
    display_name: 'Provider',
    messages: [
      { intent: 'warning', title: 'Incomplete', content: 'The factory provider still needs its settings.' },
    ],
  },
  endpoint: {
    type: 'string',
    display_name: 'API endpoint',
    messages: [{ intent: 'danger', title: 'Broken', content: 'This value fails validation upstream.' }],
  },
  legacy_mode: {
    type: 'string',
    display_name: 'Legacy mode',
    messages: [{ intent: 'warning', content: 'Deprecated: move to the new mode before 2026-09.' }],
  },
  timeout: {
    type: 'number',
    display_name: 'Timeout',
    messages: [{ intent: 'info', title: 'Default', content: 'Falls back to 30 seconds when unset.' }],
  },
};

const MESSAGE_ARGS: Partial<IFormEngineProps> = {
  options: MESSAGE_OPTIONS as never,
  groups: undefined,
  value: {
    provider: { type: 'string', value: 'factory' },
    endpoint: { type: 'string', value: 'v1/orders' },
    legacy_mode: { type: 'string', value: 'on' },
    timeout: { type: 'number', value: 30 },
  } as never,
};

/** A row's message line, once its row is drawn. */
const messageLineOf = (field: string) =>
  waitFor(
    () => {
      const line = row(field)?.querySelector<HTMLElement>('.options-field-message-line');
      expect(line).toBeTruthy();
      return line!;
    },
    { timeout: 10000 }
  );

/** Every message is a line under its value: no box, no band, on the value's left edge. */
const expectAMessageUnderItsValue = (field: string, line: HTMLElement) => {
  const value = row(field)!.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
  expect(getComputedStyle(line).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  expect(getComputedStyle(line).borderTopStyle).toBe('none');
  expect(line.getBoundingClientRect().top).toBeGreaterThanOrEqual(value.getBoundingClientRect().bottom - 1);
  expect(Math.abs(line.getBoundingClientRect().left - value.getBoundingClientRect().left)).toBeLessThanOrEqual(2);
};

export const MessagesUnderTheirField: Story = {
  args: MESSAGE_ARGS,
  parameters: {
    docs: {
      description: {
        story:
          'Renders four fields that each carry a message from their schema. Each message is a line under its value, never a colored band: an icon and a status word in the status color (amber **Incomplete**, red **Broken**) with the sentence in gray; a warning with no status word says its sentence in amber; a note is gray, its word and icon too.',
      },
    },
  },
  play: async () => {
    const incomplete = await messageLineOf('provider');
    const broken = await messageLineOf('endpoint');
    const deprecated = await messageLineOf('legacy_mode');
    const note = await messageLineOf('timeout');

    // no band anywhere in the form
    expect(document.querySelector('.options-readfirst-info-panel .reqore-message')).toBeNull();
    for (const [field, line] of [
      ['provider', incomplete],
      ['endpoint', broken],
      ['legacy_mode', deprecated],
      ['timeout', note],
    ] as const) {
      expectAMessageUnderItsValue(field, line);
    }

    const titleOf = (line: HTMLElement) => line.querySelector<HTMLElement>('.options-field-message-title')!;
    const textOf = (line: HTMLElement) => line.querySelector<HTMLElement>('.options-field-message-text')!;
    // the icon's colour is its drawing's (Reqore colours the svg, not the box around it)
    const iconOf = (line: HTMLElement) =>
      line.querySelector<HTMLElement>('.options-field-message-icon svg')!;
    const redness = (element: HTMLElement) => {
      const [r, g, b] = rgbOf(getComputedStyle(element).color);
      return r - Math.max(g, b);
    };

    // a status: its word and its icon in the status colour, bold, and the sentence after it in grey
    expect(titleOf(incomplete).textContent).toBe('Incomplete');
    expect(isAmber(getComputedStyle(titleOf(incomplete)).color)).toBe(true);
    expect(Number(getComputedStyle(titleOf(incomplete)).fontWeight)).toBeGreaterThanOrEqual(600);
    expect(isAmber(getComputedStyle(iconOf(incomplete)).color)).toBe(true);
    expect(isGrey(getComputedStyle(textOf(incomplete)).color)).toBe(true);
    // the sentence starts on the status word's line
    expect(textOf(incomplete).getClientRects()[0].top).toBeLessThan(
      titleOf(incomplete).getBoundingClientRect().bottom
    );
    _testsExpectReadable(titleOf(incomplete));
    _testsExpectReadable(textOf(incomplete));

    expect(titleOf(broken).textContent).toBe('Broken');
    expect(redness(titleOf(broken))).toBeGreaterThan(40);
    expect(redness(iconOf(broken))).toBeGreaterThan(40);
    expect(isGrey(getComputedStyle(textOf(broken)).color)).toBe(true);
    _testsExpectReadable(titleOf(broken));

    // a warning with no status word says its sentence in its colour, with its icon
    expect(deprecated.querySelector('.options-field-message-title')).toBeNull();
    expect(isAmber(getComputedStyle(textOf(deprecated)).color)).toBe(true);
    expect(isAmber(getComputedStyle(iconOf(deprecated)).color)).toBe(true);
    _testsExpectReadable(textOf(deprecated));

    // a note only informs: grey, its word and its icon too
    expect(note.dataset.intent).toBe('note');
    expect(isGrey(getComputedStyle(titleOf(note)).color)).toBe(true);
    expect(getComputedStyle(titleOf(note)).color).toBe(getComputedStyle(textOf(note)).color);
    expect(isGrey(getComputedStyle(textOf(note)).color)).toBe(true);
    expect(isGrey(getComputedStyle(iconOf(note)).color)).toBe(true);
  },
};

export const MessagesUnderTheirFieldOnAPhone: Story = {
  args: MESSAGE_ARGS,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The four field messages on a phone (390px): each stays a line inside its row, wrapping there, and nothing runs off the screen.',
      },
    },
  },
  play: async () => {
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async () => {
      await messageLineOf('provider');
      await waitFor(() =>
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          document.documentElement.clientWidth
        )
      );
      for (const field of ['provider', 'endpoint', 'legacy_mode', 'timeout']) {
        const message = row(field)!.querySelector<HTMLElement>('.options-field-message-line')!;
        expect(message.getBoundingClientRect().right).toBeLessThanOrEqual(
          row(field)!.getBoundingClientRect().right + 1
        );
      }
    });
  },
};

/* --------------------------------------------------------------------------
 * One rhythm: one control height, two widths, the row's type
 * ------------------------------------------------------------------------ */

const RHYTHM_OPTIONS = {
  name: { type: 'string', display_name: 'Name' },
  notes: { type: 'string', ui_type: 'long-string', display_name: 'Notes' },
  port: { type: 'int', display_name: 'Port' },
  starts: { type: 'date', display_name: 'Starts' },
  language: {
    type: 'string',
    display_name: 'Language',
    allowed_values: [
      { value: { type: 'string', value: 'qore' }, display_name: 'Qore' },
      { value: { type: 'string', value: 'python' }, display_name: 'Python' },
    ],
  },
  tint: { type: 'rgbcolor', display_name: 'Tint' },
  payload: { type: 'binary', display_name: 'Payload' },
  connection: {
    type: 'hash',
    display_name: 'Connection',
    arg_schema: {
      host: { type: 'string', display_name: 'Host' },
      port: { type: 'int', display_name: 'Port' },
    },
  },
};

/** The fields the rhythm stories open; the rest stay read rows. */
const RHYTHM_OPEN = ['name', 'notes', 'port', 'starts', 'language', 'tint'];

const RHYTHM_ARGS: Partial<IFormEngineProps> = {
  options: RHYTHM_OPTIONS as never,
  groups: undefined,
  alwaysExpandedOptions: RHYTHM_OPEN,
  value: {
    name: { type: 'string', value: 'Order sync' },
    notes: { type: 'string', value: 'Runs every night after the warehouse export.' },
    port: { type: 'int', value: 5432 },
    starts: { type: 'date', value: '2026-06-09T00:00:00' },
    language: { type: 'string', value: 'python' },
    tint: { type: 'rgbcolor', value: { r: 127, g: 64, b: 152, a: 1 } },
    payload: { type: 'binary', value: 'DEADBEEF' },
    connection: {
      type: 'hash',
      value: { host: { type: 'string', value: 'db.local' }, port: { type: 'int', value: 5432 } },
    },
  } as never,
};

/** An open field: its row, or the card it opens in. */
const openField = (field: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(
    `[data-field="${field}"].readfirst-row-editing, [data-field="${field}"].options-readfirst-card`
  );

/** The controls an open field draws: its inputs, text boxes and choices. */
const controlsOf = (field: string): HTMLElement[] =>
  [
    ...openField(field)!.querySelectorAll<HTMLElement>(
      '.reqore-control.reqore-input, .reqore-control.reqore-textarea, .reqore-checkbox'
    ),
  ].filter((control) => control.getBoundingClientRect().height > 0);

/** Waits for every rhythm field to be open with its controls drawn. */
const rhythmOpen = () =>
  waitFor(
    () => {
      for (const field of RHYTHM_OPEN) {
        expect(openField(field)).toBeTruthy();
        expect(controlsOf(field).length).toBeGreaterThan(0);
      }
    },
    { timeout: 15000 }
  );

/** Every control of every open field (or of `fields`) is one height; a text box grows with its text, never below it. */
const expectOneControlHeight = (height: number, fields = RHYTHM_OPEN) => {
  for (const field of fields) {
    for (const control of controlsOf(field)) {
      const drawn = control.getBoundingClientRect().height;
      if (control.classList.contains('reqore-textarea')) {
        expect(drawn).toBeGreaterThanOrEqual(height - 1);
      } else {
        // give or take its border's pixel
        expect(Math.abs(drawn - height)).toBeLessThanOrEqual(1);
      }
    }
  }
  // a one-line text box is the control height
  expect(Math.abs(controlsOf('name')[0].getBoundingClientRect().height - height)).toBeLessThanOrEqual(1);
};

/**
 * Every field's ⋯ down the form's right-hand column is one mark, read or open, and a hash's keys opened inside their
 * field the same as the field's own: one size, one dot, one ink.
 */
const expectOneFieldMenu = () => {
  const menus = [...document.querySelectorAll<HTMLElement>('.options-readfirst-field-menu')].filter(
    (menu) => menu.getBoundingClientRect().width > 0
  );
  expect(menus.length).toBeGreaterThan(1);
  const look = (menu: HTMLElement) => {
    const icon = menu.querySelector<SVGElement>('svg')!;
    return {
      height: Math.round(menu.getBoundingClientRect().height),
      icon: Math.round(icon.getBoundingClientRect().width),
      ink: getComputedStyle(icon).color,
      opacity: getComputedStyle(menu).opacity,
    };
  };
  const first = look(menus[0]);
  for (const menu of menus) {
    expect(look(menu), `the ⋯ of ${menu.closest('[data-field]')?.getAttribute('data-field')}`).toEqual(first);
  }
  // a read row's ⋯ sets no row's height: it stands in the height the row was drawn for (Reqore's tiny control)
  const readSlots = document.querySelectorAll<HTMLElement>(
    '.options-readfirst-actions-slot.options-readfirst-field-menu-slot'
  );
  expect(readSlots.length).toBeGreaterThan(0);
  readSlots.forEach((slot) => {
    const drawn = slot.getBoundingClientRect();
    expect(drawn.height).toBe(26);
    // its dots on the slot's middle, where the row's words are
    const dots = slot.querySelector('svg')!.getBoundingClientRect();
    expect(Math.abs((dots.top + dots.bottom) / 2 - (drawn.top + drawn.bottom) / 2)).toBeLessThanOrEqual(1);
  });
};

const isMonospace = (element: Element) => /mono|menlo|consolas|courier/i.test(getComputedStyle(element).fontFamily);

/**
 * Two widths: a number and a date are short and text takes the value column. A number's input is at most
 * `SHORT_CONTROL_MAX_WIDTH`; a date is as wide as its words, which end inside its box and before its clear button.
 */
const expectShortControls = () => {
  const columnWidth = controlsOf('name')[0].getBoundingClientRect().width;
  expect(columnWidth).toBeGreaterThan(400);
  for (const field of ['port', 'starts']) {
    expect(controlsOf(field)[0].getBoundingClientRect().width, `${field}: short`).toBeLessThan(
      columnWidth / 2
    );
  }
  expect(controlsOf('port')[0].getBoundingClientRect().width).toBeLessThanOrEqual(
    SHORT_CONTROL_MAX_WIDTH
  );
  const starts = openField('starts')!;
  const box = controlsOf('starts')[0];
  const words = [...starts.querySelectorAll<HTMLElement>('[data-type]')]
    .filter((segment) => segment.getAttribute('data-type') !== 'literal')
    .pop()!
    .getBoundingClientRect().right;
  expect(words, 'the date’s words end inside its box').toBeLessThanOrEqual(
    box.getBoundingClientRect().right - parseFloat(getComputedStyle(box).paddingRight)
  );
  // where the date has a clear of its own (a touch screen's has none: its input opens the calendar, and the field's ⋯
  // clears it)
  const clear = starts.querySelector<HTMLElement>('.reqore-clear-input-button');
  if (clear) {
    expect(words, 'the date’s words end before its clear button').toBeLessThanOrEqual(
      clear.getBoundingClientRect().left
    );
  }
};

export const OneRhythm: Story = {
  args: RHYTHM_ARGS,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a calm form with six fields open and two read. Every open editor is one height (32px): text, a long text, a number, a date, the choices and the color picker’s inputs. A number and a date take a short width (a number at most 200px, a date as wide as its words), text takes the value column; a plain number draws no icon of its own. Labels read at 14px; a binary value reads in the code face, while a hash’s host reads in the row’s own type, its keys starting where the row’s other values do. Every field’s ⋯, read or open, is one size.',
      },
    },
  },
  play: async () => {
    await rhythmOpen();
    expectOneControlHeight(32);
    expectShortControls();
    // a read row's ⋯ is an open row's
    expectOneFieldMenu();
    // a plain number is not money: nothing stands before what is typed (it drew a currency sign)
    expect(
      controlsOf('port')[0].previousElementSibling,
      'an icon before the port’s number'
    ).toBeNull();

    // the row's type: a label at 14px
    for (const field of ['payload', 'connection']) {
      const label = row(field)!.querySelector<HTMLElement>('.options-readfirst-label-text')!;
      expect(getComputedStyle(label).fontSize).toBe('14px');
    }

    // the code face only for a code-like value: the binary, not the host
    const payload = row('payload')!.querySelector<HTMLElement>('.options-readfirst-valuetext')!;
    expect(payload.textContent).toContain('DEADBEEF');
    expect(isMonospace(payload)).toBe(true);
    const host = await waitFor(() => {
      const value = [...document.querySelectorAll<HTMLElement>('.schema-data-view .schema-view-data')].find(
        (element) => element.textContent?.includes('db.local')
      );
      expect(value).toBeTruthy();
      return value!;
    });
    expect(isMonospace(host)).toBe(false);

    // a hash read in its row has no heading of its own (its name is the row's label): its keys start where the
    // row's other values do
    const keys = row('connection')!.querySelector<HTMLElement>('.schema-view-fields')!;
    expect(
      Math.abs(
        (keys.firstElementChild as HTMLElement).getBoundingClientRect().left -
          payload.getBoundingClientRect().left
      )
    ).toBeLessThanOrEqual(1);
  },
};

export const OneRhythmOnAPhone: Story = {
  args: RHYTHM_ARGS,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The same form on a phone (390px): every open editor is Reqore’s normal control height (38px), a finger’s target, and starts at one edge under its name, a long text as the rest; a number and a date take the whole width like every other editor. Every field’s ⋯ is one size, and nothing runs off the screen.',
      },
    },
  },
  play: async () => {
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async () => {
      await rhythmOpen();
      await waitFor(() => expectOneControlHeight(38));
      expectOneFieldMenu();
      // every value starts at one edge under its name: a long text opened as a card as a text box in its row
      expect(
        Math.abs(
          controlsOf('notes')[0].getBoundingClientRect().left -
            controlsOf('name')[0].getBoundingClientRect().left
        )
      ).toBeLessThanOrEqual(1);
      const columnWidth = controlsOf('name')[0].getBoundingClientRect().width;
      for (const field of ['port', 'starts']) {
        expect(
          Math.abs(controlsOf(field)[0].getBoundingClientRect().width - columnWidth)
        ).toBeLessThanOrEqual(40);
      }
      await waitFor(() =>
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          document.documentElement.clientWidth
        )
      );
    });
  },
};

/**
 * Where a finger closes an open field by its name: the run of points down the name's cell, at its start, that land on
 * the name, from the row's top. Its help (?) keeps its own taps.
 */
const nameTapArea = (field: string) => {
  const open = openField(field)!;
  const name = open.querySelector<HTMLElement>('.options-readfirst-label-block > [role="button"]')!;
  const row = open.getBoundingClientRect();
  const x = name.getBoundingClientRect().left + 4;
  let top = Infinity;
  let bottom = -Infinity;
  for (let y = Math.floor(row.top) - 8; y <= Math.ceil(row.bottom) + 8; y++) {
    if (document.elementFromPoint(x, y)?.closest('[role="button"]') === name) {
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  const help = name.querySelector<HTMLElement>('.options-readfirst-help')!.getBoundingClientRect();
  const helpTap = document
    .elementFromPoint((help.left + help.right) / 2, (help.top + help.bottom) / 2)
    ?.closest('.options-readfirst-help');
  expect(helpTap, `the help of ${field} keeps its own taps`).toBeTruthy();
  return {
    top,
    bottom,
    row,
    editor: open.querySelector('.options-readfirst-row-editor')!.getBoundingClientRect(),
  };
};

/** A touch screen as wide as a desktop: a tablet held sideways, a laptop with a touch screen. */
const TOUCH_DESKTOP_VIEWPORT = { width: 1280, height: 800 };

export const OneRhythmOnATouchScreen: Story = {
  tags: ['touch'],
  args: RHYTHM_ARGS,
  decorators: [withCoarsePointer],
  parameters: {
    qlip: { viewport: TOUCH_DESKTOP_VIEWPORT },
    docs: {
      description: {
        story:
          'The same form on a touch screen as wide as a desktop (1280px, a tablet held sideways): every open editor is Reqore’s normal control height (38px), a finger’s target, while the form keeps its label column and a number and a date stay short. An open field’s name, which closes it, is a finger’s target down its row (on a phone, down to its editor). The color picker’s inputs are finger-sized (at least 44px), its stated exception. Every field’s ⋯ is one size, and it, a help ?, a clear × and a section’s fold each take a finger that lands just beside them. Nothing runs off the screen.',
      },
    },
  },
  play: async () => {
    // on a phone the name is above its editor: its tap area is the band from the row's top to the editor, never over it
    await withTouchScreen(async (touch) => {
      await rhythmOpen();
      if (!touch.narrowed) return;
      const tap = nameTapArea('name');
      expect(tap.top).toBeGreaterThanOrEqual(tap.row.top - 0.5);
      expect(tap.bottom).toBeLessThanOrEqual(tap.editor.top + 0.5);
      expect(tap.bottom - tap.top).toBeGreaterThanOrEqual(38);
    });
    await withTouchScreen(async (touch) => {
      await rhythmOpen();
      if (!touch.real) return;

      // a finger's height, every editor but the color picker's
      await waitFor(() =>
        expectOneControlHeight(
          38,
          RHYTHM_OPEN.filter((field) => field !== 'tint')
        )
      );
      // the picker's targets are a finger's, larger than the form's controls (Color.tsx, its stated exception)
      for (const input of controlsOf('tint')) {
        expect(input.getBoundingClientRect().height).toBeGreaterThanOrEqual(TAP_TARGET_PX);
      }
      // a touch screen's date opens its calendar and has no clear of its own (its ⋯ clears it): what it showed for a
      // moment, before the picker knew it was touched, has gone
      await waitFor(() =>
        expect(openField('starts')!.querySelector('.reqore-clear-input-button')).toBeNull()
      );
      // the label column stays: a name beside its editor, on its line, as with a mouse
      const label = openField('name')!
        .querySelector<HTMLElement>('.options-readfirst-label-text')!
        .getBoundingClientRect();
      const input = controlsOf('name')[0].getBoundingClientRect();
      expect(label.right).toBeLessThanOrEqual(input.left);
      expect(label.top).toBeGreaterThanOrEqual(input.top);
      expect(label.bottom).toBeLessThanOrEqual(input.bottom);
      // the name, which closes the field, is a finger's target down its cell, inside its row
      const tap = nameTapArea('name');
      expect(tap.bottom - tap.top).toBeGreaterThanOrEqual(44);
      expect(tap.top).toBeGreaterThanOrEqual(tap.row.top - 0.5);
      expect(tap.bottom).toBeLessThanOrEqual(tap.row.bottom + 0.5);
      expectShortControls();
      expectOneFieldMenu();
      // each small action takes a finger that lands just beside it: a field's ⋯ (beside it on its line: the next
      // row's is stacked under it), its help ?, a clear × (but on its right, where the field's ⋯ stands), and a
      // section's fold
      const menus = [...document.querySelectorAll<HTMLElement>('.options-readfirst-field-menu')];
      expect(menus.length).toBeGreaterThanOrEqual(RHYTHM_OPEN.length);
      menus.forEach((menu) => expectReachedBeside(menu, 'a field’s ⋯', ['left of', 'right of']));
      for (const field of ['name', 'port', 'language']) {
        expectReachedBeside(
          openField(field)!.querySelector<HTMLElement>('.options-readfirst-help')!,
          `the help of ${field}`
        );
      }
      for (const field of ['name', 'port']) {
        expectReachedBeside(
          openField(field)!.querySelector<HTMLElement>('.reqore-clear-input-button')!,
          `the clear of ${field}`,
          ['left of', 'above', 'below']
        );
      }
      // a section's fold is in its heading, which folds it where it is pressed. Right of it is the card's edge, and
      // under it the heading ends: Reqore's panel clips its heading, and the fold's area with it
      const fold = document.querySelector<HTMLElement>('.options-readfirst-group-fold')!;
      expectReachedBeside(
        fold,
        'a section’s fold',
        ['left of', 'above'],
        fold.closest('.reqore-panel-title')!
      );
      await waitFor(() =>
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          document.documentElement.clientWidth
        )
      );
    }, TOUCH_DESKTOP_VIEWPORT);
  },
};

/* --------------------------------------------------------------------------
 * The editors that were their own layouts: markdown, cron, a hash, any
 * ------------------------------------------------------------------------ */

const EDITORS_OPTIONS = {
  readme: { type: 'string', ui_type: 'markdown', display_name: 'Read me' },
  schedule: { type: 'string', ui_type: 'cron', display_name: 'Schedule' },
  endpoint: {
    type: 'hash',
    display_name: 'Endpoint',
    arg_schema: {
      host: { type: 'string', display_name: 'Host' },
      port: { type: 'int', display_name: 'Port' },
      secure: { type: 'bool', display_name: 'Secure' },
    },
  },
  sample: { type: 'any', display_name: 'Sample value' },
};

const EDITORS_OPEN = ['readme', 'schedule', 'endpoint', 'sample'];

const EDITORS_ARGS: Partial<IFormEngineProps> = {
  options: EDITORS_OPTIONS as never,
  groups: undefined,
  alwaysExpandedOptions: EDITORS_OPEN,
  value: {
    readme: { type: 'string', value: '# Order sync\n\nRuns every night after the **warehouse** export.' },
    schedule: { type: 'string', value: '0 0 * * *' },
    endpoint: {
      type: 'hash',
      value: {
        host: { type: 'string', value: 'example.com' },
        port: { type: 'int', value: 443 },
        secure: { type: 'bool', value: true },
      },
    },
    sample: { type: 'string', value: 'hello' },
  } as never,
};

/** Waits for every editor of the story to be open. */
const editorsOpen = () =>
  waitFor(
    () => {
      for (const field of EDITORS_OPEN) {
        expect(openField(field)).toBeTruthy();
      }
    },
    { timeout: 15000 }
  );

/**
 * The four editors at one control height: the markdown switch over its editor, ending where it ends; the cron's
 * five boxes in a line, each under its name, with its reading as a line under them (no band).
 */
const expectEditorsInRhythm = (height: number) => {
  const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1);

  const readme = openField('readme')!;
  const switcher = readme.querySelector<HTMLElement>('[role="radiogroup"]')!.getBoundingClientRect();
  const editor = readme.querySelector<HTMLElement>('textarea')!.getBoundingClientRect();
  near(switcher.height, height);
  expect(switcher.bottom).toBeLessThanOrEqual(editor.top);
  near(switcher.right, editor.right);

  const schedule = openField('schedule')!;
  const names = [...schedule.querySelectorAll<HTMLElement>('.reqraft-cron-part-name')];
  const boxes = [...schedule.querySelectorAll<HTMLElement>('input')];
  expect(names.map((name) => name.textContent)).toEqual(['Minute', 'Hour', 'Day', 'Month', 'Weekday']);
  expect(boxes).toHaveLength(5);
  boxes.forEach((box, index) => {
    const drawn = box.closest<HTMLElement>('.reqore-control')!.getBoundingClientRect();
    near(drawn.height, height);
    // one line, each box under its own name
    near(drawn.top, boxes[0].closest<HTMLElement>('.reqore-control')!.getBoundingClientRect().top);
    expect(names[index].getBoundingClientRect().bottom).toBeLessThanOrEqual(drawn.top);
    near(names[index].getBoundingClientRect().left, drawn.left);
  });
  // every name whole: none is cut to fit its box
  for (const name of names) {
    expect(name.scrollWidth, `${name.textContent}: whole`).toBeLessThanOrEqual(name.clientWidth);
  }
  // the boxes take the field's width, no more; its clear is at the end of the line that reads the schedule
  const cron = schedule.querySelector<HTMLElement>('.reqraft-cron-parts')!.getBoundingClientRect();
  // one edge for every value, an editor opened as a card (the markdown) and one in its row (the cron) alike
  near(editor.left, cron.left);
  near(boxes[0].closest<HTMLElement>('.reqore-control')!.getBoundingClientRect().left, cron.left);
  near(boxes[4].closest<HTMLElement>('.reqore-control')!.getBoundingClientRect().right, cron.right);
  // the names a size smaller where the field is under 300px of its own width (a phone), 11px
  for (const name of names) {
    const fontSize = parseFloat(getComputedStyle(name).fontSize);
    if (cron.width < 300) {
      expect(fontSize, `${name.textContent}: small`).toBe(11);
    } else {
      expect(fontSize, `${name.textContent}: its size`).toBeGreaterThan(11);
    }
  }
  const reading = schedule.querySelector<HTMLElement>('.reqraft-cron-reading')!;
  expect(reading.classList.contains('options-field-message-line')).toBe(true);
  expect(reading.textContent).toMatch(/12:00/);
  const clear = schedule.querySelector<HTMLElement>('.reqraft-cron-clear')!.getBoundingClientRect();
  near(clear.right, cron.right);
  expect(clear.top).toBeGreaterThanOrEqual(boxes[0].getBoundingClientRect().bottom);

  // the hash's keys: their ⋯ are the field's own
  expectOneFieldMenu();
  // the hash's keys: a name column of their own inside the field, every name on one edge, every value on another
  const endpoint = openField('endpoint')!;
  const keyRows = ['host', 'port', 'secure'].map(
    (key) => endpoint.querySelector<HTMLElement>(`[data-field="${key}"]`)!
  );
  const lefts = (selector: string) =>
    keyRows.map((keyRow) => keyRow.querySelector<HTMLElement>(selector)!.getBoundingClientRect().left);
  const nameLefts = lefts('.options-readfirst-label-text');
  const valueLefts = lefts('.options-readfirst-valuetext');
  nameLefts.forEach((left) => near(left, nameLefts[0]));
  valueLefts.forEach((left) => near(left, valueLefts[0]));
  expect(nameLefts[0]).toBeGreaterThanOrEqual(editor.left - 1);
  expect(valueLefts[0]).toBeGreaterThan(nameLefts[0]);
};

export const EditorsKeepTheRhythm: Story = {
  args: EDITORS_ARGS,
  parameters: {
    docs: {
      description: {
        story:
          'Renders a calm form with four editors open that used to have layouts of their own, at one control height (32px). The markdown text has a Write | Preview switch over its editor, ending where the editor ends. The cron schedule is five boxes across the field, each under its name, with what it reads as ("At 12:00 AM") on a line under them and its clear at that line’s end. The hash’s keys sit in a name column of their own, each with a ⋯ the same as the field’s, and the value of any type is written as text.',
      },
    },
  },
  play: async () => {
    await editorsOpen();
    await waitFor(() => expectEditorsInRhythm(32), { timeout: 10000 });
  },
};

export const EditorsKeepTheRhythmOnAPhone: Story = {
  args: EDITORS_ARGS,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'The same four editors on a phone (390px), at Reqore’s normal control height (38px), each starting at one edge under its name: the switch over the markdown editor, the cron’s five boxes still in one line under their whole names (a size smaller), the hash’s keys’ ⋯ the same as the field’s, and nothing runs off the screen.',
      },
    },
  },
  play: async () => {
    await _testsWithViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, async () => {
      await editorsOpen();
      await waitFor(() => expectEditorsInRhythm(38), { timeout: 10000 });
      await waitFor(() =>
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          document.documentElement.clientWidth
        )
      );
    });
  },
};
