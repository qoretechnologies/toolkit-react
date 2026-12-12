import { reqraftLabels } from '../../../helpers/reqraftLabels';
import { markdownToProse } from '../../../helpers/markdownText';
import {
  IQorusFormField,
  IQorusFormSchema,
  TQorusFormFieldSchema,
  TQorusType,
} from '@qoretechnologies/ts-toolkit';
import { isValueTemplate } from '../../../helpers/templates';
import { describeColorValue } from '../../colorValue/colorValue';
import { isRendererOnlyUiType } from './rendererTypes';
import { isEmptyUiEnvelope, isUiEncodedValue } from './_structuredData/structuredData';
import { renderExpressionToText } from '../expressions/renderExpressionToText';
import { IExpressionValue } from '../expressions/types';
import yaml from 'js-yaml';
import type { TFormValueLabel } from './valueLabel';
import { formatTimeoutValue, richtextToString } from '../../../helpers/common';
import { firstDeclaredType } from '../../../helpers/optionUiTypes';
import { findAllowedValueOption } from '../../../helpers/allowedValues';
import { isOptionValueEmpty } from '../../../helpers/validations';
import type { IProviderType } from '../../../helpers/providerValue';

// The server's typed-value serialization wraps each value in an envelope —
// `{ type, value }` plus optional descriptive keys. Only this exact shape is
// unwrapped; any foreign key means it's a real user hash, not an envelope.
// One envelope definition for the whole engine: the structured tree and the
// hash summaries must agree on what unwraps (`isUiEncodedValue` carries the
// full server allow-list, incl. keys like `sensitive`/`required`).
const isTypedEnvelope = (raw: unknown): raw is IQorusFormField => isUiEncodedValue(raw);

/** Reduce ONE list item to a short, human label — never an object. Unwraps a
 * typed `{type, value}` envelope, prefers a `name`/`display_name`, and returns
 * undefined for a bare object (no name) so the caller falls back to a count
 * instead of printing "[object Object]". */
const summarizeListItem = (item: unknown): string | number | undefined => {
  if (item === null || item === undefined) return undefined;
  if (typeof item !== 'object') return item as string | number;
  const obj = item as Record<string, unknown>;
  // A named object (or allowed-value) → its label.
  if (typeof obj.name === 'string' || typeof obj.name === 'number') return obj.name;
  if (typeof obj.display_name === 'string') return obj.display_name;
  // A typed envelope ({type, value}) or a {value} wrapper → look inside once.
  if ('value' in obj) {
    const inner = obj.value;
    if (inner === null || inner === undefined) return undefined;
    if (typeof inner !== 'object') return inner as string | number;
    const innerName = (inner as Record<string, unknown>).name;
    return typeof innerName === 'string' || typeof innerName === 'number' ? innerName : undefined;
  }
  return undefined;
};

/**
 * Label ONE list item from the sub-schema that describes it.
 *
 * `summarizeListItem` can only read an item that names ITSELF — one carrying a
 * `name` or `display_name` key. A hash whose fields are all domain fields names
 * itself nowhere: an auth profile's scheme has `type`, `cookie_name`,
 * `redirect_url`, and the row fell back to "2 items" — true, and silent about
 * which two.
 *
 * The `arg_schema` is the same description the sub-form was built from, so the
 * row can read an item the way the form asked for it: the FIRST declared field
 * the item actually has, resolved through that field's allowed values. The
 * scheme list then reads "Default RBAC, Cookie" — the words the author picked —
 * instead of a count.
 *
 * Schema order, not value order: the first declared field is the one the form
 * puts at the top of the item, which is the one that identifies it to its author.
 * Value order is insertion order and would vary between two equal items.
 */
const summarizeHashItemFromSchema = (
  item: unknown,
  argSchema: Record<string, TQorusFormFieldSchema> | undefined
): string | number | undefined => {
  if (!argSchema) {
    return undefined;
  }
  const record = isTypedEnvelope(item) ? item.value : item;
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return undefined;
  }
  const fields = record as Record<string, unknown>;
  const key = Object.keys(argSchema).find((name) => {
    const raw = fields[name];
    const value = isTypedEnvelope(raw) ? raw.value : raw;
    return value !== undefined && value !== null && value !== '';
  });
  if (!key) {
    return undefined;
  }
  const raw = fields[key];
  const value = isTypedEnvelope(raw) ? raw.value : raw;
  const label = getAllowedValueLabel(value, argSchema[key]);
  if (label) {
    return label;
  }
  // No allowed values (a free-text field): the stored value IS what was typed,
  // so it reads correctly as-is. An object at this position has no short form,
  // and a count beats printing its shape.
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
};

/** Summarise a list value: join item labels, or fall back to an "N items" count
 * (e.g. a list of anonymous hashes). Never prints raw objects. */
/**
 * Join a list into one line, labelling each item from the field's allowed values
 * where it has them.
 *
 * A multi-select stores what the server stores -- a parse option is
 * `PO_REQUIRE_TYPES`, a permission is a code -- and the picker is what turns
 * that into something readable. The row has the same allowed values the picker
 * does, so it can read the same way instead of printing the wire form back.
 */
const formatList = (
  items: unknown[],
  schema?: TQorusFormFieldSchema,
  labels?: (string | undefined)[]
): string => {
  const argSchema = (schema as { arg_schema?: Record<string, TQorusFormFieldSchema> } | undefined)
    ?.arg_schema;
  const parts = items
    .map(
      (item, index) =>
        labels?.[index] ??
        getAllowedValueLabel(item, schema) ??
        summarizeListItem(item) ??
        summarizeHashItemFromSchema(item, argSchema)
    )
    .filter((part) => part !== '' && part !== undefined && part !== null);

  return parts.length || labels ? parts.join(', ') : reqraftLabels().formEngine.itemCount(items.length);
};

/** "datasource · omquser · /bb_local": the provider's kind, its name and its
 *  path, as the picker shows them. A read row must say WHICH provider a value
 *  is, and "11 fields" said only how many keys describe it. Undefined when the
 *  value is not shaped like a provider, so the caller falls through. */
