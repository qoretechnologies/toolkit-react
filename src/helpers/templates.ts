import { modalStore } from '@qoretechnologies/reqore';
import { TReqoreTooltipProp } from '@qoretechnologies/reqore/dist/types/global';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { IReqoreTagProps } from '@qoretechnologies/reqore/dist/components/Tag';
import {
  TReqoreDropdownItem,
  TReqoreDropdownItems,
} from '@qoretechnologies/reqore/dist/components/Dropdown/list';
import { cloneDeep, size, uniq } from 'lodash';
import { createElement } from 'react';
import { ReqraftTemplateExampleValueModal } from '../components/form/fields/template/ExampleValueModal';
import { reqraftLabels } from './reqraftLabels';
import { IReqraftTemplateListLabels } from './templateListLabels';
import {
  describedContent,
  DESCRIPTION_TOOLTIP_MAX_WIDTH,
  descriptionTooltip,
  IDescriptionTooltipOptions,
} from './descriptionTooltip';
import { givenDescription, noValueDescription } from './noDescription';
import { descriptionBeyondItsName } from './fieldDescription';
import { toSentenceCase } from './sentenceCase';
import { codeSpan } from './markdownText';
import { AllowedValuesHelp } from '../components/Description/AllowedValuesHelp';
import { areQorusTypesCompatible } from './expressions';
import { templateBaseType, templateType } from './templateType';
import { endOfBracedSegment, recordFieldOfTemplate } from './recordFieldTemplate';
import {
  catalogueGroupFor,
  catalogueRowTrail,
  chipPathLabel,
  templateRowIntent,
} from './templateTree';

export { templateBaseType, templateType } from './templateType';
import {
  builtInTypeSentenceForm,
  getQorusTypes,
  IQorusTypeObject,
  qorusTypeTakesRecords,
  TTypeSentenceForm,
} from './qorusTypeCatalogue';

/**
 * The DOM ceiling for a serialized example value in a picker item — a
 * binary-carrying field's example (e.g. an email attachment body) can be an
 * entire base64 file, and it must not enter the item wholesale. The VISUAL
 * truncation is not this number: past the ceiling the item also gets a
 * single-line-ellipsis description (`descriptionEffect.noWrap`), which cuts at
 * the popover's ACTUAL rendered width — container-intrinsic, no breakpoints —
 * paired with the "?" action that shows the full value.
 */
export const TEMPLATE_EXAMPLE_PREVIEW_LENGTH = 150;

/**
 * How template picker entries are ordered: by the label a reader actually sees.
 *
 * The server sends groups and their items in whatever order it assembled them —
 * for the test vocabulary that is step order, for an app's actions it is the
 * connector's own. Neither is an order a reader can predict, and a picker
 * holding 29 items is navigated by looking for a NAME.
 *
 * `localeCompare` with `numeric` so `item2` sorts before `item10`, and
 * `sensitivity: 'base'` so case and accents do not split otherwise-adjacent
 * neighbours.
 */
const byLabel = (a: { label?: unknown }, b: { label?: unknown }): number =>
  String(a?.label ?? '').localeCompare(String(b?.label ?? ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  });

/**
 * Shared template string utilities.
 * Used by both validations and TemplateField.
 */

export type TTemplateMeta = { image?: string; builtIn?: boolean; isEventTrigger?: boolean };

/** What every view's reference chip is drawn with (`REFERENCE_CHIP_PROPS`). */
export type TReferenceChipProps = Pick<
  IReqoreTagProps,
  'size' | 'effect' | 'wrap' | 'paddingSize' | 'asBadge' | 'compact'
>;

/** The one sign of a template: the button that picks one, the menu entry, and the chip a chosen one is drawn as. */
export const TEMPLATE_ICON = 'BracesLine' as const;

/** The sign of a button that puts a value in the place of what a field holds, never the template's own. */
export const REPLACE_VALUE_ICON = 'ArrowLeftRightLine' as const;

/**
 * A reference chip as every view draws it - the read summary (`TemplateText`), the read-only chip, the rich
 * text editor and the expression editor: one chip, so a reference is the same size wherever it is shown, at
 * whatever size its text is. One object for all of them: written out in each, the views drifted
 * apart, and a chip jumped as a value moved between them.
 *
 * - `small`, never smaller: a chip is pressed (a tap opens its card, a click its list), and a control a finger
 *   must hit is not `micro` or `tiny` (BRAND_DESIGN, "Tap targets are finger-sized"). The one chip was `tiny`, a
 *   14px box with the 14px text it sits in: the label was taller than its box and ran out of it, and the name
 *   was all but cut off. So one chip for every view, at `small`.
 * - its label in the font of the text it sits in, padded inside the box;
 * - and wrapping: a chip longer than its line wraps its label inside the line. Not wrapped, it was capped at the
 *   line's width with its label centred in it, and lost both ends - its icon, the start and the end of the path,
 *   and its remove button: the tag overflowed its line.
 * - a tag, never a badge: reqore's rich text editor draws its chips as compact badges (`asBadge`, `compact`), a
 *   pill with rounder corners and its own height, so a reference in an expression or a rich text field was a pill
 *   beside the tags of every other view, some chips pills and some badges. Said here, the editor's chip is the tag
 *   the others are.
 */
export const REFERENCE_CHIP_PROPS: TReferenceChipProps = Object.freeze({
  size: 'small',
  effect: Object.freeze({ textSize: 'inherit' }),
  wrap: true,
  paddingSize: 'small',
  asBadge: false,
  compact: false,
});

/**
 * The color a template's chip says where its value comes from in: the data of the event that starts the Qog is
 * green, a value Qorus itself gives purple. Any other value, an app's or a step's output and the usual one, is the
 * plain chip every other reference is: blue means only that a filter is on, and a blue chip read as one.
 */
