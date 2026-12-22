import { IReqoreRichTextEditorProps } from '@qoretechnologies/reqore/dist/components/RichTextEditor';
import { TQorusFormFieldSchema, TQorusFormOperatorValue } from '@qoretechnologies/ts-toolkit';
import yaml from 'js-yaml';
import { reqraftLabels } from './reqraftLabels';

// ─── Typed ↔ YAML helpers ──────────────────────────────────────────────────────

type TTypedValue = { type: string; value: unknown };
type MaybeTyped = TTypedValue | undefined;

/** A plain value with its type, at every depth: `3` is `{ type: 'int', value: 3 }`, a record a hash of such. */
export const inferTypedValue = (raw: unknown): MaybeTyped => {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'boolean') return { type: 'bool', value: raw };
  if (typeof raw === 'number')
    return Number.isInteger(raw) ? { type: 'int', value: raw } : { type: 'float', value: raw };
  if (typeof raw === 'string') return { type: 'string', value: raw };
  if (Array.isArray(raw)) {
    const items = raw.map(inferTypedValue).filter(Boolean);
    return { type: 'list', value: items };
  }
  if (typeof raw === 'object') {
    const value = Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, inferTypedValue(v)])
    );
    return { type: 'hash', value };
  }
  return { type: 'any', value: raw };
};

/** The plain value inside a typed one, at every depth (the reverse of `inferTypedValue`). */
export const typedToPlain = (typed: MaybeTyped): unknown => {
  if (typed === undefined || typed === null) return undefined;
  // A raw primitive (string/number/bool) is already plain — e.g. a `list` whose
  // items are bare values rather than `{ type, value }` wrappers. Destructuring it
  // would lose the value (it became `null` items in the YAML editor).
  if (typeof typed !== 'object') return typed;
  const { type, value } = typed as { type?: string; value?: unknown };
  if (type === 'list') {
    // Guard the `.map`: a malformed/non-array list value (e.g. a string from a
    // YAML round-trip) must not crash the editor — render it as-is instead.
    return Array.isArray(value) ? value.map(typedToPlain) : value;
  }
  if (type === 'hash') {
    return value && typeof value === 'object' && !Array.isArray(value) ?
        Object.fromEntries(
          Object.entries(value as Record<string, MaybeTyped>).map(([k, v]) => [k, typedToPlain(v)])
        )
      : value;
  }
  // An object with no recognised `type` wrapper is already plain data.
  if (type === undefined) return typed;
  return value;
};

export const yamlToTyped = (yamlString: string): MaybeTyped => {
  try {
    const raw = yaml.load(yamlString) as unknown;
    return inferTypedValue(raw);
  } catch {
    return { type: 'string', value: yamlString };
  }
};

export const typedToYaml = (typed: MaybeTyped): string => {
  if (typeof typed === 'undefined') return '';
  const plain = typedToPlain(typed);
  try {
    return yaml.dump(plain, { skipInvalid: true });
  } catch {
    return '';
  }
};

export const getDefaultValue = (schema?: TQorusFormFieldSchema): unknown | undefined => {
  // No schema, no default. A form can hold a value key its schema does not
  // (yet) describe — a host that recomputes schema and value in separate
  // memos renders once in between — and the compact row asks for the default
  // of every empty row. `'default_value' in undefined` is a TypeError that
  // takes the whole form to the error boundary; the answer is simply "none".
  if (!schema) {
    return undefined;
  }
  if ('default_value' in schema) {
    const value: unknown = schema.default_value;
    // The server sends a default either bare, of any type — a list or a hash
    // included — or in a `{ type, value }` envelope; only the envelope is
    // unwrapped.
    if (value != null && typeof value === 'object' && !Array.isArray(value) && 'type' in value) {
      return (value as { value?: unknown }).value;
    }

    return value;
  }

  return undefined;
};

/**
 * Whether a rich-text document contains a template tag (a `$local:...`-style reference drawn as a chip).
 *
 * Such a value is resolved when the interface runs, so it can never be one of a field's fixed choices and must
 * not be judged against them.
 */
