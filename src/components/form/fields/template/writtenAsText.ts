// Copyright 2026 Qore Technologies, s.r.o.
// What a field holds for the text written in its template editor.
//
// A field that takes templates and custom values shows ONE editor for both: a text
// field where a chosen template is a chip, with text typed around it. The
// field's value is read from that text:
//
// - a template standing alone is that template - in an untyped field, of the
//   template's own type (a whole-number field of the record makes the value a whole
//   number);
// - a literal of a scalar field's type (`12` in a whole-number field, `true` in a
//   yes/no one) is that literal;
// - null in an untyped field is written `null` (an empty field holds no value at all);
// - anything else is text: an untyped field's value becomes text, a typed field holds
//   what was written and says it does not fit (an expression in it is detected and
//   offered, or switched to, by the field's DPQL detection).
//
// Deleting the text around a template makes it a lone template again, and the value
// takes the template's type again. Pure: no React, no transport.
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { IQorusAllowedValue } from '@qoretechnologies/ts-toolkit';
import { isUntypedOptionType } from '../../../../helpers/optionUiTypes';
import {
  findTemplate,
  getTemplateKey,
  isCompleteTemplateToken,
  isValueTemplate,
  splitAtTemplateTokens,
  templateTokenSpans,
  templateType,
} from '../../../../helpers/templates';

/** Scalar types whose value can be written as text: whole numbers, numbers, yes/no. Not a date, which has
 *  its own control. */
const TEXTABLE_SCALARS: Record<string, 'int' | 'number' | 'bool'> = {
  int: 'int',
  integer: 'int',
  softint: 'int',
  number: 'number',
  float: 'number',
  softfloat: 'number',
  softnumber: 'number',
  bool: 'bool',
  boolean: 'bool',
  softbool: 'bool',
};

/**
 * Whether a field of this type is written in one input - a text field taking its values from elsewhere as
 * chips, offering its own choices from inside it, and detecting expressions - rather than on a control of its own:
 * text, untyped values, whole numbers, numbers and a yes / no (its Yes and No are its choices, `yesNoChoices`).
 * Fixed choices (the caller knows them, `TemplateField`), a date and binary data keep their own control, with the
 * field's insert button beside it.
 */
export const isWrittenAsText = (type?: string): boolean =>
  type === 'string' || isUntypedOptionType(type) || (!!type && type in TEXTABLE_SCALARS);

/** Whether a field of this type is a yes / no. */
export const isYesNoType = (type?: string): boolean => !!type && TEXTABLE_SCALARS[type] === 'bool';

/**
 * A yes / no's choices, in the host's words: picked, each is written in the input as the text it stands for
 * (`true`, `false`), drawn as its chip (Yes, No), and read back as the yes / no it is (`scalarLiteral`).
 */
export const yesNoChoices = (yes: string, no: string): IQorusAllowedValue[] => [
  { display_name: yes, value: { type: 'string', value: 'true' } },
  { display_name: no, value: { type: 'string', value: 'false' } },
];

/** The tabs a field's value is entered on (see `valueTabsOf`). */
export type TValueTab = 'value' | 'expression' | 'visual' | 'template';

/**
 * The text a value shows as on the Value tab: text as it is, a number or a yes/no as written, null as
 * `null` (in an untyped field), nothing for no value.
 */
export const valueTextOf = (value: unknown, type?: string): string => {
  if (value === undefined) return '';
  if (value === null) return isUntypedOptionType(type) ? NULL_TEXT : '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
};

/** Template prefixes that wrap executable expression text rather than referencing a single value. */
const EXPRESSION_WRAPPER_KEYS = new Set(['qore-expr', 'python-expr']);

/** Extracts the braced body from a complete `$key:{...}` template token, or `undefined` if not braced. */
const bracedTemplateBody = (token: string): string | undefined => {
  const colonIdx = token.indexOf(':');
  if (colonIdx < 0 || token[colonIdx + 1] !== '{' || !token.endsWith('}')) {
    return undefined;
  }
  return token.slice(colonIdx + 2, -1);
};

/**
 * Unwraps nested `$qore-expr-value:{...}` tokens inside an expression body so `$qore-expr-value:{$data:{1.result}}`
 * becomes `$data:{1.result}`.
 */
