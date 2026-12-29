import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import {
  IReqoreRichTextEditorProps,
  ReqoreRichTextEditor,
  TReqoreRichTextEditorRef,
} from '@qoretechnologies/reqore/dist/components/RichTextEditor';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { IReqoreTagProps } from '@qoretechnologies/reqore/dist/components/Tag';
import { IQorusAllowedValue } from '@qoretechnologies/ts-toolkit';
import { isEqual } from 'lodash';
import {
  FocusEvent,
  KeyboardEvent,
  memo,
  MutableRefObject,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useDebounce } from 'react-use';
import { Editor, Path, Transforms } from 'slate';
import { ReactEditor } from 'slate-react';
import { caretBoxAt } from '../../../smartEditor/caretBox';
import { RowOpenPickerContext } from '../../engine/rowOpenPicker';
import { useEmittedValues } from '../emittedValues';
import { LongStringFormField } from '../long-string/LongString';
import { usePendingEdit } from '../pendingEdit';
import { descriptionTooltip, useDescriptionTooltips } from '../../../../helpers/descriptionTooltip';
import { useTypeLabel, useTypeSentenceForm } from '../../typeSentenceForm';
import {
  choiceChipAtCursor,
  choiceForValue,
  choiceToNodes,
  choiceValue,
  choiceValueOfNodes,
  DEFAULT_CHOICE_CHIP_BEHAVIOR,
  IChoiceChipBehavior,
  pathOfNode,
  unwrapChoiceChip,
} from '../../../../helpers/choiceChip';
import { flattenToSingleLine, hasLineBreak } from '../../../../helpers/singleLineString';
import {
  templateChipLabel,
  templateNodesToText,
  templateTextToNodes,
} from '../../../../helpers/templateText';
import {
  describeTemplateReference,
  getTemplateTagStyle,
  REFERENCE_CHIP_PROPS,
  templateTooltip,
  TTemplateMeta,
  TEMPLATE_ICON,
} from '../../../../helpers/templates';
import { useTemplateBrowseListProps } from './useTemplateTags';
import { CompletionMenu } from '../../../smartEditor/CompletionMenu';
import { defaultSlateConverter } from '../../../smartEditor/helpers';
import {
  hostSaysOf,
  referenceStanding,
  unlistedReferenceChipProps,
  useTemplateReferenceNames,
} from '../template/referenceNames';
import {
  browseAllTemplatesItem,
  REFERENCE_BEING_TYPED,
  templateChipInserter,
  templateSearchItems,
  unlistedContextMessage,
} from '../../../smartEditor/templateCompletions';
import {
  ITemplateNode,
  openLoneGroup,
  referenceNamesNothing,
  templateNodeFor,
  templateTree,
  withTemplateContexts,
} from '../../../../helpers/templateTree';
import { ITemplateCatalogue, withTemplateCatalogue } from '../../../../helpers/templateCatalogue';
import { useTemplateCatalogue } from '../../../../helpers/templateCatalogueContext';
import { commitTypedReferences } from '../../../smartEditor/typedReferences';
import { ISlateConverter, ISlateElement } from '../../../smartEditor/types';
import { useCoarsePointer } from '../../../../hooks/useCoarsePointer';
import { useLspAutocomplete } from '../../../smartEditor/useLspAutocomplete';
import { useTabCameIn } from '../../../smartEditor/useTabCameIn';


/** What opens the field's template list as it is typed: a template begins with `$`. */
/* A `$` asks for templates; a `:` or `.` in a reference being written goes on to what is in its context, state or
   record: asked anywhere else, nothing is offered (`offerTemplates`). */
const TEMPLATE_TRIGGERS = new Set(['$', ':', '.']);

/* What the list says where a context is written that nothing is listed in. One function for the editor's life:
   the completion request is remade when it changes, and a remade request drops the one waiting to be sent. */
const unlistedContextMessageAt = (plainText: string, offset: number) =>
  unlistedContextMessage(plainText.slice(0, offset));
/** Distinguishes the completion lists of the fields on a page, for each field's `aria-controls`. */
let textCompletionMenuCounter = 0;

export interface IRichTextFormFieldProps extends Omit<
  IReqoreRichTextEditorProps,
  'onChange' | 'value' | 'tags' | 'actions'