export const richtextHasTag = (richtext: unknown): boolean => {
  const walk = (node: any): boolean =>
    !!node &&
    typeof node === 'object' &&
    (node.type === 'tag' || (Array.isArray(node.children) && node.children.some(walk)));
  return Array.isArray(richtext) && richtext.some(walk);
};

export const richtextToString = (richtext: IReqoreRichTextEditorProps['value']): string => {
  // A `richtext` ui_type option can still hold a plain scalar value (set
  // programmatically or loaded from the server before the editor ever touched
  // it) — only a real Slate document is an array of nodes.
  if (!Array.isArray(richtext)) {
    return richtext === undefined || richtext === null ? '' : String(richtext);
  }

  const processElement = (element: any | { text: string }): string => {
    if (element === null || element === undefined) {
      return '';
    }

    if (typeof element !== 'object') {
      return String(element);
    }

    if ('text' in element) {
      return element.text;
    }

    if (element.type === 'tag') {
      return element.value?.toString() || '';
    }

    return Array.isArray(element.children) ? element.children.map(processElement).join('') : '';
  };

  return richtext.map(processElement).join('');
};

/** One piece of a richtext document, flattened to a single line: a run of
 * plain prose (`text`) or an embedded template tag (`tag`). Used by the
 * read-first row to render tags as `$`-chips instead of raw `$prefix:name`. */
export interface IRichtextSegment {
  kind: 'text' | 'tag';
  /** Prose for `text`; the tag's display label (or its value) for `tag`. */
  text: string;
  /** The raw template value for `tag` (e.g. `$local:some-richtext`). */
  value?: string;
}

/** Like {@link richtextToString}, but keeps embedded template tags as discrete
 * segments (adjacent prose is coalesced) so a caller can render the tags as
 * chips. A non-document scalar collapses to a single text segment. */
export const richtextToSegments = (
  richtext: IReqoreRichTextEditorProps['value']
): IRichtextSegment[] => {
  if (!Array.isArray(richtext)) {
    const text = richtext === undefined || richtext === null ? '' : String(richtext);
    return text ? [{ kind: 'text', text }] : [];
  }

  const segments: IRichtextSegment[] = [];
  const pushText = (text: string): void => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last?.kind === 'text') last.text += text;
    else segments.push({ kind: 'text', text });
  };

  const walk = (element: any): void => {
    if (element === null || element === undefined) return;
    if (typeof element !== 'object') {
      pushText(String(element));
      return;
    }
    if ('text' in element) {
      pushText(element.text);
      return;
    }
    if (element.type === 'tag') {
      const value = element.value?.toString() || '';
      segments.push({ kind: 'tag', value, text: (element.label ?? value)?.toString() || value });
      return;
    }
    if (Array.isArray(element.children)) element.children.forEach(walk);
  };

  richtext.forEach(walk);
  return segments;
};

/**
 * An operator value as the list it logically is.
 *
 * An option's `op` holds either one operator or a chain of them, and both
 * spellings are legitimate on the wire. Every reader wants the list.
 */
export const fixOperatorValue = (
  operator: TQorusFormOperatorValue
): (string | null | undefined)[] => (Array.isArray(operator) ? operator : [operator]);

export const insertAtIndex = (array: any[] = [], index = 0, value: any): any[] => {
  return [...array.slice(0, index), value, ...array.slice(index)];
};

/** Splits a byte-size string (e.g. `"10MiB"`) into `[amount, unit]`. */
export const splitByteSize = (value?: string): [number | undefined, string | undefined] => {
  const amount = String(value ?? '').match(/\d+/g);
  const unit = String(value ?? '').match(/[a-zA-Z]+/g);
  return [amount?.[0] ? Number(amount[0]) : undefined, unit?.[0]];
};

export type TTimeoutUnit = 'ms' | 'seconds' | 'minutes' | 'hours';

/** Timeout display units, smallest → largest, with the ms multiplier each one
 * scales by and the symbol shown where space is tight (phone-width selector).
 * The stored value is always the integer millisecond count. The words a unit is
 * said in are the host's (`fields.timeoutUnits`, `timeoutUnitSymbols`); `short`
 * is the English symbol, kept for callers that read it. */