const unwrapExpressionValueTokens = (body: string): string => {
  const spans = templateTokenSpans(body);
  if (!spans.length) return body;
  let result = '';
  let last = 0;
  for (const [start, end] of spans) {
    result += body.slice(last, start);
    const token = body.slice(start, end);
    const key = getTemplateKey(token).toLowerCase();
    const inner = key === 'qore-expr-value' ? bracedTemplateBody(token) : undefined;
    result += inner !== undefined ? unwrapExpressionValueTokens(inner) : token;
    last = end;
  }
  result += body.slice(last);
  return result;
};

/**
 * Unwraps a saved expression-wrapper template token (`$qore-expr:{...}` or `$python-expr:{...}`)
 * into its inner expression text, also unwrapping nested `$qore-expr-value:{...}` references.
 * Returns `undefined` when `text` is not an expression-wrapper token.
 */
export const unwrapExpressionTemplate = (text: string): string | undefined => {
  const trimmed = text.trim();
  if (!isCompleteTemplateToken(trimmed)) return undefined;
  const key = getTemplateKey(trimmed).toLowerCase();
  if (!EXPRESSION_WRAPPER_KEYS.has(key)) return undefined;
  const body = bracedTemplateBody(trimmed);
  if (body === undefined) return undefined;
  return unwrapExpressionValueTokens(body).trim();
};

type TCmpToken =
  | { kind: 'operand'; text: string }
  | { kind: 'cmp'; text: string }
  | { kind: 'logic'; text: string }
  | { kind: 'not'; text: string }
  | { kind: 'arith'; text: string }
  | { kind: 'lparen' }
  | { kind: 'rparen' }
  | { kind: 'comma' }
  | { kind: 'ident'; text: string };

const CMP_SYMBOLS = ['==', '!=', '<>', '>=', '<=', '=~', '!~', '>', '<'] as const;
const LOGIC_SYMBOLS = ['&&', '||'] as const;
const WORD_CMP_OPS = new Set(['in', 'like', 'ilike', 'contains']);
const WORD_LOGIC_OPS = new Set(['and', 'or']);
const LITERAL_KEYWORDS = new Set(['true', 'false', 'null']);

/**
 * Tokenizes text as a comparison expression (templates, `@fields`, quoted strings with spaces,
 * signed/negative numbers, literals, function calls, comparison & logical operators).
 * Returns `undefined` on any unexpected prose so plain strings with templates still turn into `concat(...)`.
 */
