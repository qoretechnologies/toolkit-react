// Coverage for FormEngine's remote-fetch layer (`url` / `customUrl` /
// `onOptionsLoaded` / `operatorsUrl`), ported from the host's Options
// (systemOptions.tsx). The IDE has NO tests for these paths — all of its 30
// Options stories pass fixture schemas as props — so this coverage is new,
// written per the team's port-with-tests method.
//
// Server data comes from a `window.fetch` mock installed in `beforeEach`
// (the dpqlMockLsp pattern, REST flavour). Each story uses DISTINCT urls:
// `query()` caches GETs for 5 minutes, so reusing a url across stories would
// serve another story's cached schema.
import { StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';
import { _testsClickButton, sleep } from '../../../stories/Tests/utils';
import { StoryMeta } from '../../../types';
import { FormEngine } from './FormEngine';

// --- fetch mock --------------------------------------------------------------

type TRoutes = Record<string, { status?: number; body: unknown }>;

/** Patch `window.fetch`: serve matching routes, pass everything else through.
 *  Hits are recorded on `window.__mockFetchHits` for play-test assertions. */
const mockFetchRoutes = (routes: TRoutes): (() => void) => {
  const original = window.fetch;
  const hits: Record<string, number> = {};
  (window as any).__mockFetchHits = hits;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr =
      typeof input === 'string' ? input
      : input instanceof URL ? input.toString()
      : input.url;
    const match = Object.keys(routes).find((key) => urlStr.includes(key));
    if (match) {
      hits[match] = (hits[match] ?? 0) + 1;
      const { status = 200, body } = routes[match];
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return original(input as RequestInfo, init);
  };
  return () => {
    window.fetch = original;
  };
};

// --- fixtures ----------------------------------------------------------------

const BASIC_SCHEMA = {
  host: {
    type: 'string',
    display_name: 'Host',
    short_desc: 'The host to connect to',
    required: true,
    preselected: true,
    default_value: 'localhost',
  },
  port: {
    type: 'int',
    display_name: 'Port',
    short_desc: 'The port to connect to',
    preselected: true,
  },
  secure: {
    type: 'bool',
    display_name: 'Secure',
    short_desc: 'Use TLS',
    preselected: true,
    default_value: true,
  },
};

const SEARCH_SCHEMA = {
  hostname: {
    type: 'string',
    display_name: 'Hostname',
    short_desc: 'Field to search by',
    preselected: true,
  },
};

const ALT_SCHEMA = {
  token: {
    type: 'string',
    display_name: 'Token',
    short_desc: 'Auth token',
    required: true,
    preselected: true,
  },
};

// as the server sends its search operators: keyed by name or symbol, each with its name
const OPERATORS_SCHEMA = {
  like: {
    name: 'like',
    display_name: 'like',
    short_desc: 'Returns True if the string matches the SQL LIKE pattern',
  },
  '==': {
    name: '==',
    display_name: 'equals (==)',
    short_desc: 'Returns True if the two arguments are logically equal',
  },
};

const meta = {
  component: FormEngine,
  title: 'Form/Engine/FormEngineRemote',
  // Fetch-mocked and timing-sensitive — skip Chromatic snapshots.
  parameters: { chromatic: { disable: true } },
  args: {
    onChange: fn(),
    onSingleOptionsChange: fn(),
    onDependableOptionChange: fn(),
    onOptionsLoaded: fn(),
    onValidityChange: fn(),
  },
} as StoryMeta<typeof FormEngine>;

export default meta;
type Story = StoryObj<typeof meta>;

const optionCount = () => document.querySelectorAll('.system-option').length;

/**
 * The options schema is fetched from `options/{url}`; preselected defaults are
 * seeded into the value and `onOptionsLoaded` fires with the schema.
 */
export const SchemaFromUrl: Story = {
  args: {
    name: 'remoteBasic',
    url: 'sb-remote/basic',
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `InjectedOptionActions`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine with a url — the options schema is fetched from options/{url}, three fields mount with the preselected localhost default seeded and onOptionsLoaded fires with the fetched schema.',
      },
    },
  },
  async beforeEach() {
    return mockFetchRoutes({ 'options/sb-remote/basic': { body: BASIC_SCHEMA } });
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);

    await waitFor(() => expect(optionCount()).toBe(3), { timeout: 10000 });
    await expect(canvas.getByText('Host')).toBeInTheDocument();
    // The preselected default landed in the seeded value.
    await expect(canvas.getByDisplayValue('localhost')).toBeInTheDocument();
    // The schema callback fired with the fetched schema.
    await expect(args.onOptionsLoaded).toHaveBeenCalledWith(
      expect.objectContaining({ host: expect.objectContaining({ display_name: 'Host' }) })
    );
  },
};