export const TIMEOUT_UNITS: { value: TTimeoutUnit; ms: number; short: string }[] = [
  { value: 'ms', ms: 1, short: 'ms' },
  { value: 'seconds', ms: 1000, short: 's' },
  { value: 'minutes', ms: 60000, short: 'min' },
  { value: 'hours', ms: 3600000, short: 'h' },
];

export const timeoutUnitToMs = (unit: TTimeoutUnit): number =>
  TIMEOUT_UNITS.find(({ value }) => value === unit)!.ms;

/** The unit's symbol where space is tight ("s", "min"), in the host's words. */
export const timeoutUnitSymbol = (unit: TTimeoutUnit): string =>
  reqraftLabels().fields.timeoutUnitSymbols[unit] ??
  TIMEOUT_UNITS.find(({ value }) => value === unit)!.short;

/** The units a timeout field offers, smallest first: the ones named, in
 * `TIMEOUT_UNITS` order, or every unit when none are named. */
export const offeredTimeoutUnits = (units?: TTimeoutUnit[]): typeof TIMEOUT_UNITS =>
  units?.length ? TIMEOUT_UNITS.filter(({ value }) => units.includes(value)) : TIMEOUT_UNITS;

/** The largest unit that represents `value` without rounding (45000 →
 * seconds, 90500 → ms), of the units offered (`offeredTimeoutUnits`). Zero and
 * no value say no unit, so they take seconds, the unit a person means by a bare
 * number (30 typed into an empty field is 30 seconds, not 30 ms), or the
 * smallest offered unit where seconds are not on offer. A value no offered unit divides
 * evenly (500 where only seconds and up are offered) takes the largest unit of
 * all that does, so it is still shown as it is rather than rounded. */
export const getLargestExactTimeoutUnit = (value?: number, units?: TTimeoutUnit[]): TTimeoutUnit => {
  const offered = offeredTimeoutUnits(units);
  if (value == null || value === 0) {
    return offered.find(({ value: unit }) => unit === 'seconds')?.value ?? offered[0].value;
  }
  for (const candidates of [offered, TIMEOUT_UNITS]) {
    for (let i = candidates.length - 1; i >= 0; i--) {
      if (value % candidates[i].ms === 0) {
        return candidates[i].value;
      }
    }
  }
  return 'ms';
};

/** Human-readable timeout (e.g. `"45 seconds"`, `"1 minute"`) — scaled to the
 * largest unit that represents the millisecond count exactly (90500 →
 * `"90500 ms"`), in the host's words (`fields.timeoutAmount`), which choose the
 * plural by the count. */
export const formatTimeoutValue = (ms: number): string => {
  const unit = getLargestExactTimeoutUnit(ms);
  return reqraftLabels().fields.timeoutAmount(ms / timeoutUnitToMs(unit), unit);
};

/** Human-readable file size, e.g. `"12.3 KB"` — whole bytes below 1 KiB, one
 *  decimal above. Shared by the ticket thread / references attachment rows. */
export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
};

/** True when a MIME content type is an image (`image/*`). */
export const isImage = (contentType: string): boolean => contentType.startsWith('image/');

// URL value splitting (IDE `urlField.tsx` behavior). Lives here rather than
// in the Url component so `validations.ts` can use it without pulling the
// component chain into non-DOM consumers (jest).
export const getProtocol = (v?: string): string => {
  const valueList = v?.split('://');

  if (!valueList || valueList.length <= 1) {
    return '';
  }

  return valueList[0];
};

export const getAddress = (v?: string): string => {
  const valueList = v?.split('://');

  if (!valueList || valueList.length === 0) {
    return '';
  }

  if (valueList.length === 1) {
    return valueList[0];
  }

  // We need to join back the rest of the address in case there were :// in it
  return valueList.slice(1).join('://');
};

// ─── List helpers ─────────────────────────────────────────────────────────────

/** Immutably moves a list element from `from` to `to`. */
export const moveItem = <T>(list: T[], from: number, to: number): T[] => {
  if (from === to || from < 0 || to < 0 || from >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(Math.min(to, next.length), 0, item);
  return next;
};

/** `1` → `1st`, `2` → `2nd`, `11` → `11th`. */
export const ordinal = (n: number): string => {
  const mod100 = n % 100;

  if (mod100 >= 11 && mod100 <= 13) {
    return `${n}th`;
  }

  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
};