export const formatDataProviderValue = (value: unknown): string | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const { type, name, path } = value as { type?: unknown; name?: unknown; path?: unknown };
  const parts = [type, name, path].filter(
    (part): part is string => typeof part === 'string' && part.trim() !== ''
  );
  return parts.length ? parts.join(' · ') : undefined;
};

/**
 * The parts of a stored data-provider value that say which provider it is and
 * how it was set up, in the order the picker says them.
 *
 * An allow-list, not a deny-list of the cache: everything else the picker
 * stores beside them is what the server said about the provider when it was
 * picked (`supports_*`, `transaction_management`,
 * `record_requires_search_options`, `up`, …) or the picker's own bookkeeping
 * (`optionsChanged`, `descriptions`). None of that is the value, and a key the
 * picker starts caching tomorrow must not show up in the preview as if it were.
 */
const DATA_PROVIDER_IDENTITY_KEYS: ReadonlyArray<keyof IProviderType> = [
  'type',
  'name',
  'path',
  'subtype',
  'options',
  'search_options',
];

/** What a data-provider row previews under its summary (`getDataProviderPreview`). */
export interface IDataProviderPreview {
  /** The provider's identity and set-up (`DATA_PROVIDER_IDENTITY_KEYS`), empty parts left out. */
  identity: Partial<IProviderType>;
  /** The provider's description as the server wrote it, in markdown; drawing it is the renderer's job. */
  description?: string;
}

const nonBlankString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/**
 * A stored data-provider value as its read-first preview shows it: what the
 * provider is, and the provider's own description.
 *
 * The picker stores one description per step of the provider's path
 * (`descriptions[0]` is the name's, each later entry the next path step's); the
 * provider's own is the last one, which is the one the picker itself shows for
 * the selection. A value without them falls back to its `desc`.
 *
 * Undefined when the value is not a provider object or has nothing to show, so
 * the row draws no inset.
 */
export const getDataProviderPreview = (value: unknown): IDataProviderPreview | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const provider = value as Partial<Record<keyof IProviderType, unknown>>;
  const identity: Partial<Record<keyof IProviderType, unknown>> = {};
  for (const key of DATA_PROVIDER_IDENTITY_KEYS) {
    const part = provider[key];
    const isEmptyObject =
      !!part && typeof part === 'object' && !Array.isArray(part) && !Object.keys(part).length;
    if (!isOptionValueEmpty(part) && !isEmptyObject) {
      identity[key] = part;
    }
  }
  const descriptions = Array.isArray(provider.descriptions) ? provider.descriptions : [];
  const description =
    [...descriptions].reverse().find(nonBlankString) ??
    (nonBlankString(provider.desc) ? provider.desc : undefined);
  if (!Object.keys(identity).length && description === undefined) {
    return undefined;
  }
  return {
    identity: identity as Partial<IProviderType>,
    ...(description !== undefined ? { description } : {}),
  };
};

/** Summarise a hash/object by its field count ("2 fields"), or "Set" when empty. */
const fieldCountLabel = (obj: object): string => {
  const keys = Object.keys(obj);
  return keys.length ?
      reqraftLabels().formEngine.fieldCount(keys.length)
    : reqraftLabels().formEngine.set;
};

/** The object/list editor stores complex values as a serialized YAML string
 * (`%YAML 1.2 --- […]`) — parse it back for the summary; undefined when the
 * string isn't a serialized structure. */
const parseSerialized = (value: string, type?: string): unknown => {
  const looksLikeYamlDoc = /^\s*(%YAML|---)\s/.test(value);
  if (type !== 'list' && type !== 'hash' && !looksLikeYamlDoc) {
    return undefined;
  }
  try {
    return yaml.load(value);
  } catch {
    return undefined;
  }
};

/**
 * Pure helpers for FormEngine compact (read-first) mode: format an option's
 * stored value into a short summary and resolve its group. Unit-testable.
 */

/** A value is "empty" (nothing set) when it is nullish, an empty string, or an empty array: one rule, which
 *  validation reads too (`helpers/validations.ts`). */
export { isOptionValueEmpty };

/**
 * Why a form cannot be saved, in words a person can act on: the first field that blocks it, by the name the form
 * shows it under, what is wrong with it, and how many more there are. `undefined` when nothing blocks it.
 *
 * Shown beside a Save that refuses, as text: a disabled button fires no hover, so a reason carried only in its
 * tooltip reached nobody - and a phone has no hover at all.
 */
export const describeBlockedSave = (
  invalidFields: ReadonlyArray<{
    fieldName: string;
    validation: { reason?: string; reasons?: string[] };
  }>,
  schema?: Record<string, { display_name?: string } | undefined>
): string | undefined => {
  const [first] = invalidFields;
  if (!first) {
    return undefined;
  }
  const name = schema?.[first.fieldName]?.display_name || first.fieldName;
  const why = first.validation.reason || first.validation.reasons?.[0];
  const more = invalidFields.length - 1;
  return reqraftLabels().formEngine.beforeSaving(name, why, more);
};

/**
 * A schema-declared hash whose every entry is a materialised-but-unset field.
 *
 * `preselected` on a sub-field means "show this in the form so the author sees
 * it exists" — a FORM instruction. Opening the sub-form materialises each one,
 * `fixOptions` writes `{type: 'int'}` with no value, and the draft autosaves
 * that, so the stored hash permanently carries keys that stand for nothing.
 *
 * The row then read those keys as content: `Runtime Defaults` listed three
 * sub-fields with no values, counted toward "7/12 set", and showed a green
 * set-dot — while the sub-form it summarises correctly said 0/3 set. Nothing
 * was ever entered.
 *
 * Requires the sub-schema, and requires each key to be declared by it: without
 * that, `{type: 'x'}` could be somebody's data rather than an empty envelope.
 */