export const getTemplateTagStyle = (meta?: TTemplateMeta): { intent?: 'success' | 'custom1' } => {
  if (meta?.isEventTrigger) return { intent: 'success' };
  if (meta?.builtIn) return { intent: 'custom1' };
  return {};
};

export const isValueTemplate = (value: string): boolean => {
  if (!value || typeof value !== 'string') {
    return false;
  }
  return value.startsWith('$') && value.includes(':');
};

export const getTemplateKey = (value: string): string => {
  const [key] = value.split(':');
  return key.replace('$', '');
};

export const getTemplateValue = (value: string): string => {
  const colonIndex = value.indexOf(':');
  return value.substring(colonIndex + 1);
};

/**
 * The canonical template-token grammar (twin of the IDE's
 * `helpers/templateValue.ts` — keep the two in step). A token is
 * `$<key>:<segment>(:<segment>)*` where the key may carry dashes
 * (`-expr`) and every segment is either a plain word or a braced
 * context reference — `{W2n….filename}` — whose content may hold dots,
 * colons, spaces and dashes (`:{deep:test:list}`,
 * `{id.Created by.name}`). `isValueTemplate` above stays deliberately
 * LOOSER (starts with `$`, has `:`): it answers "does the user mean a
 * template here" while typing; use the strict check below when a decision
 * must not misfire on user-typed dollar-strings.
 *
 * A braced segment ends where Qorus ends it (UserApi `_priv_get_template_bracket_arg`): braces nest,
 * and `\{`, `\}` and `\\` are a brace or a backslash of the value, not one that opens or closes it. So
 * `$record:{prices{*}}` - a wildcard written as a template - is one token; a pattern ending the value at its first
 * `}` drew the chip "record: prices{*" and a stray "}". No pattern can count braces, so the grammar is read one
 * character at a time (`templateTokenSpans`).
 */
const TEMPLATE_KEY = /[A-Za-z_][\w-]*/y;
/* A plain segment as Qorus reads one (UserApi `_priv_get_template_arg`: `\w+[\w.]*`): words and the dots between
   them - `$static:order.id` is one reference, its key `order.id`, and `*` alone, the whole of the context
   (`$data:*`) - (it was once cut at the dot, the chip
   "static: order" and the text ".id"). A dot that ends it is not part of it: `$data:receive_order.` is a reference
   being written on. */
const TEMPLATE_WORD_SEGMENT = /\*(?![\w.])|\w[\w-]*(?:\.[\w-]+)*/y;

/** Where the template token that starts at `at` (its `$`) ends, or -1 when none starts there. */
const endOfTemplateToken = (text: string, at: number): number => {
  if (text[at] !== '$') {
    return -1;
  }
  TEMPLATE_KEY.lastIndex = at + 1;
  if (!TEMPLATE_KEY.test(text)) {
    return -1;
  }
  let end = TEMPLATE_KEY.lastIndex;
  let segments = 0;
  // `:<segment>` once or more; a `:` with no segment after it is not part of the token
  while (text[end] === ':') {
    let segmentEnd: number;
    if (text[end + 1] === '{') {
      segmentEnd = endOfBracedSegment(text, end + 1);
    } else {
      TEMPLATE_WORD_SEGMENT.lastIndex = end + 1;
      segmentEnd = TEMPLATE_WORD_SEGMENT.test(text) ? TEMPLATE_WORD_SEGMENT.lastIndex : -1;
      // a method called on the reference (`$local:str.endsWith("x")`) is not part of it
      if (segmentEnd > 0 && text[segmentEnd] === '(') {
        const lastDot = text.lastIndexOf('.', segmentEnd);
        if (lastDot > end + 1) {
          segmentEnd = lastDot;
        }
      }
    }
    if (segmentEnd < 0) {
      break;
    }
    end = segmentEnd;
    segments += 1;
  }
  return segments ? end : -1;
};

/** Every template token in `text`, in order and apart: each `[start, end)`. */
export const templateTokenSpans = (text: string): Array<[number, number]> => {
  const spans: Array<[number, number]> = [];
  for (let at = text.indexOf('$'); at !== -1; at = text.indexOf('$', at)) {
    const end = endOfTemplateToken(text, at);
    if (end > 0) {
      spans.push([at, end]);
      at = end;
    } else {
      at += 1;
    }
  }
  return spans;
};

/** The record field a template names (`recordFieldTemplate.ts`). */
export { recordFieldOfTemplate };

/** `text` cut at its template tokens: the pieces of text and the tokens, in order, none of them empty. */
export const splitAtTemplateTokens = (text: string): string[] => {
  const parts: string[] = [];
  let last = 0;
  templateTokenSpans(text).forEach(([start, end]) => {
    parts.push(text.slice(last, start), text.slice(start, end));
    last = end;
  });
  parts.push(text.slice(last));
  return parts.filter((part) => part !== '');
};

/** STRICT whole-value check: the entire string is one well-formed template
 *  token (`:{id.path}`, `:item`, …) — nothing before or after.
 *  `'$foo: hello'` passes the loose check but not this one. */
export const isCompleteTemplateToken = (value?: unknown): value is string =>
  typeof value === 'string' && endOfTemplateToken(value, 0) === value.length;

/**
 * Text with a template in it that is not the template alone: `$record:{pos} Stk.`, `SUP-$record:{pos}`,
 * two templates side by side. In text it is text; a whole number, a number, a yes/no or a date cannot
 * hold it.
 */
export const hasTextAroundATemplate = (value?: unknown): value is string =>
  typeof value === 'string' &&
  templateTokenSpans(value).length > 0 &&
  !isCompleteTemplateToken(value);

/** The text around the templates in a value that is not one template alone, and how many templates it holds. */
export interface ITextAroundATemplate {
  /** The pieces of text before, between and after the templates, trimmed; empty pieces left out. */
  text: string[];
  templates: number;
}

