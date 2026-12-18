import { ReqoreFonts, ReqoreP, ReqorePanel } from '@qoretechnologies/reqore';
import { GAP_FROM_SIZE, SIZE_TO_PX, TSizes } from '@qoretechnologies/reqore/dist/constants/sizes';
import styled, { css } from 'styled-components';
import { COARSE_POINTER_QUERY } from '../../../hooks/useCoarsePointer';
import { CARD_HEADER_PIN_Z_INDEX } from './cardHeaderPin';

// Styled primitives for the compact (read-first) rows and their editor cards.
// Shared between FormEngine and the extracted CompactRow component.
export const HEADER_GAP: TSizes = 'big';

// Read-row geometry. The row is a 3-col grid [label | value | actions]; the
// recessed value surface + intent stripe begin at the VALUE column, leaving the
// label column on the bare form background. A fixed label column is what lets
// the surface (FormEngine's StyledGroupBody ::before) and the sub-panel indents
// land on the same x, so these constants are the single source for all three.
export const COMPACT_LABEL_COL = 220; // fixed label column width (was minmax max)
export const COMPACT_ROW_PAD_X = 10; // .readfirst-row horizontal padding
export const COMPACT_ROW_GAP = 14; // grid column gap
/** The gap between a row's actions. */
export const ROW_ACTIONS_GAP = 6;
/** The slot a row's status dot stands in, empty where it has none, so what is beside it keeps its place. */
export const STATUS_DOT_SLOT_WIDTH = 12;
/** The width a calm field's ⋯ stands in, read or open, centered in it: the ⋯ is one column down the form. */
export const FIELD_MENU_SLOT_WIDTH = 32;
/**
 * A calm field's ⋯, read or open, at any depth (a hash's keys opened inside their field): one size, so the column of
 * ⋯ down a form is one mark. A read row's was a size down from an open row's, and read smaller and fainter beside it.
 */
export const CALM_FIELD_MENU_SIZE = 'small';
/**
 * The height a read row's ⋯ stands in: the height the row was drawn for, Reqore's tiny control (26px). Its ⋯ is an
 * open row's size (`CALM_FIELD_MENU_SIZE`, 32px), centered on the same line and past the slot by 3px each way, so it
 * sets no row's height: a read row stays as tall as its words.
 */
export const READ_ROW_MENU_SLOT_HEIGHT = SIZE_TO_PX.tiny;
/** What a calm row always has beside its value: the status dot's slot and the field's ⋯. */
export const CALM_ROW_TRAILING = STATUS_DOT_SLOT_WIDTH + ROW_ACTIONS_GAP + FIELD_MENU_SLOT_WIDTH;
// Where the value column's content starts, measured from the block's left edge.
export const COMPACT_VALUE_LEFT = COMPACT_ROW_PAD_X + COMPACT_LABEL_COL + COMPACT_ROW_GAP;
// The surface starts a touch left of the value text, for inner left padding.
export const COMPACT_PANEL_LEFT = COMPACT_VALUE_LEFT - 10;
/**
 * The least room a row's value has beside its label: on a narrow screen a wide value goes on a line below the
 * label, slightly indented. A form where the value column would be narrower stacks its rows:
 * the label and the row's actions on the first line, the value under them, indented by
 * `COMPACT_STACKED_VALUE_INDENT`.
 */
export const COMPACT_MIN_VALUE_WIDTH = 320;
/** How far a stacked row's value is indented under its label. */
export const COMPACT_STACKED_VALUE_INDENT = 12;
/** The gap between a stacked row's lines: its label's and its value's. */
const STACKED_ROW_LINE_GAP = 2;
/** A calm open row's padding: 3px above its editor centers a 32px control where a read row centered its text. */
const CALM_OPEN_ROW_PAD_TOP = 3;
const CALM_OPEN_ROW_PAD_BOTTOM = 10;
/**
 * Whether a form `width` wide stacks its rows: beside a label column `labelColumn` wide (the measured one,
 * `LABEL_COL_VAR`), what the row always has after its value (`trailing`: a calm row's dot slot and ⋯,
 * `CALM_ROW_TRAILING`), the row's gaps and its padding, its value column would be under `COMPACT_MIN_VALUE_WIDTH`.
 * With the widest labels (220px and their affordances) that is a form under about 600px, and with the narrowest about
 * 500px, before the trailing column; a calm form's ⋯ moves both by about 64px.
 */
export const isCompactNarrow = (width: number, labelColumn: number, trailing = 0): boolean =>
  width -
    (labelColumn +
      COMPACT_ROW_GAP +
      (trailing ? trailing + COMPACT_ROW_GAP : 0) +
      2 * COMPACT_ROW_PAD_X) <
  COMPACT_MIN_VALUE_WIDTH;
/**
 * Below this width a stacked form is cramped: an open row's label and its actions (Done, Clear, its menu: about
 * 110px) no longer share a line, or a long label beside them is left a word's width (a 190px form gave a question 42px,
 * a word a line). Its label then takes the whole first line, and its actions a line of their own after the editor.
 */
export const COMPACT_CRAMPED_WIDTH = 300;
/** Whether a form `width` wide is cramped (`COMPACT_CRAMPED_WIDTH`). */
export const isCompactCramped = (width: number): boolean => width < COMPACT_CRAMPED_WIDTH;
// Left offset for the group sub-labels / cluster header, kept equal to the row's
// own horizontal padding so the labels line up flush with the field labels below
// them (no extra gutter — the spine/rail that used a fluid indent are gone).
export const GROUP_INDENT = `${COMPACT_ROW_PAD_X}px`;
/**
 * Calm appearance: the inset of everything inside a section — rows, group
 * headings, the one-of sentence — so all of them start on one left edge. In a
 * status box that edge is Reqore's (it pads the box's title and its content by
 * one amount), and the box's body takes this inset back (`$boxCorners`).
 */
export const CALM_SECTION_INSET = 16;
/**
 * The calm inset as the rows draw it: CALM_SECTION_INSET, or, inside a status box, the box's own
 * content inset. Reqore pads a panel's content by its size's padding or by as much as clears its
 * corner (13px for a small panel under a 14px radius), and says how much in
 * `--reqore-panel-inset-x`; the box's body (`$boxCorners`) takes that inset back and its rows
 * start on it, so the rows reach the box's edges and their text sits on the title's edge. A fixed
 * 16 ran the rows 3px past both sides of a 13px box (admin portal, OAuth2 client drawer). A Reqore
 * that does not say keeps 16.
 */
export const CALM_INSET = `var(--readfirst-inset, ${CALM_SECTION_INSET}px)`;
/**
 * A plain calm form (a few fields, drawn without a section box) draws no box of its own, so its rows' words sit on
 * the host's content edges: its body takes the rows' inset back, and their bands reach this far past those edges,
 * into the margin the host leaves around the form (at least this much). The form's box reaches out as far.
 */
export const CALM_PLAIN_BLEED = 12;

// Measured label column (GLOBAL). The label column sizes to the WIDEST field
// label across the whole form, its text clamped to MAX, and is never narrower
// than LABEL_COLUMN_MIN. FormEngine measures the
// labels once and writes the result to `LABEL_COL_VAR` on the compact scroll
// wrap; the grid column and the value-surface offsets below all read it (falling
// back to the fixed default until the measurement lands). Expressing the offsets
// FROM the column var preserves the "value surface starts at a constant x"
// invariant — the column may resize, but the surface stays glued to its edge.
export const LABEL_COL_MAX = COMPACT_LABEL_COL; // 220
/**
 * The narrowest label column, chrome included: a form of short names keeps the column it always had (a 120px floor
 * under the name plus the 32px its chrome was reckoned at). The floor is the column's, not the name's: put under the
 * name, it widened every form by the help button's real width, where only names that need the room should take it.
 */
export const LABEL_COLUMN_MIN = 152;
/** The required asterisk beside a name, and the room it takes: the icon and its tiny left margin. */
export const LABEL_ASTERISK_SIZE = 10;
export const LABEL_ASTERISK_WIDTH = LABEL_ASTERISK_SIZE + 2;
/**
 * The help button beside a name: reqore's `tiny` button (26px), or `small` (32px) for a finger. It is a button in the
 * tab order, so the room it takes is its own width, not the 12px of the icon it once was.
 */
export const LABEL_HELP_WIDTH = SIZE_TO_PX.tiny;
export const LABEL_HELP_WIDTH_TOUCH = SIZE_TO_PX.small;
/**
 * Room reserved beside a field's NAME for the chrome that trails it, summed from the parts rather than guessed: the
 * required asterisk, the help button and the two 3px gaps of the name's line.
 *
 * Added to the measured column AFTER the min/max clamp. Inside it, a label long enough to reach the ceiling wraps,
 * with the asterisk on its last line, after its last word, and the help at the column's right edge.
 *
 * It counted the help as the 12px icon it was before it became a button (26px): every name within 14px of the
 * column's width put its asterisk on a line of its own under it. The required asterisk stays on the name's line.
 *
 * The 4px of slack is not padding for its own sake: the measurement rounds (an off-DOM `offsetWidth` is an integer)
 * while the rendered text width is fractional, so a column sized to the exact sum still wraps. Measured on an auth
 * profile — "Authentication Schemes" renders 152px of text and, given exactly the sum, wrapped anyway.
 */