export const isUnsetSchemaHash = (value: unknown, schema?: TQorusFormFieldSchema): boolean => {
  const argSchema = (schema as { arg_schema?: Record<string, unknown> } | undefined)?.arg_schema;
  if (!argSchema || typeof argSchema !== 'object') {
    return false;
  }
  const inner =
    value && typeof value === 'object' && !Array.isArray(value) && 'value' in (value as object) ?
      (value as { value: unknown }).value
    : value;
  if (!inner || typeof inner !== 'object' || Array.isArray(inner)) {
    return false;
  }
  const keys = Object.keys(inner as object);
  return (
    keys.length > 0 &&
    keys.every(
      (key) =>
        !!(argSchema as Record<string, unknown>)[key] &&
        isEmptyUiEnvelope((inner as Record<string, unknown>)[key])
    )
  );
};

export const isFixedCompactAllowedValueOption = (
  schema: TQorusFormFieldSchema | undefined
): boolean => {
  if (!schema) {
    return false;
  }

  const selectableSchema = schema as TQorusFormFieldSchema & { items?: unknown[] };
  const options =
    selectableSchema.allowed_values?.length ?
      selectableSchema.allowed_values
    : selectableSchema.items;

  return !!(
    options?.length &&
    !schema.allowed_values_creatable &&
    !schema.multiselect &&
    !schema.arg_schema
  );
};

export const shouldAutoCollapseCompactAllowedValueOption = (
  schema: TQorusFormFieldSchema | undefined,
  value: unknown
): boolean => !isOptionValueEmpty(value) && isFixedCompactAllowedValueOption(schema);

/** Boolean fields have three meaningful states: unset, Yes, and No. Once the
 * user chooses either boolean value in compact mode, the choice is complete
 * and the inline editor can close without a separate confirmation. */
export const isCompactBooleanOption = (schema: TQorusFormFieldSchema | undefined): boolean => {
  const type = firstDeclaredType(schema?.ui_type || schema?.type)?.toLowerCase();
  return type === 'bool' || type === 'boolean';
};

/**
 * Whether a change completes a compact row, so its editor can close.
 *
 * Only a VALUE does: Yes or No, or one of a fixed list. An expression is
 * built one step at a time - an operation, then each of its arguments - and
 * every step is a change; closing the editor on the first one left a bool
 * field's condition at `null > null`, with no way to fill in its arguments
 * short of opening the row again for each of them.
 *
 * And only an ANSWER does: a yes / no is true or false, a fixed choice is one
 * of the choices. A yes / no is written in an input, so a change can be text
 * still being typed - "ye" on the way to "yes" - and the row closing on it took
 * the input away mid-word; a value that is none of the fixed choices is not an
 * answer either.
 *
 * @param isExpression the row now holds an expression (`is_expression`)
 */
export const shouldAutoCollapseCompactOption = (
  schema: TQorusFormFieldSchema | undefined,
  value: unknown,
  isExpression?: boolean
): boolean =>
  !isExpression &&
  !isOptionValueEmpty(value) &&
  (isCompactBooleanOption(schema) ?
    typeof value === 'boolean'
  : isFixedCompactAllowedValueOption(schema) && !!findAllowedValueOption(value, schema));

/**
 * Prefer the matching allowed_values entry's display_name (fallback `name`)
 * over the raw stored value. The predicate lives in `helpers/allowedValues`,
 * where the validator uses it too, so a value the row can name is exactly a
 * value the form accepts.
 */
export { findAllowedValueOption };

const getAllowedValueLabel = (
  value: unknown,
  schema?: TQorusFormFieldSchema
): string | undefined => {
  const match = findAllowedOption(value, schema);
  return match ? match.display_name || match.title || match.name || undefined : undefined;
};

/** Local alias for the module's own callers. */
const findAllowedOption = findAllowedValueOption;

/** True when the field's selectable options carry images (logos). Such a choice
 * renders too tall/rich for an inline row, so compact opens it in the card. */
export const optionHasImages = (schema?: TQorusFormFieldSchema): boolean => {
  const s = schema as { allowed_values?: any[]; items?: any[] } | undefined;
  const options = s?.allowed_values?.length ? s.allowed_values : s?.items;
  return !!options?.some((option) => !!option?.image);
};

/** The selected option's image (logo), when it carries one — for the value cell. */
export const getAllowedValueImage = (
  value: unknown,
  schema?: TQorusFormFieldSchema
): string | undefined => {
  const match = findAllowedOption(value, schema);
  return (match?.image as string) || undefined;
};

/**
 * The selected option's ICON, when it carries one and no logo — for the value
 * cell.
 *
 * The same idea as {@link getAllowedValueImage} and read for the same reason:
 * an option's mark belongs beside the value it names. Only images were rendered,
 * so a picker whose entries are distinguished by ICON — an interface-kind list
 * where every entry is a bare word, `Service`, `Job`, `Qog` — showed each mark
 * while choosing and then dropped it the moment the row went read-only, which is
 * the surface a reader spends the most time on.
 *
 * The image wins where an option has both: a logo is the more specific mark, and
 * an icon standing behind it is a fallback rather than a second thing to draw.
 */
export const getAllowedValueIcon = (
  value: unknown,
  schema?: TQorusFormFieldSchema
): string | undefined => {
  const match = findAllowedOption(value, schema);
  if (!match || match.image) {
    return undefined;
  }
  return (match.icon as string) || undefined;
};

// A color is read by the one reader every read-only view of a color uses (ReqraftColorValue's), so a
// row's summary and the swatch it draws agree; re-exported for the readers that import it from here.
export { colorToCss, formatColorValue } from '../../colorValue/colorValue';

/** Filename for a `file` value: accepts `{ name, content, size }`, the
 * build-tab `{ name: { value } }` shape, or a raw path; undefined when no
 * filename resolves. */
export const formatFileValue = (value: unknown): string | undefined => {
  if (typeof value === 'string') {
    const name = value.trim().split(/[\\/]/).pop();
    return name || undefined;
  }
  if (value && typeof value === 'object') {
    const name = (value as { name?: unknown }).name;
    if (typeof name === 'string' && name.trim()) {
      return name.trim();
    }
    const nested = (name as { value?: unknown } | undefined)?.value;
    if (typeof nested === 'string' && nested.trim()) {
      return nested.trim();
    }
  }
  return undefined;
};