> {
  /**
   * A form field's OWN chips — not the editor's template catalogue, which this
   * component computes from `templates`.
   *
   * The two are different things wearing one name: the editor's `tags` is a
   * record of offered template values, a field's is a list of chips to show. A
   * field spreading its props here used to hand the first where the second was
   * expected, so the template list vanished — call sites patched it one by one
   * with `omit(rest, 'tags')`. It is accepted here and deliberately not
   * forwarded, so a field can spread its props without either patch or type
   * error.
   */
  tags?: unknown;
  value?: string | IReqoreRichTextEditorProps['value'];
  onChange?: (value: string | IReqoreRichTextEditorProps['value']) => void;
  allowTemplates?: boolean;
  templates?: IReqoreFormTemplates;
  /**
   * The field's template catalogue, as Qorus gives it for the field's context (REST
   * `getTemplateCatalogue`): the template contexts the field can use, each with its keys and whether it can be used
   * whole. Offered as the "Template contexts" group of `templates`, in the picker and as it is typed.
   */
  templateCatalogue?: ITemplateCatalogue;
  /**
   * The catalogue a chip is NAMED from, when it is wider than the `templates` offered: a typed field offers
   * only the fields of its type, but a chip of any field in its value is named as the catalogue names it.
   * Named from the offered list, a field not on it read as its reference's path ("record: pos").
   * Defaults to `templates`.
   */
  namingTemplates?: IReqoreFormTemplates;
  /**
   * What the value is. `richtext` (the default) stores the editor's document.
   * `text` stores a plain string: each template reference in it is drawn as a
   * chip named from `templates`, and what is emitted is the string again — for
   * a string field whose value may hold references (`Dear $local:name`).
   */
  valueFormat?: 'richtext' | 'text';
  /** With `valueFormat: 'text'`: the value holds one line, so Enter adds none. */
  singleLine?: boolean;
  /**
   * The value is a secret (the field schema's `sensitive`). One line of text is then typed into a masked box with a
   * button that shows it and hides it again (`LongStringFormField`'s), not into this editor: a chip would show a
   * reference, and every character typed would be read on a shared screen. A template reference is still typed
   * as text there.
   */
  sensitive?: boolean;
  /**
   * The choices the field offers, when it offers any. A value that IS one of
   * them — the whole string, as picked from the field's suggestions, or a
   * document of nothing but that string, as an edit of it stores — is drawn as
   * one chip named from the choice (`general` rather than `C07ERBFS0P6`), and
   * is still emitted as that value: the chip's own value is the choice's, and a
   * document that is nothing but the chip reads back as it. A field spreads
   * its schema here, so this is the schema's own key.
   */
  allowed_values?: IQorusAllowedValue[];
  /**
   * What a choice chip does when the author acts on it — Backspace right after
   * it, a click on it. By default each opens the chip into its value as plain
   * text, the cursor at the end, so one letter of what was chosen can be
   * changed; see `IChoiceChipBehavior` for the alternatives. Text that is again
   * exactly one of the choices becomes its chip when the author leaves the
   * field — not while typing, where a choice can be the start of a longer value.
   */
  choiceChip?: IChoiceChipBehavior;
  /**
   * With `valueFormat: 'text'`: the token grammar the value's references are
   * WRITTEN in, when the host speaks one of its own.
   *
   * The field schema's `templateToken` (`TFieldWithOwnTemplates`), which the
   * read-only renderings already take. Without it this editor knew only
   * reqraft's built-in `$key:{path}`, so a host's own spelling — a Qorus test's
   * `$._case.mode` — was a named chip on the collapsed row and raw text in the
   * editor that row opens. Declared here, and deliberately NOT forwarded to
   * Reqore's editor, which has no such prop.
   */
  templateToken?: RegExp | string;
  /**
   * Whether the value takes a record whole (a field of any type, a hash): a record and a Qog state's data are then
   * offered whole ("Use") as well as opened in the template picker. See `ITemplateTreeOptions.wholeRecords`.
   */
  wholeRecords?: boolean;
  /**
   * What the list the field opens offers after its rows: a form field's "Write an expression" and "Build it
   * visually", given the way to put the list away. The field's own choices come first, its values after them,
   * and these last.
   */
  afterPicker?: (close: () => void) => ReactNode;
  /**
   * Set to what opens the field's list at the end of its text, for a control beside the field to open it (a form
   * field's insert button): the same list a click in the text opens. Null while nothing can be listed.
   */
  openPickerRef?: MutableRefObject<(() => void) | null>;
}

/**
 * What each offered template value is FOR, keyed by the value itself.
 *
 * Built from the templates a field was already given rather than from the
 * chip's metadata, which carries only `image` / `displayName` / style flags —
 * putting a description there would mean threading one through every producer
 * of a template list.
 *
 * Exported so the mapping is assertable without rendering a Slate editor.
 */
export const getChipTooltipDescriptions = (
  templates?: IReqoreFormTemplates
): Record<string, string> => {
  const out: Record<string, string> = {};

  /* BOTH shapes, because this list arrives in either one. A picker's items are
     normally grouped by category, but a LONE category is opened onto its values
     where the templates are resolved (`templateItemsToShow`), so a field with
     one category hands down a FLAT list of leaves. Walking only groups made
     that the common case and silently lost every tooltip on it — one category
     is the ordinary shape for a field, not the exception.

     Recursive rather than two-level: a leaf is recognised by carrying a value
     rather than by its depth, so a deeper catalogue works too. */
  const collect = (items: any[] | undefined): void => {
    items?.forEach((item: any) => {
      const value = typeof item?.value === 'object' ? item?.value?.value : item?.value;
      const description = item?.description ?? item?.short_desc;
      if (typeof value === 'string' && typeof description === 'string' && description) {
        out[value] = description;
      }
      collect(item?.items);
    });
  };

  collect((templates as any)?.items);

  return out;
};

/* The chip references a document holds, in order, as one comparable string. Two documents that stand for
   the same text but chip different references differ here; two that chip the same references do not — so a
   re-parse that recognises nothing new is not taken for a change (which would move the cursor). */
const chipValuesOf = (nodes?: ReadonlyArray<{ children?: ReadonlyArray<Record<string, any>> }>): string =>
  JSON.stringify(
    (nodes ?? []).flatMap((paragraph) =>
      (paragraph?.children ?? [])
        .filter((node) => node?.type === 'tag')
        .map((node) => String(node?.value ?? ''))
    )
  );