/**
 * What makes a value text rather than one template alone: `$record:{pos} Stk.` holds the text "Stk." and
 * one template; `$record:{a}$record:{b}` no text and two. `undefined` where the value is not text with a
 * template in it, or is one template alone (see {@link hasTextAroundATemplate}).
 */
export const textAroundATemplate = (value?: unknown): ITextAroundATemplate | undefined => {
  if (!hasTextAroundATemplate(value)) {
    return undefined;
  }
  const spans = templateTokenSpans(value);
  const text: string[] = [];
  let last = 0;
  [...spans, [value.length, value.length] as [number, number]].forEach(([start, end]) => {
    const piece = value.slice(last, start).trim();
    if (piece !== '') {
      text.push(piece);
    }
    last = end;
  });
  return { text, templates: spans.length };
};

/** A complete token carrying at least one BRACED context segment —
 *  `$data:{W2n….filename}`, `$qore-expr:{1 + 2}`. These are machine-written
 *  references nobody types by hand, so a surface may render them as a picker
 *  chip. Plain word-path tokens (`$local:id`) stay typeable and belong in the
 *  template-offering input (a Qlip review). Word segments cannot contain
 *  `{`, so `:{` inside a complete token always starts a braced segment. */
export const isBracedTemplateToken = (value?: unknown): value is string =>
  isCompleteTemplateToken(value) && value.includes(':{');

/**
 * An FSM state carries TWO identities: the key it occupies in the `states`
 * hash and its own `id`. The IDE gives both the same nanoid, so nothing
 * authored there can tell them apart — but a template hand-writes numbered
 * keys (`'1'`, `'2'`, …) over meaningful ids (`dc_ai_reply`), its saved
 * `$data:{…}` references use the **id**, and the server's design-time
 * catalogue spells its item values with the **key**. The two never match as
 * text, so a template-derived Qog renders the raw token where a named chip
 * belongs.
 *
 * The producer of the catalogue (the IDE, which is the side that holds the
 * states) attaches the alternate spelling here rather than rewriting either
 * side — a picked value must keep storing exactly what the catalogue says.
 * Consuming it is therefore purely a display concern.
 */
/**
 * Whether two keyed references are one, braces or not: `$data:{a.b}` (how a catalogue spells it) is
 * `$data:a.b` (how the language server completes it, and how it may be typed).
 */
const sameKeyedReference = (a: unknown, b: string): boolean =>
  typeof a === 'string' &&
  /^\$[\w-]+:/.test(a) &&
  /^\$[\w-]+:/.test(b) &&
  a.replace(/[{}]/g, '') === b.replace(/[{}]/g, '');

const matchesTemplateValue = (item: TReqoreDropdownItem, value: string): boolean =>
  item.value === value ||
  !!(item.metadata as { aliasValues?: string[] } | undefined)?.aliasValues?.includes(value) ||
  sameKeyedReference(item.value, value);

/** Splits `$data:{a.b.c}` into its key (`$data`) and inner path (`a.b.c`). */
const TEMPLATE_TOKEN_PATH = /^(\$[A-Za-z_][\w-]*):\{(.*)\}$/;

/**
 * The KEY-LESS spelling — `$.create.status`, `$._case.mode`, `$.order[0].sku`.
 *
 * A host may name its own references without a key and without braces: a Qorus
 * test reads what a step captured as `$.create`, and that is the whole token.
 * The path is captured WITH its leading `.`, so a prefix comparison is between
 * two strings of the same shape and `$.create` still ends at a path boundary
 * inside `$.create.status`.
 *
 * Deliberately strict — a root segment, then any number of further `.field`
 * steps and `[0]` indices, and nothing else — so it cannot claim a keyed token
 * (which carries a `:`) or a bare `$word`.
 */
const KEYLESS_TOKEN_PATH = /^\$((?:\.[A-Za-z_][\w-]*|\[\d+\])+)$/;

/**
 * "No key" is a key of its own.
 *
 * `findTemplateByPath` refuses to name a value from an item under a different
 * key, and the key-less grammar has to take part in that rule rather than sit
 * outside it: a `$data:{create.status}` item must not name `$.create.status`,
 * and a `$.create` item must not name `$data:{create.status}`. Every keyed
 * token's key begins with `$`, so the empty string can never collide with one.
 */
const NO_TOKEN_KEY = '';

const getTokenPath = (value?: unknown): { key: string; path: string } | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const keyed = TEMPLATE_TOKEN_PATH.exec(value);
  if (keyed) {
    return { key: keyed[1], path: keyed[2] };
  }
  const keyless = KEYLESS_TOKEN_PATH.exec(value);
  return keyless ? { key: NO_TOKEN_KEY, path: keyless[1] } : undefined;
};

/**
 * The longest catalogue item whose path is a PREFIX of `value`, plus the part
 * of the path it does not cover.
 *
 * A catalogue can only offer what the action's output type declares, so it
 * stops at a list: `choices` is offered, `choices[0].message.content` is not —
 * an operator hand-extends the path past the named field. Such a value has no
 * item to match and used to render as its own raw token. Naming it by its
 * nearest ancestor (`Choices[0].message.content`) keeps the chip readable
 * without inventing a catalogue entry that does not exist.
 *
 * The match must break at a path boundary (`.` or `[`) so `choicesOther` is
 * never named after `choices`, and the token keys must agree so a `$config:`
 * item never names a `$data:` value — "no key" included, so the key-less
 * grammar and the keyed one never name each other's references.
 *
 * Both grammars arrive here: `$data:{create.choices[0]}` and the key-less
 * `$.create.status` are the same question asked in two spellings, and a
 * catalogue written in either one names the walks its author took past it.
 */