/**
 * `operatorsUrl` fetches the operator schema and enables the per-option
 * operator UI: the operator select plus the sentence that says the comparison.
 */
export const OperatorsFromUrl: Story = {
  args: {
    name: 'remoteSearch',
    url: 'sb-remote/search',
    operatorsUrl: 'sb-remote-operators',
    value: {
      hostname: { type: 'string', value: 'qore', op: ['like'] },
    } as any,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine with both url and operatorsUrl — the operator select resolves the "like" op against the fetched operators, and the sentence Hostname like "qore" appears under the option: its name, the operator\'s name and the value.',
      },
    },
  },
  async beforeEach() {
    return mockFetchRoutes({
      'options/sb-remote/search': { body: SEARCH_SCHEMA },
      'sb-remote-operators': { body: OPERATORS_SCHEMA },
    });
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);

    await waitFor(() => expect(optionCount()).toBe(1), { timeout: 10000 });
    // The operator select resolved 'like' against the fetched schema.
    await waitFor(() => expect(canvas.getAllByText('like').length).toBeGreaterThan(0), {
      timeout: 10000,
    });
    // the comparison in names: the option's, the operator's and the value
    await waitFor(
      () =>
        expect(canvasElement.querySelector('.options-operator-summary')?.textContent).toBe(
          'Hostname like "qore"'
        ),
      { timeout: 10000 }
    );
  },
};

/** A failed schema fetch degrades to an empty form — no crash, no skeleton. */
export const FetchFailure: Story = {
  args: {
    name: 'remoteFail',
    url: 'sb-remote/fail',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine when the schema fetch returns 500 — the skeleton resolves into the "No options available" empty state instead of crashing.',
      },
    },
  },
  async beforeEach() {
    return mockFetchRoutes({
      'options/sb-remote/fail': { status: 500, body: { err: 'boom' } },
    });
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    // The skeleton resolves into the empty-schema warning (no crash).
    await waitFor(() => expect(canvas.getByText('No options available')).toBeInTheDocument(), {
      timeout: 10000,
    });
    await expect(optionCount()).toBe(0);
  },
};

/** Changing `url` clears the value and re-seeds the form from the new schema. */
export const UrlChangeResetsValue: Story = {
  args: {
    name: 'remoteSwitch',
    url: 'sb-remote/first',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine wired to url="first". Clicking the switch button re-points the engine to a different schema — the previous value (localhost) is dropped and the new Token field mounts.',
      },
    },
  },
  render(args) {
    const [url, setUrl] = useState(args.url);
    return (
      <>
        <button data-testid='switch-url' onClick={() => setUrl('sb-remote/second')}>
          switch
        </button>
        <FormEngine {...args} url={url} />
      </>
    );
  },
  async beforeEach() {
    return mockFetchRoutes({
      'options/sb-remote/first': { body: BASIC_SCHEMA },
      'options/sb-remote/second': { body: ALT_SCHEMA },
    });
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);

    await waitFor(() => expect(optionCount()).toBe(3), { timeout: 10000 });
    await expect(canvas.getByDisplayValue('localhost')).toBeInTheDocument();

    await userEvent.click(canvas.getByTestId('switch-url'));

    // The new schema renders and the old value is gone.
    await waitFor(() => expect(canvas.getByText('Token')).toBeInTheDocument(), {
      timeout: 10000,
    });
    await waitFor(() => expect(optionCount()).toBe(1));
    await expect(canvas.queryByDisplayValue('localhost')).not.toBeInTheDocument();
  },
};

/**
 * The `optionActions` seam — per-option injected hover actions, where the IDE
 * renders its `allowAi` AI-assist button. The factory receives the option's
 * name/schema/value (the host's `AiAssistanceAction` context).
 */
export const InjectedOptionActions: Story = {
  args: {
    name: 'optionActionsSeam',
    options: BASIC_SCHEMA as any,
    optionActions: ({ name }) => [
      {
        icon: 'MagicLine',
        className: 'option-ai-assist',
        tooltip: `AI assistance for ${name}`,
        show: 'hover',
        size: 'tiny',
        fixed: true,
      },
    ],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders FormEngine with an optionActions factory that injects a per-option AI-assist button. Hovering an option reveals the injected action next to it.',
      },
    },
  },
  async play() {
    await waitFor(() => expect(optionCount()).toBe(3), { timeout: 10000 });

    await userEvent.hover(document.querySelectorAll('.system-option')[0]);
    await waitFor(
      () => expect(document.querySelector('.option-ai-assist')).toBeInTheDocument(),
      { timeout: 10000 }
    );
  },
};

