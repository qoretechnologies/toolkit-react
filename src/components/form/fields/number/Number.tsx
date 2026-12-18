import { ReqoreInput } from '@qoretechnologies/reqore';
import { IReqoreInputProps } from '@qoretechnologies/reqore/dist/components/Input';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { ChangeEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useDebounce } from 'react-use';
import { useEmittedValues } from '../emittedValues';
import { usePendingEdit } from '../pendingEdit';
import { useShortControlStyle } from '../shortControl';
// Const-only usage at render time — the cycle (Number → TemplateField → Number)
// is safe the same way Field → AutoFormField → Field is.
import { TemplateBrowser } from '../template/TemplateBrowser';
import { useTemplatesListProps } from '../template/templatesListProps';

export interface INumberFormFieldProps extends Omit<IReqoreInputProps, 'value' | 'onChange' | 'type'> {
  value?: number | string;
  type?: 'int' | 'float';
  onChange?: (value: number | string) => void;
  /** Template values selectable from a focus dropdown (IDE `NumberField` parity). */
  templates?: IReqoreFormTemplates;
  /**
   * The inclusive bounds the schema declares for this field (`MetaFieldInfo::min_value`).
   *
   * Taken under the schema's own names rather than the input's `min` / `max` because the
   * field descriptor is spread onto this component whole, so these arrive here anyway —
   * naming them is what keeps them off the DOM node, where React would warn about an
   * unknown attribute, and lets the spinner agree with the validator instead of offering
   * steps the form is about to refuse.
   */
  min_value?: number;
  max_value?: number;
  /** How long a typed number waits after the last key before it is passed on (ms); `0`
   *  passes every change on at once, for a form submitted by Enter. */
  debounceMs?: number;
}

/** A whole number as typed: an optional sign and digits. */
const WHOLE_NUMBER = /^[-+]?\d+$/;
/** A decimal number as typed: an optional sign, digits with a point, and an exponent. */
const DECIMAL_NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

/**
 * What a typed text is: the number it writes, or - when it writes none - the text as typed. A field of a
 * number type is typed freely: a template (`$local:x`) or an expression
 * (`@qty * 2`) is taken up by the field around it, and anything else is kept as typed for the form to flag
 * as not a number. `parseInt` cut `12abc` to 12 without a word.
 */
/**
 * The kind of number a field of this type holds: a decimal for `float` and `number` (and their soft and
 * nullable forms), a whole number for anything else. A field handed no kind took every number for a whole
 * one, so a float field reported `12.5` as the text "12.5".
 */
export const numberKindOf = (type?: string): 'int' | 'float' =>
  /float|number/.test(type ?? '') ? 'float' : 'int';

export const typedNumber = (text: string, type: 'int' | 'float'): number | string => {
  const trimmed = text.trim();
  return (type === 'int' ? WHOLE_NUMBER : DECIMAL_NUMBER).test(trimmed) ? Number(trimmed) : text;
};