const RichTextEditorField = memo(({
  value,
  onChange,
  allowTemplates,
  templates,
  templateCatalogue: ownCatalogue,
  namingTemplates,
  valueFormat = 'richtext',
  singleLine,
  templateToken,
  allowed_values,
  choiceChip,
  wholeRecords,
  afterPicker,
  openPickerRef,
  // drawn by the masked box (`RichTextFormField` below), never by the editor; kept off its DOM
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  sensitive: _sensitive,
  ...rest
}: IRichTextFormFieldProps) => {
  const isText = valueFormat === 'text';
  /** What chips are named from: the whole catalogue, not only what is offered (see the prop). */
  const naming = namingTemplates ?? templates;
  // the catalogue, as what follows it is keyed on: written out once a render - it is the whole catalogue
  const namingKey = JSON.stringify(naming);
  /* The Slate editor behind Reqore's: the two choice-chip actions below rewrite the document in place,
     which the editor's props cannot, and the completion list reads and edits the text through it. */
  const editorRef = useRef<TReqoreRichTextEditorRef>(null);
  const chipBehavior = { ...DEFAULT_CHOICE_CHIP_BEHAVIOR, ...choiceChip };
  /* The document a rich-text value stands for. Rich text the server holds is its string type, so a value
     arrives as a string as often as a document - a saved `$local:name`, or text - and a string handed to
     the editor as its document was drawn as raw text, each reference spelled out rather than its chip. It
     is read as text with references, as the `text` format reads it; until it is edited, nothing is sent
     back, so a string held stays a string. (A field mounted through an untyped first render was handed
     the string in the `text` format, and kept the chips it drew then, by accident: that first render is
     gone - see `resolveAutoFieldTypes`.) */
  const documentOf = (held: unknown) =>
    typeof held === 'string' ? templateTextToNodes(held, naming, templateToken) : held;
  /** The same document: a chip read from a string carries `metadata: undefined`, which the editor's own
   *  copy of it may leave out. */
  const sameDocument = (a: unknown, b: unknown) =>
    isEqual(a, b) || JSON.stringify(a) === JSON.stringify(b);
  /* The document the editor shows for a value: a choice by its chip, a text
     with its references as chips (a string held in rich text read the same way,
     see `documentOf`), a document as it is. */
  const toLocal = (next: unknown): any => {
    if (isText) {
      const text = String(next ?? '');
      const choice = choiceForValue(text, allowed_values);
      return choice ? choiceToNodes(choice) : templateTextToNodes(text, naming, templateToken);
    }
    const choice = choiceForValue(next, allowed_values);
    return choice ? choiceToNodes(choice) : documentOf(next);
  };
  const [localValue, setLocalValue] = useState<any>(() => toLocal(value));
  /* What a value stands for: the choice's value when the value is that choice
     by any spelling — the plain string, the chip, a document of just the text —
     else the value itself. Values are compared by this, so opening a chip, or
     typing its id back, is not a change to the value. */
  const standsFor = (next: unknown): unknown => {
    const chip = choiceValueOfNodes(next);
    if (chip !== undefined) {
      return chip;
    }
    const choice = choiceForValue(next, allowed_values);
    return choice ? choiceValue(choice) : next;
  };
  /* In text mode, the string the editor's document stands for. The value that
     comes back from the parent is usually that same string, and rebuilding the
     document from it would hand the editor a new tree on every keystroke —
     which it answers by replacing its content and moving the cursor to the end. */
  const lastTextRef = useRef(isText ? String(value ?? '') : '');
  /* The parent's echo of an emit still in flight is not a change. It arrives
     while the next keys are typed, and rebuilding the document from it threw
     them away. See `EmittedValues`. */
  const emitted = useEmittedValues<unknown>(isEqual);

  /* The edit the debounce below has yet to send. The field can go away before it fires - a value's tab
     switched, a row closed, right after a pick - and the edit went with it: a read-first row's
     Done sends it before the row closes, Cancel and Escape drop it, and any other way out sends it (see
     `usePendingEdit`). */
  type TEdit = string | IReqoreRichTextEditorProps['value'];
  const pendingEdit = usePendingEdit<TEdit>((edit) => {
    emitted.record(edit);
    onChange?.(edit);
  });
  const setPending = (next: { edit: TEdit } | undefined) =>
    next ? pendingEdit.hold(next.edit) : pendingEdit.release();

  useEffect(() => {
    if (emitted.isEcho(isText ? String(value ?? '') : value)) {
      return;
    }
    // the parent has a value of its own: what was typed before it is no edit to send any more
    pendingEdit.release();
    if (isText) {
      const text = String(value ?? '');
      if (text !== lastTextRef.current) {
        lastTextRef.current = text;
        setLocalValue(toLocal(text));
      }
      return;
    }
    // Compared as what each stands for: a lone choice chip IS the value it draws, and the document a string
    // held stands for is that string - so the value coming back is not a change to either.
    if (!isEqual(standsFor(value), standsFor(localValue)) && !sameDocument(documentOf(value), localValue)) {
      setLocalValue(toLocal(value));
    }
  }, [JSON.stringify(value)]);

  /* The choices usually arrive after the value — they are fetched — so a
     value already shown as text becomes its chip once they do. Only while the
     editor still shows the stored value as it is: an edit in progress is
     never redrawn from under the author. */
  const choiceKey = JSON.stringify(
    allowed_values?.map((choice) => [choice.value, choice.display_name]) ?? null
  );
  useEffect(() => {
    if (!allowed_values?.length) {
      return;
    }
    const shown = isText ? templateNodesToText(localValue) : (choiceValueOfNodes(localValue) ?? localValue);
    const stored = isText ? String(value ?? '') : value;
    // as it is: the same value, or the document a string held in rich text stands for (`documentOf`)
    const showsStored = isEqual(shown, stored) || (!isText && sameDocument(localValue, documentOf(stored)));
    if (showsStored && choiceForValue(stored, allowed_values)) {
      setLocalValue(toLocal(stored));
    }
  }, [choiceKey]);

  /* A reference in a string is drawn as a chip only once something can name it: the field's own grammar
     (`templateToken`), or — for a reference neither grammar matches, a DPQL `@create` say — the catalogue
     that NAMES it. Both can arrive AFTER the first render: the catalogue is fetched, and the effect above
     rebuilds the document only when the stored string changes. So a preset reference the catalogue had not
     yet named stayed raw text until the author re-picked it. Re-chip the string in hand when
     what recognises its references changes — text mode only, and only when a chip is actually gained or
     lost, so a document being edited is left exactly as it is while nothing new is recognised. A choice
     chip is the choices' to draw (see above), so a document that is one is left alone. */
  useEffect(() => {
    if (!isText) {
      return;
    }
    const rebuilt = templateTextToNodes(lastTextRef.current, naming, templateToken);
    setLocalValue((current: any) =>
      choiceValueOfNodes(current) !== undefined || chipValuesOf(current) === chipValuesOf(rebuilt) ?
        current
      : rebuilt
    );
  }, [namingKey, String(templateToken)]);

  /** What the host will hold once the emits in flight come back: what an edit is a change from. */
  const settled = () => emitted.settled(isText ? String(value ?? '') : value);
  /** A rich-text document as it is sent: one that is nothing but a choice chip, as the choice's value. */
  const emittedFormOf = (document: unknown): TEdit => (choiceValueOfNodes(document) ?? document) as TEdit;
  /** Whether a rich-text document is what the host will hold already: the same choice, or the document the
   *  string it holds stands for. */
  const isUnchanged = (document: unknown) =>
    isEqual(standsFor(emittedFormOf(document)), standsFor(settled())) ||
    sameDocument(document, documentOf(settled()));

  useDebounce(
    () => {
      pendingEdit.release();
      if (isText) {
        if (lastTextRef.current !== emitted.settled(String(value ?? ''))) {
          emitted.record(lastTextRef.current);
          onChange?.(lastTextRef.current);
        }
        return;
      }
      // A document that is nothing but one choice chip is sent as the choice's value — what was stored and
      // what the server resolves — and the document a string held stands for is that string, not an edit of it.
      if (!isUnchanged(localValue)) {
        const next = emittedFormOf(localValue);
        emitted.record(next);
        onChange?.(next);
      }
    },
    100,
    // Deliberately NOT keyed on `onChange`: parents (FormEngine/TemplateField)
    // re-render freely while the user types, and an identity-changing callback
    // would keep resetting the timer — the pending emission then starves and
    // the typed value never reaches the form. react-use runs the latest
    // closure from a ref, so the fresh `onChange` is used either way.
    [localValue]
  );

  /** The text as an edit to send, or nothing where it is what the host will hold. */
  const changedFrom = (text: string) => (text === settled() ? undefined : { edit: text });

  const handleChange = (val: any): void => {
    if (isText) {
      const text = templateNodesToText(val);
      // A line break also arrives by paste and by drag-and-drop; Enter alone is
      // stopped below. Flattened text is shown as the one line it now is.
      if (singleLine && hasLineBreak(text)) {
        lastTextRef.current = flattenToSingleLine(text);
        setPending(changedFrom(lastTextRef.current));
        setLocalValue(toLocal(lastTextRef.current));
        return;
      }
      lastTextRef.current = text;
      setPending(changedFrom(text));
      setLocalValue(val);
      return;
    }
    if (JSON.stringify(val) === '[{"type":"paragraph","children":[{"text":""}]}]') {
      // the empty text a held '' stands for is no edit of it (a click into the field reports it)
      if (sameDocument(val, documentOf(settled()))) {
        setPending(undefined);
        setLocalValue(val);
        return;
      }
      setPending(isEqual(undefined, settled()) ? undefined : { edit: undefined });
      setLocalValue(undefined);
      return;
    }
    setPending(isUnchanged(val) ? undefined : { edit: emittedFormOf(val) });
    setLocalValue(val);
  };

    // A chip's hover draws its description as the picker rows draw the same
    // string, and opens on a tap where there is no hover.
    const descriptions = useDescriptionTooltips();
    // what the host knows of references its catalogue does not list (`referenceNames`)
    const referenceNames = useTemplateReferenceNames();
    // a template's hover says its type, in words
    const getTypeSentenceForm = useTypeSentenceForm();

  const descriptionByValue = useMemo(() => getChipTooltipDescriptions(naming), [namingKey]);

  /* Opens a choice chip into its value as text and puts the cursor there.
     A click on the chip — a non-editable node — need not have given the
     editor focus, so focus is asked of Slate, which places the DOM caret where
     the selection is and focuses after; but only once the text the chip became
     is rendered (the effect below), since Slate resolves the caret through the
     rendered DOM. Asked any earlier it lost: a DOM `focus()` before the
     transform let the browser put the caret at the editor's start and the
     `selectionchange` it raised beat the render, so the next key typed landed
     there; asked on the next frame, the frame came before React's commit
     often enough. An editor that already has focus (Backspace came from it)
     is returned at once, and its own render puts the caret where the
     selection is. */
  const focusOnceRendered = useRef(false);
  const openChoiceChip = useCallback((path: Path | undefined): void => {
    const editor = editorRef.current;

    if (editor && path && unwrapChoiceChip(editor, path)) {
      focusOnceRendered.current = true;
    }
  }, []);

  useEffect(() => {
    const editor = editorRef.current;

    if (!focusOnceRendered.current || !editor) {
      return;
    }
    focusOnceRendered.current = false;

    try {
      ReactEditor.toDOMNode(editor, editor);
      ReactEditor.focus(editor);
    } catch {
      // Not mounted in a document — nothing to focus.
    }
  }, [localValue]);

  // Read-only: ReqoreRichTextEditor makes the Slate surface non-editable (and
  // disables tag click/remove) when `readOnly` is set. Honour the field-level
  // flags — the IDE Options model passes `readonly`, the compact form passes
  // `readOnly` + `disabled` — so a read-only form renders the formatted content
  // rather than an editable box.
  const readOnly = !!(
    (rest as { readOnly?: boolean }).readOnly ||
    (rest as { readonly?: boolean }).readonly ||
    (rest as { disabled?: boolean }).disabled
  );

  /* The field's templates, in one picker: browsed as they nest - a click, a tap or
     Tab into the text opens it at the caret, a click on a chip opens it at the chip's group to replace it - and
     reached by what is typed after a `$`, in the rows the same popover shows then (a group's row opens the picker
     at its members). */
  // the field's own catalogue, or that of the fields where it is (`TemplateCatalogueProvider`)
  const hostCatalogue = useTemplateCatalogue();
  const templateCatalogue = ownCatalogue ?? hostCatalogue;
  // with the field's catalogue's contexts, where it has one: typed and picked alike
  const treeWords = useReqraftLabels().templateTree;
  const templateRoots = useMemo(
    () =>
      allowTemplates !== false && !readOnly ?
        withTemplateCatalogue(templateTree(templates, { wholeRecords }), templateCatalogue, wholeRecords)
      : [],
    [allowTemplates, readOnly, templates, templateCatalogue, wholeRecords, treeWords]
  );
  // a lone group kept whole, for the picker to open only where nothing is added beside it (`openLoneGroup`)
  const templateRootsKept = useMemo(
    () =>
      allowTemplates !== false && !readOnly ?
        withTemplateCatalogue(
          templateTree(templates, { wholeRecords, keepLoneGroup: true }),
          templateCatalogue,
          wholeRecords
        )
      : [],
    [allowTemplates, readOnly, templates, templateCatalogue, wholeRecords, treeWords]
  );
  /* The field's own choices (a yes / no, fixed values) lead the list it opens, each a row of its own, in the words
     it is picked by; picked, one replaces what the field holds (`pickChoice`). Its values from elsewhere follow,
     each written into the text where the caret is. */
  const choiceRoots = useMemo<ITemplateNode[]>(
    () =>
      readOnly || !allowed_values?.length ?
        []
      : allowed_values.map((choice, index) => {
          const value = choiceValue(choice);
          const label = String(choice.display_name ?? value);
          const said = choice.short_desc ?? choice.desc;
          // a choice drawn by its picture (a language's logo) keeps it in its row
          const image = (choice as { image?: string }).image;
          return {
            id: `choice-${index}`,
            label,
            value,
            kind: 'choice' as const,
            description: said && said !== label ? said : undefined,
            ...(image ? { row: { metadata: { image } } } : {}),
            trail: [],
            trailIds: [],
          };
        }),
    [
      readOnly,
      JSON.stringify(
        allowed_values?.map((choice) => [
          choice.value,
          choice.display_name,
          choice.short_desc,
          choice.desc,
          (choice as { image?: string }).image,
        ])
      ),
    ]
  );
  const pickerRoots = useMemo(
    () =>
      choiceRoots.length ?
        // beside the choices a lone group of values stays a group: its members would push the choices away
        [...choiceRoots, ...withTemplateContexts(templateRootsKept, wholeRecords)]
      : openLoneGroup(withTemplateContexts(templateRootsKept, wholeRecords)),
    [choiceRoots, templateRootsKept, wholeRecords, treeWords]
  );
  const completionMenuId = useMemo(() => `completion-menu-text-${++textCompletionMenuCounter}`, []);
  // a template's type named in its row by the catalogue the surrounding form has, never its code
  const typeLabel = useTypeLabel();
  /* The text as the field reads it: its whole references chips (`templateTextToNodes`), for a reference typed out
     to be drawn as its chip when the field is left, or Enter or Tab takes it - as a picked one is, and as the DPQL
     editor draws one (`$static:order.id` stayed text). One that names nothing the field is given
     stays text. */
  const typedConverter = useMemo<ISlateConverter>(
    () => ({
      ...defaultSlateConverter,
      toSlateNodes: (text: string) => templateTextToNodes(text, naming, templateToken) as ISlateElement[],
    }),
    [naming, templateToken]
  );
  const namesNothing = useCallback(
    (reference: string) => referenceNamesNothing(templateRoots, reference),
    [templateRoots]
  );
  const offerTemplates = useCallback(
    async (plainText: string, offset: number, typedInText?: string) => {
      // what is typed in the text the caret is in: a chip before it is a value, not a reference being typed
      const typed = REFERENCE_BEING_TYPED.exec(typedInText ?? plainText.slice(0, offset))?.[1];
      if (!typed) return [];
      const rows = templateSearchItems(templateRoots, typed, typeLabel, wholeRecords);
      /* a context written that nothing is listed in: the list says what to write next above Browse all
         templates, which puts a working reference in its place (`noteAt`) */
      return [...rows, browseAllTemplatesItem()];
    },
    [templateRoots, typeLabel, wholeRecords]
  );
  const autocomplete = useLspAutocomplete({
    getCompletions: offerTemplates,
    isReady: !readOnly && templateRoots.length > 0,
    triggerCharacters: TEMPLATE_TRIGGERS,
    converter: defaultSlateConverter,
    inserter: templateChipInserter,
    // a context written that nothing is listed in: what to write next, the list held open
    emptyMessage: unlistedContextMessageAt,
    noteAt: unlistedContextMessageAt,
    // Enter or Tab where nothing more is listed: what is written at the caret, a whole reference, is its chip
    commitTyped: (editor) =>
      commitTypedReferences(
        editor as unknown as Editor,
        typedConverter,
        namesNothing,
        editor.selection?.anchor.path[0]
      ),
  });
  const { openBrowse, openAtCaret } = autocomplete;
  const coarse = useCoarsePointer();
  const autocompleteRef = useRef(autocomplete);
  autocompleteRef.current = autocomplete;

  /* A click, a tap or Tab into the text opens the picker at the caret the page put there: not on a chip, which is
     a control of its own, nor outside the text. */
  const tabCameIn = useTabCameIn(() => {
    const editor = editorRef.current;
    return editor ? ReactEditor.toDOMNode(editor, editor) : null;
  });
  const browseAtPageCaret = useCallback(
    (target: EventTarget | null) => {
      const editor = editorRef.current;
      // a field with nothing but its own choices opens them too
      if (!pickerRoots.length || readOnly || !editor) return;
      try {
        const root = ReactEditor.toDOMNode(editor, editor);
        if (!(target instanceof Node) || !root.contains(target)) return;
        if (target instanceof Element && target.closest('[data-slate-void="true"]')) return;
        const page = ReactEditor.getWindow(editor).getSelection();
        if (!page || page.rangeCount === 0 || !page.isCollapsed) return;
        const caret = ReactEditor.toSlateRange(editor, page, { exactMatch: false, suppressThrow: true });
        if (!caret) return;
        const box = page.getRangeAt(0).getBoundingClientRect();
        // a caret in an empty line has no box of its own: the text's
        const at = box.width || box.height ? box : caretBoxAt(editor, caret.anchor);
        // in an empty text the arrows have nowhere else to go: they move through the picker
        const empty = !defaultSlateConverter.fromSlateNodes(editor.children as any).trim();
        /* A reference being written at the caret is completed where it is: what is listed of it, what to write
           next and Browse all templates, to put a working one in its place - not the picker's top (a click
           at the end of `$dynamic:` showed the picker's top silently). */
        // what is typed in the text the caret is in: a chip before it is a value, not a reference being written
        const leaf = Editor.leaf(editor as unknown as Editor, caret.anchor)[0] as { text?: string };
        const textBefore = (leaf.text ?? '').slice(0, caret.anchor.offset);
        if (REFERENCE_BEING_TYPED.test(textBefore)) {
          openAtCaret(editor as any, caret.anchor, { left: at.left, bottom: at.bottom, top: at.top });
          return;
        }
        // a field holding one of its choices opens its list at that choice
        const held = choiceValueOfNodes(editor.children);
        openBrowse(editor as any, {
          rect: { left: at.left, bottom: at.bottom, top: at.top },
          caret: caret.anchor,
          arrows: empty,
          ...(held !== undefined ? { selectedValue: String(held) } : {}),
        });
      } catch {
        // the editor is not drawn, or the page's caret is not in it: nothing opens
      }
    },
    [pickerRoots, readOnly, openBrowse, openAtCaret]
  );

  /* A click on a template chip the catalogue lists opens the picker at the chip's group, its row the keyboard's,
     and the pick takes its place; a second click puts it away. */
  /* A text emptied where the author is writing (cleared, or its last character deleted) offers what an empty text
     offers: the picker at its top, as a click in it opens it (the picker offers
     every completion in every state). */
  const writtenRef = useRef<string>();
  // the value the text is drawn with (`formattedValue`, below)
  const drawnRef = useRef<unknown>();
  const openWhereEmptied = (nodes: unknown) => {
    let text = '';
    try {
      text = defaultSlateConverter.fromSlateNodes(nodes as any);
    } catch {
      return;
    }
    // what it held before: its last edit's, or the value it was drawn with
    let before = writtenRef.current;
    if (before === undefined) {
      try {
        before = defaultSlateConverter.fromSlateNodes(drawnRef.current as any);
      } catch {
        before = '';
      }
    }
    writtenRef.current = text;
    const editor = editorRef.current;
    if (!before?.trim() || text.trim() || !pickerRoots.length || readOnly || !editor) return;
    try {
      if (!ReactEditor.isFocused(editor)) return;
      const start = Editor.start(editor as unknown as Editor, []);
      openBrowse(editor as any, {
        rect: caretBoxAt(editor, start),
        caret: start,
        arrows: true,
      });
    } catch {
      // the editor is not drawn: nothing opens
    }
  };

  const templateChipClick = useCallback(
    (tag: { value?: unknown }) => {
      const listed =
        templateRoots.length && typeof tag.value === 'string' ? templateNodeFor(templateRoots, tag.value) : undefined;
      if (!listed) return {};
      return {
        /* A finger cannot hover: its tap opens the picker, whose row for the chip says what it is - its name, its
           type and its description - so no card opens over it as well. */
        ...(coarse ? { tooltip: undefined } : {}),
        onClick: (event: React.MouseEvent<HTMLElement>) => {
          const editor = editorRef.current;
          const current = autocompleteRef.current;
          if (!editor) return;
          if (current.browse && current.isReplaceMode) {
            current.close();
            return;
          }
          const path = pathOfNode(editor, tag as any);
          if (!path) return;
          const rect = event.currentTarget.getBoundingClientRect();
          current.openBrowse(editor as any, {
            rect: { left: rect.left, bottom: rect.bottom, top: rect.top },
            replacementPath: path as number[],
            levelId: listed.trailIds[listed.trailIds.length - 1],
            selectedValue: tag.value as string,
          });
        },
      };
    },
    [templateRoots, coarse]
  );

  const handleGetTagProps = useCallback(
    (tag: any): IReqoreTagProps => {
      const tagValue = tag.value?.toString();

      if (!tagValue) {
        return {};
      }

      /* One of the field's own choices, drawn by the name it was picked by;
         what it stands for on hover. */
      if (tag.metadata?.allowedValue) {
        return {
          icon: 'ListCheck',
          // a choice drawn by its picture (a language's logo) is drawn by it here too
          ...(tag.metadata?.image ? { leftIconProps: { image: tag.metadata.image } } : {}),
          label: tag.label ?? tagValue,
          tooltip: tag.metadata?.description,
          /* The editor hands the document's own node here, so the chip is
             found by identity; a chip already gone is a click on nothing. */
          ...(chipBehavior.click === 'unwrap' ?
            { onClick: () => openChoiceChip(editorRef.current ? pathOfNode(editorRef.current, tag) : undefined) }
          : {}),
        };
      }

      /* A reference in a string is drawn exactly as the collapsed row draws the
         same value (`ReadOnlyTemplateTag`): named from the catalogue, its
         description on hover. Read at render, so a catalogue that arrives
         after the value still names it. */
        if (isText && tagValue.startsWith('$')) {
          const { item } = describeTemplateReference(naming, tagValue);
          const metadata = item?.metadata as TTemplateMeta | undefined;
          // a reference nothing names says so; one the host knows wears its name (`referenceStanding`)
          const standing = referenceStanding(naming, tagValue, referenceNames);
          const unlisted =
            standing.unlisted ? unlistedReferenceChipProps(referenceNames, standing) : undefined;
          return {
            icon: TEMPLATE_ICON,
            leftIconProps: { image: metadata?.image },
            label: standing.label ?? templateChipLabel(naming, tagValue),
            tooltip:
              unlisted?.tooltip ??
              templateTooltip(
                naming,
                tagValue,
                descriptions,
                getTypeSentenceForm,
                hostSaysOf(tagValue, referenceNames)
              ),
            // The same chip the read summary (`TemplateText`) and the read-only tag draw.
            ...REFERENCE_CHIP_PROPS,
            ...getTemplateTagStyle(metadata),
            ...(unlisted ?
              {
                intent: unlisted.intent,
                rightIcon: unlisted.rightIcon,
                rightIconProps: unlisted.rightIconProps,
                className: unlisted.className,
              }
            : {}),
            // a click opens the picker at its group, to replace it
            ...templateChipClick(tag),
          };
        }

      if (tagValue.startsWith('$')) {
        // named as every view names it: where it is, then its name ("Receive order › Event type")
        const listed = describeTemplateReference(naming, tagValue).item;
        return {
          icon: TEMPLATE_ICON,
          leftIconProps: {
            image: tag.metadata?.image,
          },
          ...(listed ?
            { label: templateChipLabel(naming, tagValue) }
          : { labelKey: tag.metadata?.displayName }),
          /* Hovering a chip says what the value IS, not how it is spelled.
             Reqore otherwise falls back to the tag's own value, so a chip
             reading "result" reported `$.result` on hover — the reference the
             author already chose, restating the label in engine syntax instead
             of telling them anything. The path stays discoverable in the
             field's help and in the picker row for an unlabelled value. */
          /* Drawn, as the picker row draws the same string (`descriptionTooltip`):
             left raw, it printed the punctuation the row does not. */
            // what the value is, or why nothing says so
            tooltip:
              listed ?
                // its whole path heads the card, as every view's hover of a listed template says it
                templateTooltip(naming, tagValue, descriptions, getTypeSentenceForm)
              : descriptionTooltip(
                  descriptionByValue[tagValue] || treeWords.noValueDescription,
                  descriptions
                ),
            // The same chip the read summary and the read-only tag draw.
            ...REFERENCE_CHIP_PROPS,
            ...getTemplateTagStyle(tag.metadata),
            // a click opens the picker at its group, to replace it
            ...templateChipClick(tag),
          };
        }

        return {};
      },
      [
        descriptionByValue,
        descriptions,
        getTypeSentenceForm,
        isText,
        naming,
        referenceNames,
        chipBehavior.click,
        openChoiceChip,
        templateChipClick,
        // what a hover says is in the host's words: drawn again in others
        treeWords,
      ]
    );

  /* Leaving the field: text that is exactly one of the choices becomes its
     chip again, as the picker would have drawn it. Only here, never while
     typing — a choice can be the start of a longer value, and a chip drawn
     under the cursor would swallow it. */
  const handleBlur = useCallback(
    (event: FocusEvent<HTMLTextAreaElement>): void => {
      const shown = isText ? lastTextRef.current : localValue;

      if (choiceForValue(shown, allowed_values)) {
        setLocalValue(toLocal(shown));
      } else if (isText && editorRef.current && !readOnly) {
        // every reference typed out in full is drawn as its chip
        commitTypedReferences(editorRef.current as unknown as Editor, typedConverter, namesNothing);
      }
      (rest as { onBlur?: (event: FocusEvent<HTMLTextAreaElement>) => void }).onBlur?.(event);
    },
    [isText, localValue, choiceKey, (rest as { onBlur?: unknown }).onBlur, typedConverter, namesNothing, readOnly]
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>): void => {
      if (isText && singleLine && event.key === 'Enter') {
        event.preventDefault();
      }
      /* Backspace right after a choice chip opens it rather than deleting it,
         when so configured. Stopped here, at keydown, so the browser raises no
         `beforeinput` for the editor to delete the chip by. */
      if (event.key === 'Backspace' && chipBehavior.backspace === 'unwrap' && editorRef.current) {
        const path = choiceChipAtCursor(editorRef.current);

        if (path) {
          event.preventDefault();
          openChoiceChip(path);
        }
      }
      (rest as { onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void }).onKeyDown?.(event);
    },
    [
      isText,
      singleLine,
      chipBehavior.backspace,
      openChoiceChip,
      (rest as { onKeyDown?: unknown }).onKeyDown,
    ]
  );

  const formattedValue: IReqoreRichTextEditorProps['value'] =
    typeof localValue !== 'object' ? [{ type: 'paragraph', children: [{ text: String(localValue ?? '') }] }]
    : localValue === null ? undefined
    : localValue;
  drawnRef.current = formattedValue;


  /* One of the field's own choices picked in its list: the field holds that choice, drawn as its chip, whatever it
     held before (a choice is a whole value, not a word written into the text). */
  /* A choice picked is the answer, and it is sent at once, as a select sends its pick: not after the pause that
     waits for typing to stop. A form that closes a row on its answer closes it on the pick (a read-first row's
     yes / no and fixed choices), and the fields that depend on it are asked for at once. */
  const pickChoice = useCallback(
    (node: ITemplateNode) => {
      const choice = allowed_values?.find((one) => choiceValue(one) === node.value);
      if (!choice) return;
      const nodes = choiceToNodes(choice);
      const next = (isText ? choiceValue(choice) : emittedFormOf(nodes)) as TEdit;
      if (isText) lastTextRef.current = choiceValue(choice);
      setLocalValue(nodes);
      pendingEdit.release();
      emitted.record(next);
      onChange?.(next);
    },
    [choiceKey, isText, onChange]
  );

  /* The list a click in the text opens, opened at the end of the text, the caret put there for a value picked to
     go in: what a control beside the field (a form field's insert button) and a row opened into the field open. */
  const openTheListAtTheEnd = useCallback(() => {
    const openNow = (waited: number) => {
      const editor = editorRef.current;
      if (!editor) return;
      /* An editor still applying edits (a row just opened, its value drawn) is not focused at once: slate-react puts
         the focus off to a timer, which outlived a row closed right after - a pick closes it - and threw on an editor
         no longer on the page. Its edits are applied before the task ends, so the list opens once they are. */
      if (editor.operations.length && waited < 3) {
        void Promise.resolve().then(() => openNow(waited + 1));
        return;
      }
      try {
        const end = Editor.end(editor as unknown as Editor, []);
        ReactEditor.focus(editor as unknown as ReactEditor);
        Transforms.select(editor as unknown as Editor, end);
        // a field holding one of its choices opens its list at that choice
        const held = choiceValueOfNodes(editor.children);
        openBrowse(editor as any, {
          rect: caretBoxAt(editor, end),
          caret: end,
          arrows: true,
          ...(held !== undefined ? { selectedValue: String(held) } : {}),
        });
      } catch {
        // the editor is not drawn: nothing opens
      }
    };
    openNow(0);
  }, [openBrowse]);

  /* ArrowDown opens the list of a field with choices, as it opens a select's (the field says it has one,
     `aria-haspopup`): in a one-line field, where the key moves nothing, and in a longer text with Alt, where ArrowDown
     moves the caret down a line. Once the list is open its keys are its own. */
  const handleKeysWithList = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>): void => {
      if (
        event.key === 'ArrowDown' &&
        choiceRoots.length &&
        !readOnly &&
        (singleLine || event.altKey) &&
        !autocompleteRef.current.isOpen
      ) {
        event.preventDefault();
        openTheListAtTheEnd();
        return;
      }
      handleKeyDown(event);
    },
    [choiceRoots.length, readOnly, singleLine, openTheListAtTheEnd, handleKeyDown]
  );
  useEffect(() => {
    if (!openPickerRef) return undefined;
    openPickerRef.current = pickerRoots.length && !readOnly ? openTheListAtTheEnd : null;
    return () => {
      openPickerRef.current = null;
    };
  }, [openPickerRef, pickerRoots, readOnly, openTheListAtTheEnd]);
  /* A compact row the author opened into a field with choices asks it to show them (`RowOpenPickerContext`), as it
     asks a select: the row opened, so the list is open, not a closed input reprinting the value the row had shown. A
     rising edge: closing the list again does not fight it. */
  const rowAsksForTheChoices = useContext(RowOpenPickerContext);
  useEffect(() => {
    if (rowAsksForTheChoices && choiceRoots.length && !readOnly) openTheListAtTheEnd();
  }, [rowAsksForTheChoices]);

  /* Everything the caller passed, minus its own `tags` — see the prop's doc
     above: on a form field that name means the chips to show, while the
     editor's `tags` is the template catalogue this component computes. */
  const editorProps = { ...rest };
  delete (editorProps as { tags?: unknown }).tags;
  // the template list's color in the look in force: neutral in the calm one
  const browseListProps = useTemplateBrowseListProps();

  return (
    <>
    <ReqoreRichTextEditor
      ref={editorRef}
      // a click, a tap or Tab into the text opens the template picker at the caret (`browseAtPageCaret`)
      onClick={(event: React.MouseEvent) => browseAtPageCaret(event.target)}
      // Tab's key comes up in the editor it moved the focus into
      onKeyUp={(event: React.KeyboardEvent) => {
        // only a Tab that brought the focus in: one that took a completion here asks nothing more
        if (event.key === 'Tab' && tabCameIn()) browseAtPageCaret(event.target);
      }}
      value={formattedValue}
      onChange={(val: any) => {
        handleChange(val);
        if (editorRef.current) autocomplete.onSlateChange(editorRef.current as any, val);
        openWhereEmptied(val);
      }}
      /* `rest` is spread BEFORE everything this component computes. It used to
         come after, so a caller's prop of the same name silently replaced the
         computed one — and `tags` is exactly such a name twice over: on a form
         field it means the field's own chips, while the editor's `tags` are its
         template catalogue. A field passing chips therefore erased the template
         list, which two call sites had each patched with `omit(rest, 'tags')`.
         The three props below already fold in whatever `rest` carried for
         them. */
      {...(editorProps as Omit<typeof editorProps, 'tags'>)}
      tagsListProps={{
        useTargetWidth: true,
        ...browseListProps,
        ...(rest.tagsListProps || {}),
      }}
      getTagProps={handleGetTagProps}
      // what is typed after a `$` is completed in the list at the caret: a screen reader is told it completes
      aria-autocomplete='list'
      /* a field with choices is a picker too: it says it has a list, so a row opened into it opens the list
         (`isClosedPickerTrigger`), and a screen reader knows there is one to open */
      aria-haspopup={choiceRoots.length && !readOnly ? 'listbox' : undefined}
      aria-expanded={autocomplete.isOpen}
      aria-controls={completionMenuId}
      panelProps={{ fluid: true, ...rest.panelProps, style: { minWidth: '150px', ...rest.panelProps?.style } }}
      readOnly={readOnly}
      onKeyDown={handleKeysWithList}
      onBlur={handleBlur}
      /* A form field carries no document toolbar. Styling was already off, so
         the bar held only undo and redo — drawn by Reqore as a panel as wide as
         the tag list, which under a field reads as an empty 600px menu with two
         greyed icons in it (they are disabled until there is history to walk).
         Both still work from the keyboard, where every other text field's do. */
      actions={{ undo: false, redo: false, styling: false }}
    />
    <CompletionMenu
      autocomplete={autocomplete}
      id={completionMenuId}
      // the picker offers what typing offers: the template contexts too, each taken whole or gone into
      templateRoots={pickerRoots}
      onPickChoice={pickChoice}
      afterPicker={afterPicker}
      onSelect={(item) => editorRef.current && autocomplete.onItemSelect(item, editorRef.current as any)}
    />
    </>
  );
});