export const findTemplateByPath = (
  templates: IReqoreFormTemplates,
  value: string
): { item: TReqoreDropdownItem; remainder: string } | undefined => {
  const ref = getTokenPath(value);
  if (!ref) return undefined;

  let best: { item: TReqoreDropdownItem; path: string; remainder: string } | undefined;

  const consider = (item: TReqoreDropdownItem, candidate?: string) => {
    const itemPath = getTokenPath(candidate);
    if (!itemPath || itemPath.key !== ref.key || !ref.path.startsWith(itemPath.path)) {
      return;
    }
    const boundary = ref.path[itemPath.path.length];
    if (boundary !== '.' && boundary !== '[') {
      return;
    }
    if (!best || itemPath.path.length > best.path.length) {
      best = { item, path: itemPath.path, remainder: ref.path.slice(itemPath.path.length) };
    }
  };

  const walk = (items?: TReqoreDropdownItems) => {
    items?.forEach((item) => {
      consider(item, item.value as string);
      (item.metadata as { aliasValues?: string[] } | undefined)?.aliasValues?.forEach((alias) =>
        consider(item, alias)
      );
      if (item.items) {
        walk(item.items);
      }
    });
  };

  walk(templates?.items);
  return best ? { item: best.item, remainder: best.remainder } : undefined;
};

export const findTemplate = (
  templates: IReqoreFormTemplates,
  value: string
): TReqoreDropdownItem | undefined => {
  if (!value) return undefined;

  let result: TReqoreDropdownItem | undefined = undefined;

  const findItem = (items: TReqoreDropdownItems) => {
    items?.forEach((item) => {
      if (matchesTemplateValue(item, value)) {
        result = item;
        return;
      }

      if (item.items) {
        findItem(item.items);
      }
    });
  };

  findItem(templates?.items);
  return result;
};

/**
 * Joins a catalogue item's name to the part of the path it does not cover.
 * A field step reads as a step (`Choices › message`), while an array index
 * binds to the name it indexes (`Choices[0]`) rather than floating off it.
 */
const composeExtendedLabel = (label: string, remainder: string): string =>
  remainder.startsWith('.') ? `${label} › ${remainder.slice(1)}` : `${label}${remainder}`;

/**
 * The one answer to "what is this reference called?", so a value reads the
 * same in the picker chip, the read-only tag and the compact row's summary.
 * Exact match first (aliases included), then the nearest catalogue ancestor
 * for a hand-extended path, and finally the raw token — which is honest when
 * the catalogue holds nothing that explains the value.
 */
export const resolveTemplateLabel = (
  templates: IReqoreFormTemplates | undefined,
  value: string
): { label: string; item?: TReqoreDropdownItem; path?: string } => {
  if (!templates || !value) {
    return { label: value };
  }

  const exact = findTemplate(templates, value);
  const extended = exact ? undefined : findTemplateByPath(templates, value);
  const item = exact ?? extended?.item;
  if (!item) {
    // a Qog state's data taken whole, which no row is: named by its state
    const group = catalogueGroupFor(templates, value);
    return group ?
        { label: group.label, item: group.row as TReqoreDropdownItem, path: group.path }
      : { label: value };
  }
  const own = (item.label as string) || value;
  const name = extended ? composeExtendedLabel(own, extended.remainder) : own;
  /* Named with where it is: the data it is part of before its name - a Qog state, a
     record - "Receive order › … › Address › City", up to three steps whole; its whole path, with the groups that only
     gather templates (Context Data), is its hover's title. Two states both have an "ID". */
  const trail = catalogueRowTrail(templates, item);
  const steps = name.split(' › ');
  return {
    label: chipPathLabel([...trail.data, ...steps.slice(0, -1)], steps[steps.length - 1]),
    item,
    path: [...trail.all, ...steps].join(' › '),
  };
};

/**
 * What to call a reference when the catalogue explains nothing about it — the
 * reference's own path, with the token wrapper stripped:
 * `$data:{dc_ai_reply.choices[0].message.content}` reads as
 * `dc_ai_reply.choices[0].message.content`.
 *
 * Surfaces exist with no catalogue at all (the Automation Hub template preview
 * never fetches one), and there the raw token is the only thing left to show.
 * Showing it as `$data:{…}` renders a value as code; showing the path renders
 * it as a name, which is the honest floor.
 *
 * Only a BRACED wrapper is stripped, because only a braced wrapper is one.
 * A key-less `$._case.mode` stripped of its `$` reads as `._case.mode`, which
 * is neither the reference nor a name for it; with nothing to call it, the
 * reference as written is the honest answer.
 */
export const getTemplateReferencePath = (value: string): string =>
  (typeof value === 'string' ? TEMPLATE_TOKEN_PATH.exec(value)?.[2] : undefined) ?? value;

/**
 * The best available name for a reference, for a surface that must show
 * something readable no matter what: the catalogue's name when it has one,
 * otherwise the bare path. `resolveTemplateLabel` keeps falling back to the
 * raw token, because a picker that cannot resolve a value should say exactly
 * what the value is.
 */
export const describeTemplateReference = (
  templates: IReqoreFormTemplates | undefined,
  value: string
): { label: string; item?: TReqoreDropdownItem; path?: string } => {
  const resolved = resolveTemplateLabel(templates, value);
  return resolved.item ? resolved : { label: getTemplateReferencePath(value) };
};

