# IDE → reqraft integration checklist

When qorus-ide swaps its field stack to reqraft's ported components
(the "Phase E" consumption that the FIELD_STACK / EXPRESSION_BUILDER
batches were built for), the components are drop-in **except** for a set
of features that reqraft deliberately did not absorb — each because it
couples to an IDE-only system (app registry, live catalogues, per-user
saved state). Every one of these has an **injection seam** already in the
ported code; the IDE re-attaches its own implementation through that prop.

Nothing here is broken in reqraft. The risk is **silent regression** — a
feature disappearing because a seam wasn't wired. This file is the
checklist the IDE-integration PR ticks off so that can't happen.

## The seams

| Feature that regresses if skipped | Seam (reqraft prop) | What the IDE passes | If skipped |
|---|---|---|---|
| **Saved values** (Save-Value button + saved-value suggestions) | `TemplateField` / `AutoFormField` → `menuItems` | The IDE's existing `SaveValueButton` (it carries its own `useQorusStorage('savedValues')` context, so it works as-injected). The inert `allowSaving` / `showSavedValues` props stay for call-site parity. | Field renders, no save button, saved values unreadable — **silent** |
| **IDE-only field editors** for types reqraft doesn't port: `data-provider` (ConnectorField), `processor-mappings`, `tool-catalog`, `test-cases`, `active-windows`, `collection-documents`, `code-editor`, `option_hash`, the InterfaceSelector family (`mapper`…`value-map`), `connection` | `AutoFormField` → `componentOverrides={{ <type>: Editor }}` (dispatch at AutoFormField.tsx:340) | The IDE's editor component per type | The type renders the `Unknown type!` danger tag — **loud-ish** (visible, not a crash) |
| **Connection management** (inline create/edit on `connection` fields) | same `componentOverrides` entry for `connection` | The IDE's connection editor (it owns the CRUD/dialog/permissions) | No inline connection actions — **silent** |
| **App-action badges** (app logos/icons on template dropdown rows) | `buildTemplates` payload (`logo` field flows through to `image:` — templates.ts:192) | Nothing extra — feed templates from `system/getContextData` through `buildTemplates`; logos ride along for free | Templates render without app logos — **silent, cosmetic** |
| **AI assistance** in the ExpressionBuilder | `ExpressionField` → `extraActions` (panel-action array or `({selectedExpression, value}) => actions`) — forwarded to the builder and into every operand row. *Revised 2026-09-07:* the seam was declared on `ExpressionBuilder` only, but hosts mount the `ExpressionField` shell, and the builder's two operand `TemplateField` mounts did not pass it on — so it was unreachable from the component actually used and lost again inside any operand that was itself an expression. Both hops now forward it ([#116](https://github.com/qoretechnologies/toolkit-react/issues/116)). | The IDE's AI action button | No AI action on any expression card — **silent** (this is exactly what happened when qorus-ide adopted the shell) |
| **Markdown in descriptions** (field descriptions, the template list, and every description's card: a template chip's, a choice's, a schema section's, a DPQL reference's) | `FormEngine` → `markdownRenderer`; outside a form, `MarkdownRendererContext` (exported from the barrel) around the surface | The IDE's own markdown renderer (`renderIdeMarkdown`), so a description reads as the IDE draws markdown everywhere else | Descriptions and their cards show the markdown as written: `**`, backticks - **silent** |
| **Server-handled expressions** (server decides field/template acceptance per function) | `ExpressionField` → `serverHandled` + `expressionsUrl` (already plumbed) | The live `expressionsUrl`; set `serverHandled` | Offline catalogue only — **silent, degraded** |

## Notes

- "Silent" markers are the dangerous ones — they compile clean and only
  surface as a missing feature in the running IDE. Tick each row.
- What a `componentOverrides` editor is handed: `value`, never its own report coming back as a change
  (`useHostEditorValue`, `src/components/form/fields/auto/hostEditorValue.ts`). A host editor's last report,
  or one still on its way back, is handed down as the editor reported it - the same object - with `''` and
  `undefined` read as one empty value (`null` is a value of its own); anything else is a change from outside
  and is handed down as it is. Its `onChange` is one function for the life of the field. A host editor that
  replaces what it holds with any value it is handed that differs - the IDE's rich text does - otherwise lost
  what was typed after an emptied value came back a second way (story *Components/Form/Auto ›
  Host Editor Keeps What Is Typed When Its Report Comes Back*).
- A host's own debounced field tracks its reports as reqraft's fields do: `EmittedValues` / `useEmittedValues`
  (and the `TEmittedValuesEquals` type) are exported from the package root. `record` each report, ask
  `isEcho` once where an incoming `value` is committed (an echo is no change; anything else is), `includes`
  from a render, `settled` for what the parent will hold. Which values are the same is the caller's `equals`
  (default `Object.is`, under which `''`, `undefined`, `null` and an empty document all differ); the IDE's rich
  text passes one that reads them as one empty value (qorus-ide f1c58c2d0).
- A host's own debounced field keeps the edit it has not reported yet for whoever closes its editor:
  `usePendingEdit(send)` (and the `IPendingEdit` type) is exported from the package root. `hold(value)` where
  the edit is typed, `release()` where it is reported at once, by the pause or by a clear, and where a value
  from outside replaces it; `send` is called with what is held, and decides itself whether it is still a
  change. A read-first row's Done (and closing the row by its label) sends it before the row closes, Cancel
  and Escape drop it, and any other way out sends it as the field goes away. Without it, a value typed and Done
  pressed inside the field's pause was lost: the pause's timer died with the field (story
  _Form/Engine/FormEngine › Done Straight After Typing Keeps The Edit_).
- A host that submits the form itself (a question's Answer, a dialog's OK) sends what the fields still hold
  before it reads the value: it makes a scope around the form (`usePendingEdits()`, handed down with
  `PendingEditsContext`) and calls `flushPendingEdits(scope)` first in its submit handler. Scopes nest (the
  form's scope is part of the host's, each read-first row's part of the form's), and `flushPendingEdits`
  renders the forms at once and repeats until nothing is held (a list holds what its item's text box reported),
  so the host has been told every edit when it returns. Without it, a list item picked or typed and the submit
  pressed at once was missing from what was sent (story _Form/Engine/FormEngine › An Answer Sends The Item Just
  Typed_). The form's own batched Save does the same. A form submitted the moment it is filled in can also pass
  `debounceMs: 0` (in `templateFieldProps`): the text, number and list fields then report every edit at once.
- A `value` the host changes while the form holds edits of its own is merged with them: a field the form
  changed and the host did not keeps the form's value, and every other field takes the host's (a field both
  changed included). A host that switches the form to a DIFFERENT record or object must therefore say so, or
  an edit to the old record still on its way is merged into the new one: it remounts the form with a React
  `key` (which also closes its open rows), or passes the record's id as `valueKey`, after which the form
  takes the new `value` as it is. Before this, a host change landing in the same commit as an edit made the
  form and the host trade the two values forever (the OPC UA node editor's namespace).
- A field the host works out from the rest of the form while the person leaves it alone (an internal name that
  follows the display name being typed) is listed in `derivedFields`. The host's change to it is not the
  person's change: the value its row is compared with moves along, so the row offers no revert and "Revert all"
  leaves it. Once the person changes the field, the host stops listing it and it compares as any other field.
  A host change to a field it does not list still reads as a change.
- `ReferencePicker` says why a kind has no list. `error` (with `onRetry`) is a fetch that failed: a red
  "Couldn't load <kind>" with a retry, the failure in its tooltip. `unavailable` (a string) is a kind the
  user may not list - a refused permission, e.g. a missing AI-COLLECTION-READ: one muted item with a lock and
  the reason as its words (and its accessible name), no danger color, nothing to retry. It wins over
  `error` and `loading`, and like them it is about the selected `kind`: a host sets it when the kind is
  selected (story _Components/ReferencePicker › Kind Unavailable_).
- Most seams are story-tested in reqraft EXCEPT `componentOverrides`,
  which has no coverage yet — worth a seam smoke-test before the IDE
  relies on it. *Revised 2026-09-07:* this used to point at B3 in
  `.tasks/BRANCH_REMEDIATION.md`, a file that no longer exists; the
  `extraActions` seam is now covered end to end by
  `ExpressionField.stories.tsx` › `NestedOperandKeepsInjectedActions`.
- **Revised 2026-09-07 — the shell is the host's component.** Every seam in
  the table must be reachable through `ExpressionField`, not only through
  `ExpressionBuilder`; and anything meant for "every card" must also cross
  the operand `TemplateField` boundary, because an operand that is itself an
  expression mounts its own builder. A seam that stops one hop short reads
  as wired and is not — which is the silent-regression class this checklist
  exists to prevent.
  *Revised 2026-09-08:* a host that mirrors this rule needs the bare builder
  from the barrel; it is exported next to the shell as of 0.10.53 (#119) — no
  deep import of `dist/…/expressions/builder` required.
- **`inheritedFromParent` is stable by identity.** A host editor (and any
  `arg_schema` sub-form) is handed the inheritance bag as a prop, and the
  engine guarantees the SAME object back for as long as nothing in it changed:
  a field that declares no `inherit_props` forwards the bag it was handed
  unwrapped, a form with no inherited scope forwards one shared frozen object,
  and a field that does declare `inherit_props` gets one merge per schema /
  sibling-value change (`inheritedScopeFor`, memoised per field). A host editor
  may therefore use it in a dependency list or a `memo` comparison. Built
  inline, as it was before 0.10.55, it re-rendered every field of every form on
  every render — the console read `Template field <name> Updated because:
  {inheritedFromParent}` forever. The same treatment exists in qorus-ide's
  `systemOptions.tsx`, which must stay in step until FormEngine replaces it.

- **Open product call (B4):** whether reqraft should ALSO ship a *native*
  saved-values (so non-IDE consumers get it without wiring the seam). The
  storage primitive exists (`useReqraftStorage` mirrors the IDE's
  `useQorusStorage` exactly), so it's ~1 day if wanted — but the seam
  above already keeps the IDE whole, so native is a scope question, not a
  blocker.

## A host's language

`setReqraftLabels()` gives Reqraft's words in the host's language: the template list (`buildTemplates`), tree and picker, a template field's controls and its "Use a value" button, the editors (DPQL and the rest), FormEngine and the field editors it draws (`fields`), the expression field and builder (`expressions`), why a value is refused (`validation`), the schema-definition editor, the log and menu, the support ticket and its composer, and the A/B test card and overlay (`abTest`). Every word a person reads is one of them: a part's file next to what it draws (`labels.ts`) declares it, with its English. What it gives is merged over `DEFAULT_REQRAFT_LABELS`, part by part and word by word, so a host that gives nothing has the English it always had; each call replaces what the last one gave.

It is one setting for the page, not a prop, because the words are read where no component is: the trees and completions built outside React, and lists kept between forms. A component reads `useReqraftLabels()` and is drawn again when a host gives others; code outside a component reads `reqraftLabels()` when it is called, never at module scope, and a hook that memoizes what it builds lists the words among its dependencies. A list kept in `TemplatesCache` is built again from what the server said, without asking again; a memoized result worded outside React (`validateFieldWithResult`) is dropped when the words change (`onReqraftLabelsChange`). A module-level map a host may read (the ticket vocabularies in `supportTicket/meta.ts`) reads its words through getters, so it says the words given now.

A word a component or provider is given itself (`buildTemplates`' `labels`, `TemplatePicker`'s `labels`, `TemplateCatalogueProvider`'s `pickerLabels`, `valueTabsLabels`, `compactBoxLabels`) comes before the host's. Code does not compare a word to decide what to do: a row says what it is with a flag (`isTemplateContext`), a message that a field is required says so with `requirement`, a refusal for a value that is not one of the choices with `unlistedChoice`, and the label is only drawn.

## Opening a row of a drawn form

`initialExpandedOptions` names the rows a compact form starts with and is spent once. A host that must take the reader to a row later - a save refused for a field inside a row the reader has closed - passes `expandOptionsRequest: { options, key }`: each new key opens the named rows alongside those already open, without drawing the form again, so nothing open or typed in its other rows is lost. A key already answered opens nothing again.