/** What the masked box of a secret takes from the props the rich-text field was given. */
const secretBoxProps = ({
  id,
  className,
  placeholder,
  intent,
  disabled,
  readOnly,
  size,
  autoFocus,
  onFocus,
  onBlur,
  ...rest
}: IRichTextFormFieldProps) => ({
  id,
  className,
  placeholder,
  intent,
  disabled,
  readOnly,
  size,
  autoFocus,
  onFocus,
  onBlur,
  'aria-label': (rest as { 'aria-label'?: string })['aria-label'],
});

/**
 * A form field's text, with each template reference in it drawn as a chip — or, for a secret of one line, the
 * masked box every secret is typed into (`sensitive`).
 */
export const RichTextFormField = memo((props: IRichTextFormFieldProps) => {
  const { sensitive, valueFormat, singleLine, value, onChange } = props;
  if (sensitive && valueFormat === 'text' && singleLine) {
    return (
      <LongStringFormField
        {...(secretBoxProps(props) as Record<string, unknown>)}
        type='string'
        sensitive
        // every key is passed on at once, as this editor does: a form submitted by Enter sees the last one
        debounceMs={0}
        value={typeof value === 'string' ? value : ''}
        onChange={(next) => onChange?.(next)}
      />
    );
  }
  return <RichTextEditorField {...props} />;
});