export const labelAffordanceWidth = (coarse = false): number =>
  LABEL_ASTERISK_WIDTH + (coarse ? LABEL_HELP_WIDTH_TOUCH : LABEL_HELP_WIDTH) + 3 * 2 + 4;
/** The room beside a name for a mouse's pointer; a finger's help is wider (`labelAffordanceWidth(true)`). */
export const LABEL_AFFORDANCE_WIDTH = labelAffordanceWidth();
export const LABEL_COL_VAR = '--readfirst-label-col';
export const LABEL_COL = `var(${LABEL_COL_VAR}, ${COMPACT_LABEL_COL}px)`;
/** A row's columns, read or open: its name, its value or editor, its actions. An open card keeps them. */
export const ROW_COLUMNS = `${LABEL_COL} minmax(0, 1fr) auto`;
export const PANEL_LEFT_CSS = `calc(${LABEL_COL} + ${COMPACT_ROW_PAD_X + COMPACT_ROW_GAP - 10}px)`;

// Glass sticky header: override `.reqore-panel-title` (the surface ReqorePanel
// gives its sticky header) with a translucent theme tint + a moderate blur, the
// way the host's DashboardModule overrides its own header. `translateZ(0)`
// promotes the header to its own GPU layer, which stops the backdrop-filter
// repaint flicker on scroll. `$headerBg` is a pre-mixed translucent color so
// content blurs softly through.
export const StyledCompactPanel = styled(ReqorePanel)<{
  $headerBg: string;
  $nested?: boolean;
  /** True when the toolbar renders no search row (hidden via `compactToolbar`,
   *  self-hidden on a single-option form, or no toolbar at all). */
  $tightHeader?: boolean;
  /** True when the form pins something itself: a status box's header, or an open card's heading. */
  $stickyBoxes?: boolean;
  /** True when nothing in the form may be clipped vertically (every form but a nested one): see below. */
  $letPin?: boolean;
  /** True when a narrow form's header carries a consumer's label, icon or
   *  actions beside the toolbar, which then has to take a line of its own. */
  /**
   * A narrow header the consumer dressed: `stack` (a label or an icon: the toolbar takes a line of
   * its own under it), or `toolbarLine` (actions alone: they end the toolbar's line).
   */
  $headerShape?: 'stack' | 'toolbarLine';
  /** The search is the toolbar's first line, the readiness line under it (the calm look); else its last. */
  $searchFirst?: boolean;
  /** Calm appearance: the panel is transparent, so the pinned toolbar paints
   *  `$headerBg` itself (see below). */
  $calm?: boolean;
}>`
  /* The wrapper must not clip, or nothing INSIDE it can pin.
  
     ReqorePanel sets its wrapper to \`overflow: hidden\` unless its own header
     is sticky — and a clipping box is a scrollport, so a status box header
     inside it resolves against the wrapper instead of the page and stops
     pinning. That coupling is right for the panel's own header and wrong for
     its descendants': a host that turns this form's toolbar off (a two-field
     form inside a longer page, where a pinned search bar is the biggest thing
     on screen and the least useful) was silently turning the box headers off
     with it.
  
     The clip is the panel's rounded corners, and this panel is transparent and
     border-less — \`flat raised minimal\`, no background of its own — so there
     is nothing for it to clip. */
  ${({ $stickyBoxes, $letPin }) =>
    $stickyBoxes ?
      css`
        &&& {
          overflow: visible;
        }
      `
    : $letPin ?
      /* With no pins of its own the form still lets a host editor's own band pin (the host's open test case pins
         one in the Cases field), so the wrapper is no scrollport either way; \`clip\` keeps the horizontal guard
         the \`hidden\` gave. */
      css`
        &&& {
          overflow-y: visible;
          overflow-x: clip;
        }
      `
    : ''}
  /* A NARROW header dressed by the consumer (\`compactPanelProps\` label, icon
     or actions) stacks: the label and the consumer's actions share the first
     line, and the toolbar takes the whole second line.

     ReqorePanel lays its header out as one unwrapping row — the label, then an
     action group that never shrinks. The toolbar is one of those actions and
     is as wide as the form, so at phone width the label was squeezed to
     nothing and the consumer's own action was pushed past the panel's edge and
     clipped. Flattening the action group (\`display: contents\`) lets its
     members wrap with the label, and \`order\` moves the toolbar after them.

     With actions and no label or icon there is nothing for them to share the
     first line with: stacked, each was alone on a line above the search (a lone
     refresh button over "Filter fields…"). They end the toolbar's line instead,
     and the toolbar gives them the room. */
  ${({ $headerShape, $searchFirst }) =>
    $headerShape === 'toolbarLine' ?
      css`
        /* the action group is flattened, as for \`stack\`, so its members order on the header's
           own line: the toolbar first and growing, the host's actions after it; and they end the
           search's line rather than the middle of the toolbar: its first line in the calm look (the
           readiness line under it), its last in the classic one (the readiness line above it) */
        && > .reqore-panel-title {
          flex-wrap: nowrap;
          align-items: ${$searchFirst ? 'flex-start' : 'flex-end'};
        }
        && > .reqore-panel-title > .reqore-panel-title-header {
          flex: 0 0 auto;
        }
        && > .reqore-panel-title > .reqore-control-group {
          display: contents;
        }
        && > .reqore-panel-title > .reqore-control-group > * {
          order: 1;
          flex: 0 0 auto;
          align-self: ${$searchFirst ? 'flex-start' : 'flex-end'};
        }
        && > .reqore-panel-title .options-readfirst-toolbar {
          order: 0;
          flex: 1 1 0;
          min-width: 0;
        }
      `
    : ''}
  ${({ $headerShape }) =>
    $headerShape === 'stack' ?
      css`
        && > .reqore-panel-title {
          flex-wrap: wrap;
          row-gap: ${GAP_FROM_SIZE.normal}px;
        }
        && > .reqore-panel-title > .reqore-panel-title-header {
          flex: 1 1 0;
          min-width: 0;
        }
        && > .reqore-panel-title > .reqore-control-group {
          display: contents;
        }
        && > .reqore-panel-title .options-readfirst-toolbar {
          order: 1;
          flex: 1 1 100%;
          min-width: 0;
        }
      `
    : ''}
  > .reqore-panel-title {
    /* The blur + translateZ exist only to make the STICKY top-level toolbar ghost
       content beneath it; a nested sub-form's header isn't sticky, so skip them
       (and the stacking context translateZ creates). */
    ${({ $nested }) =>
      $nested ? '' : (
        'backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); transform: translateZ(0);'
      )}
    /* Above the status-box headers, which pin just below this toolbar. A
       pinned header cannot leave its own box, so when the end of a box
       scrolls up past the toolbar it pushes the header up with it — and with
       both at ReqorePanel's sticky z-index the header, later in the
       document, slid OVER the toolbar and covered the search and the
       meter. One step higher and it slides under the toolbar's blur
       instead. Nested sub-forms pin nothing, so they keep the default. */
    ${({ $nested }) => ($nested ? '' : 'z-index: 3;')}
    /* The glass itself. A classic panel paints its own surface behind the
       header; a calm one is transparent, so without this the pinned toolbar
       had nothing behind it at all and the rows — and a box header leaving its
       box — scrolled through the meter and the search in full contrast. */
    ${({ $calm, $nested, $headerBg }) =>
      $calm && !$nested ? `background-color: ${$headerBg};` : ''}
    padding-top: ${GAP_FROM_SIZE[HEADER_GAP]}px;
    /* A header with a SEARCH ROW keeps the \`big\` gap below it — a tall
       interactive control earns separation from the content it filters. A
       header without one (search hidden via \`compactToolbar\`, self-hidden on
       a single-option form, or no toolbar at all) is a thin strip, and at
       \`big\` its padding stacked onto the panel content's own 8px into a 26px
       dead band between the completion meter and the first status box —
       rejected in a Qlip review as "unnecessarily big". \`normal\` lands it at
       the boxes' own 10px rhythm, and scoping the change here keeps every
       search-bearing form pixel-identical. */
    padding-bottom: ${({ $tightHeader }) =>
      $tightHeader ? GAP_FROM_SIZE.normal : GAP_FROM_SIZE[HEADER_GAP]}px;
  }

  /* Group framing. The HORIZONTAL rule is a real element in the header
     (StyledGroupHeaderLine) so it sits on the name's row, centered, and stretches
     from the name out to the status chip pinned at the far end — which needs the
     title's left group to fill the header width. The VERTICAL group spine is
     drawn by StyledGroupBody (so it shares the required-group rail's coordinate
     space and the two line up instead of doubling). */
  .options-readfirst-group {
    position: relative;
  }
  .options-readfirst-group > .reqore-panel-title > :first-child,
  .options-readfirst-group > .reqore-panel-title > :first-child > :first-child,
  .options-readfirst-group .reqore-panel-title-label-row {
    flex: 1 1 auto;
    min-width: 0;
  }

  /* An injected option action declared \`show: 'hover'\` — the shape ReqorePanel
     honors on the classic path — is revealed only while its row or card is
     hovered or holds focus. The compact slots render plain buttons, so the gate
     has to be CSS here. Kept focus-visible too, so the action stays reachable by
     keyboard. Opacity rather than display keeps the slot's width stable, so rows
     don't reflow on hover. */
  .options-injected-action-hover {
    opacity: 0;
    /* Not hit-testable while invisible — an opacity:0 button still takes taps
       and clicks, which reads as a mystery control firing out of nowhere. */
    pointer-events: none;
    transition: opacity 0.15s ease;
  }
  .readfirst-row:hover .options-injected-action-hover,
  .readfirst-row:focus-within .options-injected-action-hover,
  .options-readfirst-card:hover .options-injected-action-hover,
  .options-readfirst-card:focus-within .options-injected-action-hover {
    opacity: 1;
    pointer-events: auto;
  }
  /* Touch and other hover-less pointers never fire :hover, so a hover-gated
     action would be permanently unreachable there. Show it unconditionally
     instead — losing the tidiness beats losing the functionality. */
  @media (hover: none), (pointer: coarse) {
    .options-injected-action-hover {
      opacity: 1;
      pointer-events: auto;
    }
  }
`;