/** The byte size of a `file` value, when present (for the muted size suffix). */
export const getFileSize = (value: unknown): number | undefined => {
  const size = (value as { size?: unknown } | undefined)?.size;
  return typeof size === 'number' && Number.isFinite(size) && size >= 0 ? size : undefined;
};

/**
 * Effective UI type for DISPLAY — which preview/summary a value renders as.
 *
 * A renderer-only `ui_type` wins outright: the field's stored `type` holds the
 * STORAGE type for those (a `code-editor` stores a string), so consulting the
 * stored type here would render the bespoke editor's value as a plain string and
 * silently drop its preview. Every other case keeps the stored type first, so an
 * `any`/`auto` field still displays as whatever concrete type the user picked.
 */
export const getValueType = (
  option?: IQorusFormField,
  schema?: TQorusFormFieldSchema
): string | undefined => {
  const uiType = (schema as { ui_type?: string } | undefined)?.ui_type;

  if (isRendererOnlyUiType(uiType as TQorusType)) {
    return uiType;
  }

  const type = (option?.type || uiType || (schema as { type?: string } | undefined)?.type) as
    string | undefined;
  /* An optional type (`*bool`, `*int`) is its plain type that may also hold nothing, as validation reads it: its
     value reads as the plain type's does (Yes or No, a number formatted), not as text. */
  return type?.startsWith('*') ? type.slice(1) || undefined : type;
};

/** Human-readable byte count (e.g. `1.2 KB`). */
export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size >= 10 || Number.isInteger(size) ? Math.round(size) : size.toFixed(1)} ${units[unit]}`;
};

/**
 * Short read-first summary of a value; '' when unset (the caller renders the
 * placeholder). Bools → Yes/No, allowed_values → display label, color →
 * hex/rgba, file → filename, richtext → plain text, timeout → scaled duration
 * ("45 seconds"), list → joined names, hash → "N fields" (generic "Set"
 * fallback).
 */
/** Read-first summary of a `schema-definition` value: the schema name plus a
 * table count (e.g. `orders · 2 tables`). */
const formatSchemaDefinition = (value: unknown): string => {
  if (!value || typeof value !== 'object') return reqraftLabels().formEngine.schema;
  const def = value as { schema?: { name?: string }; tables?: object };
  const name = def.schema?.name;
  const count = def.tables ? Object.keys(def.tables).length : 0;
  const tables = count ? ` · ${reqraftLabels().formEngine.tableCount(count)}` : '';
  return name ? `${name}${tables}` : reqraftLabels().formEngine.schema;
};

/**
/**
 * How much prose a one-line summary may carry.
 *
 * The row's value cell is a single CSS-clipped line (`text-overflow: ellipsis`),
 * so the CELL needs no cap — the browser does that. The `title` hover does: it
 * is handed this same string whole, and a description is a document. Without a
 * bound, hovering a 4,000-word description produces a 4,000-word native
 * tooltip, which no browser renders usefully and no reader can scroll.
 *
 * 240 comfortably overfills the widest realistic cell (~80-120 characters), so
 * nothing visible is lost, and leaves the hover as what it is useful as — the
 * next sentence or two. The whole document is never far away: it renders in the
 * row's inset below.
 */
export const SUMMARY_MAX_LENGTH = 240;

/** Clip to {@link SUMMARY_MAX_LENGTH}, on a word boundary where there is one
 *  close enough to the end, so a hover never stops mid-identifier. */
const capSummary = (text: string): string => {
  if (text.length <= SUMMARY_MAX_LENGTH) {
    return text;
  }

  const cut = text.slice(0, SUMMARY_MAX_LENGTH);
  const lastSpace = cut.lastIndexOf(' ');
  const body = lastSpace > SUMMARY_MAX_LENGTH * 0.6 ? cut.slice(0, lastSpace) : cut;

  return `${body.trimEnd()}…`;
};

/**
 * Markdown without its fenced code blocks. A fence opens on a line of its own (up to three spaces in) and closes
 * on the next such line, or runs to the end when nothing closes it, as markdown reads it. Three backticks inside
 * a line open no block: they are a code span, and what it holds is summarised as written - taking


 * every ``` to ``` out dropped the span's text.
 */
const withoutFencedBlocks = (value: string): string => {
  const kept: string[] = [];
  let fenced = false;
  for (const line of value.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s{0,3}```/.test(line)) {
      fenced = !fenced;
      // the block parts what was before it from what comes after
      kept.push('');
      continue;
    }
    if (!fenced) {
      kept.push(line);
    }
  }
  return kept.join('\n');
};

/**
 * Summarise a markdown value as the prose it renders to.
 *
 * A read-first row has one line to work with, and for markdown that line was
 * the SOURCE: a description opening with a heading read as `## Partner portal`,
 * which is punctuation where the reader wanted the sentence. The markers are
 * stripped rather than the value truncated, because what the row is standing in
 * for is the rendered document, not the file behind it.
 *
 * Deliberately not a markdown parser: this feeds a one-line summary and the
 * row's hover title, and the real document renders in the inset below the row.
 *
 * The inline rules below are CommonMark-shaped on purpose, because the naive
 * versions corrupt exactly the text these descriptions are full of. `(\*|_)(.*?)\1`
 * turns "2 * 3 * 4 items" into "2 3 4 items" and `retry_count_max` into
 * `retrycountmax`: emphasis delimiters have to hug the text they wrap, and an
 * underscore must not be intraword, or an option key loses its underscores.
 */
export const summariseMarkdown = (value: unknown): string =>
  typeof value === 'string' ?
    // a fenced block is never the summary of the thing it sits in
    capSummary(markdownToProse(withoutFencedBlocks(value)))
  : '';

/** The prose a description's markdown renders to, on one line (`helpers/markdownText`). */
export { markdownToProse };