export const NumberFormField = ({
  onChange,
  autoFocus,
  type = 'int',
  value,
  templates,
  min_value,
  max_value,
  debounceMs = 100,
  ...rest
}: INumberFormFieldProps) => {
  // the template list's color in the look in force: neutral in the calm one
  const templatesListProps = useTemplatesListProps();
  // What is shown is what was typed; what the form gets is the number it writes, or the text when it writes
  // none. Showing the number instead dropped a decimal point mid-typing: `10.` is 10, and `10.9` became `109`.
  const [text, setText] = useState<string>(value === undefined || value === null ? '' : String(value));
  const localValue = text === '' ? '' : typedNumber(text, type);
  // The parent's echo of an emit still in flight is not a change: copying it
  // over the local value lost what was typed since. See `EmittedValues`.
  const emitted = useEmittedValues<number | string | undefined>();
  /* What the parent holds, as the field shows it: no value is the empty text. Compared with `undefined`,
     the empty text of a field opened without a value was a change, and the field reported '' 100 ms after
     it opened - the form counted itself edited, and an unset field got ''. */
  const held = value ?? '';

  /* What is typed and not yet reported: the pause below dies with the field, and Done closes the field
     inside it. See `usePendingEdit`. */
  const pending = usePendingEdit<number | string>((next) => {
    if (next !== emitted.settled(held)) {
      emitted.record(next);
      onChange?.(next);
    }
  });

  useEffect(() => {
    if (emitted.isEcho(value)) {
      return;
    }
    // the parent has a value of its own: what was typed before it is no edit to send any more
    pending.release();
    if (value !== localValue) {
      setText(value === undefined || value === null ? '' : String(value));
    }
  }, [value]);

  useDebounce(
    () => {
      pending.release();
      if (localValue !== emitted.settled(held)) {
        emitted.record(localValue);
        onChange?.(localValue);
      }
    },
    debounceMs,
    [localValue, onChange]
  );

  /** What the field will report for this text: the number it writes, or the text when it writes none. */
  const reportedFor = (raw: string) => (raw === '' ? '' : typedNumber(raw, type));

  const handleChange = useCallback(
    (rawValue: number | string): void => {
      setText(String(rawValue));
      const next = reportedFor(String(rawValue));
      if (debounceMs === 0) {
        // No pause asked for: reported at once, so a form submitted by Enter sees the last key, and nothing
        // is held back.
        pending.release();
        if (next !== emitted.settled(held)) {
          emitted.record(next);
          onChange?.(next);
        }
      } else {
        pending.hold(next);
      }
    },
    [debounceMs, pending, type, held, onChange]
  );

  const handleInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      handleChange(event.target.value);
    },
    [handleChange]
  );

  const handleResetClick = useCallback((): void => {
    setText('0');
    pending.release();
    emitted.record(0);
    onChange?.(0);
  }, [onChange, pending]);

  const focusRules = useMemo(
    () =>
      autoFocus
        ? {
            type: 'auto' as const,
            viewportOnly: true,
          }
        : undefined,
    [autoFocus]
  );

  const handleItemSelect = useCallback(
    (item) => {
      setText(String(item.value));
      pending.hold(reportedFor(String(item.value)));
    },
    [pending, type]
  );

  // The schema's bounds are the form's to check (a text input has no min or max); they are named in the
  // props only to keep them off the DOM node.
  void min_value;
  void max_value;
  const shortStyle = useShortControlStyle();
  // No icon of its own: a number is not money (it drew a currency sign), and its type says
  // nothing more of it. A field that means something by its number gives its own (`icon`).

  // IDE `NumberField` parity: with templates the input is wrapped in a
  // focus-opened dropdown of the template values.
  if (templates?.items) {
    return (
      // the list a field's templates are browsed in (`TemplateBrowser`): the input keeps the keyboard
      <TemplateBrowser
        clearButtonTapArea
        {...(rest as any)}
        component={ReqoreInput}
        fluid
        wrapperStyle={shortStyle}
        templates={templates}
        value={text}
        onItemSelect={handleItemSelect}
        onChange={handleInputChange}
        // typed freely: a number input drops what is not part of a number, so a template or an expression
        // could not be typed; the keyboard is still a numeric one
        type='text'
        inputMode={type === 'int' ? 'numeric' : 'decimal'}
        onClearClick={handleResetClick}
        focusRules={focusRules}
        {...templatesListProps}
      />
    );
  }

  return (
    <ReqoreInput
      clearButtonTapArea
      fluid
      // a calm form's short control (`ShortControlContext`)
      wrapperStyle={shortStyle}
      value={text}
      onChange={handleInputChange}
      // typed freely, on a numeric keyboard (see above)
      type='text'
      inputMode={type === 'int' ? 'numeric' : 'decimal'}
      onClearClick={handleResetClick}
      focusRules={focusRules}
      {...rest}
    />
  );
};

export default NumberFormField;
