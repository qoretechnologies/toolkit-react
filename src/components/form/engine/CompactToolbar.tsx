import { IFormEngineLabels, useReqraftLabels } from '../../../helpers/reqraftLabels';
import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqoreDropdown,
  ReqoreInput,
} from '@qoretechnologies/reqore';
import { IReqoreControlGroupProps } from '@qoretechnologies/reqore/dist/components/ControlGroup';
import {
  IReqoreDropdownItem,
  TReqoreDropdownItems,
} from '@qoretechnologies/reqore/dist/components/Dropdown/list';
import { useReqoreTheme } from '@qoretechnologies/reqore/dist/hooks/useTheme';
import React, { memo } from 'react';
import styled, { css } from 'styled-components';
import { useContext } from 'use-context-selector';
import { getCompactToolbarInks } from './compactToolbarColors';
import { CompactToolbarContext, TCompactSort } from './compactToolbarContext';
import { getCalmAttentionColours, getThemeTextColour, useIsCalmForm } from './formAppearance';

// Field sort modes, listed in the Fields menu's "Sort by" submenu. 'schema' is
// the default (the schema's declared order); the rest reorder within each group.
const sortModes = (
  words: IFormEngineLabels
): { value: TCompactSort; label: string; tooltip: string }[] => [
  { value: 'schema', label: words.sortDefault, tooltip: words.sortDefaultTooltip },
  { value: 'alpha', label: words.sortAlpha, tooltip: words.sortAlphaTooltip },
  { value: 'alpha-desc', label: words.sortAlphaDesc, tooltip: words.sortAlphaDescTooltip },
  { value: 'unset', label: words.sortUnset, tooltip: words.sortUnsetTooltip },
  { value: 'invalid', label: words.sortInvalid, tooltip: words.sortInvalidTooltip },
];

// The classic "Focus" header (and the calm look's concise one): a summary line
// (Incomplete · {set} of {total} set · {attention} need attention → {pct}%) above
// a SEGMENTED meter — a green run (set) then an amber run (needs attention) then
// the empty remainder.
const StyledCompletion = styled.div<{ $calm?: boolean }>`
  display: flex;
  flex-flow: column;
  gap: 8px;
  padding: 0 2px;
  /* Calm: one line — the summary, then a short meter beside it — that wraps
     the meter under the words where there is no room for both. */
  ${({ $calm }) =>
    $calm ?
      css`
        flex-flow: row wrap;
        align-items: center;
        gap: 6px 14px;
      `
    : ''}
`;
const StyledCompletionLine = styled.div`
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
`;
// The classic look's meter. The calm look draws none: it repeated the count beside it.
const StyledMeter = styled.div<{
  $set: number;
  $attention: number;
  $track: string;
  $set_c: string;
  $att_c: string;
}>`
  position: relative;
  height: 4px;
  border-radius: 3px;
  width: 100%;
  overflow: hidden;
  background: ${({ $track }) => $track};
  /* No per-segment radius — the container's overflow:hidden + radius rounds only
     the OUTER corners, so the green/amber runs meet flush (no notch). */
  &::before,
  &::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
  }
  /* green run: 0 → set% */
  &::before {
    left: 0;
    width: ${({ $set }) => $set}%;
    background: ${({ $set_c }) => $set_c};
  }
  /* amber run: set% → set%+attention% */
  &::after {
    left: ${({ $set }) => $set}%;
    width: ${({ $attention }) => $attention}%;
    background: ${({ $att_c }) => $att_c};
  }
`;
// One shared text size for the whole summary line, so "Incomplete", "1 of 6 set" and
// "N need attention" all read at the same scale (no chips, no size jumps).
const StyledSummary = styled.span<{ $color?: string }>`
  font-size: 13px;
  white-space: nowrap;
  color: ${({ $color }) => $color || 'inherit'};
`;
const StyledAttentionLink = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  &:hover {
    text-decoration: underline;
  }