/**
 * What a chosen template's hover should say.
 *
 * The reference itself — `$._case.title`, `$data:{dc_ai_reply.choices[0]…}` —
 * is an implementation detail of the grammar, and it was what every template
 * chip put in its tooltip. An author hovering a chip wants to know WHAT VALUE
 * this is, and the catalogue already carries that: the entry's `description`
 * is the prose the picker lists it under, written from the schema that declares
 * it, with its type appended.
 *
 * So the hover reads as a small card — the value's name as the title, its
 * description as the body — and the path stays where it is genuinely needed:
 * the field's own help, which teaches the grammar with a worked example, and
 * the picker, for the walks no list can hold.
 *
 * The description is drawn by the host's markdown renderer, as the template
 * list draws the same string, and opens on a tap where there is no hover
 * (`descriptionTooltip`, with the surface's `useDescriptionTooltips`): a hover
 * that printed it raw showed the reader the `**` and backticks the list beside
 * it does not, and a finger could not open it at all.
 *
 * Falls back to the resolved label (itself the stripped path when the catalogue
 * explains nothing), because a surface with no catalogue must still say what
 * the value is rather than nothing at all.
 */
export const templateTooltip = (
  templates: IReqoreFormTemplates | undefined,
  value: string,
  descriptions: IDescriptionTooltipOptions,
  typeSentenceForm: TTypeSentenceForm = builtInTypeSentenceForm,
  /** What the host says of a reference it knows and does not list (`ITemplateReferenceNames`). */
  host?: { label?: string; description?: string; noDescription?: string }
): TReqoreTooltipProp => {
  const { label, item, path } = describeTemplateReference(templates, value);
  /* what it is, in its own words where its row has them (`metadata.description`), else what its row says under its
     name */
  const description =
    (item?.metadata as { description?: unknown } | undefined)?.description ??
    (item as { description?: unknown } | undefined)?.description;
  // the template's type (`templateType`), by its base type where the catalogue lists it under no name
  const templateTypeName = templateType(item);
  const type = templateTypeName ? typeSentenceForm(templateTypeName, templateBaseType(item)) : undefined;
  /* What it is, and where nothing says so, why: a hover with no description said only the name, and a reader
     could not tell an undescribed value from a broken hover. */
  const given = [description, host?.description].find(
    (text): text is string => typeof text === 'string' && !!text.trim()
  );
  /* what its color means (`TEMPLATE_INTENT_MEANINGS`), where the catalogue lists it: the same on its chip and
     its row, so a reader can tell what the colors mean */
  const intent = item ? templateRowIntent(item.metadata as Record<string, unknown>) : 'info';
  // blue is any other data: only green and purple say something of their own
  const meaning =
    intent === 'info' ? undefined : reqraftLabels().templateTree.intentMeanings[intent];
  const body = [
    describedWithType(given ?? (host?.noDescription || noValueDescription()), type),
    meaning,
  ]
    .filter(Boolean)
    .join('\n\n');
  // the catalogue's name where it lists the reference, else the host's
  // its whole path where the catalogue lists it: the chip says only the start and the end of a long one
  const title = (item ? (path ?? label) : host?.label) || label || value;
  const allowed = templateAllowedValues(item);
  if (!allowed.length) {
    return descriptionTooltip(body, descriptions, title) ?? value;
  }
  // the values it is one of, as help shows allowed values (`AllowedValuesHelp`), under what it is
  return {
    title,
    // one size for what it is and the values it is one of (`AllowedValuesHelp` compact is that size)
    content: createElement(
      'div',
      { className: 'reference-hover', style: { fontSize: 12 } },
      describedContent(body as string, descriptions),
      createElement(AllowedValuesHelp, { values: allowed, compact: true })
    ),
    maxWidth: DESCRIPTION_TOOLTIP_MAX_WIDTH,
    ...(descriptions.tapToOpen ? { handler: 'click' as const } : {}),
  };
};

/** The values a template is one of, where its catalogue says (`allowed_values`, as a field's are written). */
export const templateAllowedValues = (item: unknown): unknown[] => {
  const values = (item as { allowed_values?: unknown } | undefined)?.allowed_values;
  return Array.isArray(values) ? values : [];
};

/**
 * What a reference's hover says under its name: what kind of value it is, in words - "A whole number." from the
 * type's sentence form - then its description: a field's hover says the field's type.
 * The type was in the catalogue (its badge) and in no hover; where a hover said it, it said it raw, `(int)`.
 * Undefined when there is neither.
 */
export const describedWithType = (
  description: unknown,
  typeSentenceForm: string | undefined
): string | undefined => {
  const kind =
    typeSentenceForm ?
      `${typeSentenceForm.charAt(0).toLocaleUpperCase()}${typeSentenceForm.slice(1)}.`
    : undefined;
  const text = typeof description === 'string' && description.trim() ? description : undefined;
  return [kind, text].filter(Boolean).join('\n\n') || undefined;
};