// Compact group header laid out as the panel's `label`: the group name, a
// hairline that fades toward the status chip, and the chip pinned at the end.
export const StyledGroupHeader = styled.div<{ $calm?: boolean }>`
  display: flex;
  align-items: center;
  /* Calm: the label, its quiet count and (on Needs attention) the one amber
     dot read as a single phrase, so they sit closer than the default's
     label-and-chip pair. */
  gap: ${({ $calm }) => ($calm ? 8 : 12)}px;
  /* No inset of its own: Reqore places the title where it places the box's content, and the rows start there
     (the status box's \`contentStyle\`, StyledGroupBody's \`$boxCorners\`). */
  flex: 1;
  min-width: 0;
`;
/** Calm: a status section's heading, on the page above its card. */
export const StyledSectionHeading = styled.span<{ $color: string }>`
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  color: ${({ $color }) => $color};
`;
/** Calm: the section's count, a quiet number after its heading. */
export const StyledSectionCount = styled.span<{ $color: string }>`
  font-size: 14px;
  font-weight: 400;
  color: ${({ $color }) => $color};
`;
export const StyledGroupHeaderLine = styled.span<{ $color: string }>`
  flex: 1;
  height: 2px;
  min-width: 16px;
  background: linear-gradient(to right, ${({ $color }) => $color}, transparent);
`;

// A status box (Needs attention / Set / Optional). Matches the "Focus" prototype:
// a barely-there accent border + a ~5%-opacity tint, NOT the loud intent border a
// stock ReqorePanel draws. `$accent` is the box's theme color (warning/success/
// muted).
export const StyledStatusBox = styled(ReqorePanel)<{
  $accent: string;
  $bg?: string;
  /** The page's own background, for the PINNED header — see below. */
  $surface?: string;
  /**
   * Calm appearance: the box is an ordinary panel — Reqore paints the theme's
   * panel surface and its one neutral hairline — so no tint, no accent edge
   * and no recessed Optional box are drawn over it.
   */
  $calm?: boolean;
  /**
   * The box's own header does not pin, but what is inside it may: an open card's heading, or a host editor's own
   * band (the host's open test case). Reqore clips the wrapper of a panel whose header does not pin, and a clipping
   * box is the scrollport a sticky element inside it pins to, so the wrapper stays unclipped vertically; `clip`
   * keeps the horizontal guard the `hidden` gave. Nothing in a box reaches past its corners for the clip to cut.
   */
  $letPin?: boolean;
}>`
  ${({ $letPin }) =>
    $letPin ?
      css`
        &&& {
          overflow-y: visible;
          overflow-x: clip;
        }
      `
    : ''}
  /* The corner is the theme's, and the title's inset with it, both Reqore's: a box that drew a 10px corner of its
     own kept a title padded for the panel's radius, under the curve (admin portal review #44: "the panel label is
     too close to the border radius"; Reqore #715 pads a title clear of its corner). */
  ${({ $calm, $accent, $bg }) =>
    $calm ?
      ''
    : css`
        &&& {
          border: 1px solid ${`${$accent}33`};
          /* $bg lets the muted "Optional" box opt into a darker, recessed surface
             instead of the faint accent tint the colored boxes use. */
          background: ${$bg || `${$accent}1f`};
        }
      `}

  /* A PINNED header needs a surface of its own.
  
     The box's tint lives on the wrapper, behind the header, and a \`minimal\`
     panel header is transparent — which is right while the header sits in the
     flow over its own box, and wrong the moment it pins, because the rows then
     scroll THROUGH it. Reqore's backdrop blur softens them but a 12% tint over
     moving text still reads as two overlaid labels.
  
     So repaint the pinned header as the box looks at rest: an opaque layer of
     the page background with the box's own translucent tint composited on top,
     which is exactly what the eye sees where the box meets the page. The
     Optional box already carries an opaque \`$bg\`, so that is used as-is.
  
     Only when \`$surface\` is supplied — i.e. only on a form that pins at all —
     so an unpinned box is pixel-identical to before.

     Calm boxes carry no tint, so the pinned header is just the panel surface
     the caller passes as \`$surface\`.

     A calm header that pins also paints 2px of that surface above itself, over
     the last of the toolbar pinned above it (the same surface). The two meet
     exactly, but drawn at a fractional scale (a 125% or 150% zoom, a scaled
     capture) each pinned layer is rounded to whole device pixels on its own,
     and the row between them showed whatever scrolled under them: a line of
     the card across the form. Calm only: a classic header sits inside its
     box's border, which this would paint over. */
  ${({ $surface, $accent, $bg, $calm }) =>
    $surface ?
      css`
        &&& > .reqore-panel-title {
          background-color: ${$bg || $surface};
          ${$bg || $calm ? '' : `background-image: linear-gradient(${$accent}1f, ${$accent}1f);`}
        }
        ${$calm ?
          css`
            &&& > .reqore-panel-title[data-pins-header='true'] {
              box-shadow: 0 -${PINNED_OVERLAP_PX}px 0 ${$surface};
            }
          `
        : ''}
      `
    : ''}
`;