`;
/*
 * Calm: where the form stands, in one quiet line under the filter, at the size of the fields' own text: what needs
 * attention (a link to it), what is still to fill in, then how much is set ("2 need attention → · 46 of 48 set"); with
 * nothing outstanding, "Everything required is set". No status word, no meter and no percentage: they repeated the
 * count and competed with the fields.
 */
const StyledCalmLine = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 8px;
  padding: 0 2px;
  & > span {
    font-size: 14px;
  }
`;
// The percentage, pushed to the far right of the summary line.
const StyledPct = styled.span`
  margin-left: auto;
  font-weight: 700;
  font-size: 17px;
  white-space: nowrap;
`;

/**
 * The compact form's sticky toolbar (completion meter + field filter + "Fields"
 * menu). Rendered as the `as` component of the header panel's actions, so Reqore
 * instantiates it and may inject layout props (`fixed`, `customTheme`, …) — those
 * are spread onto the root control group, with `fluid`/`fixed={false}` forcing
 * the toolbar to fill the (label-less) header. All form state/handlers arrive via
 * `CompactToolbarContext`.
 */
export const CompactToolbar = memo((reqoreProps: Partial<IReqoreControlGroupProps>) => {
  const feWords = useReqraftLabels().formEngine;
  const {
    parts,
    readOnly,
    invalidCount,
    attentionCount: fieldAttentionCount,
    attentionFaultCount: fieldAttentionFaultCount,
    attentionBoxFaults,
    outsideAttentionCount = 0,
    onRevealOutside,
    readinessLabels,
    completion,
    showInvalidOnly,
    onToggleInvalidOnly,
    hasMultipleOptions,
    compactQuery,
    setCompactQuery,
    requiredOnly,
    setRequiredOnly,
    compactSort,
    setCompactSort,
    showFieldTypes,
    onToggleFieldTypes,
    showAllDescriptions,
    onToggleAllDescriptions,
    filteredCount,
    canRevert,
    onAddOptionalField,
    onAddAll,
    onResetDefaults,
    onRevertAll,
  } = useContext(CompactToolbarContext);

  // The line counts what the host found outside the fields too (`outsideAttention`): a
  // form is not "Ready" while the page around it says something is missing.
  const attentionCount = fieldAttentionCount + outsideAttentionCount;
  const attentionFaultCount = fieldAttentionFaultCount + outsideAttentionCount;
  // With nothing to show among the fields, the link goes to where the problem is.
  const handleAttentionClick =
    !fieldAttentionCount && outsideAttentionCount && onRevealOutside ?
      onRevealOutside
    : onToggleInvalidOnly;

  const theme = useReqoreTheme();
  const calm = useIsCalmForm();
  const intents = (theme.intents || {}) as Record<string, string>;
  /* "N need attention →" / "N to fill in →" is a toggle (show only those fields), so it
     is one: a button a keyboard reaches, which says whether it is on. A host that turns
     it on for a person (a blocked submit) reads `aria-pressed` rather than guessing,
     since the toolbar draws a different link once something becomes a fault. */
  const attentionToggleProps = {
    className: 'options-readfirst-attention-link',
    role: 'button',
    tabIndex: 0,
    'aria-pressed': !!showInvalidOnly,
    onClick: handleAttentionClick,
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleAttentionClick?.();
      }
    },
  };
  const cSuccess = intents.success || '#4a7110';
  const { fault: cWarning, pending: cQuiet } = getCalmAttentionColours(theme);
  const cText = getThemeTextColour(theme, '#e8e8e8');
  // the summary's words in shades that read (the meter keeps the intents themselves)
  const inks = React.useMemo(() => getCompactToolbarInks(theme), [theme]);
  const cTrack = `${cText}1f`;
  // The GREEN run is what is done, not merely what has a value: a field that is
  // set but flagged belongs to the amber run, and counting it twice pushed that
  // run off the end of the track.
  // What the host found outside the fields is part of the whole: with every field set and one
  // thing missing outside them, the line read "Incomplete · 6/6 set · 1 needs attention · 100%"
  // over a full meter. While anything needs attention the meter is not full and no 100% shows.
  const whole = completion.total + outsideAttentionCount;
  const setPct = whole ? (completion.done / whole) * 100 : 0;
  // The amber run is what is WRONG. On a new form the required fields are only still
  // to fill in, so the track shows them as not done yet, without amber.
  const attentionPct = whole ? ((fieldAttentionFaultCount + outsideAttentionCount) / whole) * 100 : 0;
  const shownPct = attentionCount ? Math.min(Math.round(setPct), 99) : completion.pct;

  /* The calm line says what is left in the words of the section that holds it. A first section that reads "Needs
     attention" (a field in it is a fault) is counted whole as needing attention, as its heading counts it; one that
     reads "To fill in" (only required fields nobody has been to yet) is counted as to fill in, in the quiet color.
     A fault outside that section (an optional field its host says is wrong, a problem outside the fields) needs
     attention too. */
  const calmPieces = [
    // amber only for what is a fault; a new form's required fields are the next step, in the quiet color
    attentionFaultCount ?
      <StyledAttentionLink key='attention' $color={cWarning} {...attentionToggleProps}>
        {feWords.needAttention(attentionBoxFaults ? attentionCount : attentionFaultCount)}
      </StyledAttentionLink>
    : null,
    attentionCount > attentionFaultCount && !attentionBoxFaults ?
      attentionFaultCount ?
        <StyledSummary key='to-fill-in' $color={cQuiet}>
          {feWords.toFillInCount(attentionCount - attentionFaultCount)}
        </StyledSummary>
      : <StyledAttentionLink key='to-fill-in' $color={cQuiet} {...attentionToggleProps}>
          {feWords.toFillIn(attentionCount)}
        </StyledAttentionLink>
    : null,
    // a value that fails its check, with nothing counted as needing attention, still keeps the form from being set
    invalidCount && !attentionCount ?
      <StyledSummary key='incomplete' className='options-readfirst-status' $color={cQuiet}>
        {readinessLabels?.incomplete ?? feWords.incomplete}
      </StyledSummary>
    : null,
    completion.total ?
      <StyledSummary key='set' $color={cQuiet}>
        {feWords.setOfTotal(completion.done, completion.total)}
      </StyledSummary>
    : null,
  ].filter(Boolean);
  // As the classic line, none in a read-only form (below).
  const calmLine =
    calm &&
    parts.completion &&
    parts.completion !== 'concise' &&
    (completion.total || completion.shown) &&
    !readOnly ?
      <StyledCalmLine className='options-readfirst-completion'>
        {invalidCount || attentionCount ?
          // one separator between two pieces, its own item so the line's gap puts the same space on both sides
          calmPieces.flatMap((piece, index) =>
            index ?
              [
                <StyledSummary
                  key={`separator-${index}`}
                  className='options-readfirst-separator'
                  aria-hidden
                  $color={cQuiet}
                >
                  ·
                </StyledSummary>,
                piece,
              ]
            : [piece]
          )
        : <StyledSummary className='options-readfirst-status' $color={cQuiet}>
            {readinessLabels?.complete ?? feWords.allRequiredSet}
          </StyledSummary>
        }
      </StyledCalmLine>
    : null;

  return (
    <ReqoreControlGroup
      {...reqoreProps}
      className='options-readfirst-toolbar'
      vertical
      fluid
      fixed={false}
      gapSize='big'
    >
      {/* No completion in a read-only form. The meter answers "how much is
          left to do", and a reader can do none of it: "4/6 set · 67%" over a
          form nobody can fill in is a progress report on somebody else's
          work. The read view lists what is set, and that is the whole
          answer. */}
      {parts.completion &&
      (completion.total || completion.shown) &&
      !readOnly &&
      (!calm || parts.completion === 'concise') ?
        <StyledCompletion className='options-readfirst-completion' $calm={calm}>
          {parts.completion === 'concise' ?
            attentionCount ?
              <StyledAttentionLink
                $color={attentionFaultCount ? (calm ? cWarning : inks.warning) : cQuiet}
                {...attentionToggleProps}
              >
                {attentionFaultCount ?
                  feWords.itemsToCheck(attentionCount)
                : feWords.requiredFieldsLeft(attentionCount)}
              </StyledAttentionLink>
            : <StyledSummary className='options-readfirst-status' $color={cText}>
                {invalidCount ?
                  (readinessLabels?.incomplete ?? feWords.incomplete)
                : (readinessLabels?.complete ?? feWords.ready)}
              </StyledSummary>
          : <StyledCompletionLine>
            <StyledSummary
              className='options-readfirst-status'
              $color={
                invalidCount || attentionFaultCount ? inks.warning
                : attentionCount ? cText
                : inks.success
              }
              style={{ fontWeight: 600 }}
            >
              {/* "Ready" is a claim about the whole form, so anything the form
                  is asking for withdraws it — a value that fails validation and
                  a field the host has flagged alike. Saying Ready beside
                  "1 need attention" made the word mean nothing.

                  The other state is "Incomplete", not "Draft": it is about
                  what the form still lacks, and a form nobody has touched can
                  lack things. "Draft" means unsaved changes and belongs to the
                  batched mode's per-row chip alone. */}
              {invalidCount || attentionCount ?
                (readinessLabels?.incomplete ?? feWords.incomplete)
              : (readinessLabels?.complete ?? feWords.ready)}
            </StyledSummary>
            {/* The pieces after the word, each said once and joined by one separator: the
                figures first, then what is left to do, so a line that offers a way to it ends
                with that offer ("Incomplete · 0/5 set · 0% · 5 to fill in →"). */}
            {[
              /* "set" counts what the Set box holds: a value nothing flags. A flagged value is in
                 the attention count instead, so the line adds up ("1/7 set · 14% · 6 need
                 attention") where it used to count it twice ("3/7 set · 6 need attention").
                 A form of empty optional fields counts nothing: it is Ready, with no "0/0 set"
                 and no meter that reads as nothing done. */
              completion.total ?
                <StyledSummary key='set' style={{ opacity: inks.countOpacity }}>
                  {feWords.setOfTotal(completion.done, completion.total)}
                </StyledSummary>
              : null,
              /* Amber only for what is a fault. A new form's required fields are still to
                 fill in, which is the next step, not a warning: they are counted apart,
                 in the quiet colour. */
              attentionFaultCount ?
                <StyledAttentionLink key='attention' $color={inks.warning} {...attentionToggleProps}>
                  {feWords.needAttention(attentionFaultCount)}
                </StyledAttentionLink>
              : null,
              attentionCount > attentionFaultCount ?
                attentionFaultCount ?
                  <StyledSummary key='to-fill-in' style={{ color: cQuiet }}>
                    {feWords.toFillInCount(attentionCount - attentionFaultCount)}
                  </StyledSummary>
                : <StyledAttentionLink key='to-fill-in' $color={cQuiet} {...attentionToggleProps}>
                    {feWords.toFillIn(attentionCount)}
                  </StyledAttentionLink>
              : null,
            ]
              .filter(Boolean)
              /* One separator between two pieces, its own item so the line's gap puts the same space on
                 both sides of it. A dot written into a piece ("· 0/5 set ·") hugged one neighbour, and one
                 piece could end in a dot that the next began with ("5 to fill in → · 0%"). */
              .flatMap((piece, index) => [
                <StyledSummary
                  key={`separator-${index}`}
                  className='options-readfirst-separator'
                  aria-hidden
                  style={{ opacity: inks.countOpacity }}
                >
                  ·
                </StyledSummary>,
                piece,
              ])}
            {completion.total ?
              <StyledPct className='options-readfirst-pct'>{shownPct}%</StyledPct>
            : null}
          </StyledCompletionLine>}
          {completion.total && parts.completion !== 'concise' ?
            <StyledMeter
              className='options-readfirst-completion-bar'
              $set={setPct}
              $attention={attentionPct}
              $track={cTrack}
              $set_c={cSuccess}
              $att_c={cWarning}
            />
          : null}
        </StyledCompletion>
      : null}

      {/* The wrapper renders exactly when its one child (the search row) does —
          a wider gate here used to render the group EMPTY when the search was
          hidden (or self-hidden on a single-option form) while invalid fields
          existed, and the empty group claimed a slot in the outer
          `gapSize='big'` stack: a phantom gap between the completion meter and
          the first status box. */}
      {parts.search && hasMultipleOptions ?
        <ReqoreControlGroup vertical fluid gapSize='normal'>
          <ReqoreControlGroup fluid verticalAlign='center'>
            <ReqoreInput
              clearButtonTapArea
              fluid
              pill
              icon='Search2Line'
              iconColor='muted'
              placeholder={feWords.filterFields}
              value={compactQuery}
              intent={compactQuery ? 'info' : undefined}
              className='options-readfirst-search'
              onChange={(event: React.FormEvent<HTMLInputElement>) =>
                setCompactQuery(event.currentTarget.value)
              }
              onClearClick={() => setCompactQuery('')}
            />
            {parts.fields && !readOnly ?
              <ReqoreDropdown
                tapArea
                fixed
                flat
                filterable
                icon='Filter3Line'
                tooltip={feWords.fields}
                className='options-readfirst-fields'
                intent={requiredOnly ? 'info' : undefined}
                badge={requiredOnly ? feWords.requiredOnly : undefined}
                onItemSelect={(item: IReqoreDropdownItem) =>
                  item.value && onAddOptionalField(item.value)
                }
                items={
                  [
                    {
                      label: feWords.requiredOnly,
                      selected: requiredOnly,
                      icon: requiredOnly ? 'CheckboxCircleLine' : 'CheckboxBlankCircleLine',
                      tooltip: feWords.requiredOnlyTooltip,
                      onClick: () => setRequiredOnly((value) => !value),
                    },
                    {
                      label: feWords.showFieldTypes,
                      selected: showFieldTypes,
                      icon: showFieldTypes ? 'CheckboxCircleLine' : 'CheckboxBlankCircleLine',
                      tooltip: feWords.showFieldTypesTooltip,
                      onClick: onToggleFieldTypes,
                    },
                    // Sort by — a submenu (collapsed by default) so the five modes
                    // don't crowd the Fields menu. Reorders fields WITHIN each group
                    // (groups + required-group rails preserved); the active non-
                    // default mode shows as a badge on the parent.
                    {
                      label: feWords.sortBy,
                      icon: 'ArrowUpDownLine',
                      intent: compactSort !== 'schema' ? 'info' : undefined,
                      badge:
                        compactSort !== 'schema' ?
                          sortModes(feWords).find((mode) => mode.value === compactSort)?.label
                        : undefined,
                      items: sortModes(feWords).map((mode) => ({
                        label: mode.label,
                        tooltip: mode.tooltip,
                        selected: compactSort === mode.value,
                        icon:
                          compactSort === mode.value ?
                            'CheckboxCircleLine'
                          : 'CheckboxBlankCircleLine',
                        onClick: () => setCompactSort(mode.value),
                      })),
                    },
                    {
                      label: feWords.selectAll,
                      icon: 'MenuAddLine',
                      tooltip: feWords.selectAllTooltip,
                      disabled: filteredCount === 0,
                      onClick: onAddAll,
                    },
                    {
                      label: feWords.defaultFields,
                      icon: 'RestartLine',
                      tooltip: feWords.defaultFieldsTooltip,
                      onClick: onResetDefaults,
                    },
                    {
                      label: feWords.revertAll,
                      icon: 'HistoryLine',
                      tooltip: feWords.revertAllTooltip,
                      disabled: !canRevert,
                      onClick: onRevertAll,
                    },
                    // The individual not-yet-added fields are no longer listed here —
                    // they render as addable rows in the Optional box instead. The
                    // menu keeps only the bulk actions above (Select all / Default
                    // fields / filters).
                  ] as TReqoreDropdownItems
                }
              />
            : null}
            {parts.help ?
              <ReqoreButton
                tapArea
                fixed
                flat
                minimal={showAllDescriptions === true}
                icon={showAllDescriptions ? 'InformationFill' : 'InformationLine'}
                className='options-readfirst-descriptions'
                intent={showAllDescriptions ? 'info' : undefined}
                tooltip={
                  showAllDescriptions ? feWords.hideAllInformation : feWords.showAllInformation
                }
                onClick={onToggleAllDescriptions}
              />
            : null}
          </ReqoreControlGroup>
        </ReqoreControlGroup>
      : null}
      {calmLine}
    </ReqoreControlGroup>
  );
});