/**
 * The same injected actions seam must also work in compact/read-first mode. The
 * IDE uses this path for option-based forms and relies on the action slot for
 * small per-field Qonsole controls.
 */
export const InjectedCompactOptionActions: Story = {
  args: {
    name: 'compactOptionActionsSeam',
    compact: true,
    options: BASIC_SCHEMA as any,
    optionActions: ({ name }) => [
      {
        icon: 'MagicLine',
        className: 'option-compact-ai-assist',
        tooltip: `AI assistance for ${name}`,
        // The shape the IDE passes on the classic path — hover-gated here too.
        show: 'hover',
        size: 'tiny',
        fixed: true,
      },
      {
        icon: 'InformationLine',
        className: 'option-compact-always',
        tooltip: `Details for ${name}`,
        size: 'tiny',
        fixed: true,
      },
    ],
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `InjectedCompactOptionActionsMany`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders compact FormEngine rows with two injected per-option actions: one always visible, one declared `show: "hover"` that stays transparent until its row is hovered or focused. Hover-gating applies only where the pointer can hover — on touch both collapse into the row\'s overflow menu instead, so neither is ever hover-only.',
      },
    },
  },
  async play() {
    await waitFor(
      () => expect(document.querySelectorAll('.readfirst-row').length).toBeGreaterThan(0),
      { timeout: 10000 }
    );

    const rowCount = document.querySelectorAll('.readfirst-row').length;

    await waitFor(() => {
      expect(document.querySelectorAll('.option-compact-always').length).toBe(rowCount);
      expect(document.querySelectorAll('.option-compact-ai-assist').length).toBe(rowCount);
    });

    // The hover-only action carries the CSS gate; the always-on one does not.
    const hoverAction = document.querySelector(
      '.option-compact-ai-assist.options-injected-action-hover'
    ) as HTMLElement;
    expect(hoverAction).toBeTruthy();
    expect(
      document.querySelectorAll('.option-compact-always.options-injected-action-hover').length
    ).toBe(0);

    // Actually exercise the reveal condition rather than just asserting the
    // class is present: gated the action is transparent and not hit-testable.
    expect(getComputedStyle(hoverAction).opacity).toBe('0');
    expect(getComputedStyle(hoverAction).pointerEvents).toBe('none');

    // Focus is the reveal path a test can drive: the gate keys on
    // `:hover, :focus-within`, and a synthetic mouse event does NOT put a real
    // browser into `:hover`. Focusing the action is also the keyboard route a
    // user takes, so this covers the accessibility path at the same time.
    hoverAction.focus();
    await waitFor(() => {
      expect(getComputedStyle(hoverAction).opacity).toBe('1');
      expect(getComputedStyle(hoverAction).pointerEvents).toBe('auto');
    });

    // Left revealed so the captured frame shows the action rather than an
    // empty slot — the whole point of the story.
    await sleep(200);
  },
};

/**
 * The no-hover case. A touch device never fires `:hover`, so a hover-gated
 * action would be permanently unreachable; instead every injected action moves
 * into the row's own overflow menu. `optionActionsCollapse='always'` forces the
 * branch that `(hover: none)`/`(pointer: coarse)` picks on a real phone, which a
 * desktop browser cannot emulate.
 */
export const InjectedCompactOptionActionsMobile: Story = {
  args: {
    name: 'compactOptionActionsMobile',
    compact: true,
    options: BASIC_SCHEMA as any,
    optionActionsCollapse: 'always',
    optionActions: ({ name }) => [
      {
        icon: 'MagicLine',
        className: 'option-compact-ai-assist',
        tooltip: `AI assistance for ${name}`,
        show: 'hover',
        size: 'tiny',
        fixed: true,
      },
      {
        icon: 'InformationLine',
        className: 'option-compact-always',
        tooltip: `Details for ${name}`,
        size: 'tiny',
        fixed: true,
      },
    ],
  },
  parameters: {
    qlip: { viewport: { width: 420, height: 900 } },
    docs: {
      description: {
        story:
          'Renders the compact rows at phone width with injected actions collapsed into each row\'s one ⋯, with the field\'s own actions — the no-hover path, where a hover-gated button would otherwise be unreachable. The menu is opened so the actions are visible.',
      },
    },
  },
  async play() {
    await waitFor(
      () => expect(document.querySelectorAll('.readfirst-row').length).toBeGreaterThan(0),
      { timeout: 10000 }
    );

    // Collapsed: no inline injected buttons at all, in each row's one ⋯ (the field's own menu).
    const rowCount = document.querySelectorAll('.readfirst-row').length;
    await waitFor(() => {
      expect(document.querySelectorAll('.options-readfirst-field-menu').length).toBe(rowCount);
    });
    expect(document.querySelectorAll('.option-compact-ai-assist').length).toBe(0);
    expect(document.querySelectorAll('.option-compact-always').length).toBe(0);

    // Both actions are reachable from the menu — the reason the collapse exists.
    await _testsClickButton({ selector: '.options-readfirst-field-menu', nth: 0 });
    await waitFor(
      () => {
        const labels = Array.from(document.querySelectorAll('.reqore-menu-item')).map(
          (item) => item.textContent ?? ''
        );
        expect(labels.some((label) => label.includes('AI assistance for'))).toBe(true);
        expect(labels.some((label) => label.includes('Details for'))).toBe(true);
      },
      { timeout: 10000 }
    );
  },
};