// "One of the below is required" cluster box — wraps the members of an unmet
// one-of required group (in the Needs-attention box) so the constraint reads as
// one unit. The connection rail + status nodes still render inside (they convey
// which member satisfies the group); this box adds the explicit heading.
export const StyledRequiredClusterBox = styled.div<{
  $border: string;
  $tint: string;
  /** Calm: no box of its own — the heading and the hairlines carry the group. */
  $calm?: boolean;
}>`
  ${({ $calm, $border, $tint }) =>
    $calm ?
      ''
    : css`
        border: 1px solid ${$border};
        border-radius: 8px;
        background: ${$tint};
        padding: 2px 6px 6px;
        margin: 4px 0;
      `}
  /* The members render directly here (not via the gapped group body), so give
     them the same modest gap the rest of the rows have. Pin the divider-centering
     var to that gap (it doesn't widen in narrow like the group body's does). */
  display: flex;
  flex-flow: column;
  --readfirst-row-gap: ${({ $calm }) => ($calm ? 0 : 4)}px;
  gap: ${({ $calm }) => ($calm ? 0 : 4)}px;
`;
export const StyledRequiredClusterHeader = styled.div<{ $color: string; $calm?: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  color: ${({ $color }) => $color};
  font-weight: 600;
  /* Calm: an amber sentence over the rows it is about, at the rows' own text
     size and inset — the instruction, not an upper-case eyebrow. */
  ${({ $calm }) =>
    $calm ?
      css`
        padding: 12px ${CALM_INSET} 2px;
        font-size: 13px;
      `
    : css`
        padding: 8px 0 4px ${GROUP_INDENT};
        font-size: 10px;
        letter-spacing: 1px;
        text-transform: uppercase;
      `}
`;

// Thin schema-group sub-label inside a status box (CONNECTION / AUTHENTICATION /
// …). Quiet by design — the box header is the loud heading; this just keeps each
// field's group context as you scan. Indented to the rows' content line.
//
// Calm: the group's name as written (no upper-casing), at the rows' text size in
// the primary text color — the field labels below it are gray, so the heading
// is told apart by color and the space above it, not by shouting.
export const StyledStatusBoxGroupLabel = styled.div<{ $calm?: boolean; $color?: string }>`
  ${({ $calm, $color }) =>
    $calm ?
      css`
        /* the third heading level: a small gray label inside the card, under the section's heading and over its
           fields' gray names */
        font-size: 12px;
        font-weight: 600;
        color: ${$color || 'inherit'};
        padding: 14px ${CALM_INSET} 2px;
      `
    : css`
        font-size: 10px;
        font-weight: 500;
        letter-spacing: 1px;
        text-transform: uppercase;
        opacity: 0.5;
        padding: 8px 0 2px ${GROUP_INDENT};
      `}
`;

// Required-group "connection" rail: contiguous members are linked by a continuous
// vertical rail (StyledGroupBody draws it; the line bridges the row gaps and is
// trimmed to the first/last node). Each member carries a status node — absolutely
// positioned in the EXISTING left gutter, so labels keep their place — tied to the
// label by a short stub. Theme-derived: the node's hollow center is painted the
// form background so it MASKS the rail behind it; filled when the member is set.
export const StyledClusterNode = styled.span<{ $color: string; $filled: boolean; $bg: string }>`
  position: absolute;
  left: -14px;
  top: 13px;
  width: 12px;
  height: 12px;
  box-sizing: border-box;
  border-radius: 50%;
  border: 2px solid ${({ $color }) => $color};
  background: ${({ $filled, $color, $bg }) => ($filled ? $color : $bg)};
  box-shadow: 0 0 5px ${({ $color }) => $color};
  z-index: 1;
  pointer-events: none;
  /* short stub toward the label — stops a few px short so it doesn't touch it */
  &::after {
    content: '';
    position: absolute;
    left: 100%;
    top: 50%;
    width: 6px;
    height: 2px;
    transform: translateY(-1px);
    background: ${({ $color }) => $color};
  }
`;

/** The room between an open card's heading and its body. */
export const CARD_GAP = 8;
/**
 * How far a pinned header paints over the edge of the one pinned above it: at a fractional scale each pinned layer
 * is rounded to device pixels on its own, and a header that only met the one above left a row between them open.
 */
export const PINNED_OVERLAP_PX = 2;

/**
 * An open card that holds a form of its own (a list of records, a sub-form): that form's rows bring their own inset, so
 * on a phone the card gives it its whole width rather than stepping in again at every level.
 */
const CARD_HOLDS_A_FORM = ':has(.array-auto-item, .readfirst-nested-list)';

export const StyledEditCard = styled.div<{
  $bg: string;
  $border: string;
  $calm?: boolean;
  /** Calm, at a width with a label column: the open field keeps its row's columns (see below). */
  $besideLabel?: boolean;
  /** How far the editor starts below the name's line: its first control centered on the name (see below). */
  $editorDrop?: number;
}>`
  display: flex;
  flex-flow: column;
  gap: ${CARD_GAP}px;
  background: ${({ $bg }) => $bg};
  /* Calm: an open field is a row of its section, set apart by the section's own
     hairlines and the active-row tint — not a second card drawn inside the
     first. */
  ${({ $calm, $border }) =>
    $calm ?
      css`
        padding: 12px ${CALM_INSET};
      `
    : css`
        padding: 12px;
        border: 1px solid ${$border};
        border-radius: 8px;
      `}

  /* What the open field edits, its absorbed siblings first. Only the beside layout makes it a box of its own. */
  > .options-readfirst-card-body {
    display: contents;
  }

  /* Calm, where the form has a label column: an open field keeps its row's columns, as a field edited in its row
     does - its name in the label column, its editor in the value column, its actions at the end - so a long editor
     (a paragraph, markdown, a nested form) no longer drops under its name across the whole row, a second layout on
     the same form. Its description and tags take a line of their own under the editor, across the row, as an open
     row's do. The editor's first control is centered where a read row centers its name, so the name does not move
     when the field opens; the name's line and the 32px actions are centered on it. A 38px control (a finger's) starts
     at the card's edge, a 32px one (a mouse's) \`$editorDrop\` further down. On a phone the name stays above its
     editor. */
  ${({ $besideLabel, $editorDrop }) =>
    $besideLabel ?
      css`
        display: grid;
        grid-template-columns: ${ROW_COLUMNS};
        column-gap: 6px;
        row-gap: 2px;
        align-items: start;
        padding-top: 3px;
        padding-bottom: 10px;
        > .options-readfirst-card-header,
        > .options-readfirst-card-header > :first-child {
          display: contents;
        }
        > .options-readfirst-card-header > :first-child > .options-readfirst-card-label {
          grid-column: 1;
          grid-row: 1;
          min-width: 0;
          padding-top: 11px;
        }
        > .options-readfirst-card-header > :last-child {
          grid-column: 3;
          grid-row: 1;
          padding-top: 3px;
        }
        > .options-readfirst-card-body {
          grid-column: 2;
          grid-row: 1;
          display: flex;
          flex-flow: column;
          gap: ${CARD_GAP}px;
          min-width: 0;
          padding-top: ${$editorDrop ?? 0}px;
        }
        > .options-readfirst-card-header > :first-child > .options-readfirst-card-desc,
        > .options-readfirst-card-header > :first-child > .options-readfirst-card-tags {
          grid-column: 1 / -1;
        }
        /* A card taller than the screen keeps its name and its actions in view while its editor scrolls (as its
           heading pins in the other layouts); they stand beside the editor, so nothing of it goes under them. */
        &[data-pins-header='true'] > .options-readfirst-card-header > :first-child > .options-readfirst-card-label,
        &[data-pins-header='true'] > .options-readfirst-card-header > :last-child {
          position: sticky;
          top: var(--readfirst-card-pin-top, 0px);
          z-index: ${CARD_HEADER_PIN_Z_INDEX};
        }
      `
    : ''}

  /* Calm, where the form stacks its rows (a phone): the editor stands under its name indented as a stacked row's
     value does (\`COMPACT_STACKED_VALUE_INDENT\`), so every value on the form starts at one edge, a long text and
     markdown with the rest. A form held in the card is not a value: it takes the card's width (below). */
  ${({ $calm, $besideLabel }) =>
    $calm && !$besideLabel ?
      css`
        &:not(${CARD_HOLDS_A_FORM}) > .options-readfirst-card-body {
          display: flex;
          flex-flow: column;
          gap: ${CARD_GAP}px;
          min-width: 0;
          padding-left: ${COMPACT_STACKED_VALUE_INDENT}px;
        }
      `
    : ''}

  /* A stacked heading: the name and the card's actions on its first line, the description across the card under
     them. The name keeps its one line: where it and the actions do not fit side by side, the actions take a line of
     their own under it, at its end, rather than leaving the name a column so narrow that a two-word name breaks (a
     phone's five touch-sized actions left "Internal name" about 110px). Only a name longer than the card wraps.
     A flex line decides it per card, from the name's own width and its actions': no width to guess. */
  > .options-readfirst-card-header[data-stacked] {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 12px;
    > :first-child { display: contents; }
    .options-readfirst-card-label { flex: 1 0 auto; max-width: 100%; min-width: 0; }
    > :last-child { order: 1; margin-left: auto; }
    .options-readfirst-card-desc, .options-readfirst-card-tags { order: 2; flex-basis: 100%; }
  }

  /* Single-value editors (operators, long-string, markdown, richtext, byte-size)
     carry the card's own "Clear value" action, so suppress the value input's
     built-in ReqoreInput clear — ReqoreInput has no prop to hide it, and a
     separate input ✕ plus the row-level trash action
     read as a duplicate. Multi-input cards (hash/list/…) are not marked single,
     so their per-sub-field clears stay. */
  &.options-readfirst-card-single .reqore-clear-input-button {
    display: none;
  }
`;

/* Calm: Cancel and Done under the field being edited. In a row's columns they sit in the value column, at its end,
   after the editor and its description; Done is last, so it keeps its place when Cancel comes. On a phone the two are an
   equal pair across the field, Done in the second half whether Cancel is there or not. */
export const StyledEditFoot = styled.div<{ $narrow?: boolean }>`
  grid-column: 2;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
  margin-top: 4px;
  ${({ $narrow }) =>
    $narrow ?
      css`
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        > .options-readfirst-done {
          grid-column: 2;
        }
      `
    : ''}
`;

// Recurring micro-layouts of the read-first rows and their popovers.
export const StyledLabelBlock = styled.div`
  display: flex;
  flex-flow: column;
  gap: 2px;
  min-width: 0;
`;

/* An option's help is a button in the tab order, beside the name on its line: a button is a block,
   which put it on a line of its own under a name in a narrow label column. Its target is reqore's `small` (32px),
   the size of the row's other controls, for a mouse and a finger alike, taller than the name's line: it reaches
   into the row's padding rather than making every row with help taller. It reaches 6px to its left too, into the
   gap before it and the padding around its own icon, so it takes the 26px of the label column the `tiny` button
   it replaced took, its right edge still the column's: 6px more of a narrow column wrapped "Required Option 1"
   onto two lines and made each row taller. Its focus ring is reqore's, drawn inside it: one outside it
   overlapped the name's last letter. */
const HELP_BUTTON_BESIDE_THE_NAME = `
  .options-readfirst-help {
    display: inline-flex;
    vertical-align: middle;
    flex-shrink: 0;
    margin: -8px 0 -8px -6px;
  }
`;

export const StyledRowLabel = styled.div<{ $color: string; $pointer?: boolean; $calm?: boolean }>`
  display: flex;
  align-items: center;
  gap: 3px;
  color: ${({ $color }) => $color};
  /* calm: a field's name is gray text at the value's size, not a small bold word; the headings above it are the
     bold ones */
  font-weight: ${({ $calm }) => ($calm ? 400 : 600)};
  font-size: ${({ $calm }) => ($calm ? 14 : 13)}px;
  min-width: 0;
  white-space: normal;
  /* Between words, never inside one while the word fits a line of its own (\`anywhere\` broke "Expected" in a
     narrow column, "Expect / ed"); a word longer than the whole line still breaks rather than run out of the row. */
  overflow-wrap: break-word;
  cursor: ${({ $pointer }) => ($pointer ? 'pointer' : 'inherit')};
  /* what the option takes goes under the name where both do not fit on a line (a phone): beside it, it took the
     name's room, which broke a word in two ("Compute d") */
  flex-wrap: wrap;
  row-gap: 2px;
  ${HELP_BUTTON_BESIDE_THE_NAME}
`;

/**
 * An option's name, its asterisk and its help: one group.
 *
 * In a row's label column (`$fill`) it is the column's width: the name on the left, wrapping, and the help at the
 * column's right edge, so every row's (?) is on one line down the form rather than a step after each name
 * (no staircase of question marks). The help is on
 * the name's first line.
 */
export const StyledLabelName = styled.span<{ $fill?: boolean }>`
  ${({ $fill }) =>
    $fill ?
      css`
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: start;
        width: 100%;
        column-gap: 3px;

        .options-readfirst-help {
          justify-self: end;
        }
        /* A stacked row's label is the row's whole width, with no column for the help to line up in: at its
           right edge the help floated alone, away from the name it explains. It follows the name. */
        .readfirst-narrow & {
          grid-template-columns: minmax(0, max-content) auto;
          justify-content: start;

          .options-readfirst-help {
            justify-self: start;
          }
        }
        /* what the option takes flows after the name, under it where both do not fit */
        .options-readfirst-type {
          display: inline-flex;
          vertical-align: middle;
          margin-left: 4px;
        }
      `
    : css`
        display: inline-flex;
        align-items: center;
        gap: 3px;
      `}
  min-width: 0;
`;

/** A name's asterisk: after a word joiner, which no line breaks at, so it is on the line of the name's last word. */
export const StyledLabelAsterisk = styled.span`
  white-space: nowrap;
`;

// A field's short_desc rendered under its name in the (narrow) label column,
// revealed by the row's ⓘ. Reuses ReqoreP for the muted-note styling (size +
// effect opacity); the only custom bit is the line-clamp that keeps it from
// pushing the row wide.
export const StyledLabelDesc = styled(ReqoreP)`
  margin-top: 2px;
  white-space: normal;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
`;

/* An open row's short_desc: a line of its own under the row, as wide as the row, never clamped (the row's grid puts it
   on a row of its own, `.options-readfirst-open-desc`). */
export const StyledOpenRowDesc = styled(ReqoreP)`
  grid-column: 1 / -1;
  margin-top: 2px;
  white-space: normal;
  overflow-wrap: break-word;
  min-width: 0;
`;

export const StyledCardHeading = styled.div`
  display: flex;
  flex-flow: column;
  min-width: 0;
`;

/* The card (expanded) label matches the read-row label exactly — same size /
   weight / case — so a field's name doesn't switch styles when you open it. */
export const StyledCardLabel = styled.div<{ $color: string; $calm?: boolean }>`
  font-size: ${({ $calm }) => ($calm ? 14 : 13)}px;
  font-weight: ${({ $calm }) => ($calm ? 400 : 600)};
  color: ${({ $color }) => $color};
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  row-gap: 2px;
  ${HELP_BUTTON_BESIDE_THE_NAME}
`;

/* min-width: 0 lets the grid cell shrink below its content's intrinsic width
   so the ellipsis engages instead of overflowing. */
export const StyledRowValue = styled.div<{ $color: string; $empty?: boolean; $calm?: boolean }>`
  min-width: 0;
  font-size: ${({ $calm }) => ($calm ? 14 : 13)}px;
  /* Value + inline reason(s) share the line, wrapping the reason below only when
     it doesn't fit (the Focus prototype's layout). */
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 10px;
  row-gap: 2px;
  /* The muted/translucent color applies to the VALUE TEXT only — not the whole
     cell — so the message panels and the structured preview below render at full
     opacity instead of inheriting the dimmed value color. */
  .options-readfirst-valuetext {
    min-width: 0;
    max-width: 100%;
    color: ${({ $color }) => $color};
    font-style: ${({ $empty }) => ($empty ? 'italic' : 'normal')};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* A value that is a web address: a link, underlined, broken anywhere so a long one wraps inside the row, with a
     focus ring of its own color when reached with the keyboard. */
  .options-readfirst-link {
    text-decoration: underline;
    text-underline-offset: 2px;
    overflow-wrap: anywhere;
    border-radius: 2px;
  }
  .options-readfirst-link:focus-visible {
    /* The one ring color, the text color at 0.7, that the rows' body says; the link's own color elsewhere. */
    outline: 2px solid var(--readfirst-focus, currentColor);
    outline-offset: 2px;
  }
  /* The code size chip kept above an OPEN editor. The read row puts the same chip
     at the top of the value cell with a 2px row-gap under it; matching that here is
     what stops the editor moving as the field opens. */
  .options-readfirst-editing-summary {
    margin-bottom: 2px;
  }
  .options-readfirst-reason {
    font-style: italic;
    font-size: 12px;
    line-height: 1.3;
  }
  /* The reason that follows the value shares its line and wraps within its own box. As a flex item
     sized to its text it could only share the line whole: a reason longer than the room beside the
     value went to the line below as a block, and an empty value's dash was left alone on its line,
     the reason under it like the text of a list item under its bullet. It goes below
     only when the value leaves it less than 16em. */
  .options-readfirst-valuetext + .options-readfirst-reason {
    flex: 1 1 16em;
    min-width: 0;
  }
  /* A calm fault or warning said beside the value is a field message (FieldMessageLine): upright, in its type. */
  .options-readfirst-reason.options-field-message-line {
    font-style: normal;
    font-size: 13px;
    line-height: 19px;
  }
  /* Schema message panels: full width of the value column, on their own line
     directly beneath the value. */
  .options-readfirst-info-panel {
    flex-basis: 100%;
    width: 100%;
    display: flex;
    flex-flow: column;
    gap: 4px;
    margin-top: 4px;
  }
  /* Read-only companions of the value: what a chosen option means, on its own
     line under it; and a long text drawn in full in the inset. */
  .options-readfirst-choice-desc {
    flex-basis: 100%;
    width: 100%;
    min-width: 0;
    font-size: 12px;
    line-height: 1.4;
    opacity: 0.6;
  }
  /* A data provider's description, under its identity in the preview inset:
     the same quiet companion text a chosen option's description is. */
  .options-readfirst-provider-desc {
    min-width: 0;
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    opacity: 0.6;
    overflow-wrap: anywhere;
  }
  .options-readfirst-text {
    color: ${({ $color }) => $color};
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.5;
  }
`;

export const StyledRowActions = styled.div`
  display: flex;
  align-items: center;
  /* No align-self override: the actions (incl. the status dot) follow the row's
     own vertical alignment — CENTRED on the common single-line row, TOP-aligned
     (first line) on the tall rows that opt into align-items:start (descriptions /
     message panels / hash previews). */
  gap: ${ROW_ACTIONS_GAP}px;
`;

// A single status mark pinned at the row's trailing edge: one dot, color =
// severity (danger/warning/success). This is the "Focus" read-first signal that
// replaces the recessed value surface's intent stripe — attention dots carry a
// faint ring, a plain "set" dot does not. `unset` rows render no dot.
export const StyledStatusDot = styled.span<{ $color: string; $ring?: boolean }>`
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 auto;
  background: ${({ $color }) => $color};
  box-shadow: ${({ $color, $ring }) => ($ring ? `0 0 0 3px ${$color}22` : 'none')};
`;

export const StyledActionSlot = styled.span<{ $width: number; $height?: number }>`
  display: inline-flex;
  justify-content: center;
  width: ${({ $width }) => $width}px;
  flex: 0 0 auto;
  ${({ $height }) => ($height ? `height: ${$height}px; align-items: center;` : '')}
`;

export const StyledColumn = styled.div`
  display: flex;
  flex-flow: column;
`;

// The structured hash/list preview, rendered inside the value cell directly
// under the value summary. Full-width of the value column (it's a flex child of
// the wrapping value cell) so it lines up with the value, not the label gutter.
export const StyledRowInset = styled.div`
  flex-basis: 100%;
  width: 100%;
  margin-top: 4px;
`;

/**
 * The stack literal text renders in: source, ids, tokens, data strings - reqore's own (`ReqoreFonts.mono`), as
 * the expression editor's, so the code preview, the schema view's data values and the editor's text are one face.
 * It has been in reqore since 0.72.7, below the peer range (`>=0.74.0`). Never the bare generic `monospace`:
 * that is the browser's default fixed-width font (Courier in Chrome on macOS), larger than the text beside it.
 */
export const MONO_FONT_STACK = ReqoreFonts.mono;
/** The code face as a style, for an element drawn in it. */
export const CODE_FACE_STYLE = { fontFamily: MONO_FONT_STACK };
/**
 * The value types a calm form still draws in the code face: encoded content (binary, data). Every other value, a
 * host or an id included, reads in the row's own type; the classic look draws every literal in the code face.
 */
export const CALM_CODE_VALUE_TYPES: ReadonlySet<string> = new Set(['binary', 'data']);

// A collapsed code-block preview shown under the value summary for a
// `code-editor` field.  Multi-line, monospace, subtle background — matches
// the aesthetic of the classic code-view surface but small enough to sit
// inside a read-row.  Height is capped by the wrapping `ReqoreCollapsibleContent`
// so the "Show more" affordance stays useful.
export const StyledCodePreview = styled.pre<{ $bg: string; $border: string; $fg: string }>`
  margin: 0;
  padding: 8px 10px;
  border-radius: 4px;
  background: ${({ $bg }) => $bg};
  border: 1px solid ${({ $border }) => $border};
  color: ${({ $fg }) => $fg};
  font-family: ${MONO_FONT_STACK};
  font-size: 11.5px;
  line-height: 1.5;
  white-space: pre;
  overflow: auto;
  max-width: 100%;
`;

/*
 * A row sits in a place its box keeps for it (`rowPlaces`): a plain block holding the row's own node, which draws no
 * box (`display: contents`). The body's rules for its entries are about the row, so each names the row in its place
 * as well (IN_PLACE), at the rule's own specificity - `:where` adds none - and leaves the place itself alone
 * (NOT_PLACE). A row computes the styles it had as the body's own child.
 */
const IN_PLACE = ':where(.readfirst-row-place) > :where(.readfirst-row-host) >';
const NOT_PLACE = ':not(:where(.readfirst-row-place))';
const LAST_PLACE = ':where(.readfirst-row-place):last-child > :where(.readfirst-row-host) >';
const FIRST_PLACE = ':where(.readfirst-row-place):first-child > :where(.readfirst-row-host) >';

export const StyledGroupBody = styled.div<{
  $divider: string;
  $hover: string;
  $focus: string;
  /** The wash over a required group's members while one of them is hovered. */
  $groupHighlight: string;
  $success: string;
  $rowBg: string;
  $lineColor: string;
  /** Edge color for the "N more fields" row. Its own value because the row
      HAS to be seen — the divider tint that separates two fields is ~8% of the
      text color, which disappears entirely as a 1px dashed border. */
  $moreBorder: string;
  /** Calm appearance: label/value rows split by full-width hairlines. */
  $calm?: boolean;
  /** The calm section's hairline — the same edge its panel is drawn with. */
  $hairline?: string;
  /**
   * The body of a status box: its last row's bottom corners are the box's own, whatever corner the theme gives it
   * (the box's content passes them down, `contentStyle`). Elsewhere - a read list, a nested sub-form - they are 9px.
   */
  $boxCorners?: boolean;
}>`
  display: flex;
  flex-flow: column;
  position: relative;
  /* The keyboard's ring for the rows and the links in them (\`$focus\`, the one ring color). */
  --readfirst-focus: ${({ $focus }) => $focus};
  /* Exposed as a var so the inter-field divider can center itself in the gap
     (the gap differs wide vs narrow). */
  --readfirst-row-gap: 4px;
  gap: var(--readfirst-row-gap);

  /* Indent each field block under the group header by a FLUID step. The %
     resolves against this container's width (not the screen), so it tracks the
     (Field blocks no longer get a left gutter — the spine/rail that needed it are
     gone, so rows sit flush against the box, like the Focus prototype.) */
  > *${NOT_PLACE},
  > ${IN_PLACE} * {
    margin-left: 0;
  }

  /* No group spine: the "Focus" look keeps the rows flat against the box. (The
     required-group rail is a separate descendant ::after and still renders.) */

  .readfirst-row {
    display: grid;
    /* Fixed label column: the recessed value surface (::before below) starts at a
       constant x, so the label width can't flex or the stripe would drift off the
       value edge. The value column is minmax(0, 1fr) — a bare 1fr keeps its
       min-content width, so a long unbroken value (e.g. a URL) would force the
       grid wider than its container and produce a horizontal scrollbar. The 0
       minimum lets it shrink and the value cell's ellipsis take over instead. */
    grid-template-columns: ${ROW_COLUMNS};
    /* CENTRE the cells vertically: on the common single-line read row the label,
       value and status dot all sit on one centered line. Tall rows (a shown
       description, message panels or a hash preview) opt back into top-alignment
       (.readfirst-row-info-open / .readfirst-row-tall below) so the label + dot
       stay on the value's FIRST line instead of floating to the middle. */
    align-items: center;
    gap: 14px;
    /* Generous, SYMMETRIC vertical padding so a single-line row isn't cramped
       (content sits with even breathing room top + bottom); a min-height floor
       keeps the rare shorter row a comfortable tap target. */
    min-height: 40px;
    padding: 9px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: background 0.12s ease;
  }
  /* A dim hairline in the gap below each field so its start/end reads clearly.
     Absolutely positioned (not a border) so it stays straight + full-width and
     the row's rounded hover highlight is unaffected; sits in the inter-row gap. */
  .readfirst-row::after {
    content: '';
    position: absolute;
    /* Inset to the row's horizontal padding so the line spans the content, not
       the full box edge-to-edge. */
    left: ${COMPACT_ROW_PAD_X}px;
    right: ${COMPACT_ROW_PAD_X}px;
    /* Centered in the inter-field gap (which differs wide vs narrow) so the space
       above and below each line is equal. */
    bottom: calc(var(--readfirst-row-gap, 4px) / -2);
    height: 1px;
    background: ${({ $divider }) => $divider};
    opacity: 0.5;
    pointer-events: none;
    z-index: 0;
  }
  .readfirst-row:last-child::after {
    display: none;
  }
  /* A row is drawn into a node of its own, which its place in the box holds (\`rowPlaces\`, IN_PLACE above): the
     place stands where the row stands among its siblings, and the node draws no box. So a row is the last child of
     its node, always: the hairline under it is hidden for the last PLACE only. (No more specific than the rule
     above it, so the calm look's own \`.readfirst-row::after\`, later, still wins.) The rule starts with \`&\`: a
     nested selector that starts with a pseudo-class (\`:where(…)\`) is joined to the box itself, with no space, as
     \`:hover\` is, so without it the rule named a box that is itself a place and hid nothing. */
  .readfirst-row-host {
    display: contents;
  }
  .readfirst-row-host > .readfirst-row::after {
    display: block;
  }
  & ${LAST_PLACE} .readfirst-row::after {
    display: none;
  }
  /* A row lights up under a pointer that hovers. A finger's tap leaves the browser's :hover on what it tapped
     until the next tap elsewhere, so on a touch screen the row stayed lit after the tap as if it were chosen
     (FormEngine · A Row Stacks On A Phone, a tap on its link). The keyboard's focus lights it on any device. */
  @media (hover: hover) {
    .readfirst-row:hover {
      background: ${({ $hover }) => $hover};
    }
  }
  .readfirst-row:focus-visible {
    outline: 2px solid var(--readfirst-focus);
    outline-offset: -2px;
    background: ${({ $hover }) => $hover};
  }
  /* A hidden (not-yet-added) field surfaced by the search is dimmed. */
  .readfirst-row-hidden {
    opacity: 0.65;
  }
  /* The "N more fields" control IS a field row — same grid, same padding, same
     hover — so it lines up with the rows above instead of floating as a scrap
     of text in the box's corner. A dashed edge and a lower-contrast label are
     what say it is not itself a field: nothing here can be set.

     It spans both content columns because it has no label/value split, and it
     drops the inter-row hairline (the ::after rule) since it always sits last. */
  .readfirst-more-row {
    grid-template-columns: minmax(0, 1fr) auto;
    border: 1px dashed ${({ $moreBorder }) => $moreBorder};
    background: transparent;
    width: 100%;
    text-align: left;
    font: inherit;
    color: inherit;
    /* The dashed edge replaces the hairline; two lines would read as a divider
       AND a border stacked. */
    margin-top: 2px;
  }
  .readfirst-more-row::after {
    display: none;
  }
  @media (hover: hover) {
    .readfirst-more-row:hover {
      background: ${({ $hover }) => $hover};
      border-style: solid;
    }
  }
  .readfirst-more-row:focus-visible {
    outline: 2px solid var(--readfirst-focus);
    outline-offset: -2px;
  }
  /* The chevron points the way the click goes: down to reveal, up to fold. */
  .readfirst-more-row .readfirst-more-chevron {
    transition: transform 0.15s ease;
  }
  .readfirst-more-row[aria-expanded='true'] .readfirst-more-chevron {
    transform: rotate(180deg);
  }
  /* A disabled field (schema disabled flag or unmet dependencies) is not a
     click target — no hover invite, not-allowed cursor; a lock replaces the
     pencil. */
  /* A disabled field reads dimmed (its name + value at 0.6) — clearly inactive. */
  .readfirst-row-disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
  .readfirst-row-disabled:hover {
    background: transparent;
  }
  /* Required-group linkage: hovering a member highlights every sibling row —
     just a background tint, no left stripe (that reads as an intent edge). */
  .readfirst-row-group-highlight {
    background: ${({ $groupHighlight }) => $groupHighlight};
  }
  .readfirst-row-flash {
    animation: readfirstRowFlash 1.4s ease;
  }
  /* The same animation under another name: a row that flashes again alternates between the two, and a new
     animation name is what starts an animation again (the class stays on once it has played). */
  .readfirst-row-flash.readfirst-row-flash-again {
    animation-name: readfirstRowFlashAgain;
  }
  @keyframes readfirstRowFlash {
    0% {
      background: ${({ $focus }) => `${$focus}59`};
    }
    100% {
      background: transparent;
    }
  }
  @keyframes readfirstRowFlashAgain {
    0% {
      background: ${({ $focus }) => `${$focus}59`};
    }
    100% {
      background: transparent;
    }
  }
  /* A scalar row being edited in place: the real editor replaces the value
     cell. The row stops being a click target (the editor owns the clicks) and
     keeps a constant active background. Vertical padding is tightened so the
     editor fits inside the same ~38px the read row occupies — switching into
     (and out of) inline editing must not shift the rows around it. */
  .readfirst-row-editing {
    cursor: default;
    /* Top-anchor the cells: with multi-line editors (e.g. allowed-values =
       input + picker), per-cell centering gives every control a different
       anchor. Instead everything aligns to the FIRST editor line — label and
       the ✓/↺ cluster get small offsets to sit optically centered on it. */
    align-items: start;
    background: ${({ $hover }) => $hover};
    /* No top padding (the per-cell nudges below anchor the editor to the first
       line), but a real BOTTOM padding so the editor never sits flush against
       the row's bottom edge — a tall input used to look clipped/unfinished. */
    padding-top: 0;
    padding-bottom: 9px;
    /* Tighter column gap: the editor's trailing template ⋮ and our ✓ should
       read as one control cluster, not two separated groups. */
    column-gap: 6px;
  }
  /* Center each cell's content on the row's ~38px first-line band. The label
     text (+10) and the ✓/↺ cluster (+3) were already nudged, but the editor
     cell was not — so a single-line input sat ~3px above the buttons. A 32px
     control needs +3 to center in 38px, so the editor gets the same offset and
     lines up with the buttons. (A multi-line editor's first line lands on the
     band too; its extra rows grow downward.) */
  .readfirst-row-editing > div:nth-child(1) {
    padding-top: 10px;
  }
  .readfirst-row-editing > div:nth-child(2) {
    padding-top: 3px;
  }
  .readfirst-row-editing > div:nth-child(3) {
    padding-top: 3px;
  }
  /* A read-only row is not a control. No pointer and no hover tint, because a
     click does nothing; and its value wraps in full — the row is the only
     rendering the value gets, so a line cut with an ellipsis would be the
     reader's whole answer. */
  .readfirst-row-read {
    cursor: default;
  }
  .readfirst-row-read:hover {
    background: transparent;
  }
  .readfirst-row-read .options-readfirst-valuetext {
    white-space: pre-wrap;
    overflow: visible;
    text-overflow: clip;
    overflow-wrap: anywhere;
  }
  @media (hover: hover) {
    .readfirst-row-editing:hover {
      background: ${({ $hover }) => $hover};
    }
  }

  /* Narrow FORMS (phone / slim drawer): stack each row — label + actions share
     the first line, the value cell (or the inline editor) takes the width
     beneath. The class is set where the value column would be narrower than
     COMPACT_MIN_VALUE_WIDTH beside the measured label column (isCompactNarrow),
     from the measured wrap width (react-use useMeasure) rather than a viewport
     media query, so a slim desktop drawer stacks too.
     The 3 row children are placed explicitly:
     label (1,1) · actions (1,2) · value (2, span both). */
  /* Generous breathing room BETWEEN fields when stacked — far easier to scan and
     less overwhelming on a phone. */
  &.readfirst-narrow {
    --readfirst-row-gap: 18px;
  }
  /* A narrow form (a phone): an open field inside another form's open field (a record in a list of records, its
     checks) gives its editor, a form of its own, the card's whole width; the card's heading keeps its inset. Inset
     at both sides at every level, a check's form three levels down was left about half a phone, and its labels broke
     inside a word. The outermost card keeps its inset: it sits in its section's bleed, and its forms' edges are
     drawn inside the section's. The nested form's rows bring their own inset. */
  &.readfirst-narrow
    .options-readfirst-card
    .options-readfirst-card${CARD_HOLDS_A_FORM} {
    padding-left: 0;
    padding-right: 0;
  }
  &.readfirst-narrow
    .options-readfirst-card
    .options-readfirst-card${CARD_HOLDS_A_FORM}
    > .options-readfirst-card-header {
    padding-left: ${CALM_INSET};
    padding-right: ${CALM_INSET};
  }
  &.readfirst-narrow .readfirst-row {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: ${STACKED_ROW_LINE_GAP}px 14px;
    position: relative;
  }
  &.readfirst-narrow .readfirst-row > :nth-child(1) {
    grid-column: 1;
    grid-row: 1;
  }
  &.readfirst-narrow .readfirst-row > :nth-child(3) {
    grid-column: 2;
    grid-row: 1;
  }
  &.readfirst-narrow .readfirst-row:not(.readfirst-more-row) > :nth-child(2) {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  /* A cramped form (isCompactCramped): an open row's label takes the whole first line, and its actions a line of their
     own after the editor, at its end, so a long label is not left a word's width beside them. */
  &.readfirst-narrow.readfirst-cramped .readfirst-row-editing > :nth-child(1) {
    grid-column: 1 / -1;
  }
  &.readfirst-narrow.readfirst-cramped .readfirst-row-editing > :nth-child(3) {
    grid-column: 1 / -1;
    grid-row: 3;
    justify-self: end;
  }
  /* its description under the actions there, as it is under the editor elsewhere */
  &.readfirst-narrow.readfirst-cramped .readfirst-row-editing > .options-readfirst-open-desc {
    grid-row: 4;
  }
  /* Read (non-editing) rows: float the trailing actions (status dot + the
     hover-revealed delete/revert) out of the grid flow so a delete button can't
     inflate the first row and push the value down. They're pinned to a band the
     height of the LABEL line and vertically centered in it — so the dot always
     sits at the same place (centered on the field name), never the bare corner. */
  &.readfirst-narrow .readfirst-row:not(.readfirst-row-editing) > :nth-child(3) {
    position: absolute;
    top: 2px;
    right: 10px;
    height: 22px;
  }
  &.readfirst-narrow .readfirst-row:not(.readfirst-row-editing, .readfirst-more-row) > :nth-child(1) {
    padding-right: 46px;
  }

  /* Focus calm rows: NO recessed value surface and NO intent stripe. Row status
     is carried by the trailing status dot; message/preview panels keep their own
     intent backgrounds. The (now invisible) pseudo is retained only to preserve
     the block's positioning/stacking context that the required-group rail and its
     cluster nodes resolve against — removing it would unmoor them. */
  > *:not(.options-readfirst-card)${NOT_PLACE},
  > ${IN_PLACE} *:not(.options-readfirst-card) {
    position: relative;
  }
  > *:not(.options-readfirst-card)${NOT_PLACE}::before,
  > ${IN_PLACE} *:not(.options-readfirst-card)::before {
    content: '';
    position: absolute;
    inset: 0;
    left: ${PANEL_LEFT_CSS};
    background: transparent;
    pointer-events: none;
    z-index: 0;
  }
  /* Content rides above the surface layer — except the cluster node, which is
     absolutely positioned in the gutter and must keep its own positioning. */
  > *:not(.options-readfirst-card)${NOT_PLACE} > *:not(.options-readfirst-node),
  > ${IN_PLACE} *:not(.options-readfirst-card) > *:not(.options-readfirst-node) {
    position: relative;
    z-index: 1;
  }

  /* (The required-group connection rail was removed — the "One of the below is
     required" box now carries the grouping.) */

  /* Tall rows top-anchor (overriding the row's centered default) so the label and
     dot stay on the value's FIRST line rather than floating to the vertical
     middle: .readfirst-row-info-open = a shown short_desc grows the LABEL;
     .readfirst-row-tall = message panels / a hash preview grow the VALUE cell. */
  .readfirst-row-info-open,
  .readfirst-row-tall {
    align-items: start;
  }
  /* Narrow stacks label-over-value: the value sits on the line below the label,
     slightly indented under it, so it reads as the label's. */
  &.readfirst-narrow .readfirst-row:not(.readfirst-more-row) > :nth-child(2) {
    padding-left: ${COMPACT_STACKED_VALUE_INDENT}px;
  }
  &.readfirst-narrow > *:not(.options-readfirst-card)${NOT_PLACE}::before,
  &.readfirst-narrow > ${IN_PLACE} *:not(.options-readfirst-card)::before {
    left: 0;
  }
  /* Touch layouts have no hover: a slot reserved for the hover-revealed edit
     pencil is permanent dead space that insets every chip from the edge —
     drop it (rows are tap-to-edit; the lock/add slots stay, they're static). */
  &.readfirst-narrow .options-readfirst-trailing-hover-only {
    /* !important: the slot carries an inline display for the desktop layout. */
    display: none !important;
  }
  /* Stacked rows: keep them tight (match the Focus prototype). The min-height is
     dropped so a 2-line label+value row sizes to its content instead of being
     padded out to 38px. The in-place editor keeps zero padding (below). */
  &.readfirst-narrow .readfirst-row {
    padding-top: 2px;
    padding-bottom: 2px;
    min-height: 0;
  }
  &.readfirst-narrow .readfirst-row-editing {
    padding-top: 0;
    padding-bottom: 0;
  }

  /* CALM appearance — a section of label/value rows split by hairlines.

     Every entry the body holds (a row, the column an open row sits in, a
     group heading, the one-of cluster, the "N more fields" control) is drawn
     edge to edge with ONE full-width hairline above it, the same color as the
     section's own edge. The first entry's line is the one under the section
     header (a minimal header draws none of its own). Two things take no line,
     because a heading and the rows it heads read as one block: the entry right
     under a group heading (or its subtitle), and the first row under the
     cluster's sentence.

     Rows lose their rounded hover pill and the inset hairline between them, and
     take the section's 16px inset. Placed last so it wins over the narrow
     rules above, which a phone-width calm form also matches. */
  ${({ $calm, $hairline, $boxCorners }) =>
    $calm ?
      css`
        && {
          --readfirst-row-gap: 0px;
          gap: 0;
        }
        && > *${NOT_PLACE},
        && > ${IN_PLACE} *,
        && > .options-readfirst-required-cluster > *${NOT_PLACE},
        && > .options-readfirst-required-cluster > ${IN_PLACE} * {
          border-top: 1px solid ${$hairline};
        }
        && > .options-readfirst-group-label + *,
        && > .options-readfirst-group-label + ${IN_PLACE} *,
        && > .options-readfirst-group-subtitle + *,
        && > .options-readfirst-group-subtitle + ${IN_PLACE} *,
        && .options-readfirst-required-cluster-header,
        && .options-readfirst-required-cluster-header + *,
        && .options-readfirst-required-cluster-header + ${IN_PLACE} * {
          border-top: 0;
        }
        && .readfirst-row {
          min-height: 44px;
          padding: 10px ${CALM_INSET};
          border-radius: 0;
        }
        && .readfirst-row::after {
          display: none;
        }
        /* The open row keeps the read row's band: 3px above the editor's 32px
           control centers it where the read row centered its text. */
        && .readfirst-row-editing {
          padding-top: ${CALM_OPEN_ROW_PAD_TOP}px;
          padding-bottom: ${CALM_OPEN_ROW_PAD_BOTTOM}px;
        }
        /* A status box's body: Reqore pads the box's content at its sides as it pads
           its title, so the rows' own inset is taken back here - their text starts on
           the title's edge, and their bands and hairlines reach the box's edges (the
           content clips them there). The section's rounded bottom corners, which a
           full-bleed hover or an open row's tint would otherwise square off, are the
           box's: each element down to the last row inherits them. */
        ${$boxCorners ?
          css`
            && {
              --readfirst-inset: var(--reqore-panel-inset-x, ${CALM_SECTION_INSET}px);
              margin-left: calc(-1 * var(--readfirst-inset));
              margin-right: calc(-1 * var(--readfirst-inset));
            }
            &&,
            && > :where(.readfirst-row-place):last-child,
            && > :where(.readfirst-row-place):last-child > :where(.readfirst-row-host),
            && > :last-child > :where(.readfirst-row-place):last-child,
            && > :last-child > :where(.readfirst-row-place):last-child > :where(.readfirst-row-host) {
              border-bottom-left-radius: inherit;
              border-bottom-right-radius: inherit;
            }
          `
        : ''}
        && > :last-child${NOT_PLACE},
        && > :last-child${NOT_PLACE} > :last-child${NOT_PLACE},
        && > ${LAST_PLACE} *,
        && > ${LAST_PLACE} * > :last-child,
        && > :last-child > ${LAST_PLACE} * {
          border-bottom-left-radius: ${$boxCorners ? 'inherit' : '9px'};
          border-bottom-right-radius: ${$boxCorners ? 'inherit' : '9px'};
        }
        /* "N more fields" is a quiet last row: the hairline above it says where
           the section's fields end; a dashed box around it said it again. */
        && .readfirst-more-row {
          border: 0;
          border-top: 1px solid ${$hairline};
          margin-top: 0;
        }
        &&.readfirst-narrow {
          --readfirst-row-gap: 0px;
        }
        &&.readfirst-narrow .readfirst-row {
          padding: 10px ${CALM_INSET};
          min-height: 0;
        }
        &&.readfirst-narrow .readfirst-row-editing {
          padding-top: ${CALM_OPEN_ROW_PAD_TOP}px;
          padding-bottom: ${CALM_OPEN_ROW_PAD_BOTTOM}px;
        }
        /* On a touch screen an open field's name, which closes it, is a finger's target: it takes its whole cell in
           the label column, from the row's top edge to its bottom edge (beside its editor) or to the editor's top
           (above it, on a phone) - 54px and 40px where the name is 16px tall. Under the name's help (?), which keeps
           its own taps, and never past its row or over the editor. */
        @media ${COARSE_POINTER_QUERY} {
          && .readfirst-row-editing > .options-readfirst-label-block {
            align-self: stretch;
            position: relative;
            isolation: isolate;
          }
          && .readfirst-row-editing > .options-readfirst-label-block > [role='button']::before {
            content: '';
            position: absolute;
            inset: -${CALM_OPEN_ROW_PAD_TOP}px 0 -${CALM_OPEN_ROW_PAD_BOTTOM}px;
            z-index: -1;
          }
          &&.readfirst-narrow .readfirst-row-editing > .options-readfirst-label-block > [role='button']::before {
            bottom: -${STACKED_ROW_LINE_GAP}px;
          }
        }
        &&.readfirst-narrow .readfirst-row:not(.readfirst-row-editing) > :nth-child(3) {
          top: 10px;
          right: ${CALM_INSET};
        }
        /* READ mode is one list with no section around it — usually inside a
           card the host already drew — so it adds no panel and no inset of its
           own: the rows sit flush with the host's content edge, split by the
           same hairlines, with no line above the first. */
        &&.readfirst-read-list > :first-child${NOT_PLACE},
        &&.readfirst-read-list > ${FIRST_PLACE} * {
          border-top: 0;
        }
        /* A plain form (CALM_PLAIN_BLEED): its rows' words on its own edges, their bands out in the host's
           margin. Everything inset inside it (an open card, a sub-form) starts from the same, smaller inset. */
        &&.readfirst-plain-list {
          --readfirst-inset: ${CALM_PLAIN_BLEED}px;
          margin-left: calc(-1 * var(--readfirst-inset));
          margin-right: calc(-1 * var(--readfirst-inset));
        }
        /* A sub-form nested in a row draws no section either — the item it sits
           in is the card — so its first row has no line above it. It keeps the
           rows' inset: these rows are controls, and a hover band or an open row
           flush with the text would crowd it. */
        &&.readfirst-nested-list > :first-child${NOT_PLACE},
        &&.readfirst-nested-list > ${FIRST_PLACE} * {
          border-top: 0;
        }
        &&.readfirst-read-list .readfirst-row,
        &&.readfirst-read-list .options-readfirst-group-label,
        &&.readfirst-read-list .options-readfirst-group-subtitle {
          padding-left: 0;
          padding-right: 0;
          margin-left: 0;
        }
        &&.readfirst-read-list.readfirst-narrow
          .readfirst-row:not(.readfirst-row-editing)
          > :nth-child(3) {
          right: 0;
        }
      `
    : ''}
`;

// One absorbed sibling, rendered inside its host row's container rather than
// on a row of its own (see `absorb_fields`). The pair this exists for is a code
// editor and its language: reading them as two unrelated rows one above the
// other said they were separate decisions, and they are not.
//
// Laid out as label-then-control on one line so it reads as a property of the
// element it now sits in, and separated from the editor below it by a hairline
// rather than a gap — the two share one container, so the seam has to look like
// a division inside it and not like two stacked things.
export const StyledAbsorbedField = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => `${theme.main}22`};
`;

export const StyledAbsorbedLabel = styled(ReqoreP)`
  flex: 0 0 auto;
  margin: 0;
`;