const tokenizeComparison = (text: string): TCmpToken[] | undefined => {
  const spans = templateTokenSpans(text);
  let spanIdx = 0;
  const tokens: TCmpToken[] = [];
  let i = 0;

  while (i < text.length) {
    if (/\s/.test(text[i])) {
      i += 1;
      continue;
    }
    while (spanIdx < spans.length && spans[spanIdx][1] <= i) {
      spanIdx += 1;
    }
    if (spanIdx < spans.length && spans[spanIdx][0] === i) {
      const [start, end] = spans[spanIdx];
      tokens.push({ kind: 'operand', text: text.slice(start, end) });
      i = end;
      spanIdx += 1;
      continue;
    }
    const c = text[i];
    if (c === '(') {
      tokens.push({ kind: 'lparen' });
      i += 1;
      continue;
    }
    if (c === ')') {
      tokens.push({ kind: 'rparen' });
      i += 1;
      continue;
    }
    if (c === ',') {
      tokens.push({ kind: 'comma' });
      i += 1;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) {
        if (text[j] === '\\') j += 1;
        j += 1;
      }
      if (j >= text.length) return undefined;
      tokens.push({ kind: 'operand', text: text.slice(i, j + 1) });
      i = j + 1;
      continue;
    }
    if (c === '@') {
      if (text[i + 1] === '"') {
        let j = i + 2;
        while (j < text.length && text[j] !== '"') {
          if (text[j] === '\\') j += 1;
          j += 1;
        }
        if (j >= text.length) return undefined;
        tokens.push({ kind: 'operand', text: text.slice(i, j + 1) });
        i = j + 1;
        continue;
      }
      const fieldMatch = /^@[\p{L}_][\p{L}\p{M}\p{N}_.]*(?:\[\*\]|\{\*\})*/u.exec(text.slice(i));
      if (!fieldMatch) return undefined;
      tokens.push({ kind: 'operand', text: fieldMatch[0] });
      i += fieldMatch[0].length;
      continue;
    }
    const logicSym = LOGIC_SYMBOLS.find((op) => text.startsWith(op, i));
    if (logicSym) {
      tokens.push({ kind: 'logic', text: logicSym });
      i += logicSym.length;
      continue;
    }
    const cmpSym = CMP_SYMBOLS.find((op) => text.startsWith(op, i));
    if (cmpSym) {
      tokens.push({ kind: 'cmp', text: cmpSym });
      i += cmpSym.length;
      continue;
    }
    if (c === '!') {
      tokens.push({ kind: 'not', text: '!' });
      i += 1;
      continue;
    }
    const numMatch = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/i.exec(text.slice(i));
    if (numMatch) {
      tokens.push({ kind: 'operand', text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }
    if ('+-*/%'.includes(c)) {
      tokens.push({ kind: 'arith', text: c });
      i += 1;
      continue;
    }
    const wordMatch = /^[A-Za-z_]\w*/.exec(text.slice(i));
    if (wordMatch) {
      const word = wordMatch[0];
      const lower = word.toLowerCase();
      if (LITERAL_KEYWORDS.has(lower)) {
        tokens.push({ kind: 'operand', text: word });
      } else if (WORD_CMP_OPS.has(lower)) {
        tokens.push({ kind: 'cmp', text: word });
      } else if (WORD_LOGIC_OPS.has(lower)) {
        tokens.push({ kind: 'logic', text: word });
      } else if (lower === 'not') {
        tokens.push({ kind: 'not', text: word });
      } else {
        tokens.push({ kind: 'ident', text: word });
      }
      i += word.length;
      continue;
    }
    return undefined;
  }

  return tokens;
};

/**
 * Whether `text` is a comparison (or logical combination of comparisons) written as text, such as
 * `$local:x > 5`, `$local:status == "in progress"`, `$local:temp < -5`, or `$local:a != $local:b`.
 * Plain text with embedded templates (`"SUP-$record:{pos}"`, `"Hello $local:name"`) returns `false`.
 */
export const isComparisonExpressionText = (text: string): boolean => {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const tokens = tokenizeComparison(trimmed);
  if (!tokens || tokens.length < 2) return false;

  let at = 0;
  let sawComparisonOrLogic = false;
  const peek = () => tokens[at];

  const parsePrimary = (): boolean => {
    const tok = peek();
    if (!tok) return false;
    if (tok.kind === 'arith' && (tok.text === '-' || tok.text === '+')) {
      at += 1;
      return parsePrimary();
    }
    if (tok.kind === 'not') {
      at += 1;
      return parsePrimary();
    }
    if (tok.kind === 'operand') {
      at += 1;
      return true;
    }
    if (tok.kind === 'ident') {
      at += 1;
      if (peek()?.kind !== 'lparen') return false;
      at += 1;
      if (peek()?.kind === 'rparen') {
        at += 1;
        return true;
      }
      if (!parseLogic()) return false;
      while (peek()?.kind === 'comma') {
        at += 1;
        if (!parseLogic()) return false;
      }
      if (peek()?.kind !== 'rparen') return false;
      at += 1;
      return true;
    }
    if (tok.kind === 'lparen') {
      at += 1;
      if (!parseLogic()) return false;
      if (peek()?.kind !== 'rparen') return false;
      at += 1;
      return true;
    }
    return false;
  };

  const parseArith = (): boolean => {
    if (!parsePrimary()) return false;
    while (peek()?.kind === 'arith') {
      at += 1;
      if (!parsePrimary()) return false;
    }
    return true;
  };

  const parseComparison = (): boolean => {
    if (!parseArith()) return false;
    // support `not in` / `not like` / `not contains`
    if (peek()?.kind === 'not' && tokens[at + 1]?.kind === 'cmp') {
      at += 2;
      sawComparisonOrLogic = true;
      return parseArith();
    }
    if (peek()?.kind === 'cmp') {
      at += 1;
      sawComparisonOrLogic = true;
      return parseArith();
    }
    return true;
  };

  const parseLogic = (): boolean => {
    if (!parseComparison()) return false;
    while (peek()?.kind === 'logic') {
      at += 1;
      sawComparisonOrLogic = true;
      if (!parseComparison()) return false;
    }
    return true;
  };

  return parseLogic() && at === tokens.length && sawComparisonOrLogic;
};

/**
 * A value written as an expression's text: a literal as DPQL writes it (`12`, `true`, `"open"`), a template
 * as itself, and text with templates as the text and the templates joined (`concat("SUP-", $record:{pos})`).
 * For condition fields (`options.isCondition`), saved expression-wrapper templates (`$qore-expr:{...}`) are
 * unwrapped and comparisons written as text (`$local:x > 5`) are kept intact rather than turned into `concat(...)`.
 * The Expression tab opens on this for a value that is not an expression yet.
 */
export const expressionTextOfValue = (
  value: unknown,
  options?: { isCondition?: boolean }
): string => {
  if (value === undefined || value === null) return value === null ? 'null' : '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value !== 'string') return '';
  const text = String(value);
  // nothing written is nothing to write: not an empty concat()
  if (text === '') return '';
  if (options?.isCondition) {
    const unwrapped = unwrapExpressionTemplate(text);
    if (unwrapped !== undefined) return unwrapped;
  }
  if (isCompleteTemplateToken(text)) return String(text);
  const plain: string = text;
  if (options?.isCondition && isComparisonExpressionText(plain)) return plain.trim();
  const parts = splitAtTemplateTokens(plain);
  if (parts.length === 1) return JSON.stringify(plain);
  return `concat(${parts.map((part) => (isCompleteTemplateToken(part) ? part : JSON.stringify(part))).join(', ')})`;
};

/** The template a node is when it is one of `operations` with one template as its one argument: the
 *  argument as a string, as a value (`{value: "$record:{pos}"}`) or as the parser gives it (`{value: {raw}}`). */
const templateOperandOf = (node: unknown, operations: string[]): string | undefined => {
  const { exp, args } = (node ?? {}) as { exp?: unknown; args?: unknown[] };
  if (typeof exp !== 'string' || !operations.includes(exp) || args?.length !== 1) return undefined;
  const arg = args[0] as { value?: { raw?: unknown } | string } | string | undefined;
  const raw =
    typeof arg === 'string' ? arg
    : typeof arg?.value === 'string' ? arg.value
    : arg?.value?.raw;
  return typeof raw === 'string' && isCompleteTemplateToken(raw) ? raw : undefined;
};

/**
 * A lone template written in the expression editor's Text view, as the server parses it: the `template`
 * operation with the reference as its one argument. It is stored as the bare template, which every consumer
 * evaluates; the expression form of it is not one the server reads back as the template's value.
 */
export const loneTemplateOf = (expression: unknown): string | undefined =>
  templateOperandOf((expression as { value?: unknown } | undefined)?.value, ['template']);

/**
 * The template an expression is when it is nothing but that template: `value($record:{pos})` or
 * `template($record:{pos})`, as a host may hold a reference to a field (the Qorus IDE reads a test's reference
 * back as `value(...)`). The Value tab shows it as that template. Undefined for any other expression.
 */
export const templateOfExpression = (expression: unknown): string | undefined =>
  templateOperandOf(expression, ['value', 'template']);

/**
 * A lone value written in the expression editor's Text view (`12`, `true`, `"open"`), as the server parses
 * it: the `value` operation with a plain value as its one argument. It is stored as that value - the field's
 * own shape - rather than as an expression the Visual view has nothing to show for. A record field is not
 * such a value: it is read from the row.
 */
export const loneValueOf = (expression: unknown): { value: unknown } | undefined => {
  const node = (expression as { value?: { exp?: string; args?: unknown[] } } | undefined)?.value;
  if (node?.exp !== 'value' || node.args?.length !== 1) return undefined;
  const arg = node.args[0] as { value?: unknown; is_expression?: boolean } | undefined;
  const value = arg?.value;
  if (!arg || arg.is_expression || (value !== null && typeof value === 'object')) return undefined;
  if (typeof value === 'string' && isValueTemplate(value)) return undefined;
  return { value };
};

/** The text a value is seeded into the Text view as: a template, a number or a yes/no as written. */
export const expressionSeedOf = (value: unknown): string => {
  if (typeof value === 'string') return isCompleteTemplateToken(value) ? value : '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
};

const INT_LITERAL = /^\s*[-+]?\d+\s*$/;
const NUMBER_LITERAL = /^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?\s*$/i;
// a yes / no typed out as a word reads as one too
const BOOL_LITERAL = /^\s*(true|false|yes|no)\s*$/i;

/** The literal `text` writes in a scalar type, or `undefined` when it writes none. */
export const scalarLiteral = (text: string, type?: string): number | boolean | undefined => {
  switch (type ? TEXTABLE_SCALARS[type] : undefined) {
    case 'int':
      return INT_LITERAL.test(text) ? Number.parseInt(text, 10) : undefined;
    case 'number':
      return NUMBER_LITERAL.test(text) ? Number.parseFloat(text) : undefined;
    case 'bool': {
      const match = BOOL_LITERAL.exec(text);
      return match ? ['true', 'yes'].includes(match[1].toLowerCase()) : undefined;
    }
    default:
      return undefined;
  }
};

/** How null is written in an untyped field: the word, so it is not taken for an empty field. */
export const NULL_TEXT = 'null';

/** The text an untyped field shows for its value: `null` for null; for anything else, the text it is. */
export const untypedTextOf = (value: unknown, type?: string): string | undefined =>
  value === null && isUntypedOptionType(type) ? NULL_TEXT : undefined;

export interface ITemplateTextValue {
  value: unknown;
  /** the value's type: the field's own, or for an untyped field the type the text gives it */
  type?: string;
}

export type TConditionValueRead =
  | { ok: true; value: boolean | number | string; type?: string }
  | { ok: false; reason: 'not-a-condition-value' };

/**
 * Reads what a condition's Value view accepts as a plain value: `true`/`false` (`Yes`/`No`), a finite number,
 * or one complete template token (including existing saved `$qore-expr:{...}` tokens so saved forms stay valid).
 * Any other text (such as `$local:amount > 100` or partial words) is refused so it is written on the Expression view.
 */
export const readConditionValueText = (
  text: string,
  type?: string
): TConditionValueRead => {
  const trimmed = text.trim();
  if (isCompleteTemplateToken(trimmed)) {
    return { ok: true, value: trimmed, type };
  }
  const boolVal = scalarLiteral(text, 'bool');
  if (boolVal !== undefined) {
    return { ok: true, value: boolVal, type };
  }
  const numVal = scalarLiteral(text, 'number');
  if (numVal !== undefined && Number.isFinite(numVal)) {
    return { ok: true, value: numVal, type };
  }
  return { ok: false, reason: 'not-a-condition-value' };
};

/** What the field holds for `text`, written in its template editor. See the top of this file. */
export const templateTextValue = (
  text: string,
  type: string | undefined,
  templates?: IReqoreFormTemplates
): ITemplateTextValue => {
  const trimmed = text.trim();
  if (isCompleteTemplateToken(trimmed)) {
    if (isUntypedOptionType(type)) {
      // the template's own type (`templateType`): its row's badge is its type's name in a list
      const templateTypeName = templates ? templateType(findTemplate(templates, trimmed)) : undefined;
      return { value: trimmed, type: templateTypeName ?? type };
    }
    return { value: trimmed, type };
  }
  // null, the literal that says "no value", is a value of an untyped field: written `null`, it is null
  if (isUntypedOptionType(type) && trimmed === NULL_TEXT) {
    return { value: null, type };
  }
  const literal = scalarLiteral(text, type);
  if (literal !== undefined) {
    return { value: literal, type };
  }
  return { value: text, type: isUntypedOptionType(type) ? 'string' : type };
};

/** The kind of value a type holds, for telling whether a template and a field hold the same kind. */
const valueKindOf = (type?: string): string | undefined => {
  if (!type) return undefined;
  const t = type.replace(/^\*/, '').replace(/^soft/, '');
  if (TEXTABLE_SCALARS[t]) return TEXTABLE_SCALARS[t];
  if (t === 'string' || t === 'date' || t === 'list' || t === 'hash' || t === 'binary') return t;
  return undefined;
};

/** Whether a template of this type is a value of the field's type as it is, with nothing to convert. */
export const sameValueType = (templateType: string, fieldType?: string): boolean => {
  const a = valueKindOf(templateType);
  const b = valueKindOf(fieldType);
  // a whole number is a number too
  return !a || !b || a === b || (a === 'int' && b === 'number');
};