/**
 * The expression AST a field holds, whichever shape it arrived in.
 *
 * An expression arrives in TWO shapes, and only the flat one used to be
 * checked. At runtime the editor writes the flag onto the option
 * (`{ is_expression: true, value: ast }`); a value read back from a saved draft
 * carries the envelope NESTED (`{ value: { is_expression: true, value: ast } }`)
 * with no flag on the option at all. Missing the nested shape sent a reloaded
 * expression to the generic formatter, which printed the AST — the row showed
 * `is_expression true / value / exp + / args 1 2` where the expression should
 * be.
 *
 * Exported because the SUMMARY is not the only place that has to know. The AST
 * is how an expression is stored, not what it is, so nothing may draw it as
 * data: `CompactRow` asks this before deciding a hash-shaped value has earned a
 * structured inset. Answering it in one place is what keeps the row's two
 * halves — the line and the inset under it — talking about the same value.
 */
export const getExpressionAst = (option?: {
  is_expression?: boolean;
  value?: unknown;
}): IExpressionValue | undefined =>
  option?.is_expression ? (option?.value as IExpressionValue | undefined)
  : (
    (option?.value as { is_expression?: boolean; value?: IExpressionValue } | undefined)
      ?.is_expression
  ) ?
    (option?.value as { value?: IExpressionValue }).value
  : undefined;

/**
 * A yes/no field's value, for the note under a form that says it holds its default (`DefaultsNote`): true or false
 * for a field whose type is a yes/no and whose value is one, undefined for anything else (a template or an
 * expression in a yes/no field is summarised as itself).
 */
export const defaultYesNo = (
  option?: IQorusFormField,
  schema?: TQorusFormFieldSchema
): boolean | undefined => {
  const type = getValueType(option, schema);
  return (type === 'bool' || type === 'boolean') && typeof option?.value === 'boolean' ?
      option.value
    : undefined;
};

/** A record may carry sensitive subfields even when the record itself is public. */
export const containsSensitiveField = (field?: TQorusFormFieldSchema): boolean => {
  if (field?.sensitive) return true;
  const children = field?.arg_schema;
  return !!children && typeof children === 'object' && Object.values(children).some(containsSensitiveField);
};

/** A host-named preview replaces the built-in presentation, including its raw-data insets. */
export const hostValuePreview = (
  name: string,
  option: IQorusFormField | undefined,
  schema: TQorusFormFieldSchema | undefined,
  formatValue?: TFormValueLabel
): string | undefined => {
  const value = option?.value;
  if (!formatValue || isOptionValueEmpty(value) || containsSensitiveField(schema)) return undefined;
  const type = getValueType(option, schema);
  const items = typeof value === 'string' && (type === 'list' || type === 'select-array')
    ? parseSerialized(value, type) : value;
  if (Array.isArray(items)) {
    const labels = items.map((item) => formatValue(name, item, schema));
    return labels.some((label) => label !== undefined) ? formatList(items, schema, labels) : undefined;
  }
  return formatValue(name, value, schema);
};

export const formatOptionValue = (
  option?: IQorusFormField,
  schema?: TQorusFormFieldSchema
): string => {
  const value = option?.value;

  if (isOptionValueEmpty(value) || isUnsetSchemaHash(value, schema)) {
    return '';
  }

  // A sensitive option (passwords, tokens) must never print its value in the
  // read-first row — the formatted string also feeds the row's hover title.
  if ((schema as { sensitive?: boolean } | undefined)?.sensitive) {
    return '••••••';
  }

  const expressionAst = getExpressionAst(option);

  if (expressionAst !== undefined) {
    // Offline summary of the {exp,args} AST already in the form value — the
    // same client-side renderer the editor's "Explain" seam falls back to when
    // the LSP is unreachable. The drill-in editor shows the canonical DPQL.
    return renderExpressionToText(expressionAst) || reqraftLabels().formEngine.expression;
  }

  /* A template is the field it names, whatever the field's type, so it is summarised before any type
     summarises a value of its own: a color or a file called it "Set", a yes/no "Yes". */
  if (typeof value === 'string' && isValueTemplate(value)) {
    return value;
  }

  // schema-definition is stored as a hash envelope; summarise it as the schema
  // name + table count rather than a meaningless top-level key count.
  if ((schema as { ui_type?: string } | undefined)?.ui_type === 'schema-definition') {
    return formatSchemaDefinition(value);
  }

  // Same reasoning, different notation: show what the markdown says, not how it
  // is written.
  if ((schema as { ui_type?: string } | undefined)?.ui_type === 'markdown') {
    // `|| reqraftLabels().formEngine.set` is not defensive padding. A description that is ONLY a fenced
    // code block summarises to the empty string — the block is dropped, and
    // there is no prose behind it — and CompactRow reads `formatted === ''` as
    // "no value" and renders a faint em-dash. A field holding a whole code
    // block would show as empty. `'Set'` is this file's established answer for
    // "there is a value here that does not reduce to a line" (colors, files,
    // richtext all use it), and the block itself still renders in the inset.
    return summariseMarkdown(value) || reqraftLabels().formEngine.set;
  }

  const type = getValueType(option, schema);

  // a template has been summarised as itself, above: only a value that is true or false reads Yes or No
  if (type === 'bool' || type === 'boolean') {
    return value ? reqraftLabels().formEngine.yes : reqraftLabels().formEngine.no;
  }

  const allowedLabel = getAllowedValueLabel(value, schema);
  if (allowedLabel) {
    return allowedLabel;
  }

  // a color as it is written; a value that is not one says what it is, as the row's swatch does
  if (type === 'rgbcolor') {
    const color = describeColorValue(value);
    return (
      color.kind === 'color' ? color.text
      : color.kind === 'invalid' ? reqraftLabels().colorValue.invalid(color.shown)
      : reqraftLabels().colorValue.empty
    );
  }

  // Raw milliseconds read poorly at a glance — scale to the largest exact
  // unit, matching what the expanded TimeoutFormField shows.
  if (type === 'timeout' && typeof value === 'number') {
    return formatTimeoutValue(value);
  }

  if (type === 'file') {
    return formatFileValue(value) ?? reqraftLabels().formEngine.set;
  }

  if (type === 'richtext') {
    const text = richtextToString(value as any);
    return text && text.trim() ? text : reqraftLabels().formEngine.set;
  }

  // A markdown value reads as prose, not as source: the row's one line — and
  // the hover title built from it — would otherwise open with `# ` or spend its
  // width on `[label](https://…)`. The rendered document itself is drawn in the
  // row's inset below.
  if (type === 'markdown' && typeof value === 'string') {
    const text = summariseMarkdown(value);
    return text || reqraftLabels().formEngine.set;
  }

  if (Array.isArray(value)) {
    return formatList(value, schema);
  }

  // A serialized list/hash (the object editor stores them as a YAML string):
  // parse it back and summarise rather than showing the raw `%YAML 1.2 --- …`.
  if (typeof value === 'string') {
    const parsed = parseSerialized(value, type);
    if (Array.isArray(parsed)) {
      return formatList(parsed, schema);
    }
    if (parsed && typeof parsed === 'object') {
      return fieldCountLabel(parsed as object);
    }
    if (parsed !== undefined && parsed !== null && typeof parsed !== 'object') {
      return String(parsed);
    }
  }

  // A provider is an object, but the count of its keys is not what the reader
  // asked: name it. (The structured preview under the row shows the keys.)
  if (type === 'data-provider') {
    const provider = formatDataProviderValue(value);
    if (provider) {
      return provider;
    }
  }

  if (typeof value === 'object') {
    return fieldCountLabel(value as object);
  }

  return String(value);
};