/**
 * Many injected actions. Beyond the inline cap the extras overflow into the
 * row's menu instead of squeezing the value out of the row, so a consumer can
 * inject any number without breaking the layout.
 */
export const InjectedCompactOptionActionsMany: Story = {
  args: {
    name: 'compactOptionActionsMany',
    compact: true,
    options: BASIC_SCHEMA as any,
    optionActions: ({ name }) =>
      ['MagicLine', 'InformationLine', 'FileCopyLine', 'DeleteBinLine', 'ShareLine'].map(
        (icon, index) => ({
          icon: icon as any,
          className: `option-compact-many-${index}`,
          tooltip: `${icon} for ${name}`,
          size: 'tiny',
          fixed: true,
        })
      ),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the compact rows with five injected actions per option — the first two stay inline and the remaining three go into the row\'s one ⋯, with the field\'s own actions, which is opened here to show them.',
      },
    },
  },
  async play() {
    await waitFor(
      () => expect(document.querySelectorAll('.readfirst-row').length).toBeGreaterThan(0),
      { timeout: 10000 }
    );

    const rowCount = document.querySelectorAll('.readfirst-row').length;

    // Only the first two render inline; the rest are in the menu.
    await waitFor(() => {
      expect(document.querySelectorAll('.option-compact-many-0').length).toBe(rowCount);
      expect(document.querySelectorAll('.option-compact-many-1').length).toBe(rowCount);
    });
    expect(document.querySelectorAll('.option-compact-many-2').length).toBe(0);
    expect(document.querySelectorAll('.option-compact-many-4').length).toBe(0);
    // the rest are in each row's one ⋯, the field's own menu
    expect(document.querySelectorAll('.options-readfirst-field-menu').length).toBe(rowCount);

    await _testsClickButton({ selector: '.options-readfirst-field-menu', nth: 0 });
    await waitFor(
      () => {
        const labels = Array.from(document.querySelectorAll('.reqore-menu-item')).map(
          (item) => item.textContent ?? ''
        );
        expect(labels.some((label) => label.includes('DeleteBinLine for'))).toBe(true);
        expect(labels.some((label) => label.includes('ShareLine for'))).toBe(true);
      },
      { timeout: 10000 }
    );
  },
};

// A compact row renders the SAME logical state three ways — the read row, the
// inline editor, and the edit card (complex types get the card). An injected
// action has to survive all three, and per the affordance-parity rule each
// branch needs its own story: the branch without one is where a dead action
// hides, because the branch under test is the branch that works.
const BRANCH_SCHEMA = {
  host: {
    type: 'string',
    display_name: 'Host',
    short_desc: 'Edits inline inside the row',
    preselected: true,
    default_value: 'localhost',
  },
  notes: {
    type: 'string',
    ui_type: 'long-string',
    display_name: 'Notes',
    short_desc: 'A complex type — edits in the card branch',
    preselected: true,
    // Needs a value: an empty optional field sits in the collapsed "Optional"
    // group, where `initialExpandedOptions` has nothing to open.
    default_value: 'Notes that are long enough to want the card editor.',
  },
};

const branchAction = ({ name }: { name: string }) => [
  {
    icon: 'MagicLine' as const,
    className: 'option-branch-action',
    tooltip: `AI assistance for ${name}`,
    size: 'tiny' as const,
    fixed: true,
  },
];

/**
 * Branch 1 of 3: the INLINE editor. A simple type opens inside the row itself,
 * and the injected action has to be reachable there, not just on the read row.
 */
