# FormEngine — compact (read-first) mode

## What it is

`FormEngine` ([`src/components/form/engine/FormEngine.tsx`](../src/components/form/engine/FormEngine.tsx))
renders an options schema (`IQorusFormSchema`) as a form. It has two layouts:

- **Classic** (default) — every option's editor is expanded at once.
- **Compact (read-first)** — pass `compact` to render each option as a **row showing its current
  value**; clicking a row expands the real editor inline, and a **Done** action collapses it again.
  The form reads as a "configuration summary you drill into" rather than a wall of inputs.

Compact mode is purely presentational — editing flows through the **same** machinery as the classic
layout (templates, `on_change`, validation, dependents). Nothing about the schema, value shape, or
`onChange` contract changes.

## What `compact` adds

- **Read-first rows.** Each option shows a formatted summary of its value (`formatOptionValue`):
  booleans as Yes/No, `allowed_values` as their display label, lists as joined item names, rich text
  flattened to plain text, **colours** as their hex/`rgba()` string (with a swatch preview),
  **files** as their filename (with a file icon + muted size), and **hashes** as an "N fields" count.
  Empty options show **Not set**, or **Required — not set** (warning intent) when required.
- **Hash "view more" preview.** A hash row keeps its "N fields" summary and renders the hash's
  contents beneath it with the **structured tree** (`StructuredDataView` → `ReqoreDataView` — see
  the dedicated section below); whether a row gets a preview at all is gated by `getHashEntries`,
  which recognises `arg_schema` structured forms, serialized-YAML/free-hash values, and schema-less
  hashes whose entries are the server's typed envelopes (`{ type, value }` unwrapped by its strict
  shape, so an entry counts as `value1` rather than "2 fields"). The preview is wrapped in a
  reusable **`ReqraftCollapsibleContent`**: a short hash shows in full, a tall one is clipped behind
  a **gradient "Show more" fade** (a reveal button that surfaces on hover; expanding adds a
  "Show less"). Clicking a value chip (or the row itself) opens the full nested editor — the
  preview is read-first, with the tree's expand/collapse summaries owning their own clicks.
  `ReqraftCollapsibleContent` ([`src/components/collapsible/CollapsibleContent.tsx`](../src/components/collapsible/CollapsibleContent.tsx))
  is a standalone, exported, theme-aware toolkit component (extracted from the host's chat-bubble
  `CollapsibleContent` fade-reveal) so the same affordance can be reused elsewhere; the fade colour
  defaults to the Reqore theme surface (overridable via `fadeColor`).
- **Inline editing for scalars, card for complex fields.** Clicking a row mounts the real field
  (`renderOption`) — the editor is **not** mounted while collapsed, and multiple rows can be open at
  once. *Scalar* fields (string, number, bool, date, colour, selects/allowed-values, …) edit **in
  place inside the row**: the editor replaces the value cell, with a per-row **↺** (when changed) and
  a **✓** to collapse; Escape or clicking the label also collapses. *Complex* fields — anything in
  `COMPACT_COMPLEX_TYPES` (hash, list, file, richtext, any/auto, schema editors, …) plus any field
  with `arg_schema` or operators — still open the expanded **edit card** with a Done button, per the
  agreed fallback ("big fields still render a form"). Changes flow through the same
  `handleValueChange` → debounced `onChange` pipeline in both paths — the engine never persists;
  *when* to apply the emitted value (immediate vs batched commit) is the consumer's contract.
- **Completion meter + Incomplete/Ready status.** A single inline bar at the top — Incomplete/Ready status |
  `N / M fields set` | track (fills remaining) | `%` — matching the host's restyled completion strip.
  The badge is the IDE restyled-hero convention (`RestyledFields`): a minimal small `ReqoreTag`,
  **Incomplete** (warning) while any field is invalid, required-unset or needs attention, **Ready**
  (success) once everything validates — driven by the same validity data as the invalid-fields
  banner; hidden in `readOnly`. It signals form *readiness*, not unsaved changes, which is why the
  not-ready state is never called "Draft": a form nobody has touched can be Incomplete, and **Draft**
  means unsaved changes — the batched mode's per-row chip, and nothing else. Unsaved-change state is
  that chip and the per-row **↺** / "Revert all changes". (`VariantCalmTable`'s meter uses the same
  two words.) (Product save convention for
  context: creator forms auto-save to a *draft* via the host's `useInterfaceDraft` — debounced
  auto-draft + explicit Submit — so compact inline edits are draft-persisted by the consumer with no
  extra engine work.)
- **Toolbar.** A search box (filter rows by label) plus a **Fields** dropdown (`ReqoreDropdown`,
  edit-mode only) that consolidates the field-set actions: **Required only** (toggle), **Show field types**
  (toggle — annotates each row with its type, e.g. `<string>`), **Select all** (add every optional field),
  **Default fields** (drop user-added optionals + clear the filter, keeping required/preselected/loaded
  values), **Revert all changes** (undo every edit back to the loaded values), and a searchable
  **add-optional** list. Filters only affect which rows are listed — the completion meter still reflects the
  full set. ("Edit code" is *not* here — that stays IDE-side.)