/** One sub-field of a hash value, summarised for a read-first sub-row. */
export interface IReadFirstHashEntry {
  /** The raw key in the hash. */
  name: string;
  /** Display label — the sub-field's `display_name` (from `arg_schema`) or the key. */
  label: string;
  /** The sub-field's value formatted via `formatOptionValue` ('' when unset). */
  value: string;
}

/**
 * Expand a hash into sub-fields for the "view more" sub-rows. Handles the three
 * hash shapes: arg_schema descriptors, serialized-YAML string, plain object.
 * [] when not expandable; entry values format via `formatOptionValue`.
 */
export const getHashEntries = (
  option?: IQorusFormField,
  schema?: TQorusFormFieldSchema
): IReadFirstHashEntry[] => {
  const value = option?.value;
  if (isOptionValueEmpty(value)) {
    return [];
  }

  let hashObject: Record<string, unknown> | undefined;
  if (typeof value === 'string') {
    const parsed = parseSerialized(value, 'hash');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      hashObject = parsed as Record<string, unknown>;
    }
  } else if (value && typeof value === 'object' && !Array.isArray(value)) {
    hashObject = value as Record<string, unknown>;
  }

  if (!hashObject) {
    return [];
  }

  const argSchema = (schema as { arg_schema?: Record<string, TQorusFormFieldSchema> } | undefined)
    ?.arg_schema;

  return Object.keys(hashObject)
    .filter((key) => {
      // Only sub-fields with a value belong in a read view. `preselected`
      // materialises a field so the FORM shows it; that is not a statement
      // that the object has one, and listing it here says the opposite of
      // what the sub-form says.
      const subSchema = argSchema?.[key];
      return !(subSchema && isEmptyUiEnvelope(hashObject![key]));
    })
    .map((key) => {
      const raw = hashObject![key];
      const subSchema = argSchema?.[key];
      // A schema-declared (`arg_schema`) hash stores each entry as a
      // `{ type, value }` field descriptor — gate on the sub-schema's presence.
      // A schema-less hash *usually* stores raw values, but the server's typed
      // serialization can nest envelopes there too (e.g. a hash default_value
      // whose entries are `{ type: 'string', value: 'x' }`) — recognise those by
      // their strict shape (a string `type`, a `value`, and no foreign keys) so
      // the sub-row shows 'x' rather than counting the envelope's own keys.
      // `'value' in raw` is FALSE for a materialised-but-unset field: `fixOptions`
      // omits the key entirely when the value is undefined, leaving `{type: 'x'}`.
      // Requiring `value` therefore classed that envelope as a raw hash VALUE and
      // counted its own `type` key, so an untouched Runtime Defaults collapsed to
      // "Timeout (Seconds) 1 field" three times over while the sub-form correctly
      // said 0/3 set. With a sub-schema present, a `type`-only object is an empty
      // envelope, never content.
      // Shared with SchemaDataView, which previews this same value one level
      // down: two renderers disagreeing about what an unset field looks like is
      // how the row said "1 field" long after this one stopped.
      const isEmptyEnvelope = !!subSchema && isEmptyUiEnvelope(raw);
      const isFieldShape =
        (!!subSchema &&
          !!raw &&
          typeof raw === 'object' &&
          !Array.isArray(raw) &&
          'value' in (raw as object)) ||
        isEmptyEnvelope ||
        isTypedEnvelope(raw);
      const subOption: IQorusFormField =
        isFieldShape ?
          (raw as IQorusFormField)
        : ({ type: subSchema?.type as IQorusFormField['type'], value: raw } as IQorusFormField);

      return {
        name: key,
        label: subSchema?.display_name || key,
        value: formatOptionValue(subOption, subSchema),
      };
    });
};

const titleCase = (value: string): string =>
  value
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

/**
 * Raw group key for an option: the server's `group`, else "general" for
 * required/preselected (never buried — `group` is still rolling out
 * server-side) and "optional" for the rest.
 */
export const getOptionGroup = (schema?: TQorusFormFieldSchema): string => {
  const group = (schema as { group?: string } | undefined)?.group;

  if (typeof group === 'string' && group.trim()) {
    return group.trim();
  }

  return (
      schema?.required ||
        (schema as { required_groups?: string[] } | undefined)?.required_groups ||
        (schema as { preselected?: boolean } | undefined)?.preselected
    ) ?
      'general'
    : 'optional';
};

/** Display label for a group key: the consumer-supplied label (FormEngine
 * `groups` prop) or the title-cased key. */
export const getOptionGroupLabel = (
  key: string,
  groups?: Record<string, { label?: string } | undefined>
): string => groups?.[key]?.label ?? titleCase(key);