export const InjectedOptionActionsInlineEditing: Story = {
  args: {
    name: 'compactOptionActionsInline',
    compact: true,
    options: BRANCH_SCHEMA as any,
    initialExpandedOptions: ['host'],
    optionActions: branchAction,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the compact form with the simple `host` field already open, so it edits inline inside the row — the injected per-option action is asserted inside that inline branch. The open row ends with its ⋯ in the same column as the read row’s, and Done is under the editor.',
      },
    },
  },
  async play() {
    await waitFor(
      () => expect(document.querySelector('.readfirst-row-editing')).toBeTruthy(),
      { timeout: 10000 }
    );

    // Scoped to the branch on purpose: a global query would pass on the read
    // row's copy and prove nothing about the inline editor.
    const injected = await waitFor(() => {
      const el = document.querySelector(
        '.readfirst-row-editing .option-branch-action'
      ) as HTMLElement;
      expect(el).toBeTruthy();
      return el;
    });

    // The injected action must match the size of the row's own actions. The
    // fixture deliberately asks for `size: 'tiny'` — the row overrides it,
    // because a consumer-sized button rendered visibly smaller than the revert
    // and More buttons beside it (a Qlip review rejection).
    const neighbour = document.querySelector(
      '.readfirst-row-editing .options-readfirst-more'
    ) as HTMLElement;
    expect(neighbour).toBeTruthy();
    expect(injected.getBoundingClientRect().height).toBe(
      neighbour.getBoundingClientRect().height
    );

    // The field's one ⋯ ends its row, open or read: the open Host's and the read Notes' stand in one column.
    const menuCenter = (field: string) => {
      const menu = document
        .querySelector(`[data-field="${field}"]`)
        ?.querySelector<HTMLElement>('.options-readfirst-field-menu');
      expect(menu, `${field}’s ⋯`).toBeTruthy();
      const box = menu!.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    expect(Math.abs(menuCenter('host') - menuCenter('notes'))).toBeLessThanOrEqual(2);
  },
};

/**
 * Branch 2 of 3: the EDIT CARD. A complex type (`long-string`) is too tall to
 * edit in-row, so it opens as a card — a different subtree, and historically
 * where an action wired only in the other branch went missing.
 */
export const InjectedOptionActionsEditCard: Story = {
  args: {
    name: 'compactOptionActionsCard',
    compact: true,
    options: BRANCH_SCHEMA as any,
    initialExpandedOptions: ['notes'],
    optionActions: branchAction,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Renders the compact form with the complex `notes` field already open, so it edits in the card branch rather than in-row — the injected per-option action is asserted inside that card.',
      },
    },
  },
  async play() {
    await waitFor(() => expect(document.querySelector('.options-readfirst-card')).toBeTruthy(), {
      timeout: 10000,
    });

    await waitFor(() => {
      expect(
        document.querySelector('.options-readfirst-card .option-branch-action')
      ).toBeTruthy();
    });

    // the card's name is centred on its actions, not above them: its words, as its cell beside the editor reaches
    // down to the editor's first line
    const header = document.querySelector('.options-readfirst-card-header') as HTMLElement;
    const [name, actions] = [
      header.querySelector('.options-readfirst-label-text')!,
      header.querySelector(':scope > :last-child')!,
    ].map((el) => el.getBoundingClientRect());
    await expect(Math.abs(name.top + name.height / 2 - (actions.top + actions.height / 2))).toBeLessThanOrEqual(2);
  },
};

/**
 * Opt-in template fetching: `interfaceContext` makes `useTemplates` fetch
 * `system/getContextData` (the host's behavior); without it, no request is
 * made (the original reqraft stub behavior).
 */
export const TemplatesFromContext: Story = {
  args: {
    name: 'ctxTemplates',
    options: BASIC_SCHEMA as any,
    interfaceContext: 'sb-ctx',
  },
  parameters: {
    // Interaction-only: the play assertions are the guard, and the end state
    // is already pictured by `InjectedOptionActions`.
    qlip: { skip: true },
    docs: {
      description: {
        story:
          'Renders FormEngine with an interfaceContext — useTemplates hits system/getContextData so template values are available in the schema fields.',
      },
    },
  },
  async beforeEach() {
    return mockFetchRoutes({
      'system/getContextData': {
        body: {
          TestApp: {
            display_name: 'Test App',
            app: 'TestApp',
            items: [{ display_name: 'Test Item', value: '$data:item', type: 'string' }],
          },
        },
      },
    });
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    // The templates loading gate resolves only after the context fetch.
    await waitFor(() => expect(optionCount()).toBe(3), { timeout: 10000 });
    await expect(canvas.getByText('Host')).toBeInTheDocument();
    // The context-data endpoint was actually hit (with the context param).
    await expect((window as any).__mockFetchHits['system/getContextData']).toBeGreaterThan(0);
  },
};