// Ported verbatim from qorus-ide `helpers/functions.tsx` (FIELD_STACK_REPORT
// batch) — the previous reqraft version used naive badge equality; the IDE
// routes compatibility through `areQorusTypesCompatible` (int↔string coercion
// etc.) and keeps top-level groups with their (possibly emptied) sub-items.
/** The Qog state a group's members are the data of (`$data:{state.key}`, each the same state), if they are. */
const stateOfGroup = (items: TReqoreDropdownItems = []): string | undefined => {
  const states = new Set(
    items.map((item) => /^\$data:\{?([^.{}]+)\./.exec(String((item as { value?: unknown }).value ?? ''))?.[1])
  );
  const [state] = Array.from(states);
  return states.size === 1 && state ? state : undefined;
};

export const filterTemplatesByType = (
  templates: IReqoreFormTemplates = {},
  fieldType = 'string',
  hasArgSchema?: boolean,
  types: IQorusTypeObject[] = getQorusTypes(),
  // the field's base data type: what a field type the catalogue does not list takes (`qorusTypeEntry`)
  baseType?: string
): IReqoreFormTemplates => {
  if ((fieldType === 'hash' || fieldType === 'list') && hasArgSchema) {
    return templates;
  }

  const newTemplates = cloneDeep(templates);
  const takesRecords =
    ['any', 'auto'].includes(String(fieldType).replace(/^\*/, '')) ||
    qorusTypeTakesRecords(types, fieldType, baseType);

  const filterItems = (items: TReqoreDropdownItems = []): TReqoreDropdownItems => {
    return items?.reduce((newItems: TReqoreDropdownItem[], subItem): TReqoreDropdownItem[] => {
      const newSubItem = cloneDeep(subItem);
      // a template of a type the catalogue does not list fits as its base type, as a field of one takes
      const isCompatible = areQorusTypesCompatible(
        fieldType,
        templateType(subItem) as string,
        types,
        baseType,
        templateBaseType(subItem)
      );

      if (subItem.items) {
        newSubItem.items = filterItems(subItem.items);

        /* A Qog state's data is a hash, taken whole where the field takes a record, though none of what it holds
           fits the field (Look up customer once had no Use in a hash field): its members are
           shown, and none of them can be picked. */
        if (!size(newSubItem.items) && takesRecords && stateOfGroup(subItem.items)) {
          newSubItem.items = subItem.items.map((member) => ({ ...member, disabled: true }));
        }

        if (!size(newSubItem.items)) {
          delete newSubItem.items;
        }
      }

      if (size(newSubItem.items)) {
        if (!isCompatible) {
          return [
            ...newItems,
            {
              ...newSubItem,
              leftAction: undefined,
            },
          ];
        }

        return [...newItems, newSubItem];
      }

      if (isCompatible) {
        return [
          ...newItems,
          {
            ...newSubItem,
            leftAction: undefined,
          },
        ];
      }

      return newItems;
    }, []);
  };

  newTemplates.items = newTemplates.items?.reduce((newItems: TReqoreDropdownItem[], item) => {
    if (item.divider) {
      return [...newItems, item];
    }
    const filtered = filterItems(item.items);
    // a Qog state's data, taken whole where the field takes a record though nothing it holds fits (see above)
    const subItems =
      !size(filtered) && takesRecords && stateOfGroup(item.items) ?
        (item.items ?? []).map((member) => ({ ...member, disabled: true }))
      : filtered;

    return [
      ...newItems,
      {
        ...item,
        items: subItems,
      },
    ];
  }, []);

  return newTemplates;
};

// --- buildTemplates — ported from qorus-ide `helpers/functions.tsx` (line ~870). Converts the server's
// `system/getContextData` payload into ReQore dropdown templates; a host says which of its steps are valid
// (`isStepValid`), and the values are grouped by the server's group codes where it sends them.

/**
 * The order of the groups a list of templates is drawn in, by the server's group code, and the groups that are not
 * in the list by default (drawn last, each closed), as the server's registry has them. A host that mirrors the
 * server's registry gives its own (`setReqraftTemplateGroups`); these are the server's lists of 19 Nov 2026.
 */
export interface IReqraftTemplateGroups {
  order: string[];
  notListedByDefault: string[];
}

export const DEFAULT_REQRAFT_TEMPLATE_GROUPS: IReqraftTemplateGroups = {
  order: ['trigger', 'step', 'time', 'flow', 'kept_data', 'variables', 'settings', 'test'],
  notListedByDefault: ['test'],
};

let templateGroups: IReqraftTemplateGroups = DEFAULT_REQRAFT_TEMPLATE_GROUPS;

/**
 * Gives the order of the groups a list of templates is drawn in, and the groups not listed by default, for the
 * page: each list given replaces Reqraft's whole list; one left out stays as it was by default. A host that mirrors
 * the server's registry of group codes passes it here, so a group the server adds is placed as the server says.
 */
export const setReqraftTemplateGroups = (groups: Partial<IReqraftTemplateGroups> = {}): void => {
  templateGroups = { ...DEFAULT_REQRAFT_TEMPLATE_GROUPS, ...groups };
};

/** The order and the hidden groups now (`setReqraftTemplateGroups`). */
export const reqraftTemplateGroups = (): IReqraftTemplateGroups => templateGroups;

/**
 * The spelling a reference to a step's data has under the step's own id, where the catalogue spells it with the
 * step's key: a Qog built from a template keys its steps by number ('1', '2') over their own ids ('dc_ai_reply'),
 * and its saved references use the id. A whole-step reference (`$data:{key}`) and a field of it (`$data:{key.…}`)
 * have one; anything else, or a step whose id is its key, has none.
 */
export const getTemplateStateAlias = (
  value: string | undefined,
  stateKey: string,
  stateId: string
): string | undefined => {
  if (!value || stateKey === stateId) {
    return undefined;
  }
  if (value === `$data:{${stateKey}}`) {
    return `$data:{${stateId}}`;
  }
  const prefix = `$data:{${stateKey}.`;
  return value.startsWith(prefix) ? `$data:{${stateId}.${value.slice(prefix.length)}` : undefined;
};

/** What a host tells `buildTemplates` about its own data. */
export interface IBuildTemplatesOptions {
  /**
   * Whether the step a group of data is from (the payload's key) is valid: an invalid one is drawn disabled, in
   * danger, as its data cannot be read until it is fixed. Unset, every step is valid.
   */
  isStepValid?: (dataId: string) => boolean;
  /**
   * The step's own id where it differs from its key in the payload (the payload's key): each value under the step,
   * its fields included, then carries its reference under that id too (`metadata.aliasValues`,
   * `getTemplateStateAlias`), so a saved reference that uses the id is found and named.
   */
  stateIdOf?: (dataId: string) => string | undefined;
}

interface ITemplateItemPayload {
  /** Its key, as Qorus names it (`customer.address.city` for a record's field). */
  name?: string;
  display_name?: string;
  /** What it is, in a line, and in full (markdown): what a list of templates says of it. */
  short_desc?: string;
  desc?: string;
  value?: string;
  example_value?: unknown;
  type?: string;
  /**
   * The base data type of its values, which Qorus gives with every template (`string` for an email address): what
   * a template of a type the catalogue does not list fits as (`filterTemplatesByType`).
   */
  base_type?: string;
  items?: ITemplateItemPayload[];
  data_role?: string;
  /** The values it is one of, written as a field's are; its hover lists them (`templateTooltip`). */
  allowed_values?: unknown[];
  /**
   * The group the server puts it in (`trigger`, `step`, `time`, `flow`, `kept_data`, `variables`, `settings`,
   * `test`), on a top-level value; a record's field follows its record.
   */
  group?: string;
}

export interface ITemplatesPayload {
  [dataId: string]: {
    display_name?: string;
    items?: ITemplateItemPayload[];
    app?: string;
    action?: string;
    short_desc?: string;
    internal?: boolean;
    builtin?: boolean;
    is_event_trigger?: boolean;
    data_role?: string;
    logo?: string;
  };
}

export { DEFAULT_TEMPLATE_LIST_LABELS } from './templateListLabels';
export type { IReqraftTemplateListLabels } from './templateListLabels';

/**
 * `labels`: the words the list is read with (its example values, its actions' tooltips, the example-value window);
 * a host that translates its interface passes its own, and each one it leaves out stays English.
 */
export const buildTemplates = (
  templates?: ITemplatesPayload,
  labels?: Partial<IReqraftTemplateListLabels>,
  options: IBuildTemplatesOptions = {}
): IReqoreFormTemplates | undefined => {
  if (!templates || !Object.keys(templates).length) {
    return undefined;
  }

  const words: IReqraftTemplateListLabels = { ...reqraftLabels().templateList, ...labels };

  const mapTemplates = (
    items: ITemplateItemPayload[] = [],
    app?: string,
    action?: string,
    logo?: string,
    display_name?: string,
    builtIn?: boolean,
    isEventTrigger?: boolean,
    dataRole?: string,
    // by the label a reader sees (`byLabel`); a group the server orders keeps the server's order
    sorted = true,
    // the step's key and its own id, where they differ (`stateIdOf`)
    stateIdentity?: [string, string]
  ): TReqoreDropdownItems => {
    const mapped = items.map(
      ({
        display_name: itemDisplayName,
        value,
        example_value,
        type,
        base_type,
        items: childItems,
        data_role: itemDataRole,
        allowed_values,
        short_desc: itemShortDesc,
        desc: itemDesc,
      }): TReqoreDropdownItem => {
        /* The example as a person writes it: text as it is, anything else as data. Text went through JSON too, so
           a list read `For example: "Prague"`, in quotes nobody types. */
        const serializedExample =
          example_value === undefined ? undefined
          : typeof example_value === 'string' ? example_value
          : JSON.stringify(example_value);
        // what it is, as Qorus says it in full, else in a line; its stand-in for none is none
        const itemDescription = givenDescription(itemDesc) ?? givenDescription(itemShortDesc);
        const exampleIsLong =
          serializedExample !== undefined &&
          serializedExample.length > TEMPLATE_EXAMPLE_PREVIEW_LENGTH;

        const shownExample =
          serializedExample === undefined ? undefined
          : exampleIsLong ? `${serializedExample.slice(0, TEMPLATE_EXAMPLE_PREVIEW_LENGTH)}…`
          : serializedExample;

        const item: TReqoreDropdownItem = {
          label: itemDisplayName,
          description: shownExample !== undefined ? words.exampleValue(shownExample) : undefined,
          // Ellipsize ONLY where the "?" full-value affordance exists — for a
          // short value an ellipsis would hide information with no way to
          // reveal it. The single line cuts at the rendered width, so the
          // preview adapts to any popover/panel width without breakpoints.
          descriptionEffect: exampleIsLong ? { noWrap: true } : undefined,
          /* No badge: the type is the template's, a typed member (`metadata.type`) a field matches it by, and a list
             says it in words, not as a badge reading "int" (`sayTemplateTypesInWords`). */
          metadata: {
            image: logo,
            displayName: display_name,
            builtIn,
            isEventTrigger,
            app,
            action,
            dataRole: itemDataRole || dataRole,
            ...(() => {
              const alias =
                stateIdentity && getTemplateStateAlias(value, stateIdentity[0], stateIdentity[1]);
              return alias ? { aliasValues: [alias] } : {};
            })(),
            /* the example for a list that draws a description as markdown (the template picker), in a code span, as
               written: drawn as markdown, the plain words read `__other__` as bold; a list that draws the plain
               description shows it as it is */
            ...(shownExample !== undefined ?
              { exampleMarkdown: words.exampleValue(codeSpan(shownExample)) }
            : {}),
            // what it is, as Qorus says it: a list says it of the template, its example aside
            ...(itemDescription ? { description: itemDescription } : {}),
            // the template's type, a typed member: the badge is a list's to name (`templateType`)
            ...(type ? { type } : {}),
            ...(base_type ? { baseType: base_type } : {}),
          },
          value,
          flat: false,
          transparent: false,
          minimal: true,
          ...(Array.isArray(allowed_values) && allowed_values.length ? { allowed_values } : {}),
        } as TReqoreDropdownItem;

        if (exampleIsLong) {
          // Menu-item actions stop propagation, so the click never selects or
          // expands the item. The modal rides reqore's global modal queue
          // (rendered by the provider portal), so no host component is needed
          // — the modals wrapper injects `isOpen`/`onClose` itself.
          item.rightAction = {
            icon: 'QuestionLine',
            compact: true,
            tooltip: words.showFullExampleValue,
            onClick: () => {
              modalStore.getState().addModal(
                createElement(ReqraftTemplateExampleValueModal, {
                  label: itemDisplayName || words.exampleValueTitle,
                  value: serializedExample,
                  copyLabel: words.copy,
                  copyNotificationContent: words.copied,
                  copyFailedNotificationContent: words.copyFailed,
                })
              );
            },
          };
        }

        if (childItems?.length) {
          item.items = mapTemplates(
            childItems,
            app,
            action,
            logo,
            display_name,
            builtIn,
            isEventTrigger,
            dataRole,
            true,
            stateIdentity
          );
          item.stackWithActions = false;
          item.leftAction = {
            icon: 'AddCircleLine',
            compact: true,
            tooltip: words.selectItem,
            onClick: (_event, _itemId, _closePopover, metadata) => {
              (metadata as { selectItem?: () => void })?.selectItem?.();
            },
          };
        }

        return item;
      }
    );
    return sorted ? mapped.sort(byLabel) : mapped;
  };

  type TEntry = ITemplatesPayload[string];
  /* An entry's name: a state's is its author's, kept as written; the server's own context ("Context Data") is the
     server's, said in sentence case as the list's other words are. */
  const entryName = (entry: TEntry, dataId: string): string | undefined =>
    dataId === '_context' ? toSentenceCase(entry.display_name) : entry.display_name;
  /** An entry's own look: its logo and app, its role, and whether its step can be read. */
  const entryLook = (entry: TEntry, dataId: string): Partial<TReqoreDropdownItem> => {
    const valid = entry.internal || !options.isStepValid || options.isStepValid(dataId);
    return {
      flat: false,
      transparent: false,
      minimal: true,
      leftIconProps: { image: entry.logo },
      badge: entry.app,
      ...(valid ? {} : { disabled: true, intent: 'danger' }),
      metadata: {
        // the app's logo where the picker draws a group's (`metadata.image`): without it every group was a folder
        ...(entry.logo ? { image: entry.logo } : {}),
        dataRole: entry.data_role,
        // the server's own context: a host that already holds it is not given it again
        ...(dataId === '_context' ? { serverContext: true } : {}),
      },
    } as Partial<TReqoreDropdownItem>;
  };
  const entryItems = (
    entry: TEntry,
    dataId: string,
    items: ITemplateItemPayload[] | undefined,
    sorted: boolean
  ) => {
    const stateId = options.stateIdOf?.(dataId);
    return mapTemplates(
      items,
      entry.app,
      entry.action,
      entry.logo,
      entryName(entry, dataId),
      entry.builtin,
      entry.is_event_trigger,
      entry.data_role,
      sorted,
      stateId && stateId !== dataId ? [dataId, stateId] : undefined
    );
  };

  const grouped = Object.values(templates).some(({ items }) => items?.some(({ group }) => group));
  if (!grouped) {
    // an older server sends no group codes: each block of data is a group of its own, as before
    return {
      items: Object.entries(templates)
        .map(
          ([dataId, entry]): TReqoreDropdownItem => ({
            label: entryName(entry, dataId),
            description: givenDescription(descriptionBeyondItsName(entry.short_desc, entryName(entry, dataId))),
            ...entryLook(entry, dataId),
            items: entryItems(entry, dataId, entry.items, true),
          })
        )
        .sort(byLabel),
    } as IReqoreFormTemplates;
  }

  /* The values in the groups the server puts them in, each group in the server's order of its values, the groups in
     the order the host gives (`setReqraftTemplateGroups`). "Earlier steps" holds a list per step, in the payload's
     order; the groups not listed by default come last. */
  const buckets = new Map<string, { look: Partial<TReqoreDropdownItem>; items: TReqoreDropdownItems }>();
  const steps: TReqoreDropdownItem[] = [];
  for (const [dataId, entry] of Object.entries(templates)) {
    const byCode = new Map<string, ITemplateItemPayload[]>();
    for (const item of entry.items ?? []) {
      const code = item.group ?? '';
      byCode.set(code, [...(byCode.get(code) ?? []), item]);
    }
    byCode.forEach((items, code) => {
      if (code === 'step') {
        steps.push({
          label: entryName(entry, dataId),
          description: givenDescription(descriptionBeyondItsName(entry.short_desc, entryName(entry, dataId))),
          ...entryLook(entry, dataId),
          items: entryItems(entry, dataId, items, false),
        } as TReqoreDropdownItem);
        return;
      }
      const bucket = buckets.get(code) ?? { look: entryLook(entry, dataId), items: [] };
      bucket.items.push(...entryItems(entry, dataId, items, false));
      buckets.set(code, bucket);
    });
  }

  const { order, notListedByDefault } = templateGroups;
  const hidden = new Set(notListedByDefault);
  const seenCodes = [...(steps.length ? ['step'] : []), ...Array.from(buckets.keys())].filter(Boolean);
  // a code the host does not order goes where Reqraft's own order puts it, else where the payload has it
  const unordered = uniq([...DEFAULT_REQRAFT_TEMPLATE_GROUPS.order, ...seenCodes]).filter(
    (code) => seenCodes.includes(code) && !order.includes(code) && !hidden.has(code)
  );
  const codes = [
    ...order.filter((code) => !hidden.has(code)),
    ...unordered,
    ...order.filter((code) => hidden.has(code)),
    ...notListedByDefault.filter((code) => !order.includes(code)),
  ];
  const groupOf = (code: string): TReqoreDropdownItems => {
    const heading = words.valueGroups?.[code];
    const items =
      code === 'step' ? (steps as TReqoreDropdownItems) : (buckets.get(code)?.items ?? []);
    if (!items.length) return [];
    // a group with no words draws no heading: its values are listed as they are
    if (!heading) return items;
    return [
      {
        label: heading.label,
        description: heading.description,
        flat: false,
        transparent: false,
        minimal: true,
        ...(code === 'step' ? {} : buckets.get(code)?.look),
        items,
      } as TReqoreDropdownItem,
    ];
  };

  return {
    // values with no group code at all, then the groups
    items: [...(buckets.get('')?.items ?? []), ...codes.flatMap(groupOf)],
  } as IReqoreFormTemplates;
};