/** Completion summary for the read-first progress meter. */
export interface IReadFirstCompletion {
  /**
   * What the form is made of for this count: every field holding a value and every one the form says still needs
   * attention. An empty optional field is not part of what is left to do, so it is not counted (with a verdict).
   */
  total: number;
  /** Fields holding a value, whether or not anything is wrong with it. */
  set: number;
  /**
   * Every field the form shows, counted or not: a form of empty optional fields counts nothing (`total` 0) and
   * is still a form, which reads Ready.
   */
  shown: number;
  /** Fields holding a value that nothing is flagging — what the meter fills. */
  done: number;
  pct: number;
}

/**
 * Whether the person has been to a field, as its requirement is judged: they opened it and left it, or the host
 * reported a submit attempt (`revealRequired`). A member of a one-of group (`required_groups`) has been to as soon as
 * any member of its group has: the group is one requirement, so its members are still to fill in together, and
 * become faults together - the group's line, each member's words and color, the box they are in and the readiness
 * line's count all say the same. Shared by the row (CompactRow) and the form's status and counts (FormEngine).
 */
export const hasBeenToTheField = (
  name: string,
  {
    visitedOptions,
    revealRequired,
    requiredGroups,
    groupMembers,
  }: {
    visitedOptions?: string[];
    revealRequired?: boolean;
    /** The field's own one-of groups. */
    requiredGroups?: string[];
    /** Each one-of group's members, by group. */
    groupMembers?: Record<string, string[]>;
  }
): boolean =>
  !!revealRequired ||
  !!visitedOptions?.includes(name) ||
  !!requiredGroups?.some((group) =>
    (groupMembers?.[group] || []).some((member) => visitedOptions?.includes(member))
  );

/** Read-first row status, shared by the status DOT (CompactRow) and the
 * status BOX bucketing (FormEngine) so the two can never disagree:
 *   invalid  — a value fails validation, or a danger message is present (red)
 *   todo     — empty & required (or has a warning message), needs a value (amber)
 *   pending  — empty & required, but the person has not been to it yet: still to
 *              fill in, not yet a fault (neutral). A new form is not already wrong;
 *              the field becomes `todo` once they open it and leave it empty, or the
 *              host reports a submit attempt (`revealRequired`)
 *   set      — has a valid value (green)
 *   optional — empty & not required, or covered by a one-of sibling (calm) */
export type TReadFirstStatus = 'invalid' | 'todo' | 'pending' | 'set' | 'optional';

export const getReadFirstStatus = (s: {
  empty: boolean;
  required: boolean;
  /** Empty member of a one-of required group already satisfied by a sibling. */
  covered: boolean;
  /** Non-empty value fails validation, or a danger message is attached. */
  invalid: boolean;
  /** A warning message is attached (surfaces an empty field for attention). */
  warned: boolean;
  /**
   * Whether the person has been to this field (opened it and left it), or the host
   * reported a submit attempt. Until then an empty required field is `pending`, not
   * `todo`. Unset means visited, the behaviour before this existed.
   */
  visited?: boolean;
}): TReadFirstStatus => {
  if (s.invalid) return 'invalid';
  if (!s.empty) return 'set';
  // A one-of member covered by a satisfied sibling reads as "set" (green) — the
  // requirement is met; the row just shows a "Covered by …" note.
  if (s.covered) return 'set';
  if (s.warned) return 'todo';
  if (s.required) return s.visited === false ? 'pending' : 'todo';
  return 'optional';
};

/** Coarse bucket for the three status boxes (Needs attention / Set / Optional). A
 *  `pending` field is in the first box too: it still has to be filled in. The box only
 *  reads "To fill in" instead of "Needs attention" while nothing in it is a fault. */
export const getReadFirstBucket = (status: TReadFirstStatus): 'attention' | 'set' | 'optional' =>
  status === 'set' ? 'set'
  : status === 'optional' ? 'optional'
  : 'attention';

/** Count how many of the shown options have a value set, for the progress meter. */
export const getReadFirstCompletion = (
  shownOptions: Record<string, IQorusFormField | undefined> = {},
  /**
   * Whether the form flags this field as needing attention. Optional: without
   * it the meter falls back to counting values alone, which is what a caller
   * with no bucketing of its own can honestly say.
   */
  needsAttention?: (name: string) => boolean
): IReadFirstCompletion => {
  const hasValue = (name: string) => !isOptionValueEmpty(shownOptions[name]?.value);
  /* An empty optional field is nothing left to do. Counted, a form with nothing outstanding read
     "Ready · 2/6 set · 33%": the word and the figure disagreed, because four optional fields nobody
     needed to fill sat in the denominator. Only a verdict says which empty fields are needed, so a
     caller without one keeps counting every shown field. */
  const shown = Object.keys(shownOptions).length;
  const names = Object.keys(shownOptions).filter(
    (name) => !needsAttention || hasValue(name) || needsAttention(name)
  );
  const total = names.length;
  const set = names.filter(hasValue).length;
  /* "Set" and "needs attention" are not opposites. A field can hold a value and
     still be wrong — one that fails validation, or one the host has flagged
     because something INSIDE it is unfinished — and counting those as progress
     is how a form comes to report 100% while the box beneath it says a field
     needs attention.

     It also cost the meter its amber run: the bar draws attention from `set%`
     onward, so a field counted in both pushed that run past the right edge,
     where `overflow: hidden` swallowed it. The one visual signal that something
     was outstanding was the one thing the double-count hid. */
  const done =
    needsAttention ? names.filter((name) => hasValue(name) && !needsAttention(name)).length : set;
  const pct = total ? Math.round((done / total) * 100) : 0;

  return { total, set, done, pct, shown };
};

/** What the "first field to fix" selector needs to know about one field.
 * Kept deliberately minimal — both verdicts are supplied by the caller — so the
 * selector is decoupled from the engine's value/schema shapes and unit-testable
 * in isolation. */
export interface IFirstAttentionFieldMeta {
  /** Whether the field can actually receive focus — the caller folds in
   *  disabled / readonly / read-only-form / unmet-dependency gating here. */
  focusable: boolean;
  /** Whether the form considers this field to "need attention". The caller
   *  supplies this from the SAME `getOptionBucket` the read-first status boxes
   *  use, so it covers every attention case — empty-required, an unsatisfied
   *  one-of group, AND a filled-but-invalid value — and the autofocus target can
   *  never drift from the visible needs-attention set. */
  needsAttention: boolean;
}