- **Revert.** A changed row shows a per-field hover **↺** that restores that field to its loaded value;
  **Revert all changes** in the Fields menu restores the whole form. (Distinct from **Default fields**,
  which resets to schema defaults + drops added optionals.)
- **Batched commit (`commitMode='batched'`).** The decided save model: edits
  stage as a **draft** — each changed row gets an always-visible warning **Draft** chip (the
  product's draft convention), and a **Save / Discard bar** docks **bottom-right as a sticky,
  floating card** while anything is dirty (`N unsaved changes`) — `position: sticky` (not fixed)
  so it stays inside the form's scroll bounds when the engine renders in a drawer/panel. **Save**
  fires the new **`onCommit`** callback with the
  staged form and is **disabled while any field is invalid**; **Discard** is the existing
  revert-all. `onChange` still fires on every staged edit, flagged **`meta.draft`**, so consumers
  can live-validate without persisting. Default stays `'immediate'` (today's behaviour — no
  consumer breaks). Stories: `CompactBatchedCommit` (full stage → save → discard journey),
  `CompactBatchedCommitInvalid` (Save gated on validity).
- **Search spans hidden fields.** The top search matches *all* schema fields, not just the listed ones: a
  match that is an optional field not yet in the form is surfaced as a dimmed **"Not in form — add"** row;
  activating it adds the field and opens its editor.
- **An unmet `depends_on` withholds the field rather than offering it.** A field whose dependency is
  not fulfilled is left out of the not-yet-added list entirely — so it is absent from the addable rows,
  the Fields menu, and its **Select all** alike. All three read the one `filteredOptions` list, which is
  where the gate lives, so they cannot disagree about what is available. The rule is that
  `hasAllDependenciesFullfilled` is the *same* predicate that then refuses to let the field be edited:
  offering one it rejects can only end at a row that opens and says it is disabled. (Reported on auth
  profiles — an authentication scheme set to Permissive still offered `Cookie Name` and `Redirect URL`,
  both `depends_on: ['type=cookie']`, and both dead ends.) Fulfilling the dependency brings the rows
  back and flashes them (`dependencyLockedNames`), which is the discoverable path: pick the scheme, and
  the fields that scheme has appear. **Only the not-yet-added ones** — a field that already holds a
  value stays listed when its dependency later stops holding, rendered `readfirst-row-disabled` with the
  reason, so a value still being submitted is visible and removable instead of silently orphaned.
- **A field locked by an unmet `depends_on` does not need attention.** A `required` (or one-of
  `required_groups`) field that is listed but locked is not required while it is locked: the status
  (`getOptionStatus`) and box (`getOptionBucket`) treat it as optional, so it waits in the Optional box,
  locked, with what unlocks it, and is not in "Needs attention", the header's attention count or the
  first-attention autofocus target. Its messages say what unlocks it, not "This field is required"
  (`getOptionFieldMessages`). The field it depends on carries its own status, and that field is what
  the author has to do next. Once the dependency holds and the field is still empty, it needs attention
  again. The same rule holds for form validity (`onValidityChange`, the Incomplete/Ready status,
  `showInvalidOptionsOnly`): an EMPTY locked field does not apply, so it does not make the form
  incomplete — otherwise a check of kind Equals could never be saved because Minimum, required for
  Between alone, is empty, and a form whose only gaps are fields nobody can fill in would read
  Incomplete with nothing under "Needs attention". A value a locked field still holds is validated
  as before. (`getUnresolvedRequiredOptions`, which decides whether a form is needed at all before
  any is shown, still reports a locked required option as unresolved, reason `dependency`.) Stories: `CompactLockedRequiredNeedsNoAttention`,
  `CompactUnlockedRequiredNeedsAttention`.
- **Sticky-top toolbar.** The completion meter + search + Fields menu are wrapped in a `position: sticky;
  top: 0` header (opaque background masks rows scrolling beneath), so filtering and adding optional fields
  stay reachable while scrolling a long form. (Replaced an earlier bottom "Additional options" bar that, as
  the last child of the scroll content, could never actually pin to the viewport.)
- **Zebra field blocks + spacing (no dividers) + mobile left rail.** Every field block (a row, or
  the wrapper carrying a row plus its message strips / hash preview) gets an alternating
  theme-derived tint — 3% on desktop, 5% on narrow forms — and blocks separate with an **8px gap**
  at all widths; the old hairline dividers were retired (zebra + space carry the separation). Each
  field owns a visible territory and strips never float ownerless. Narrow forms additionally indent
  content 12px under the label (left rail) and use slightly taller inner padding. Edit cards keep
  their own surface.
- **No horizontal overflow.** The row grid's value column is `minmax(0, 1fr)` and the value cell has
  `min-width: 0`, so a long value never forces a horizontal scrollbar.
- **Long values wrap; addresses are links.** An editable row's plain-text value wraps, breaking
  anywhere a long unbroken token needs it, up to **three lines** (a line clamp; the full value is
  in the row's editor, and on hover via `title`).
  A read-only row is the only rendering its value gets, so it wraps in full, a long text moving to the
  inset under the row with "Show more". A value that is an `http:` or `https:` address (`webLinkOf`; no
  other scheme) is drawn as a link in both: it opens in a new tab, a click or Enter on it follows it
  without opening the row, it has its own accessible name ("… (opens in a new tab)") and a focus ring,
  and its address is copied as any link's is. It was one line with an ellipsis, and an address lost its
  end at every width. Stories: `ARowStacksOnAPhone`, `ARowStacksWhereItsValueWouldBeNarrow`.
- **Field info: intent stripe + message strips** (the decided "stripe-expand" display,
  2026-06-11 — see `COMPACT_INFO_DISPLAY.md`, whose first section says what is built today).
  Rows carrying critical (Tier 1: danger/warning) messages get a 3px intent edge-stripe, and
  the schema/validation/dependency messages show as slim `ReqoreMessage` strips under the row.
  The per-row ⓘ toggle is gone (compact engine redesign): `short_desc` shows under the name
  while the toolbar's ⓘ is on (and is the name's hover), and `desc` is the `?` beside the name,
  shown when the option has a description (`desc` or `short_desc`) or a type in words; the `?` is a button in the tab order (`tiny`,
  `small` on a touch screen). What an option takes is in its name's hover and its help, and beside
  its name, in words ("Text"), only with "Show all field information" or "Show field types". While a row is edited inline, the editor's own
  schema-message strip is suppressed — the strips below the editing row are the single
  renderer. Stories: `CompactShowcase` (+`Mobile`).
- **Accessibility.** Read-first rows are real controls (`role="button"`, `tabIndex={0}`, Enter/Space
  activate, visible focus ring), not just click handlers; the Done button and dropdowns are native buttons.
- **The caret follows the row that opens.** An opened row moves the caret into the control it offers —
  whatever that control is. `findRowFocusTarget` ([`rowFocus.ts`](../src/components/form/engine/rowFocus.ts))
  prefers a text-entry control (`input` / `textarea` / `contenteditable`) and otherwise takes the first
  other focusable one (a `<button>` selector, a `[tabindex]` reqore checkbox — a pick-one's choices are
  not inputs), ignoring an absorbed sibling's editor and the schema-message strip, which belong to other
  fields. The row is revealed first — `scrollIntoView({ block: 'nearest' })` on the ROW, a no-op when it
  is already visible — because a caret below the fold changes nothing on screen while the next keystroke
  goes somewhere invisible; focus itself then uses `preventScroll` so nothing moves twice. A caller that
  wants the row **opened without the caret** uses `expandFirstRequired` rather than
  `autoFocusFirstRequired`. The search is re-run by a one-shot `MutationObserver` on the row's value cell,
  so an editor that mounts its control several commits later (a host editor resolving a catalogue) still
  gets the caret, and it gives up the moment the caret is somewhere outside this row. Stories:
  `CompactAutoFocusFirstRequired`, `CompactAutoFocusPickOneFirstQuestion`,
  `CompactAutoFocusNonFocusableFirstField`, `CompactAutoFocusLateMountingEditor`.
- **A row the AUTHOR opens into a picker opens the picker with it.** Read-first belongs to the
  COLLAPSED row; it must not be the answer twice. A picker's editor is a closed trigger printing the
  value the read row had just printed, so the row opened, nothing on screen changed, and changing the
  value still cost a second click ("clicking on a closed option like 'Kind' opens the option, but the
  same chosen value is displayed"). The row decides — it is the only party that knows both that the
  author opened it (rather than the form) and which control it offers (`findRowFocusTarget`, the same
  scan that hands over the caret) — and the control obeys, through
  **`RowOpenPickerContext`** ([`rowOpenPicker.ts`](../src/components/form/engine/rowOpenPicker.ts)), a
  one-shot `true` scoped to the row's own editor. A control declares itself a picker with
  **`aria-haspopup`** (`isClosedPickerTrigger` in `rowFocus.ts`), which is the attribute's own meaning
  and the existing contract with assistive technology — so a host's editor opts in by being accessible.
  A context value rather than a synthetic click on the trigger: reqore's popover binds its click
  listener in an effect keyed on the trigger element arriving, so a click dispatched from the row's
  effect lands before anything is listening.
  Read-first is kept where it still says something, and each of these is a term in the condition:
  the collapsed row itself; a row the FORM opened (`initialExpandedOptions` — an address, or
  qorus-ide's diagram showing a step — and `autoFocusFirstRequired`, which promises the caret and
  only the caret); and the edit CARD a complex field opens, which is a form in its own right whose
  first control is one of several. Stories: `CompactRowOpensItsPicker`,
  `CompactTextRowOpensItsTextBox`; tests: `__tests__/compactRowClickOpensThePicker.test.tsx`.
- **Grouping.** Rows are grouped by each option's raw `group` key into collapsible `ReqorePanel` sections,
  each with a `✓ all set` / `⚠ N to resolve` badge (the catch-all `optional` group shows `N optional`
  instead). Display per group (label / icon / subtitle / order) is
  supplied by the consumer via the **`groups`** prop (the server sends only the bare group key — see
  research below); anything omitted defaults to a title-cased key, no icon, and schema order. Ungrouped
  required/preselected fields fall back to `general`, everything else to `optional`
  (`getOptionGroup` / `getOptionGroupLabel`).
- **Dedicated layout.** Compact does **not** reuse the classic `ReqoreCollection` card-per-field layout —
  it renders its own flat rows (label | value | action, zebra blocks + spacing) so it reads like the
  host's restyled creator rather than a wall of cards. The classic always-expanded path is untouched.
- **Choices, however they are written.** An `allowed_values` entry is read the same way everywhere it is
  drawn, compared or validated (`allowedValueOf` / `allowedValueName` in `src/helpers/allowedValues.ts`): its
  value from its envelope (`{value: {type, value}}`, what the server sends), a bare value (`{value: 'x'}`) or
  its name (`{name: 'x'}`), and its name from `display_name`, else `name`, else the value. A picker that read
  the envelope only drew a bare entry as an empty box no click could tick. Tests:
  `__tests__/allowedValueShapes.test.tsx`.
- **Code is shown as the host shows code.** A `code-editor` value's read-first preview (and a read-only form's
  code) is drawn by the host's `codePreviewRenderer` when it gives one, else by its own code editor
  (`componentOverrides['code-editor']`) read-only, given what the field inherits (its language,
  `resolveInheritProps`), so it is highlighted and has its language server; a plain `<pre>` only where the host
  gives neither. reqraft ships no code editor. The stories use
  `src/stories/CodeEditorStandin.tsx`, a stand-in that draws code a line per line, numbered and coloured, and
  real Qore samples. Tests: `__tests__/readOnlyCodeUsesTheHostEditor.test.tsx`.
- **One choice of a few is a radio, its picture beside its name.** A short list of choices (three or fewer) is
  radios for one value and checkboxes for several; a choice with an `image` (a language's logo) has it beside its
  name and keeps its radio (see the rules below); a collapsed row that carries an absorbed choice names it and
  shows its picture ("Qore" with its logo, not `qore`). Story: `CompactRowAbsorbsLanguage`.
- **A reference nothing names says so.** A chip names its reference from the catalogue. One the catalogue does
  not list is drawn as a warning (`.reqraft-reference-unlisted`) with the host's hint on hover (FormEngine's
  `templateReferences.unlistedHint`; the IDE: "Not a value this case captures"; else "Not one of the values
  offered here"), on the read row and in the editor alike (`referenceStanding`). A host can name a reference it
  knows but does not list (`templateReferences.label`), which then reads as any named chip. A reference is
  called unlisted only against a catalogue that lists something in its context (`$._case.mode` for
  `$._case.attempt`): a catalogue of templates says nothing of a record's fields (`$record:`) or of a context it
  lists nothing in, and one with nothing in it tells nothing apart; a walk into a listed value is that value's. Stories: `AHostGrammarSurvivesTheEditorTheRowOpens`,
  `AReferenceItsHostKnowsWearsItsName`; tests: `__tests__/referenceStanding.test.tsx`.
- **Help is in the author's words.** An option's help says what it does and how to fill it in (pick a value,
  choose a field), never a grammar, a syntax or an internal path. The stories'
  help follows it, and so do the IDE texts they were copied from.
- **A pattern's refusal says why.** A value `validation_regex` refuses says what the pattern accepts:
  "Must be <validation_regex_desc>." when the server describes it (an optional field on the option info,
  pending on the Qore and Qorus side), else "Must match the expected form, for example <example_value>.", with
  "Pattern: <regex>" after it as a detail (`patternMismatchReason`). It said "Value does not match validation
  pattern". Story: `CompactAutoFocusTargetsInvalidFilledField`; tests: `__tests__/patternMismatchReason.test.ts`.
- **Suggestions replace what is held.** A creatable field whose value does not fit a chip (rich text, long
  text, a hash) keeps its own editor with "Saved & Suggested Values" beside it. The field takes one value: a
  pick replaces it, and the list ticks the suggestion the field holds (`markedValue`, matched by any spelling
  of the choice, `heldAllowedValue`) while its trigger keeps its own name, since the editor draws the value.
  Story: `PickingARichTextChoiceShowsItsName`.

Interface-specific chrome (status hero, value chips, "Edit code", the help Hint) is intentionally **not**
in the engine — a consumer wraps `FormEngine` and supplies that around it. The **server does not define
group display metadata** (only the bare `group` string per field; no label/icon/order), so each UI owns
it — hence the engine takes group display via the `groups` prop rather than hardcoding it.

## Rules for help, hovers and choices

These are rules: every surface that shows help, a hover or a choice follows them, and a new one does too.

- **Allowed values in help.** Every help or hover that presents a field's or a value's allowed values shows a bold
  "Allowed values" heading, then a small table, a row a value: the exact value in a code chip (monospaced, the
  chip the markdown view draws code in), its name where it has one of its own, and its description. A column no
  value has anything in is left out. One font size for the heading, the column names, the values and what is
  said of them, the same as the help's own text around it; every cell wraps, so the table never runs wider than
  the help, at 390px too. A field that takes other values too heads them "Suggested values". It was a bulleted
  list whose descriptions ran on after their values in a larger font.
  One component draws it (`AllowedValuesHelp`); it is used by an option's (?) help (`OptionsHelpDialog`) and by
  a reference's hover where its catalogue gives the values it is one of (`allowed_values` on a catalogue item,
  `templateTooltip`). An option's name hover is a plain-text title and lists none: its (?) does. Tests:
  `__tests__/optionHelpSaysWhy.test.tsx`, `__tests__/descriptionTooltip.test.tsx`; stories:
  `AnOptionsHelpListsItsAllowedValues` (+ `OnAPhone`), `AReferenceItsHostKnowsWearsItsName`.
- **A missing description says why.** A hover or help never shows a blank where a description would be: it says
  "No description was given for this value." (a reference), "… for this option." (an option's help, and its
  name's hover where it has neither a short nor a long description) or "… for this field." (a record field in
  an expression), or the host's own reason (`templateReferences.noDescription`). A host that names a reference
  it does not list can describe it too (`templateReferences.describe`).
- **Which choice is chosen is never only a color.** A choice with a picture (a language's logo) has the picture
  beside its name and keeps its radio or check box, whose mark is a shape (`pictureBesideTheName`): Reqore drew
  the picture in place of the radio, the chosen one in color and the others gray. Its native input is a radio
  (one value) or a checkbox (several), checked as chosen, with the box's focus ring for the keyboard. Once one is
  chosen the others' pictures are gray and the chosen one's in color: a second sign, the shape the first. The
  picture is as far from the radio as from the name (`CHOICE_PICTURE_GAP`, 10px), so the radio's focus ring
  keeps clear of it, and the name is centered on it (before, the highlight touched the picture, the gaps
  differed and the names sat higher than the pictures). This holds in the short choice groups, the enum radio
  group and the language picker of a code row; in the select dialog the chosen item carries a tick and the word
  "Chosen" beside its own badge, and the others' pictures are gray. The plays measure it
  (`src/stories/choiceLayout.ts`: gaps equal within 1px, the ring clear, the name centered within 1px). Stories:
  `AChoiceDrawnByItsPictureSaysWhichIsChosen` (+ `OnAPhone`, `InALightTheme`).
- **The select dialog takes the app's theme.** In the calm look the select dialog, its collection and its cards
  carry no theme of their own (the classic look drew them navy, `#010811` and `#08182d`), and the anchored list
  takes the app's theme too. The chosen card has no intent: blue says only that a filter is on, and the card
  already says it is chosen with its tick, its "Chosen" badge and its place first. The classic look keeps the navy
  surfaces and the info-colored chosen card. Stories: `TheChosenCardIsNeutral` (+ `InALightTheme`),
  `TheChosenCardInTheClassicLook`.

- **An option's name: its help at the column's edge, its asterisk on its line.** In a row's label column the
  (?) is at the column's right edge, the same x in every row of the column (no staircase of
  question marks), on the name's first line. The required asterisk follows
  the name's last character, held to it by a word joiner, so it is on the name's last line and never on a line of
  its own. The column is the widest name plus what trails it, summed from the parts: the asterisk, the
  help button at its real width (26px, 32px for a finger, `labelAffordanceWidth`) and the gaps, and never
  narrower than 152px (`LABEL_COLUMN_MIN`). Stories check it (`src/stories/labelLayout.ts`):
  `CompactOptionDependsOnOptionInRequiredGroup`, `CancelingAnEditThatMadeAnExpressionPutsBackTheValue`.
- **One reference chip.** Every view draws a reference as the same tag (`REFERENCE_CHIP_PROPS`): the read row,
  the read-only chip, the rich text editor and the expression editor. Never a badge: reqore's rich text editor
  draws its chips as compact badges, rounder pills, unless told otherwise (some template
  chips were pills, some badges). Story: `ExpressionTypedOnValueIsOfferedWithUndo`
  (`expectOneChipShape`).
- **A row stays where the person is at work in it.** A row holding the focus stays in the status box it is
  shown in, whatever it holds now, and moves when the person leaves it: the focus goes to another row, out of
  the form, or to nothing by a press elsewhere. The first character typed into an optional field does not take
  it out of Optional, and the form does not move under the caret. The readiness line and the box headers count
  the row by what it holds, so they may be a step ahead of it until it moves. A press that leaves it is let go
  first, so its click lands where it was aimed, and what the person went to stays where it is on the screen
  (the page is scrolled by what the move shifted it); the row that moved is flashed, not scrolled to. A layer
  opened from the row (a list to pick from, a dialog) is still the row, and so is the focus going to nothing
  with no press (an element taken away from under it). Closing the row is leaving it: Done, Escape, a click
  on its name, or a pick that closes it moves it at once, and the form follows it there (scrolled to and
  flashed); the focus the close leaves on it does not hold it again. An open row does not move
  into a folded box until it is closed. Once the person is at work in a form that is all Optional (a row of it
  open, or holding the focus), the form does not fold the Optional box by itself when a row leaves it.
  `rowHold.ts`; stories: `CompactOptionalRowStaysWhileTyped`, `CompactRowMovesBoxWhenLeft` (with its classic
  and phone twins), `CompactAddedListRowOpensItsRequiredField`, `CompactPanelChangeScroll`.
- **A folded section says what it holds.** In the calm look a folded status section shows, in its card's place,
  one line of its fields' names in the form's order: every one up to five, else four and how many more
  ("Enabled, Monitor, Author, Tags and 7 more"), drawn as the quiet row a capped section ends with
  ("2 more optional fields"), so it starts where the rows' names do: one look for rows folded away, never a
  bare line of text in the card. It draws no chevron of its own; its heading's, just above it, says it
  opens. The names are the ones its count counts. Pressing the line opens the
  section, as its heading does. Each section stays as the reader last left it (folded at its heading,
  opened at its heading or its line), so opening one never closes another; a search, a field asked for or
  a field kept open opens it whatever they did. The words are the host's (`formEngine.foldedHolds`). `foldedHolds.ts`; stories: `Calm`,
  `CalmFoldedSectionOpensFromItsLine`.
- **Less to read in an open row.** An open field says what it must and nothing about where it goes: it moves
  when the person leaves it, without a note saying so (no
  `Moves to`). An expression found in what was typed is offered to the right of the field, on its
  line, and under it only where the row has no room for both. Story: `ExpressionTypedOnValueIsOfferedWithUndo`;
  test: `__tests__/heldFieldSaysNothingOfItsMove.test.tsx`.
- **A hover is a card.** What an editor's hover or Details says is drawn on a popover's card, the surface a
  chip's hover is drawn on, never as glass over the page. Stories: `DpqlEditor · HoverSaysWhatAFunctionIs`,
  `HoverOverAChipSaysWhatItsPathIs`.

- **One rhythm.** A calm form's open fields share one control height: Reqore's small control (32px) where a mouse
  points, its normal one (38px) on a phone or a touch screen (`calmEditorSize`); the inline row, the card, a short
  choice group and the color picker's inputs alike. Two widths: a number or a date asks for a short control
  (`ShortControlContext`: a number's input 200px, a date as wide as its words, which end before its clear button at
  either height; only the number and date fields read it, so an expression offered beside it keeps the value
  column), everything else takes the value column; a phone gives every editor the whole width. An open
  field beside its name centers its first control on the name's line at either height. The code face is kept for
  code-like values (binary, data: `CALM_CODE_VALUE_TYPES`); a host, an id or an item's name reads in the row's own
  type, and a size or line-count note in the description's. The classic look is unchanged. A number's input draws
  no icon of its own, in either look: a plain number is not money (it drew a currency sign), and a field that
  means something by its number gives its own. The one exception is
  the color picker on a coarse pointer: its hue and alpha handles, swatches, inputs and help are finger targets,
  not text rows, and stay at least 44px there (48px). A touch screen as wide as a desktop (a tablet held sideways)
  keeps the label column with the 38px editors and the short widths; its date has no clear of its own (Reqore's
  touch date input opens the calendar), its ⋯ clears it. On a coarse pointer an open field's name, which closes it,
  is a finger's target across its cell in the label column, under its help (?), never past its row or over its
  editor: the row's height beside the editor (54px), the band down to the editor on a phone (40px). Stories:
  `OneRhythm` (+ `OnAPhone`, `OnATouchScreen`), `Color · On A Touch Screen`.
- **A small action takes a finger.** The form's icon-only actions keep their drawn size (a row's ⋯, a help ?, a
  clear ×, a section's or a list item's fold, a list item's Remove, a template's ⋮, the expression builder's
  controls) and, on a coarse pointer, take Reqore's tap area: 44px each way, unseen, so a finger that lands just
  beside one reaches it. With a mouse nothing changes. Each asks for it where it is drawn: a button's or a
  dropdown's `tapArea`, an action object's `tapArea`, a field's `clearButtonTapArea`, a panel's
  `collapseButtonProps`. The rule is not the form's alone: every icon-only action in reqraft takes one (a log's
  copy and delete, an editor's find controls, a composer's attach and send menu, a ticket's row actions), and a
  new one anywhere in `src` without it fails `iconActionsHaveATapArea`. Where two meet the gap between them is
  shared, and a box that clips its content cuts the area at its edge (a panel's heading strip, 41-44px tall). Not
  yet: a tag's actions (Reqore's tag action takes no tap area) and the actions in a bar that folds what does not
  fit into a menu (a panel's or a dialog's default bar, the classic form's), where Reqore's fit check takes a tap
  area for overflow and folds the bar; each says so in a comment (`// no tap area yet:`), inside the action or
  just before the `actions` that list it. The date's segments have none either: a touch screen's date opens its
  calendar. Story: `OneRhythmOnATouchScreen`.
- **A plain form sits on its edge.** A calm form drawn without a section box (a few fields, `compactPlainUpTo`)
  draws no box of its own, so its rows' words start and end on the host's content edges, and their hover bands
  and hairlines reach 12px past them into the host's margin (`CALM_PLAIN_BLEED`); the host leaves at least that.
  A sub-form inside another form's card keeps its inset. Stories: `CalmPlainFormSitsOnItsEdge` (+ `OnAPhone`).
- **Editors keep the row's layout.** The editors that had layouts of their own follow the row's:
  - A markdown field is its editor at the field's whole width, with a Write | Preview switch at its right edge at
    the field's control size; Preview draws the rendered text in the editor's place, and is off while there is
    nothing to render (a field emptied while previewed shows its editor). `hidePreview` leaves the editor alone,
    with no switch. Both looks.
  - A calm cron is five equal boxes across the field, each under its name (a size smaller, 11px, where the field
    is under 300px of its own width: `useNarrowContainer`), and under them what it reads as, a message line with a
    clock, with the field's clear at that line's end. The classic look keeps its row of boxes and its message.
  - A calm hash read in its row has no heading of its own (its name is the row's label), so its keys start where
    the row's other values do; a list item's fields still step in under the item's heading. Open, a hash's keys
    are a name column of their own inside the field (its sub-form).
  - An Any field keeps no type picker: what is written is stored untyped, and a set type comes from the field's
    ⋮ menu. A field that offers types of its own (`allowedTypes`) has its picker first and its value beside it on
    one line, stacked where the field is under 480px of its own width (`NARROW_CONTAINER_BREAKPOINT_PX`). Until a
    type is picked, its picker reads "Any type" (`fields.valueTypes.any` / `.auto`), never the type's code.
  Stories: `EditorsKeepTheRhythm` (+ `OnAPhone`), `Markdown` (`Default`, `AnEmptyFieldHasNoPreview`, `OnAPhone`),
  `Cron · Default`, `Auto · AllowedTypesSubset` (+ `AllowedTypesOnAPhone`), `OneRhythm` (a hash's keys).
- **One edge for every value on a phone.** Where a calm form stacks its rows, an editor opened as a card (a long text,
  markdown) stands under its name indented as a stacked row's value is (`COMPACT_STACKED_VALUE_INDENT`), so every
  value starts at one edge. A card that holds a form of its own (a list of records, a sub-form: `CARD_HOLDS_A_FORM`)
  is not a value: it gives that form its whole width, whose rows bring their own inset. Stories: `OneRhythmOnAPhone`,
  `EditorsKeepTheRhythmOnAPhone`, `NestedFormsTakeThePhonesWidth`.
- **One ⋯ down the column.** A calm field's ⋯ is one size, read or open, a top-level field or a hash's key opened
  inside its field (`CALM_FIELD_MENU_SIZE`, Reqore's small): a read row's was a size down, and read smaller and
  fainter in the same column. A read row's ⋯ stands in the 26px its row was drawn for
  (`READ_ROW_MENU_SLOT_HEIGHT`), centered on it, so it sets no row's height. Stories: `OneRhythm`,
  `EditorsKeepTheRhythm` (+ `OnAPhone` each).

## Where the logic lives

- [`readFirst.ts`](../src/components/form/engine/readFirst.ts) — pure, unit-tested helpers:
  `formatOptionValue`, `formatColorValue` / `colorToCss` (colour → hex/`rgba()` + swatch CSS),
  `formatFileValue` / `getFileSize` / `formatBytes` (file → filename + size), `getHashEntries`
  (hash → labelled sub-field summaries), `getOptionGroup` (raw key), `getOptionGroupLabel` (key →
  display label, honouring the `groups` prop), `getReadFirstCompletion`, `isOptionValueEmpty`.
- `FormEngine.tsx` — when `compact`, the component early-returns `renderCompact()` (the completion meter,
  invalid-fields message, grouped flat rows via `renderCompactRow`, and the "more options" adder) instead
  of the classic `ReqoreCollection`. Flat-row styling lives in module-level `styled-components`
  (`StyledCompactWrap`, `StyledGroupBody`, `StyledEditCard`) with theme-derived colours. The classic path
  is left exactly as it was.

- [`readFirstColors.ts`](../src/components/form/engine/readFirstColors.ts) and
  [`compactToolbarColors.ts`](../src/components/form/engine/compactToolbarColors.ts) — the colors the
  read-first summary and rows draw their own words and marks in, so they stand out from what they are drawn
  on (WCAG AA: 4.5:1 text, 3:1 icons). A row may be drawn on the page, a status box's tint (the
  attention box's warning, the set box's success, both at 12%), the optional box's darker surface, or any
  of them hovered: intent words (reasons, the required asterisk, "Ready" / "Incomplete") are a
  shade of the intent that reads on all of them, and faded notes (size and line notes, a label's short
  description, the type tag, an empty value's dash, the help mark) fade only as far as they still read.
  The helpers are reqraft's own (`src/helpers/readableColors.ts`, `useReadableOpacity`) until reqraft builds
  on the reqore release with qoretechnologies/reqore#708, which has them.

## Usage

```tsx
<FormEngine
  name="my-form"
  compact
  options={schema}
  value={value}
  onChange={handleChange}
  // optional: per-group display, keyed by the raw `group` string
  groups={{
    info: { label: 'Info', icon: 'IdCardLine', subtitle: 'Identity and core settings', sort: 0 },
    scaling: { icon: 'BroadcastLine', sort: 1 },
  }}
/>
```

## Async schema (`optionsLoader`)

`FormEngine` normally renders a schema you hand it via `options`. `optionsLoader` lets the engine **fetch
the schema itself**, owning the loading / error / refetch lifecycle, while staying **transport-agnostic** —
the consumer supplies an async callback that resolves the schema however it likes (the engine never learns
about any backend). This is what lets a consumer converge an old "fetch-by-URL" form (e.g. the qorus-ide
`<Options url=…>` fork) onto the upstream engine without pushing app-specific fetch code into the library.

```tsx
const loadSchema = useCallback(() => fetchSchemaSomehow(url), [url]); // memoise → refetch only on change

<FormEngine
  name="protocol-options"
  compact
  value={value}
  optionsLoader={loadSchema}   // no `options` — the engine loads it
  onChange={handleChange}
/>
```

- While loading, the engine shows its skeleton; on rejection it renders the error message; on success it
  renders the schema and fires `onOptionsLoaded`.
- The loader re-runs when its **identity changes**, so memoise it (`useCallback`) keyed on its inputs — a
  fresh function every render would refetch on every render.
- Works in both compact and classic layouts. (Real consumer: qorus-ide's `useRemoteOptionsLoader` feeding
  the Connection creator's protocol-specific options panel.)

## Tests

- **Unit:** [`__tests__/readFirst.test.ts`](../__tests__/readFirst.test.ts) — value formatting (incl.
  colour hex/`rgba()`, file filename, hash field-count + `getHashEntries` expansion, `formatBytes`),
  grouping, completion.
- **Field-type catalog:** the `CompactFieldTypes` story is a literal catalog of the whole `TQorusType`
  union (grouped by family) — every renderable type plus the non-renderable/interface-reference types —
  asserting colour/file/hash read-first values and the hash "view more" sub-row reveal. Beyond the
  type families it carries one-capability-per-row groups for **field chrome** (icon / image / intent /
  badge / actions / tags), **descriptions & messages** (short_desc behind the toolbar's ⓘ, desc →
  `?` dialog, messages under the row), and **meta** (sensitive / rules / default-value note);
  the combined worst-case stress form is `CompactShowcase` (the flagship "real form" story). Two everything-open variants:
  `CompactFieldTypesEditing` (every row activated — all ~70 real editors mounted at once) and
  `CompactFieldTypesEditingAllRequired` (same, but every field required and unset — each editor in
  its required/invalid state; the canary for editors that misbehave on empty required values).
- **Reusable disclosure:** `ReqraftCollapsibleContent` has its own
  [`CollapsibleContent.stories.tsx`](../src/components/collapsible/CollapsibleContent.stories.tsx)
  (tall content clips + fades with a hover "Show more"; short content shows whole; custom fade colour).
- **`optionsLoader`:** `CompactOptionsLoader` (async load → read-first rows + `onOptionsLoaded`),
  `CompactOptionsLoaderError` (rejection → error message), and `OptionsLoader` (classic-layout parity).
- **Interaction:** the `Compact*` stories in
  [`FormEngine.stories.tsx`](../src/components/form/engine/FormEngine.stories.tsx), using the shared
  `_tests*` helpers. They mirror the classic story matrix: read-first edit (`CompactReadFirstEditing`), the
  Fields menu / search / search-hidden / overflow + sticky-top header, revert + show-types,
  on_change/refetch + dependents,
  and parity scenarios — field types, `required_groups`, `any` type, readonly-default-fix,
  non-existent-filtered, the help dialog, and render stability.
- **Full-schema parity:** `CompactBasic` renders compact mode on the **exact** schema + value behind the
  classic `Basic` story (the shared fixture
  [`__fixtures__/basicFormOptions.ts`](../src/components/form/engine/__fixtures__/basicFormOptions.ts) —
  both stories import it, so they can never drift). Every option/state the classic layout exercises runs
  through the compact path: both hash options, file, auto, list, allowed-values (+creatable/broken), date,
  rgbcolor, richtext, templates, messages, disabled, readonly, depends_on. Running the full fixture
  immediately caught two real bugs: `richtextToString` crashing on scalar-valued richtext options, and
  `getHashEntries` mis-counting typed envelopes.
- **Workflow-orders hash view:** `StructuredDataView`
  ([`_structuredData/`](../src/components/form/engine/_structuredData/)) is a thin Qorus wrapper
  around **`ReqoreDataView`** (upstreamed in reqore ≥0.69 — the toolkit was bumped 0.64 → 0.69.2 for
  it), mirroring qorus-ide's wrapper of the same name: it plugs in the Qorus typed-envelope
  allow-list, the embedded-YAML/JSON string parser, and the Qorus date parser/formatter
  (`structuredData.ts`). Theme-driven (key chips = `info` intent, values intent-tinted by type),
  scalars stay on the same row as their key at any depth, objects/lists collapse to
  `Object · N fields` / `List · N items`. It is the **only hash preview** in the compact form —
  the earlier flat key → value sub-row view was removed in favor of the structured
  look (`getHashEntries` remains as the "is this an expandable hash?" gate and for value
  summaries). See the `CompactHashStructuredView` story (which also contrasts an
  envelope-encoded hash against a raw order-style payload) plus its own
  `Form/Engine/StructuredDataView` story. In the compact form the tree is wired up:
  the Fields-menu **"Show field types"** toggle also drives the per-scalar type chips inside it,
  clicking a **value chip opens the hash's editor** (parity with the flat sub-rows; section
  summaries keep their expand/collapse clicks), and `defaultExpandDepth={2}` keeps deep nests
  collapsed so the preview stays short before the fade. Known gap: key chips show raw keys, not
  `arg_schema` `display_name`s — suggested upstream as
  [reqore#568](https://github.com/qoretechnologies/reqore/issues/568) (`keyLabel` callback).

Interface-specific chrome the IDE still wraps around the engine (Phase 3): the status hero, value chips
(e.g. the language logo), "Edit code", and the "Editing this form" Hint.