/**
 * Pick the first field the user must fix: the first focusable field — in the
 * supplied (already ordered) name list — that the form buckets as "needs
 * attention".
 *
 * Pure and side-effect free. It deliberately does NOT re-derive emptiness /
 * required / validity itself; the caller passes `needsAttention` straight from
 * the engine's own `getOptionBucket`, so there is a single source of truth and
 * the "focus the first field to fix" affordance can never disagree with the
 * per-row status the user sees (including filled-but-invalid rows). Returns
 * `undefined` when nothing needs attention.
 */
export const getFirstAttentionOptionName = (
  orderedNames: string[],
  getFieldMeta: (name: string) => IFirstAttentionFieldMeta | undefined
): string | undefined => {
  for (const name of orderedNames) {
    const meta = getFieldMeta(name);
    if (meta?.focusable && meta.needsAttention) {
      return name;
    }
  }

  return undefined;
};

/* ------------------------------------------------------------------------- */
/* Record identity — which field says WHICH item this is                      */
/*                                                                            */
/* Lives here, beside the formatters it uses, rather than in the view that    */
/* first needed it: it is data logic, not rendering, and BOTH list renderers  */
/* plus their tests import it. Keeping it in `SchemaDataView` dragged React,  */
/* styled-components and every Reqore component it renders into any module    */
/* that only wanted to know an item's name — which broke `arrayAutoField`'s   */
/* mocked-Reqore test the moment the editable list started using it.          */
/* ------------------------------------------------------------------------- */

/** A UI-encoded value carries its type alongside it; the record's own value is inside. */
const unwrap = (value: unknown): unknown =>
  isUiEncodedValue(value) ? (value as { value: unknown }).value : value;

/** Whether a value is worth a row of its own. `false` and `0` are values. */
export const isSet = (value: unknown): boolean =>
  value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length);

/**
 * The keys to render, in the order to render them: the schema's own order first
 * (that is the order the form puts the fields in), then anything stored that the
 * schema does not mention, so undescribed data is shown rather than dropped.
 */
export const orderedKeys = (
  record: Record<string, unknown>,
  schema: IQorusFormSchema
): string[] => {
  const described = Object.keys(schema).filter((key) => isSet(unwrap(record[key])));
  const extra = Object.keys(record).filter((key) => !(key in schema) && isSet(unwrap(record[key])));
  return [...described, ...extra];
};

/** A field whose content is source code. `ui_type` is what the form renders by,
 *  so it is what the preview reads by too — the storage type is just `string`. */
export const isCodeField = (fieldSchema: TQorusFormFieldSchema | undefined): boolean => {
  const uiType = (fieldSchema as { ui_type?: string } | undefined)?.ui_type;
  return uiType === 'code-editor';
};

/**
 * The field whose value heads the item — the first DECLARED one holding a plain
 * scalar.
 *
 * Schema order, not value order: the first declared field is the one the form
 * puts at the top of an item, which is the one that says which item it is. A
 * code body or a nested level is skipped, not because it is unimportant but
 * because it has no one-line form — it belongs in the rows below where it can
 * actually be read.
 *
 * One definition, used both to RENDER the heading and to omit that field from
 * the rows. Computing it twice is how the heading and the rows start disagreeing
 * about which field was promoted, and the item shows its name twice or not at
 * all.
 */
export const titleKeyFor = (
  record: Record<string, unknown>,
  schema: IQorusFormSchema
): string | undefined =>
  orderedKeys(record, schema).find((key) => {
    const fieldSchema = schema[key] as TQorusFormFieldSchema | undefined;
    if (isCodeField(fieldSchema)) {
      return false;
    }
    const raw = unwrap(record[key]);
    return typeof raw === 'string' || typeof raw === 'number';
  });

/** What identifies one record: which field was promoted, and how to draw it. */
export interface IRecordIdentity {
  /** The promoted field's key, so a caller can omit it from the rows below. */
  key: string;
  /** The value, formatted the way its own row would format it. */
  text: string;
  /** The promoted field's label — a caption for the heading, not a second line. */
  label: string;
  /** A literal keeps its mono face; a chosen label is prose. */
  mono: boolean;
}

/**
 * The identity of one record, for any surface that heads a list item with it.
 *
 * Exported because the preview is not the only place a list of records is shown:
 * the editable list (`ArrayAuto`) heads the same records, and it must promote the
 * same field and format it the same way. Two implementations would drift the
 * moment one of them learned about a new field type, and the reader would meet
 * an item called `init` in the preview and `#1` in the editor.
 */
export const recordIdentity = (
  record: Record<string, unknown>,
  schema: IQorusFormSchema | undefined,
  formatValue?: TFormValueLabel
): IRecordIdentity | undefined => {
  if (!schema) {
    return undefined;
  }

  const key = titleKeyFor(record, schema);

  if (!key) {
    return undefined;
  }

  const fieldSchema = schema[key] as TQorusFormFieldSchema | undefined;
  const raw = unwrap(record[key]);

  const field = { type: fieldSchema?.type, value: raw } as IQorusFormField;
  return {
    key,
    text: hostValuePreview(key, field, fieldSchema, formatValue) ?? formatOptionValue(field, fieldSchema),
    label: fieldLabel(key, fieldSchema),
    mono: !findAllowedValueOption(raw, fieldSchema),
  };
};

/**
 * A list of hashes whose items are each a name and its value: a set of named values
 * kept as rows (`[{ name, value }]`, the item schema's first field naming the item).
 * The host says so with `metadata: { named_values: true }` on the field, and the read
 * view then draws each item as one line, its name as a quiet label and its value
 * beside it, instead of a numbered item headed by its name.
 */
export const isNamedValuesField = (fieldSchema: unknown): boolean =>
  !!(fieldSchema as { metadata?: Record<string, unknown> } | undefined)?.metadata?.named_values;

export const fieldLabel = (key: string, fieldSchema: TQorusFormFieldSchema | undefined): string =>
  (fieldSchema as { display_name?: string } | undefined)?.display_name || key;
